import { cut } from "./safe-text";
import { createHash } from "crypto";
import { locateQuotes } from "./ai";
import { countChars, footnoteNumbers, MARK_RE } from "./bib";
import { citeLabel } from "./cite-label";
import { getDoc, saveDocWithVersion, saveVersionOnly } from "./documents";
import { claimsOf, mergeNotes, type Claim } from "./note-merge";
import { citesOf, formatNotes } from "./notes";
import { postedDate, quotePage, writtenIn } from "./page-find";
import { getSourceContents, getSources } from "./sources";
import type { NoteBib, NoteReport, Source, ThesisDoc } from "./types";
import { pageCharsOf } from "./writing";

// ⑤ 각주 정리 (서버): 시작(원고를 히스토리에 저장) → 자료마다 쪽 찾기 → 마무리(저장). 순서는 화면(note-tidy.tsx)이 맡는다.
// 본문 문장은 바꾸지 않고 각주 표시만 옮긴다. 예전 각주 글도 지우지 않고 원고에 남겨 둔다(본문 표시만 없음).

type CallOpts = { signal?: AbortSignal; noThinking?: boolean };
export type NoteJob = { sourceId: string; label: string; title: string; driveId: string; range: string; claims: Claim[]; needBib: boolean };
export type NoteStart = { ok: true; base: string; versionId: string; jobs: NoteJob[] };
export type LocateReply = { ok: true; found: Record<string, number>; bib: NoteBib; costUsd: number };

const hashOf = (doc: ThesisDoc) => createHash("sha1").update(JSON.stringify([doc.body, doc.footnotes])).digest("hex");
const isWeb = (s: Source) => s.bib?.materialType === "신문기사·웹자료" || s.bib?.kind === "web";
const lacksBib = (s: Source) => (s.bib?.materialType === "학술지논문" ? !s.bib.journal?.trim() || !s.bib.volume?.trim() : !isWeb(s) && !s.bib?.publisher?.trim());

/** 각주 수와, 각주가 차지하는 줄까지 넣은 예상 쪽수 (각주는 9pt·130% 라 본문 줄의 약 0.65, 한 줄에 약 48자) */
export function noteStat(doc: ThesisDoc, sources: Source[], old = false) {
  const used = footnoteNumbers(doc.body);
  const text = new Map((old ? doc : formatNotes(doc, sources)).footnotes.map((f) => [f.id, f]));
  const byId = new Map(sources.map((s) => [s.id, s]));
  let lines = 0;
  for (const id of used.keys()) {
    const f = text.get(id);
    // 정리 전 출력은 “저자(연도) 참고.” 한 줄이었음
    const t = old && f?.sourceId && !f.cites ? `${byId.has(f.sourceId) ? citeLabel(byId.get(f.sourceId)!).label : ""} 참고.` : (f?.text ?? "");
    lines += Math.max(1, Math.ceil(t.length / 48));
  }
  const pages = Math.round((countChars(doc.body) / pageCharsOf(doc.plan?.kind) + (lines * 0.65) / 36) * 10) / 10;
  return { notes: used.size, pages, perPage: pages ? Math.round((used.size / pages) * 10) / 10 : 0 };
}

export async function beginNotes(projectId: string): Promise<NoteStart | { ok: false; error: string }> {
  const [doc, sources] = await Promise.all([getDoc(projectId), getSources()]);
  if (!doc || !doc.footnotes.length) return { ok: false, error: "정리할 각주가 아직 없어요. ④ 챕터 집필에서 원고를 먼저 써 주세요." };
  const byId = new Map(sources.map((s) => [s.id, s]));
  const claims = Map.groupBy(claimsOf(doc.body, doc.footnotes), (c) => c.sourceId);
  const cited = new Set(doc.footnotes.filter((f) => doc.body.includes(`[^${f.id}]`)).flatMap((f) => citesOf(f).map((c) => c.sourceId)));
  if (!cited.size) return { ok: false, error: "자료가 달린 각주가 없어요." };
  const version = await saveVersionOnly(doc, "각주 정리 전 원고");
  const jobs = [...cited].flatMap((id): NoteJob[] => {
    const s = byId.get(id);
    if (!s || isWeb(s)) return [];
    const needBib = lacksBib(s) && !doc.noteBib?.[id];
    const mine = claims.get(id) ?? [];
    if (!mine.length && !needBib) return [];
    return [{ sourceId: id, label: citeLabel(s).label, title: cut(s.title, 120), driveId: s.bib?.pdf?.driveId ?? "", range: s.bib?.pages ?? "", claims: mine, needBib }];
  });
  return { ok: true, base: hashOf(doc), versionId: version.id, jobs };
}

