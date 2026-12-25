import { revalidatePath } from "next/cache";
import { aiErrorMessage, isTimeout } from "@/lib/ai";
import { guestBlock } from "@/lib/auth";
import { beginNotes, finishNotes, locate } from "@/lib/note-run";
import { getProjects } from "@/lib/store";
import type { NoteBib } from "@/lib/types";

// ⑤ 각주 정리. 한 번 부를 때 짧은 일 하나만 한다 (step: start → locate 자료마다 → finish). 순서는 화면이 맡음.
export const maxDuration = 120;
const LIMIT_MS = 100_000;
const MAX_TEXT = 130_000;

const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);
const entries = (v: unknown, max: number) => (v && typeof v === "object" ? Object.entries(v as Record<string, unknown>).slice(0, max) : []);
const KEY = /^[a-z0-9]{1,12}:.{1,200}$/;

function cleanPages(v: unknown) {
  let room = MAX_TEXT;
  return (Array.isArray(v) ? v.slice(0, 400) : []).map((p) => {
    const t = str(p, Math.min(8000, room));
    room -= t.length;
    return t;
  });
}
const cleanBib = (v: unknown): NoteBib =>
  Object.fromEntries(entries(v, 10).flatMap(([k, x]) => (["journal", "volume", "issue", "publisher"].includes(k) && typeof x === "string" && x.trim() ? [[k, x.trim().slice(0, 100)]] : [])));

export async function POST(req: Request) {
  const started = Date.now();
  const blocked = await guestBlock();
  const fail = (error: string, timeout = false) => Response.json({ ok: false, error, timeout });
  if (blocked) return fail(blocked.error);
  const input = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const projectId = str(input.projectId, 100);
  const step = str(input.step, 20);
  try {
    if (!(await getProjects()).some((p) => p.id === projectId)) return fail("프로젝트를 찾을 수 없어요.");
    if (step === "start") return Response.json(await beginNotes(projectId));
    if (step === "locate") {
      const claims = (Array.isArray(input.claims) ? input.claims : [])
        .slice(0, 20)
        .map((c) => ({ key: str(c?.key, 220), sourceId: "", text: str(c?.text, 900) }))
        .filter((c) => KEY.test(c.key) && c.text);
      const opts = { signal: AbortSignal.any([AbortSignal.timeout(LIMIT_MS), req.signal]), noThinking: Number(input.attempt) > 0 };
      return Response.json(await locate({ title: str(input.title, 200), pages: cleanPages(input.pages), claims, needBib: input.needBib === true }, opts));
    }
    if (step === "finish") {
      const r = await finishNotes(projectId, {
        base: str(input.base, 60),
        versionId: str(input.versionId, 60),
        pages: Object.fromEntries(entries(input.pages, 5000).flatMap(([k, v]) => (KEY.test(k) && /^\d{1,5}$/.test(String(v)) ? [[k, String(v)]] : []))),
        bibs: Object.fromEntries(entries(input.bibs, 500).map(([k, v]) => [k.slice(0, 200), cleanBib(v)])),
        why: Object.fromEntries(entries(input.why, 500).map(([k, v]) => [k.slice(0, 200), str(v, 200)])),
        notes: (Array.isArray(input.notes) ? input.notes : []).slice(0, 20).map((n) => str(n, 300)),
      });
      if (r.ok) for (const p of ["/write", "/final", "/final/footnotes", "/"]) revalidatePath(p);
      return Response.json(r);
    }
    return fail("알 수 없는 단계예요.");
  } catch (e) {
    // 글 내용·키는 남기지 않음
    console.error("note tidy failed", step, `${Date.now() - started}ms`, e instanceof Error ? e.name : "error");
    return fail(aiErrorMessage(e), isTimeout(e));
  }
}
