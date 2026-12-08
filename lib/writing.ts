import { countChars, NEED } from "./bib";
import type { Bib, DocKind, DocPlan, ThesisDoc } from "./types";

// 논문 집필 흐름 (글쓰기 화면 위쪽): 분량 설정 · 장별 분량 · 집필 단계 · 서지 정보 빈칸 검사
// 화면과 서버가 같이 쓴다.

export const DOC_KIND_LABEL: Record<DocKind, string> = {
  journal: "학술지 논문",
  thesis: "석사 학위논문",
  doctor: "박사 학위논문",
  report: "연구보고서",
};
/** 새로 고르는 칸에 보이는 글 종류 (연구보고서는 예전 원고에만) */
export const PICK_KINDS: DocKind[] = ["journal", "thesis", "doctor"];
/** 학위논문(석사·박사)인지 — 표지·국문초록·목차 쪽을 따로 둠 */
export const isThesisKind = (kind?: string) => kind === "thesis" || kind === "doctor";
/** 출력 양식 기본값: 학위논문(석사·박사) → 학위논문 양식, 나머지 → 학술지 양식 */
export const paperFormOf = (kind?: string): "journal" | "thesis" => (isThesisKind(kind) ? "thesis" : "journal");

/**
 * 글 종류를 고르면 처음 채워지는 기본값 (모두 나중에 바꿀 수 있음).
 * pages = 전체 목표 쪽수(초록·목차·참고문헌 포함), chapterPages = 장별 본문 목표 쪽수.
 */
export const DOC_KIND_PRESET: Record<
  DocKind,
  {
    pages: number;
    chapters: string[];
    chapterPages: number[];
    abstracts: string;
    output: string;
    refs: { min: number; text: string };
    note: string;
  }
> = {
  journal: {
    pages: 20,
    chapters: ["서론", "이론적 배경", "연구 방법", "분석 결과", "결론"],
    chapterPages: [2, 5, 3, 5, 2],
    abstracts: "국문 초록 + 영문 초록",
    output: "학술지 양식 (작은 ＜목 차＞ 표 · 본문 180% · 저자(연도:쪽) 인용)",
    refs: { min: 25, text: "25~40편" },
    note: "학술지 논문 기준 20쪽 · 5장",
  },
  thesis: {
    pages: 60,
    chapters: ["서론", "이론적 배경", "연구 방법", "분석 결과", "결론"],
    chapterPages: [6, 18, 6, 18, 5],
    abstracts: "국문 초록 + 영문 초록 (중문 초록 선택)",
    output: "외대 학위논문 양식 (표지·국문초록·목차 쪽 따로 · 본문 180%)",
    refs: { min: 60, text: "60~100편" },
    note: "석사 학위논문 기준 60쪽 · 5장",
  },
  doctor: {
    pages: 120,
    chapters: ["서론", "이론적 배경", "선행연구 검토", "연구 방법", "분석 결과", "결론"],
    chapterPages: [8, 28, 14, 12, 40, 8],
    abstracts: "국문 초록 + 영문 초록 (중문 초록 선택)",
    output: "외대 학위논문 양식 (표지·국문초록·목차 쪽 따로 · 본문 180%)",
    refs: { min: 120, text: "120편 이상" },
    note: "박사 학위논문 기준 120쪽 · 6장",
  },
  report: {
    pages: 30,
    chapters: ["서론", "현황", "분석 방법", "분석 결과", "시사점", "결론"],
    chapterPages: [3, 6, 4, 8, 5, 2],
    abstracts: "요약",
    output: "연구보고서 (목차 없음)",
    refs: { min: 20, text: "20~40편" },
    note: "연구보고서 기준 30쪽 · 6장",
  },
};

export function presetPlan(kind: DocKind): DocPlan {
  const p = DOC_KIND_PRESET[kind];
  const per = pageCharsOf(kind);
  return { kind, chapters: p.chapterPages.length, targets: p.chapterPages.map((n) => Math.round((n * per) / 100) * 100), pages: p.pages };
}

/** 참고문헌 권장 편수 */
export const recommendedRefs = (kind?: DocKind) => DOC_KIND_PRESET[kind ?? "journal"].refs;

/** 장 수를 바꿀 때: 있는 목표는 두고, 늘어난 장은 마지막 본론 장 목표로 채움 */
export function resizePlan(plan: DocPlan, chapters: number): DocPlan {
  const n = Math.min(20, Math.max(1, Math.round(chapters)));
  const fill = plan.targets[Math.max(0, plan.targets.length - 2)] ?? 5000;
  return { ...plan, chapters: n, targets: Array.from({ length: n }, (_, i) => plan.targets[i] ?? fill) };
}

