// 참고문헌·각주·원고 변환 (화면과 서버가 같이 쓰는 순수 함수)
import type { Manuscript } from "./ai";
import { citesOf, withNoteBib } from "./notes";
import { cleanAuthors, mediaOf, nameOf, yearOf } from "./author-name";
import { parseTable } from "./table";
import type { Bib, Footnote, Source, ThesisDoc } from "./types";

export const NEED = "[보완 필요]";
/** 출력물에는 [보완 필요] 표시를 남기지 않는다 (원고·보완 목록에는 그대로 있음) */
export const dropNeed = (t: string) =>
  t
    .replace(/[ \t]*\[보완 필요[^\]]*\]/g, "")
    .replace(/『』|「」|\(\)/g, "")
    .replace(/[ \t]+([.,])/g, "$1");
const or = (v: string | undefined | null) => (v && v.trim()) || NEED;

export function emptyBib(kind: Bib["kind"] = "web"): Bib {
  return {
    kind,
    authors: "",
    year: "",
    journal: "",
    volume: "",
    issue: "",
    pages: "",
    publisher: "",
    place: "",
    doi: "",
    kciId: "",
    category: "",
  };
}

/** 참고문헌 묶음: 한국어 → 중국어 → 영어(그 밖) */
export type RefLang = "ko" | "zh" | "en";
export function refLang(s: Pick<Source, "title"> & { bib?: Bib | null }): RefLang {
  // "刘威 외"의 ‘외’, 주소·직함 때문에 묶음이 바뀌지 않게 이름만 봄. 저자가 있으면 저자의 글자가 먼저
  const author = cleanAuthors(s.bib?.authors).replace(/\s*외(?=,|$)/g, "");
  if (/[一-鿿]/.test(author) && !/[가-힣]/.test(author)) return "zh";
  const text = `${author} ${s.title}`;
  if (/[가-힣]/.test(text)) return "ko";
  if (/[一-鿿]/.test(text)) return "zh";
  return "en";
}

function volIssue(b: Bib) {
  if (!b.volume && !b.issue) return NEED;
  return `${b.volume || NEED}${b.issue ? `(${b.issue})` : ""}`;
}

/** 학술지 권호: 국문 "제70권 제2호" · 중문 "第8卷 第2期" (학교 양식 예: 『英语广场』第8期), 숫자가 아니면 적힌 그대로 */
function volIssueKo(b: Bib, zh = false) {
  const v = b.volume?.trim() ?? "";
  const i = b.issue?.trim() ?? "";
  if (!v && !i) return NEED;
  const vol = !v ? (zh ? "" : NEED) : /^\d+$/.test(v) ? (zh ? `第${v}卷` : `제${v}권`) : v;
  const iss = !i ? "" : /^\d+$/.test(i) ? `${vol ? " " : ""}${zh ? `第${i}期` : `제${i}호`}` : `(${i})`;
  return vol + iss;
}

/**
 * 한국외대 학위논문 양식 참고문헌 한 줄.
 * - 국문·중문 논문: 저자(연도), 「논문 제목」, 『학술지명』 제N권 제M호, 쪽.
 * - 국문·중문 책: 저자(연도), 『책 제목』, (출판지: )출판사.
 * - 웹 자료: 저자·기관(연도), 「제목」, 주소.
 * - 영문: Author(Year), Title. Journal Vol(Issue), pages.
 * 모르는 칸은 [보완 필요]
 */
