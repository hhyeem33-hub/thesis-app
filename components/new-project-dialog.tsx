"use client";

import { GUEST_NOTICE, useGuest } from "@/components/use-guest";
import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Compass, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { createProject } from "@/app/actions";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PERSPECTIVE_GUIDE, PERSPECTIVE_SHORT, PERSPECTIVE_TITLE, PerspectiveFields } from "@/components/perspective-dialog";
import type { DocKind } from "@/lib/types";
import { cn } from "@/lib/utils";
import { setCurrentProject } from "@/app/project-actions";
import { composePerspective, emptyParts, partsLength, type PerspectiveParts } from "@/lib/perspective";
import { MAX_NAME_LENGTH, MIN_PERSPECTIVE, validateProjectName } from "@/lib/validate";
import { DOC_KIND_LABEL, DOC_KIND_PRESET, PICK_KINDS } from "@/lib/writing";

export function NewProjectDialog({
  existingNames,
  online = false,
  sidebar = false,
}: {
  existingNames: string[];
  /** 온라인(버셀): 기록만 저장하고 폴더는 만들지 않는다 */
  online?: boolean;
  /** 사이드바의 [+ 새 연구 프로젝트] 버튼 모양 (프로젝트 고르기 바로 아래) */
  sidebar?: boolean;
}) {
  const router = useRouter();
  // 홈의 "새 프로젝트 만들기" 버튼은 /projects?new=1 로 와서 창을 바로 연다 (사이드바 버튼은 이 주소에 반응하지 않음 — 창이 두 개 뜨지 않게)
  const requested = useSearchParams().get("new") === "1" && !sidebar;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  // 2단계 창: 1 = 제목·글 종류·연구 주제, 2 = 나의 관점 세 칸 (④ 챕터 집필 팝업과 같은 내용)
  const [stage, setStage] = useState<1 | 2>(1);
  const [parts, setParts] = useState<PerspectiveParts>(emptyParts);
  const [kind, setKind] = useState<DocKind>("thesis");
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const guest = useGuest();

  const nameError = validateProjectName(name, existingNames);
  const shownError = touched || name ? nameError : null;
  const perspectiveShort = partsLength(parts) < MIN_PERSPECTIVE;

  function reset() {
    setName("");
    setTopic("");
    setParts(emptyParts());
    setStage(1);
    setTouched(false);
    setServerError(null);
  }

  function handleOpenChange(next: boolean) {
    if (pending) return; // 만드는 중에는 창을 닫지 않는다
    if (!next && stage === 2) return; // 나의 관점 단계는 밖을 눌러도 닫히지 않음 ([이전]으로 돌아가 [취소])
    setOpen(next);
    if (!next) {
      reset();
      if (requested) router.replace("/projects");
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (nameError || pending) return;
    if (stage === 1) return void setStage(2);
    if (perspectiveShort) return;
    setServerError(null);
    const projectName = name.trim();
    startTransition(async () => {
      const result = await createProject({ name, description: topic, kind, topic, perspective: composePerspective(parts) });
      if (!result.ok) {
        setServerError(result.error);
        toast.error("프로젝트를 만들지 못했어요", { description: result.error });
        return;
      }
      setOpen(false);
      reset();
      // 새 프로젝트를 지금 프로젝트로 고르고 ① 연구 설계로
      if (result.id) {
        await setCurrentProject(result.id);
        router.push("/research");
      } else if (requested) router.replace("/projects");
      router.refresh();
      if (result.warning)
        toast.warning(`‘${projectName}’ 프로젝트를 만들었어요`, { description: result.warning });
      else
        toast.success(`‘${projectName}’ 프로젝트를 만들었어요`, {
          description: "옵시디언과 드라이브에 폴더가 생겼어요.",
        });
    });
  }

  return (
    <Dialog open={open || requested} onOpenChange={handleOpenChange}>
      {sidebar ? (
        <DialogTrigger
          render={
            <button
              type="button"
              className="jelly jelly-soft mx-2 flex items-center justify-center gap-1.5 rounded-full border border-jelly bg-baby px-3 py-2 text-sm font-semibold text-ink hover:bg-jelly/60"
            />
          }
        >
          <Plus className="size-4" />새 연구 프로젝트
        </DialogTrigger>
      ) : (
        <Hint label="제목·글 종류·연구 주제·나의 관점을 적어 새 프로젝트를 만들어요">
          <DialogTrigger render={<Button />}>
            <Plus />새 프로젝트
          </DialogTrigger>
        </Hint>
      )}
      <DialogContent showCloseButton={stage === 1} className={cn("max-h-[90vh] overflow-y-auto", stage === 1 ? "sm:max-w-lg" : "sm:max-w-xl")}>
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {stage === 1 ? (
            <>
            <DialogHeader>
              <DialogTitle>새 연구 프로젝트 만들기</DialogTitle>
              <DialogDescription>
                {online ? (
                  <>
                    온라인에서는 프로젝트 기록만 저장돼요. 옵시디언·드라이브 폴더는 내 컴퓨터에서만
                    만들어져요.
                  </>
                ) : (
                  <>
                    만들면 옵시디언과 구글 드라이브의 &lsquo;논문작업실&rsquo; 폴더 안에
                    같은 이름의 폴더가 자동으로 생겨요.
                  </>
                )}
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-2">
              <Label htmlFor="project-name">프로젝트 제목</Label>
              <Input
                id="project-name"
                value={name}
                maxLength={MAX_NAME_LENGTH + 10}
                placeholder="예: 2026 석사논문"
                autoFocus
                disabled={pending}
                aria-invalid={!!shownError}
                onChange={(e) => {
                  setName(e.target.value);
                  setServerError(null);
                }}
                onBlur={() => setTouched(true)}
              />
              {shownError ? (
                <p className="text-sm text-destructive">{shownError}</p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  폴더 이름으로 쓰여요. \ / : * ? &quot; &lt; &gt; | # ^ [ ] 는 쓸 수 없어요.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label>글 종류</Label>
              <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="글 종류">
                {PICK_KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={kind === k}
                    disabled={pending}
                    onClick={() => setKind(k)}
                    className={cn(
                      "rounded-lg border px-2 py-1.5 text-sm",
                      kind === k ? "border-primary bg-primary text-primary-foreground" : "border-input hover:bg-accent"
                    )}
                  >
                    {DOC_KIND_LABEL[k]}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {DOC_KIND_PRESET[kind].note} · 초록 {DOC_KIND_PRESET[kind].abstracts} · 참고문헌 권장 {DOC_KIND_PRESET[kind].refs.text}. 연구 설정에서 언제든 바꿀 수 있어요.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="project-topic">연구 주제</Label>
              <Input
                id="project-topic"
                value={topic}
                maxLength={500}
                disabled={pending}
                placeholder="예: 한·중 소비자의 수면 건강식품 소비에 나타난 웰니스 가치 비교"
                onChange={(e) => setTopic(e.target.value)}
              />
            </div>

            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-lg">
                  <Compass className="size-5 text-primary" />
                  {PERSPECTIVE_TITLE}
                </DialogTitle>
                <DialogDescription>{PERSPECTIVE_GUIDE}</DialogDescription>
              </DialogHeader>
              <PerspectiveFields parts={parts} onChange={setParts} disabled={pending} idPrefix="new" />
            </>
          )}

          {serverError && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {serverError}
            </p>
          )}

          <DialogFooter>
            {stage === 1 ? (
              <>
                <Button type="button" variant="outline" disabled={pending} onClick={() => handleOpenChange(false)}>
                  취소
                </Button>
                <Button type="submit" disabled={pending || guest || (touched && !!nameError)} title={guest ? GUEST_NOTICE : undefined}>
                  다음: 나의 관점
                  <ArrowRight />
                </Button>
              </>
            ) : (
              <>
                <Button type="button" variant="outline" disabled={pending} onClick={() => setStage(1)}>
                  <ArrowLeft />
                  이전
                </Button>
                <Button type="submit" disabled={pending || guest || perspectiveShort} title={perspectiveShort ? PERSPECTIVE_SHORT : guest ? GUEST_NOTICE : undefined}>
                  {pending && <Loader2 className="animate-spin" />}
                  {pending ? "만드는 중…" : "저장하고 프로젝트 만들기"}
                </Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
