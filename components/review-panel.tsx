"use client";

import { useState, useTransition } from "react";
import { Loader2, ScanSearch, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { reviewAction } from "@/app/writing-step-actions";
import { Button } from "@/components/ui/button";
import { REVIEW_KIND_LIST, type ReviewIssue, type ReviewKind } from "@/lib/writing";
import { cn } from "@/lib/utils";

const TONE: Record<ReviewKind, string> = {
  중복: "bg-secondary text-foreground",
  "계획형 문장": "bg-gold/25 text-foreground",
  "근거 없는 주장": "bg-primary/15 text-primary",
};

/** AI 집필 ④ 검토: 중복·계획형 문장·근거 없는 주장 (규칙 + AI), 누르면 본문의 그 문장으로 */
export function ReviewPanel({ projectId, body, hasKey, disabled, onJump }: { projectId: string; body: string; hasKey: boolean; disabled: boolean; onJump: (quote: string) => void }) {
  const [issues, setIssues] = useState<ReviewIssue[] | null>(null);
  const [filter, setFilter] = useState<ReviewKind | null>(null);
  const [busy, setBusy] = useState<"rule" | "ai" | null>(null);
  const [, start] = useTransition();

  const check = (ai: boolean) =>
    start(async () => {
      setBusy(ai ? "ai" : "rule");
      const r = await reviewAction(projectId, body, ai);
      setBusy(null);
      if (!r.ok) return void toast.error(r.error);
      setIssues(r.issues);
      if (r.aiError) toast.info(r.aiError);
      else toast.success(r.issues.length ? `${r.issues.length}곳을 찾았어요` : "고칠 곳을 찾지 못했어요");
    });

  const shown = (issues ?? []).filter((i) => !filter || i.kind === filter);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => check(false)} disabled={!!busy || disabled}>
          {busy === "rule" ? <Loader2 className="animate-spin" /> : <ScanSearch />}
          빠른 검토
        </Button>
        <Button size="sm" onClick={() => check(true)} disabled={!!busy || disabled || !hasKey} title={hasKey ? undefined : "AI 키가 필요해요"}>
          {busy === "ai" ? <Loader2 className="animate-spin" /> : <Sparkles />}
          AI 검토
        </Button>
      </div>
      {issues && (
        <div className="flex flex-wrap gap-1">
          {REVIEW_KIND_LIST.map((k) => {
            const n = issues.filter((i) => i.kind === k).length;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(filter === k ? null : k)}
                className={cn("rounded-full px-2.5 py-0.5 text-xs", TONE[k], filter === k && "ring-2 ring-ring")}
              >
                {k} {n}
              </button>
            );
          })}
        </div>
      )}
      <ol className="flex max-h-[65vh] flex-col gap-2 overflow-y-auto pr-1">
        {shown.map((i, n) => (
          <li key={n}>
            <button type="button" onClick={() => onJump(i.quote)} className="w-full rounded-lg border p-2.5 text-left text-sm hover:bg-accent/50">
              <span className="flex items-center gap-1.5 text-xs">
                <span className={cn("rounded px-1.5", TONE[i.kind])}>{i.kind}</span>
                <span className="truncate text-muted-foreground">{i.where}</span>
                <span className="ml-auto text-muted-foreground">{i.by}</span>
              </span>
              <span className="mt-1 line-clamp-2 block font-serif">{i.quote}</span>
              <span className="mt-1 block text-xs text-muted-foreground">
                {i.why} → {i.fix}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
