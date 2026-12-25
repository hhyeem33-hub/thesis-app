"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleCheck, Loader2, RotateCcw, Sparkles, TriangleAlert, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { restoreVersion } from "@/app/write-actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { StartReply, TaskReply } from "@/lib/final-run";
import type { Gap } from "@/lib/final-tidy";
import type { Footnote, TidyReport } from "@/lib/types";

// ⑤ 최종 정리 화면: 버튼 하나로 시작 → 문단마다 AI → 초록 → 저장. 다 끝나기 전에는 원고가 바뀌지 않는다.
// 중간 결과는 이 브라우저에 보관해 새로고침해도 이어서 할 수 있다.

type Run = {
  start: StartReply;
  blocks: string[];
  added: Footnote[];
  gaps: Gap[];
  counts: { subjects: number; softened: number; deleted: number };
  done: string[];
  failed: Record<string, string>;
  abstract?: string;
  keywords?: string;
  costUsd: number;
};
type Fail = { ok: false; error: string };
const PARALLEL = 4;
const num = (v: number) => v.toLocaleString("ko-KR");

async function call<T>(body: Record<string, unknown>): Promise<T | Fail> {
  try {
    const res = await fetch("/api/final/tidy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) return { ok: false, error: `서버가 답하지 못했어요 (${res.status}).` };
    return (await res.json()) as T | Fail;
  } catch {
    return { ok: false, error: "인터넷 연결이 끊겼어요." };
  }
}
/** 안 되면 자동으로 한 번 더 */
async function twice<T extends { ok: true }>(body: Record<string, unknown>): Promise<T | Fail> {
  const first = await call<T>({ ...body, attempt: 0 });
  return first.ok ? first : call<T>({ ...body, attempt: 1 });
}

export function FinalTidy({
  projectId,
  now,
  reviews,
  report,
  gaps,
}: {
  projectId: string;
  now: { need: number; chars: number; pages: number };
  reviews: number;
  report: TidyReport | null;
  gaps: Record<string, string[]>;
}) {
  const router = useRouter();
  const key = `final-tidy:${projectId}`;
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [undo, setUndo] = useState(false);
  const [pending, begin] = useTransition();
  const cur = useRef<Run | null>(null);

  const keep = (r: Run | null) => {
    cur.current = r;
    setRun(r);
    try {
      if (r) localStorage.setItem(key, JSON.stringify(r));
      else localStorage.removeItem(key);
    } catch {
      // 보관함이 가득 차도 지금 화면에서는 계속할 수 있음
    }
  };
  useEffect(() => {
    let saved: Run | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(key) ?? "null") as Run | null;
    } catch {}
    if (saved?.start?.tasks) {
      cur.current = saved;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 보관한 진행 상황은 브라우저에서만 읽을 수 있음
      setRun(saved);
    }
  }, [key]);
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const apply = (id: string, r: TaskReply) => {
    const c = cur.current;
    if (!c) return;
    const t = c.start.tasks.find((x) => x.id === id);
    if (!t) return;
    let blocks = [...c.blocks];
    if (t.kind === "quotes") blocks = blocks.map((b) => (b.includes("⟦Q") ? Object.entries(r.quotes ?? {}).reduce((x, [tok, s]) => x.replace(tok, () => s), b) : b));
    else if (r.text) blocks[t.at] = r.text;
    const failed = { ...c.failed };
    delete failed[id];
    keep({
      ...c,
      blocks,
      failed,
      added: [...c.added, ...(r.added ?? [])],
      gaps: [...c.gaps, ...(r.gaps ?? [])],
      counts: { subjects: c.counts.subjects + (r.subjects ?? 0), softened: c.counts.softened + (r.softened ?? 0), deleted: c.counts.deleted + (r.deleted ?? 0) },
      done: [...c.done, id],
      costUsd: c.costUsd + r.costUsd,
    });
  };

  /** force = 못 한 것은 규칙으로 처리하고 마무리 */
  async function go(force = false) {
    setError("");
    if (!cur.current) {
      setBusy("지금 원고를 히스토리에 저장하고, 고칠 곳을 찾는 중");
      const s = await twice<StartReply>({ projectId, step: "start" });
      if (!s.ok) {
        setBusy(null);
        return setError(s.error);
      }
      keep({ start: s, blocks: s.blocks, added: s.added, gaps: [], counts: { subjects: 0, softened: 0, deleted: 0 }, done: [], failed: {}, costUsd: 0 });
    }
    if (!force) {
      setBusy("문단을 하나씩 다듬는 중");
      const queue = cur.current!.start.tasks.filter((t) => !cur.current!.done.includes(t.id));
      await Promise.all(
        Array.from({ length: PARALLEL }, async () => {
          for (let t = queue.shift(); t; t = queue.shift()) {
            const r = await twice<TaskReply>({ projectId, step: "task", task: t });
            if (r.ok) apply(t.id, r);
            else if (cur.current) keep({ ...cur.current, failed: { ...cur.current.failed, [t.id]: r.error } });
          }
        })
      );
      if (cur.current!.start.tasks.some((t) => !cur.current!.done.includes(t.id))) {
        setBusy(null);
        return;
      }
    }
    if (!cur.current!.abstract) {
      setBusy("초록과 주제어를 쓰는 중");
      const a = await twice<{ ok: true; abstract: string; keywords: string }>({ projectId, step: "abstract", blocks: cur.current!.blocks });
      if (a.ok) keep({ ...cur.current!, abstract: a.abstract, keywords: a.keywords });
      else if (!force) {
        keep({ ...cur.current!, failed: { ...cur.current!.failed, abstract: a.error } });
        setBusy(null);
        return;
      }
    }
    setBusy("각주·참고문헌을 맞추고 저장하는 중");
    const c = cur.current!;
    const f = await twice<{ ok: true; report: TidyReport }>({
      projectId,
      step: "finish",
      base: c.start.base,
      versionId: c.start.versionId,
      blocks: c.blocks,
      added: c.added,
      gaps: c.gaps,
      changes: c.start.changes,
      notes: [...c.start.notes, ...(c.abstract ? [] : ["초록은 새로 받지 못해 예전 초록을 그대로 두었어요."]), ...(force && Object.keys(c.failed).some((k) => k !== "abstract") ? ["AI가 다듬지 못한 곳은 정해진 규칙으로만 고쳤어요."] : [])],
      counts: c.counts,
      abstract: c.abstract ?? "",
      keywords: c.keywords ?? "",
    });
    setBusy(null);
    if (!f.ok) return setError(f.error);
    keep(null);
    toast.success("최종 정리를 마쳤어요.");
    router.refresh();
  }

  const total = run ? run.start.tasks.length + 2 : 1;
  const finished = run ? run.done.length + (run.abstract ? 1 : 0) : 0;
  const failed = run ? Object.entries(run.failed).filter(([id]) => (id === "abstract" ? !run.abstract : !run.done.includes(id))) : [];
  const labelOf = (id: string) => run?.start.tasks.find((t) => t.id === id)?.label ?? "초록·주제어";

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{busy ? "정리하고 있어요" : run ? "하다 만 정리가 있어요" : report ? "다시 정리하기" : "버튼 하나로 정리해요"}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          {!run && !busy && (
            <>
              <p className="tabular-nums text-muted-foreground">
                지금 원고: {num(now.chars)}자 · 약 {num(now.pages)}쪽 · [보완 필요] {num(now.need)}개 · 확정한 소비자 후기 {num(reviews)}건
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>저자 표기를 서지 정보대로 맞추고, 주어가 빠진 문단에 첫 문장을 보충해요.</li>
                <li>3장의 되풀이를 정리하고, 4장에 소비자 후기 표와 인용을 넣어요.</li>
                <li>[보완 필요]는 보완 목록으로 옮기고, 초록·주제어를 새로 써요.</li>
              </ul>
              <p className="text-muted-foreground">
                시작하기 전에 지금 원고를 히스토리에 저장해요. 각주와 자료는 지우지 않아요. 글쓰기 화면이 다른 탭에 열려 있으면 먼저 저장하고 닫아 주세요.
              </p>
            </>
          )}
          {(run || busy) && (
            <div className="flex flex-col gap-1.5" role="status">
              <p className="flex items-center gap-2 tabular-nums">
                {busy && <Loader2 className="size-4 animate-spin" />}
                <span>
                  {busy ?? "멈춘 곳부터 이어서 할 수 있어요"}
                  {run && ` · ${finished}/${total}`}
                </span>
              </p>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary transition-all" style={{ width: `${(finished / total) * 100}%` }} />
              </div>
              <p className="text-xs text-muted-foreground">
                {busy ? "끝날 때까지 이 화면을 열어 두세요. " : ""}마지막 저장 전까지 원고는 바뀌지 않아요.
              </p>
            </div>
          )}
          {failed.length > 0 && !busy && (
            <div className="rounded-md border p-2.5">
              <p className="mb-1 flex items-center gap-1.5 font-medium">
                <TriangleAlert className="size-4 text-primary" /> 못 한 것 {failed.length}개
              </p>
              <ul className="max-h-40 list-disc overflow-auto pl-5 text-xs">
                {failed.map(([id, why]) => (
                  <li key={id}>
                    {labelOf(id)} — {why}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {error && (
            <p role="alert" className="flex items-start gap-1.5 text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {error}
            </p>
          )}
          {!busy && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => go()} disabled={pending || (!run && now.chars < 300)}>
                {run ? <RotateCcw /> : <Sparkles />}
                {run ? (failed.length ? "못 한 것 다시 시도" : "이어서 하기") : "최종 정리 시작"}
              </Button>
              {failed.length > 0 && (
                <Button variant="outline" onClick={() => go(true)}>
                  그대로 마무리
                </Button>
              )}
              {run && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    keep(null);
                    setError("");
                  }}
                >
                  처음부터 다시
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {report && !run && !busy && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CircleCheck className="size-5 text-success" /> 정리 결과
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>항목</TableHead>
                  <TableHead className="text-right">정리 전</TableHead>
                  <TableHead className="text-right">정리 후</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="tabular-nums">
                {(
                  [
                    ["[보완 필요] 개수", `${num(report.before.need)}개`, `${num(report.after.need)}개`],
                    ["고친 저자 표기", "–", `${num(report.authors)}곳`],
                    ["첫 문장을 보충한 문단", "–", `${num(report.subjects)}개`],
                    ["완화하거나 고친 문장", "–", `${num(report.softened)}개`],
                    ["뺀 문장", "–", `${num(report.deleted)}개`],
                    ["전체 글자 수", `${num(report.before.chars)}자`, `${num(report.after.chars)}자`],
                    ["예상 쪽수 (본문)", `약 ${num(report.before.pages)}쪽`, `약 ${num(report.after.pages)}쪽`],
                  ] as const
                ).map(([name, a, b]) => (
                  <TableRow key={name}>
                    <TableCell>{name}</TableCell>
                    <TableCell className="text-right text-muted-foreground">{a}</TableCell>
                    <TableCell className="text-right font-semibold">{b}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex flex-wrap gap-2">
              <Link href="/final" className={buttonVariants({ size: "sm" })}>
                최종 원고 보기
              </Link>
              <Button size="sm" variant="outline" onClick={() => setUndo(true)} disabled={pending}>
                <Undo2 /> 정리 전으로 되돌리기
              </Button>
            </div>
            {report.notes.length > 0 && <Notes title={`확인할 것 ${report.notes.length}개`} items={report.notes} open />}
            {report.changes.length > 0 && <Notes title={`고친 저자 표기 ${report.changes.length}가지`} items={report.changes.map((c) => `${c.from} → ${c.to}${c.count > 1 ? ` (${c.count}곳)` : ""}`)} />}
            {report.groups.length > 0 && <Notes title="4장 표에서 후기 분류를 묶은 방법" items={report.groups.map((g) => `${g.dimension} ‘${g.group}’ = ${g.labels.join(", ")}`)} />}
          </CardContent>
        </Card>
      )}

      {Object.values(gaps).some((g) => g.length) && (
        <Card>
          <CardHeader>
            <CardTitle>보완 목록 {num(Object.values(gaps).reduce((a, g) => a + g.length, 0))}개</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <p className="text-muted-foreground">더 찾으면 좋은 근거예요. 출력물에는 나오지 않아요.</p>
            {Object.entries(gaps)
              .filter(([, g]) => g.length)
              .map(([k, g]) => (
                <Notes key={k} title={`${k} (${g.length})`} items={g} />
              ))}
          </CardContent>
        </Card>
      )}

      <Dialog open={undo} onOpenChange={setUndo}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>정리 전 원고로 되돌릴까요?</DialogTitle>
            <DialogDescription>본문·각주·초록이 정리하기 전으로 돌아가요. 정리한 원고도 글쓰기 히스토리에 남아 있어요.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUndo(false)}>
              취소
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                begin(async () => {
                  const r = await restoreVersion(report!.beforeVersion);
                  if (!r.ok) return void toast.error(r.error);
                  setUndo(false);
                  toast.success("정리 전 원고로 되돌렸어요.");
                  router.refresh();
                })
              }
            >
              {pending && <Loader2 className="animate-spin" />} 되돌리기
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Notes({ title, items, open }: { title: string; items: string[]; open?: boolean }) {
  return (
    <details open={open} className="rounded-md border px-2.5 py-1.5">
      <summary className="cursor-pointer">{title}</summary>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs break-words text-muted-foreground">
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </details>
  );
}
