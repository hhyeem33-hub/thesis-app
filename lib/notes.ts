import { cleanAuthors, nameOf, yearOf } from "./author-name";
import { dropNeed, MARK_RE } from "./bib";
import { citeLabel } from "./cite-label";
import type { Bib, Cite, Footnote, NoteBib, Source, ThesisDoc } from "./types";

// 각주 모양 (화면·출력 공용, 순수 함수)
// - 처음 나온 자료: 전체 서지. 학술지 = 저자(연도), 「제목」, 『학술지』 권(호), 46쪽.
// - 두 번째부터: 저자(연도:46). 여러 자료는 세미콜론으로.
// 모르는 칸은 쓰지 않는다 ([보완 필요]·지어낸 쪽수 없음).

type NoteSource = Pick<Source, "id" | "title"> & Partial<Pick<Source, "origin" | "type">> & { bib?: Bib | null };

/** 각주 글에 적힌 인용 쪽 (예: "120쪽", "p. 120") — 없으면 빈 문자열 */
export function citePage(text: string) {
  const m = text.match(/(\d+(?:\s*[-–~]\s*\d+)?)\s*쪽/) ?? text.match(/\bpp?\.\s*(\d+(?:\s*[-–]\s*\d+)?)/);
  return m ? m[1].replace(/\s+/g, "") : "";
}

/** 각주가 가리키는 자료들 (합친 각주는 여러 개) */
export const citesOf = (f: Footnote | undefined): Cite[] => (f?.cites?.length ? f.cites : f?.sourceId ? [{ sourceId: f.sourceId, page: citePage(f.text) || undefined }] : []);

/** 서지 칸이 비어 있으면 원문 PDF 앞부분에서 확인한 값으로 채워 봄 (자료 자체는 바꾸지 않음) */
export function withNoteBib<T extends { id: string; bib?: Bib | null }>(s: T, extra?: Record<string, NoteBib>): T {
  const add = extra?.[s.id];
  if (!add || !s.bib) return s;
  const bib = { ...s.bib };
  for (const k of ["journal", "volume", "issue", "publisher"] as const) if (!bib[k]?.trim() && add[k]) bib[k] = add[k];
  return { ...s, bib };
}

const labelOf = (s: NoteSource) => citeLabel({ title: s.title, origin: s.origin ?? "", type: s.type ?? "web", bib: s.bib ?? undefined });
export const shortCite = (s: NoteSource, page?: string) => {
  const c = labelOf(s);
  return `${c.name}(${c.year || "연도 미상"}${page ? `:${page}` : ""})`;
};

/** 처음 인용할 때의 전체 서지 */
export function fullCite(s0: NoteSource, cite: Pick<Cite, "page" | "date"> = {}): string {
  const s = { ...s0, origin: s0.origin ?? "", type: s0.type ?? "web", bib: s0.bib ?? undefined };
  const b: Partial<Bib> = s.bib ?? {};
  const has = (v?: string) => dropNeed(v ?? "").trim();
  const academic = ["학위논문", "학술지논문"].includes(b.materialType ?? "");
  const who = cleanAuthors(b.authors).replace(/,\s*(?=[가-힣一-鿿])/g, "·") || nameOf(s, academic).replace(/ 「.*$/, "");
  const head = `${who || "저자 미상"}(${yearOf(s) || "연도 미상"})`;
  const page = cite.page ? `${cite.page}쪽` : "";
  const join = (...p: string[]) => p.map((x) => x.trim()).filter(Boolean).join(", ");
  if (b.materialType === "학위논문") {
    const d = s.title.match(/\s*\(([가-힣]+대)(?:학교)?\s*(석사|박사)(?:학위)?\s*논문\)\s*$/);
    const title = d ? s.title.slice(0, d.index) : s.title;
    const school = has(b.publisher) || (d ? `${d[1]}학교` : "");
    return join(head, `「${title}」`, `${school} ${has(b.journal) || (d ? `${d[2]}학위논문` : "학위논문")}`, page);
  }
  if (b.kind === "book") return join(head, `『${s.title}』`, has(b.publisher), page);
  if (b.materialType === "신문기사·웹자료" || b.kind === "web") return join(head, `「${s.title}」`, cite.date ?? "", page);
  const [v, i] = [has(b.volume), has(b.issue)];
  const vol = v ? ` ${v}${i ? `(${i})` : ""}` : i ? ` (${i})` : "";
  const journal = has(b.journal) ? `『${has(b.journal)}』${vol}` : has(b.publisher) !== who ? has(b.publisher) : "";
  return join(head, `「${s.title}」`, journal, page);
}

const end = (t: string) => (/[.。]$/.test(t) ? t : `${t}.`);

/** 각주 칸에 저장해 두는 글 (편집 화면에서 보임). 출력할 때는 formatNotes 가 처음/두 번째를 가려 다시 씀 */
export const noteText = (cites: Cite[], byId: Map<string, NoteSource>) =>
  end(cites.flatMap((c) => (byId.has(c.sourceId) ? [shortCite(byId.get(c.sourceId)!, c.page)] : [])).join("; "));

/** 본문 순서대로 각주 글을 정한 원고 */
export function formatNotes<T extends Pick<ThesisDoc, "body" | "footnotes"> & Partial<Pick<ThesisDoc, "noteBib">>>(doc: T, sources: NoteSource[]): T {
  const byId = new Map(sources.map((s) => [s.id, withNoteBib(s, doc.noteBib)]));
  const notes = new Map(doc.footnotes.map((f) => [f.id, f]));
  const seen = new Set<string>();
  const text = new Map<string, string>();
  for (const m of doc.body.matchAll(MARK_RE)) {
    const f = notes.get(m[1]);
    const cites = citesOf(f);
    if (!f || !cites.length || text.has(f.id)) continue;
    // 사람이 직접 고친 각주는 고친 글 그대로
    if (f.made !== undefined && f.text.trim() !== f.made.trim()) {
      cites.forEach((c) => seen.add(c.sourceId));
      text.set(f.id, dropNeed(f.text));
      continue;
    }
    const parts = cites.flatMap((c) => {
      const s = byId.get(c.sourceId);
      if (!s) return [];
      if (seen.has(s.id)) return [shortCite(s, c.page)];
      seen.add(s.id);
      return [fullCite(s, c)];
    });
    // 자료를 못 찾으면 저장된 각주 글을 그대로
    text.set(f.id, parts.length ? end(parts.join("; ")) : dropNeed(f.text).replace(/\s*참고\.$/, "."));
  }
  return { ...doc, footnotes: doc.footnotes.map((f) => (text.has(f.id) ? { ...f, text: text.get(f.id)! } : f)) };
}
