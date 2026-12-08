"use client";

import { useState, useTransition } from "react";
import { CircleAlert, Compass, Loader2, Pencil, Save } from "lucide-react";
import { toast } from "sonner";
import { updatePerspective } from "@/app/source-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useGuest } from "@/components/use-guest";
import { cn } from "@/lib/utils";
import { MIN_PERSPECTIVE } from "@/lib/validate";

/**
 * ① 연구 설계 맨 위: 나의 관점 카드 (보기 + 고치기). AI 장 초안·초록이 이 관점을 따른다.
 * 예전 프로젝트처럼 비어 있으면 막지 않고 "나의 관점을 적어 주세요" 알림만.
 */
export function PerspectiveCard({ projectId, initial }: { projectId: string; initial: string }) {
  const [saved, setSaved] = useState(initial);
  const [text, setText] = useState(initial);
  const [editing, setEditing] = useState(!initial.trim());
  const [pending, start] = useTransition();
  const guest = useGuest();
  const empty = !saved.trim();
  const len = text.trim().length;

  const save = () =>
    start(async () => {
      const r = await updatePerspective(projectId, text);
      if (!r.ok) return void toast.error("저장하지 못했어요", { description: r.error });
      setSaved(text.trim());
      setEditing(false);
      toast.success(r.changed?.length ? "나의 관점을 저장했어요" : "바뀐 내용이 없어요", {
        description: r.changed?.length ? "다음 AI 장 초안·초록부터 이 관점을 따라요." : undefined,
      });
    });

  return (
    <Card className={cn("border-l-4", empty ? "border-l-gold" : "border-l-primary")}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Compass className="size-5 text-primary" />
          나의 관점
        </CardTitle>
        <CardDescription>이 연구를 왜 하고, 무엇을 주장하고 싶은지 — AI가 장 초안·초록을 쓸 때 이 관점을 따라요.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {empty && !editing && (
          <p className="flex items-center gap-2 rounded-lg bg-gold/15 px-3 py-2 text-sm">
            <CircleAlert className="size-4 text-gold" /> 나의 관점을 적어 주세요.
          </p>
        )}
        {editing ? (
          <>
            {empty && (
              <p className="flex items-center gap-2 rounded-lg bg-gold/15 px-3 py-2 text-sm">
                <CircleAlert className="size-4 shrink-0 text-gold" /> 나의 관점을 적어 주세요. 적어 두면 AI 집필이 내 관점을 따라요.
              </p>
            )}
            <Textarea
              value={text}
              rows={4}
              maxLength={2000}
              disabled={pending}
              onChange={(e) => setText(e.target.value)}
              placeholder="이 연구를 왜 하고, 무엇을 주장하고 싶은지 내 말로 적어 주세요. (예: 한국은 ○○, 중국은 ○○ 가치를 더 중시할 것이라고 본다)"
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={save} disabled={pending || guest || text.trim() === saved}>
                {pending ? <Loader2 className="animate-spin" /> : <Save />}
                저장
              </Button>
              {!empty && (
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => (setText(saved), setEditing(false))}>
                  취소
                </Button>
              )}
              <span className={cn("ml-auto text-xs tabular-nums", len < MIN_PERSPECTIVE ? "text-muted-foreground" : "text-success")}>
                {len}자{len < MIN_PERSPECTIVE ? ` · ${MIN_PERSPECTIVE}자 이상 적으면 좋아요` : ""}
              </span>
            </div>
          </>
        ) : (
          !empty && (
            <div className="flex items-start gap-3">
              <p className="flex-1 whitespace-pre-wrap text-[15px] leading-7">{saved}</p>
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                <Pencil />
                고치기
              </Button>
            </div>
          )
        )}
      </CardContent>
    </Card>
  );
}