export function formatReference(s: Pick<Source, "title" | "origin" | "type"> & { bib?: Bib | null }): string {
  const b = s.bib ?? emptyBib(s.type === "pdf" ? "article" : "web");
  const lang = refLang(s);
  const head = `${or(b.authors)}(${or(b.year)})`;
  const pages = b.pages ? `, ${b.pages}` : "";
  const url = /^https?:\/\//.test(s.origin) ? s.origin : "";
  if (lang === "en") {
    if (b.kind === "book") return `${head}, ${s.title}. ${or(b.place)}: ${or(b.publisher)}.`;
    if (b.kind === "article") return `${head}, ${s.title}. ${or(b.journal)} ${volIssue(b)}${pages}.`;
    return `${head}, ${s.title}. ${url || NEED}`;
  }
  // 학위논문: 저자(연도), 「제목」, ○○대학교 대학원 박사학위논문 (대학원 = publisher, 학위 구분 = journal 칸)
  if (b.materialType === "학위논문") return `${head}, 「${s.title}」, ${or(b.publisher)} ${b.journal?.trim() || `${NEED} 학위논문`}`;
  // 책: 저자(연도), 『책 제목』, (출판지: )출판사 — 출판지는 있을 때만 (예: 吕叔湘(1999),『现代汉语八百词』, 商务印书馆)
  if (b.kind === "book") return `${head}, 『${s.title}』, ${b.place?.trim() ? `${b.place.trim()}: ` : ""}${or(b.publisher)}`;
  // 논문: 저자(연도), 「논문」, 『학술지』제N권 제M호, 쪽 — 학교 양식처럼 』 뒤는 붙여 씀 (예: 강병규(2006), 「…」, 『중국어문학』제70권)
  if (b.kind === "article") return `${head}, 「${s.title}」, 『${or(b.journal)}』${volIssueKo(b, lang === "zh")}${pages}`;
  return `${head}, 「${s.title}」, ${url || NEED}`;
}

/**
 * 출력물에 넣는 참고문헌 한 줄: formatReference 와 같은 양식, 모르는 칸은 [보완 필요] 대신 뺀다.
 * 저자 칸의 직함·주소는 이름·매체명으로, 연도를 모르면 (연도 미상). 빠진 칸은 missingBib 이 알려 준다.
 */
export function printReference(s: Pick<Source, "title" | "origin" | "type"> & { bib?: Bib | null }): string {
  const b = s.bib ?? emptyBib(s.type === "pdf" ? "article" : "web");
  const lang = refLang(s);
  const academic = ["학위논문", "학술지논문"].includes(b.materialType ?? "");
  const media = mediaOf(s);
  const who = cleanAuthors(b.authors).replace(/,\s*(?=[가-힣一-鿿])/g, "·") || nameOf(s, academic).replace(/ 「.*$/, "");
  const head = who ? `${who}(${yearOf(s) || "연도 미상"})` : "";
  const url = /^https?:\/\//.test(s.origin) ? s.origin : "";
  const join = (...parts: string[]) => parts.map((p) => p.trim()).filter(Boolean).join(", ");
  const has = (v: string | undefined) => v?.trim() ?? "";
  const place = [has(b.place), has(b.publisher)].filter(Boolean).join(": ");
  if (lang === "en") {
    const volume = b.volume || b.issue ? ` ${b.volume}${b.issue ? `(${b.issue})` : ""}` : "";
    const tail = b.kind === "book" ? place : b.kind === "article" ? join(`${has(b.journal)}${volume}`, has(b.pages)) : url;
    return `${join(head, s.title)}.${tail ? ` ${tail}${b.kind === "web" ? "" : "."}` : ""}`;
  }
  // 제목 끝에 "(서울대 석사논문)" 이 붙어 있으면 학위 구분으로 옮겨 적음
  const degree = b.materialType === "학위논문" ? s.title.match(/\s*\(([가-힣]+대)(?:학교)?\s*(석사|박사)(?:학위)?\s*논문\)\s*$/) : null;
  if (degree && !has(b.publisher) && !has(b.journal)) return join(head, `「${s.title.slice(0, degree.index)}」`, `${degree[1]}학교 대학원 ${degree[2]}학위논문`);
  if (b.materialType === "학위논문") return join(head, `「${s.title}」`, [has(b.publisher), has(b.journal) || "학위논문"].filter(Boolean).join(" "));
  if (b.kind === "book") return join(head, `『${s.title}』`, place);
  if (b.kind === "article") {
    const volume = b.volume || b.issue ? volIssueKo(b, lang === "zh") : "";
    const journal = has(b.journal) ? `『${has(b.journal)}』${dropNeed(volume).trim()}` : "";
    // 보고서처럼 학술지가 없는 글은 발행 기관
    return join(head, `「${s.title}」`, journal || (has(b.publisher) !== who ? has(b.publisher) : ""), has(b.pages));
  }
  return join(head, `「${s.title}」`, media && media !== who ? media : "", url);
}

