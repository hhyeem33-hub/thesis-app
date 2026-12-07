"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { aiErrorMessage, getAiKeyStatus, outlineAdvice, planFeedback, reviewManuscript } from "@/lib/ai";
import { guestBlock } from "@/lib/auth";
import { emptyDoc, getDoc, saveDocOnly } from "@/lib/documents";
import { getProjectResearch, researchBasis, saveProjectResearch } from "@/lib/research";
import { getSources } from "@/lib/sources";
import { getProjects } from "@/lib/store";
import { DOC_KINDS, type DocKind, type DocPlan, type FeedbackItem, type OutlinePlan, type ThesisDoc } from "@/lib/types";
import { DOC_KIND_LABEL, goalPagesOf, outlineChapters, outlineHeadings, ruleReview, type ReviewIssue } from "@/lib/writing";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function loadDoc(projectId: string): Promise<ThesisDoc> {
  if (!(await getProjects()).some((p) => p.id === projectId)) throw new Error("프로젝트를 찾을 수 없어요.");
  return (await getDoc(projectId)) ?? emptyDoc(projectId);
}

const cleanOutline = (t: unknown) =>
  String(t ?? "")
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""))
    .filter((l) => l.trim())
    .slice(0, 80)
    .join("\n")
    .slice(0, 6000);

const withLog = (plan: OutlinePlan, what: string): OutlinePlan => ({ ...plan, log: [{ at: new Date().toISOString(), what }, ...(plan.log ?? [])].slice(0, 40) });

/** 자료 분석 결과 글 (AI 목차 비평의 근거): 제외 빼고, 채택 → 관련도 높은 순 최대 80개 + 토픽별 수 */
async function analysisText() {
  const list = (await getSources())
    .filter((s) => s.classification?.decision?.status !== "excluded" && ((s.classification?.relevance ?? 0) >= 3 || s.classification?.decision?.status === "adopted"))
    .sort(
      (a, b) =>
        Number(b.classification?.decision?.status === "adopted") - Number(a.classification?.decision?.status === "adopted") ||
        (b.classification?.relevance ?? 0) - (a.classification?.relevance ?? 0)
    )
    .slice(0, 80);
  const topics = new Map<string, number>();
  for (const s of list) {
    const t = s.classification?.decision?.finalTopic || s.classification?.topic || "토픽 없음";
    topics.set(t, (topics.get(t) ?? 0) + 1);
  }
  const lines = list.map((s, i) => {
    const c = s.classification;
    const st = c?.decision?.status === "adopted" ? "채택" : c?.decision?.status === "held" ? "보류" : "미정";
    return `A${i + 1} [${st}·관련도 ${c?.relevance ?? 0}] ${s.title} (${s.bib?.year || "연도 미상"}, ${s.bib?.materialType || "유형 미정"}) — 토픽: ${c?.decision?.finalTopic || c?.topic || "없음"} / 요약: ${(c?.summary ?? "").slice(0, 200)}`;
  });
  return { text: `[토픽별 자료 수] ${[...topics].map(([t, n]) => `${t} ${n}`).join(", ")}\n\n${lines.join("\n")}`, count: list.length };
}

