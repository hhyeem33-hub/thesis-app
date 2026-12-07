"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EyeOff } from "lucide-react";
import { toast } from "sonner";
import { setProjectHidden } from "@/app/project-actions";
import { Button } from "@/components/ui/button";

type P = { id: string; name: string };

/** 프로젝트 숨기기·다시 보이기 (목록·사이드바에서만 안 보임, 데이터는 그대로) */
export function ProjectVisibility({ shown, hidden }: { shown: P[]; hidden: P[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [pick, setPick] = useState("");
  const run = (id: string, hide: boolean) =>
    start(async () => {
      const r = await setProjectHidden(id, hide);
      if (!r.ok) return void toast.error(r.error ?? "바꾸지 못했어요.");
      toast.success(hide ? "목록에서 숨겼어요. 데이터는 그대로예요." : "다시 보이게 했어요.");
      setPick("");
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <EyeOff className="size-4 text-muted-foreground" />
        <span className="font-medium">목록에서 숨기기</span>
        <select value={pick} onChange={(e) => setPick(e.target.value)} className="h-8 rounded-md border bg-background px-2" aria-label="숨길 프로젝트">
          <option value="">프로젝트 고르기</option>
          {shown.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <Button size="sm" variant="outline" disabled={!pick || pending} onClick={() => run(pick, true)}>
          숨기기
        </Button>
      </div>
      {hidden.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
          숨긴 프로젝트:
          {hidden.map((p) => (
            <Button key={p.id} size="sm" variant="ghost" disabled={pending} onClick={() => run(p.id, false)} title="다시 보이기">
              {p.name} · 보이기
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
