"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CircleAlert, CircleCheck, Eye, Layers, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ChapterDraft } from "@/lib/chapter-draft";
import { sectionState, type OutlineItem } from "@/lib/outline-plan";
import type { Footnote } from "@/lib/types";
import { cn } from "@/lib/utils";

export type OkDraft = Extract<ChapterDraft, { ok: true }>;
export type InsertResult = "done" | "has-text" | "failed";
type Item = { status: "running" } | (ChapterDraft & { inserted?: boolean });
type Saved = Record<string, Item>;

/** 대략 원화 (1달러 ≈ 1,400원) */
const won = (usd: number) => `약 ${Math.max(1, Math.round(usd * 1400)).toLocaleString()}원`;
const num = (v: number) => v.toLocaleString("ko-KR");
const storeKey = (projectId: string) => `section-drafts:${projectId}`;

const selectClass =
  "h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

async function requestDraft(projectId: string, chapter: string): Promise<ChapterDraft> {
  const retry = "원고는 그대로예요 — ‘다시 시도’를 눌러 주세요.";
  try {
    const res = await fetch("/api/write/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, chapter }),
    });
    if (res.status === 401) return { ok: false, chapter, error: "로그인이 풀렸어요. 다시 로그인해 주세요." };
    if (res.status === 504 || res.status === 408) return { ok: false, chapter, timeout: true, error: `시간이 너무 오래 걸려 멈췄어요. ${retry}` };
    if (!res.ok) return { ok: false, chapter, error: `서버가 답하지 못했어요 (${res.status}). ${retry}` };
    return (await res.json()) as ChapterDraft;
  } catch {
    return { ok: false, chapter, error: `연결이 끊겼어요. ${retry}` };
  }
}

