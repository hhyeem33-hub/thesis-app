import { countChars, dropNeed, MARK_RE, NEED } from "./bib";
import { citesOf } from "./notes";
import { splitSentences } from "./draft-tidy";
import { materialTypeOf } from "./material-type";
import { regionOf } from "./chapter4";
import { stripNumber } from "./outline-plan";
import { countable, type Review } from "./review-types";
import { REVIEW_HEAD, reviewKeyOf, type ReviewQuote, type ReviewSection } from "./review-chapter4";
import { arabicChapters } from "./cite-fix";
import type { Footnote, Source } from "./types";

// ⑤ 통합 집필 ‘최종 정리’의 규칙 부분 (화면·서버 공용, 순수 함수 — 원고를 받아 새 원고를 돌려줄 뿐 저장하지 않음)
// 원고는 빈 줄로 나눈 문단(blocks)으로 다룬다. AI 가 고치는 문단은 자리 번호(at)로 바꿔 끼운다.

export type TidyTask =
  /** 문단 하나: 빠진 첫 문장 보충 + 근거 없는 문장 완화·삭제 */
  | { kind: "para"; id: string; label: string; at: number; section: string; prev: string; text: string; sourceIds: string[]; subject: boolean; flagged: number[] }
  /** 3장 소절 하나 다시 쓰기 */
  | { kind: "method"; id: string; label: string; at: number; part: MethodPart["key"]; fallback: string }
  /** 대표 후기의 중국어 문장 번역 */
  | { kind: "quotes"; id: string; label: string; quotes: ReviewQuote[] };

export type Gap = { section: string; text: string };

