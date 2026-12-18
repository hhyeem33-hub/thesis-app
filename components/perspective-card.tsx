"use client";

import { useState, useTransition } from "react";
import { CircleAlert, Compass, Loader2, Pencil, Save } from "lucide-react";
import { toast } from "sonner";
import { updatePerspective } from "@/app/source-actions";
import { PerspectiveFields } from "@/components/perspective-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GUEST_NOTICE, useGuest } from "@/components/use-guest";
import { composePerspective, MIN_PERSPECTIVE, parsePerspective, PERSPECTIVE_PARTS, partsLength } from "@/lib/perspective";
import { cn } from "@/lib/utils";

/**
 * ① 연구 설계 맨 위: 나의 관점 카드 (세 칸 보기 + 고치기). AI 장 초안·초록·목차 비평이 이 관점을 따른다.
 * 비었거나 50자 미만이면 알림 — ④ 챕터 집필·⑤ 통합 집필에 들어가면 관점 팝업이 먼저 뜬다.
 * 예전에 한 칸으로 적은 관점은 ② 나의 주장 칸에 그대로 보인다(지우지 않음).
 */
export function PerspectiveCard({ projectId, initial }: { projectId: string; initial: string }) {
  const [saved, setSaved] = useState(initial.trim());
  const [parts, setParts] = useState(() => parsePerspective(initial));
  const [editing, setEditing] = useState(!initial.trim());
  const [pending, start] = useTransition();
  const guest = useGuest();
  const empty = !saved;
  const composed = composePerspective(parts);
  const short = partsLength(parts) < MIN_PERSPECTIVE;
  const shown = parsePerspective(saved);
  const savedShort = !empty && partsLength(shown) < MIN_PERSPECTIVE;

  const save = () =>
    start(async () => {
      const r = await updatePerspective(projectId, composed);
      if (!r.ok) return void toast.error("저장하지 못했어요", { description: r.error });
      setSaved(composed);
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
        {savedShort && !editing && (
          <p className="flex items-center gap-2 rounded-lg bg-gold/15 px-3 py-2 text-sm">
            <CircleAlert className="size-4 shrink-0 text-gold" /> 세 칸 합쳐 {MIN_PERSPECTIVE}자보다 짧아요. [고치기]로 조금 더 적어야 ④ 챕터 집필·⑤ 통합 집필을 시작할 수 있어요.
          </p>
        )}
        {editing ? (
          <>
            {empty && (
              <p className="flex items-center gap-2 rounded-lg bg-gold/15 px-3 py-2 text-sm">
                <CircleAlert className="size-4 shrink-0 text-gold" /> 나의 관점을 적어 주세요. 적어야 ④ 챕터 집필·⑤ 통합 집필을 시작할 수 있어요.
              </p>
            )}
            <PerspectiveFields parts={parts} onChange={setParts} disabled={pending} idPrefix="card" />
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={save} disabled={pending || guest || short || composed === saved} title={guest ? GUEST_NOTICE : undefined}>
                {pending ? <Loader2 className="animate-spin" /> : <Save />}
                저장
              </Button>
              {!empty && (
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => (setParts(parsePerspective(saved)), setEditing(false))}>
                  취소
                </Button>
              )}
            </div>
          </>
        ) : (
          <div className="flex items-start gap-3">
            <dl className="flex flex-1 flex-col gap-2.5">
              {PERSPECTIVE_PARTS.filter((x) => shown[x.key]).map((x) => (
                <div key={x.key}>
                  <dt className="text-xs font-medium text-muted-foreground">
                    {x.mark} {x.label}
                  </dt>
                  <dd className="whitespace-pre-wrap text-[15px] leading-7">{shown[x.key]}</dd>
                </div>
              ))}
            </dl>
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              <Pencil />
              고치기
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
