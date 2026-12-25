import { citeAuthor } from "./citation";
import { materialTypeOf } from "./material-type";
import type { Source } from "./types";

// 본문에서 자료를 부르는 이름: 강병규(2006) · 저자 없는 기사는 매체명(2024). (순수 함수)
// 외대 양식의 쪽수(2006:120)는 원문의 쪽을 확인한 사람이 붙인다 — 앱은 쪽을 모르므로 지어내지 않는다.

/** 저자·매체 칸이 빈 웹 자료의 매체명 */
const MEDIA: [RegExp, string][] = [
  [/blog\.naver\.com$/, "네이버 블로그"],
  [/tistory\.com$/, "티스토리 블로그"],
  [/(youtube\.com|youtu\.be)$/, "유튜브"],
  [/kati\.net$/, "농식품수출정보"],
  [/dream\.kotra\.or\.kr$/, "KOTRA 해외시장뉴스"],
  [/kita\.net$/, "한국무역협회"],
  [/(^|\.)korea\.kr$/, "대한민국 정책브리핑"],
  [/datalab\.visitkorea\.or\.kr$/, "한국관광 데이터랩"],
  [/designdb\.com$/, "디자인DB"],
  [/news\.kbs\.co\.kr$/, "KBS 뉴스"],
  [/thinkfood\.co\.kr$/, "식품음료신문"],
  [/fnnews\.com$/, "파이낸셜뉴스"],
  [/mkhealth\.co\.kr$/, "매경헬스"],
  [/k-health\.com$/, "헬스경향"],
  [/etoday\.co\.kr$/, "이투데이"],
  [/fashionbiz\.co\.kr$/, "패션비즈"],
  [/(^|\.)mk\.co\.kr$/, "매일경제"],
  [/kormedi\.com$/, "코메디닷컴"],
  [/sphericalinsights\.com$/, "Spherical Insights"],
];

type Labeled = Pick<Source, "title" | "origin" | "type" | "bib">;

export const isAcademic = (s: Labeled) => ["학위논문", "학술지논문"].includes(materialTypeOf(s) ?? "");

function mediaOf(s: Labeled) {
  const named = s.bib?.journal?.trim() || s.bib?.publisher?.trim();
  if (named) return named;
  try {
    const host = new URL(s.origin).hostname.replace(/^www\./, "");
    return MEDIA.find(([re]) => re.test(host))?.[1] ?? host;
  } catch {
    return "";
  }
}

/** 저자(또는 매체명)와 연도, 빠진 서지 */
export function citeLabel(s: Labeled): { name: string; year: string; label: string; missing: string[] } {
  const missing: string[] = [];
  const authors = s.bib?.authors?.replace(/\s*기자\b/g, "").trim();
  let name = authors ? citeAuthor(authors) : isAcademic(s) ? "" : mediaOf(s);
  if (!authors && isAcademic(s)) missing.push("저자");
  if (!name) {
    name = `「${s.title.length > 30 ? `${s.title.slice(0, 30)}…` : s.title}」`;
    if (!missing.length) missing.push("저자 또는 매체명");
  }
  const year = s.bib?.year?.match(/\d{4}/)?.[0] ?? "";
  if (!year) missing.push("연도");
  return { name, year, label: `${name}(${year || "연도 미상"})`, missing };
}

const PAIRS: [string, string][] = [["은", "는"], ["이", "가"], ["을", "를"], ["과", "와"], ["으로", "로"]];
/** 이름 뒤의 조사를 받침에 맞게 (한글 이름일 때만): 강병규(2006)은 → 강병규(2006)는 */
export function josa(name: string, particle: string) {
  const code = name.replace(/[^가-힣]+$/, "").slice(-1).charCodeAt(0) - 0xac00;
  const pair = PAIRS.find((p) => p.includes(particle));
  if (!pair || !(code >= 0 && code < 11172)) return particle;
  const final = code % 28;
  return final && !(pair[1] === "로" && final === 8) ? pair[0] : pair[1];
}

const ONE = String.raw`(?:자료\s*)?(?:S\d+|[DMF])`;
const BRACKETED = new RegExp(String.raw`\s*[(\[（]\s*(?:근거\s*:?\s*)?${ONE}(?:\s*[,·;、/]\s*${ONE})*\s*[)\]）]`, "g");
const INLINE = /(?:자료\s*)?(?<![A-Za-z0-9])S(\d+)(?![A-Za-z0-9])(?:\s*(은|는|이|가|을|를|과|와|으로|로)(?=[\s,]))?/g;

/**
 * AI 가 본문에 남긴 자료 번호(S1)를 저자(연도)로 바꾼다. 괄호 속 번호 "(S1, S2)" 는 각주가 대신하므로 뺀다.
 * keys = 문장에서 부른 자료 번호 (각주를 빠뜨리지 않게 돌려줌)
 */
export function nameSources(text: string, byKey: (key: string) => Labeled | undefined): { text: string; keys: string[] } {
  const keys = [...text.matchAll(/(?<![A-Za-z0-9])S\d+(?![A-Za-z0-9])/g)].map((m) => m[0]);
  const named = text
    .replace(BRACKETED, (all: string, at: number, whole: string) => {
      // "(S1, S2) 등은 …"처럼 번호가 문장의 주어면 이름으로 바꾸고, 낱말 뒤에 덧붙인 번호만 뺀다
      if (/[^\s,·;]/.test(whole.slice(0, at).slice(-1))) return "";
      const names = (all.match(/S\d+/g) ?? []).map((k) => byKey(k)).filter((s) => s !== undefined).map((s) => citeLabel(s).label);
      return names.length ? `${at ? " " : ""}${[...new Set(names)].join(", ")}` : "";
    })
    .replace(INLINE, (_all, n: string, particle: string | undefined) => {
    const s = byKey(`S${n}`);
    if (!s) return `관련 연구${particle ? josa("구", particle) : ""}`;
    const c = citeLabel(s);
    return `${c.label}${particle ? josa(c.name, particle) : ""}`;
  });
  return { text: named.replace(/\s+([.,])/g, "$1").replace(/ {2,}/g, " ").trim(), keys };
}

/** AI 가 붙인 쪽수는 확인할 수 없으므로 뺀다: 강병규(2006:120) → 강병규(2006) */
export const dropPages = (text: string) => text.replace(/\((\d{4}[a-z]?)\s*:\s*\d+(?:\s*[-–~]\s*\d+)?\)/g, "($1)");
