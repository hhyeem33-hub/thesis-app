import { newFootnoteId } from "./bib";
import { josa } from "./cite-label";
import { REVIEW_NOTE } from "./export-doc";
import { countable, pct, summarize, type DimensionKey, type Review } from "./review-types";
import type { Footnote } from "./types";

// 4장 각 절에 넣는 ‘소비자 후기로 본 …’ 글: 표(한국·중국, 건수·비율) + 설명 문장 + 대표 후기.
// 숫자는 연구자가 확정한 후기를 센 것 그대로. 후기마다 다르게 적힌 분류 이름만 아래 규칙으로 비슷한 것끼리 묶는다.

type Country = "한국" | "중국";
const COUNTRY: Country[] = ["한국", "중국"];
const NONE = "언급 없음";

type Rule = [RegExp, string];
/** 위에서부터 처음 맞는 묶음. 아무것도 안 맞으면 ‘그 밖’ */
const RULES: Record<DimensionKey, Rule[]> = {
  motive: [
    [/부모|가족|선물|자녀|남편|아내/, "가족의 수면 개선"],
    [/리듬|시차|루틴|교대/, "생활 리듬 조정"],
    [/스트레스|이완|긴장|불안|안정/, "스트레스·긴장 완화"],
    [/수면|불면|입면|잠|숙면/, "수면 문제 개선"],
  ],
  criteria: [
    [/성분|원료|함량/, "성분·원료·함량"],
    [/후기|판매|평점/, "후기·판매량"],
    [/효과|효능/, "효과·효능"],
    [/가격|구성|용량|구매/, "가격·구성·구매처"],
    [/맛|편의|간편|향|포장|크기|사이즈/, "맛·복용 편의·포장"],
  ],
  info: [
    [/불신|부정/, "후기에 대한 의심·부정 후기 확인"],
    [/전문/, "전문가·전문 정보"],
    [/후기|추천|SNS|다른 사람|지인/, "다른 사람의 후기·추천"],
    [/고객센터|문의/, "판매자 문의"],
    [/성분|효능|제품|정보|주의|설명/, "성분·제품 정보 확인"],
  ],
  experience: [
    [/먹기|복용 편/, "복용 편의"],
    [/부작용|두통|두근|악몽|불편|질 저하|몸살|어지/, "부작용·불편"],
    [/없음|미미|미흡|미약|저하|불만|약함|낮음/, "효과 없음·미흡"],
    [/./, "효과 체감"],
  ],
};
const groupOf = (key: DimensionKey, label: string) => (label.trim() ? (RULES[key].find(([re]) => re.test(label))?.[1] ?? "그 밖") : NONE);

type Row = { name: string; count: Record<Country, number> };
type Table = { caption: string; head: string; rows: Row[]; note: string; multi?: boolean };

const particle = (word: string, p: string) => josa(word.replace(/[’”)]+$/, ""), p);
const q = (name: string) => `‘${name}’`;

function markdown(t: Table, n: Record<Country, number>) {
  return [
    `<표> ${t.caption}`,
    `| ${t.head} | 한국(건) | 한국 비율 | 중국(건) | 중국 비율 |`,
    "| --- | --- | --- | --- | --- |",
    ...t.rows.map((r) => `| ${r.name} | ${r.count.한국} | ${pct(r.count.한국, n.한국)} | ${r.count.중국} | ${pct(r.count.중국, n.중국)} |`),
  ].join("\n");
}