/** 근거 문장이 있는 장을 AI 로 찾기. 원문에 글자 그대로 있는 문장을 댄 것만 받음 */
export async function locate(input: { title: string; pages: string[]; claims: Claim[]; needBib: boolean }, opts: CallOpts): Promise<LocateReply> {
  const { draft, usage } = await locateQuotes({ title: input.title, pages: input.pages, claims: input.claims.map((c) => c.text), needBib: input.needBib }, opts);
  const found: Record<string, number> = {};
  for (const a of draft.answers) {
    const c = input.claims[a.n - 1];
    const at = c && a.quote ? quotePage(a.quote, a.page - 1, input.pages) : null;
    if (c && at !== null) found[c.key] = at;
  }
  const bib: NoteBib = {};
  if (input.needBib) {
    // 첫 두 장에 정말 적혀 있는 값만
    const head = input.pages.slice(0, 2).join("\n");
    const name = (v: string) => cut(v.trim(), 100);
    if (name(draft.journal).length >= 3 && writtenIn(draft.journal, head)) {
      bib.journal = name(draft.journal);
      const num = (v: string) => v.match(/\d{1,4}/)?.[0].replace(/^0+(?=\d)/, "") ?? "";
      const has = (v: string) => !!v && new RegExp(`(?<!\\d)0*${v}(?!\\d)`).test(head.normalize("NFKC").replace(/(?<=\d) (?=\d)/g, " "));
      if (has(num(draft.volume))) bib.volume = num(draft.volume);
      if (has(num(draft.issue))) bib.issue = num(draft.issue);
    }
    if (name(draft.publisher).length >= 3 && writtenIn(draft.publisher, head)) bib.publisher = name(draft.publisher);
  }
  return { ok: true, found, bib, costUsd: usage.costUsd };
}

export type NoteFinish = { base: string; versionId: string; pages: Record<string, string>; bibs: Record<string, NoteBib>; why: Record<string, string>; notes: string[] };

export async function finishNotes(projectId: string, input: NoteFinish): Promise<{ ok: true; report: NoteReport } | { ok: false; error: string }> {
  const [doc, sources] = await Promise.all([getDoc(projectId), getSources()]);
  if (!doc) return { ok: false, error: "원고를 찾을 수 없어요." };
  // 저장은 됐는데 답만 못 받은 경우
  if (doc.noteTidy?.beforeVersion === input.versionId) return { ok: true, report: doc.noteTidy };
  if (hashOf(doc) !== input.base) return { ok: false, error: "정리하는 동안 원고가 바뀌었어요. 바뀐 원고를 덮어쓰지 않으려고 멈췄어요. ‘처음부터 다시’를 눌러 주세요." };

  const byId = new Map(sources.map((s) => [s.id, s]));
  const citedIds = (body: string, notes: ThesisDoc["footnotes"]) => new Set(notes.filter((f) => body.includes(`[^${f.id}]`)).flatMap((f) => citesOf(f).map((c) => c.sourceId)).filter((id) => byId.has(id)));
  const cited = citedIds(doc.body, doc.footnotes);
  const web = [...cited].filter((id) => isWeb(byId.get(id)!));
  const contents = await getSourceContents(web);
  const dates: Record<string, string> = {};
  for (const id of web) {
    const s = byId.get(id)!;
    const d = postedDate(contents.get(id) ?? "", /^\d{4}$/.test(s.bib?.year ?? "") ? s.bib!.year : "", s.createdAt);
    if (d) dates[id] = d;
  }
  const merged = mergeNotes(doc.body, doc.footnotes, sources, input.pages, dates);
  const bare = (t: string) => t.replace(MARK_RE, "").replace(/\s+/g, "");
  const after = citedIds(merged.body, merged.footnotes);
  if (bare(merged.body) !== bare(doc.body) || [...cited].some((id) => !after.has(id)) || doc.footnotes.some((f) => !merged.footnotes.some((x) => x.id === f.id)))
    return { ok: false, error: "본문이나 자료가 빠질 수 있어서 저장하지 않았어요. 원고는 그대로예요." };

  const noteBib = { ...doc.noteBib };
  for (const [id, b] of Object.entries(input.bibs)) if (cited.has(id) && Object.keys(b).length) noteBib[id] = b;
  const next: ThesisDoc = { ...doc, body: merged.body, footnotes: merged.footnotes, noteBib };

  // 쪽수 집계: 기사·웹자료는 쪽이 없으므로 뺌
  const live = new Set([...merged.body.matchAll(MARK_RE)].map((m) => m[1]));
  const cites = merged.footnotes.filter((f) => live.has(f.id)).flatMap(citesOf).filter((c) => byId.has(c.sourceId) && !isWeb(byId.get(c.sourceId)!));
  const lost = new Map<string, number>();
  for (const c of cites) if (!c.page) lost.set(c.sourceId, (lost.get(c.sourceId) ?? 0) + 1);
  const undated = web.filter((id) => !dates[id]).map((id) => `날짜를 찾지 못한 기사·웹자료: ${citeLabel(byId.get(id)!).label} 「${cut(byId.get(id)!.title, 60)}」`);
  const report: NoteReport = {
    at: new Date().toISOString(),
    beforeVersion: input.versionId,
    before: noteStat(doc, sources, true),
    after: noteStat(next, sources),
    found: cites.filter((c) => c.page).length,
    wanted: cites.length,
    missing: [...lost].map(([id, count]) => ({ label: citeLabel(byId.get(id)!).label, title: cut(byId.get(id)!.title, 120), count, why: input.why[id] || "원문에서 근거 문장을 찾지 못함" })),
    filled: Object.entries(input.bibs).flatMap(([id, b]) => (cited.has(id) && Object.keys(b).length ? [`${citeLabel(byId.get(id)!).label} — ${[b.journal && `『${b.journal}』`, b.volume && `${b.volume}권`, b.issue && `${b.issue}호`, b.publisher].filter(Boolean).join(" ")}`] : [])),
    notes: [...input.notes, ...undated],
  };
  await saveDocWithVersion({ ...next, noteTidy: report }, "각주 정리");
  return { ok: true, report };
}
