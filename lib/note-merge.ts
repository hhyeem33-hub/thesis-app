import { cut } from "./safe-text";
import { fromBlocks, isProse, toBlocks } from "./final-tidy";
import { MARK_RE, newFootnoteId } from "./bib";
import { splitSentences } from "./draft-tidy";
import { citesOf, noteText } from "./notes";
import type { Cite, Footnote, Source } from "./types";

// ‘각주 정리’의 규칙 (순수 함수): 문단마다 각주 하나로 합치기. 본문 글자는 바꾸지 않고 각주 표시([^id])만 옮긴다.

/** 쪽을 찾을 근거 문장: 각주 표시 id + 자료 → 그 문장 */
export type Claim = { key: string; sourceId: string; text: string };
export const claimKey = (noteId: string, sourceId: string) => `${noteId}:${sourceId}`;

export function claimsOf(body: string, footnotes: Footnote[]): Claim[] {
  const notes = new Map(footnotes.map((f) => [f.id, f]));
  const out: Claim[] = [];
  for (const block of toBlocks(body)) {
    if (!isProse(block)) continue;
    const list = splitSentences(block);
    list.forEach((s, i) => {
      for (const id of s.marks)
        for (const c of citesOf(notes.get(id))) {
          // 이미 합친 각주는 문단 전체가 근거 문장
          const text = notes.get(id)?.cites ? list.map((x) => x.text).join(" ") : /^(?:이|그|또한|특히)\s?/.test(s.text) && i ? `${list[i - 1].text} ${s.text}` : s.text;
          if (!c.page) out.push({ key: claimKey(id, c.sourceId), sourceId: c.sourceId, text: cut(text.replace(MARK_RE, "").trim(), 900) });
        }
    });
  }
  return out;
}

const pageOrder = (a: string, b: string) => parseInt(a) - parseInt(b);
/** 한 각주에 적는 쪽은 세 곳까지 */
const joinPages = (pages: Set<string>) => [...pages].sort(pageOrder).slice(0, 3).join(", ") || undefined;

/** 사람이 고친 각주는 그 자리에 그대로 둔다 */
const byHand = (f: Footnote | undefined) => f?.made !== undefined && f.text.trim() !== f.made.trim();

/** 합친 원고. footnotes 는 예전 것을 모두 두고 새 각주를 더한 것 */
export function mergeNotes(body: string, footnotes: Footnote[], sources: Source[], pages: Record<string, string>, dates: Record<string, string>) {
  const notes = new Map(footnotes.map((f) => [f.id, f]));
  const byId = new Map(sources.map((s) => [s.id, s]));
  const moves = (id: string) => citesOf(notes.get(id)).length > 0 && !byHand(notes.get(id));
  type Group = Map<string, Set<string>>;
  const blocks = toBlocks(body);
  /** 바로 앞 문단이 쓴 자료 → 그 각주에 적을 쪽들. 제목이 나오면 새로 시작(표는 이어짐) */
  let before: Group = new Map();
  const groups: (Group | null)[] = blocks.map((b) => {
    if (/^#/.test(b)) before = new Map();
    if (!isProse(b)) return null;
    const mine: Group = new Map();
    const here: Group = new Map();
    for (const m of b.matchAll(MARK_RE)) {
      if (!moves(m[1])) continue;
      for (const c of citesOf(notes.get(m[1]))) {
        const home = here.get(c.sourceId) ?? before.get(c.sourceId) ?? new Set<string>();
        if (!here.has(c.sourceId)) {
          here.set(c.sourceId, home);
          if (!before.has(c.sourceId)) mine.set(c.sourceId, home);
        }
        const page = c.page ?? pages[claimKey(m[1], c.sourceId)];
        for (const p of page?.split(/,\s*/) ?? []) if (p) home.add(p);
      }
    }
    before = here;
    return mine;
  });
  const next = new Map(notes);
  const out = blocks.map((b, i) => {
    const g = groups[i];
    if (!g) return b;
    const old = [...b.matchAll(MARK_RE)].map((m) => m[1]).filter((id) => moves(id) && notes.get(id)?.cites);
    const text = b.replace(MARK_RE, (m, id: string) => (moves(id) ? "" : m)).trimEnd();
    if (!g.size) return text;
    const cites: Cite[] = [...g].map(([sourceId, p]) => ({ sourceId, ...(p.size ? { page: joinPages(p) } : {}), ...(dates[sourceId] ? { date: dates[sourceId] } : {}) }));
    // 이미 합친 각주가 있으면 그 각주를 고쳐 씀 (다시 정리해도 각주가 쌓이지 않게)
    let id = old[0] ?? newFootnoteId();
    while (!old[0] && (next.has(id) || id.length < 4)) id = newFootnoteId();
    const made = noteText(cites, byId);
    next.set(id, { id, text: made, made, sourceId: cites[0].sourceId, cites });
    return `${text}[^${id}]`;
  });
  return { body: fromBlocks(out), footnotes: [...next.values()] };
}