/** ① 목차 저장 (초안·내 의견) */
export async function saveOutlineAction(projectId: string, draft: string, comment: string): Promise<Result<{ plan: OutlinePlan }>> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  try {
    const doc = await loadDoc(projectId);
    const prev = doc.outlinePlan ?? { draft: "" };
    const plan: OutlinePlan = { ...prev, draft: cleanOutline(draft), comment: String(comment ?? "").slice(0, 3000) };
    // 목차를 고치면 승인은 풀림
    if (plan.draft !== prev.draft) delete plan.approvedAt;
    const next = withLog(plan, "목차 저장");
    await saveDocOnly({ ...doc, outlinePlan: next });
    return { ok: true, plan: next };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** ① AI 비평 (mode=critique) 또는 내 의견 반영 수정 (mode=revise) */
export async function outlineAiAction(projectId: string, mode: "critique" | "revise", draft: string, comment: string): Promise<Result<{ plan: OutlinePlan }>> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  try {
    if ((await getAiKeyStatus()).source === "none") return { ok: false, error: "AI 키가 없어요. 연구 설정 → 경로·키에서 넣어 주세요." };
    const doc = await loadDoc(projectId);
    const [basis, analysis] = await Promise.all([researchBasis(projectId), analysisText()]);
    if (!analysis.count) return { ok: false, error: "분석한 자료가 없어요. 자료 분석에서 AI 판단부터 해 주세요." };
    const prev = doc.outlinePlan ?? { draft: "" };
    const kind = doc.plan ? DOC_KIND_LABEL[doc.plan.kind] : "학술지 논문";
    const r = await outlineAdvice({
      mode,
      research: basis,
      outline: cleanOutline(draft),
      analysis: analysis.text,
      kind,
      pages: goalPagesOf(doc.plan),
      critique: prev.critique ? `${prev.critique.summary}\n${prev.critique.points.map((p) => `- ${p.issue} → ${p.fix}`).join("\n")}` : "",
      comment,
    });
    const suggested = r.outline.map((o) => `${o.level === 1 ? "#" : "##"} ${o.title.trim()}`).join("\n");
    const plan: OutlinePlan = withLog(
      {
        ...prev,
        draft: cleanOutline(draft),
        comment: String(comment ?? "").slice(0, 3000),
        critique: { at: new Date().toISOString(), summary: r.summary, points: r.points.slice(0, 10), suggested },
      },
      mode === "critique" ? `AI 비평 (자료 ${analysis.count}개 근거)` : "AI 가 내 의견으로 수정"
    );
    await saveDocOnly({ ...doc, outlinePlan: plan });
    return { ok: true, plan };
  } catch (e) {
    return { ok: false, error: aiErrorMessage(e) };
  }
}

