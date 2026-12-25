import { revalidatePath } from "next/cache";
import { aiErrorMessage, isTimeout } from "@/lib/ai";
import { guestBlock } from "@/lib/auth";
import { beginTidy, finishTidy, runTask, tidyAbstract, type FinishInput } from "@/lib/final-run";
import { methodPart, type TidyTask } from "@/lib/final-tidy";
import { getProjects } from "@/lib/store";

// ⑤ 최종 정리. 한 번 부를 때 짧은 일 하나만 한다 (step: start → task 여러 번 → abstract → finish). 순서는 화면이 맡음.
export const maxDuration = 120;
const LIMIT_MS = 100_000;

const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);
const list = <T,>(v: unknown, max: number): Partial<T>[] => (Array.isArray(v) ? v.slice(0, max).filter((x) => x && typeof x === "object") : []);
const count = (v: unknown) => Math.max(0, Math.min(9999, Math.floor(Number(v) || 0)));
const blocksOf = (v: unknown) => (Array.isArray(v) ? v.slice(0, 5000).map((b) => str(b, 30_000)) : []);

function cleanTask(v: unknown): TidyTask | null {
  const t = (v ?? {}) as Record<string, unknown>;
  const base = { id: str(t.id, 60), label: str(t.label, 200) };
  if (t.kind === "method") {
    const part = methodPart(str(t.part, 20));
    return part ? { ...base, kind: "method", at: count(t.at), part: part.key, fallback: "" } : null;
  }
  if (t.kind === "quotes")
    return {
      ...base,
      kind: "quotes",
      quotes: list<{ token: string; quote: string; translation: string; sentence: string }>(t.quotes, 12).map((q) => ({ token: str(q.token, 12), quote: str(q.quote, 400), translation: str(q.translation, 1500), sentence: str(q.sentence, 400) })),
    };
  if (t.kind === "para" && t.text)
    return {
      ...base,
      kind: "para",
      at: count(t.at),
      section: str(t.section, 400),
      prev: str(t.prev, 1500),
      text: str(t.text, 20_000),
      sourceIds: (Array.isArray(t.sourceIds) ? t.sourceIds : []).slice(0, 6).map((s) => str(s, 200)),
      subject: t.subject === true,
      flagged: (Array.isArray(t.flagged) ? t.flagged : []).slice(0, 60).map(count),
    };
  return null;
}

function cleanFinish(v: Record<string, unknown>): FinishInput {
  const counts = (v.counts ?? {}) as Record<string, unknown>;
  return {
    base: str(v.base, 60),
    versionId: str(v.versionId, 60),
    blocks: blocksOf(v.blocks),
    added: list<{ id: string; text: string; sourceId: string | null }>(v.added, 300)
      .map((f) => ({ id: str(f.id, 12), text: str(f.text, 1500), sourceId: f.sourceId ? str(f.sourceId, 200) : null }))
      .filter((f) => /^[a-z0-9]{4,12}$/.test(f.id)),
    gaps: list<{ section: string; text: string }>(v.gaps, 1000).map((g) => ({ section: str(g.section, 400), text: str(g.text, 400) })),
    changes: list<{ from: string; to: string }>(v.changes, 3000).map((c) => ({ from: str(c.from, 200), to: str(c.to, 200) })),
    notes: (Array.isArray(v.notes) ? v.notes : []).slice(0, 40).map((n) => str(n, 300)),
    counts: { subjects: count(counts.subjects), softened: count(counts.softened), deleted: count(counts.deleted) },
    abstract: str(v.abstract, 5000),
    keywords: str(v.keywords, 300),
  };
}

export async function POST(req: Request) {
  const started = Date.now();
  const blocked = await guestBlock();
  const fail = (error: string, timeout = false) => Response.json({ ok: false, error, timeout });
  if (blocked) return fail(blocked.error);
  const input = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const projectId = str(input.projectId, 100);
  const step = str(input.step, 20);
  const opts = { signal: AbortSignal.any([AbortSignal.timeout(LIMIT_MS), req.signal]), noThinking: Number(input.attempt) > 0 };
  try {
    if (!(await getProjects()).some((p) => p.id === projectId)) return fail("프로젝트를 찾을 수 없어요.");
    if (step === "start") return Response.json(await beginTidy(projectId));
    if (step === "task") {
      const task = cleanTask(input.task);
      return task ? Response.json(await runTask(projectId, task, opts)) : fail("할 일을 읽지 못했어요.");
    }
    if (step === "abstract") return Response.json(await tidyAbstract(projectId, blocksOf(input.blocks), opts));
    if (step === "finish") {
      const r = await finishTidy(projectId, cleanFinish(input));
      if (r.ok) for (const p of ["/write", "/final", "/final/cleanup", "/"]) revalidatePath(p);
      return Response.json(r);
    }
    return fail("알 수 없는 단계예요.");
  } catch (e) {
    // 글 내용·키는 남기지 않음
    console.error("final tidy failed", step, `${Date.now() - started}ms`, e instanceof Error ? e.name : "error");
    return fail(aiErrorMessage(e), isTimeout(e));
  }
}
