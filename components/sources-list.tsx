"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Ban, Check, CheckCheck, FilePlus2, Library, Loader2, Pause, Search, X } from "lucide-react";
import { toast } from "sonner";
import { decideBatch } from "@/app/source-actions";
import { BulkClassify } from "@/components/bulk-classify";
import { GradeBadge } from "@/components/grade-badge";
import { Hint } from "@/components/hint";
import { SourceReviewDialog } from "@/components/source-review-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MATERIAL_TYPES, materialTypeOf } from "@/lib/material-type";
import { DECISION_LABEL, type Classification, type DecisionStatus, type Source } from "@/lib/types";
import { cn } from "@/lib/utils";

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeZone: "Asia/Seoul",
});

/** 목록에 필요한 것만 (본문 전체는 상세 화면에서) */
export type SourceListItem = Omit<Source, "content"> & { projectName: string | null; excerpt: string };

type Filter = "all" | "undecided" | DecisionStatus;
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "undecided", label: "미정" },
  { id: "adopted", label: "채택" },
  { id: "held", label: "보류" },
  { id: "excluded", label: "제외" },
];

export const STATUS_STYLE: Record<DecisionStatus, string> = {
  adopted: "bg-success/15 text-success",
  held: "bg-gold/25 text-foreground",
  excluded: "bg-muted text-muted-foreground line-through",
};

export function StatusBadge({ status }: { status: DecisionStatus | null | undefined }) {
  if (!status) return <span className="text-xs text-muted-foreground">미정</span>;
  return <span className={cn("rounded-md px-1.5 py-0.5 text-xs font-medium", STATUS_STYLE[status])}>{DECISION_LABEL[status]}</span>;
}

/** 최종 토픽이 있으면 그것, 없으면 AI 제안 (AI) */
export function topicOf(c: Classification | null | undefined) {
  if (c?.decision?.finalTopic) return { text: c.decision.finalTopic, ai: false };
  if (c?.topic) return { text: c.topic, ai: true };
  return null;
}

// ── 출처 종류 (KCI 논문 / 웹 / 옵시디언 / 파일) ────────────────────────────────

type Kind = "kci" | "web" | "obsidian" | "file";
const KIND_LABEL: Record<Kind, string> = { kci: "KCI 논문", web: "웹", obsidian: "옵시디언", file: "파일" };
const KIND_STYLE: Record<Kind, string> = {
  kci: "bg-primary text-primary-foreground",
  web: "border border-border bg-background text-muted-foreground",
  obsidian: "bg-gold/25 text-foreground",
  file: "bg-secondary text-foreground",
};
/** 옵시디언에서 가져온 자료는 id 가 '…-5xxx-axxx-…' 모양 (노트 경로로 만든 고정 id) */
const OBSIDIAN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/;

function kindOf(s: SourceListItem): Kind {
  if (s.bib?.kciId || s.bib?.category?.includes("KCI")) return "kci";
  if (OBSIDIAN_ID.test(s.id) || s.origin.includes("옵시디언")) return "obsidian";
  if (s.type === "pdf" || (s.type === "markdown" && !/^https?:/.test(s.origin))) return "file";
  return "web";
}

/** 화면에서만 제목 속 이모지를 뺀다 (저장된 제목은 그대로) */
const cleanTitle = (t: string) =>
  t
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}]/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim() || t;

type KindFilter = "all" | Kind;
const KIND_FILTERS: { id: KindFilter; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "kci", label: "KCI 논문" },
  { id: "web", label: "웹" },
  { id: "obsidian", label: "옵시디언" },
];

const DECIDE_BUTTONS = [
  { st: "adopted" as const, icon: Check, on: "bg-success text-white hover:bg-success/90" },
  { st: "held" as const, icon: Pause, on: "bg-gold text-white hover:bg-gold/90" },
  { st: "excluded" as const, icon: Ban, on: "bg-muted-foreground text-background hover:bg-muted-foreground/90" },
];

/** 화면에 바로 보일 결정 (AI 판단이 없으면 빈 판단에 붙임) — 진짜 저장 결과가 오면 그걸로 바꿈 */
function withStatus(c: Classification | null | undefined, status: DecisionStatus | null, at: string): Classification {
  const base: Classification = c ?? { para: "resources", relevance: 0, summary: "", classifiedAt: "" };
  const prev = base.decision ?? { status: null, finalTopic: "", finalKeywords: [], note: "", decidedAt: "" };
  return { ...base, decision: { ...prev, status, decidedAt: at } };
}

const checkClass = "size-4 cursor-pointer accent-[var(--primary)]";