/** 본문을 장("# ")별로 나눠 지금 쓴 글자 수 (장 앞의 글은 첫 장에 넣음) */
export function chapterChars(body: string): { title: string; chars: number }[] {
  const out: { title: string; chars: number }[] = [];
  let lead = "";
  let cur: { title: string; text: string } | null = null;
  const flush = () => cur && out.push({ title: cur.title, chars: countChars(cur.text) });
  for (const line of body.split("\n")) {
    const h = line.match(/^#\s+(.+)$/);
    if (h) {
      flush();
      cur = { title: h[1].trim(), text: "" };
    } else if (cur) cur.text += `${line}\n`;
    else lead += `${line}\n`;
  }
  flush();
  if (lead.trim()) {
    if (out[0]) out[0].chars += countChars(lead);
    else out.push({ title: "(장 제목 없음)", chars: countChars(lead) });
  }
  return out;
}

/** 자료 서지 정보에서 빠진 칸 (참고문헌에 [보완 필요]로 나오는 것) */
export function missingBib(s: { type?: string; bib?: Bib | null }): string[] {
  const b = s.bib;
  const miss: string[] = [];
  if (!b?.authors?.trim()) miss.push("저자");
  if (!b?.year?.trim()) miss.push("연도");
  if (b?.materialType === "학위논문") {
    if (!b.publisher?.trim()) miss.push("대학원");
    if (!b.journal?.trim()) miss.push("학위 구분");
    return miss;
  }
  const kind = b?.kind ?? (s.type === "pdf" ? "article" : "web");
  if (kind === "article" && !b?.journal?.trim()) miss.push("학술지");
  if (kind === "book" && !b?.publisher?.trim()) miss.push("출판사");
  return miss;
}

export const STAGES = ["준비", "초록", "본문 집필", "참고문헌", "양식 적용", "최종 확인"] as const;
export type Stage = (typeof STAGES)[number];

/** 단계마다 다 됐는지 (원고 하나 기준). 화면은 저장된 원고와 지금 원고를 함께 봐서 ‘저장✓ / 저장 전’ 을 나눈다 */
export function stageDone(doc: Pick<ThesisDoc, "title" | "author" | "body" | "abstract" | "keywords" | "plan" | "marks">, references: string[]): Record<Stage, boolean> {
  return {
    준비: !!(doc.title.trim() && doc.author.trim() && doc.plan),
    초록: !!(doc.abstract?.trim() && doc.keywords?.trim()),
    "본문 집필": /^#\s+\S/m.test(doc.body) && countChars(doc.body) > 0,
    참고문헌: references.length > 0 && !references.some((r) => r.includes(NEED)),
    "양식 적용": !!doc.marks?.formatAt,
    "최종 확인": !!doc.marks?.finalAt,
  };
}

export const STAGE_HINT: Record<Stage, string> = {
  준비: "제목·이름을 쓰고 글 종류(학술지·석사·박사)와 분량을 정해 저장",
  초록: "국문 초록과 주제어를 쓰고 저장",
  "본문 집필": "장(#)으로 나눠 본문을 쓰고 저장",
  참고문헌: "‘자료로 각주’로 출처를 달고, 서지 정보 [보완 필요]를 모두 채움",
  "양식 적용": "출력 탭에서 HWPX·DOCX·PDF 중 하나로 내보냄",
  "최종 확인": "‘최종 원고’ 화면에서 끝까지 읽고 ‘최종 확인 완료’를 누름",
};

/** 목차 기본값: 학술지(작은 ＜목 차＞ 표)·학위논문은 켬, 연구보고서만 끔 */
export const tocDefault = (doc: { plan?: { kind: string } }) => doc.plan?.kind !== "report";

// ── 분량: 학술지 A4 쪽수 어림 ─────────────────────────────────────────────────────
/** 학술지 A4 한 쪽에 들어가는 본문 글자 수 (어림) */
export const PAGE_CHARS = 1600;
/** 목표 쪽수 (학술지 20쪽) */
export const TARGET_PAGES = 20;
/**
 * 외대 학위논문 양식(template.hwpx) 한 쪽의 본문 글자 수 (어림).
 * A4 · 좌우 여백 30mm(글 너비 150mm) · 한컴바탕 10pt 자간 -11% · 줄 간격 180% → 한 쪽 36줄.
 * ‘AI 논문’ 원고(16,496자, 장·절 제목·표 포함)를 줄 단위로 배치해 보니 10.5쪽 → 1쪽 ≈ 1,570자 (2026-12-07).
 */
export const THESIS_PAGE_CHARS = 1570;
/** 글 종류에 맞는 한 쪽 글자 수 (학위논문 = 외대 양식, 나머지 = 학술지 A4) */
export const pageCharsOf = (kind?: DocKind) => (isThesisKind(kind) ? THESIS_PAGE_CHARS : PAGE_CHARS);
export const pagesOf = (chars: number, kind?: DocKind) => Math.floor((chars / pageCharsOf(kind)) * 10) / 10;
/** 전체 목표 쪽수: 분량 설정의 쪽수 → 장별 목표 합 → 20쪽 */
export const goalPagesOf = (plan?: DocPlan) =>
  plan?.pages || (plan?.targets.length ? Math.round(plan.targets.reduce((a, b) => a + b, 0) / pageCharsOf(plan.kind)) : TARGET_PAGES);

/** 본문의 장(#)·절(##) 제목 줄 */
export function outlineHeadings(body: string) {
  return body
    .split("\n")
    .filter((l) => /^#{1,2}\s+\S/.test(l))
    .map((l) => l.trim());
}

/** 목차 글("# 장" / "## 절" 줄)에서 장 제목만 */
export const outlineChapters = (draft: string) =>
  draft
    .split("\n")
    .map((l) => l.match(/^#\s+(.+)$/)?.[1].trim())
    .filter((t): t is string => !!t);

// ── AI 집필 ④ 검토: 규칙으로 먼저 찾기 (키 없어도 됨) ─────────────────────────────────
export const REVIEW_KIND_LIST = ["중복", "계획형 문장", "근거 없는 주장"] as const;
export type ReviewKind = (typeof REVIEW_KIND_LIST)[number];
export type ReviewIssue = { kind: ReviewKind; quote: string; why: string; fix: string; where: string; by: "규칙" | "AI" };

const NOTE_RE = /\[\^[a-z0-9]{4,12}\]/g;
export type Sentence = { text: string; hasNote: boolean; where: string; chapter: number };

/** 본문 문장들 (제목·표·<표> 줄 빼고). text 는 각주 표시를 뺀 문장 */
export function sentencesOf(body: string): Sentence[] {
  const out: Sentence[] = [];
  let where = "";
  let chapter = 0;
  for (const block of body.split(/\n\s*\n/)) {
    const line = block.trim();
    if (!line) continue;
    const h = line.match(/^(#{1,3})\s+(.+)$/);
    if (h) {
      if (h[1].length === 1) chapter++;
      where = h[2].trim();
      continue;
    }
    if (line.startsWith("|") || /^<표\s*\d*>/.test(line)) continue;
    for (const raw of line.split(/(?<=[.?!])\s+/)) {
      const t = raw.trim();
      if (t.length < 8) continue;
      out.push({ text: t.replace(NOTE_RE, "").trim(), hasNote: t.includes("[^"), where: where || "(장 없음)", chapter });
    }
  }
  return out;
}

const PLAN_RE = /(할|볼|하고자|살펴볼|분석할|논의할|제시할|검토할|밝힐|다룰)\s?(것이다|예정이다)|하고자 한다|하고자 하였다|할 예정이다/;
const CLAIM_RE = /\d|%|증가|감소|급증|급성장|확대|대부분|대다수|많은|높은|낮은|크게|나타났다|밝혀졌다|알려져|입증|확인되었다|증명/;
const norm = (t: string) => t.replace(/[\s\p{P}]/gu, "");

export function ruleReview(body: string): ReviewIssue[] {
  const list = sentencesOf(body);
  const lastChapter = Math.max(1, ...list.map((s) => s.chapter));
  const issues: ReviewIssue[] = [];
  const seen = new Map<string, Sentence>();
  for (const s of list) {
    const key = norm(s.text);
    if (key.length >= 20) {
      const first = seen.get(key);
      if (first)
        issues.push({ kind: "중복", quote: s.text, where: s.where, by: "규칙", why: `‘${first.where}’의 문장과 같아요.`, fix: "한쪽을 지우거나 다른 내용으로 바꿔요." });
      else seen.set(key, s);
    }
    // 서론(첫 장)의 연구 목적 문장은 괜찮음
    if (s.chapter > 1 && PLAN_RE.test(s.text))
      issues.push({
        kind: "계획형 문장",
        quote: s.text,
        where: s.where,
        by: "규칙",
        why: s.chapter === lastChapter ? "결론에서 앞으로 할 일처럼 썼어요." : "본론에서 하지 않은 일을 계획처럼 썼어요.",
        fix: "실제로 한 분석·결과를 ‘~하였다’, ‘~으로 나타났다’로 쓰거나, 후속 연구 제언으로 옮겨요.",
      });
    if (!s.hasNote && !s.text.includes(NEED) && !s.text.includes("[확인 필요]") && CLAIM_RE.test(s.text) && s.chapter !== lastChapter)
      issues.push({ kind: "근거 없는 주장", quote: s.text, where: s.where, by: "규칙", why: "수치·단정 표현이 있는데 각주(출처)가 없어요.", fix: "채택 자료로 각주를 달거나, 근거가 없으면 [보완 필요]를 붙여요." });
  }
  return issues;
}
