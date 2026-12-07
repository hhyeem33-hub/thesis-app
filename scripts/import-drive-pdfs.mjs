// 드라이브 원문 PDF → 온라인 프로젝트 자료로 추가 (내 컴퓨터에서 실행)
//   npm run db:import-pdfs -- "AI 논문"              확인만
//   npm run db:import-pdfs -- "AI 논문" --apply      새 자료로 추가 (원문 PDF 연결 + 파일 이름의 저자·연도·제목)
//   npm run db:import-pdfs -- "AI 논문" --classify   아직 AI 판단이 없는 자료를 AI 판단 (이 컴퓨터의 AI 키)
// - <내 드라이브>/논문작업실/<원본 프로젝트>/01_학위논문 · 02_학술지논문 · 04_보고서·통계 · 05_신문기사·웹자료 (하위 폴더까지)
// - 드라이브 파일은 읽기만 한다 (옮기거나 지우지 않음). 이미 있는 자료(같은 파일·같은 제목·KCI 번호)는 건너뜀.
import { createClient } from "@supabase/supabase-js";
import { createJiti } from "jiti";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const ROOT = path.resolve(import.meta.dirname, "..");
process.loadEnvFile(path.join(ROOT, ".env.local"));
const NAME = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "AI 논문";
const APPLY = process.argv.includes("--apply");
const CLASSIFY = process.argv.includes("--classify");
const SOURCE_PROJECT = "한중 수면 건강식품 웰니스 연구";
const FOLDERS = { "01_학위논문": "학위논문", "02_학술지논문": "학술지논문", "04_보고서·통계": "보고서·통계", "05_신문기사·웹자료": "신문기사·웹자료" };
const jiti = createJiti(import.meta.url);
const { matchPdfs } = await jiti.import(path.join(ROOT, "lib/pdf-link.ts"));

const WORKROOM = "논문작업실";
const settings = JSON.parse(readFileSync(path.join(ROOT, "data/settings.json"), "utf8"));
const room = path.join(settings.driveRootPath, WORKROOM);
const base = path.join(room, SOURCE_PROJECT);
if (!existsSync(base)) throw new Error(`드라이브에 ‘${SOURCE_PROJECT}’ 폴더가 없어요.`);

// ── 온라인 연결 ──
const db = createClient(process.env.SUPABASE_URL.trim(), (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY).trim(), { auth: { persistSession: false, autoRefreshToken: false } });
const owner = process.env.OWNER_EMAIL.trim().toLowerCase();
let uid = null;
for (let page = 1; !uid; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw new Error(error.message);
  uid = data.users.find((u) => u.email?.toLowerCase() === owner)?.id ?? null;
  if (data.users.length < 1000) break;
}
const { data: projects } = await db.from("projects").select("id,name").eq("user_id", uid).eq("name", NAME);
if (!projects?.length) throw new Error(`온라인에 ‘${NAME}’ 프로젝트가 없어요.`);
const projectId = projects[0].id;
const loadSources = async () => {
  const { data, error } = await db.from("sources").select("*").eq("user_id", uid).eq("project_id", projectId);
  if (error) throw new Error(error.message);
  return data;
};

// ── AI 판단만 ──
if (CLASSIFY) {
  const { classifySource } = await jiti.import(path.join(ROOT, "lib/ai.ts"));
  const { data: doc } = await db.from("documents").select("doc").eq("project_id", projectId).eq("user_id", uid).maybeSingle();
  const r = doc?.doc?.research ?? {};
  const research = { purpose: r.purpose ?? "", keywords: r.keywords ?? [], perspective: r.perspective ?? "", questions: r.questions ?? [], outline: r.outline ?? [], projectId };
  const todo = (await loadSources()).filter((s) => !s.classification?.relevance);
  console.log(`AI 판단할 자료 ${todo.length}개`);
  let ok = 0;
  for (let i = 0; i < todo.length; i += 4) {
    await Promise.all(
      todo.slice(i, i + 4).map(async (s) => {
        try {
          const res = await classifySource({ title: s.title, type: s.type, origin: s.origin ?? "", content: s.content ?? "", research });
          const now = new Date().toISOString();
          const prev = s.classification ?? {};
          const log = [{ at: now, who: "AI", what: `${res.relevance}등급 · 토픽 ‘${res.topic}’ · 신뢰도 ${res.confidence}` }, ...(prev.log ?? [])].slice(0, 30);
          const classification = { ...prev, ...res, classifiedAt: now, basisProjectId: projectId, log };
          const { error } = await db.from("sources").update({ classification, updated_at: now }).eq("id", s.id).eq("user_id", uid);
          if (error) throw new Error(error.message);
          ok++;
        } catch (e) {
          console.error(`  ✗ ${s.title.slice(0, 40)}: ${e.message}`);
        }
      })
    );
    process.stdout.write(`  ${Math.min(i + 4, todo.length)}/${todo.length}\r`);
  }
  console.log(`\nAI 판단 ${ok}개 끝`);
  process.exit(0);
}

