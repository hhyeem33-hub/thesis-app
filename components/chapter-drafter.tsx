"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CircleAlert, CircleCheck, Eye, Layers, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { joinParts, type ChapterDraft, type DraftProgress, type PartReply, type PlanReply, type TidyReply } from "@/lib/draft-parts";
import { applyTidy, draftSentences, sameGroups } from "@/lib/draft-tidy";
import { sectionState, type OutlineItem } from "@/lib/outline-plan";
import type { Footnote } from "@/lib/types";
import { cn } from "@/lib/utils";

export type OkDraft = Extract<ChapterDraft, { ok: true }>;
export type InsertResult = "done" | "has-text" | "failed";
/** now 0 = 개요 짜는 중, 1부터 = 그 부분을 쓰는 중, total 보다 크면 = 되풀이 문장 정리 중 */
type Running = { status: "running"; now: number; total: number; again?: boolean; progress?: DraftProgress };
type Item = Running | (ChapterDraft & { inserted?: boolean });
type Saved = Record<string, Item>;

/** 대략 원화 (1달러 ≈ 1,400원) */
const won = (usd: number) => `약 ${Math.max(1, Math.round(usd * 1400)).toLocaleString()}원`;
const num = (v: number) => v.toLocaleString("ko-KR");
/** "1.2. 연구 목적…" → "1.2절" (번호가 없으면 제목 그대로) */
const shortName = (raw: string) => {
  const m = raw.match(/^\d+(?:\.\d+)*/);
  return m ? `${m[0]}절` : raw;
};
const stepText = (name: string, r: Running) =>
  `${shortName(name)} · ${r.now === 0 ? "개요 짜는 중" : r.now > r.total ? "반복 문장 정리 중" : `${r.now}/${r.total} 부분 ${r.again ? "다시 " : ""}쓰는 중`}`;
const storeKey = (projectId: string) => `section-drafts:${projectId}`;

const selectClass =
  "h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** 개요 하나 또는 부분 하나를 받는다. 서버가 100초 안에 끝내거나 멈춘다 */
async function ask<T extends PlanReply | PartReply | TidyReply>(chapter: string, body: object): Promise<T> {
  const fail = (error: string, timeout = false) => ({ ok: false, chapter, error, timeout }) as T;
  try {
    const res = await fetch("/api/write/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chapter, ...body }),
    });
    if (res.status === 401) return fail("로그인이 풀렸어요. 다시 로그인해 주세요.");
    if (res.status === 504 || res.status === 408) return fail("시간이 너무 오래 걸려 멈췄어요.", true);
    if (!res.ok) return fail(`서버가 답하지 못했어요 (${res.status}).`);
    return (await res.json()) as T;
  } catch {
    return fail("연결이 끊겼어요.");
  }
}