/** 각주에 넣을 출처 (본문 인용용 짧은 형식): 저자(연도), 「제목」. */
export function footnoteCitation(s: Pick<Source, "title" | "origin" | "type"> & { bib?: Bib | null }): string {
  return `${formatReference(s)} 참고.`;
}

// ── 각주 표시 [^id] ──────────────────────────────────────────────────────────

export const MARK_RE = /\[\^([a-z0-9]{4,12})\]/g;

export function newFootnoteId() {
  return Math.random().toString(36).slice(2, 8);
}

/** 본문에 나오는 순서대로 각주 번호 (id → 1, 2, 3 …) */
export function footnoteNumbers(body: string): Map<string, number> {
  const map = new Map<string, number>();
  for (const m of body.matchAll(MARK_RE)) if (!map.has(m[1])) map.set(m[1], map.size + 1);
  return map;
}

/** 본문 글자 수 (각주 표시·제목 기호 제외, 공백 포함) */
export function countChars(body: string) {
  return Array.from(body.replace(MARK_RE, "").replace(/^#{1,3}\s+/gm, "")).length;
}

/** 각주에 쓴 라이브러리 자료 → 참고문헌 목록 (국문→중문→영문, 그 안에서 저자·제목 순) */
export function buildReferences(
  doc: Pick<ThesisDoc, "body" | "footnotes"> & Partial<Pick<ThesisDoc, "noteBib">>,
  sources: (Pick<Source, "id" | "title" | "origin" | "type"> & { bib?: Bib | null })[]
) {
  const used = footnoteNumbers(doc.body);
  const ids = new Set(
    doc.footnotes.filter((f) => used.has(f.id)).flatMap((f) => citesOf(f).map((c) => c.sourceId))
  );
  const order: Record<RefLang, number> = { ko: 0, zh: 1, en: 2 };
  const collator = { ko: "ko", zh: "zh", en: "en" } as const;
  return sources
    .filter((s) => ids.has(s.id))
    .map((s) => withNoteBib(s, doc.noteBib))
    .map((s) => ({ id: s.id, lang: refLang(s), key: `${cleanAuthors(s.bib?.authors) || mediaOf(s) || "힣"} ${s.title}`, text: printReference(s), draft: formatReference(s) }))
    .sort((a, b) => order[a.lang] - order[b.lang] || a.key.localeCompare(b.key, collator[a.lang]));
}

// ── 원고 ↔ hwpx 원고(JSON) ──────────────────────────────────────────────────

/** 문단(글) 또는 표 — 표는 make_hwpx.py 가 외대 양식 표 모양으로 그린다 */
type MsBlock = string | { table: { caption: string; rows: string[][] } };
type Section = { title: string; blocks: MsBlock[]; subsections: { title: string; blocks: MsBlock[] }[] };
type Chapter = { title: string; blocks: MsBlock[]; sections: Section[] };

/** 글쓰기 원고 → make_hwpx.py 원고 JSON. 각주는 [^각주 내용] 으로 그 자리에 넣는다 */
export function docToManuscript(doc: ThesisDoc, references: string[]) {
  const fn = new Map(doc.footnotes.map((f) => [f.id, f.text]));
  const inline = (t: string) =>
    t.replace(MARK_RE, (_, id: string) => {
      // make_hwpx.py 는 각주 안 대괄호를 한 겹까지 읽는다 → 짝이 맞고 겹치지 않으면 그대로, 아니면 전각 괄호로
      const raw = dropNeed(fn.get(id) ?? "").trim() || "출처 확인 중";
      const simple = /^(?:[^\[\]]|\[[^\[\]]*\])*$/.test(raw);
      const text = simple ? raw : raw.replace(/[\[\]]/g, (c) => (c === "[" ? "［" : "］"));
      return `[^${text}]`;
    });
  const chapters: Chapter[] = [];
  const lead: MsBlock[] = [];
  let ch: Chapter | null = null;
  let sec: Section | null = null;
  let sub: { title: string; blocks: MsBlock[] } | null = null;
  // 출력물에는 [보완 필요] 표시를 남기지 않음
  for (const raw of doc.body.split(/\n\s*\n|\n(?=#{1,3}\s)/)) {
    const para = dropNeed(raw).trim();
    if (!para) continue;
    const h = para.match(/^(#{1,3})\s+(.+)$/);
    if (h && !para.includes("\n")) {
      const title = h[2].trim();
      if (h[1] === "#") {
        ch = { title, blocks: [], sections: [] };
        chapters.push(ch);
        sec = sub = null;
      } else if (h[1] === "##") {
        if (!ch) chapters.push((ch = { title: "서론", blocks: [], sections: [] }));
        sec = { title, blocks: [], subsections: [] };
        ch.sections.push(sec);
        sub = null;
      } else {
        if (!ch) chapters.push((ch = { title: "서론", blocks: [], sections: [] }));
        if (!sec) ch.sections.push((sec = { title: "개요", blocks: [], subsections: [] }));
        sub = { title, blocks: [] };
        sec.subsections.push(sub);
      }
      continue;
    }
    const target = sub ? sub.blocks : sec ? sec.blocks : ch ? ch.blocks : lead;
    const t = parseTable(para);
    if (t) {
      if (t.before) target.push(inline(t.before));
      // 한글 표 칸에는 각주를 달 수 없어서 칸 안의 각주 표시는 뺀다
      const cell = (c: string) => c.replace(MARK_RE, "").trim();
      target.push({ table: { caption: t.caption, rows: t.rows.map((r) => r.map(cell)) } });
      continue;
    }
    target.push(inline(para.replace(/\n/g, " ")));
  }
  if (lead.length) {
    if (chapters[0]) chapters[0].blocks.unshift(...lead);
    else chapters.push({ title: "서론", blocks: lead, sections: [] });
  }
  return {
    title: doc.title.trim() || "(제목 없음)",
    author: doc.author.trim() || "○○○",
    author_note: doc.affiliation.trim() || "한국외국어대학교 대학원 ○○학과 석사과정",
    chapters,
    references,
    abstract: doc.abstract?.trim() ?? "",
    keywords: doc.keywords?.trim() ?? "",
    abstract_en: doc.abstractEn?.trim() ?? "",
    keywords_en: doc.keywordsEn?.trim() ?? "",
    abstract_zh: doc.abstractZh?.trim() ?? "",
    keywords_zh: doc.keywordsZh?.trim() ?? "",
  };
}

/** AI 초안(원고 JSON) → 글쓰기 원고 본문과 각주 */
export function manuscriptToDoc(m: Manuscript): { title: string; body: string; footnotes: Footnote[] } {
  const footnotes: Footnote[] = [];
  const pull = (t: string) =>
    t.replace(/\[\^((?:[^\[\]]|\[[^\[\]]*\])+)\]/g, (_, text: string) => {
      const id = newFootnoteId();
      footnotes.push({ id, text, sourceId: null });
      return `[^${id}]`;
    });
  const out: string[] = [];
  for (const ch of m.chapters) {
    out.push(`# ${ch.title}`, ...ch.blocks.map(pull));
    for (const sec of ch.sections) out.push(`## ${sec.title}`, ...sec.blocks.map(pull));
  }
  return { title: m.title, body: out.join("\n\n"), footnotes };
}
