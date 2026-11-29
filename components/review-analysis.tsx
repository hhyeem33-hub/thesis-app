"use client";

import { Fragment, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, Download, FileUp, Loader2, Megaphone, NotebookPen, Sparkles, Square, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { classifyReviewsAction, insertReviewTableAction, updateReviewAction } from "@/app/review-actions";
import { GUEST_NOTICE, useGuest } from "@/components/use-guest";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  countable,
  DIMENSIONS,
  emptyCoding,
  pct,
  quoteInText,
  SENTIMENTS,
  summarize,
  VALUE_AREAS,
  type Review,
  type ReviewCoding,
} from "@/lib/review-types";
import { cn } from "@/lib/utils";

type Filter = "all" | "todo" | "unclassified" | "confirmed" | "ad" | "excluded";
const PAGE = 40;

const statusLabel = (r: Review) =>
  r.status === "confirmed" ? "확정" : r.status === "excluded" ? "제외" : r.coding ? "확인 전" : "분류 전";

export function ReviewAnalysis({ projectId, initialReviews }: { projectId: string; initialReviews: Review[] }) {
  const [items, setItems] = useState(initialReviews);
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [run, setRun] = useState<{ done: number; total: number; failed: number } | null>(null);
  const stop = useRef(false);
  const [uploading, setUploading] = useState(false);
  const [inserting, startInsert] = useTransition();
  const guest = useGuest();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const counts = useMemo(
    () => ({
      all: items.length,
      ko: items.filter((r) => r.country === "한국").length,
      zh: items.filter((r) => r.country === "중국").length,
      unclassified: items.filter((r) => !r.coding && r.status !== "excluded").length,
      todo: items.filter((r) => r.coding && r.status === "new").length,
      confirmed: items.filter((r) => r.status === "confirmed").length,
      excluded: items.filter((r) => r.status === "excluded").length,
      ad: items.filter((r) => r.coding?.ad.suspect || r.adDecision === "광고").length,
    }),
    [items]
  );
  const shown = useMemo(
    () =>
      items.filter((r) =>
        filter === "all"
          ? true
          : filter === "todo"
            ? r.coding && r.status === "new"
            : filter === "unclassified"
              ? !r.coding && r.status !== "excluded"
              : filter === "confirmed"
                ? r.status === "confirmed"
                : filter === "excluded"
                  ? r.status === "excluded"
                  : r.coding?.ad.suspect || r.adDecision === "광고"
      ),
    [items, filter]
  );
  const summary = useMemo(() => summarize(items), [items]);
  const merge = (list: Review[]) => setItems((cur) => cur.map((r) => list.find((x) => x.id === r.id) ?? r));

  async function upload(file: File) {
    setUploading(true);
    try {
      const form = new FormData();
      form.append("projectId", projectId);
      form.append("file", file);
      const res = await fetch("/api/reviews", { method: "POST", body: form });
      const data = (await res.json()) as { added?: number; duplicate?: number; empty?: number; over?: number; noCountry?: number; error?: string };
      if (!res.ok) throw new Error(data.error || "올리지 못했어요.");
      toast.success(`후기 ${data.added}개를 가져왔어요`, {
        description: [
          data.duplicate ? `이미 있는 후기 ${data.duplicate}개 건너뜀` : "",
          data.empty ? `원문이 빈 줄 ${data.empty}개 건너뜀` : "",
          data.over ? `최대 개수를 넘어 ${data.over}개 못 넣음` : "",
          data.noCountry ? `국가가 비어 있는 후기 ${data.noCountry}개 (집계에서 빠져요)` : "",
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
      });
      // 저장된 목록으로 새로 고침
      location.reload();
    } catch (e) {
      toast.error("엑셀을 올리지 못했어요", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  /** 분류 전 후기를 4개씩 AI 분류 (확정한 후기는 건드리지 않음) */
  async function classifyAll() {
    const ids = items.filter((r) => !r.coding && r.status !== "excluded").map((r) => r.id);
    if (!ids.length) return;
    stop.current = false;
    const p = { done: 0, total: ids.length, failed: 0 };
    setRun({ ...p });
    for (let i = 0; i < ids.length && !stop.current; i += 4) {
      const batch = ids.slice(i, i + 4);
      const r = await classifyReviewsAction(projectId, batch);
      if (!r.ok) {
        toast.error("AI 분류를 멈췄어요", { description: r.error });
        break;
      }
      merge(r.items);
      p.done += batch.length;
      p.failed += r.failed.length;
      setRun({ ...p });
      if (r.failed.length && r.failed.length === batch.length) {
        toast.error("AI 분류를 멈췄어요", { description: r.failed[0].error });
        break;
      }
    }
    setRun(null);
    toast.success(`AI 분류 ${p.done - p.failed}개 끝`, { description: "근거 문장을 확인하고 ‘확정’을 눌러 주세요. 확정한 것만 집계돼요." });
  }

  const open = openId ? items.find((r) => r.id === openId) ?? null : null;
  const openIndex = open ? shown.findIndex((r) => r.id === open.id) : -1;
  const pageItems = shown.slice(page * PAGE, page * PAGE + PAGE);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>1. 후기 모으기</CardTitle>
          <CardDescription>
            수집양식 엑셀에 후기를 한 줄씩 옮겨 적고 올려요. 작성자 아이디·닉네임은 적지 않아요(개인정보). 같은 후기는 두 번 들어가지 않아요.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <a href="/api/reviews" className={buttonVariants({ variant: "outline", size: "sm" })} download>
            <Download />
            수집양식 내려받기
          </a>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
          <Button size="sm" onClick={() => fileRef.current?.click()} disabled={uploading || guest} title={guest ? GUEST_NOTICE : undefined}>
            {uploading ? <Loader2 className="animate-spin" /> : <FileUp />}
            엑셀 올리기
          </Button>
          <span className="text-sm text-muted-foreground tabular-nums">
            후기 {counts.all}개 · 한국 {counts.ko} · 중국 {counts.zh}
          </span>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. AI 분류</CardTitle>
          <CardDescription>
            ① 구매 동기 ② 선택 기준 ③ 정보 탐색·신뢰 ④ 이용 경험·평가와 웰니스 가치지향 6영역을 후기 원문만 근거로 나눠요. AI가 댄 근거 문장이 원문에 그대로 없으면 그
            분류는 버려요. 중국어 후기는 한국어 번역도 붙어요.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          {run ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              <span className="text-sm tabular-nums">
                {run.done}/{run.total} 분류 중{run.failed ? ` · 실패 ${run.failed}` : ""}
              </span>
              <div className="h-2 w-40 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.round((run.done / run.total) * 100)}%` }} />
              </div>
              <Button size="sm" variant="ghost" onClick={() => (stop.current = true)}>
                <Square />
                멈추기
              </Button>
            </>
          ) : (
            <Button size="sm" onClick={classifyAll} disabled={!counts.unclassified || guest}>
              <Sparkles />
              분류 전 후기 {counts.unclassified}개 AI 분류
            </Button>
          )}
          <span className="text-xs text-muted-foreground">후기 하나에 약 0.1원 · 4개씩 나눠서 해요</span>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>3. 확인 · 확정</CardTitle>
          <CardDescription>후기를 눌러 분류와 근거 문장을 확인하고 고친 뒤 ‘확정’을 눌러요. 광고 의심 후기는 광고인지 직접 판단해요(광고면 집계에서 빠져요).</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", `전체 ${counts.all}`],
                ["unclassified", `분류 전 ${counts.unclassified}`],
                ["todo", `확인 전 ${counts.todo}`],
                ["confirmed", `확정 ${counts.confirmed}`],
                ["ad", `광고 의심 ${counts.ad}`],
                ["excluded", `제외 ${counts.excluded}`],
              ] as [Filter, string][]
            ).map(([f, label]) => (
              <Button
                key={f}
                size="sm"
                variant={filter === f ? "secondary" : "ghost"}
                onClick={() => {
                  setFilter(f);
                  setPage(0);
                }}
              >
                {label}
              </Button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {items.length ? "이 조건에 맞는 후기가 없어요." : "아직 후기가 없어요. 수집양식을 내려받아 후기를 적고 올려 주세요."}
            </p>
          ) : (
            <ul className="divide-y rounded-lg border text-sm">
              {pageItems.map((r) => (
                <li key={r.id}>
                  <button type="button" className="flex w-full items-start gap-3 px-3 py-2 text-left hover:bg-accent/50" onClick={() => setOpenId(r.id)}>
                    <span className="w-10 shrink-0 text-xs text-muted-foreground tabular-nums">{r.no || "—"}</span>
                    <span className="w-24 shrink-0 text-xs">
                      {r.country || "국가?"} · {r.platform || "—"}
                      {r.rating != null && <span className="block text-muted-foreground">★ {r.rating}</span>}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2">{r.text}</span>
                      {r.coding && (
                        <span className="mt-1 flex flex-wrap gap-1">
                          {r.coding.values.map((v) => (
                            <span key={v.area} className="rounded-full bg-primary/10 px-1.5 text-xs">
                              {v.area}
                            </span>
                          ))}
                          {r.coding.experience.sentiment && <span className="rounded-full bg-muted px-1.5 text-xs">{r.coding.experience.sentiment}</span>}
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1 text-xs">
                      <span
                        className={cn(
                          "rounded-full px-2",
                          r.status === "confirmed" ? "bg-primary text-primary-foreground" : r.status === "excluded" ? "bg-muted text-muted-foreground" : "border"
                        )}
                      >
                        {statusLabel(r)}
                      </span>
                      {(r.coding?.ad.suspect || r.adDecision) && (
                        <span className={cn("inline-flex items-center gap-0.5 rounded-full px-2", r.adDecision === "일반" ? "bg-muted" : "bg-gold/25")}>
                          <Megaphone className="size-3" />
                          {r.adDecision === "광고" ? "광고" : r.adDecision === "일반" ? "광고 아님" : "광고 의심"}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {pages > 1 && (
            <div className="flex items-center justify-center gap-2 text-sm">
              <Button size="icon-sm" variant="ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)} aria-label="앞 쪽">
                <ChevronLeft />
              </Button>
              <span className="tabular-nums">
                {page + 1} / {pages}
              </span>
              <Button size="icon-sm" variant="ghost" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} aria-label="다음 쪽">
                <ChevronRight />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <SummaryCard
        summary={summary}
        confirmed={items.filter(countable).length}
        inserting={inserting}
        disabled={guest}
        onInsert={() => {
          if (!window.confirm("확정한 후기로 만든 표를 글쓰기 Ⅳ장(넷째 장) 끝에 넣고 저장할까요?\n글쓰기 화면을 열어 두었다면, 넣은 뒤 그 화면을 새로 고침해 주세요(안 그러면 예전 내용으로 덮일 수 있어요).")) return;
          startInsert(async () => {
            const r = await insertReviewTableAction(projectId);
            if (!r.ok) {
              toast.error("글쓰기에 넣지 못했어요", { description: r.error });
              return;
            }
            toast.success(`글쓰기 ‘${r.chapter}’ 장에 표를 넣었어요`, {
              description: r.created ? "장이 4개보다 적어서 맨 끝에 ‘분석 결과’ 장을 새로 만들었어요." : "히스토리에 버전으로 남았어요.",
              action: { label: "글쓰기 열기", onClick: () => router.push(`/write?project=${projectId}`) },
            });
          });
        }}
      />

      {open && (
        <ReviewEditor
          key={open.id}
          projectId={projectId}
          review={open}
          disabled={guest}
          hasPrev={openIndex > 0}
          hasNext={openIndex >= 0 && openIndex < shown.length - 1}
          onMove={(d) => setOpenId(shown[openIndex + d]?.id ?? null)}
          onClose={() => setOpenId(null)}
          onSaved={(r) => merge([r])}
        />
      )}
    </div>
  );
}

/** 원문에서 근거 문장을 금색으로 */
function Highlighted({ text, quotes }: { text: string; quotes: string[] }) {
  const marks = quotes
    .map((q) => q.trim())
    .filter((q) => q && text.includes(q))
    .map((q) => ({ start: text.indexOf(q), end: text.indexOf(q) + q.length }))
    .sort((a, b) => a.start - b.start);
  const parts: { t: string; on: boolean }[] = [];
  let at = 0;
  for (const m of marks) {
    if (m.start < at) continue;
    parts.push({ t: text.slice(at, m.start), on: false }, { t: text.slice(m.start, m.end), on: true });
    at = m.end;
  }
  parts.push({ t: text.slice(at), on: false });
  return (
    <p className="whitespace-pre-wrap leading-7">
      {parts.map((p, i) =>
        p.on ? (
          <mark key={i} className="rounded bg-gold/35 px-0.5">
            {p.t}
          </mark>
        ) : (
          <Fragment key={i}>{p.t}</Fragment>
        )
      )}
    </p>
  );
}

function QuoteField({ value, text, onChange, label }: { value: string; text: string; onChange: (v: string) => void; label: string }) {
  const ok = !value.trim() || quoteInText(value, text);
  return (
    <div className="flex items-start gap-1.5">
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={1}
        aria-label={`${label} 근거 문장`}
        placeholder="근거 문장 (원문에서 그대로 복사)"
        className={cn("min-h-8 text-xs", !ok && "border-destructive")}
      />
      {value.trim() &&
        (ok ? (
          <Check className="mt-2 size-3.5 shrink-0 text-primary" aria-label="원문에 있음" />
        ) : (
          <TriangleAlert className="mt-2 size-3.5 shrink-0 text-destructive" aria-label="원문에 없음" />
        ))}
    </div>
  );
}

function ReviewEditor({
  projectId,
  review,
  disabled,
  hasPrev,
  hasNext,
  onMove,
  onClose,
  onSaved,
}: {
  projectId: string;
  review: Review;
  disabled: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  onMove: (d: -1 | 1) => void;
  onClose: () => void;
  onSaved: (r: Review) => void;
}) {
  const [c, setC] = useState<ReviewCoding>(review.coding ?? emptyCoding());
  const [ad, setAd] = useState<Review["adDecision"]>(review.adDecision);
  const [pending, start] = useTransition();
  const text = review.text;
  const quotes = [c.motive.quote, c.criteria.quote, c.info.quote, c.experience.quote, ...c.values.map((v) => v.quote)];
  // 근거 문장이 없거나 원문에 없는 분류가 있으면 확정할 수 없다 (원문만 근거)
  const problems = [
    ...DIMENSIONS.filter(({ key }) => c[key].label.trim() && !quoteInText(c[key].quote, text)).map((d) => d.label),
    ...c.values.filter((v) => !quoteInText(v.quote, text)).map((v) => v.area),
  ];

  const save = (status?: Review["status"]) =>
    start(async () => {
      const r = await updateReviewAction(projectId, review.id, { coding: c, status, adDecision: ad ?? null });
      if (!r.ok) {
        toast.error("저장하지 못했어요", { description: r.error });
        return;
      }
      onSaved(r.item);
      if (status === "confirmed") {
        toast.success("확정했어요");
        if (hasNext) onMove(1);
        else onClose();
      } else toast.success(status === "excluded" ? "분석에서 제외했어요" : "저장했어요");
    });

  const setDim = (key: (typeof DIMENSIONS)[number]["key"], patch: Partial<ReviewCoding["motive"]>) => setC((x) => ({ ...x, [key]: { ...x[key], ...patch } }));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            후기 {review.no || ""} · {review.country || "국가?"} · {review.platform || "플랫폼?"}
          </DialogTitle>
          <DialogDescription>
            {[review.product, review.productType, review.rating != null ? `★${review.rating}` : "", review.verified ? `구매인증 ${review.verified}` : "", review.postedAt]
              .filter(Boolean)
              .join(" · ") || "제품 정보 없음"}
            {" · "}
            {statusLabel(review)}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2 rounded-lg border bg-card p-3 text-sm">
          <p className="text-xs font-medium text-muted-foreground">후기 원문 (금색 = 근거 문장)</p>
          <Highlighted text={text} quotes={quotes} />
          {review.translation && (
            <p className="border-t pt-2 text-xs leading-6 text-muted-foreground">
              <b>한국어 번역(AI)</b> · {review.translation}
            </p>
          )}
          {review.ai && review.ai.droppedQuotes > 0 && (
            <p className="text-xs text-muted-foreground">AI가 댄 근거 중 원문에 없는 {review.ai.droppedQuotes}개는 버렸어요.</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-2.5 text-sm">
          <Megaphone className="size-4 text-gold" />
          {c.ad.suspect ? <span>광고 의심{c.ad.reason ? ` — ${c.ad.reason}` : ""}</span> : <span className="text-muted-foreground">AI: 광고 단서 없음</span>}
          <span className="ml-auto flex gap-1">
            {(["일반", "광고"] as const).map((d) => (
              <Button key={d} size="xs" variant={ad === d ? "secondary" : "ghost"} onClick={() => setAd(ad === d ? undefined : d)}>
                {d === "광고" ? "광고로 판단(집계 제외)" : "광고 아님"}
              </Button>
            ))}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {DIMENSIONS.map(({ key, label }) => (
            <div key={key} className="flex flex-col gap-1.5 rounded-lg border p-2.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">{label}</span>
                {key === "experience" && (
                  <select
                    value={c.experience.sentiment}
                    onChange={(e) => setC((x) => ({ ...x, experience: { ...x.experience, sentiment: e.target.value as ReviewCoding["experience"]["sentiment"] } }))}
                    className="ml-auto h-7 rounded-md border bg-transparent px-1.5 text-xs"
                    aria-label="이용 평가"
                  >
                    <option value="">평가 없음</option>
                    {SENTIMENTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <Input value={c[key].label} onChange={(e) => setDim(key, { label: e.target.value })} placeholder="해당 없음 (비워 두면 언급 없음)" className="h-8 text-sm" />
              <QuoteField label={label} value={c[key].quote} text={text} onChange={(v) => setDim(key, { quote: v })} />
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2 rounded-lg border p-2.5">
          <span className="text-sm font-medium">⑤ 웰니스 가치지향 (원문 근거가 있는 것만, 여러 개 가능)</span>
          <div className="grid gap-2 sm:grid-cols-2">
            {VALUE_AREAS.map((area) => {
              const v = c.values.find((x) => x.area === area);
              return (
                <div key={area} className="flex flex-col gap-1">
                  <label className="flex items-center gap-1.5 text-sm">
                    <input
                      type="checkbox"
                      checked={!!v}
                      onChange={(e) =>
                        setC((x) => ({ ...x, values: e.target.checked ? [...x.values, { area, quote: "" }] : x.values.filter((y) => y.area !== area) }))
                      }
                    />
                    {area}
                  </label>
                  {v && (
                    <QuoteField
                      label={area}
                      value={v.quote}
                      text={text}
                      onChange={(q) => setC((x) => ({ ...x, values: x.values.map((y) => (y.area === area ? { ...y, quote: q } : y)) }))}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {problems.length > 0 && (
          <p className="text-xs text-destructive">근거 문장이 비었거나 원문에 없어요: {problems.join(", ")} — 원문에서 그대로 복사하거나 그 분류를 지워 주세요.</p>
        )}

        <DialogFooter className="items-center gap-2 sm:justify-between">
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" disabled={!hasPrev || pending} onClick={() => onMove(-1)}>
              <ChevronLeft />
              이전
            </Button>
            <Button size="sm" variant="ghost" disabled={!hasNext || pending} onClick={() => onMove(1)}>
              다음
              <ChevronRight />
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {review.status !== "excluded" ? (
              <Button size="sm" variant="ghost" disabled={pending || disabled} onClick={() => save("excluded")}>
                분석에서 제외
              </Button>
            ) : (
              <Button size="sm" variant="ghost" disabled={pending || disabled} onClick={() => save("new")}>
                제외 풀기
              </Button>
            )}
            {review.status === "confirmed" && (
              <Button size="sm" variant="outline" disabled={pending || disabled} onClick={() => save("new")}>
                확정 취소
              </Button>
            )}
            <Button size="sm" variant="outline" disabled={pending || disabled} onClick={() => save()}>
              저장만
            </Button>
            <Button size="sm" disabled={pending || disabled || problems.length > 0} onClick={() => save("confirmed")}>
              {pending ? <Loader2 className="animate-spin" /> : <Check />}
              확정
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SummaryCard({
  summary: s,
  confirmed,
  inserting,
  disabled,
  onInsert,
}: {
  summary: ReturnType<typeof summarize>;
  confirmed: number;
  inserting: boolean;
  disabled: boolean;
  onInsert: () => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>4. 집계 (확정한 후기만)</CardTitle>
        <CardDescription>
          확정 {confirmed}건 · 한국 {s.n.한국} · 중국 {s.n.중국}
          {s.adExcluded ? ` · 광고로 판단해 뺀 후기 ${s.adExcluded}건` : ""}. 비율 = 그 나라 확정 후기 중 그 영역이 나타난 후기 비율(여러 영역 가능).
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <table className="w-full border-collapse text-sm">
          <caption className="mb-1 caption-top text-left text-xs text-muted-foreground">웰니스 가치지향 영역 분포</caption>
          <thead>
            <tr className="bg-muted/50">
              <th className="border px-2 py-1 text-left">영역</th>
              <th className="border px-2 py-1">한국(건)</th>
              <th className="border px-2 py-1">한국 비율</th>
              <th className="border px-2 py-1">중국(건)</th>
              <th className="border px-2 py-1">중국 비율</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {s.areas.map((a) => (
              <tr key={a.area}>
                <td className="border px-2 py-1">{a.area}</td>
                <td className="border px-2 py-1 text-center">{a.count.한국}</td>
                <td className="border px-2 py-1 text-center">{pct(a.count.한국, s.n.한국)}</td>
                <td className="border px-2 py-1 text-center">{a.count.중국}</td>
                <td className="border px-2 py-1 text-center">{pct(a.count.중국, s.n.중국)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="grid gap-3 sm:grid-cols-2">
          {DIMENSIONS.map(({ key, label }) => (
            <div key={key} className="rounded-lg border p-2.5 text-sm">
              <p className="mb-1 font-medium">{label}</p>
              {(["한국", "중국"] as const).map((country) => {
                const top = s.labels.find((l) => l.key === key && l.country === country)?.top ?? [];
                return (
                  <p key={country} className="text-xs leading-6">
                    <b>{country}</b>{" "}
                    {top.length ? top.map((t) => `${t.label}(${t.count})`).join(" · ") : <span className="text-muted-foreground">—</span>}
                    {key === "experience" && Object.keys(s.sentiment[country]).length > 0 && (
                      <span className="block text-muted-foreground">
                        평가: {Object.entries(s.sentiment[country]).map(([k, v]) => `${k} ${v}`).join(" · ")}
                      </span>
                    )}
                  </p>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">대표 인용문 (영역·나라마다 확정 후기에서 2개까지)</p>
          {s.quotes.length === 0 ? (
            <p className="text-sm text-muted-foreground">확정한 후기가 생기면 보여요.</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-sm">
              {s.quotes.map((q, i) => (
                <li key={i} className="rounded-md bg-muted/40 px-2.5 py-1.5">
                  <span className="mr-1.5 rounded bg-primary/10 px-1.5 text-xs">
                    {q.area} · {q.country}
                  </span>
                  “{q.quote}”<span className="ml-1 text-xs text-muted-foreground">(후기 {q.reviewNo})</span>
                  {q.translation && <span className="block text-xs text-muted-foreground">번역(후기 전체): {q.translation}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={onInsert} disabled={inserting || disabled || !confirmed}>
            {inserting ? <Loader2 className="animate-spin" /> : <NotebookPen />}
            글쓰기 Ⅳ장에 표 넣기
          </Button>
          <span className="text-xs text-muted-foreground">
            넷째 장(# 장 제목 네 번째) 끝에 마크다운 표와 주석 문단이 들어가고 히스토리에 남아요. 출력하면 &lt;표 N&gt; 번호가 붙어요.{" "}
            <Link href="/write" className="underline">
              글쓰기
            </Link>
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
