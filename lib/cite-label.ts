import { nameOf, shortTitle, yearOf } from "./author-name";
import { materialTypeOf } from "./material-type";
import type { Source } from "./types";

// 본문에서 자료를 부르는 이름: 강병규(2006) · 저자 없는 기사는 매체명(2024). (순수 함수)
// 외대 양식의 쪽수(2006:120)는 원문의 쪽을 확인한 사람이 붙인다 — 앱은 쪽을 모르므로 지어내지 않는다.

type Labeled = Pick<Source, "title" | "origin" | "type" | "bib">;

export const isAcademic = (s: Labeled) => ["학위논문", "학술지논문"].includes(materialTypeOf(s) ?? "");

/** 저자(또는 매체명)와 연도, 빠진 서지 */
export function citeLabel(s: Labeled): { name: string; year: string; label: string; missing: string[] } {
  const missing: string[] = [];
  let name = nameOf(s, isAcademic(s));
  if (!name) {
    missing.push(isAcademic(s) ? "저자" : "저자 또는 매체명");
    name = `「${shortTitle(s.title, 30)}」`;
  }
  const year = yearOf(s);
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
