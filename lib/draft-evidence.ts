import { chapter4Of, CHAPTER4, regionOf } from "./chapter4";
import { stripMarks } from "./draft-parts";
import { materialTypeOf } from "./material-type";
import { stripNumber, type OutlineItem } from "./outline-plan";
import { pct, type Review } from "./review-types";
import type { Source } from "./types";

// 절의 성격에 따라 무엇을 근거로 쓸지 정하고, 그 근거를 글로 만든다. (순수 함수 — 자료를 읽기만 함)
// 근거 번호: S1… 채택 자료(각주) · D 연구 설계 · M 앞에서 쓴 원고 · F 앱의 자료 처리 기록(실제 숫자)

/**
 * intro = 장 도입 · design = 연구 목적·문제·범위 · method = 연구 방법 장 · conclusion = 결론 장
 * → 연구 설계와 앞 원고가 주된 근거. literature = 나머지 → 채택 자료가 근거
 */
export type EvidenceMode = "intro" | "design" | "method" | "conclusion" | "literature";

export function evidenceMode(items: OutlineItem[], item: OutlineItem): EvidenceMode {
  if (item.role === "intro") return "intro";
  const top = items.find((i) => i.chapter === item.chapter)?.title ?? "";
  if (/결론|맺음말|나가며/.test(top)) return "conclusion";
  if (/연구\s*(의\s*)?(방법|설계)/.test(top)) return "method";
  if (item.chapter === 0 && item.role === "section" && /목적|연구\s*문제|연구\s*질문|범위|방법|구성|가설/.test(item.title)) return "design";
  return "literature";
}

const isAdopted = (s: Source) => s.classification?.decision?.status === "adopted";
const count = <T>(list: T[], key: (x: T) => string) => {
  const m = new Map<string, number>();
  for (const x of list) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
};
const line = (rows: [string, number][], total: number) => rows.map(([k, v]) => `${k} ${v}개(${pct(v, total)})`).join(", ");

function channelOf(s: Source) {
  const o = `${s.origin} ${s.bib?.kciId ?? ""}`.toLowerCase();
  if (/kci\.go\.kr/.test(o) || s.bib?.kciId) return "KCI(한국학술지인용색인)";
  if (/cnki/.test(o)) return "CNKI";
  if (/kiss\.kstudy/.test(o)) return "KISS";
  if (/dbpia/.test(o)) return "DBpia";
  if (/riss\.kr/.test(o)) return "RISS";
  if (/scienceon/.test(o)) return "ScienceON";
  if (s.type === "youtube" || /youtu\.?be/.test(o)) return "유튜브";
  if (/^https?:/.test(o) && !/drive\.google/.test(o)) return "그 밖의 웹 사이트(기사·보고서·블로그 등)";
  if (/drive\.google/.test(o) || s.bib?.pdf) return "연구자가 모아 둔 원문 파일(구글 드라이브)";
  return "직접 입력·파일";
}

const GRADES = "5등급 = 연구 질문에 바로 답하는 핵심 근거, 4등급 = 직접 관련, 3등급 = 부분적으로 관련, 2등급 = 배경 정도, 1등급 = 거의 무관";

