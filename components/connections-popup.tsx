"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CircleHelp, Loader2, PlugZap, RefreshCw } from "lucide-react";
import { recheckAllConnections, recheckConnection } from "@/app/connection-actions";
import { useDriveConnected } from "@/components/google-status";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { CheckResult } from "@/lib/connections";
import { cn } from "@/lib/utils";

// 사이드바 아래 연결 상태(Obsidian·Drive·KCI·AI)를 누르거나 [연결 상태] 버튼 → 팝업 표
// 서비스 / 상태(초록 연결됨 · 회색 안 됨 · 빨강 오류) / 마지막 확인 / 하는 일 / [다시 확인]. 키는 ‘설정됨 / 없음’만.

const DOT = { ok: "bg-success", off: "bg-muted-foreground/40", error: "bg-destructive" } as const;
const WORD = { ok: "연결됨", off: "안 됨", error: "오류" } as const;
const TEXT = { ok: "text-success", off: "text-muted-foreground", error: "text-destructive" } as const;
const time = (iso: string) => new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** "연결됨 · 이유" → 앞부분은 상태, 뒷부분은 작은 글씨 */
function split(summary: string) {
  const i = summary.lastIndexOf(" · ");
  return i < 0 ? { note: summary, sub: undefined } : { note: summary.slice(0, i), sub: summary.slice(i + 3) };
}

/** 온라인 드라이브는 이 브라우저의 구글 로그인으로 판단 */
function useLive(r: CheckResult, online: boolean): CheckResult {
  const drive = useDriveConnected();
  if (r.id === "drive" && online && drive) return { ...r, state: "ok", summary: "연결됨 · 이 브라우저에서 구글 로그인", detail: "로그인은 이 탭에서 1시간 동안 유지돼요." };
  return r;
}

function SidebarDot({ r, online }: { r: CheckResult; online: boolean }) {
  const d = useLive(r, online);
  const { note, sub } = split(d.summary);
  return (
    <span className="flex min-w-0 flex-col" title={`${d.name}: ${d.summary}`}>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className={cn("size-2 shrink-0 rounded-full", DOT[d.state])} aria-hidden="true" />
        <span className="truncate">
          {d.short} <span className={TEXT[d.state]}>· {note}</span>
        </span>
      </span>
      {sub && <span className="truncate pl-3.5 text-left text-[11px] text-muted-foreground">{sub}</span>}
    </span>
  );
}

function Row({ r, online, onRecheck, busy }: { r: CheckResult; online: boolean; onRecheck: () => void; busy: boolean }) {
  const d = useLive(r, online);
  return (
    <tr className="border-b align-top last:border-b-0">
      <td className="py-3 pr-3">
        <p className="font-medium">{d.name}</p>
        {d.key && <p className="text-[11px] text-muted-foreground">API 키: {d.key}</p>}
      </td>
      <td className="py-3 pr-3">
        <span className={cn("inline-flex items-center gap-1.5 font-medium whitespace-nowrap", TEXT[d.state])}>
          <span className={cn("size-2.5 rounded-full", DOT[d.state])} aria-hidden="true" />
          {WORD[d.state]}
        </span>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{split(d.summary).sub ?? ""}</p>
      </td>
      <td className="py-3 pr-3 text-xs whitespace-nowrap text-muted-foreground tabular-nums">{time(d.checkedAt)}</td>
      <td className="py-3 pr-3 text-xs">
        <p>{d.role}</p>
        {d.detail && <p className="mt-1 text-[11px] break-all text-muted-foreground">{d.detail}</p>}
        {d.state !== "ok" && (
          <p className="mt-1.5 flex gap-1 rounded-md bg-muted px-2 py-1.5 text-[11px]">
            <CircleHelp className="mt-px size-3.5 shrink-0 text-primary" />
            <span>
              <b>어떻게 연결하나요?</b> {d.howTo}
              {d.fixHref && (
                <>
                  {" "}
                  <Link href={d.fixHref} className="text-primary underline">
                    바로 가기
                  </Link>
                </>
              )}
            </span>
          </p>
        )}
      </td>
      <td className="py-3">
        <Button size="sm" variant="outline" disabled={busy} onClick={onRecheck}>
          {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          다시 확인
        </Button>
      </td>
    </tr>
  );
}

export function ConnectionsPopup({ initial, online }: { initial: CheckResult[]; online: boolean }) {
  const [results, setResults] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [allPending, startAll] = useTransition();

  const recheck = async (id: string) => {
    setBusy(id);
    try {
      const r = await recheckConnection(id);
      if (r) setResults((list) => list.map((x) => (x.id === id ? r : x)));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog>
      <DialogTrigger
        render={<button type="button" className="flex w-full flex-col gap-1 rounded-md p-1 text-left hover:bg-sidebar-accent" aria-label="연결 상태 자세히 보기" />}
      >
        {results.map((r) => (
          <SidebarDot key={r.id} r={r} online={online} />
        ))}
      </DialogTrigger>
      <DialogTrigger
        render={
          <button
            type="button"
            className="flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
          />
        }
      >
        <PlugZap className="size-3.5" />
        연결 상태
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>API 연결 상태</DialogTitle>
          <DialogDescription>
            지금 로그인한 계정 기준이에요. 키 값은 보여 주지 않고 ‘설정됨 / 없음’만 알려 줘요.
          </DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">서비스</th>
                <th className="py-2 pr-3 font-medium">상태</th>
                <th className="py-2 pr-3 font-medium">마지막 확인</th>
                <th className="py-2 pr-3 font-medium">하는 일</th>
                <th className="py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <Row key={r.id} r={r} online={online} busy={busy === r.id || allPending} onRecheck={() => void recheck(r.id)} />
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            <span className="mr-2 inline-flex items-center gap-1"><span className={cn("size-2 rounded-full", DOT.ok)} /> 연결됨</span>
            <span className="mr-2 inline-flex items-center gap-1"><span className={cn("size-2 rounded-full", DOT.off)} /> 안 됨</span>
            <span className="inline-flex items-center gap-1"><span className={cn("size-2 rounded-full", DOT.error)} /> 오류</span>
          </span>
          <Button size="sm" variant="secondary" disabled={allPending || !!busy} onClick={() => startAll(async () => setResults(await recheckAllConnections()))}>
            {allPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            모두 다시 확인
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
