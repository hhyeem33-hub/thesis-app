"use server";

import { revalidatePath } from "next/cache";
import { guestBlock } from "@/lib/auth";
import { aiErrorMessage, classifyReview } from "@/lib/ai";
import { emptyDoc, getDoc, saveDocWithVersion } from "@/lib/documents";
import { cleanCoding, getReviews, insertIntoChapter4, saveReviews, verifyCoding } from "@/lib/reviews";
import { summarize, summaryMarkdown, type Review } from "@/lib/review-types";
import { getProjects } from "@/lib/store";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function checkProject(projectId: string) {
  return (await getProjects()).some((p) => p.id === projectId);
}

/** AI 분류: 후기 몇 개(최대 5)를 한꺼번에. 근거 문장이 원문에 없으면 그 분류는 버린다. 확정한 후기는 건드리지 않는다 */
export async function classifyReviewsAction(
  projectId: string,
  ids: string[]
): Promise<Result<{ items: Review[]; failed: { id: string; error: string }[] }>> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  if (!(await checkProject(projectId))) return { ok: false, error: "프로젝트를 찾을 수 없어요." };
  try {
    const targets = (await getReviews(projectId)).filter((r) => ids.slice(0, 5).includes(r.id) && r.status !== "confirmed");
    const failed: { id: string; error: string }[] = [];
    const results = await Promise.all(
      targets.map(async (r) => {
        try {
          const ai = await classifyReview({ text: r.text, country: r.country, platform: r.platform, product: r.product });
          const { droppedQuotes, ...coding } = verifyCoding(ai, r.text);
          return { id: r.id, coding, droppedQuotes, translation: r.country === "한국" ? "" : ai.translation.trim() };
        } catch (e) {
          failed.push({ id: r.id, error: aiErrorMessage(e) });
          return null;
        }
      })
    );
    // AI 를 기다린 뒤 최신 목록을 다시 읽어서 그 후기만 바꾼다 (그 사이 다른 변경을 덮지 않게)
    const now = new Date().toISOString();
    const done = new Map(results.filter(Boolean).map((x) => [x!.id, x!]));
    const items = (await getReviews(projectId)).map((r) => {
      const x = done.get(r.id);
      if (!x || r.status === "confirmed") return r;
      return { ...r, translation: x.translation || undefined, ai: { ...x.coding, at: now, droppedQuotes: x.droppedQuotes }, coding: x.coding };
    });
    await saveReviews(projectId, items);
    return { ok: true, items: items.filter((r) => done.has(r.id)), failed };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** 연구자 확인: 분류 고치기 · 확정/확정 취소/제외 · 광고 판단 */
export async function updateReviewAction(
  projectId: string,
  id: string,
  patch: { coding?: unknown; status?: Review["status"]; adDecision?: Review["adDecision"] | null }
): Promise<Result<{ item: Review }>> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  if (!(await checkProject(projectId))) return { ok: false, error: "프로젝트를 찾을 수 없어요." };
  try {
    const items = await getReviews(projectId);
    const i = items.findIndex((r) => r.id === id);
    if (i < 0) return { ok: false, error: "후기를 찾을 수 없어요." };
    const r: Review = { ...items[i] };
    if (patch.coding !== undefined) r.coding = cleanCoding(patch.coding);
    if (patch.adDecision !== undefined) r.adDecision = patch.adDecision === "광고" || patch.adDecision === "일반" ? patch.adDecision : undefined;
    if (patch.status && ["new", "confirmed", "excluded"].includes(patch.status)) {
      if (patch.status === "confirmed" && !r.coding) return { ok: false, error: "분류가 없는 후기는 확정할 수 없어요. AI 분류를 받거나 직접 분류해 주세요." };
      r.status = patch.status;
      r.confirmedAt = patch.status === "confirmed" ? new Date().toISOString() : undefined;
    }
    items[i] = r;
    await saveReviews(projectId, items);
    return { ok: true, item: r };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** 확정한 후기만 집계한 표를 글쓰기 넷째 장(Ⅳ장) 끝에 마크다운 표로 넣고 버전으로 저장 */
export async function insertReviewTableAction(projectId: string): Promise<Result<{ chapter: string; created: boolean }>> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  if (!(await checkProject(projectId))) return { ok: false, error: "프로젝트를 찾을 수 없어요." };
  try {
    const s = summarize(await getReviews(projectId));
    if (s.n.한국 + s.n.중국 === 0) return { ok: false, error: "확정한 후기가 없어요. 후기를 확인하고 ‘확정’을 눌러 주세요." };
    const doc = (await getDoc(projectId)) ?? emptyDoc(projectId);
    const chapters = (doc.body.match(/^#\s+\S/gm) ?? []).length;
    const { body, chapter } = insertIntoChapter4(doc.body, summaryMarkdown(s), "분석 결과");
    await saveDocWithVersion({ ...doc, body }, `소비자 후기 분석 표 넣음 (${chapter})`.slice(0, 100));
    revalidatePath("/write");
    return { ok: true, chapter, created: chapters < 4 };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}