/** ① 승인: 목차를 확정하고, 장 제목을 연구 설정의 목차에도 넣어 장별 집필에 씀 */
export async function approveOutlineAction(projectId: string, draft: string, on = true): Promise<Result<{ plan: OutlinePlan }>> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  try {
    const doc = await loadDoc(projectId);
    const text = cleanOutline(draft);
    const chapters = outlineChapters(text);
    if (on && !chapters.length) return { ok: false, error: "장(# 줄)이 하나도 없어요." };
    const prev = doc.outlinePlan ?? { draft: "" };
    const plan: OutlinePlan = withLog({ ...prev, draft: text, approvedAt: on ? new Date().toISOString() : undefined }, on ? `승인 (장 ${chapters.length}개)` : "승인 취소");
    await saveDocOnly({ ...doc, outlinePlan: plan });
    if (on) {
      const r = await getProjectResearch(projectId);
      await saveProjectResearch(projectId, { purpose: r.purpose, keywords: r.keywords, perspective: r.perspective, questions: r.questions, outline: chapters });
    }
    revalidatePath("/write");
    return { ok: true, plan };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** ④ 검토: 규칙으로 찾고, AI 키가 있고 원하면 AI 로 더 찾음 (AI 가 낸 문장은 본문에 실제로 있을 때만) */
export async function reviewAction(projectId: string, body: string, useAi: boolean): Promise<Result<{ issues: ReviewIssue[]; aiError?: string }>> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  try {
    const doc = await loadDoc(projectId);
    const text = String(body ?? "").slice(0, 500_000);
    const issues = ruleReview(text);
    let aiError: string | undefined;
    if (useAi) {
      try {
        if ((await getAiKeyStatus()).source === "none") throw new Error("AI 키가 없어서 규칙으로만 찾았어요.");
        const plain = text.replace(/\[\^[a-z0-9]{4,12}\]/g, "[각주]");
        const flat = text.replace(/\[\^[a-z0-9]{4,12}\]/g, "");
        const headings = outlineHeadings(text);
        for (const i of await reviewManuscript({ body: plain })) {
          const q = i.quote.replace(/\[각주\]/g, "").trim();
          if (q.length < 8 || !flat.includes(q)) continue;
          if (issues.some((x) => x.quote === q && x.kind === i.kind)) continue;
          const at = flat.indexOf(q);
          const where = headings.filter((h) => flat.indexOf(h) >= 0 && flat.indexOf(h) < at).pop()?.replace(/^#+\s+/, "") ?? "";
          issues.push({ kind: i.kind, quote: q, why: i.why, fix: i.fix, where, by: "AI" });
        }
      } catch (e) {
        aiError = aiErrorMessage(e);
      }
    }
    await saveDocOnly({ ...doc, review: { at: new Date().toISOString(), issues: issues.length } });
    return { ok: true, issues, aiError };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

const cleanItems = (items: FeedbackItem[]): FeedbackItem[] =>
  items.slice(0, 200).map((f) => ({
    id: String(f.id).slice(0, 40),
    at: String(f.at).slice(0, 40),
    text: String(f.text ?? "").slice(0, 2000),
    where: String(f.where ?? "").slice(0, 200),
    action: String(f.action ?? "").slice(0, 2000),
    ...(f.doneAt ? { doneAt: String(f.doneAt).slice(0, 40) } : {}),
  }));

/** ⑦ 교수님 피드백 → 고칠 목록 (AI 키 없으면 줄마다 한 항목) */
export async function addFeedbackAction(projectId: string, feedback: string): Promise<Result<{ items: FeedbackItem[] }>> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  try {
    const text = String(feedback ?? "").trim().slice(0, 8000);
    if (!text) return { ok: false, error: "피드백을 붙여 넣어 주세요." };
    const doc = await loadDoc(projectId);
    const now = new Date().toISOString();
    let planned: { text: string; where: string; action: string }[];
    if ((await getAiKeyStatus()).source !== "none") planned = await planFeedback({ feedback: text, headings: outlineHeadings(doc.body), body: doc.body });
    else
      planned = text
        .split("\n")
        .map((l) => l.replace(/^[\s\-•·*\d.)]+/, "").trim())
        .filter(Boolean)
        .map((t) => ({ text: t, where: "전체", action: "" }));
    const items = cleanItems([...(doc.feedback ?? []), ...planned.map((p) => ({ id: randomUUID(), at: now, ...p }))]);
    await saveDocOnly({ ...doc, feedback: items });
    return { ok: true, items };
  } catch (e) {
    return { ok: false, error: aiErrorMessage(e) };
  }
}

/** ⑦ 목록 고치기 (반영 표시·내용 수정·지우기) */
export async function saveFeedbackAction(projectId: string, items: FeedbackItem[]): Promise<Result<{ items: FeedbackItem[] }>> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  try {
    const doc = await loadDoc(projectId);
    const next = cleanItems(items);
    await saveDocOnly({ ...doc, feedback: next });
    return { ok: true, items: next };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** 연구 설정의 분량 설정 저장 (원고의 다른 내용은 그대로) */
export async function savePlanAction(projectId: string, plan: DocPlan): Promise<Result> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  try {
    if (!DOC_KINDS.includes(plan?.kind as DocKind)) return { ok: false, error: "글 종류를 골라 주세요." };
    const doc = await loadDoc(projectId);
    const n = Math.min(20, Math.max(1, Math.round(Number(plan.chapters) || 1)));
    const targets = Array.from({ length: n }, (_, i) => Math.min(1_000_000, Math.max(0, Math.round(Number(plan.targets?.[i]) || 0))));
    const pages = Math.min(1000, Math.max(0, Math.round(Number(plan.pages) || 0)));
    await saveDocOnly({ ...doc, plan: { kind: plan.kind, chapters: n, targets, ...(pages ? { pages } : {}) } });
    revalidatePath("/research");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}