// ── 드라이브 파일 ID (드라이브 앱 DB 를 임시로 복사해 읽기만) ──
const ids = new Map();
{
  const dfs = path.join(process.env.LOCALAPPDATA ?? "", "Google", "DriveFS");
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "drivefs-"));
  try {
    for (const acc of (await fs.readdir(dfs)).filter((n) => /^\d+$/.test(n))) {
      const src = path.join(dfs, acc, "metadata_sqlite_db");
      if (!existsSync(src)) continue;
      for (const ext of ["", "-wal", "-shm"]) if (existsSync(src + ext)) await fs.copyFile(src + ext, path.join(tmp, `${acc}.db${ext}`));
      const sq = new DatabaseSync(path.join(tmp, `${acc}.db`), { readOnly: true });
      const items = sq.prepare("select stable_id, id, local_title, trashed from items").all();
      const parent = new Map(sq.prepare("select item_stable_id, parent_stable_id from stable_parents").all().map((r) => [r.item_stable_id, r.parent_stable_id]));
      const byStable = new Map(items.map((i) => [i.stable_id, i]));
      for (const it of items) {
        if (it.trashed || !/\.pdf$/i.test(it.local_title)) continue;
        const parts = [];
        for (let cur = it.stable_id, n = 0; cur != null && byStable.has(cur) && n < 40; n++) {
          parts.unshift(byStable.get(cur).local_title);
          cur = parent.get(cur);
        }
        const i = parts.indexOf(WORKROOM);
        if (i >= 0) ids.set(parts.slice(i + 1).join("/"), it.id);
      }
      sq.close();
    }
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

// ── 파일 이름 → 저자·연도·제목 ("저자_연도_제목" · "연도_저자_제목" · "제목_저자") ──
const YEAR = /^(\d{4}|연도미상)$/;
function parseName(file) {
  const stem = file.replace(/(\.pdf)+$/i, "").trim();
  const parts = stem.split("_").map((p) => p.trim());
  if (parts.length >= 3 && YEAR.test(parts[1])) return { authors: parts[0], year: parts[1] === "연도미상" ? "" : parts[1], title: parts.slice(2).join("_"), named: true };
  if (parts.length >= 3 && YEAR.test(parts[0])) return { authors: parts[1], year: parts[0] === "연도미상" ? "" : parts[0], title: parts.slice(2).join("_"), named: true };
  // 중국어 논문 "제목_저자"
  if (parts.length === 2 && /\p{Script=Han}/u.test(parts[1]) && parts[1].length <= 4) return { authors: parts[1], year: "", title: parts[0], named: true };
  return { authors: "", year: "", title: stem, named: false };
}

// ── 폴더 읽기 ──
const { extractText, getDocumentProxy } = await import("unpdf");
const cands = [];
const walk = async (dir, type) => {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await walk(full, type);
    else if (/\.pdf$/i.test(e.name) && !/^00_목록/.test(e.name)) {
      const rel = path.relative(room, full).split(path.sep).join("/");
      cands.push({ name: e.name, path: rel, driveId: ids.get(rel), full, type, region: /\/중국\//.test(rel) ? "중국" : /\/국내\//.test(rel) ? "국내" : "" });
    }
  }
};
for (const [folder, type] of Object.entries(FOLDERS)) if (existsSync(path.join(base, folder))) await walk(path.join(base, folder), type);
for (const c of cands) {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(await fs.readFile(c.full)));
    const { text } = await extractText(pdf, { mergePages: true });
    // 슈파베이스(PostgreSQL)는 글자 안의 NUL(\u0000)을 받지 않음
    c.content = (Array.isArray(text) ? text.join("\n") : text).replace(/\u0000/g, "").trim();
  } catch {
    c.content = "";
  }
  c.text = c.content.slice(0, 1500);
}
console.log(`드라이브 PDF ${cands.length}개 (드라이브 ID 있음 ${cands.filter((c) => c.driveId).length}개)`);

