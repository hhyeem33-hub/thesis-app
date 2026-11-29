// 소비자 후기 분석 (논문 Ⅳ장 예비 분석): 자료형 · 근거 문장 검사 · 집계 · 마크다운 표
// 화면과 서버가 같이 쓴다 (서버 전용 코드 없음).

export const VALUE_AREAS = ["건강관리", "안전성", "기능성", "신뢰", "편의성", "삶의 질"] as const;
export type ValueArea = (typeof VALUE_AREAS)[number];

export const DIMENSIONS = [
  { key: "motive", label: "① 구매 동기" },
  { key: "criteria", label: "② 선택 기준" },
  { key: "info", label: "③ 정보 탐색·신뢰" },
  { key: "experience", label: "④ 이용 경험·평가" },
] as const;
export type DimensionKey = (typeof DIMENSIONS)[number]["key"];

export const SENTIMENTS = ["만족", "불만족", "혼합"] as const;
export type Sentiment = (typeof SENTIMENTS)[number] | "";

/** 한 영역의 분류: label 이 "" 면 ‘해당 없음’. quote 는 후기 원문에서 그대로 옮긴 근거 문장 */
export type Coded = { label: string; quote: string };

export type ReviewCoding = {
  motive: Coded;
  criteria: Coded;
  info: Coded;
  experience: Coded & { sentiment: Sentiment };
  values: { area: ValueArea; quote: string }[];
  ad: { suspect: boolean; reason: string };
};

export type Review = {
  id: string;
  no: string;
  country: "한국" | "중국" | "";
  platform: string;
  product: string;
  productType: string;
  postedAt: string;
  rating: number | null;
  verified: "예" | "아니오" | "";
  text: string;
  collectedAt: string;
  /** 중국어 후기의 한국어 번역 (AI) */
  translation?: string;
  /** AI 분류 (원문에서 못 찾은 근거는 빼고 droppedQuotes 에 개수) */
  ai?: ReviewCoding & { at: string; droppedQuotes: number };
  /** 연구자가 확인·수정한 분류 (처음엔 AI 분류를 복사) */
  coding?: ReviewCoding;
  status: "new" | "confirmed" | "excluded";
  /** 광고 여부 연구자 판단: 광고면 집계에서 뺀다 */
  adDecision?: "광고" | "일반";
  confirmedAt?: string;
};

export type ReviewStore = { items: Review[] };

export const emptyCoding = (): ReviewCoding => ({
  motive: { label: "", quote: "" },
  criteria: { label: "", quote: "" },
  info: { label: "", quote: "" },
  experience: { label: "", quote: "", sentiment: "" },
  values: [],
  ad: { suspect: false, reason: "" },
});

/** 근거 문장이 후기 원문에 그대로 있는지 (띄어쓰기·줄바꿈·문장부호 폭 차이는 무시) */
export function quoteInText(quote: string, text: string) {
  const norm = (s: string) => s.normalize("NFKC").replace(/\s+/g, "").replace(/[“”"'‘’「」『』]/g, "");
  const q = norm(quote);
  return q.length > 0 && norm(text).includes(q);
}

/** 집계에 넣는 후기: 확정했고 광고로 판단하지 않은 것 */
export const countable = (r: Review) => r.status === "confirmed" && r.adDecision !== "광고" && !!r.coding;

export type ReviewSummary = {
  n: Record<"한국" | "중국", number>;
  adExcluded: number;
  areas: { area: ValueArea; count: Record<"한국" | "중국", number> }[];
  /** 영역별 대표 인용문 (나라마다 앞에서 2개) */
  quotes: { area: ValueArea; country: "한국" | "중국"; quote: string; translation?: string; reviewNo: string }[];
  /** ①~④ 나라별 자주 나온 분류 (위 5개) */
  labels: { key: DimensionKey; country: "한국" | "중국"; top: { label: string; count: number }[] }[];
  sentiment: Record<"한국" | "중국", Record<string, number>>;
};

const COUNTRY = ["한국", "중국"] as const;

export function summarize(items: Review[]): ReviewSummary {
  const ok = items.filter(countable);
  const by = (c: "한국" | "중국") => ok.filter((r) => r.country === c);
  const n = { 한국: by("한국").length, 중국: by("중국").length };
  const areas = VALUE_AREAS.map((area) => ({
    area,
    count: {
      한국: by("한국").filter((r) => r.coding!.values.some((v) => v.area === area)).length,
      중국: by("중국").filter((r) => r.coding!.values.some((v) => v.area === area)).length,
    },
  }));
  const quotes: ReviewSummary["quotes"] = [];
  for (const area of VALUE_AREAS)
    for (const country of COUNTRY)
      for (const r of by(country)) {
        if (quotes.filter((q) => q.area === area && q.country === country).length >= 2) break;
        const v = r.coding!.values.find((x) => x.area === area && x.quote);
        if (v) quotes.push({ area, country, quote: v.quote, translation: country === "중국" ? r.translation : undefined, reviewNo: r.no || r.id.slice(0, 6) });
      }
  const labels: ReviewSummary["labels"] = [];
  for (const { key } of DIMENSIONS)
    for (const country of COUNTRY) {
      const tally = new Map<string, number>();
      for (const r of by(country)) {
        const l = r.coding![key].label.trim();
        if (l) tally.set(l, (tally.get(l) ?? 0) + 1);
      }
      labels.push({ key, country, top: [...tally].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count).slice(0, 5) });
    }
  const sentiment = { 한국: {} as Record<string, number>, 중국: {} as Record<string, number> };
  for (const country of COUNTRY)
    for (const r of by(country)) {
      const s = r.coding!.experience.sentiment || "언급 없음";
      sentiment[country][s] = (sentiment[country][s] ?? 0) + 1;
    }
  return { n, adExcluded: items.filter((r) => r.status === "confirmed" && r.adDecision === "광고").length, areas, quotes, labels, sentiment };
}

export const pct = (count: number, n: number) => (n ? `${((count / n) * 100).toFixed(1)}%` : "—");

/** 글쓰기에 넣을 마크다운 표 (+ 표 제목 줄, 주석 문단). 표 번호는 출력할 때 자동으로 매겨진다 */
export function summaryMarkdown(s: ReviewSummary) {
  const rows = s.areas.map((a) => `| ${a.area} | ${a.count.한국} | ${pct(a.count.한국, s.n.한국)} | ${a.count.중국} | ${pct(a.count.중국, s.n.중국)} |`);
  const note = `※ 연구자가 확인·확정한 소비자 후기 ${s.n.한국 + s.n.중국}건(한국 ${s.n.한국}건, 중국 ${s.n.중국}건)을 기준으로 하였다. 한 후기에 여러 가치지향이 함께 나타날 수 있어 비율의 합은 100%를 넘을 수 있다.${s.adExcluded ? ` 광고·협찬으로 판단한 후기 ${s.adExcluded}건은 제외하였다.` : ""} 예비 분석 결과로, 본 분석에서 다시 확인이 필요하다.`;
  return [
    "<표> 한·중 소비자 후기에 나타난 웰니스 가치지향 영역 분포",
    `| 가치지향 영역 | 한국(건) | 한국 비율 | 중국(건) | 중국 비율 |`,
    `| --- | --- | --- | --- | --- |`,
    ...rows,
    "",
    note,
  ].join("\n");
}
