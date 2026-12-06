"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Loader2, MessageSquareText, Save, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { approveOutlineAction, outlineAiAction, saveOutlineAction } from "@/app/writing-step-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useGuest } from "@/components/use-guest";
import type { OutlinePlan } from "@/lib/types";
import { outlineChapters } from "@/lib/writing";

const when = (iso: string) => new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" });

/** AI 집필 ① 목차: 초안 → AI 비평(자료 분석 근거) → 내 의견 → AI 수정 → 승인 */
export function OutlineStudio({ projectId, initial, fallback, hasKey }: { projectId: string; initial?: OutlinePlan; fallback: string; hasKey: boolean }) {
  const [plan, setPlan] = useState<OutlinePlan>(initial ?? { draft: fallback });
  const [draft, setDraft] = useState(initial?.draft || fallback);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();
  const guest = useGuest();
  const chapters = outlineChapters(draft);
  const changed = draft !== plan.draft;

  const run = (what: string, fn: () => Promise<{ ok: true; plan: OutlinePlan } | { ok: false; error: string }>, done: string) =>
    start(async () => {
      setBusy(what);
      const r = await fn();
      setBusy(null);
      if (!r.ok) return void toast.error(r.error);
      setPlan(r.plan);
      setDraft(r.plan.draft);
      toast.success(done);
    });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>목차</CardTitle>
          {plan.approvedAt && !changed ? (
            <span className="inline-flex items-center gap-1 text-sm font-medium text-success">
              <CheckCircle2 className="size-4" />
              승인 {when(plan.approvedAt)}
            </span>
          ) : (
            <span className="text-sm text-muted-foreground">승인 전 · 장 {chapters.length}개</span>
          )}
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={16}
            aria-label="목차"
            placeholder={"# 서론\n## 연구 배경\n## 연구 목적\n# 이론적 배경\n## …"}
            className="font-mono text-sm leading-7"
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={!!busy || guest} onClick={() => run("save", () => saveOutlineAction(projectId, draft, comment), "저장했어요")}>
              {busy === "save" ? <Loader2 className="animate-spin" /> : <Save />}
              저장
            </Button>
            <Button
              variant="outline"
              disabled={!!busy || guest || !hasKey}
              title={hasKey ? undefined : "AI 키가 필요해요"}
              onClick={() => run("critique", () => outlineAiAction(projectId, "critique", draft, comment), "AI 비평을 받았어요")}
            >
              {busy === "critique" ? <Loader2 className="animate-spin" /> : <Sparkles />}
              AI 비평 받기
            </Button>
            <Button
              className="ml-auto"
              disabled={!!busy || guest || !chapters.length}
              onClick={() => run("approve", () => approveOutlineAction(projectId, draft, true), "목차를 승인했어요 — 장별 집필에 쓰여요")}
            >
              {busy === "approve" ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
              승인
            </Button>
            {plan.approvedAt && (
              <Button variant="ghost" disabled={!!busy || guest} onClick={() => run("unapprove", () => approveOutlineAction(projectId, draft, false), "승인을 취소했어요")}>
                승인 취소
              </Button>
            )}
          </div>
          {!!plan.log?.length && (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">기록 {plan.log.length}개</summary>
              <ul className="mt-1 flex flex-col gap-0.5">
                {plan.log.map((l, i) => (
                  <li key={i}>
                    {when(l.at)} · {l.what}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>AI 비평 {plan.critique && <span className="text-sm font-normal text-muted-foreground">· {when(plan.critique.at)}</span>}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            {!plan.critique ? (
              <p className="text-muted-foreground">‘AI 비평 받기’를 누르면 자료 분석 결과를 근거로 목차를 비평해요.</p>
            ) : (
              <>
                <p>{plan.critique.summary}</p>
                <ol className="flex flex-col gap-2">
                  {plan.critique.points.map((p, i) => (
                    <li key={i} className="rounded-lg border p-2.5">
                      <p className="font-medium">{p.issue}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">근거: {p.evidence}</p>
                      <p className="mt-1 text-xs">→ {p.fix}</p>
                    </li>
                  ))}
                </ol>
                {plan.critique.suggested && (
                  <div className="flex flex-col gap-2 rounded-lg bg-secondary/60 p-2.5">
                    <pre className="max-h-56 overflow-auto font-mono text-xs leading-6 whitespace-pre-wrap">{plan.critique.suggested}</pre>
                    <Button size="sm" variant="outline" className="w-fit" onClick={() => setDraft(plan.critique!.suggested)}>
                      <Wand2 />
                      AI 목차로 바꾸기
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>내 의견</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={4} placeholder="예: 3장은 한국·중국을 나눠서 두 절로" aria-label="내 의견" />
            <Button
              variant="outline"
              className="w-fit"
              disabled={!!busy || guest || !hasKey || !comment.trim()}
              onClick={() => run("revise", () => outlineAiAction(projectId, "revise", draft, comment), "의견을 반영한 목차가 나왔어요")}
            >
              {busy === "revise" ? <Loader2 className="animate-spin" /> : <MessageSquareText />}
              의견 반영해 AI 수정
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
