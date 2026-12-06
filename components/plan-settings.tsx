"use client";

import { useState, useTransition } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { savePlanAction } from "@/app/writing-step-actions";
import { Button } from "@/components/ui/button";
import { useGuest } from "@/components/use-guest";
import { VolumeCard } from "@/components/writing-flow";
import type { DocPlan } from "@/lib/types";

/** 연구 설정 → 분량 설정 (글 종류·장 수·장별 목표). 원고의 다른 내용은 건드리지 않음 */
export function PlanSettings({ projectId, body, initial }: { projectId: string; body: string; initial?: DocPlan }) {
  const [plan, setPlan] = useState(initial);
  const [pending, start] = useTransition();
  const guest = useGuest();
  const dirty = JSON.stringify(plan) !== JSON.stringify(initial);
  return (
    <div className="flex flex-col gap-2">
      <VolumeCard body={body} plan={plan} onChange={setPlan} />
      {dirty && plan && (
        <Button
          className="w-fit"
          disabled={pending || guest}
          onClick={() =>
            start(async () => {
              const r = await savePlanAction(projectId, plan);
              if (r.ok) toast.success("분량 설정을 저장했어요");
              else toast.error(r.error);
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" /> : <Save />}
          분량 저장
        </Button>
      )}
    </div>
  );
}
