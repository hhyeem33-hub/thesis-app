// 학술지 양식의 본문 인용: 자료(sourceId)가 달린 각주 → 본문 안 "(저자 연도:쪽)" 으로 바꾼다.
// 출처 자료가 없는 각주(설명 각주)는 그대로 각주로 남는다. 참고문헌은 바꾸기 전 원고로 만든다(buildReferences).
import { dropNeed, MARK_RE, NEED } from "./bib";
import { shortAuthor } from "./author-name";
import { citeLabel } from "./cite-label";
import type { Bib, Footnote, Source, ThesisDoc } from "./types";

type CiteSource = Pick<Source, "id" | "title"> & Partial<Pick<Source, "origin" | "type">> & { bib?: Bib | null };

/** 인용에 쓰는 저자 이름 (없으면 [보완 필요]) */
export const citeAuthor = (authors: string | undefined) => shortAuthor(authors) || NEED;

/** 각주 글에 적힌 인용 쪽 (예: "120쪽", "p. 120", "pp. 12-15") — 없으면 빈 문자열 */
export function citePage(text: string) {
  const m = text.match(/(\d+(?:\s*[-–~]\s*\d+)?)\s*쪽/) ?? text.match(/\bpp?\.\s*(\d+(?:\s*[-–]\s*\d+)?)/);
  return m ? m[1].replace(/\s+/g, "") : "";
}

/** 인용 한 개: "강병규 2006:120" */
export function citeOne(s: CiteSource | undefined, footnote: Footnote) {
  const page = citePage(footnote.text);
  const author = citeAuthor(s?.bib?.authors);
  const year = s?.bib?.year?.trim() || NEED;
  return `${author} ${year}${page ? `:${page}` : ""}`;
}

/**
 * 원고 본문의 [^id] 중 자료가 달린 각주를 "(저자 연도:쪽)" 으로 바꾼 원고.
 * 문장 끝(. ? ! 。) 바로 뒤에 붙은 각주는 마침표 앞으로 옮긴다: "…하였다.[^a]" → "…하였다(강병규 2006:120)."
 * 여러 자료는 "; " 로 잇는다. 자료 없는 각주는 그대로 둔다.
 */
export function citeInText<T extends Pick<ThesisDoc, "body" | "footnotes">>(doc: T, sources: CiteSource[]): T {
  const fn = new Map(doc.footnotes.map((f) => [f.id, f]));
  const byId = new Map(sources.map((s) => [s.id, s]));
  const group = new RegExp(`([.?!。]?)((?:${MARK_RE.source})+)`, "g");
  const body = doc.body.replace(group, (_all, punct: string, marks: string) => {
    const ids = [...marks.matchAll(MARK_RE)].map((m) => m[1]);
    const cites: string[] = [];
    let keep = "";
    for (const id of ids) {
      const f = fn.get(id);
      if (f?.sourceId) cites.push(citeOne(byId.get(f.sourceId), f));
      else keep += `[^${id}]`;
    }
    if (!cites.length) return punct + marks;
    const cite = `(${[...new Set(cites)].join("; ")})`;
    return punct ? `${cite}${punct}${keep}` : `${cite}${keep}`;
  });
  return { ...doc, body };
}

/**
 * 학교 논문양식(논문양식.hwpx) 그대로: 자료가 달린 각주의 글을 짧은 인용 "저자(연도:쪽) 참고." 로 바꾼 원고.
 * 예) 강병규(2006:120) 참고. / 吕叔湘(1999:33) 참고. — 쪽은 각주 글에 ‘120쪽’·‘p. 120’ 이 있을 때만.
 * 각주 글에 ‘인용’ 이 있으면 "인용." 으로. 자료 없는 설명 각주는 그대로. 원고(저장된 각주)는 바꾸지 않고 출력에서만.
 */
export function shortNotes<T extends Pick<ThesisDoc, "footnotes">>(doc: T, sources: CiteSource[]): T {
  const byId = new Map(sources.map((s) => [s.id, s]));
  return {
    ...doc,
    footnotes: doc.footnotes.map((f) => {
      if (!f.sourceId) return f;
      const s = byId.get(f.sourceId);
      // 자료를 못 찾으면 저장된 각주 글을 그대로 (표시만 뺌)
      if (!s) return { ...f, text: dropNeed(f.text) };
      const page = citePage(f.text);
      const verb = /인용/.test(f.text) ? "인용" : "참고";
      const c = citeLabel({ title: s.title, origin: s.origin ?? "", type: s.type ?? "web", bib: s.bib ?? undefined });
      return { ...f, text: `${c.name}(${c.year || "연도 미상"}${page ? `:${page}` : ""}) ${verb}.` };
    }),
  };
}
