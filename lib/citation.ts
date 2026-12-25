// 학술지 양식의 본문 인용: 자료(sourceId)가 달린 각주 → 본문 안 "(저자 연도:쪽)" 으로 바꾼다.
// 출처 자료가 없는 각주(설명 각주)는 그대로 각주로 남는다. 참고문헌은 바꾸기 전 원고로 만든다(buildReferences).
import { MARK_RE, NEED } from "./bib";
import { shortAuthor } from "./author-name";
import { citePage } from "./notes";
import type { Bib, Footnote, Source, ThesisDoc } from "./types";

type CiteSource = Pick<Source, "id" | "title"> & Partial<Pick<Source, "origin" | "type">> & { bib?: Bib | null };

/** 인용에 쓰는 저자 이름 (없으면 [보완 필요]) */
export const citeAuthor = (authors: string | undefined) => shortAuthor(authors) || NEED;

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
