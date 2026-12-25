// 원문 PDF 에서 인용한 내용이 있는 쪽 찾기 (순수 함수). 쪽 번호는 PDF 에 인쇄된 번호만 쓰고, 못 찾으면 빈칸으로 둔다.

const flat = (t: string) => t.normalize("NFKC").replace(/[\s\u0001]+/g, "");

/**
 * PDF 몇 번째 장(0부터) → 인쇄된 쪽 번호의 차이.
 * 머리말·꼬리말의 숫자가 장마다 1씩 늘어나는 규칙이 있을 때만. 없으면 서지의 쪽 범위와 장 수가 맞을 때만.
 */
export function pageOffset(pages: string[], range = ""): number | null {
  const count = (zone: number, reverse = false) => {
    const votes = new Map<number, number>();
    pages.forEach((p, i) => {
      // 전각 숫자가 한 칸씩 떨어진 것(１ １ ６ ２)은 붙임
      const t = p.replace(/(?<=[０-９])[ \u3000](?=[０-９])/g, "").normalize("NFKC").replace(/\s+/g, " ").trim();
      const edge = `${t.slice(0, zone)} | ${t.slice(-zone)}`;
      const here = new Set([...edge.matchAll(/(?<![\d.,[(第제])\d{1,4}(?![\d%\])年卷期권호년]|\s?[.,~-]\s?\d|\.\s\S)/g)].map((m) => Number(reverse ? [...m[0]].reverse().join("") : m[0]) - i));
      for (const o of here) votes.set(o, (votes.get(o) ?? 0) + 1);
    });
    return [...votes].filter(([o]) => o > -30).sort((x, y) => y[1] - x[1]);
  };
  const m = range.match(/(\d+)\s*[-–~]\s*(\d+)/);
  const [from, to] = m ? [Number(m[1]), Number(m[2])] : [0, 0];
  const n = pages.length;
  const need = n <= 3 ? n : n <= 12 ? Math.max(3, Math.ceil(n * 0.7)) : Math.ceil(n * 0.5);
  const sure = (list: [number, number][]) => {
    const [best, next] = list;
    if (!best || n < 2 || best[1] < need || (next && next[1] > best[1] * 0.75)) return null;
    return !m || (best[0] + n - 1 >= from && best[0] <= to) ? best[0] : null;
  };
  const near = count(25);
  // 숫자가 거꾸로 읽히는 PDF(·1901· = 1091쪽): 거꾸로 읽었을 때만 규칙이 맞고, 두 자리 이상일 때
  const back = n >= 3 ? count(25, true) : [];
  if (back[0] && back[0][1] >= n - 1 && back[0][1] >= (near[0]?.[1] ?? 0) && back[0][0] >= 10) return sure(back);
  const edge = sure(near);
  if (edge !== null) return edge;
  // 머리말이 긴 쪽: 조금 더 안쪽까지 보되, 본문의 1. 2. 3. 과 헷갈리지 않게 큰 번호만
  const wide = sure(count(130));
  if (wide !== null && (wide >= 10 || m)) return wide;
  if (m && to - from + 1 === n) return from;
  return null;
}

/** 다른 곳에 우연히 있기 어려운 숫자 (소수·네 자리 이상). 연도는 뺌 */
function numbers(t: string) {
  const bare = t.normalize("NFKC").replace(/\((?:\d{4}[a-z]?)(?::[^)]*)?\)/g, "").replace(/(\d),(?=\d{3})/g, "$1");
  return [...new Set(bare.match(/\d+(?:\.\d+)?/g) ?? [])].filter((n) => !/^(19|20)\d\d$|^0?\.0(?:01|1|5)$/.test(n));
}
const rare = (n: string) => (n.includes(".") ? n.length >= 4 : n.length >= 4);

const grams = (t: string) => {
  const s = flat(t).replace(/[^가-힣A-Za-z0-9一-鿿]/g, "");
  return new Set(Array.from({ length: Math.max(0, s.length - 3) }, (_, i) => s.slice(i, i + 4)));
};

