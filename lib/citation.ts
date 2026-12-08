// 학술지 양식의 본문 인용: 자료(sourceId)가 달린 각주 → 본문 안 "(저자 연도:쪽)" 으로 바꾼다.
// 출처 자료가 없는 각주(설명 각주)는 그대로 각주로 남는다. 참고문헌은 바꾸기 전 원고로 만든다(buildReferences).
import { MARK_RE, NEED } from "./bib";
import type { Bib, Footnote, Source, ThesisDoc } from "./types";

type CiteSource = Pick<Source, "id" | "title"> & { bib?: Bib | null };

/** 인용에 쓰는 저자 이름: 1명 그대로 · 2명 "가·나" · 3명 이상 "가 외"(영문 et al., 중문 等) */
export function citeAuthor(authors: string | undefined) {
  const list = (authors ?? "")
    .split(/\s*(?:[;·、，]|,(?=\s*[가-힣一-鿿])|\band\b|&)\s*/)
    .map((a) => a.trim())
    .filter(Boolean);
  if (!list.length) return NEED;
  const en = !/[가-힣一-鿿]/.test(list[0]);
  // 영문 "Smith, John" → Smith
  const name = (a: string) => (en ? a.split(/,\s*/)[0] : a);
  if (list.length === 1) return name(list[0]);
  if (list.length === 2) return en ? `${name(list[0])} & ${name(list[1])}` : `${list[0]}·${list[1]}`;
  if (en) return `${name(list[0])} et al.`;
  return /[一-鿿]/.test(list[0]) && !/[가-힣]/.test(list[0]) ? `${list[0]} 等` : `${list[0]} 외`;
}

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
      const page = citePage(f.text);
      const year = s?.bib?.year?.trim() || NEED;
      const verb = /인용/.test(f.text) ? "인용" : "참고";
      return { ...f, text: `${citeAuthor(s?.bib?.authors)}(${year}${page ? `:${page}` : ""}) ${verb}.` };
    }),
  };
}