/** 표에 있는 숫자만으로 쓴 설명 문장들 */
function describe(t: Table, n: Record<Country, number>, subject: string): string {
  const real = t.rows.filter((r) => r.name !== NONE);
  const top = (c: Country) => {
    const max = Math.max(0, ...real.map((r) => r.count[c]));
    return { max, names: max ? real.filter((r) => r.count[c] === max).map((r) => r.name) : [] };
  };
  const say = (c: Country) => {
    const { max, names } = top(c);
    const last = names.at(-1) ?? "";
    return `${names.map(q).join(", ")}${particle(last, "이")} ${names.length > 1 ? "각각 " : ""}${max}건(${pct(max, n[c])})`;
  };
  const [k, z] = [top("한국"), top("중국")];
  const out: string[] = [];
  if (k.max && z.max) {
    const same = k.names.join() === z.names.join();
    out.push(`${subject}${particle(subject, "을")} 보면, 한국 후기에서는 ${say("한국")}으로 가장 많았고 중국 후기에서${same ? "도" : "는"} ${say("중국")}으로 가장 많았다.`);
  }
  const wide = real
    .map((r) => ({ r, gap: Math.abs(r.count.한국 / (n.한국 || 1) - r.count.중국 / (n.중국 || 1)) }))
    .sort((a, b) => b.gap - a.gap)[0];
  if (wide && wide.gap >= 0.05)
    out.push(`두 나라의 비율 차이가 가장 큰 항목은 ${q(wide.r.name)}${particle(wide.r.name, "으로")}, 한국은 ${pct(wide.r.count.한국, n.한국)}, 중국은 ${pct(wide.r.count.중국, n.중국)}였다.`);
  const none = t.rows.find((r) => r.name === NONE);
  if (none && (none.count.한국 || none.count.중국)) out.push(`이 내용을 언급하지 않은 후기는 한국 ${none.count.한국}건(${pct(none.count.한국, n.한국)}), 중국 ${none.count.중국}건(${pct(none.count.중국, n.중국)})이었다.`);
  return out.join(" ");
}