/** 차례·참고문헌 목록만 있는 장은 근거로 보지 않음 */
const listPage = (p: string) =>
  (p.match(/[·.…⋯]{6,}|(?:[·.] ){5,}/g)?.length ?? 0) >= 4 || (p.match(/[[［]\s*[JMDCRＪＭＤ]\s*(?:\/\s*OL)?\s*[\]］]/g)?.length ?? 0) >= 8 || (p.match(/\((?:19|20)\d\d[a-z]?\)\s*[.,]\s/g)?.length ?? 0) >= 12;

/** 규칙으로 찾은 장 번호(0부터): 핵심 숫자가 있거나, 같은 말이 충분히 겹치는 장 */
export function findPage(claim: string, all: string[]): number | null {
  const pages = all.map((p) => (listPage(p) ? "" : p));
  const nums = numbers(claim);
  if (nums.length) {
    const sets = pages.map((p) => new Set(p.normalize("NFKC").replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?/g) ?? []));
    const score = sets.map((s) => nums.filter((n) => s.has(n)).reduce((a, n) => a + (rare(n) ? 2 : n.length >= 2 ? 0.7 : 0), 0));
    const total = nums.reduce((a, n) => a + (rare(n) ? 2 : n.length >= 2 ? 0.7 : 0), 0);
    const best = Math.max(...score);
    // 같은 점수의 장이 여럿이면 어디인지 알 수 없음 (초록·본문 두 곳까지는 앞의 것)
    if (best >= 2 && best >= total * 0.6 && score.filter((x) => x === best).length <= 2) return score.indexOf(best);
  }
  const g = grams(claim.replace(/[^\s]+(?: 외)?\(\d{4}\)\S*/g, ""));
  if (g.size < 15) return null;
  const hit = pages.map((p) => {
    const q = grams(p);
    return [...g].filter((x) => q.has(x)).length / g.size;
  });
  const best = Math.max(...hit);
  return best >= 0.3 ? hit.indexOf(best) : null;
}

/** AI 가 가리킨 근거 문장이 그 장에 글자 그대로 있는지 (다른 장에 있으면 그 장) */
export function quotePage(quote: string, page: number, all: string[]): number | null {
  const pages = all.map((p) => (listPage(p) ? "" : p));
  const q = flat(quote);
  if (q.length < (/[가-힣A-Za-z]/.test(q) ? 14 : 8)) return null;
  if (pages[page] !== undefined && flat(pages[page]).includes(q)) return page;
  const at = pages.findIndex((p) => flat(p).includes(q));
  return at >= 0 ? at : null;
}

/** 찾은 값이 원문 앞부분에 정말 적혀 있는지 */
export const writtenIn = (value: string, text: string) => !!flat(value) && flat(text).toLowerCase().includes(flat(value).toLowerCase());

/** 인터넷 자료 앞부분에 적힌 게시 날짜 (YYYY.M.D). 인쇄한 날은 빼고, 연도를 알면 그 연도만 */
export function postedDate(content: string, year: string, savedAt = ""): string {
  const top = content.slice(0, 1500).normalize("NFKC");
  const MONTH = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec";
  const re = new RegExp(`((?:입력|등록|승인|작성|게시|발행)[^\\d]{0,14})?(20\\d\\d)\\s?[.\\-/년]\\s?(\\d{1,2})\\s?[.\\-/월]\\s?(\\d{1,2})|(${MONTH})[a-z]* (\\d{1,2}), (20\\d\\d)`, "g");
  const saved = Date.parse(savedAt) || Infinity;
  const found = [...top.matchAll(re)]
    .map((m) => (m[5] ? { tag: false, y: +m[7], m: MONTH.split("|").indexOf(m[5]) + 1, d: +m[6] } : { tag: !!m[1], y: +m[2], m: +m[3], d: +m[4] }))
    .filter((x) => x.m >= 1 && x.m <= 12 && x.d >= 1 && x.d <= 31 && (!year || String(x.y) === year))
    .filter((x) => x.tag || saved - Date.UTC(x.y, x.m - 1, x.d) > 14 * 86_400_000);
  const best = found.find((x) => x.tag) ?? found[0];
  return best ? `${best.y}.${best.m}.${best.d}` : "";
}
