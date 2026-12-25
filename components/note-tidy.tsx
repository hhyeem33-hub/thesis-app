"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleCheck, Loader2, RotateCcw, Sparkles, TriangleAlert, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { restoreVersion } from "@/app/write-actions";
import { driveReadToken, startDriveLogin } from "@/components/drive-picker";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { GoogleConfig } from "@/lib/google";
import type { LocateReply, NoteJob, NoteStart } from "@/lib/note-run";
import { findPage, pageOffset } from "@/lib/page-find";
import { DriveLoginError, readPdfPages } from "@/lib/pdf-text";
import type { NoteBib, NoteReport } from "@/lib/types";

// ⑤ 각주 정리 화면: 버튼 하나로 시작 → 원문 PDF 마다 쪽 찾기 → 각주 합치기·저장. 다 끝나기 전에는 원고가 바뀌지 않는다.
// 중간 결과는 이 브라우저에 보관해 새로고침(구글 로그인 포함)해도 이어서 할 수 있다.

type Run = {
  start: NoteStart;
  /** 근거 문장 → 인쇄된 쪽 */
  pages: Record<string, string>;
  bibs: Record<string, NoteBib>;
  why: Record<string, string>;
  done: string[];
  failed: Record<string, string>;
};
type Fail = { ok: false; error: string };
const PARALLEL = 3;
/** AI 에 한 번에 물어보는 문장 수 */
const CHUNK = 15;
const num = (v: number) => v.toLocaleString("ko-KR");