export const toBlocks = (body: string) => body.split(/\n\s*\n|\n(?=#{1,3}\s)/).map((b) => b.trim()).filter(Boolean);
export const fromBlocks = (blocks: string[]) => blocks.map((b) => b.trim()).filter(Boolean).join("\n\n");
const levelOf = (b: string) => (b.includes("\n") ? 0 : (b.match(/^(#{1,3})\s+\S/)?.[1].length ?? 0));
export const isProse = (b: string) => !!b.trim() && !levelOf(b) && !/^[|<※⟦]/.test(b.trim());
export const needCount = (t: string) => t.split(NEED).length - 1;

/** 문단마다의 장 번호(1~)와 절 제목 */
export function places(blocks: string[]) {
  let chapter = 0;
  let top = "";
  let section = "";
  let head = "";
  return blocks.map((b) => {
    const l = levelOf(b);
    if (l) head = b.replace(/^#+\s+/, "").trim();
    if (l === 1) {
      chapter++;
      top = head;
      section = "";
    }
    if (l === 2) section = head;
    return { chapter, top, section, head, level: l };
  });
}

/** 제목에 손으로 적힌 번호(3.3.1.)는 뺀다 — 출력할 때 번호가 자동으로 붙음. "Ⅳ장" → "4장" */
export function plainForm(blocks: string[]) {
  return blocks.map((b) => {
    const l = levelOf(b);
    return l ? `${"#".repeat(l)} ${stripNumber(b)}` : arabicChapters(b);
  });
}

// ── 3장 ────────────────────────────────────────────────────────────────────────

const isAdopted = (s: Source) => s.classification?.decision?.status === "adopted";
const GRADE = ["", "연구와 거의 관련이 없는", "배경을 알려 주는 정도의", "연구와 부분적으로 관련된", "연구와 직접 관련된", "연구 질문에 바로 답하는"];

/** 3.1 전체: 앱에 저장된 자료 수를 표 하나로 한 번만 */
export function materialBlocks(projectId: string, all: Source[], cited: Set<string>): string[] {
  const own = all.filter((s) => s.projectId === projectId);
  const list = own.length ? own : all;
  const adopted = list.filter(isAdopted);
  if (!list.length) return [];
  const zh = (s: Source) => regionOf(s) === "중국";
  const cells = (pick: (s: Source) => boolean) => [list, adopted].flatMap((set) => {
    const hit = set.filter(pick);
    return [hit.filter((s) => !zh(s)).length, hit.filter(zh).length, hit.length];
  });
  const types = [...new Set(list.map((s) => materialTypeOf(s) ?? "유형 미확인"))]
    .map((t) => ({ t, row: cells((s) => (materialTypeOf(s) ?? "유형 미확인") === t) }))
    .sort((a, b) => b.row[2] - a.row[2]);
  const grades = [5, 4, 3, 2, 1].map((g) => ({ g, row: cells((s) => s.classification?.relevance === g) })).filter((x) => x.row[2]);
  const line = (name: string, row: number[]) => `| ${name} | ${row.join(" | ")} |`;
  const days = list.map((s) => s.createdAt?.slice(0, 10)).filter(Boolean).sort();
  const day = (d: string) => `${Number(d.slice(0, 4))}년 ${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;
  return [
    "### 자료 수집 과정",
    `본 연구는 문헌 자료와 소비자 후기를 함께 사용하였다. 문헌 자료는 이론적 근거가 되는 학술지논문과 학위논문, 시장 동향을 보여 주는 보고서와 신문기사, 웹자료 등으로 이루어진다.${days.length ? ` 자료는 ${day(days[0])}부터 ${day(days.at(-1)!)}까지 하나의 목록으로 정리하였다.` : ""} 학술 논문만으로는 빠르게 바뀌는 수면 건강식품 시장과 소비자의 실제 표현을 충분히 살피기 어려우므로, 논문과 함께 현장의 흐름을 보여 주는 자료도 모았다.`,
    `수집한 자료와 최종 채택한 자료의 구성은 다음 표와 같다. 국가 구분은 자료가 다루는 나라가 아니라 자료가 나온 곳을 기준으로 하였다.`,
    [
      "<표> 문헌 자료의 수집과 채택 현황 (단위: 개)",
      "| 구분 | 전체 한국 | 전체 중국 | 전체 계 | 채택 한국 | 채택 중국 | 채택 계 |",
      "| --- | --- | --- | --- | --- | --- | --- |",
      ...types.map((x) => line(x.t, x.row)),
      line("합계", cells(() => true)),
      ...grades.map((x) => line(`관련도 ${x.g}등급`, x.row)),
    ].join("\n"),
    "### 자료 분류와 채택 절차",
    `자료의 분류는 두 단계로 진행하였다. 먼저 인공지능(AI) 도구가 자료의 제목과 본문 앞부분을 연구 목적, 핵심 키워드, 연구 문제, 목차에 비추어 관련도와 관련 항목을 제안하였다. 관련도는 다섯 등급으로 나누었으며, ${[5, 4, 3, 2, 1].map((g) => `${g}등급은 ${GRADE[g]}`).join(", ")} 자료를 뜻한다. 다음으로 연구자가 이 제안을 참고하여 자료마다 채택 여부를 직접 결정하였다.`,
    `본 연구의 논의는 연구자가 채택한 자료를 근거로 하였다.${all.every((s) => !cited.has(s.id) || isAdopted(s)) ? " 채택하지 않은 자료는 인용하지 않았다." : ""} 채택한 자료는 이론적 배경의 검토와 분석 결과의 해석에 사용하였다. 다만 한국에서 나온 자료와 중국에서 나온 자료의 수가 같지 않으므로, 두 나라를 비교할 때에는 자료의 양이 아니라 자료가 말하는 내용을 기준으로 삼았다.`,
  ];
}

export type MethodPart = { key: "scope" | "product" | "items" | "coding" | "process" | "compare"; heading: string; plan: string };
/** 3.2~3.4 의 소절 */
const METHOD: { match: RegExp; parts: MethodPart[] }[] = [
  {
    match: /제품|선정/,
    parts: [
      { key: "scope", heading: "분석 대상의 범위", plan: "소비자 후기를 분석 대상으로 삼은 까닭과 두 나라의 후기를 모은 플랫폼, 후기를 고른 단위" },
      { key: "product", heading: "제품 선정 기준과 제품 유형", plan: "성분에 따라 나눈 제품 유형과 두 나라 제품 유형을 견줄 수 있게 한 기준 (바로 아래에 제품 유형별 후기 수 표가 있음)" },
    ],
  },
  {
    match: /항목|기준|코딩|내용\s*분석/,
    parts: [
      { key: "items", heading: "분석 항목의 설정과 분석 단위", plan: "분석 단위(후기 1건)와 분석 항목 네 가지, 웰니스 가치지향을 항목으로 둔 까닭 (바로 아래에 항목별 정의 표가 있음)" },
      { key: "coding", heading: "코딩 기준과 분류 규칙", plan: "근거 문장이 원문에 있을 때만 분류하는 규칙, 언급이 없는 경우와 여러 가치가 함께 나타나는 경우, 광고성 후기의 처리" },
    ],
  },
  {
    match: /절차|방법/,
    parts: [
      { key: "process", heading: "자료 정리와 코딩 절차", plan: "후기를 정리하고 분류하고 확정한 순서" },
      { key: "compare", heading: "집계와 비교·해석 절차", plan: "나라별로 세고 견주는 방법, 문헌 자료와 함께 해석하는 방법, 해석할 때의 주의점" },
    ],
  },
];
export const methodPart = (key: string) => METHOD.flatMap((m) => m.parts).find((p) => p.key === key);

/** 소절마다 쓸 수 있는 사실 (앱에 실제로 있는 기록과 분류 규칙). 그대로 이어 붙여도 글이 되게 문장으로 적음 */
export function methodFacts(key: MethodPart["key"], reviews: Review[]): string[] {
  const ok = reviews.filter(countable);
  const of = (c: string) => ok.filter((r) => r.country === c);
  const names = (c: string) => [...new Set(of(c).map((r) => r.platform).filter(Boolean))].join("·");
  const types = (c: string) => [...new Set(of(c).map((r) => r.productType.replace(/\(.*$/, "").trim()).filter(Boolean))].join(", ");
  const [kr, cn] = ["한국", "중국"].map((c) => types(c).split(", ").filter(Boolean));
  const common = kr.filter((t) => cn.includes(t));
  const alone = [...kr, ...cn].filter((t) => !common.includes(t));
  switch (key) {
    case "scope":
      return [
        "본 연구의 내용분석 대상은 수면 건강식품을 구매하거나 사용한 소비자가 온라인에 직접 남긴 후기이다.",
        `한국 후기는 ${names("한국")}, 중국 후기는 ${names("중국")}에서 수집하였다.`,
        `나라마다 비슷한 수의 후기를 모아 모두 ${reviews.length}건을 수집하였고, 이 가운데 연구자가 분류를 확정한 ${ok.length}건(한국 ${of("한국").length}건, 중국 ${of("중국").length}건)을 분석에 사용하였다.`,
        "후기는 구매 동기, 선택 기준, 정보 탐색, 이용 경험이 소비자 자신의 말로 드러나는 자료이다.",
        "후기에서 작성자의 아이디와 별명은 수집하지 않았다.",
        ...(names("한국") === "쿠팡" && names("중국") === "샤오훙수" ? ["쿠팡의 후기는 제품을 산 사람이 상품 화면에 남기는 글이고, 샤오훙수의 후기는 이용자가 자유롭게 올리는 게시물이라는 점에서 두 자료의 성격이 다르다."] : []),
      ];
    case "product":
      return [
        "제품은 상표가 아니라 수면과 관련하여 내세우는 주된 성분을 기준으로 유형을 나누었다.",
        `한국 후기의 제품 유형은 ${types("한국")}이고, 중국 후기의 제품 유형은 ${types("중국")}이다.`,
        ...(common.length ? [`${common.join("·")} 제품은 두 나라 후기에 모두 있어 같은 성분에 대한 평가를 견줄 수 있다.`] : []),
        ...(alone.length ? [`반면 ${alone.join(", ")} 제품은 한 나라의 후기에만 있어, 두 나라에서 이야기되는 제품이 서로 다르다는 점도 함께 보여 준다.`] : []),
        ...(ok.some((r) => /미표기/.test(r.product)) ? ["후기에 제품명이 적혀 있지 않은 것은 성분 유형만 기록하였다."] : []),
        "제품 유형별 후기 수는 다음 표와 같다.",
      ];
    case "items":
      return [
        "분석 단위는 소비자 후기 1건이다.",
        "분석 항목은 구매 동기, 제품 선택 기준, 정보 탐색과 신뢰, 이용 경험과 평가의 네 가지로 정하였으며, 이는 소비자가 제품을 알게 되고 고르고 써 본 뒤 평가하는 과정에 대응한다.",
        "이와 별도로 후기에 드러난 웰니스 가치지향을 건강관리, 안전성, 기능성, 신뢰, 편의성, 삶의 질의 여섯 영역으로 나누어 살펴보았다.",
        "항목별 정의는 다음 표와 같다.",
      ];
    case "coding":
      return [
        "각 항목은 근거가 되는 문장이 후기 원문에 그대로 있을 때에만 분류하였고, 원문에서 근거를 찾을 수 없는 분류는 제외하였다.",
        "후기에 언급이 없는 항목은 추측하여 채우지 않고 ‘언급 없음’으로 두었다.",
        "네 가지 분석 항목에는 후기마다 하나의 분류를 붙였고, 웰니스 가치지향은 한 후기에 여러 영역이 함께 나타날 수 있도록 하였다.",
        "이용 평가는 만족, 불만족, 그리고 둘이 함께 나타나는 혼합으로 구분하였다.",
        "광고나 협찬으로 판단되는 후기는 집계에서 제외하도록 하였다.",
        "표현이 서로 다른 분류는 뜻이 비슷한 것끼리 묶어 집계하였다.",
      ];
    case "process":
      return [
        "첫째, 후기를 국가, 플랫폼, 제품명, 제품 유형, 게시일, 원문을 적는 같은 양식에 정리하고, 내용이 같은 후기는 한 번만 남겼다.",
        "둘째, 인공지능(AI) 도구가 후기 원문을 읽고 항목별 분류와 근거 문장을 1차로 제안하였으며, 중국어 후기는 한국어로 옮긴 글을 함께 만들었다.",
        "셋째, 제안된 근거 문장이 원문에 실제로 있는지 대조하였다.",
        "넷째, 연구자가 제안된 분류를 확인하여 최종 분류를 확정하였다.",
        "최종 분류의 판단은 연구자가 하였고, 인공지능의 제안은 참고로만 사용하였다.",
      ];
    case "compare":
      return [
        "확정한 분류는 나라별로 건수를 세고, 그 나라 후기 전체에서 차지하는 비율로 바꾸어 견주었다.",
        "두 나라의 후기 수가 다르므로 건수보다 비율을 비교의 기준으로 삼았다.",
        "비율의 차이는 대표적인 후기 문장과 함께 읽어, 숫자가 어떤 경험에서 나온 것인지 살펴보았다.",
        "그다음 후기에서 나타난 경향을 채택한 문헌의 논의와 견주어 해석하였다.",
        "분석한 후기의 수가 적고 플랫폼이 나라마다 하나이므로, 통계적 검정은 하지 않았으며 결과를 두 나라 소비자 전체로 넓혀 말하지 않는다.",
      ];
  }
}

/** 소절 바로 아래에 놓는 표 */
function methodTable(key: MethodPart["key"], reviews: Review[]): string {
  if (key === "product") {
    const ok = reviews.filter(countable);
    const rows = new Map<string, number>();
    for (const r of [...ok].sort((a, b) => (a.country === b.country ? 0 : a.country === "한국" ? -1 : 1))) {
      const k = `${r.country} | ${r.platform} | ${(r.productType || "미기재").replace(/\|/g, "·")}`;
      rows.set(k, (rows.get(k) ?? 0) + 1);
    }
    return ["<표> 분석 대상 후기의 제품 유형", "| 국가 | 플랫폼 | 제품 유형(성분) | 후기(건) |", "| --- | --- | --- | --- |", ...[...rows].map(([k, n]) => `| ${k} | ${n} |`), `| 합계 | - | - | ${ok.length} |`].join("\n");
  }
  if (key === "items")
    return [
      "<표> 분석 항목과 코딩 기준",
      "| 분석 항목 | 코딩 기준 |",
      "| --- | --- |",
      "| 구매 동기 | 제품을 사게 된 까닭 (수면 개선, 스트레스 완화 등) |",
      "| 선택 기준 | 제품을 고를 때 본 것 (성분, 가격, 맛, 후기 등) |",
      "| 정보 탐색·신뢰 | 정보를 얻은 곳과 믿은 근거 (후기, 추천, 성분 확인 등) |",
      "| 이용 경험·평가 | 써 본 뒤의 경험과 만족·불만족·혼합 |",
      "| 가치지향: 건강관리 | 수면과 컨디션을 스스로 관리하려는 지향 |",
      "| 가치지향: 안전성 | 부작용, 성분 안전, 의존에 대한 걱정과 확인 |",
      "| 가치지향: 기능성 | 효과·효능·함량에 대한 기대와 평가 |",
      "| 가치지향: 신뢰 | 브랜드, 인증, 전문가, 다른 사람 후기에 대한 믿음 |",
      "| 가치지향: 편의성 | 먹기 쉬움, 휴대, 구매와 가격의 접근성 |",
      "| 가치지향: 삶의 질 | 휴식, 기분, 일상의 만족을 높이려는 지향 |",
    ].join("\n");
  return "";
}

/** 문헌 자료의 수·관련도를 다시 말하는 문장 (3.1 의 표에서 한 번만 말함) */
export const REPEATS_COUNTS = /관련도|\d+\s*등급|채택(?:한|된)?\s*(?:문헌\s*)?자료[^.]{0,20}\d|(?:전체|모두|등록된)\s*[^.]{0,8}자료[^.]{0,12}\d|자료\s*\d+\s*개|\d+\s*개(?:의)?\s*(?:문헌\s*)?자료/;

// ── 시작: 규칙으로 고칠 것은 바로 고치고, AI 가 할 일을 목록으로 ────────────────────────────────

const DANGLING =
  /^(?:(?:다만|또한|그러나|한편|반면|따라서|특히|나아가|동시에|그럼에도|실제로|이어서|예를 들어),?\s+)?(?:이들(?:은|의|이|에|에게)?\s|이는\s|이 (?!장|절|표|논문)[가-힣]{1,6}(?:은|는|이|가|을|를|의|에|에서|로|으로|와|과)?\s|같은 (?:연구|자료|글|조사|기사|논문|저자)|해당 |그(?:는|들은)\s|위 (?:후기|연구|결과|자료))/;
/** 후기 분석이 들어간 뒤에는 맞지 않는 말 */
const STALE = /(?:사용 후|후기|평가|소비자|소비|제품|구매)[^.]{0,60}(?:확보되지 않|확보하지 못|비어 있|아직 충분하지 않|자료 보완|추가로 확보|수집되지 않)/;

export type TidyStart = { blocks: string[]; footnotes: Footnote[]; tasks: TidyTask[]; notes: string[] };

export function startTidy(input: { projectId: string; blocks: string[]; footnotes: Footnote[]; sources: Source[]; reviews: Review[]; review: ReviewSection[] }): TidyStart {
  const notes: string[] = [];
  const footnotes = [...input.footnotes];
  const tasks: TidyTask[] = [];
  let blocks = plainForm(input.blocks);

  // 3장: 3.1 은 앱 숫자로 다시 쓰고, 3.2~3.4 는 소절을 새로 짠다
  const noteOf = new Map(footnotes.map((f) => [f.id, citesOf(f).map((c) => c.sourceId)]));
  const cited = new Set([...fromBlocks(blocks).matchAll(MARK_RE)].flatMap((m) => noteOf.get(m[1]) ?? []));
  let where = places(blocks);
  const method = where.find((p) => p.level === 1 && /연구\s*(의\s*)?(방법|설계)/.test(p.top))?.chapter;
  const hasReviews = input.reviews.some(countable);
  const filled: { at: string; part: MethodPart }[] = [];
  if (!method) notes.push("‘연구 방법’ 장을 찾지 못해 3장 정리는 건너뛰었어요.");
  else {
    const out: string[] = [];
    let skipping = false;
    let marks = 0;
    const done = new Set<string>();
    blocks.forEach((b, i) => {
      const p = where[i];
      if (p.level === 1 || p.level === 2) skipping = false;
      if (skipping) {
        marks += [...b.matchAll(MARK_RE)].length;
        return;
      }
      out.push(b);
      if (p.chapter !== method || p.level !== 2) return;
      if (/자료\s*수집|연구\s*대상/.test(p.section) && !done.has("material")) {
        const fresh = materialBlocks(input.projectId, input.sources, cited);
        if (!fresh.length) return;
        done.add("material");
        out.push(...fresh);
        skipping = true;
        return;
      }
      const m = METHOD.find((x) => x.match.test(p.section) && !done.has(x.parts[0].key));
      if (!m || !hasReviews) return;
      done.add(m.parts[0].key);
      skipping = true;
      for (const part of m.parts) {
        const slot = `⟦M:${part.key}⟧`;
        out.push(`### ${part.heading}`, slot);
        filled.push({ at: slot, part });
        const t = methodTable(part.key, input.reviews);
        if (t) out.push(t);
      }
    });
    blocks = out;
    if (!hasReviews) notes.push("확정한 소비자 후기가 없어 3.2~3.4절과 4장 후기 분석은 건너뛰었어요.");
    if (marks) notes.push(`3장에서 다시 쓴 부분에 달려 있던 각주 ${marks}개는 각주 목록에 그대로 있어요 (본문 표시만 빠짐).`);
  }

  // 4장: 절 끝에 후기 분석 (다시 실행하면 예전 것을 바꿔 넣음)
  where = places(blocks);
  const drop = new Set<number>();
  let inside = false;
  blocks.forEach((b, i) => {
    if (where[i].level) inside = b.startsWith(REVIEW_HEAD);
    if (inside) drop.add(i);
  });
  blocks = blocks.filter((_, i) => !drop.has(i));
  where = places(blocks);
  const quotes: ReviewQuote[] = [];
  const put = new Set<string>();
  const next: string[] = [];
  const close = (section: string, chapter: number) => {
    const key = chapter === 4 && section ? reviewKeyOf(section) : null;
    const found = key && !put.has(key) ? input.review.find((r) => r.key === key) : undefined;
    if (!found) return;
    put.add(found.key);
    next.push(`${REVIEW_HEAD} ${found.title}`, ...found.blocks);
    footnotes.push(...found.footnotes);
    quotes.push(...found.quotes);
  };
  blocks.forEach((b, i) => {
    if (i && (where[i].level === 1 || where[i].level === 2)) close(where[i - 1].section, where[i - 1].chapter);
    next.push(b);
  });
  if (blocks.length) close(where.at(-1)!.section, where.at(-1)!.chapter);
  blocks = next;
  for (const r of input.review) if (!put.has(r.key)) notes.push(`4장에서 ‘${r.title}’에 맞는 절을 찾지 못해 후기 표를 넣지 못했어요.`);
  if (quotes.length) tasks.push({ kind: "quotes", id: "quotes", label: "대표 후기 번역", quotes });
  for (const f of filled)
    tasks.push({ kind: "method", id: `method-${f.part.key}`, label: `3장 ‘${f.part.heading}’ 다시 쓰기`, at: blocks.indexOf(f.at), part: f.part.key, fallback: methodFacts(f.part.key, input.reviews).join(" ") });

  // 문단: 앞이 빠진 첫 문장, [보완 필요], 후기 분석과 어긋나는 말
  where = places(blocks);
  const source = new Map(footnotes.map((f) => [f.id, citesOf(f).map((c) => c.sourceId)]));
  const own = new Set<number>();
  let review = false;
  blocks.forEach((b, i) => {
    if (where[i].level) review = b.startsWith(REVIEW_HEAD);
    if (review) own.add(i);
  });
  blocks.forEach((b, i) => {
    if (!isProse(b) || own.has(i)) return;
    const sentences = splitSentences(b);
    const flagged = sentences.flatMap((s, n) => (s.text.includes(NEED) || (put.size && where[i].chapter >= 4 && STALE.test(s.text)) ? [n] : []));
    const subject = DANGLING.test(b);
    if (!flagged.length && !subject) return;
    const before = blocks.slice(0, i).findLastIndex((x) => isProse(x));
    // 앞 문단이 같은 소제목 안에 있을 때만 이어지는 말로 봄
    const joined = before >= 0 && where[before].head === where[i].head && where[before].chapter === where[i].chapter;
    tasks.push({
      kind: "para",
      id: `para-${i}`,
      label: `${where[i].chapter}장 ‘${where[i].head.slice(0, 24)}’`,
      at: i,
      section: [where[i].top, where[i].section, where[i].head].filter((t, k, all) => t && all.indexOf(t) === k).join(" > "),
      prev: joined ? blocks[before].slice(-900) : "",
      text: b,
      sourceIds: [...new Set([...b.matchAll(MARK_RE)].flatMap((m) => source.get(m[1]) ?? []))].slice(0, 6),
      subject,
      flagged,
    });
  });
  return { blocks, footnotes, tasks, notes };
}

// ── 근거 없는 문장 ─────────────────────────────────────────────────────────────

export const HEDGED = /보인다|보일 수|가능성|추정|짐작|볼 수 있|할 수 있|수도 있|시사|듯하다|것으로 (?:이해|해석|풀이|생각)|필요가? 있|여지가|해야 한다|되어야 한다|한계|과제|볼 수 없|경향을 보|가능하다|필요하다/;

/** AI 가 못 고친 문장을 규칙으로 완화: "~이다." → "~인 것으로 보인다." */
export function soften(sentence: string): string {
  const marks = [...sentence.matchAll(MARK_RE)].map((m) => m[0]).join("");
  const t = dropNeed(sentence.replace(MARK_RE, "")).trim();
  // 본 연구·본 장이 한 일을 말하는 문장은 추측으로 바꾸지 않음
  if (HEDGED.test(t) || /^(?:이에 |따라서 )?본 (?:장|절|연구|논문)(?:은|는|의|에서|이|가)/.test(t)) return t + marks;
  const rules: [RegExp, string][] = [
    [/하였다\.$|했다\.$/, "한 것으로 보인다."],
    [/되었다\.$|됐다\.$/, "된 것으로 보인다."],
    [/이었다\.$|였다\.$/, "인 것으로 보인다."],
    [/이다\.$/, "인 것으로 보인다."],
    [/있다\.$/, "있는 것으로 보인다."],
    [/없다\.$/, "없는 것으로 보인다."],
    [/않는다\.$|않다\.$/, "않는 것으로 보인다."],
    [/한다\.$/, "하는 것으로 보인다."],
    [/된다\.$/, "되는 것으로 보인다."],
    [/진다\.$/, "지는 것으로 보인다."],
    [/인다\.$/, "이는 것으로 보인다."],
    [/난다\.$/, "나는 것으로 보인다."],
    [/는다\.$/, "는 것으로 보인다."],
    [/크다\.$/, "큰 것으로 보인다."],
    [/높다\.$/, "높은 것으로 보인다."],
    [/낮다\.$/, "낮은 것으로 보인다."],
  ];
  const hit = rules.find(([re]) => re.test(t));
  return (hit ? t.replace(hit[0], hit[1]) : t) + marks;
}

/** 문단의 [보완 필요] 문장을 규칙만으로 정리 (AI 없이 마무리할 때) */
export function softenBlock(block: string, section: string): { text: string; gaps: Gap[] } {
  if (!block.includes(NEED)) return { text: block, gaps: [] };
  if (!isProse(block)) return { text: dropNeed(block), gaps: [{ section, text: dropNeed(block).replace(MARK_RE, "").slice(0, 300) }] };
  const gaps: Gap[] = [];
  const text = splitSentences(block)
    .map((s) => {
      if (!s.text.includes(NEED)) return s.text;
      gaps.push({ section, text: gapText(s.text) });
      return soften(s.text);
    })
    .join(" ");
  return { text, gaps };
}

export const gapText = (sentence: string) => `근거 자료 필요: “${dropNeed(sentence.replace(MARK_RE, "")).trim().slice(0, 300)}”`;

export type TidyCount = { need: number; chars: number };
export const measure = (body: string): TidyCount => ({ need: needCount(body), chars: countChars(body) });

/** 초록을 쓸 때 보는 본문 요약본: 절마다 앞뒤를 남겨 budget 글자 안으로 */
export function digest(body: string, budget: number): string {
  if (body.length <= budget) return body.replace(MARK_RE, "");
  const parts: { head: string; text: string; chapter: number }[] = [];
  const blocks = toBlocks(body);
  const where = places(blocks);
  blocks.forEach((b, i) => {
    if (where[i].level) parts.push({ head: b, text: "", chapter: where[i].chapter });
    else if (parts.length) parts.at(-1)!.text += `${b.replace(MARK_RE, "")}\n`;
  });
  // 분석 결과·결론은 두 배로
  const weight = (p: (typeof parts)[number]) => (p.chapter >= 4 || p.chapter === 1 ? 2 : 1);
  const total = parts.filter((p) => p.text).reduce((a, p) => a + weight(p), 0) || 1;
  return parts
    .map((p) => {
      const max = Math.floor((budget / total) * weight(p) * 0.95);
      const text = p.text.length > max ? `${p.text.slice(0, Math.floor(max * 0.65))} … ${p.text.slice(-Math.floor(max * 0.3))}` : p.text;
      return `${p.head}\n${text}`.trim();
    })
    .join("\n\n");
}