/** 인용하기 좋은 문장일수록 큰 점수 */
function quoteScore(text: string) {
  const len = Array.from(text).length;
  const han = !/[가-힣]/.test(text);
  let s = len >= (han ? 10 : 18) && len <= (han ? 45 : 75) ? 5 : len >= 8 && len <= 110 ? 1 : -9;
  if (/[요다죠음][.!~]*$|[。！]$/.test(text)) s += 2;
  if (/[ㅋㅎㅠㅜ♡*#@❌]|[.!?~]{2,}|\s{2,}|약빨|공황|항불안|처방|우울/.test(text)) s -= 4;
  return s;
}

export type ReviewQuote = { token: string; quote: string; translation: string; /** 번역이 오면 토큰 자리에 넣을 문장 ({ko} 자리에 번역) */ sentence: string };
export type ReviewSection = { key: "motive" | "info" | "experience" | "values"; title: string; blocks: string[]; footnotes: Footnote[]; quotes: ReviewQuote[] };
export const REVIEW_HEAD = "### 소비자 후기로 본";

/** 4장 절 제목 → 어떤 후기 분석이 들어가는지 */
export function reviewKeyOf(title: string): ReviewSection["key"] | null {
  if (/구매\s*동기|선택\s*기준/.test(title)) return "motive";
  if (/정보\s*탐색|신뢰/.test(title)) return "info";
  if (/이용\s*경험|소비자\s*평가|사용\s*경험/.test(title)) return "experience";
  if (/가치\s*지향|웰니스\s*가치/.test(title)) return "values";
  return null;
}

/** 확정한 후기 → 절마다의 글. tokenAt = 번역을 기다리는 자리의 시작 번호 */
export function reviewSections(items: Review[]): { sections: ReviewSection[]; groups: { dimension: string; group: string; labels: string[] }[]; n: Record<Country, number>; platforms: Record<Country, string> } {
  const ok = items.filter(countable).filter((r) => r.country);
  const by = (c: Country) => ok.filter((r) => r.country === c);
  const n = { 한국: by("한국").length, 중국: by("중국").length };
  const platforms = Object.fromEntries(COUNTRY.map((c) => [c, [...new Set(by(c).map((r) => r.platform).filter(Boolean))].join("·") || "온라인 쇼핑몰"])) as Record<Country, string>;
  const groups: { dimension: string; group: string; labels: string[] }[] = [];
  let token = 0;

  const table = (caption: string, head: string, names: string[], of: (r: Review) => string, note = ""): Table => ({
    caption,
    head,
    note,
    rows: [...names, NONE]
      .map((name) => ({ name, count: { 한국: by("한국").filter((r) => of(r) === name).length, 중국: by("중국").filter((r) => of(r) === name).length } }))
      .filter((r) => r.count.한국 || r.count.중국),
  });
  const dim = (key: DimensionKey, caption: string, head: string) => {
    const of = (r: Review) => groupOf(key, r.coding![key].label);
    const names = [...new Set(RULES[key].map(([, g]) => g)), "그 밖"];
    for (const g of names) {
      const labels = [...new Set(ok.filter((r) => of(r) === g).map((r) => r.coding![key].label.trim()))];
      if (labels.length) groups.push({ dimension: head, group: g, labels });
    }
    return table(caption, head, names, of);
  };

  /** 나라마다 가장 많은 묶음에서 대표 후기 하나 */
  const used = new Set<string>();
  const voices = (pick: (r: Review) => string, quoteOf: (r: Review) => string, t: Table) => {
    const footnotes: Footnote[] = [];
    const quotes: ReviewQuote[] = [];
    const text: string[] = [];
    for (const c of COUNTRY) {
      const order = t.rows.filter((r) => r.name !== NONE && r.name !== "그 밖").sort((a, b) => b.count[c] - a.count[c]);
      const best = order
        .slice(0, 2)
        .flatMap((g, rank) => by(c).filter((r) => pick(r) === g.name && quoteOf(r) && !used.has(r.id)).map((r) => ({ r, quote: quoteOf(r).replace(/\s+/g, " ").trim(), score: quoteScore(quoteOf(r).trim()) - rank * 3 })))
        .sort((a, b) => b.score - a.score)[0];
      if (!best || best.score < 0) continue;
      used.add(best.r.id);
      const id = newFootnoteId();
      const chinese = !/[가-힣]/.test(best.quote);
      const where = `${best.r.platform || platforms[c]}${best.r.productType ? `, ${best.r.productType.replace(/\(.*$/, "").trim()} 제품` : ""}${best.r.no ? `, 후기 번호 ${c} ${best.r.no}` : ""}`;
      footnotes.push({ id, text: `${REVIEW_NOTE} “${best.quote.replace(/[\[\]]/g, "")}” (${where})`.slice(0, 1500), sourceId: null });
      const lead = `${c}의 한 소비자는`;
      if (chinese) {
        const tok = `⟦Q${++token}⟧`;
        quotes.push({ token: tok, quote: best.quote, translation: best.r.translation ?? "", sentence: `${lead} “{ko}”라고 적었다.[^${id}]` });
        text.push(tok);
      } else text.push(`${lead} “${best.quote.replace(/[.\s]+$/, "")}”라고 적었다.[^${id}]`);
    }
    return { footnotes, quotes, text: text.join(" ") };
  };

  const total = n.한국 + n.중국;
  const base = `${platforms.한국} 후기 ${n.한국}건과 ${platforms.중국} 후기 ${n.중국}건`;
  const note = `※ 연구자가 분류를 확정한 후기 ${total}건(한국 ${n.한국}건, 중국 ${n.중국}건) 기준이다. 비율은 나라별 후기 수에 대한 것이다.`;
  const sections: ReviewSection[] = [];
  if (!n.한국 || !n.중국) return { sections, groups, n, platforms };

  const motive = dim("motive", "한·중 소비자 후기에 나타난 구매 동기", "구매 동기");
  const criteria = dim("criteria", "한·중 소비자 후기에 나타난 제품 선택 기준", "선택 기준");
  let v = voices((r) => groupOf("motive", r.coding!.motive.label), (r) => r.coding!.motive.quote, motive);
  sections.push({
    key: "motive",
    title: "구매 동기와 선택 기준",
    blocks: [
      `문헌에서 살펴본 구매 동기와 선택 기준이 실제 소비자의 글에서도 나타나는지 확인하기 위해 ${base}을 분석하였다. 후기마다 적힌 표현은 서로 달라 뜻이 비슷한 것끼리 묶어 집계하였다.`,
      markdown(motive, n),
      note,
      `${describe(motive, n, "구매 동기")} ${v.text}`.trim(),
      markdown(criteria, n),
      `${describe(criteria, n, "제품 선택 기준")} 다만 이 결과는 두 플랫폼에서 모은 적은 수의 후기에서 나온 것이므로, 두 나라 소비자 전체의 비율이 아니라 후기에 드러난 경향으로 읽어야 한다.`,
    ],
    footnotes: v.footnotes,
    quotes: v.quotes,
  });

  const info = dim("info", "한·중 소비자 후기에 나타난 정보 탐색과 신뢰 근거", "정보 탐색·신뢰 근거");
  v = voices((r) => groupOf("info", r.coding!.info.label), (r) => r.coding!.info.quote, info);
  sections.push({
    key: "info",
    title: "정보 탐색과 신뢰 근거",
    blocks: [`${base}에서 소비자가 제품 정보를 어디에서 얻고 무엇을 믿는다고 적었는지를 집계하였다.`, markdown(info, n), note, `${describe(info, n, "정보 탐색과 신뢰의 근거")} ${v.text}`.trim()],
    footnotes: v.footnotes,
    quotes: v.quotes,
  });

  const mood = table("한·중 소비자 후기에 나타난 이용 평가", "이용 평가", ["만족", "불만족", "혼합"], (r) => r.coding!.experience.sentiment || NONE);
  const felt = dim("experience", "한·중 소비자 후기에 나타난 이용 경험의 내용", "이용 경험");
  v = voices((r) => groupOf("experience", r.coding!.experience.label), (r) => r.coding!.experience.quote, felt);
  sections.push({
    key: "experience",
    title: "이용 경험과 평가",
    blocks: [
      `제품을 써 본 뒤의 평가는 ${base}에서 만족 여부와 경험의 내용으로 나누어 집계하였다.`,
      markdown(mood, n),
      `${note} 만족과 불만족이 함께 나타난 후기는 ‘혼합’으로 분류하였다.`,
      describe(mood, n, "이용 평가"),
      markdown(felt, n),
      `${describe(felt, n, "이용 경험의 내용")} ${v.text}`.trim(),
    ],
    footnotes: v.footnotes,
    quotes: v.quotes,
  });

  const areas: Table = { caption: "한·중 소비자 후기에 나타난 웰니스 가치지향", head: "가치지향 영역", note: "", multi: true, rows: summarize(ok).areas.map((a) => ({ name: a.area, count: a.count })) };
  const topArea = (c: Country) => [...areas.rows].sort((a, b) => b.count[c] - a.count[c])[0].name;
  v = voices(
    (r) => (r.coding!.values.some((x) => x.area === topArea(r.country as Country)) ? topArea(r.country as Country) : ""),
    (r) => r.coding!.values.find((x) => x.area === topArea(r.country as Country))?.quote ?? "",
    areas
  );
  sections.push({
    key: "values",
    title: "웰니스 가치지향",
    blocks: [
      `${base}에 드러난 가치지향을 건강관리, 안전성, 기능성, 신뢰, 편의성, 삶의 질의 여섯 영역으로 나누어 집계하였다.`,
      markdown(areas, n),
      `${note} 한 후기에 여러 가치지향이 함께 나타날 수 있어 비율의 합은 100%를 넘을 수 있다.`,
      `${describe(areas, n, "웰니스 가치지향")} ${v.text}`.trim(),
    ],
    footnotes: v.footnotes,
    quotes: v.quotes,
  });
  return { sections, groups, n, platforms };
}

/** AI 가 다른 문장을 고칠 때 근거로 보는 후기 분석 요약 (숫자는 표와 같음) */
export function reviewFacts(sections: ReviewSection[]) {
  return sections
    .flatMap((s) => [`[4장 ‘소비자 후기로 본 ${s.title}’]`, ...s.blocks.map((b) => b.replace(/⟦Q\d+⟧/g, "").replace(/\[\^[a-z0-9]+\]/g, "").trim())])
    .join("\n");
}
