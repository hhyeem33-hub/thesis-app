"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, Download, FileSpreadsheet, FolderInput, Link2, Loader2, Search, Unlink } from "lucide-react";
import { toast } from "sonner";
import {
  importDownloadsAction,
  linkFromDriveListAction,
  linkFromLocalDriveAction,
  saveDownloadListAction,
  scanDownloadsAction,
  setPdfLinkAction,
  type CandBrief,
  type DownloadProposal,
  type LinkReport,
  type SourceBrief,
} from "@/app/pdf-actions";
import { driveReadToken, startDriveLogin } from "@/components/drive-picker";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { GoogleConfig } from "@/lib/google";
import { isAppCard, type DownloadRow } from "@/lib/pdf-link";
import { cn } from "@/lib/utils";

type NoneRow = { id: string; title: string; who: string; year: string; type: string };

const FOLDER = "application/vnd.google-apps.folder";
class ScopeError extends Error {}

/** 온라인: 구글 드라이브 API 로 ‘논문작업실/<프로젝트>’ 유형별 폴더(01~06)의 PDF 목록 (파일 ID·이름·경로) */
async function listDrivePdfs(token: string, projectName: string) {
  const api = async (q: string, fields = "files(id,name,mimeType)") => {
    const out: { id: string; name: string; mimeType: string }[] = [];
    let pageToken = "";
    do {
      const p = new URLSearchParams({ q, fields: `nextPageToken,${fields}`, pageSize: "1000", supportsAllDrives: "true", includeItemsFromAllDrives: "true", ...(pageToken ? { pageToken } : {}) });
      const res = await fetch(`https://www.googleapis.com/drive/v3/files?${p}`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 401 || res.status === 403) throw new ScopeError("scope");
      if (!res.ok) throw new Error(`드라이브를 읽지 못했어요 (${res.status})`);
      const d = (await res.json()) as { files?: { id: string; name: string; mimeType: string }[]; nextPageToken?: string };
      out.push(...(d.files ?? []));
      pageToken = d.nextPageToken ?? "";
    } while (pageToken);
    return out;
  };
  const esc = (t: string) => t.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const [room] = await api(`name = '논문작업실' and mimeType = '${FOLDER}' and 'root' in parents and trashed = false`);
  if (!room) throw new Error("내 드라이브에 ‘논문작업실’ 폴더가 없어요.");
  const [proj] = await api(`name = '${esc(projectName)}' and mimeType = '${FOLDER}' and '${room.id}' in parents and trashed = false`);
  if (!proj) throw new Error(`‘논문작업실’ 안에 ‘${projectName}’ 폴더가 없어요.`);
  const files: { name: string; driveId: string; path: string }[] = [];
  const queue = (await api(`'${proj.id}' in parents and mimeType = '${FOLDER}' and trashed = false`))
    .filter((f) => /^0[1-6]_/.test(f.name))
    .map((f) => ({ id: f.id, path: `${projectName}/${f.name}` }));
  while (queue.length && files.length < 2000) {
    const { id, path } = queue.shift()!;
    for (const f of await api(`'${id}' in parents and trashed = false`)) {
      if (f.mimeType === FOLDER) queue.push({ id: f.id, path: `${path}/${f.name}` });
      else if (/\.pdf$/i.test(f.name) && !isAppCard(f.name)) files.push({ name: f.name, driveId: f.id, path: `${path}/${f.name}` });
    }
  }
  return files;
}

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.round(n / 1024)}KB`);

export function OriginalsHub({
  projectId,
  projectName,
  online,
  google,
  counts,
  byType,
  none,
  rows,
}: {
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
  const [proposals, setProposals] = useState<DownloadProposal[] | null>(null);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [dl, startDl] = useTransition();
  const [saving, startSave] = useTransition();
  const pct = counts.total ? Math.round((counts.have / counts.total) * 100) : 0;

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
          r = await linkFromDriveListAction(projectId, await listDrivePdfs(token, projectName));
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

  function scanDownloads() {
    startDl(async () => {
      const r = await scanDownloadsAction();
      if (!r.ok) {
        toast.error("다운로드 폴더를 읽지 못했어요", { description: r.error });
        return;
      }
      setProposals(r.proposals);
      setChoice(Object.fromEntries(r.proposals.filter((p) => p.source).map((p) => [p.file, p.source!.id])));
      if (!r.proposals.length) toast.info("다운로드 폴더에 PDF 가 없어요");
    });
  }

  function importDownloads() {
    const pairs = Object.entries(choice)
      .filter(([, id]) => id)
      .map(([file, sourceId]) => ({ file, sourceId }));
    if (!pairs.length) return;
    startDl(async () => {
      const r = await importDownloadsAction(projectId, pairs);
      if (!r.ok) {
        toast.error("옮기지 못했어요", { description: r.error });
        return;
      }
      toast.success(`${r.done.length}개를 드라이브로 옮기고 연결했어요`, { description: r.failed.length ? `${r.failed.length}개 실패: ${r.failed[0].error}` : undefined });
      setProposals((ps) => ps && ps.filter((p) => !r.done.some((d) => d.file === p.file)));
      setChoice({});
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
          <p className="text-xs text-muted-foreground">‘제외’한 자료는 세지 않아요. 파일은 구글 드라이브에만 있고, 앱에는 드라이브 파일 ID·이름만 저장돼요.</p>
        </CardContent>
      </Card>

      {/* 원문 연결 */}
      <Card>
        <CardHeader>
          <CardTitle>1. 원문 연결</CardTitle>
          <CardDescription>
            드라이브 ‘논문작업실/{projectName}’의 유형별 폴더(01~06)에 있는 PDF 를 자료의 제목·저자·연도로 짝지어요. 확실한 짝은 바로 연결하고, 헷갈리는 것만 물어봐요. 앱이
            만든 자료 카드 PDF 는 원문으로 치지 않아요.
            {online ? " 온라인은 구글 로그인으로 드라이브를 읽어요(읽기만)." : " 내 컴퓨터는 드라이브 데스크톱 폴더를 읽어요."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Button className="w-fit" onClick={runLink} disabled={linking}>
            {linking ? <Loader2 className="animate-spin" /> : <Link2 />}
            원문 연결
          </Button>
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

      {/* 받을 목록 */}
      <Card>
        <CardHeader>
          <CardTitle>2. 학술지·학위논문 원문 받을 목록 {rows.length}개</CardTitle>
          <CardDescription>
            자동으로 받지 않아요. ‘논문에 인용한 자료 → 채택 자료 → 나머지’ 순서예요. 링크를 눌러 직접 받은 뒤 다운로드 폴더에 모아 두고 아래 ‘3. 다운로드 폴더에서 가져오기’를
            눌러요.
          </CardDescription>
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
                    if (r.ok) toast.success("드라이브 08_출력물에 저장했어요", { description: r.name });
                    else toast.error("저장하지 못했어요", { description: r.error });
                  })
                }
              >
                {saving ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />}
                드라이브 08_출력물에 엑셀 저장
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

      {/* 다운로드 폴더 */}
      <Card>
        <CardHeader>
          <CardTitle>3. 다운로드 폴더에서 가져오기 {online && <span className="text-sm font-normal text-muted-foreground">(내 컴퓨터 전용)</span>}</CardTitle>
          <CardDescription>
            내가 받은 PDF 를 다운로드 폴더에 모아 두면, 파일 이름과 첫 쪽 제목으로 자료와 짝지어 드라이브 유형별 폴더로 옮기고 이름을 ‘연도_저자_제목.pdf’로 바꿔 연결해요. 헷갈리는
            것만 골라 주면 돼요. 드라이브에 같은 이름이 있으면 _2 를 붙여요.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {online ? (
            <p className="text-sm text-muted-foreground">다운로드 폴더는 내 컴퓨터에서 앱을 실행할 때만 읽을 수 있어요.</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={scanDownloads} disabled={dl}>
                  {dl ? <Loader2 className="animate-spin" /> : <Search />}
                  다운로드 폴더 읽기
                </Button>
                {proposals && proposals.length > 0 && (
                  <Button size="sm" onClick={importDownloads} disabled={dl || !Object.values(choice).some(Boolean)}>
                    <FolderInput />
                    고른 {Object.values(choice).filter(Boolean).length}개 옮기고 연결
                  </Button>
                )}
              </div>
              {proposals && proposals.length > 0 && (
                <ul className="flex flex-col divide-y rounded-lg border text-xs">
                  {proposals.map((p) => (
                    <li key={p.file} className="flex flex-col gap-1 px-3 py-2">
                      <span className="break-all font-medium">
                        {p.file} <span className="font-normal text-muted-foreground">{kb(p.size)}</span>
                      </span>
                      {p.source ? (
                        <span>
                          <Check className="mr-1 inline size-3 text-primary" />
                          {p.source.title} → <span className="text-muted-foreground">{p.target?.folder}/{p.target?.name}</span>
                          <button type="button" className="ml-2 underline" onClick={() => setChoice((c) => ({ ...c, [p.file]: c[p.file] ? "" : p.source!.id }))}>
                            {choice[p.file] ? "빼기" : "다시 넣기"}
                          </button>
                        </span>
                      ) : (
                        <select
                          value={choice[p.file] ?? ""}
                          onChange={(e) => setChoice((c) => ({ ...c, [p.file]: e.target.value }))}
                          className="h-7 rounded-md border bg-transparent px-1.5"
                        >
                          <option value="">{p.options.length ? "어느 자료인지 골라 주세요" : "짝을 못 찾았어요 (건너뜀)"}</option>
                          {p.options.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.title} ({[o.who, o.year].filter(Boolean).join(" · ")})
                            </option>
                          ))}
                        </select>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* 웹페이지 PDF */}
      <Card>
        <CardHeader>
          <CardTitle>4. 기사·웹자료·보고서 PDF 로 저장 (내 컴퓨터 전용)</CardTitle>
          <CardDescription>
            공개 웹페이지는 내 컴퓨터의 브라우저(Edge)로 PDF 로 저장하고, 공개 PDF 링크가 있는 보고서는 그 PDF 를 받아요. 한 번에 많이 요청하지 않게 몇 초씩 쉬면서 하고, 실패한 것은
            08_출력물에 목록으로 남겨요. 오래 걸려서 터미널에서 돌려요.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          <code className="rounded bg-muted px-2 py-1 text-xs">npm run drive:reorganize -- --apply --web-pdfs --limit 20</code>
          <p className="text-xs text-muted-foreground">
            --limit 은 한 번에 할 개수예요. 끝나면 ‘원문 연결’을 한 번 더 누르면 드라이브 파일 ID 까지 채워져요. 원문이 연결된 자료의 카드 PDF 를 보관함으로 옮기려면{" "}
            <code>npm run drive:reorganize -- --apply --archive-cards</code>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