/** 처음에 그리는 줄 수 */
const ROWS = 100;

const selectClass = "h-8 rounded-lg border border-input bg-card px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

export function SourcesList({ sources, hasKey, currentProjectId }: { sources: SourceListItem[]; hasKey: boolean; currentProjectId?: string }) {
  const [items, setItems] = useState(sources);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [kind, setKind] = useState<KindFilter>("all");
  // 서가 칸: 이 프로젝트/전체 · 유형 · 연도 · 관련도
  const [scope, setScope] = useState<"project" | "all">(currentProjectId && sources.some((s) => s.projectId === currentProjectId) ? "project" : "all");
  const [mtype, setMtype] = useState("");
  const [year, setYear] = useState("");
  const [grade, setGrade] = useState(0);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState(0);
  const [autoOpen, setAutoOpen] = useState(false);
  // 묶음 저장: 아직 안 보낸 결정(자료 id → 결정), 보내는 중인 개수, 보내기 타이머
  const queue = useRef(new Map<string, { status: DecisionStatus | null; what: string; before: Classification | null; done: ((ok: boolean) => void)[] }>());
  const inflight = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const kinds = useMemo(() => new Map(items.map((s) => [s.id, kindOf(s)])), [items]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: items.length, undecided: 0, adopted: 0, held: 0, excluded: 0 };
    for (const s of items) c[s.classification?.decision?.status ?? "undecided"]++;
    return c;
  }, [items]);
  const kindCounts = useMemo(() => {
    const c: Record<KindFilter, number> = { all: items.length, kci: 0, web: 0, obsidian: 0, file: 0 };
    for (const s of items) c[kinds.get(s.id)!]++;
    return c;
  }, [items, kinds]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((s) => {
      const status = s.classification?.decision?.status ?? "undecided";
      if (filter !== "all" && status !== filter) return false;
      if (kind !== "all" && kinds.get(s.id) !== kind) return false;
      if (scope === "project" && s.projectId !== currentProjectId) return false;
      if (mtype && (materialTypeOf(s) ?? "확인 필요") !== mtype) return false;
      if (year && (s.bib?.year ?? "") !== year) return false;
      if (grade && (s.classification?.relevance ?? 0) < grade) return false;
      if (!q) return true;
      return [
        s.title,
        s.origin,
        s.excerpt,
        s.projectName ?? "",
        s.classification?.summary ?? "",
        s.classification?.topic ?? "",
        s.classification?.decision?.finalTopic ?? "",
        (s.classification?.keywords ?? []).join(" "),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [query, filter, kind, scope, mtype, year, grade, currentProjectId, items, kinds]);
  const years = useMemo(() => [...new Set(items.map((s) => s.bib?.year).filter((y): y is string => !!y))].sort().reverse(), [items]);

  const patch = (id: string, classification: Classification) =>
    setItems((list) => list.map((s) => (s.id === id ? { ...s, classification } : s)));

  /**
   * 누르면 화면 색부터 바로 바꾸고(낙관적 표시), 저장은 모아서 한다.
   * 마지막으로 누르고 0.7초 동안 더 누르지 않으면 그동안 누른 것을 한 번에 서버로 보낸다(묶음 저장).
   * 한 번에 한 묶음만 보내고, 보내는 동안 누른 것은 다음 묶음으로. 같은 자료를 여러 번 누르면 마지막 것만.
   * 저장에 실패하면 그 묶음을 원래대로 되돌리고 ‘저장 실패’ 알림.
   */
  function save(ids: string[], status: DecisionStatus | null, what: string, now = false): Promise<boolean> {
    if (!ids.length) return Promise.resolve(true);
    const byId = new Map(items.map((s) => [s.id, s]));
    const idSet = new Set(ids);
    const done = new Promise<boolean>((resolve) => {
      let left = ids.length;
      let allOk = true;
      const one = (ok: boolean) => {
        allOk &&= ok;
        if (--left === 0) resolve(allOk);
      };
      for (const id of ids) {
        const prev = queue.current.get(id);
        queue.current.set(id, {
          status,
          what,
          before: prev ? prev.before : (byId.get(id)?.classification ?? null),
          done: [...(prev?.done ?? []), one],
        });
      }
    });
    const at = new Date().toISOString();
    setItems((list) => list.map((s) => (idSet.has(s.id) ? { ...s, classification: withStatus(s.classification, status, at) } : s)));
    setPending(queue.current.size + inflight.current);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, now ? 0 : 700);
    return done;
  }

  async function flush() {
    timer.current = null;
    if (inflight.current || !queue.current.size) return;
    const batch = [...queue.current];
    queue.current.clear();
    inflight.current = batch.length;
    setPending(batch.length);
    let r: Awaited<ReturnType<typeof decideBatch>>;
    try {
      r = await decideBatch(batch.map(([id, c]) => ({ id, status: c.status, what: c.what })));
    } catch {
      r = { ok: false, error: "서버에 닿지 못했어요. 인터넷 연결을 확인해 주세요." };
    }
    inflight.current = 0;
    const requeued = new Set(queue.current.keys()); // 보내는 동안 또 누른 자료는 그 결정이 우선
    if (!r.ok) {
      const revert = new Map(batch.filter(([id]) => !requeued.has(id)).map(([id, c]) => [id, c.before]));
      setItems((list) => list.map((s) => (revert.has(s.id) ? { ...s, classification: revert.get(s.id) ?? null } : s)));
      toast.error("저장 실패", { description: `${batch.length}개 · ${r.error} · 원래대로 되돌렸어요. 다시 눌러 주세요.` });
    } else {
      const saved = r.saved ?? {};
      setItems((list) => list.map((s) => (saved[s.id] && !requeued.has(s.id) ? { ...s, classification: saved[s.id] } : s)));
    }
    for (const [, c] of batch) for (const f of c.done) f(r.ok);
    setPending(queue.current.size);
    if (queue.current.size) void flush();
  }

  function decide(s: SourceListItem, status: DecisionStatus) {
    const next = s.classification?.decision?.status === status ? null : status; // 같은 버튼 다시 누르면 취소
    void save([s.id], next, next ? `${DECISION_LABEL[next]}(으)로 확정` : `${DECISION_LABEL[status]} 취소`);
  }

  async function decideSelected(status: DecisionStatus | null) {
    const ids = [...selected];
    if (!ids.length) return;
    const label = status ? DECISION_LABEL[status] : "미정";
    if (await save(ids, status, `여러 개 한꺼번에 ‘${label}’(으)로`, true)) {
      setSelected(new Set());
      toast.success(`${ids.length}개를 ‘${label}’(으)로 저장했어요`);
    }
  }

  // ‘관련도 4등급 이상 학술지·학위논문 모두 채택’ 대상: 지금 범위(이 프로젝트/전체)에서 아직 미정인 것만
  const autoPick = useMemo(() => {
    const pool = items.filter(
      (s) =>
        (scope !== "project" || s.projectId === currentProjectId) &&
        ["학술지논문", "학위논문"].includes(materialTypeOf(s) ?? "") &&
        (s.classification?.relevance ?? 0) >= 4
    );
    const st = (s: SourceListItem) => s.classification?.decision?.status ?? null;
    return {
      ids: pool.filter((s) => !st(s)).map((s) => s.id),
      adopted: pool.filter((s) => st(s) === "adopted").length,
      kept: pool.filter((s) => st(s) === "held" || st(s) === "excluded").length,
    };
  }, [items, scope, currentProjectId]);

  async function autoAdopt() {
    const ids = autoPick.ids;
    setAutoOpen(false);
    if (await save(ids, "adopted", "관련도 4등급 이상 학술지·학위논문 모두 채택", true))
      toast.success(`${ids.length}개를 채택했어요`);
  }

  // 저장 중에 창을 닫거나 새로고침하면 경고
  useEffect(() => {
    if (!pending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  // 한 번에 100줄만 그린다 (자료가 수백 개면 화면이 무거워짐). 거르기가 바뀌면 다시 100줄부터
  const sig = [query, filter, kind, scope, mtype, year, grade].join("|");
  const [lim, setLim] = useState({ sig, n: ROWS });
  const limit = lim.sig === sig ? lim.n : ROWS;
  const visible = shown.slice(0, limit);
  const shownIds = visible.map((s) => s.id);
  const allShownSelected = shownIds.length > 0 && shownIds.every((id) => selected.has(id));
  const toggleOne = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleShown = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of shownIds) {
        if (allShownSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });

  if (sources.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-12 text-center text-muted-foreground">
        <Library className="size-10" />
        <p className="font-medium">아직 모은 자료가 없어요.</p>
        <Link href="/sources/new" className={buttonVariants({ size: "sm" })}>
          <FilePlus2 />
          첫 자료 수집하기
        </Link>
      </div>
    );
  }


  return (
    <div className="flex flex-col gap-3">
      <BulkClassify hasKey={hasKey} pendingCount={items.filter((s) => !s.classification?.relevance).length} total={items.length} />

      {/* 검색 + 확정 상태 */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-60 flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="제목·출처·내용·토픽·키워드로 검색"
            className="pl-8"
            aria-label="자료 검색"
          />
        </div>
        <div className="inline-flex flex-wrap rounded-lg border p-0.5" role="tablist" aria-label="확정 상태">
          {FILTERS.map((f) => (
            <Button
              key={f.id}
              size="sm"
              role="tab"
              aria-selected={filter === f.id}
              variant={filter === f.id ? "secondary" : "ghost"}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
              <span className="text-xs text-muted-foreground tabular-nums">{counts[f.id]}</span>
            </Button>
          ))}
        </div>
      </div>

      {/* 서가 칸: 프로젝트 · 출처 · 유형 · 연도 · 관련도 */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="서가 칸">
        {currentProjectId && (
          <select value={scope} onChange={(e) => setScope(e.target.value as "project" | "all")} className={selectClass} aria-label="프로젝트">
            <option value="project">이 프로젝트</option>
            <option value="all">모든 프로젝트</option>
          </select>
        )}
        <select value={kind} onChange={(e) => setKind(e.target.value as KindFilter)} className={selectClass} aria-label="출처">
          {KIND_FILTERS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.id === "all" ? "출처 전체" : f.label} ({kindCounts[f.id]})
            </option>
          ))}
        </select>
        <select value={mtype} onChange={(e) => setMtype(e.target.value)} className={selectClass} aria-label="유형">
          <option value="">유형 전체</option>
          {[...MATERIAL_TYPES, "확인 필요"].map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select value={year} onChange={(e) => setYear(e.target.value)} className={selectClass} aria-label="연도">
          <option value="">연도 전체</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <select value={grade} onChange={(e) => setGrade(Number(e.target.value))} className={selectClass} aria-label="관련도">
          <option value={0}>관련도 전체</option>
          {[5, 4, 3, 2, 1].map((g) => (
            <option key={g} value={g}>
              관련도 {g}{g < 5 ? " 이상" : ""}
            </option>
          ))}
        </select>
        <Button size="sm" variant="outline" className="ml-auto" onClick={() => setAutoOpen(true)}>
          <CheckCheck />
          관련도 4등급 이상 학술지·학위논문 모두 채택
        </Button>
      </div>

      {/* 여러 개 골랐을 때: 한꺼번에 채택·보류·제외 */}
      {selected.size > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 bg-card px-3 py-2 shadow-sm">
          <span className="text-sm font-medium tabular-nums">{selected.size}개 선택</span>
          <Button size="sm" className="bg-success text-white hover:bg-success/90" onClick={() => decideSelected("adopted")}>
            <Check />
            채택
          </Button>
          <Button size="sm" className="bg-gold text-white hover:bg-gold/90" onClick={() => decideSelected("held")}>
            <Pause />
            보류
          </Button>
          <Button size="sm" variant="secondary" onClick={() => decideSelected("excluded")}>
            <Ban />
            제외
          </Button>
          <Button size="sm" variant="ghost" onClick={() => decideSelected(null)}>
            미정으로
          </Button>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelected(new Set())}>
            <X />
            선택 해제
          </Button>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        {pending > 0 && (
          <span className="mr-2 inline-flex items-center gap-1 text-primary">
            <Loader2 className="size-3 animate-spin" />
            저장 중…
          </span>
        )}
        {shown.length}개 보임 (전체 {items.length}개) · 줄을 누르면 자세히, 왼쪽 칸을 체크하면 여러 개 한꺼번에 · 등급 색: <GradeBadge grade={5} />{" "}
        <GradeBadge grade={4} /> <GradeBadge grade={3} /> <GradeBadge grade={2} /> <GradeBadge grade={1} />
      </p>

      <div className="overflow-hidden rounded-xl border bg-card">
        <Table className="table-fixed">
          <colgroup>
            <col className="w-11" />
            <col />
            <col className="w-24" />
            <col className="w-40" />
            <col className="w-32" />
          </colgroup>
          <TableHeader>
            <TableRow className="bg-secondary/50 hover:bg-secondary/50">
              <TableHead className="pl-4">
                <input
                  type="checkbox"
                  className={checkClass}
                  checked={allShownSelected}
                  onChange={toggleShown}
                  aria-label="보이는 자료 모두 고르기"
                />
              </TableHead>
              <TableHead className="pl-1">제목</TableHead>
              <TableHead>관련도</TableHead>
              <TableHead>토픽</TableHead>
              <TableHead className="pr-5 text-center">확정</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="reveal-list">
            {visible.map((s) => {
              const topic = topicOf(s.classification);
              const status = s.classification?.decision?.status ?? null;
              const k = kinds.get(s.id)!;
              const title = cleanTitle(s.title);
              return (
                <TableRow
                  key={s.id}
                  tabIndex={0}
                  aria-label={`${title} 자세히 보기`}
                  onClick={() => setReviewId(s.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && e.target === e.currentTarget) setReviewId(s.id);
                  }}
                  className={cn(
                    "cursor-pointer border-b border-border/50 transition-colors hover:bg-secondary/60 focus-visible:bg-secondary/60 focus-visible:outline-none",
                    status === "excluded" && "opacity-60",
                    selected.has(s.id) && "bg-primary/5"
                  )}
                >
                  <TableCell className="py-3.5 pl-4" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      className={checkClass}
                      checked={selected.has(s.id)}
                      onChange={() => toggleOne(s.id)}
                      onKeyDown={(e) => e.stopPropagation()}
                      aria-label={`${title} 고르기`}
                    />
                  </TableCell>
                  <TableCell className="py-3.5 pl-1 whitespace-normal">
                    <p className="line-clamp-2 leading-snug font-medium break-keep" title={s.title}>
                      {title}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span className={cn("rounded px-1.5 py-px text-[11px] font-medium", KIND_STYLE[k])}>{KIND_LABEL[k]}</span>
                      {s.bib?.year && <span className="tabular-nums">{s.bib.year}</span>}
                      {s.bib?.year && <span aria-hidden="true">·</span>}
                      <span className="tabular-nums">{dateFormat.format(new Date(s.updatedAt))}</span>
                    </div>
                  </TableCell>
                  <TableCell className="py-3.5 whitespace-normal">
                    <GradeBadge grade={s.classification?.relevance} />
                  </TableCell>
                  <TableCell className="py-3.5 whitespace-normal">
                    {topic ? (
                      <p className="line-clamp-2 text-sm leading-snug break-keep" title={topic.text}>
                        {topic.text}
                        {topic.ai && <span className="ml-1 text-[11px] text-muted-foreground">(AI)</span>}
                      </p>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="py-3.5 pr-5">
                    <div
                      className="mx-auto flex w-fit items-center gap-0.5 rounded-full border bg-background p-0.5"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      {DECIDE_BUTTONS.map(({ st, icon: Icon, on }) => (
                        <Hint key={st} label={status === st ? `${DECISION_LABEL[st]} (다시 누르면 취소)` : DECISION_LABEL[st]}>
                          <button
                            type="button"
                            aria-label={DECISION_LABEL[st]}
                            aria-pressed={status === st}
                            onClick={() => decide(s, st)}
                            className={cn(
                              "flex size-7 items-center justify-center rounded-full transition-colors disabled:opacity-50",
                              status === st ? on : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                            )}
                          >
                            <Icon className="size-3.5" />
                          </button>
                        </Hint>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {shown.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                  조건에 맞는 자료가 없어요.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {shown.length > visible.length && (
        <Button variant="outline" size="sm" className="mx-auto" onClick={() => setLim({ sig, n: limit + ROWS })}>
          {Math.min(ROWS, shown.length - visible.length)}개 더 보기 (남은 {shown.length - visible.length}개)
        </Button>
      )}

      <Dialog open={autoOpen} onOpenChange={setAutoOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>관련도 4등급 이상 학술지·학위논문 모두 채택</DialogTitle>
            <DialogDescription>
              {scope === "project" ? "이 프로젝트" : "모든 프로젝트"}에서 아직 <b>미정</b>인 자료만 채택으로 바꿔요.
            </DialogDescription>
          </DialogHeader>
          {autoPick.ids.length > 0 ? (
            <p className="text-sm">
              <b className="text-lg tabular-nums">{autoPick.ids.length}개</b>를 채택할까요?
            </p>
          ) : (
            <p className="text-sm">채택할 미정 자료가 없어요.</p>
          )}
          <p className="text-xs text-muted-foreground">
            이미 채택 {autoPick.adopted}개 · 보류·제외로 정한 {autoPick.kept}개는 그대로 둬요. 나중에 하나씩 다시 바꿀 수 있어요.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAutoOpen(false)}>
              취소
            </Button>
            <Button className="bg-success text-white hover:bg-success/90" disabled={!autoPick.ids.length} onClick={autoAdopt}>
              <Check />
              {autoPick.ids.length}개 채택
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SourceReviewDialog
        sourceId={reviewId}
        onClose={() => setReviewId(null)}
        onChange={(id, c) => patch(id, c)}
      />
    </div>
  );
}