function NoteList({ notes }: { notes: string[] }) {
  return (
    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
      {notes.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}

/** 글쓰기 → AI 초안 탭: 목차의 절을 골라 채택 자료로 초안 받기 → 미리보기 → 그 절 자리에만 넣기 */
export function ChapterDrafter({
  projectId,
  items: outline,
  body,
  adoptedCount,
  disabled,
  renderPreview,
  gaps,
  onInsert,
  onKeep,
}: {
  projectId: string;
  items: OutlineItem[];
  /** 지금 원고 본문 (절마다 이미 글이 있는지 보려고) */
  body: string;
  adoptedCount: number;
  disabled?: boolean;
  renderPreview: (doc: { body: string; footnotes: Footnote[] }) => React.ReactNode;
  /** 그 절 자리에 넣고 히스토리에 저장. 이미 글이 있는데 replace 가 아니면 "has-text" */
  /** 원고에 넣은 절의 보완 목록 */
  gaps?: Record<string, string[]>;
  onInsert: (draft: OkDraft, opts: { replace: boolean; quiet?: boolean }) => Promise<InsertResult>;
  /** 원고에 넣지 않은 예전 초안을 히스토리에 보관 */
  onKeep: (d: OkDraft) => Promise<boolean>;
}) {
  const [picked, setPicked] = useState((outline.find((o) => o.role !== "intro") ?? outline[0])?.raw ?? "");
  const [results, setResults] = useState<Saved>({});
  const [queue, setQueue] = useState<{ total: number; done: number; now: string } | null>(null);
  const [single, setSingle] = useState("");
  const [viewing, setViewing] = useState<OkDraft | null>(null);
  const [confirming, setConfirming] = useState<OkDraft | null>(null);
  const [starting, setStarting] = useState(false);
  const [autoInsert, setAutoInsert] = useState(true);
  const [replaceAll, setReplaceAll] = useState(false);
  const [inserting, setInserting] = useState(false);
  const stop = useRef(false);
  const gone = useRef(false);
  /** 차례로 쓰는 동안에도 늘 최신 초안 (다음 절에 ‘앞 절에서 쓴 내용’으로 넘김) */
  const drafts = useRef<Saved>({});
  const mode = useRef({ insert: false, replace: false });
  const busy = !!single || !!queue;

  // 받아 둔 초안은 이 브라우저에도 보관 (새로고침해도 다시 받지 않게)
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const kept = JSON.parse(localStorage.getItem(storeKey(projectId)) ?? "{}") as Saved;
        // 쓰다가 닫힌 절은 ‘이어서 쓰기’로 보여 줌
        for (const [name, v] of Object.entries(kept))
          if ("status" in v) kept[name] = { ok: false, chapter: name, error: "쓰는 도중에 화면이 닫혔어요.", progress: v.progress };
        drafts.current = { ...kept, ...drafts.current };
        setResults((cur) => ({ ...kept, ...cur }));
      } catch {
        // 보관된 것이 없거나 읽을 수 없으면 빈 목록으로 시작
      }
    });
    return () => clearTimeout(t);
  }, [projectId]);

  // 화면을 떠나면 다음 절부터는 쓰지 않음
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const states = useMemo(() => outline.map((_, i) => sectionState(body, outline, i)), [body, outline]);
  const filled = states.filter((s) => s.chars > 0).length;

  const set = (name: string, item: Item) => {
    drafts.current = { ...drafts.current, [name]: item };
    setResults((prev) => {
      const next = { ...prev, [name]: item };
      try {
        localStorage.setItem(storeKey(projectId), JSON.stringify(Object.fromEntries(Object.entries(next).filter(([, v]) => ("ok" in v && v.ok) || !!v.progress?.done.length))));
      } catch {
        // 저장 공간이 없어도 화면에서는 계속 쓸 수 있음
      }
      return next;
    });
  };

  /**
   * 절 하나: 개요 → 부분마다 따로 쓰기 → 합치기.
   * 부분이 실패하면 그 부분만 한 번 더 해 보고, 그래도 안 되면 거기까지 보관해 다음에 그 부분부터 이어 쓴다.
   */
  async function runOne(name: string): Promise<ChapterDraft> {
    const before = results[name];
    let progress: DraftProgress | undefined = before && "ok" in before && !before.ok ? before.progress : undefined;
    const finish = (r: ChapterDraft) => {
      set(name, r);
      return r;
    };
    async function twice<T extends PlanReply | PartReply | TidyReply>(now: number, total: number, body: object) {
      const started = Date.now();
      let r!: T;
      for (let attempt = 0; attempt < 2; attempt++) {
        set(name, { status: "running", now, total, again: attempt > 0, progress });
        r = await ask<T>(name, { projectId, ...body, attempt });
        if (r.ok || gone.current) break;
      }
      return { r, ms: Date.now() - started };
    }
    // 원고에 넣지 않은 예전 초안은 새로 받기 전에 히스토리에 남긴다 (못 남기면 새로 받지 않음)
    if (before && "ok" in before && before.ok && !before.inserted && !(await onKeep(before))) {
      toast.error("예전 초안을 히스토리에 남기지 못해서 새로 받지 않았어요", { description: "잠시 뒤 다시 시도해 주세요." });
      return { ok: false, chapter: name, error: "예전 초안을 히스토리에 남기지 못했어요." };
    }
    // 앞 절의 초안 중 원고에 넣지 않은 것 (넣은 것은 서버가 원고에서 읽음)
    const pending = outline.slice(0, outline.findIndex((o) => o.raw === name)).flatMap((o) => {
      const d = drafts.current[o.raw];
      return d && "ok" in d && d.ok && !d.inserted ? [{ chapter: o.raw, body: d.body, footnotes: d.footnotes.map((f) => ({ id: f.id, sourceId: f.sourceId })) }] : [];
    });
    if (!progress) {
      const { r, ms } = await twice<PlanReply>(0, 0, { step: "plan", pending });
      if (!r.ok) return finish(r);
      progress = { target: r.target, plan: r.parts, done: [], costUsd: r.costUsd, ms };
    }
    while (progress.done.length < progress.plan.length) {
      const index: number = progress.done.length;
      const { r, ms }: { r: PartReply; ms: number } = await twice<PartReply>(index + 1, progress.plan.length, {
        step: "part",
        pending,
        plan: progress.plan,
        index,
        before: progress.done.map((d) => d.body).join("\n\n"),
      });
      if (!r.ok) return finish({ ...r, progress: { ...progress, ms: progress.ms + ms } });
      progress = {
        ...progress,
        done: [...progress.done, { body: r.body, footnotes: r.footnotes, used: r.used, needCheck: r.needCheck, notes: r.notes }],
        costUsd: progress.costUsd + r.costUsd,
        ms: progress.ms + ms,
      };
      if (gone.current && progress.done.length < progress.plan.length) return finish({ ok: false, chapter: name, error: "화면을 떠나서 멈췄어요.", progress });
    }
    // 거의 같은 문장은 규칙으로 바로 정리하고, 말만 바꾼 되풀이는 AI 에게 찾게 한다
    const joined = joinParts(name, progress);
    let draft = applyTidy(joined, sameGroups(draftSentences(joined.body)));
    if (progress.plan.length > 1 && !gone.current) {
      const total = progress.plan.length;
      const { r, ms } = await twice<TidyReply>(total + 1, total, { step: "tidy", sentences: draftSentences(draft.body) });
      if (r.ok) draft = { ...applyTidy(draft, r.groups, 0.35), costUsd: draft.costUsd + r.costUsd };
      else draft = { ...draft, notes: [...(draft.notes ?? []), "반복 문장 AI 점검을 받지 못해 거의 같은 문장만 정리했어요. 비슷한 설명이 되풀이되는지 한 번 읽어 봐 주세요."] };
      draft = { ...draft, ms: (draft.ms ?? 0) + ms };
    }
    return finish(draft);
  }

  async function one(name: string) {
    setSingle(name);
    const r = await runOne(name);
    setSingle("");
    if (gone.current) return;
    if (r.ok) {
      // 다 쓰면 그 절 자리에 넣는다 (이미 글이 있으면 ‘기존 글을 바꿀까요?’를 먼저 물음)
      setViewing(r);
      await insert(r, false);
    } else toast.error(r.timeout ? "시간이 초과됐어요" : "초안을 받지 못했어요", { description: `${r.error} 원고는 그대로예요. 목록에서 다시 시도해 주세요.` });
  }

  /** 하나씩 차례로. 하나가 실패해도 다음으로 넘어간다 */
  async function runQueue(names: string[]) {
    stop.current = false;
    let ok = 0;
    let bad = 0;
    let put = 0;
    let cost = 0;
    let done = 0;
    for (const name of names) {
      if (stop.current || gone.current) break;
      setQueue({ total: names.length, done, now: name });
      const r = await runOne(name);
      cost += r.ok ? r.costUsd : (r.progress?.costUsd ?? 0);
      if (r.ok) {
        ok++;
        if (mode.current.insert && !gone.current && (await onInsert(r, { replace: mode.current.replace, quiet: true })) === "done") {
          put++;
          set(name, { ...r, inserted: true });
        }
      } else bad++;
      done++;
    }
    setQueue(null);
    if (gone.current) return;
    const text = `초안 ${ok}개 받음 · 원고에 넣음 ${put}개${bad ? ` · 못 받음 ${bad}개` : ""}`;
    const description = `${won(cost)} 썼어요.${bad ? " ‘못 받은 절만 다시 쓰기’를 눌러 보세요." : ""}${ok > put ? " 넣지 않은 초안은 ‘미리보기’에서 확인하고 넣어 주세요." : ""}`;
    if (bad) toast.warning(text, { description });
    else toast.success(text, { description });
  }

  async function insert(d: OkDraft, replace: boolean) {
    setInserting(true);
    const r = await onInsert(d, { replace });
    setInserting(false);
    if (r === "has-text") return setConfirming(d);
    setConfirming(null);
    if (r === "done") {
      set(d.chapter, { ...d, inserted: true });
      setViewing(null);
    }
  }

  if (!outline.length)
    return (
      <p className="rounded-md bg-gold/15 px-3 py-2 text-sm">
        연구 설정에 목차가 없어요.{" "}
        <Link href="/research" className="font-medium underline">
          연구 설정
        </Link>
        에서 목차(예: 서론 / … / 결론)를 먼저 적어 주세요.
      </p>
    );

  const failed = outline.filter((o) => {
    const r = results[o.raw];
    return r && "ok" in r && !r.ok;
  });
  const nowName = queue?.now ?? single;
  const nowItem = nowName ? results[nowName] : undefined;
  const nowText = nowItem && "status" in nowItem ? stepText(nowName, nowItem) : nowName;
  const old = confirming && states[outline.findIndex((o) => o.raw === confirming.chapter)];

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-gold/50 bg-gold/5 p-3 text-sm">
      <div>
        <p className="inline-flex items-center gap-1.5 font-semibold">
          <Sparkles className="size-4 text-gold" /> 장별 AI 초안
        </p>
        <p className="text-xs text-muted-foreground">
          <b>채택한 자료 {adoptedCount}개</b>를 근거로, <b>나의 관점</b>에 맞춰 절 하나씩 써요. 연구 목적·방법·결론과 도입은 연구 설계·앞에서 쓴
          원고·앱의 자료 기록이 주된 근거예요. 자료를 쓴 문장엔 각주가 달리고, 근거가 모자란 곳은 [보완 필요]로 표시돼요. 한 절을 1,000자 안팎씩 여러 부분으로 나눠 써요. 한 절에 약 10~40원.
        </p>
      </div>

      {adoptedCount === 0 && (
        <p className="rounded-md bg-gold/15 px-3 py-2">
          채택한 자료가 없어요.{" "}
          <Link href="/sources" className="font-medium underline">
            자료 관리
          </Link>
          에서 쓸 자료를 ‘채택’하면 각주가 달려요. 지금은 [보완 필요]가 많이 나와요.
        </p>
      )}
      <div className="flex gap-2">
        <select value={picked} onChange={(e) => setPicked(e.target.value)} className={selectClass} aria-label="초안을 받을 절">
          {outline.map((o, i) => (
            <option key={`${i}-${o.raw}`} value={o.raw}>
              {"\u00a0\u00a0".repeat(o.level - 1)}
              {o.raw} — {o.role === "intro" ? "짧은 도입" : `${num(o.target)}자`}
            </option>
          ))}
        </select>
        <Button size="sm" onClick={() => one(picked)} disabled={busy || disabled}>
          {single ? <Loader2 className="animate-spin" /> : <Sparkles />}이 절 초안 받기
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => setStarting(true)} disabled={busy || disabled}>
          {queue ? <Loader2 className="animate-spin" /> : <Layers />}
          전체 장 차례로 쓰기 ({outline.length}개)
        </Button>
        {failed.length > 0 && !busy && (
          <Button size="sm" variant="outline" onClick={() => runQueue(failed.map((o) => o.raw))} disabled={disabled}>
            <RotateCcw /> 못 받은 절만 다시 쓰기 ({failed.length}개)
          </Button>
        )}
      </div>
      {single && (
        <p className="inline-flex items-center gap-2 rounded-md border bg-card p-2.5" role="status">
          <Loader2 className="size-4 animate-spin" /> {nowText}
        </p>
      )}
      {queue && (
        <div className="flex flex-col gap-1.5 rounded-md border bg-card p-2.5" role="status">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate">
              <b>
                {queue.done}/{queue.total}
              </b>{" "}
              · {nowText}
            </span>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => {
                stop.current = true;
                toast.info("지금 쓰는 절까지만 받고 멈출게요.");
              }}
            >
              멈추기
            </Button>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-all" style={{ width: `${(queue.done / queue.total) * 100}%` }} />
          </div>
          <p className="text-xs text-muted-foreground">다 쓸 때까지 이 화면을 열어 두세요. 다른 메뉴로 가면 멈춰요.</p>
        </div>
      )}

      <ul className="flex flex-col gap-1.5">
        {outline.map((o, i) => {
          const it = results[o.raw];
          const now = states[i];
          const done = it && "ok" in it && it.ok ? it : null;
          const notes = (done && !done.inserted ? done.notes : gaps?.[o.raw]) ?? [];
          const bad = it && "ok" in it && !it.ok ? it : null;
          return (
            <li key={`${i}-${o.raw}`} className={cn("rounded-md border bg-card px-2.5 py-1.5", o.level > 1 && "ml-3", o.level > 2 && "ml-6")}>
              <div className="flex items-center gap-2">
                <span className={cn("min-w-0 flex-1 truncate", o.level === 1 && "font-semibold")} title={o.raw}>
                  {o.raw}
                </span>
                {it && "status" in it && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" /> {it.now === 0 ? "개요 짜는 중" : it.now > it.total ? "반복 정리 중" : `${it.now}/${it.total} 부분`}
                  </span>
                )}
                {done?.inserted && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs text-success">
                    <CircleCheck className="size-3.5" /> 넣음
                  </span>
                )}
                {done && (
                  <Button size="xs" variant="outline" onClick={() => setViewing(done)}>
                    <Eye /> 미리보기
                  </Button>
                )}
                {bad && (
                  <Button size="xs" variant="outline" onClick={() => one(o.raw)} disabled={busy || disabled}>
                    <RotateCcw /> {bad.progress ? `${bad.progress.done.length + 1}/${bad.progress.plan.length} 부분 다시 시도` : "다시 시도"}
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                목표 {num(o.target)}자{o.role === "intro" && " (짧은 도입)"} / 결과{" "}
                {done ? <b className={cn(done.chars < o.target * 0.7 && o.role !== "intro" ? "text-primary" : "text-foreground")}>{num(done.chars)}자</b> : "–"}
                {done?.ms ? ` (${Math.round(done.ms / 1000)}초)` : ""}
                {" · "}지금 원고 {num(now.chars)}자
              </p>
              {notes.length > 0 && (
                <details className="mt-0.5 text-xs">
                  <summary className="cursor-pointer text-muted-foreground">보완 목록 {notes.length}개</summary>
                  <NoteList notes={notes} />
                </details>
              )}
              {bad && (
                <p className="mt-0.5 inline-flex items-start gap-1 text-xs">
                  <CircleAlert className={"mt-0.5 size-3.5 shrink-0 text-destructive"} />
                  {`${bad.error}${bad.progress?.done.length ? ` 앞의 ${bad.progress.done.length}개 부분은 보관해 두었어요.` : ""} 원고는 그대로예요.`}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      {/* 전체 쓰기 시작 전에 어떻게 넣을지 먼저 물어봄 */}
      <Dialog open={starting} onOpenChange={setStarting}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>전체 {outline.length}개를 차례로 쓸까요?</DialogTitle>
            <DialogDescription>
              하나씩 순서대로 쓰고, 실패한 절은 건너뛴 뒤 끝에 다시 쓸 수 있어요. 지금 원고에는 {filled}개 절에 이미 글이 있어요.
            </DialogDescription>
          </DialogHeader>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={autoInsert} onChange={(e) => setAutoInsert(e.target.checked)} />
            <span>
              <b>비어 있는 절</b>은 받는 대로 원고에 넣고 저장
            </span>
          </label>
          <label className={cn("flex items-start gap-2 text-sm", !autoInsert && "opacity-50")}>
            <input type="checkbox" className="mt-1" disabled={!autoInsert} checked={autoInsert && replaceAll} onChange={(e) => setReplaceAll(e.target.checked)} />
            <span>
              <b>이미 글이 있는 {filled}개 절</b>도 새 초안으로 바꾸기 (바꾸기 전 원고는 히스토리에 저장돼요). 끄면 초안만 받아 두고 원고는
              그대로 둬요.
            </span>
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStarting(false)}>
              취소
            </Button>
            <Button
              onClick={() => {
                mode.current = { insert: autoInsert, replace: autoInsert && replaceAll };
                setStarting(false);
                void runQueue(outline.map((o) => o.raw));
              }}
            >
              <Layers /> 쓰기 시작
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!viewing} onOpenChange={(o) => !o && !inserting && !confirming && setViewing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle>AI 초안 미리보기 · {viewing.chapter}</DialogTitle>
                <DialogDescription>
                  목표 {num(viewing.target)}자 / 결과 {num(viewing.chars)}자
                  {viewing.ms ? ` · ${viewing.parts}개 부분 · ${Math.round(viewing.ms / 1000)}초` : ""} · 각주 {viewing.footnotes.length}개 · 근거 자료 {viewing.used.length}개 ·
                  [보완 필요] {viewing.needCheck}곳
                  {viewing.tidied ? ` · 반복 문장 ${viewing.tidied}개 정리` : ""} · {won(viewing.costUsd)}.{" "}
                  {"inserted" in viewing ? "원고에 넣은 초안이에요." : "아직 원고에 들어가지 않았어요."}
                </DialogDescription>
              </DialogHeader>
              <div className="rounded-lg border bg-card p-4">{renderPreview({ body: viewing.body, footnotes: viewing.footnotes })}</div>
              {!!viewing.notes?.length && (
                <details className="text-xs" open>
                  <summary className="cursor-pointer font-medium">보완 목록 {viewing.notes.length}개 (본문에는 들어가지 않아요)</summary>
                  <NoteList notes={viewing.notes} />
                </details>
              )}
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer">근거로 쓴 채택 자료 {viewing.used.length}개</summary>
                <ul className="mt-1 list-disc pl-5">
                  {viewing.used.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </details>
              <DialogFooter>
                <Button variant="outline" onClick={() => setViewing(null)} disabled={inserting}>
                  닫기
                </Button>
                <Button onClick={() => insert(viewing, false)} disabled={inserting || !!queue || "inserted" in viewing}>
                  {inserting ? <Loader2 className="animate-spin" /> : <CircleCheck />}이 절 자리에 넣기 (히스토리에 저장)
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirming} onOpenChange={(o) => !o && !inserting && setConfirming(null)}>
        <DialogContent>
          {confirming && old && (
            <>
              <DialogHeader>
                <DialogTitle>기존 글을 바꿀까요?</DialogTitle>
                <DialogDescription>
                  ‘{confirming.chapter}’에 이미 글이 {num(old.chars)}자 있어요
                  {old.subheads > 0 && ` (소제목 ${old.subheads}개 포함)`}
                  {old.hasTable && " — 표도 함께 바뀌어요"}. 새 초안 {num(confirming.chars)}자로 바꾸고, 다른 절은 그대로 둬요.
                </DialogDescription>
              </DialogHeader>
              <p className="text-sm">
                바꾸기 전 원고는 <b>히스토리</b>에 자동으로 저장돼서 언제든 되돌릴 수 있어요.
              </p>
              <DialogFooter>
                <Button variant="outline" onClick={() => setConfirming(null)} disabled={inserting}>
                  그대로 두기
                </Button>
                <Button onClick={() => insert(confirming, true)} disabled={inserting}>
                  {inserting ? <Loader2 className="animate-spin" /> : <CircleCheck />}
                  바꾸기
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
