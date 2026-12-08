import { guessRegion } from "./material-type";
import type { Bib, Classification } from "./types";

// 자료 분석 화면(서가)에서 쓰는 분류: 국가(한국·중국) · 자료 종류 묶음 · Ⅳ장 비교 항목
// Ⅳ장 항목은 자료에 실제로 들어 있는 값(연구자가 정한 토픽·키워드, 없으면 AI 토픽·키워드)으로만 연결한다.
// 맞는 낱말이 없으면 ‘미배정’ — 지어내지 않는다.

type Item = { title: string; origin?: string; bib?: Bib | null; classification?: Classification | null };

/** 국가: 드라이브 폴더(원문 경로·분류)의 국내/중국 → 없으면 제목 글자·CNKI 로 짐작 */
export function regionOf(s: Item): "국내" | "중국" {
  const p = s.bib?.pdf?.path ?? s.bib?.category ?? "";
  if (/(^|\/|\s)중국(\/|\s|$)/.test(p)) return "중국";
  if (/(^|\/|\s)국내(\/|\s|$)/.test(p)) return "국내";
  return guessRegion({ title: s.title, origin: s.origin ?? "" });
}

/** 자료 종류 묶음 (서가 버튼) */
export const KIND_GROUPS = [
  { id: "thesis", label: "학위논문", types: ["학위논문"] },
  { id: "journal", label: "학술지", types: ["학술지논문"] },
  { id: "report", label: "보고서", types: ["보고서·통계"] },
  { id: "news", label: "기사", types: ["신문기사·웹자료"] },
  { id: "etc", label: "그 밖", types: [] as string[] },
] as const;
export type KindGroup = (typeof KIND_GROUPS)[number]["id"];
export function kindGroupOf(materialType: string | null | undefined): KindGroup {
  const g = KIND_GROUPS.find((k) => (k.types as readonly string[]).includes(materialType ?? ""));
  return g?.id ?? "etc";
}

/** Ⅳ장 비교 항목 (연구 설정 목차 4.1~4.5) 과 연결 낱말 */
export const CHAPTER4 = [
  {
    id: "product",
    label: "제품 특성",
    heading: "4.1",
    words: ["제품 특성", "제품특성", "구매속성", "구매 속성", "성분", "원료", "제형", "품질", "가격", "패키지", "포장", "디자인", "브랜드"],
  },
  {
    id: "motive",
    label: "구매 동기",
    heading: "4.2",
    words: ["구매 동기", "구매동기", "구매의도", "구매 의도", "구매의향", "구매 의향", "선택기준", "선택 기준", "구매행동", "구매 행동", "효과기대", "소비가치", "소비 가치", "계획된 행동", "계획행동", "목표지향"],
  },
  {
    id: "info",
    label: "정보 탐색",
    heading: "4.3",
    words: ["정보 탐색", "정보탐색", "정보 원천", "신뢰", "안전", "SNS", "소셜", "후기", "리뷰", "광고", "인플루언서", "콘텐츠", "입소문", "口碑", "小红书"],
  },
  {
    id: "experience",
    label: "이용 경험",
    heading: "4.4",
    words: ["이용 경험", "사용 경험", "구매경험", "구매 경험", "소비자 경험", "만족", "재구매", "충성도", "소비자 평가", "체감"],
  },
  {
    id: "wellness",
    label: "웰니스 가치",
    heading: "4.5",
    words: ["웰니스", "wellness", "라이프스타일", "건강인식", "건강 인식", "건강 가치", "자기관리", "자기 관리", "삶의 질", "养生", "가치지향"],
  },
] as const;
export type Chapter4Id = (typeof CHAPTER4)[number]["id"];

/**
 * 자료가 Ⅳ장의 어느 비교 항목에 쓰이는지 + 근거 낱말.
 * 1) 토픽이 ‘4.2 구매 동기…’처럼 Ⅳ장 절이면 그 항목(목차 배정)
 * 2) 아니면 토픽·키워드에 항목 낱말이 있으면 그 항목(키워드)
 */
export function chapter4Of(c: Classification | null | undefined): { id: Chapter4Id; label: string; by: string }[] {
  if (!c) return [];
  const topic = c.decision?.finalTopic || c.topic || "";
  const keywords = c.decision?.finalKeywords?.length ? c.decision.finalKeywords : (c.keywords ?? []);
  const out: { id: Chapter4Id; label: string; by: string }[] = [];
  for (const it of CHAPTER4) {
    // 목차 절 번호(4.1 …) 또는 항목 이름이 토픽에 그대로 있으면 목차 배정
    if (topic && (topic.trim().startsWith(it.heading) || topic.includes(it.label))) {
      out.push({ id: it.id, label: it.label, by: `토픽 ‘${topic}’` });
      continue;
    }
    const hay = [topic, ...keywords];
    const hit = it.words.find((w) => hay.some((h) => h.toLowerCase().includes(w.toLowerCase())));
    if (hit) {
      const where = keywords.find((k) => k.toLowerCase().includes(hit.toLowerCase())) ?? topic;
      out.push({ id: it.id, label: it.label, by: `키워드 ‘${where}’` });
    }
  }
  return out;
}
