"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, Download, FileSpreadsheet, Link2, Loader2, Share2, Unlink } from "lucide-react";
import { toast } from "sonner";
import {
  linkFromDriveListAction,
  linkFromLocalDriveAction,
  saveDownloadListAction,
  setPdfLinkAction,
  type CandBrief,
  type LinkReport,
  type SourceBrief,
} from "@/app/pdf-actions";
import { driveReadToken, startDriveLogin } from "@/components/drive-picker";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { listProjectPdfs, listSharedPdfs, ScopeError } from "@/lib/drive-list";
import type { GoogleConfig } from "@/lib/google";
import type { DownloadRow } from "@/lib/pdf-link";
import { cn } from "@/lib/utils";

type NoneRow = { id: string; title: string; who: string; year: string; type: string };

export function OriginalsHub({
  view,
  projectId,
  projectName,
  online,
  google,
  counts,
  byType,
  none,
  rows,
}: {
  /** link = 자료 수집 → 원문 PDF 연결, list = 받을 원문 목록 */
  view: "link" | "list";
  projectId: string;
  projectName: string;
  online: boolean;
  google: GoogleConfig;
  counts: { have: number; total: number };
  byType: { type: string; have: number; total: number }[];
  none: NoneRow[];
  rows: DownloadRow[];
}) {
  const router = useRouter();
  const [report, setReport] = useState<LinkReport | null>(null);
  const [linking, startLink] = useTransition();
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [share, setShare] = useState("");
  const [saving, startSave] = useTransition();
  const pct = counts.total ? Math.round((counts.have / counts.total) * 100) : 0;

  /** 공유 링크(‘링크가 있는 모든 사용자’) 폴더의 PDF 로 연결 — 로그인 없이, 온라인·내 컴퓨터 둘 다 */
  function runShared() {
    startLink(async () => {
      if (!google.apiKey) return void toast.error("구글 API 키가 설정되지 않았어요");
      let r;
      try {
        r = await linkFromDriveListAction(projectId, await listSharedPdfs(google.apiKey, share, projectName));
      } catch (e) {
        return void toast.error(e instanceof Error ? e.message : String(e));
      }
      if (!r.ok) return void toast.error("원문을 연결하지 못했어요", { description: r.error });
      setReport(r.report);
      setPicked({});
      toast.success(`원문 ${r.report.linked.length}개를 자동으로 연결했어요`);
      router.refresh();
    });
  }

  function runLink() {
    startLink(async () => {
      let r;
      if (online) {
        if (!google.ready) {
          toast.error("구글 드라이브 연결이 아직 설정되지 않았어요");
          return;
        }
        const token = driveReadToken();
        if (!token) {
          toast.info("드라이브를 읽으려면 구글 로그인이 필요해요", { description: "로그인 뒤 이 화면으로 돌아와요. 한 번 더 눌러 주세요." });
          startDriveLogin(google.clientId, "originals", projectId);
          return;
        }
        try {
          r = await linkFromDriveListAction(projectId, await listProjectPdfs(token, projectName));
        } catch (e) {
          if (e instanceof ScopeError) {
            startDriveLogin(google.clientId, "originals", projectId);
            return;
          }
          toast.error("드라이브를 읽지 못했어요", { description: e instanceof Error ? e.message : String(e) });
          return;
        }
      } else r = await linkFromLocalDriveAction(projectId);
      if (!r.ok) {
        toast.error("원문을 연결하지 못했어요", { description: r.error });
        return;
      }
      setReport(r.report);
      setPicked({});
      toast.success(`원문 ${r.report.linked.length}개를 자동으로 연결했어요`, {
        description: r.report.unsure.length ? `헷갈리는 ${r.report.unsure.length}개는 아래에서 골라 주세요.` : undefined,
      });
      router.refresh();
    });
  }

  function choose(s: SourceBrief, c: CandBrief | null) {
    startLink(async () => {
      if (!c) {
        setReport((r) => r && { ...r, unsure: r.unsure.filter((u) => u.source.id !== s.id), none: [...r.none, s] });
        return;
      }
      const r = await setPdfLinkAction(s.id, c);
      if (!r.ok) {
        toast.error("연결하지 못했어요", { description: r.error });
        return;
      }
      setReport((x) => x && { ...x, unsure: x.unsure.filter((u) => u.source.id !== s.id), linked: [...x.linked, { source: s, cand: c }] });
      toast.success("연결했어요", { description: c.name });
      router.refresh();
    });
  }

  const noneByType = none.reduce<Record<string, NoneRow[]>>((acc, s) => ((acc[s.type] ??= []).push(s), acc), {});

  return (
    <div className="flex flex-col gap-4">
      {/* 현황 */}
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <p className="font-heading text-2xl font-bold tabular-nums">
              원문 있음 {counts.have} <span className="text-base font-normal text-muted-foreground">/ 전체 {counts.total}</span>
            </p>
            <div className="h-2 min-w-40 flex-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
            </div>
            <span className="text-sm text-muted-foreground tabular-nums">{pct}%</span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {byType.map((t) => (
              <span key={t.type} className="rounded-full border px-2 py-0.5 tabular-nums">
                {t.type} {t.have}/{t.total}
              </span>
            ))}
          </div>
        </CardContent>
      </Card>
      {view === "link" && (
        <>

      {/* 원문 연결 */}
      <Card>
        <CardHeader>
          <CardTitle>원문 연결</CardTitle>
          <CardDescription>드라이브 ‘논문작업실’의 원본 자료 폴더(01~06·자료(원본), 하위 폴더까지) PDF 를 제목·저자·연도로 자료와 짝지어요 (헷갈리는 것만 물어봐요).</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <Button onClick={runLink} disabled={linking}>
              {linking ? <Loader2 className="animate-spin" /> : <Link2 />}
              {online ? "구글 로그인으로 연결" : "내 드라이브 폴더로 연결"}
            </Button>
          </div>
          {google.apiKey && (
            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                runShared();
              }}
            >
              <Input value={share} onChange={(e) => setShare(e.target.value)} placeholder="또는 폴더 공유 링크 (drive.google.com/drive/folders/…)" aria-label="폴더 공유 링크" />
              <Button type="submit" variant="outline" className="shrink-0" disabled={linking || !share.trim()}>
                <Share2 />
                공유 링크로 연결
              </Button>
            </form>
          )}
          {report && (
            <div className="flex flex-col gap-3 text-sm">
              <p>
                자동 연결 <b>{report.linked.length}</b> · 골라야 할 것 <b>{report.unsure.length}</b> · 원문 없음 <b>{report.none.length}</b> · 짝 없는 PDF{" "}
                <b>{report.orphan.length}</b>
              </p>
              {report.linked.length > 0 && (
                <details className="rounded-lg border px-3 py-2">
                  <summary className="cursor-pointer">자동으로 연결한 것 {report.linked.length}개</summary>
                  <ul className="mt-2 flex flex-col gap-1 text-xs">
                    {report.linked.map((l) => (
                      <li key={l.source.id}>
                        <Check className="mr-1 inline size-3 text-primary" />
                        <Link href={`/sources/${l.source.id}`} className="underline">
                          {l.source.title}
                        </Link>{" "}
                        ← {l.cand.name}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {report.unsure.map((u) => (
                <div key={u.source.id} className="flex flex-col gap-1.5 rounded-lg border border-gold bg-gold/10 p-3">
                  <p className="font-medium">
                    {u.source.title}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      {[u.source.who, u.source.year, u.source.type].filter(Boolean).join(" · ")}
                    </span>
                  </p>
                  {u.options.map((o, i) => (
                    <label key={i} className="flex items-start gap-2 text-xs">
                      <input type="radio" name={`pick-${u.source.id}`} checked={(picked[u.source.id] ?? 0) === i} onChange={() => setPicked((p) => ({ ...p, [u.source.id]: i }))} />
                      <span className="break-all">
                        {o.name} <span className="text-muted-foreground">({o.path})</span>
                      </span>
                    </label>
                  ))}
                  <div className="flex gap-2">
                    <Button size="xs" onClick={() => choose(u.source, u.options[picked[u.source.id] ?? 0])} disabled={linking}>
                      이 파일로 연결
                    </Button>
                    <Button size="xs" variant="ghost" onClick={() => choose(u.source, null)} disabled={linking}>
                      <Unlink />
                      맞는 파일 없음
                    </Button>
                  </div>
                </div>
              ))}
              {report.orphan.length > 0 && (
                <details className="rounded-lg border border-dashed px-3 py-2 text-xs">
                  <summary className="cursor-pointer">어느 자료와도 짝이 안 된 PDF {report.orphan.length}개</summary>
                  <ul className="mt-2 flex flex-col gap-0.5">
                    {report.orphan.map((o, i) => (
                      <li key={i} className="break-all">
                        {o.path ?? o.name}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 원문 없음 */}
      <Card>
        <CardHeader>
          <CardTitle>원문 없음 {none.length}개</CardTitle>
          <CardDescription>원문 PDF 가 아직 연결되지 않은 자료예요. 유형별로 모았어요.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {Object.entries(noneByType).map(([type, list]) => (
            <details key={type} className="rounded-lg border px-3 py-2 text-sm">
              <summary className="cursor-pointer">
                {type} <span className="text-muted-foreground">{list.length}개</span>
              </summary>
              <ul className="mt-2 flex flex-col gap-1 text-xs">
                {list.map((s) => (
                  <li key={s.id}>
                    <Link href={`/sources/${s.id}`} className="hover:underline">
                      {s.title}
                    </Link>{" "}
                    <span className="text-muted-foreground">{[s.who, s.year].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
              </ul>
            </details>
          ))}
          {!none.length && <p className="text-sm text-muted-foreground">모든 자료에 원문이 연결돼 있어요.</p>}
        </CardContent>
      </Card>
        </>
      )}
      {view === "list" && (
      <Card>
        <CardHeader>
          <CardTitle>학술지·학위논문 원문 받을 목록 {rows.length}개</CardTitle>
          <CardDescription>인용 → 채택 → 나머지 순서. 받은 PDF 는 이름을 복사해 드라이브 유형 폴더에 넣고 ‘원문 PDF 연결’을 눌러요.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <a href={`/api/originals/list?project=${encodeURIComponent(projectId)}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
              <Download />
              엑셀 내려받기
            </a>
            {!online && (
              <Button
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() =>
                  startSave(async () => {
                    const r = await saveDownloadListAction(projectId);
                    if (r.ok) toast.success("드라이브 AI 결과물 폴더에 저장했어요", { description: r.name });
                    else toast.error("저장하지 못했어요", { description: r.error });
                  })
                }
              >
                {saving ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />}
                드라이브에 엑셀 저장
              </Button>
            )}
          </div>
          <div className="max-h-[55vh] overflow-auto rounded-lg border">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-muted">
                <tr>
                  <th className="px-2 py-1.5 text-left">순서</th>
                  <th className="px-2 py-1.5 text-left">제목 · 저자 · 연도</th>
                  <th className="px-2 py-1.5">원문</th>
                  <th className="px-2 py-1.5 text-left">저장할 이름</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      <span className={cn("rounded-full px-1.5", r.rank === "인용" ? "bg-primary text-primary-foreground" : r.rank === "채택" ? "bg-gold/30" : "bg-muted")}>{r.rank}</span>
                    </td>
                    <td className="px-2 py-1.5">
                      <Link href={`/sources/${r.id}`} className="hover:underline">
                        {r.title}
                      </Link>
                      <span className="block text-muted-foreground">{[r.who, r.year, r.type].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      {r.kci && (
                        <a href={r.kci} target="_blank" rel="noopener noreferrer" className="mr-2 underline">
                          KCI
                        </a>
                      )}
                      <a href={r.riss} target="_blank" rel="noopener noreferrer" className="mr-2 underline">
                        RISS
                      </a>
                      {r.origin && (
                        <a href={r.origin} target="_blank" rel="noopener noreferrer" className="underline">
                          원래 주소
                        </a>
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      <button
                        type="button"
                        title="이름 복사"
                        className="inline-flex items-start gap-1 text-left break-all hover:text-primary"
                        onClick={async () => {
                          await navigator.clipboard.writeText(r.fileName);
                          toast.success("파일 이름을 복사했어요");
                        }}
                      >
                        <Copy className="mt-0.5 size-3 shrink-0" />
                        {r.fileName}
                      </button>
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={4} className="px-2 py-4 text-center text-muted-foreground">
                      받을 학술지·학위논문이 없어요.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      )}
      {view === "link" && !online && (
        <details className="rounded-xl border px-4 py-3 text-sm">
          <summary className="cursor-pointer font-medium">기사·웹자료를 PDF 로 저장 (내 컴퓨터, 터미널)</summary>
          <code className="mt-2 block rounded bg-muted px-2 py-1 text-xs">npm run drive:reorganize -- --apply --web-pdfs --limit 20</code>
        </details>
      )}
    </div>
  );
}
