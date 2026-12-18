"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Compass, Loader2, Lock, PenLine } from "lucide-react";
import { toast } from "sonner";
import { updatePerspective } from "@/app/source-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { GUEST_NOTICE, useGuest } from "@/components/use-guest";
import {
  composePerspective,
  emptyParts,
  MIN_PERSPECTIVE,
  PERSPECTIVE_EXAMPLE,
  PERSPECTIVE_PARTS,
  parsePerspective,
  partsLength,
  type PerspectiveParts,
} from "@/lib/perspective";
import { cn } from "@/lib/utils";

export const PERSPECTIVE_TITLE = "논문을 쓰기 전에, 나의 관점을 적어 주세요";
export const PERSPECTIVE_GUIDE = "이 연구를 왜 하는지, 무엇을 주장하고 싶은지 내 말로 적어 주세요. AI는 이 관점을 따라 글을 씁니다.";
export const PERSPECTIVE_SHORT = "나의 관점을 적어야 집필을 시작할 수 있어요";

/** 나의 관점 세 칸 (팝업 · 새 프로젝트 창 · ① 연구 설계 카드가 같이 씀) */
export function PerspectiveFields({
  parts,
  onChange,
  disabled,
  idPrefix = "pv",
  showExample = true,
}: {
  parts: PerspectiveParts;
  onChange: (p: PerspectiveParts) => void;
  disabled?: boolean;
  idPrefix?: string;
  showExample?: boolean;
}) {
  const total = partsLength(parts);
  const short = total < MIN_PERSPECTIVE;
  return (
    <div className="flex flex-col gap-4">
      {showExample && (
        <p className="rounded-xl bg-baby/50 px-3 py-2 text-sm leading-6 text-muted-foreground">
          <span className="mr-1 font-medium">예시</span>
          {PERSPECTIVE_EXAMPLE}
        </p>
      )}
      {PERSPECTIVE_PARTS.map((x) => (
        <div key={x.key} className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-${x.key}`}>
            {x.mark} {x.label}
          </Label>
          <Textarea
            id={`${idPrefix}-${x.key}`}
            value={parts[x.key]}
            rows={2}
            maxLength={700}
            disabled={disabled}
            placeholder={x.placeholder}
            onChange={(e) => onChange({ ...parts, [x.key]: e.target.value })}
          />
        </div>
      ))}
      <p className="flex items-start justify-between gap-3 text-xs" aria-live="polite">
        <span className={short ? "text-destructive" : "text-success"}>
          {short ? PERSPECTIVE_SHORT : "좋아요! AI가 이 관점을 따라 글을 써요. ① 연구 설계에서 언제든 고칠 수 있어요."}
        </span>
        <span className={cn("shrink-0 tabular-nums", short ? "text-destructive" : "text-success")}>
          세 칸 합계 {total} / {MIN_PERSPECTIVE}자
        </span>
      </p>
    </div>
  );
}

/**
 * ④ 챕터 집필·⑤ 통합 집필에 들어왔는데 지금 프로젝트의 ‘나의 관점’이 비었거나 50자 미만이면 자동으로 뜨는 팝업.
 * 이미 적은 관점(짧은 것·예전 한 칸 관점)은 칸에 미리 채워 이어서 쓰게 한다 (지우지 않음).
 * 밖을 눌러도·Esc 로도 닫히지 않음. [나중에] = 대시보드로 (집필 화면은 관점을 적어야 열림).
 * 저장하면 화면을 다시 불러와 집필 화면이 열린다.
 */
export function PerspectiveGate({ projectId, projectName, initial = "" }: { projectId: string; projectName: string; initial?: string }) {
  const router = useRouter();
  const guest = useGuest();
  const [open, setOpen] = useState(true);
  const [parts, setParts] = useState<PerspectiveParts>(() => (initial.trim() ? parsePerspective(initial) : emptyParts()));
  const [pending, start] = useTransition();
  const short = partsLength(parts) < MIN_PERSPECTIVE;

  const save = () =>
    start(async () => {
      const r = await updatePerspective(projectId, composePerspective(parts));
      if (!r.ok) return void toast.error("저장하지 못했어요", { description: r.error });
      toast.success("나의 관점을 저장했어요", { description: "이제 AI가 이 관점을 따라 장 초안·초록을 써요." });
      setOpen(false);
      router.refresh();
    });

  const later = () => router.push("/dashboard");

  return (
    <>
      {/* 팝업 뒤 자리: 관점을 적기 전에는 집필 화면 대신 이 안내만 */}
      <Card className="border-l-4 border-l-gold">
        <CardContent className="flex flex-col items-start gap-3 py-2">
          <p className="flex items-center gap-2 font-medium">
            <Lock className="size-4 text-gold" />
            {PERSPECTIVE_SHORT}
          </p>
          <p className="text-sm text-muted-foreground">
            {initial.trim()
              ? `‘${projectName}’ 프로젝트의 나의 관점이 ${MIN_PERSPECTIVE}자보다 짧아요. 조금 더 적어 주세요.`
              : `‘${projectName}’ 프로젝트에 아직 나의 관점이 없어요.`}
          </p>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setOpen(true)}>
              <PenLine />
              나의 관점 적기
            </Button>
            <Button size="sm" variant="outline" onClick={later}>
              대시보드로
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 밖 클릭·Esc 로는 닫히지 않게: onOpenChange 를 받지 않음 */}
      <Dialog open={open} onOpenChange={() => {}}>
        <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Compass className="size-5 text-primary" />
              {PERSPECTIVE_TITLE}
            </DialogTitle>
            <DialogDescription>{PERSPECTIVE_GUIDE}</DialogDescription>
          </DialogHeader>
          <PerspectiveFields parts={parts} onChange={setParts} disabled={pending} idPrefix="gate" />
          {guest && <p className="rounded-md bg-gold/15 px-3 py-2 text-xs">{GUEST_NOTICE}</p>}
          <DialogFooter>
            <Button variant="outline" disabled={pending} onClick={later}>
              나중에
            </Button>
            <Button onClick={save} disabled={pending || guest || short} title={short ? PERSPECTIVE_SHORT : guest ? GUEST_NOTICE : undefined}>
              {pending && <Loader2 className="animate-spin" />}
              저장하고 집필 시작
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