async function call<T>(body: Record<string, unknown>): Promise<T | Fail> {
  try {
    const res = await fetch("/api/final/notes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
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

export function NoteTidy({
  projectId,
  notes,
  merged,
  report,
  google,
  online,
}: {
  projectId: string;
  notes: number;
  merged: boolean;
  report: NoteReport | null;
  google: GoogleConfig;
  online: boolean;
}) {
  const router = useRouter();
  const key = `note-tidy:${projectId}`;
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
    if (saved?.start?.jobs) {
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

  /** 자료 하나: PDF 읽기 → 규칙으로 찾기 → 남은 문장은 AI 가 찾기(원문에 그대로 있는 문장만) */
  async function one(job: NoteJob, token: string | null) {
    const text = await readPdfPages(job, token);
    if (text.join("").replace(/\s/g, "").length < 200) return { pages: {}, bib: {} as NoteBib, why: "그림으로 된 PDF 라 글자를 읽을 수 없음" };
    const at: Record<string, number> = {};
    for (const c of job.claims) {
      const p = findPage(c.text, text);
      if (p !== null) at[c.key] = p;
    }
    const left = job.claims.filter((c) => at[c.key] === undefined);
    let bib: NoteBib = {};
    const chunks = Array.from({ length: Math.ceil(left.length / CHUNK) }, (_, i) => left.slice(i * CHUNK, (i + 1) * CHUNK));
    if (!chunks.length && job.needBib) chunks.push([]);
    for (const [i, claims] of chunks.entries()) {
      const needBib = job.needBib && i === 0;
      const r = await twice<LocateReply>({ projectId, step: "locate", title: job.title, pages: claims.length ? text : text.slice(0, 2), claims, needBib });
      if (!r.ok) throw new Error(r.error);
      Object.assign(at, r.found);
      if (needBib) bib = r.bib;
    }
    // 인쇄된 쪽 번호를 확실히 알 때만 쪽수로 씀
    const offset = pageOffset(text, job.range);
    const pages = Object.fromEntries(Object.entries(at).flatMap(([k, i]) => (offset !== null && i + offset >= 1 ? [[k, String(i + offset)]] : [])));
    const seen = [...new Set(Object.values(at))].sort((a, b) => a - b).map((i) => i + 1);
    const why = offset === null && seen.length ? `인쇄된 쪽 번호를 확인하지 못함 (근거는 PDF 의 ${seen.slice(0, 6).join(", ")}번째 장)` : "";
    return { pages, bib, why };
  }

  /** noPages = 쪽수를 찾지 않고(또는 못 찾은 것은 두고) 마무리 */
  async function go(noPages = false) {
    setError("");
    let token: string | null = null;
    const waiting = !cur.current || cur.current.start.jobs.some((j) => !cur.current!.done.includes(j.sourceId));
    if (online && !noPages && waiting) {
      if (!google.ready) return setError("구글 드라이브 연결이 설정되지 않아 원문 PDF 를 읽을 수 없어요. ‘쪽수 없이 정리’를 눌러 주세요.");
      token = driveReadToken();
      if (!token) return startDriveLogin(google.clientId, "footnotes", projectId);
    }
    if (!cur.current) {
      setBusy("지금 원고를 히스토리에 저장하는 중");
      const s = await twice<NoteStart>({ projectId, step: "start" });
      if (!s.ok) {
        setBusy(null);
        return setError(s.error);
      }
      keep({ start: s, pages: {}, bibs: {}, why: {}, done: [], failed: {} });
    }
    if (!noPages) {
      setBusy("원문 PDF 에서 쪽수를 찾는 중");
      const queue = cur.current!.start.jobs.filter((j) => !cur.current!.done.includes(j.sourceId));
      let login = false;
      await Promise.all(
        Array.from({ length: PARALLEL }, async () => {
          for (let j = queue.shift(); j && !login; j = queue.shift()) {
            try {
              const r = await one(j, token);
              const c = cur.current!;
              const failed = { ...c.failed };
              delete failed[j.sourceId];
              keep({
                ...c,
                failed,
                pages: { ...c.pages, ...r.pages },
                bibs: Object.keys(r.bib).length ? { ...c.bibs, [j.sourceId]: r.bib } : c.bibs,
                why: r.why ? { ...c.why, [j.sourceId]: r.why } : c.why,
                done: [...c.done, j.sourceId],
              });
            } catch (e) {
              if (e instanceof DriveLoginError) login = true;
              else keep({ ...cur.current!, failed: { ...cur.current!.failed, [j.sourceId]: e instanceof Error && /[가-힣]/.test(e.message) ? e.message : "원문 PDF 를 읽지 못함" } });
            }
          }
        })
      );
      if (login) {
        setBusy(null);
        // 다음에 누르면 구글 로그인부터 다시
        sessionStorage.removeItem("gdrive_scope");
        return setError("구글 로그인 시간이 끝났어요. ‘이어서 하기’를 누르면 다시 로그인하고 멈춘 곳부터 이어서 해요.");
      }
      if (cur.current!.start.jobs.some((j) => !cur.current!.done.includes(j.sourceId))) return setBusy(null);
    }
    setBusy("각주를 합치고 저장하는 중");
    const c = cur.current!;
    const rest = c.start.jobs.filter((j) => !c.done.includes(j.sourceId));
    const f = await twice<{ ok: true; report: NoteReport }>({
      projectId,
      step: "finish",
      base: c.start.base,
      versionId: c.start.versionId,
      pages: c.pages,
      bibs: c.bibs,
      why: { ...c.why, ...Object.fromEntries(rest.map((j) => [j.sourceId, c.failed[j.sourceId] ?? "원문 PDF 를 읽지 않음"])) },
      notes: rest.length ? [`원문 PDF 를 읽지 않은 자료 ${rest.length}개가 있어요. 다시 정리하면 그 자료의 쪽수만 더 찾아요.`] : [],
    });
    setBusy(null);
    if (!f.ok) return setError(f.error);
    keep(null);
    toast.success("각주 정리를 마쳤어요.");
    router.refresh();
  }

  const total = run ? run.start.jobs.length + 1 : 1;
  const finished = run?.done.length ?? 0;
  const failed = run ? run.start.jobs.filter((j) => run.failed[j.sourceId] && !run.done.includes(j.sourceId)) : [];
  const rate = report?.wanted ? Math.round((report.found / report.wanted) * 100) : 0;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{busy ? "정리하고 있어요" : run ? "하다 만 정리가 있어요" : merged ? "다시 정리하기" : "버튼 하나로 정리해요"}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          {!run && !busy && (
            <>
              <p className="text-muted-foreground tabular-nums">지금 본문의 각주: {num(notes)}개</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>한 문단의 각주를 문단 끝 하나로 합치고, 이어진 문단의 같은 자료는 첫 문단에만 달아요.</li>
                <li>처음 나온 자료는 전체 서지로, 두 번째부터는 저자(연도:쪽)로 적어요.</li>
                <li>원문 PDF에서 근거 문장이 있는 쪽을 찾아요. 못 찾으면 쪽 없이 두고 목록으로 보여줘요.</li>
              </ul>
              <p className="text-muted-foreground">
                시작하기 전에 지금 원고를 히스토리에 저장해요. 본문 문장과 자료는 바꾸지 않아요. 글쓰기 화면이 다른 탭에 열려 있으면 먼저 저장하고 닫아 주세요.
                {online && " 구글 로그인 화면이 나오면 로그인하고, 이 화면으로 돌아와 버튼을 한 번 더 눌러 주세요."}
              </p>
            </>
          )}
          {(run || busy) && (
            <div className="flex flex-col gap-1.5" role="status">
              <p className="flex items-center gap-2 tabular-nums">
                {busy && <Loader2 className="size-4 animate-spin" />}
                <span>
                  {busy ?? "멈춘 곳부터 이어서 할 수 있어요"}
                  {run && ` · 자료 ${finished}/${run.start.jobs.length}`}
                </span>
              </p>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary transition-all" style={{ width: `${(finished / total) * 100}%` }} />
              </div>
              <p className="text-xs text-muted-foreground">{busy ? "끝날 때까지 이 화면을 열어 두세요. " : ""}마지막 저장 전까지 원고는 바뀌지 않아요.</p>
            </div>
          )}
          {failed.length > 0 && !busy && (
            <div className="rounded-md border p-2.5">
              <p className="mb-1 flex items-center gap-1.5 font-medium">
                <TriangleAlert className="size-4 text-primary" /> 못 읽은 자료 {failed.length}개
              </p>
              <ul className="max-h-40 list-disc overflow-auto pl-5 text-xs">
                {failed.map((j) => (
                  <li key={j.sourceId}>
                    {j.label} — {run!.failed[j.sourceId]}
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
              <Button onClick={() => go()} disabled={pending || (!run && !notes)}>
                {run ? <RotateCcw /> : <Sparkles />}
                {run ? (failed.length ? "못 읽은 자료 다시 시도" : "이어서 하기") : "각주 정리 시작"}
              </Button>
              <Button variant="outline" onClick={() => go(true)} disabled={pending || (!run && !notes)}>
                {run ? "그대로 마무리" : "쪽수 없이 정리"}
              </Button>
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
                    ["각주 수", `${num(report.before.notes)}개`, `${num(report.after.notes)}개`],
                    ["한 쪽의 각주 (평균)", `${report.before.perPage}개`, `${report.after.perPage}개`],
                    ["쪽수를 찾은 인용", "–", `${num(report.found)} / ${num(report.wanted)} (${rate}%)`],
                    ["예상 쪽수 (본문+각주)", `약 ${report.before.pages}쪽`, `약 ${report.after.pages}쪽`],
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
            <p className="text-xs text-muted-foreground">기사·웹자료는 쪽이 없어서 쪽수 비율에서 뺐어요.</p>
            <div className="flex flex-wrap gap-2">
              <Link href="/final" className={buttonVariants({ size: "sm" })}>
                최종 원고 보기
              </Link>
              <Button size="sm" variant="outline" onClick={() => setUndo(true)} disabled={pending}>
                <Undo2 /> 정리 전으로 되돌리기
              </Button>
            </div>
            {report.missing.length > 0 && (
              <Items open title={`쪽수를 못 찾은 자료 ${report.missing.length}개`} items={report.missing.map((m) => `${m.label} 「${m.title}」 — ${m.why}${m.count > 1 ? ` (${m.count}곳)` : ""}`)} />
            )}
            {report.notes.length > 0 && <Items title={`확인할 것 ${report.notes.length}개`} items={report.notes} />}
            {report.filled.length > 0 && <Items title={`원문에서 찾아 채운 학술지·권호 ${report.filled.length}개`} items={report.filled} />}
          </CardContent>
        </Card>
      )}

      <Dialog open={undo} onOpenChange={setUndo}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>정리 전 원고로 되돌릴까요?</DialogTitle>
            <DialogDescription>원고 전체가 각주를 정리하기 전으로 돌아가요. 그 뒤에 고친 내용도 함께 돌아가지만, 지금 원고는 글쓰기 히스토리에 남아 있어요.</DialogDescription>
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

function Items({ title, items, open }: { title: string; items: string[]; open?: boolean }) {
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
