import { aiErrorMessage, isTimeout } from "@/lib/ai";
import { guestBlock } from "@/lib/auth";
import { draftPart, planDraft, tidyDraft } from "@/lib/chapter-draft";
import type { PlanPart } from "@/lib/draft-parts";
import type { PendingDraft } from "@/lib/draft-scope";
import { getProjects } from "@/lib/store";

// 한 번 부를 때 개요 하나, 부분 하나(1,000자 안팎), 또는 되풀이 점검 하나만 한다 → 버셀 무료 요금제 한도(300초)보다 훨씬 짧게 끝남.
// 서버 함수(action)로 하면 받는 동안 저장이 줄을 서서 기다리므로 따로 둔 주소다.
export const maxDuration = 120;
/** 버셀이 끊기 전에 우리가 먼저 멈추고 그 부분만 다시 하게 한다 */
const LIMIT_MS = 100_000;

const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);

/** 화면이 돌려보낸 개요를 길이 제한에 맞춰 정리 */
function cleanPlan(v: unknown): PlanPart[] {
  return (Array.isArray(v) ? v : []).slice(0, 24).map((p: Partial<PlanPart>) => ({
    section: str(p?.section, 200),
    heading: str(p?.heading, 200),
    plan: str(p?.plan, 1000),
    sourceIds: (Array.isArray(p?.sourceIds) ? p.sourceIds : []).slice(0, 40).map((s) => str(s, 200)),
    target: Number(p?.target) || 0,
  }));
}

/** 앞 절의 초안 중 아직 원고에 넣지 않은 것 (같은 내용을 다시 쓰지 않게 참고만 함) */
function cleanPending(v: unknown): PendingDraft[] {
  return (Array.isArray(v) ? v : []).slice(0, 60).map((d: Partial<PendingDraft>) => ({
    chapter: str(d?.chapter, 200),
    body: str(d?.body, 60_000),
    footnotes: (Array.isArray(d?.footnotes) ? d.footnotes : []).slice(0, 500).map((f) => ({ id: str(f?.id, 12), sourceId: f?.sourceId ? str(f.sourceId, 200) : null })),
  }));
}

/** 절 초안의 개요(step: plan) 또는 한 부분(step: part). 원고에는 아직 넣지 않음 */
export async function POST(req: Request) {
  const started = Date.now();
  const blocked = await guestBlock();
  const input = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const chapter = str(input.chapter, 200).trim();
  const fail = (error: string, timeout = false) => Response.json({ ok: false, chapter, error, timeout });
  if (blocked) return fail(blocked.error);
  if (!chapter) return fail("쓸 절을 골라 주세요.");
  const projectId = str(input.projectId, 100);
  const opts = {
    signal: AbortSignal.any([AbortSignal.timeout(LIMIT_MS), req.signal]),
    // 한 번 끊겨서 다시 할 때는 AI 의 ‘생각’을 꺼서 답 길이를 모두 본문에 쓰게 함
    noThinking: Number(input.attempt) > 0,
  };
  const step = input.step === "part" || input.step === "tidy" ? input.step : "plan";
  try {
    if (!(await getProjects()).some((p) => p.id === projectId)) return fail("프로젝트를 찾을 수 없어요.");
    const r =
      step === "plan"
        ? await planDraft(projectId, chapter, cleanPending(input.pending), opts)
        : step === "tidy"
          ? await tidyDraft((Array.isArray(input.sentences) ? input.sentences : []).slice(0, 600).map((t) => str(t, 2000)), opts)
          : await draftPart(projectId, chapter, { plan: cleanPlan(input.plan), index: Number(input.index) || 0, before: str(input.before, 200_000), pending: cleanPending(input.pending) }, opts);
    return Response.json(r);
  } catch (e) {
    // 원인을 버셀 기록에서 찾을 수 있게 (글 내용·키는 남기지 않음)
    console.error("draft failed", step, Number(input.index) || 0, `${Date.now() - started}ms`, e instanceof Error ? e.name : "error");
    return fail(aiErrorMessage(e), isTimeout(e));
  }
}
