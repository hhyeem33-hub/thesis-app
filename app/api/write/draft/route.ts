import { aiErrorMessage, isTimeout } from "@/lib/ai";
import { guestBlock } from "@/lib/auth";
import { draftChapter, type ChapterDraft } from "@/lib/chapter-draft";
import { getProjects } from "@/lib/store";

// 절 하나 쓰기는 1~2분 걸릴 수 있어서 버셀 함수 시간을 최대(300초)로.
// 서버 함수(action)로 하면 받는 동안 저장이 줄을 서서 기다리므로 따로 둔 주소다.
export const maxDuration = 300;
/** 버셀이 끊기 전에 우리가 먼저 멈추고 ‘다시 시도’를 안내한다 */
const LIMIT_MS = 280_000;

/** 목차 한 항목의 AI 초안 받기 (원고에는 아직 넣지 않음) */
export async function POST(req: Request) {
  const blocked = await guestBlock();
  const input = (await req.json().catch(() => ({}))) as { projectId?: unknown; chapter?: unknown };
  const chapter = String(input.chapter ?? "").trim().slice(0, 200);
  const fail = (error: string, timeout = false) => Response.json({ ok: false, chapter, error, timeout } satisfies ChapterDraft);
  if (blocked) return fail(blocked.error);
  if (!chapter) return fail("쓸 절을 골라 주세요.");
  const projectId = String(input.projectId ?? "");
  const signal = AbortSignal.any([AbortSignal.timeout(LIMIT_MS), req.signal]);
  try {
    if (!(await getProjects()).some((p) => p.id === projectId)) return fail("프로젝트를 찾을 수 없어요.");
    return Response.json(await draftChapter(projectId, chapter, signal));
  } catch (e) {
    return fail(aiErrorMessage(e), isTimeout(e));
  }
}
