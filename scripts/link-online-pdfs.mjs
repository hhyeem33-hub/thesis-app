// 온라인 프로젝트의 자료 ↔ 구글 드라이브 원문 PDF 연결 (내 컴퓨터에서 실행)
//   npm run db:link-pdfs -- "AI 논문"            확인만 (아무것도 안 바꿈)
//   npm run db:link-pdfs -- "AI 논문" --apply    확실한 짝만 온라인 자료에 bib.pdf 로 저장
// - 드라이브 데스크톱 앱 폴더(<내 드라이브>/논문작업실/*/01~06·자료(원본), 하위 폴더까지)를 읽기만 한다. 파일은 옮기거나 지우지 않는다.
// - 드라이브 파일 ID 는 드라이브 앱의 metadata_sqlite_db 를 임시로 복사해 읽는다 (원본은 건드리지 않음).
// - 짝짓기 규칙은 앱과 같은 lib/pdf-link.ts 의 matchPdfs.
import { createClient } from "@supabase/supabase-js";
import { createJiti } from "jiti";
import { existsSync, readFileSync, promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const ROOT = path.resolve(import.meta.dirname, "..");
process.loadEnvFile(path.join(ROOT, ".env.local"));
const NAME = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "AI 논문";
const APPLY = process.argv.includes("--apply");
const { matchPdfs, isAppCard } = await createJiti(import.meta.url).import(path.join(ROOT, "lib/pdf-link.ts"));

const WORKROOM = "논문작업실";
const TYPE_FOLDERS = /^(0[1-6]_|자료\(원본\)$)/;
const settings = JSON.parse(readFileSync(path.join(ROOT, "data/settings.json"), "utf8"));
const room = path.join(settings.driveRootPath, WORKROOM);
if (!existsSync(room)) throw new Error(`드라이브의 ‘${WORKROOM}’ 폴더가 없어요: ${room}`);

// 1) 드라이브 파일 ID 지도 (논문작업실 기준 경로 → ID)
const ids = new Map();
{
  const base = path.join(process.env.LOCALAPPDATA ?? "", "Google", "DriveFS");
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "drivefs-"));
  try {
    for (const acc of (await fs.readdir(base)).filter((n) => /^\d+$/.test(n))) {
      const src = path.join(base, acc, "metadata_sqlite_db");
      if (!existsSync(src)) continue;
      for (const ext of ["", "-wal", "-shm"]) if (existsSync(src + ext)) await fs.copyFile(src + ext, path.join(tmp, `${acc}.db${ext}`));
      const db = new DatabaseSync(path.join(tmp, `${acc}.db`), { readOnly: true });
      const items = db.prepare("select stable_id, id, local_title, trashed from items").all();
      const parent = new Map(db.prepare("select item_stable_id, parent_stable_id from stable_parents").all().map((r) => [r.item_stable_id, r.parent_stable_id]));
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
      db.close();
    }
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

// 2) 원본 자료 폴더의 PDF (보관·공유 폴더 빼고)
const cands = [];
const walk = async (dir) => {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await walk(full);
    else if (/\.pdf$/i.test(e.name) && !isAppCard(e.name)) {
      const rel = path.relative(room, full).split(path.sep).join("/");
      cands.push({ name: e.name, path: rel, driveId: ids.get(rel) });
    }
  }
};
for (const p of await fs.readdir(room, { withFileTypes: true }))
  if (p.isDirectory() && !/^(_|공유$)/.test(p.name))
    for (const e of await fs.readdir(path.join(room, p.name), { withFileTypes: true })) if (e.isDirectory() && TYPE_FOLDERS.test(e.name)) await walk(path.join(room, p.name, e.name));
const withId = cands.filter((c) => c.driveId);
console.log(`드라이브 원문 PDF ${cands.length}개 (드라이브 ID 있음 ${withId.length}개)`);

// 3) 온라인 자료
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
const { data: rows, error } = await db.from("sources").select("*").eq("user_id", uid).eq("project_id", projects[0].id);
if (error) throw new Error(error.message);
const sources = rows.map((r) => ({ ...r, title: r.title ?? "", bib: r.bib ?? {} }));
const active = (s) => s.classification?.decision?.status !== "excluded";
const taken = new Set(sources.flatMap((s) => [s.bib?.pdf?.driveId, s.bib?.pdf?.path].filter(Boolean)));
const todo = sources.filter((s) => active(s) && !s.bib?.pdf && !s.bib?.originalPdf);
const r = matchPdfs(todo, withId.filter((c) => !taken.has(c.driveId) && !taken.has(c.path)));
console.log(`‘${NAME}’ 자료 ${sources.length}개 · 원문 이미 있음 ${sources.length - todo.length - sources.filter((s) => !active(s)).length}개 · 이번에 찾을 자료 ${todo.length}개`);
console.log(`\n확실한 짝 ${r.sure.length}개`);
for (const x of r.sure) console.log(`  ✓ ${x.source.title.slice(0, 50)}  ←  ${x.cand.path}`);
// 같은 논문 PDF 가 두 개(원래 이름 · 저자_연도_제목 이름)라 헷갈리면: 점수 8 이상 후보 중 저자 이름이 든 파일이 하나뿐일 때 그것
const firstAuthor = (s) => (s.bib?.authors ?? "").split(/\s*[,，、;]\s*/)[0]?.trim() ?? "";
for (const u of [...r.unsure]) {
  const a = firstAuthor(u.source);
  const pick = a.length >= 2 ? u.options.filter((o) => o.score >= 8 && o.cand.name.includes(a)) : [];
  if (pick.length === 1 && !r.sure.some((x) => x.cand === pick[0].cand)) {
    r.sure.push({ source: u.source, cand: pick[0].cand, score: pick[0].score });
    r.unsure.splice(r.unsure.indexOf(u), 1);
    console.log(`  ✓ ${u.source.title.slice(0, 50)}  ←  ${pick[0].cand.path} (저자 이름으로 고름)`);
  }
}
console.log(`\n헷갈리는 짝 ${r.unsure.length}개 (앱의 ‘원문 PDF 연결’ 화면에서 골라 주세요)`);
for (const u of r.unsure) console.log(`  ? ${u.source.title.slice(0, 50)}  ←  ${u.options.map((o) => o.cand.name).join(" | ").slice(0, 120)}`);
console.log(`\n원문 못 찾음 ${r.none.length}개`);

if (!APPLY) {
  console.log("\n(확인만 했어요. 저장하려면 --apply)");
  process.exit(0);
}
const now = new Date().toISOString();
let n = 0;
for (const { source, cand } of r.sure) {
  const bib = { ...source.bib, pdf: { driveId: cand.driveId, name: cand.name, path: cand.path, linkedAt: now, how: "auto" } };
  const { error: e } = await db.from("sources").update({ bib }).eq("id", source.id).eq("user_id", uid);
  if (e) console.error(`  ✗ ${source.title}: ${e.message}`);
  else n++;
}
console.log(`\n온라인 자료 ${n}개에 원문 PDF 를 연결했어요.`);
