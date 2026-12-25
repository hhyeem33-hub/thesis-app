import { countChars, MARK_RE } from "./bib";
import { stripMarks, type OkDraft, type TidyGroup } from "./draft-parts";

// 다 쓴 절에서 되풀이된 문장 정리 (화면·서버 공용, 순수 함수)
// 1) 거의 같은 문장은 규칙으로, 2) 말만 바꾼 같은 설명은 AI 가 찾은 묶음(TidyGroup)으로 합친다.

const NEED = "[보완 필요]";
/** 문장 끝(+ [보완 필요] + 각주 표시) 뒤의 빈칸에서 나눔 */
const BREAK = /(?<!(?:al|vs|No|Vol|pp?)\.)(?<=[.?!。][”"’)]?(?:\s*\[보완 필요\])?(?:\[\^[a-z0-9]+\])*)\s+(?!\[보완 필요\])(?=\S)/g;

type Unit = { para: number; text: string };
const parse = (body: string) => {
  const paras = body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const units: Unit[] = [];
  paras.forEach((p, para) => {
    if (!/^(#|\||<)/.test(p)) for (const text of p.split(BREAK)) units.push({ para, text });
  });
  return { paras, units };
};

/** 문장마다 각주 id 와, 문단의 첫 문장인지 */
export const splitSentences = (body: string) =>
  parse(body).units.map((u, i, all) => ({ text: u.text, marks: [...u.text.matchAll(MARK_RE)].map((m) => m[1]), first: all[i - 1]?.para !== u.para }));

/** AI 에 번호를 붙여 보낼 문장들 */
export const draftSentences = (body: string) => parse(body).units.map((u) => stripMarks(u.text));

const grams = (t: string) => {
  const s = stripMarks(t).replace(NEED, "").replace(/[^가-힣A-Za-z0-9一-鿿]/g, "");
  return new Set(Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2)));
};
/** 이 말이나 숫자가 다르면 글자가 비슷해도 다른 내용 (한국은 높다 / 중국은 높다) */
const TELLING = /한국|중국|국내|국외|해외|양국|일본|미국|남성|여성|청년|중년|노년|고령|세대|높|낮|많|적은|증가|감소|긍정|부정|않|없|아니|못하|첫째|둘째|셋째|넷째|\d[\d,.]*|[가-힣A-Za-z一-鿿·]+(?: 외| 等| et al\.)?(?=\(\d{4}\))/g;
const telling = (t: string) => [...new Set(stripMarks(t).match(TELLING) ?? [])].sort().join("|");

/** 두 문장이 거의 같은지 (글자 두 개씩 묶어 겹치는 비율) */
export function nearSame(a: string, b: string) {
  const bare = (t: string) => stripMarks(t).replace(NEED, "").replace(/\s+/g, "");
  if (bare(a) === bare(b)) return true;
  if (telling(a) !== telling(b)) return false;
  const [x, y] = [grams(a), grams(b)];
  const small = Math.min(x.size, y.size);
  if (small < 12) return false;
  const both = [...x].filter((g) => y.has(g)).length;
  return both / small >= 0.9 || both / (x.size + y.size - both) >= 0.75;
}

/** 규칙으로 찾은 되풀이 묶음 */
export function sameGroups(sentences: string[]): TidyGroup[] {
  const gone = new Set<number>();
  const out: TidyGroup[] = [];
  sentences.forEach((s, i) => {
    if (gone.has(i)) return;
    const drop = sentences.flatMap((t, j) => (j > i && !gone.has(j) && nearSame(s, t) ? [j] : []));
    if (!drop.length) return;
    drop.forEach((j) => gone.add(j));
    // 뒤 문장이 더 자세하면 그 글을 앞자리에 남긴다
    const longest = [i, ...drop].reduce((a, b) => (sentences[b].length > sentences[a].length ? b : a));
    out.push({ keep: i, drop, merged: longest === i ? "" : sentences[longest] });
  });
  return out;
}

/** 묶음대로 합친다. 빠지는 문장의 각주는 다른 자료일 때만 남는 문장으로 옮긴다. 다른 문장은 그대로. most = 뺄 수 있는 문장 비율 (AI 가 찾은 묶음은 너무 많이 빠지지 않게 제한) */
export function applyTidy(d: OkDraft, groups: TidyGroup[], most = 1): OkDraft {
  const { paras, units } = parse(d.body);
  const source = new Map(d.footnotes.map((f) => [f.id, f.sourceId ?? f.id]));
  const marksOf = (t: string) => [...t.matchAll(MARK_RE)].map((m) => m[1]);
  const gone = new Set<number>();
  const fixed = new Set<number>();
  const limit = Math.floor(units.length * most);
  for (const g of groups) {
    const drop = [...new Set(g.drop)].filter((i) => i !== g.keep && units[i] && !gone.has(i) && !fixed.has(i));
    if (!units[g.keep] || gone.has(g.keep) || !drop.length || gone.size + drop.length > limit) continue;
    const all = [g.keep, ...drop].map((i) => units[i].text);
    const seen = new Set<string>();
    const marks = all.flatMap(marksOf).filter((id) => {
      const s = source.get(id) ?? id;
      return !seen.has(s) && seen.add(s);
    });
    const text = stripMarks(g.merged || all[0]).replaceAll(NEED, "").trim();
    // 하나라도 근거가 확인된 문장이면 표시는 필요 없음
    const need = all.every((t) => t.includes(NEED)) ? ` ${NEED}` : "";
    units[g.keep] = { ...units[g.keep], text: `${text}${need}${marks.map((id) => `[^${id}]`).join("")}` };
    fixed.add(g.keep);
    drop.forEach((i) => gone.add(i));
  }
  if (!gone.size) return d;
  // 이어진 근거 없는 문장은 마지막에만 [보완 필요]가 있다 → 그 문장이 빠지면 표시를 앞의 각주 없는 문장으로 옮긴다
  for (const i of [...gone].sort((a, b) => b - a)) {
    if (!units[i].text.includes(NEED)) continue;
    let k = i - 1;
    while (k >= 0 && gone.has(k)) k--;
    if (k < 0 || units[k].para !== units[i].para || units[k].text.includes(NEED) || marksOf(units[k].text).length) continue;
    units[k] = { ...units[k], text: `${units[k].text} ${NEED}` };
  }
  const body = paras
    .map((p, para) => (/^(#|\||<)/.test(p) ? p : units.filter((u, i) => u.para === para && !gone.has(i)).map((u) => u.text).join(" ")))
    // 글이 다 빠진 소제목은 남기지 않음
    .filter((p, i, list) => p && !(p.startsWith("### ") && (list.slice(i + 1).find(Boolean) ?? "#").startsWith("#")))
    .join("\n\n");
  const left = new Set(marksOf(body));
  const footnotes = d.footnotes.filter((f) => left.has(f.id));
  return {
    ...d,
    body,
    footnotes,
    chars: countChars(body),
    used: d.used.filter((t) => footnotes.some((f) => f.text.includes(t))),
    needCheck: body.split(NEED).length - 1,
    tidied: (d.tidied ?? 0) + gone.size,
  };
}
