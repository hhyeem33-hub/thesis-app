"use client";

import { useState } from "react";
import { CircleAlert, FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { markDocStage } from "@/app/write-actions";
import { printPdf, saveBlob } from "@/components/doc-export";
import { downloadHwpx, HWPX_SPACING } from "@/components/hwpx-export";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { checkPoints, exportName, outline, toDocx, toHtml, toMarkdown, type ExportDoc, type PaperForm } from "@/lib/export-doc";
import type { Bib, Source } from "@/lib/types";
import { cn } from "@/lib/utils";

// 최종 원고 화면의 ‘출력’: 글쓰기 출력 탭과 같은 형식(PDF·DOCX·HWPX·HTML·MD)을 같은 함수로 만든다.
// 최종 원고 화면은 저장된 원고를 보여 주므로, 파일도 저장된 원고로 만든다.

type Format = "pdf" | "docx" | "hwpx" | "html" | "md";

export function FinalExport({
  doc,
  projectId,
  references,
  online,
  disabled,
  toc,
  form,
  sources,
}: {
  /** 학술지 / 학위논문 양식 (최종 원고 화면에서 고른 것) */
  form: PaperForm;
  sources: (Pick<Source, "id" | "title"> & { bib?: Bib | null })[];
  doc: ExportDoc;
  projectId: string;
  references: string[];
  online: boolean;
  disabled?: boolean;
  /** 목차 넣기 (최종 원고 화면의 켜기/끄기) */
  toc: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<Format | null>(null);
  const [spacing, setSpacing] = useState(0);
  const check = checkPoints(doc, references);

  const formats: { id: Format; ext: string; name: string; note: string; small?: string }[] = [
    { id: "pdf", ext: "PDF", name: "PDF", note: "인쇄 창에서 ‘PDF로 저장’ (글쓰기 출력과 같은 모양)" },
    { id: "docx", ext: "DOCX", name: "워드", note: "각주는 쪽 아래로" },
    {
      id: "hwpx",
      ext: "HWPX",
      name: "한글",
      note: form === "journal" ? "학교 학술지 양식" : "외대 학위논문 양식",
      small: online ? "온라인은 기본 외대 양식만 돼요 (내가 올린 한글 양식은 내 컴퓨터에만 저장돼 있어서, 글쓰기 출력 탭에서 내 컴퓨터로 써요)" : undefined,
    },
    { id: "html", ext: "HTML", name: "웹 문서", note: "브라우저로 바로 열기" },
    { id: "md", ext: "MD", name: "Markdown", note: "옵시디언에 붙여 넣기" },
  ];

  async function run(f: Format) {
    if (busy) return;
    const o = outline(doc, references, { toc, form, sources });
    setBusy(f);
    try {
      if (f === "pdf") {
        if (!printPdf(toHtml(o, { print: true })))
          toast.error("새 창이 막혔어요", { description: "주소창 오른쪽의 ‘팝업 차단’을 풀고 다시 눌러 주세요." });
        else toast.info("인쇄 창이 열렸어요", { description: "대상(프린터)을 ‘PDF로 저장’으로 바꾸고 저장을 누르세요." });
      } else if (f === "docx") saveBlob(await toDocx(o), exportName(o.title, "docx"));
      else if (f === "html") saveBlob(new Blob([toHtml(o)], { type: "text/html;charset=utf-8" }), exportName(o.title, "html"));
      else if (f === "md") saveBlob(new Blob([toMarkdown(o)], { type: "text/markdown;charset=utf-8" }), exportName(o.title, "md"));
      else {
        const r = await downloadHwpx(projectId, "", spacing, toc, form);
        if (!r.ok) {
          toast.error("한글 파일을 만들지 못했어요", { description: r.error });
          return;
        }
        toast.success("한글(HWPX)을 내려받았어요", { description: r.name });
      }
      if (f !== "pdf" && f !== "hwpx") toast.success(`${formats.find((x) => x.id === f)!.name} 파일을 내려받았어요`);
      // 집필 단계 ‘양식 적용’ 표시 (PDF·워드·한글)
      if (f === "pdf" || f === "docx" || f === "hwpx") void markDocStage(projectId, "format");
    } catch (e) {
      toast.error("만들지 못했어요", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} disabled={disabled}>
        <FileDown />
        출력
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>출력</DialogTitle>
            <DialogDescription>글쓰기 출력 탭과 같은 파일을, 지금 보이는 저장된 원고로 만들어요.</DialogDescription>
          </DialogHeader>
          {check.total > 0 && (
            <p className="inline-flex items-start gap-1.5 rounded-md bg-gold/15 px-3 py-2 text-xs">
              <CircleAlert className="mt-px size-3.5 shrink-0 text-gold" />
              확인할 곳 {check.total}개 · [보완 필요] {check.need} · 출처 없는 각주 {check.noSource} — 그대로 내보낼 수는 있어요.
            </p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {formats.map((f) => (
              <button
                key={f.id}
                type="button"
                disabled={!!busy && busy !== f.id}
                onClick={() => run(f.id)}
                className={cn(
                  "flex flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-left hover:bg-accent disabled:opacity-50",
                  f.id === "hwpx" && "sm:col-span-2"
                )}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  {busy === f.id ? <Loader2 className="size-4 animate-spin" /> : <span className="rounded bg-primary/10 px-1.5 text-xs">{f.ext}</span>}
                  {f.name}
                </span>
                <span className="text-xs text-muted-foreground">{f.note}</span>
                {f.small && <span className="text-[11px] leading-4 text-muted-foreground/80">※ {f.small}</span>}
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">한글(HWPX) 본문 줄 간격</span>
            <select value={spacing} onChange={(e) => setSpacing(Number(e.target.value))} className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm">
              {HWPX_SPACING.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </DialogContent>
      </Dialog>
    </>
  );
}
