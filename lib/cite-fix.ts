import { cleanAuthors, isPersonalMedia, mediaOf } from "./author-name";
import { MARK_RE } from "./bib";
import { citesOf } from "./notes";
import { citeLabel, josa } from "./cite-label";
import type { Footnote, Source } from "./types";

// 원고 본문의 저자 표기를 서지 정보대로 "저자(연도)" 로 맞춘다. (순수 함수 — 각주 표시·각주·자료는 그대로)
// 각주가 가리키는 자료에서 맞는 이름을 찾은 때만 바꾸고, 못 찾으면 그대로 두고 알려 준다.

type CiteSource = Pick<Source, "id" | "title" | "origin" | "type" | "bib">;
export type CiteChange = { from: string; to: string };

/** 문장 끝(+ [보완 필요] + 각주 표시) 뒤에서 나눔 */
const BREAK = /(?<!(?:al|vs|No|Vol|pp?)\.)(?<=[.?!。][”"’)]?(?:\s*\[보완 필요\])?(?:\[\^[a-z0-9]+\])*)\s+(?!\[보완 필요\])(?=\S)/g;

const TRAD = "張劉陳楊趙黃吳孫馬鄭謝許鄧馮韓蕭葉蔣盧錢鐘閻賈鄒陸龍湯羅蘇龐銀徐實語學國際華東偉麗萍穎銳濤輝軍強飛鳳蘭潔婷瑋瓊鵬";
const SIMP = "张刘陈杨赵黄吴孙马郑谢许邓冯韩萧叶蒋卢钱钟阎贾邹陆龙汤罗苏庞银徐实语学国际华东伟丽萍颖锐涛辉军强飞凤兰洁婷玮琼鹏";
const simple = (t: string) => t.replace(/[一-鿿]/g, (c) => (TRAD.includes(c) ? SIMP[TRAD.indexOf(c)] : c));

const HAN = /[㐀-鿿]/;
/** "보고서(2022)"처럼 저자가 아닌 말 */
const NOT_NAME = /(보고서|백서|조사|연구|법|법률|계획|표준|규정|기준|시장|통계|매출|고시|가이드|지침|협회|판|호|년|자료|기사|결과|이후|이전|현재|규모|제도|정책|방안|소비|경제)$/;


function describe(s: CiteSource) {
  const c = citeLabel(s);
  const raw = s.bib?.authors?.trim() ?? "";
  const people = cleanAuthors(raw).split(/\s*,\s*/).filter(Boolean);
  // 이 자료를 가리키는 다른 표기들 (긴 것부터)
  const alias = new Set<string>([raw, raw.replace(/\s*기자$/, "")]);
  if (people.length === 2) for (const j of ["와 ", "과 ", " 및 ", ", ", " & ", "·", " · "]) alias.add(people.join(j));
  const media = mediaOf(s);
  if (media && !people.length) alias.add(media);
  if (media === "한국무역협회") ["KITA 베이징지부", "KITA 베이징 지부", "KITA", "한국무역협회 베이징지부"].forEach((a) => alias.add(a));
  alias.delete("");
  alias.delete(c.name);
  return { s, raw, name: c.name, year: c.year || "연도 미상", label: c.label, first: people[0]?.replace(/\s*외$/, "") ?? "", alias: [...alias].sort((a, b) => b.length - a.length) };
}
type Known = ReturnType<typeof describe>;

/** 본문 전체의 저자 표기를 고친다. blocks = 빈 줄로 나눈 문단들 */
export function fixCitations(blocks: string[], footnotes: Footnote[], sources: CiteSource[]): { blocks: string[]; changes: CiteChange[]; unknown: string[] } {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const noteSource = new Map(footnotes.map((f) => [f.id, citesOf(f).map((c) => c.sourceId)]));
  const cache = new Map<string, Known>();
  const known = (id: string) => {
    if (!cache.has(id)) cache.set(id, describe(byId.get(id)!));
    return cache.get(id)!;
  };
  const sourcesOf = (text: string) =>
    [...new Set([...text.matchAll(MARK_RE)].flatMap((m) => noteSource.get(m[1]) ?? []).filter((id) => byId.has(id)))].map(known);
  const all = sourcesOf(blocks.join("\n"));
  const names = new Set(sources.map((s) => citeLabel(s).label));
  const changes: CiteChange[] = [];
  const unknown = new Set<string>();

  const fixSentence = (sentence: string, near: Known[]) => {
    const here = sourcesOf(sentence);
    const pool = [...new Set([...here, ...near, ...all])];
    let text = sentence;
    /** at 자리부터 len 글자를 이름으로 바꾸고, 바로 뒤 조사를 맞춘다 */
    const swap = (at: number, len: number, to: string, name: string) => {
      const from = text.slice(at, at + len);
      if (from === to) return at + len;
      const rest = text.slice(at + len);
      const p = rest.match(/^\s?(은|는|이|가|을|를|과|와|으로|로)(?=[\s,.])/);
      const tail = p ? `${josa(name, p[1])}${rest.slice(p[0].length)}` : rest;
      text = text.slice(0, at) + to + tail;
      changes.push({ from, to });
      return at + to.length;
    };

    // 1) 저자 칸의 주소·직함이 그대로 들어간 곳 (연도가 붙어 있으면 함께)
    for (const raw of [...new Set(pool.filter((k) => k.raw && k.raw !== k.name && /\.[a-z]{2,}|기자|[ㅣ|｜]|원장|대표|Blog/i.test(k.raw)).map((k) => k.raw))].sort((a, b) => b.length - a.length)) {
      let from = 0;
      for (let at = text.indexOf(raw, from); at >= 0; at = text.indexOf(raw, from)) {
        const tail = text.slice(at + raw.length).match(/^\s*\((\d{4}|연도 미상)\)/);
        const same = pool.filter((k) => k.raw === raw && (!tail || k.year === tail[1]));
        const pick = same[0] ?? pool.find((k) => k.raw === raw)!;
        // 이름 뒤에 연도가 없고 블로그 주소만 있으면 표기 전체를 넣는다
        const full = !!tail || isPersonalMedia(mediaOf(pick.s)) || !cleanAuthors(raw);
        from = swap(at, raw.length + (tail?.[0].length ?? 0), full ? pick.label : pick.name, pick.name);
      }
    }

    // 2) "연도 미상(苏恺明)" · "장문헌(張文 외)" 처럼 이름과 괄호가 뒤바뀌거나 연도가 빠진 곳
    for (const m of [...text.matchAll(/(연도 미상|[가-힣]{2,5})\s?\(([㐀-鿿]{2,4})(?:\s*외)?\)(?!\s*외?\s*\()/g)].reverse()) {
      const k = pool.find((x) => x.first && simple(x.first) === simple(m[2]));
      if (k) swap(m.index, m[0].length, k.label, k.name);
    }

    // 3) 이름(연도)
    let from = 0;
    for (;;) {
      const m = /\s?\((\d{4}[a-z]?|연도 미상)\)/g;
      m.lastIndex = from;
      const hit = m.exec(text);
      if (!hit) break;
      from = hit.index + hit[0].length;
      const year = hit[1].replace(/[a-z]$/, "");
      const before = text.slice(0, hit.index);
      if (names.has([...names].find((n) => `${before}(${year})`.endsWith(n)) ?? "")) continue;
      const other = pool.map((k) => ({ k, a: k.year === year ? k.alias.find((a) => before.endsWith(a)) : undefined })).find((x) => x.a);
      if (other) {
        from = swap(hit.index - other.a!.length, other.a!.length + hit[0].length, other.k.label, other.k.name);
        continue;
      }
      const cand = before.match(/([가-힣A-Za-z㐀-鿿·.]+(?:\s?\([^()\d]*\))?(?:\s(?:외|등|et al\.))?)$/)?.[1];
      if (!cand || NOT_NAME.test(cand)) continue;
      const bare = cand.replace(/\s?\(.*\)/, "").replace(/\s(?:외|등)$/, "");
      const inside = cand.match(/\(([㐀-鿿]{2,4})/)?.[1] ?? (HAN.test(bare) ? bare : "");
      const same = (list: Known[]) => list.filter((k) => k.year === year && !text.includes(k.label));
      // 한자 이름이 있으면 그 이름으로, 한글로만 옮겨 적었으면 같은 해의 중국 저자·매체가 하나뿐일 때만
      let k = inside ? pool.find((x) => x.year === year && x.first && simple(x.first) === simple(inside)) : undefined;
      // "최미연·심성욱(2022)" 의 서지가 "최미연 외" 인 때
      if (!k) {
        const lead = bare.split(/·|와\s|과\s/)[0];
        const list = lead !== bare ? pool.filter((x) => x.year === year && x.first === lead) : [];
        if (list.length === 1) k = list[0];
      }
      if (!k && /^[가-힣]{2,4}$/.test(bare))
        for (const list of [here, near]) {
          const zh = same(list).filter((x) => HAN.test(x.first));
          if (zh.length === 1) k = zh[0];
          if (k) break;
        }
      if (!k) {
        const media = same(here).filter((x) => !x.first);
        if (media.length === 1 && here.length === 1) k = media[0];
      }
      if (k) from = swap(hit.index - cand.length, cand.length + hit[0].length, k.label, k.name);
      else unknown.add(`${cand}(${hit[1]})`);
    }
    return text;
  };

  const out = blocks.map((b) => {
    if (/^(#|\||<)/.test(b.trim())) return b;
    const near = sourcesOf(b);
    return b.split(BREAK).map((s) => fixSentence(s, near)).join(" ");
  });
  return { blocks: out, changes, unknown: [...unknown] };
}

/** "Ⅳ장" → "4장" (본문 문단만) */
const ROMAN = "ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ";
export const arabicChapters = (t: string) => t.replace(new RegExp(`제?\\s?([${ROMAN}])\\s*장`, "g"), (all, r: string) => `${/^\s/.test(all) ? " " : ""}${ROMAN.indexOf(r) + 1}장`);

