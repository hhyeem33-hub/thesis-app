"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ExternalLink, FileText, Loader2, Unlink } from "lucide-react";
import { toast } from "sonner";
import { setPdfLinkAction } from "@/app/pdf-actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { drivePreviewUrl, driveViewUrl, type PdfLink } from "@/lib/pdf-link";

/** 자료 상세: 원문 PDF 보기 — 구글 드라이브 미리보기를 앱 안에 (파일은 드라이브에만 있음) */
export function PdfViewer({ sourceId, pdf, legacyPath, online, defaultOpen = false }: { sourceId: string; pdf?: PdfLink; legacyPath?: string; online: boolean; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [pending, start] = useTransition();
  const driveId = pdf?.driveId;
  const localPath = pdf?.path || legacyPath;
  const src = driveId ? drivePreviewUrl(driveId) : !online && localPath ? `/api/sources/pdf/${sourceId}` : null;
  const newTab = driveId ? driveViewUrl(driveId) : src;
  const name = pdf?.name || localPath?.split("/").pop();

  if (!pdf && !legacyPath)
    return (
      <Card>
        <CardHeader>
          <CardTitle>원문 PDF</CardTitle>
          <CardDescription>
            아직 원문이 연결되지 않았어요(원문 없음).{" "}
            <Link href="/originals" className="underline">
              자료 수집 → 원문 PDF 연결
            </Link>
            에서 드라이브 PDF 와 짝지어 연결해요.
          </CardDescription>
        </CardHeader>
      </Card>
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle>원문 PDF</CardTitle>
        <CardDescription className="break-all">
          {name}
          {driveId ? " · 구글 드라이브" : online ? " · 드라이브 ID 가 아직 없어요 (내 컴퓨터에서 ‘원문 연결’을 한 번 더 누르면 채워져요)" : " · 내 컴퓨터 드라이브 폴더"}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {src && (
            <Button size="sm" onClick={() => setOpen((o) => !o)}>
              <FileText />
              {open ? "PDF 닫기" : "PDF 보기"}
            </Button>
          )}
          {newTab && (
            <a href={newTab} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "sm", variant: "outline" })}>
              <ExternalLink />
              새 창으로 열기
            </a>
          )}
          <Button
            size="sm"
            variant="ghost"
            disabled={pending || !pdf}
            title={pdf ? undefined : "예전 방식 연결이라 원문 PDF 화면에서 다시 연결하면 풀 수 있어요"}
            onClick={() =>
              start(async () => {
                if (!window.confirm("이 자료와 원문 PDF 의 연결을 풀까요? (드라이브 파일은 그대로 있어요)")) return;
                const r = await setPdfLinkAction(sourceId, null);
                if (r.ok) toast.success("연결을 풀었어요");
                else toast.error("풀지 못했어요", { description: r.error });
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : <Unlink />}
            연결 풀기
          </Button>
        </div>
        {open && src && (
          <iframe
            src={src}
            title={`원문 PDF: ${name}`}
            className="h-[80vh] w-full rounded-lg border bg-white"
            allow="autoplay"
          />
        )}
        {open && driveId && <p className="text-xs text-muted-foreground">미리보기가 안 뜨면 이 브라우저에서 구글 계정에 로그인돼 있는지 확인하거나 ‘새 창으로 열기’를 눌러요.</p>}
      </CardContent>
    </Card>
  );
}
