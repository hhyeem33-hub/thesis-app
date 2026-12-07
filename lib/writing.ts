import { countChars, NEED } from "./bib";
import type { Bib, DocKind, DocPlan, ThesisDoc } from "./types";

// 논문 집필 흐름 (글쓰기 화면 위쪽): 분량 설정 · 장별 분량 · 집필 단계 · 서지 정보 빈칸 검사
// 화면과 서버가 같이 쓴다.

export const DOC_KIND_LABEL: Record<DocKind, string> = { thesis: "학위논문", journal: "학술지 논문", report: "연구보고서" };

/** 고르면 처음 채워지는 장 수·장별 목표 글자 수 (나중에 숫자로 바꿀 수 있음) */
export const DOC_KIND_PRESET: Record<DocKind, { chapters: number; total: number; note: string }> = {
  thesis: { chapters: 5, total: 80_000, note: "석사 학위논문 기준 5장 · 약 8만 자" },
  journal: { chapters: 5, total: 20_000, note: "학술지 투고 기준 5장 · 약 2만 자" },
  report: { chapters: 6, total: 40_000, note: "연구보고서 기준 6장 · 약 4만 자" },
};

export function presetPlan(kind: DocKind): DocPlan {
  const { chapters, total } = DOC_KIND_PRESET[kind];
  // 서론·결론은 짧게, 본론은 길게 (서론 15% · 결론 10% · 나머지 고르게)
  const weights = Array.from({ length: chapters }, (_, i) => (i === 0 ? 1.5 : i === chapters - 1 ? 1 : 2.5));
  const sum = weights.reduce((a, b) => a + b, 0);
  return { kind, chapters, targets: weights.map((w) => Math.round((total * w) / sum / 500) * 500) };
}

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
  준비: "제목·이름을 쓰고 분량(학위논문·학술지 논문·연구보고서)을 정해 저장",
  초록: "국문 초록과 주제어를 쓰고 저장",
  "본문 집필": "장(#)으로 나눠 본문을 쓰고 저장",
  참고문헌: "‘자료로 각주’로 출처를 달고, 서지 정보 [보완 필요]를 모두 채움",
  "양식 적용": "출력 탭에서 HWPX·DOCX·PDF 중 하나로 내보냄",
  "최종 확인": "‘최종 원고’ 화면에서 끝까지 읽고 ‘최종 확인 완료’를 누름",
};

/** 목차 기본값: 분량 설정이 학위논문일 때만 켬 (학술지 논문·연구보고서는 보통 목차가 없음) */
export const tocDefault = (doc: { plan?: { kind: string } }) => doc.plan?.kind === "thesis";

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
export const pageCharsOf = (kind?: DocKind) => (kind === "thesis" ? THESIS_PAGE_CHARS : PAGE_CHARS);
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