/** 앱에 실제로 저장된 기록을 센 것. AI 는 여기 있는 숫자만 쓸 수 있다 */
export function collectionFacts(projectId: string, all: Source[], reviews: Review[]): string {
  const own = all.filter((s) => s.projectId === projectId);
  const list = own.length ? own : all;
  const adopted = list.filter(isAdopted);
  const outside = all.filter(isAdopted).length - adopted.length;
  const status = (v: string | undefined) => list.filter((s) => (s.classification?.decision?.status ?? "") === (v ?? "")).length;
  const undecided = list.length - status("adopted") - status("held") - status("excluded");
  const judged = list.filter((s) => (s.classification?.relevance ?? 0) > 0);
  const type = (s: Source) => materialTypeOf(s) ?? "유형 확인 필요";
  const describe = (name: string, set: Source[]) => {
    if (!set.length) return [];
    const years = set.map((s) => Number(s.bib?.year?.match(/\d{4}/)?.[0])).filter((y) => y > 1900 && y < 2100);
    const grades = [5, 4, 3, 2, 1].map((g): [string, number] => [`${g}등급`, set.filter((s) => s.classification?.relevance === g).length]).filter(([, v]) => v);
    const none = set.filter((s) => !s.classification?.relevance).length;
    return [
      `- ${name} 국가별: ${line(count(set, (s) => (regionOf(s) === "중국" ? "중국에서 나온 자료" : "한국에서 나온 자료")), set.length)}`,
      `- ${name} 종류별: ${line(count(set, type), set.length)}`,
      `- ${name} 국가·종류별: ${count(set, (s) => `${regionOf(s) === "중국" ? "중국" : "한국"} ${type(s)}`).map(([k, v]) => `${k} ${v}개`).join(", ")}`,
      `- ${name} 관련도: ${[...line(grades, set.length).split(", ").filter(Boolean), none ? `관련도 판단 기록 없음 ${none}개` : ""].filter(Boolean).join(", ")}`,
      years.length ? `- ${name} 발행 연도: ${Math.min(...years)}년~${Math.max(...years)}년 (연도가 적힌 ${years.length}개 기준)` : "",
    ];
  };
  const days = list.map((s) => s.createdAt?.slice(0, 10)).filter(Boolean).sort();
  const ch4 = CHAPTER4.map((c) => `${c.label} ${adopted.filter((s) => chapter4Of(s.classification).some((x) => x.id === c.id)).length}개`).join(", ");
  const byCountry = (set: Review[]) => count(set, (r) => r.country || "국가 미기재").map(([k, v]) => `${k} ${v}건`).join(", ");
  const confirmed = reviews.filter((r) => r.status === "confirmed" && r.adDecision !== "광고");
  return [
    "[자료 수집]",
    `- 이 연구의 자료 목록에 모은 자료: 모두 ${list.length}개`,
    days.length ? `- 앱에 자료를 등록한 기간: ${days[0]} ~ ${days.at(-1)}` : "",
    `- 수집 경로별: ${line(count(list, channelOf), list.length)}`,
    "- 아래 국가 구분은 자료가 나온 곳(원문 폴더, 없으면 제목의 언어·출처) 기준임. 자료가 다루는 나라가 아님",
    ...describe("전체 자료", list),
    "[분류·선정 절차]",
    `- 관련도 5등급 기준: ${GRADES}`,
    `- 관련도 판단: AI 가 자료의 제목과 본문 앞부분(최대 2,000자)을 연구 목적·키워드·연구 문제·목차에 비추어 1차로 등급·관련 목차·키워드를 제안함. 기록이 있는 자료 ${judged.length}개`,
    "- 채택 결정: AI 제안은 참고이고, 연구자가 자료마다 채택·보류·제외를 정함. 원고의 근거로는 채택 자료만 씀",
    `- 연구자 결정 결과: 채택 ${adopted.length}개, 보류 ${status("held")}개, 제외 ${status("excluded")}개, 아직 정하지 않음 ${undecided}개`,
    ...describe("채택 자료", adopted),
    outside > 0 ? `- 이 목록 밖(공통 자료함 등)에서 채택해 함께 근거로 쓰는 자료: ${outside}개` : "",
    adopted.length ? `- 채택 자료를 4장 비교 항목과 연결한 수(토픽·키워드 기준, 한 자료가 여러 항목에 들어갈 수 있음): ${ch4}` : "",
    "[소비자 후기]",
    reviews.length
      ? `- 수집한 후기 ${reviews.length}건 (${byCountry(reviews)}; 플랫폼 ${count(reviews, (r) => r.platform || "미기재").map(([k, v]) => `${k} ${v}건`).join(", ")}). 이 가운데 연구자가 분류를 확정해 집계하는 후기 ${confirmed.length}건${confirmed.length ? ` (${byCountry(confirmed)})` : ""}`
      : "- 앱에 저장된 소비자 후기: 0건. 후기를 수집·분석했다고 쓰면 안 됨",
    "[앱에 기록이 없는 것 — 쓰려면 [보완 필요]로 표시]",
    "- 검색어, 검색 날짜, 제외 사유, 분석 대상 제품의 이름·수·선정 기준, 코딩 참여자 수, 신뢰도 검증 결과",
  ]
    .filter(Boolean)
    .join("\n");
}