/** 글쓰기 → AI 초안 탭: 목차의 절을 골라 채택 자료로 초안 받기 → 미리보기 → 그 절 자리에만 넣기 */
export function ChapterDrafter({
  projectId,
  items: outline,
  body,
  adoptedCount,
  disabled,
  renderPreview,
  onInsert,
}: {
  projectId: string;
  items: OutlineItem[];
  /** 지금 원고 본문 (절마다 이미 글이 있는지 보려고) */
  body: string;
  adoptedCount: number;
  disabled?: boolean;
  renderPreview: (doc: { body: string; footnotes: Footnote[] }) => React.ReactNode;
  /** 그 절 자리에 넣고 히스토리에 저장. 이미 글이 있는데 replace 가 아니면 "has-text" */
  onInsert: (draft: OkDraft, opts: { replace: boolean; quiet?: boolean }) => Promise<InsertResult>;
}) {
  const [picked, setPicked] = useState((outline.find((o) => o.role !== "intro") ?? outline[0])?.raw ?? "");
  const [results, setResults] = useState<Saved>({});
  const [queue, setQueue] = useState<{ total: number; done: number; now: string } | null>(null);
  const [single, setSingle] = useState(false);
  const [viewing, setViewing] = useState<OkDraft | null>(null);
  const [confirming, setConfirming] = useState<OkDraft | null>(null);
  const [starting, setStarting] = useState(false);
  const [autoInsert, setAutoInsert] = useState(true);
  const [replaceAll, setReplaceAll] = useState(false);
  const [inserting, setInserting] = useState(false);
  const stop = useRef(false);
  const mode = useRef({ insert: false, replace: false });
  const busy = single || !!queue;

  // 받아 둔 초안은 이 브라우저에도 보관 (새로고침해도 다시 받지 않게)
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const kept = JSON.parse(localStorage.getItem(storeKey(projectId)) ?? "{}") as Saved;
        setResults((cur) => ({ ...kept, ...cur }));
      } catch {
        // 보관된 것이 없거나 읽을 수 없으면 빈 목록으로 시작
      }
    });
    return () => clearTimeout(t);
  }, [projectId]);

  // 화면을 떠나면 다음 절부터는 쓰지 않음
  useEffect(() => {
    stop.current = false;
    return () => {
      stop.current = true;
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

  const set = (name: string, item: Item) =>
    setResults((prev) => {
      const next = { ...prev, [name]: item };
      try {
        localStorage.setItem(storeKey(projectId), JSON.stringify(Object.fromEntries(Object.entries(next).filter(([, v]) => "ok" in v && v.ok))));
      } catch {
        // 저장 공간이 없어도 화면에서는 계속 쓸 수 있음
      }
      return next;
    });

  async function runOne(name: string) {
    set(name, { status: "running" });
    const r = await requestDraft(projectId, name);
    set(name, r);
    return r;
  }

  async function one(name: string) {
    setSingle(true);
    const r = await runOne(name);
    setSingle(false);
    if (r.ok) setViewing(r);
    else if (r.insufficient) toast.warning(`‘${name}’ — 채택 자료가 부족해요`, { description: r.reason });
    else toast.error(r.timeout ? "시간이 초과됐어요" : "초안을 받지 못했어요", { description: r.error, action: { label: "다시 시도", onClick: () => void one(name) } });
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
      if (stop.current) break;
      setQueue({ total: names.length, done, now: name });
      const r = await runOne(name);
      if ("costUsd" in r) cost += r.costUsd;
      if (r.ok) {
        ok++;
        if (mode.current.insert && !stop.current && (await onInsert(r, { replace: mode.current.replace, quiet: true })) === "done") {
          put++;
          set(name, { ...r, inserted: true });
        }
      } else bad++;
      done++;
    }
    setQueue(null);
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
  const old = confirming && states[outline.findIndex((o) => o.raw === confirming.chapter)];

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-gold/50 bg-gold/5 p-3 text-sm">
      <div>
        <p className="inline-flex items-center gap-1.5 font-semibold">
          <Sparkles className="size-4 text-gold" /> 장별 AI 초안
        </p>
        <p className="text-xs text-muted-foreground">
          <b>채택한 자료 {adoptedCount}개</b>만 근거로, <b>나의 관점</b>에 맞춰 절 하나씩 써요. 문장마다 근거 자료가 각주로 달리고, 자료에
          없는 내용은 [보완 필요]로 표시돼요. 한 절에 약 10~20원.
        </p>
      </div>

      {adoptedCount === 0 ? (
        <p className="rounded-md bg-gold/15 px-3 py-2">
          채택한 자료가 없어요.{" "}
          <Link href="/sources" className="font-medium underline">
            자료 관리
          </Link>
          에서 쓸 자료를 ‘채택’해 주세요.
        </p>
      ) : (
        <>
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
          {queue && (
            <div className="flex flex-col gap-1.5 rounded-md border bg-card p-2.5" role="status">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">
                  <b>
                    {queue.done}/{queue.total}
                  </b>{" "}
                  · 지금 쓰는 절: {queue.now}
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
        </>
      )}

      <ul className="flex flex-col gap-1.5">
        {outline.map((o, i) => {
          const it = results[o.raw];
          const now = states[i];
          const done = it && "ok" in it && it.ok ? it : null;
          const bad = it && "ok" in it && !it.ok ? it : null;
          return (
            <li key={`${i}-${o.raw}`} className={cn("rounded-md border bg-card px-2.5 py-1.5", o.level > 1 && "ml-3", o.level > 2 && "ml-6")}>
              <div className="flex items-center gap-2">
                <span className={cn("min-w-0 flex-1 truncate", o.level === 1 && "font-semibold")} title={o.raw}>
                  {o.raw}
                </span>
                {it && "status" in it && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" /> 쓰는 중…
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
                    <RotateCcw /> 다시 시도
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                목표 {num(o.target)}자{o.role === "intro" && " (짧은 도입)"} / 결과{" "}
                {done ? <b className={cn(done.chars < o.target * 0.7 && o.role !== "intro" ? "text-primary" : "text-foreground")}>{num(done.chars)}자</b> : "–"}
                {" · "}지금 원고 {num(now.chars)}자
              </p>
              {bad && (
                <p className="mt-0.5 inline-flex items-start gap-1 text-xs">
                  <CircleAlert className={cn("mt-0.5 size-3.5 shrink-0", bad.insufficient ? "text-gold" : "text-destructive")} />
                  {bad.insufficient ? `채택 자료가 부족해요: ${bad.reason}` : bad.error}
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
                  목표 {num(viewing.target)}자 / 결과 {num(viewing.chars)}자 · 각주 {viewing.footnotes.length}개 · 근거 자료 {viewing.used.length}개 ·
                  [보완 필요] {viewing.needCheck}곳 · {won(viewing.costUsd)}.{" "}
                  {"inserted" in viewing ? "원고에 넣은 초안이에요." : "아직 원고에 들어가지 않았어요."}
                </DialogDescription>
              </DialogHeader>
              <div className="rounded-lg border bg-card p-4">{renderPreview({ body: viewing.body, footnotes: viewing.footnotes })}</div>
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