// ── 겹치는 것 빼기 ──
const existing = await loadSources();
const norm = (t) => (t ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const takenIds = new Set(existing.flatMap((s) => [s.bib?.pdf?.driveId, s.bib?.pdf?.path, s.bib?.originalPdf].filter(Boolean)));
const kciNums = existing.map((s) => (s.bib?.kciId ?? "").replace(/\D/g, "")).filter((n) => n.length >= 6);
const m = matchPdfs(existing.map((s) => ({ ...s, bib: s.bib ?? {} })), cands);
const matched = new Set([...m.sure.map((x) => x.cand), ...m.unsure.flatMap((u) => u.options.filter((o) => o.score >= 8).map((o) => o.cand))]);
const seen = new Set(existing.map((s) => norm(s.title).slice(0, 30)));
const fresh = [];
const skip = [];
for (const c of cands) {
  const p = parseName(c.name);
  const key = norm(p.title).slice(0, 30);
  const why =
    !c.driveId ? "드라이브 ID 없음"
    : takenIds.has(c.driveId) || takenIds.has(c.path) ? "이미 연결됨"
    : kciNums.some((n) => c.name.includes(n)) ? "KCI 번호 같음"
    : matched.has(c) ? "같은 논문 있음"
    : key && seen.has(key) ? "같은 제목"
    : "";
  if (why) {
    skip.push(`${why}: ${c.name}`);
    continue;
  }
  seen.add(key);
  fresh.push({ c, p });
}
console.log(`\n겹쳐서 건너뜀 ${skip.length}개`);
for (const s of skip) console.log(`  - ${s}`);
console.log(`\n새로 추가할 자료 ${fresh.length}개`);
const byType = {};
for (const { c } of fresh) byType[c.type] = (byType[c.type] ?? 0) + 1;
console.log(" ", byType);
for (const { c, p } of fresh) console.log(`  + [${c.type}${c.region ? "·" + c.region : ""}] ${p.authors || "(저자 없음)"} | ${p.year || "연도 없음"} | ${p.title.slice(0, 60)}${p.named ? "" : "  ← 이름 꼴이 아님"}${c.content ? "" : "  (글자 없음)"}`);

if (!APPLY) {
  console.log("\n(확인만 했어요. 추가하려면 --apply)");
  process.exit(0);
}
const now = new Date().toISOString();
// 깨진 글자(짝 없는 surrogate)는 JSON 으로 못 보냄 → 고쳐서 보냄
const clean = (s) => String(s ?? "").toWellFormed();
const rows = fresh.map(({ c, p }) => ({
  id: randomUUID(),
  user_id: uid,
  project_id: projectId,
  title: clean(p.title.slice(0, 200)),
  type: "pdf",
  origin: `구글 드라이브: ${c.path}`,
  content: clean(c.content.slice(0, 60000)),
  created_at: now,
  updated_at: now,
  classification: null,
  bib: {
    kind: c.type === "신문기사·웹자료" ? "web" : "article",
    authors: clean(p.authors),
    year: p.year,
    journal: "",
    volume: "",
    issue: "",
    pages: "",
    publisher: "",
    place: "",
    doi: "",
    kciId: "",
    category: path.dirname(c.path).split("/").slice(1).join(" / "),
    materialType: c.type,
    pdf: { driveId: c.driveId, name: c.name, path: c.path, linkedAt: now, how: "auto" },
  },
}));
for (let i = 0; i < rows.length; i += 50) {
  const { error } = await db.from("sources").insert(rows.slice(i, i + 50));
  if (error) throw new Error(error.message);
}
console.log(`\n‘${NAME}’ 에 자료 ${rows.length}개를 추가했어요 (원문 PDF 연결).`);