/** 원고에서 이 절보다 앞에 있는 글. 길면 절마다 앞뒤만 남겨 budget 글자 안으로 */
export function earlierText(body: string, item: OutlineItem, items: OutlineItem[], budget: number): string {
  const same = (t: string) => stripNumber(t).replace(/[\s\p{P}\p{S}]/gu, "").toLowerCase();
  const blocks: { chapter: number; head: string; text: string }[] = [];
  let chapter = -1;
  for (const l of stripMarks(body).split("\n")) {
    const m = l.match(/^(#{1,3})\s+(.+)$/);
    if (m) {
      if (m[1].length === 1) chapter++;
      blocks.push({ chapter, head: l.trim(), text: "" });
    } else if (blocks.length) blocks.at(-1)!.text += `${l}\n`;
  }
  const mine = blocks.findIndex((b) => b.chapter === item.chapter && same(b.head) === same(item.title));
  // 원고에 이 절이 아직 없으면: 앞 장들 + 같은 장에서 목차상 앞에 있는 절
  const earlier = new Set(items.slice(0, items.indexOf(item)).filter((i) => i.chapter === item.chapter).map((i) => same(i.title)));
  const list = (mine >= 0 ? blocks.slice(0, mine) : blocks.filter((b) => b.chapter < item.chapter || (b.chapter === item.chapter && earlier.has(same(b.head)))))
    .map((b) => ({ ...b, text: b.text.trim() }))
    .filter((b) => b.text || b.head.startsWith("# "));
  const written = list.filter((b) => b.text).length;
  if (!written) return "";
  const each = Math.floor(budget / written);
  return list
    .map((b) => `${b.head}\n${b.text.length > each ? `${b.text.slice(0, Math.floor(each * 0.6))}\n…(줄임)…\n${b.text.slice(-Math.floor(each * 0.4))}` : b.text}`.trim())
    .join("\n\n");
}

const COMMON = /^(연구|분석|비교|특성|개념|소비|소비자|한국|중국|한중|요인|검토|관점|환경|종합적|논의|수면|건강식품|배경|필요성)$/;

/** 절 제목과 자료(제목·토픽·키워드·요약)가 얼마나 맞는지. 배정된 자료가 적은 절에서 채택 자료 전체를 이 순서로 찾는다 */
export function matchScore(item: OutlineItem, s: Source): number {
  const c = s.classification;
  const words = item.title
    .split(/[\s·,()]+/)
    .map((w) => w.replace(/(에서|으로|에|의|과|와|및|을|를|은|는|이|가|로)$/, ""))
    .filter((w) => w.length > 1 && !COMMON.test(w));
  const strong = `${s.title} ${c?.decision?.finalTopic || c?.topic || ""} ${(c?.decision?.finalKeywords?.length ? c.decision.finalKeywords : (c?.keywords ?? [])).join(" ")}`.toLowerCase();
  const weak = (c?.summary ?? "").toLowerCase();
  let score = 0;
  for (const w of new Set(words)) score += strong.includes(w.toLowerCase()) ? 3 : weak.includes(w.toLowerCase()) ? 1 : 0;
  const ch4 = CHAPTER4.find((x) => item.title.replace(/\s/g, "").includes(x.label.replace(/\s/g, "")));
  if (ch4 && chapter4Of(c).some((x) => x.id === ch4.id)) score += 4;
  const country = /^한국/.test(item.title) ? "국내" : /^중국/.test(item.title) ? "중국" : "";
  if (country && regionOf(s) === country) score += 2;
  return score;
}

const numbers = (t: string) => (t.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "").replace(/^0+(?=\d)/, ""));

/** 문장 속 숫자가 모두 근거 글에 있는지 (장·절 번호는 빼고). 없으면 AI 가 지어냈을 수 있음 */
export function numbersKnown(sentence: string, evidence: string): boolean {
  const known = new Set(numbers(evidence));
  return numbers(sentence.replace(/제?\s*\d+(?:\.\d+)*\s*[장절]/g, "")).every((n) => known.has(n));
}
