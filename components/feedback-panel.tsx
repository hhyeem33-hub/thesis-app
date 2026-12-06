"use client";

import { useState, useTransition } from "react";
import { Loader2, ListChecks, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { addFeedbackAction, saveFeedbackAction } from "@/app/writing-step-actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { FeedbackItem } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * AI 집필 ⑦ 교수님 피드백 반영: 피드백을 붙여 넣으면 고칠 일 목록으로 나눔 → 자리로 가서 고치고 ‘반영’ 체크.
 * 반영할 때 저장 안 한 원고가 있으면 히스토리에 ‘피드백 반영: …’ 버전으로 저장.
 */
export function FeedbackPanel({
  projectId,
  initial,
  disabled,
  dirty,
  onJump,
  onSaveVersion,
}: {
  projectId: string;
  initial: FeedbackItem[];
  disabled: boolean;
  dirty: boolean;
  onJump: (where: string) => void;
  onSaveVersion: (memo: string) => Promise<boolean>;
}) {
  const [items, setItems] = useState(initial);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [, start] = useTransition();
  const left = items.filter((i) => !i.doneAt).length;

  const persist = (next: FeedbackItem[]) =>
    start(async () => {
      setItems(next);
      const r = await saveFeedbackAction(projectId, next);
      if (!r.ok) toast.error(r.error);
    });

  return (
    <div className="flex flex-col gap-3">
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="교수님 피드백을 붙여 넣어요" aria-label="교수님 피드백" />
      <Button
        size="sm"
        className="w-fit"
        disabled={busy || disabled || !text.trim()}
        onClick={() =>
          start(async () => {
            setBusy(true);
            const r = await addFeedbackAction(projectId, text);
            setBusy(false);
            if (!r.ok) return void toast.error(r.error);
            setItems(r.items);
            setText("");
            toast.success("고칠 목록에 넣었어요");
          })
        }
      >
        {busy ? <Loader2 className="animate-spin" /> : <ListChecks />}
        고칠 목록으로 나누기
      </Button>
      {items.length > 0 && <p className="text-xs text-muted-foreground">남은 것 {left} / {items.length}</p>}
      <ol className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto pr-1">
        {items.map((f) => (
          <li key={f.id} className={cn("rounded-lg border p-2.5 text-sm", f.doneAt && "opacity-60")}>
            <div className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-1 size-4 accent-[var(--orange)]"
                checked={!!f.doneAt}
                disabled={disabled}
                aria-label="반영함"
                onChange={async (e) => {
                  const on = e.target.checked;
                  if (on && dirty && !(await onSaveVersion(`피드백 반영: ${f.text}`.slice(0, 100)))) return;
                  persist(items.map((x) => (x.id === f.id ? { ...x, doneAt: on ? new Date().toISOString() : undefined } : x)));
                }}
              />
              <div className="min-w-0 flex-1">
                <p className={cn("font-medium", f.doneAt && "line-through")}>{f.text}</p>
                {f.action && <p className="mt-0.5 text-xs text-muted-foreground">→ {f.action}</p>}
                <button type="button" onClick={() => onJump(f.where)} className="mt-1 text-xs text-primary underline underline-offset-2">
                  {f.where || "전체"}
                </button>
              </div>
              <Button size="icon-xs" variant="ghost" aria-label="지우기" disabled={disabled} onClick={() => persist(items.filter((x) => x.id !== f.id))}>
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
