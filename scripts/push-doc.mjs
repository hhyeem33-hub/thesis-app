// 내 컴퓨터에서 고친 원고를 온라인(슈파베이스)으로 보낸다 — db:pull-doc 의 반대.
//   npm run db:push-doc -- "AI 논문"            → 확인만 (아무것도 바꾸지 않음)
//   npm run db:push-doc -- "AI 논문" --apply    → 실제로 보냄
//
// 안전장치
// - 마지막으로 가져온(pull) 뒤에 온라인 원고가 바뀌었으면 멈춘다 (온라인에서 새로 쓴 글을 덮지 않게). 그래도 보내려면 --force.
// - 보내기 전 온라인 원고를 온라인 히스토리(document_versions)에 버전으로 남긴다. 온라인 연구 설정(research)은 그대로 둔다.
// - 각주에 연결된 자료가 온라인 자료함에 없으면 멈춘다 (참고문헌이 비지 않게).
// - 각주 자료의 ‘채택’ 결정·빈 서지 칸은 온라인 자료에도 맞춘다 (온라인에 이미 적힌 값은 바꾸지 않음).
// - data 폴더를 읽기만 한다. 키는 화면에 출력하지 않는다.
import { existsSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const ROOT = process.cwd();
const DATA = path.join(ROOT, "data");
const APPLY = process.argv.includes("--apply");
const FORCE = process.argv.includes("--force");
const NAME = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "AI 논문";

try {
  process.loadEnvFile(path.join(ROOT, ".env.local"));
} catch {
  console.error(".env.local 파일이 없어요.");
  process.exit(1);
}
const url = (process.env.SUPABASE_URL || "").trim();
const key = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const owner = (process.env.OWNER_EMAIL || "").trim().toLowerCase();
if (!url || !key || key.includes("[SENSITIVE]") || !owner) {
  console.error(".env.local 에 SUPABASE_URL · SUPABASE_SECRET_KEY · OWNER_EMAIL 이 있어야 해요.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);
const countChars = (body) => Array.from(body.replace(/\[\^([a-z0-9]{4,12})\]/g, "").replace(/^#{1,3}\s+/gm, "")).length;
const content = (d) => JSON.stringify({ title: d.title, author: d.author, affiliation: d.affiliation, body: d.body, footnotes: d.footnotes, abstract: d.abstract ?? "", keywords: d.keywords ?? "" });

// 1) 내 컴퓨터 원고
const lp = readJson(path.join(DATA, "projects.json"), []).find((p) => p.name === NAME);
if (!lp) throw new Error(`내 컴퓨터에 ‘${NAME}’ 프로젝트가 없어요.`);
const local = readJson(path.join(DATA, "documents.json"), {})[lp.id];
if (!local) throw new Error(`내 컴퓨터 ‘${NAME}’ 원고가 없어요.`);
const versions = readJson(path.join(DATA, "document-versions.json"), []).filter((v) => v.projectId === lp.id);
const pulled = [...versions].reverse().find((v) => v.memo === "온라인 원고 가져옴");
const lastLocal = versions.at(-1);

// 2) 온라인 계정·프로젝트·원고
let uid = null;
for (let page = 1; !uid; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw new Error(error.message);
  uid = data.users.find((u) => u.email?.toLowerCase() === owner)?.id ?? null;
  if (data.users.length < 1000) break;
}
if (!uid) throw new Error(`${owner} 계정을 온라인에서 찾지 못했어요.`);
const { data: projects, error: pErr } = await db.from("projects").select("id, name").eq("user_id", uid).eq("name", NAME);
if (pErr) throw new Error(pErr.message);
if (!projects?.length) throw new Error(`온라인에 ‘${NAME}’ 프로젝트가 없어요.`);
const op = projects[0];
const { data: row, error: dErr } = await db.from("documents").select("doc, updated_at").eq("project_id", op.id).eq("user_id", uid).maybeSingle();
if (dErr) throw new Error(dErr.message);
const online = row?.doc ?? null;

// 3) 온라인이 pull 이후 바뀌었는지
const changedOnline = online && (!pulled || content(online) !== content(pulled.doc));
if (changedOnline && !FORCE) {
  console.error(
    pulled
      ? "멈췄어요: 마지막으로 가져온 뒤 온라인 원고가 바뀌었어요. 온라인에서 새로 쓴 글이 덮일 수 있어요.\n먼저 온라인 원고를 확인하세요. 그래도 보내려면 --force 를 붙여요 (온라인 원고는 히스토리에 남아요)."
      : "멈췄어요: 이 원고를 온라인에서 가져온(pull) 기록이 없어서 온라인 원고와 비교할 수 없어요. 그래도 보내려면 --force."
  );
  process.exit(1);
}

// 4) 각주 자료가 온라인에 있는지 + 맞출 결정·서지
const used = new Set([...local.body.matchAll(/\[\^([a-z0-9]{4,12})\]/g)].map((m) => m[1]));
const sourceIds = [...new Set(local.footnotes.filter((f) => f.sourceId && used.has(f.id)).map((f) => f.sourceId))];
const { data: onlineSources, error: sErr } = await db.from("sources").select("id, title, bib, classification").eq("user_id", uid).in("id", sourceIds);
if (sErr) throw new Error(sErr.message);
const have = new Map((onlineSources ?? []).map((s) => [s.id, s]));
const missing = sourceIds.filter((id) => !have.has(id));
const localSources = new Map(readJson(path.join(DATA, "sources.json"), []).map((s) => [s.id, s]));
const updates = [];
for (const id of sourceIds) {
  const o = have.get(id);
  const l = localSources.get(id);
  if (!o || !l) continue;
  const patch = {};
  const ld = l.classification?.decision;
  if (ld?.status === "adopted" && o.classification?.decision?.status !== "adopted") {
    const c = o.classification ?? { relevance: 0, log: [] };
    patch.classification = { ...c, decision: { ...ld }, log: [...(c.log ?? []), { at: ld.decidedAt || new Date().toISOString(), who: "연구자", what: "채택 (내 컴퓨터에서 정함)" }] };
  }
  const bib = { ...(o.bib ?? {}) };
  let bibChanged = false;
  for (const [k, v] of Object.entries(l.bib ?? {})) if (v && !bib[k] && k !== "originalPdf") ((bib[k] = v), (bibChanged = true));
  if (bibChanged) patch.bib = bib;
  if (Object.keys(patch).length) updates.push({ id, title: o.title, patch });
}

console.log(`내 컴퓨터 ‘${NAME}’ 원고: ${countChars(local.body).toLocaleString()}자 · 각주 ${used.size}개 · 연결 자료 ${sourceIds.length}개 · 마지막 저장 ‘${lastLocal?.memo ?? ""}’`);
console.log(`온라인 원고: ${online ? `${countChars(online.body).toLocaleString()}자 → 히스토리에 남기고 바꿈` : "없음 → 새로 넣음"}${changedOnline ? " (가져온 뒤 바뀜 — --force)" : " (가져온 뒤 그대로)"}`);
console.log(`온라인 자료: 각주 자료 ${sourceIds.length - missing.length}/${sourceIds.length}개 있음 · 채택·서지 맞출 자료 ${updates.length}개`);
for (const u of updates) console.log(`  · ${u.title.slice(0, 50)} — ${Object.keys(u.patch).map((k) => (k === "bib" ? "빈 서지 칸" : "채택")).join(", ")}`);
if (missing.length) {
  console.error(`멈췄어요: 각주에 쓴 자료 ${missing.length}개가 온라인 자료함에 없어요. 먼저 npm run db:push 로 자료를 올려 주세요.`);
  process.exit(1);
}
if (!APPLY) {
  console.log("확인만 했어요. 실제로 보내려면 --apply 를 붙여 다시 실행해요.");
  process.exit(0);
}

// 5) 보내기: 온라인 원고 → 히스토리, 새 원고 저장, 자료 결정·서지 맞추기
const now = new Date().toISOString();
const check = (error) => {
  if (error) throw new Error(error.message);
};
if (online) {
  const { research: _r, ...prev } = online;
  check(
    (await db.from("document_versions").insert({ id: randomUUID(), user_id: uid, project_id: op.id, saved_at: now, chars: countChars(prev.body), memo: "내 컴퓨터 원고를 올리기 전 온라인 원고", doc: prev })).error
  );
}
const doc = { ...local, projectId: op.id, updatedAt: now };
const research = online?.research;
check((await db.from("documents").upsert({ project_id: op.id, user_id: uid, doc: research ? { ...doc, research } : doc, updated_at: now })).error);
check(
  (await db.from("document_versions").insert({ id: randomUUID(), user_id: uid, project_id: op.id, saved_at: now, chars: countChars(doc.body), memo: `내 컴퓨터 원고 올림: ${lastLocal?.memo ?? ""}`.slice(0, 100), doc })).error
);
for (const u of updates) check((await db.from("sources").update({ ...u.patch, updated_at: now }).eq("id", u.id).eq("user_id", uid)).error);
console.log(`보냈어요. 온라인 글쓰기에서 ‘${NAME}’ 프로젝트를 새로 고침하면 보여요. (이전 온라인 원고는 히스토리에 있어요)`);
