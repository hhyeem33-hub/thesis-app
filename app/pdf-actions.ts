"use server";

import { revalidatePath } from "next/cache";
import { guestBlock } from "@/lib/auth";
import { footnoteNumbers } from "@/lib/bib";
import { getDoc } from "@/lib/documents";
import { ONLINE } from "@/lib/online";
import { matchPdfs, pdfFileName, pdfFolder, type PdfCandidate, type PdfLink } from "@/lib/pdf-link";
import { moveDownloadInto, scanDownloads, scanProjectPdfs } from "@/lib/pdf-local";
import { getSource, getSources, saveSource } from "@/lib/sources";
import { getProjects } from "@/lib/store";
import type { Source } from "@/lib/types";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export type SourceBrief = { id: string; title: string; who: string; year: string; type: string };
export type CandBrief = { name: string; path?: string; driveId?: string; file?: string };
export type LinkReport = {
  linked: { source: SourceBrief; cand: CandBrief }[];
  unsure: { source: SourceBrief; options: CandBrief[] }[];
  none: SourceBrief[];
  orphan: CandBrief[];
};

const brief = (s: Source): SourceBrief => ({ id: s.id, title: s.title, who: s.bib?.authors ?? "", year: s.bib?.year ?? "", type: s.bib?.materialType ?? "" });
const cand = (c: PdfCandidate & { file?: string }): CandBrief => ({ name: c.name, path: c.path, driveId: c.driveId, file: c.file });
const active = (s: Source) => s.classification?.decision?.status !== "excluded";

async function project(projectId: string) {
  const p = (await getProjects()).find((x) => x.id === projectId);
  if (!p) throw new Error("프로젝트를 찾을 수 없어요.");
  return p;
}

async function link(id: string, pdf: PdfLink | null) {
  const s = await getSource(id);
  if (!s) throw new Error("자료를 찾을 수 없어요.");
  const bib = { ...(s.bib ?? ({} as NonNullable<Source["bib"]>)) };
  if (pdf) bib.pdf = pdf;
  else delete bib.pdf;
  await saveSource({ ...s, bib, updatedAt: new Date().toISOString() });
}

/** 짝짓기 → 확실한 짝은 바로 연결, 나머지는 화면에 (원문이 이미 있는 자료는 건너뜀 — 드라이브 ID 만 비면 채움) */
async function runMatch(cands: PdfCandidate[]): Promise<LinkReport> {
  const sources = (await getSources()).filter(active);
  const now = new Date().toISOString();
  // 이미 연결된 자료: 같은 파일이면 드라이브 ID 만 채움
  for (const s of sources) {
    const p = s.bib?.pdf;
    // 예전 칸(originalPdf, 경로만)으로 연결된 자료는 새 연결(드라이브 ID 포함)로 옮김
    if (!p && s.bib?.originalPdf) {
      const c = cands.find((x) => x.path === s.bib?.originalPdf);
      if (c) await link(s.id, { driveId: c.driveId, name: c.name, path: c.path, linkedAt: now, how: "auto" });
      continue;
    }
    if (!p || p.driveId) continue;
    const c = cands.find((x) => x.driveId && (x.path === p.path || x.name === p.name));
    if (c) await link(s.id, { ...p, driveId: c.driveId, path: c.path ?? p.path });
  }
  const taken = new Set(sources.flatMap((s) => [s.bib?.pdf?.path, s.bib?.pdf?.driveId, s.bib?.originalPdf].filter(Boolean) as string[]));
  const free = cands.filter((c) => !(c.path && taken.has(c.path)) && !(c.driveId && taken.has(c.driveId)));
  const todo = (await getSources()).filter((s) => active(s) && !s.bib?.pdf && !s.bib?.originalPdf);
  const r = matchPdfs(todo, free);
  for (const { source, cand: c } of r.sure) await link(source.id, { driveId: c.driveId, name: c.name, path: c.path, linkedAt: now, how: "auto" });
  revalidatePath("/originals");
  revalidatePath("/sources");
  revalidatePath("/dashboard");
  return {
    linked: r.sure.map((x) => ({ source: brief(x.source), cand: cand(x.cand) })),
    unsure: r.unsure.map((u) => ({ source: brief(u.source), options: u.options.map((o) => cand(o.cand)) })),
    none: r.none.map(brief),
    orphan: r.orphan.map(cand),
  };
}

/** ‘원문 연결’ (내 컴퓨터): 드라이브 데스크톱 폴더의 유형별 폴더 PDF 와 짝짓기 */
export async function linkFromLocalDriveAction(projectId: string): Promise<Result<{ report: LinkReport }>> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  if (ONLINE) return { ok: false, error: "온라인에서는 구글 로그인으로 드라이브를 읽어요." };
  try {
    const p = await project(projectId);
    return { ok: true, report: await runMatch(await scanProjectPdfs(p.name)) };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** ‘원문 연결’ (온라인): 브라우저가 구글 드라이브 API 로 읽은 PDF 목록(파일 ID·이름·경로)과 짝짓기 */
export async function linkFromDriveListAction(projectId: string, files: { name: string; driveId: string; path: string }[]): Promise<Result<{ report: LinkReport }>> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  try {
    await project(projectId);
    const cands = files
      .slice(0, 2000)
      .filter((f) => /\.pdf$/i.test(f.name) && /^[\w-]{10,}$/.test(f.driveId))
      .map((f) => ({ name: String(f.name).slice(0, 300), driveId: f.driveId, path: String(f.path).slice(0, 500) }));
    return { ok: true, report: await runMatch(cands) };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** 내가 고른 짝 연결 · 연결 풀기 */
export async function setPdfLinkAction(sourceId: string, c: CandBrief | null): Promise<Result> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  try {
    if (c && !c.driveId && !c.path) return { ok: false, error: "파일 정보가 없어요." };
    await link(sourceId, c ? { driveId: c.driveId, name: String(c.name).slice(0, 300), path: c.path, linkedAt: new Date().toISOString(), how: "manual" } : null);
    revalidatePath(`/sources/${sourceId}`);
    revalidatePath("/originals");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

export type DownloadProposal = { file: string; size: number; source: SourceBrief | null; options: SourceBrief[]; target?: { folder: string; name: string } };

/** 다운로드 폴더의 PDF 를 읽어 자료와 짝 제안 (아직 옮기지 않음) — 내 컴퓨터 전용 */
export async function scanDownloadsAction(): Promise<Result<{ proposals: DownloadProposal[] }>> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  if (ONLINE) return { ok: false, error: "다운로드 폴더는 내 컴퓨터에서만 읽을 수 있어요." };
  try {
    const files = await scanDownloads();
    const sources = (await getSources()).filter((s) => active(s) && !s.bib?.pdf);
    const r = matchPdfs(sources, files);
    const target = (s: Source) => ({ folder: pdfFolder(s), name: pdfFileName(s) });
    const proposals: DownloadProposal[] = files.map((f) => {
      const sure = r.sure.find((x) => x.cand === f);
      if (sure) return { file: f.file, size: f.size, source: brief(sure.source), options: [], target: target(sure.source) };
      const opts = r.unsure.filter((u) => u.options.some((o) => o.cand === f)).map((u) => brief(u.source));
      return { file: f.file, size: f.size, source: null, options: opts };
    });
    return { ok: true, proposals };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** 고른 짝대로 다운로드 폴더 → 드라이브 유형별 폴더로 옮기고 이름 바꿔 연결 — 내 컴퓨터 전용 */
export async function importDownloadsAction(projectId: string, pairs: { file: string; sourceId: string }[]): Promise<Result<{ done: { file: string; name: string }[]; failed: { file: string; error: string }[] }>> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  if (ONLINE) return { ok: false, error: "내 컴퓨터에서만 돼요." };
  const done: { file: string; name: string }[] = [];
  const failed: { file: string; error: string }[] = [];
  try {
    const p = await project(projectId);
    for (const { file, sourceId } of pairs.slice(0, 60)) {
      try {
        const s = await getSource(sourceId);
        if (!s) throw new Error("자료를 찾을 수 없어요.");
        const moved = await moveDownloadInto(file, p.name, pdfFolder(s), pdfFileName(s));
        await link(sourceId, { name: moved.name, path: moved.path, linkedAt: new Date().toISOString(), how: "download" });
        done.push({ file, name: moved.name });
      } catch (e) {
        failed.push({ file, error: message(e) });
      }
    }
    revalidatePath("/originals");
    revalidatePath("/sources");
    return { ok: true, done, failed };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** 이 프로젝트 원고에서 각주로 인용한 자료 (받을 목록 정렬용) */
export async function citedSourceIds(projectId: string): Promise<string[]> {
  const doc = await getDoc(projectId);
  if (!doc) return [];
  const used = footnoteNumbers(doc.body);
  return [...new Set(doc.footnotes.filter((f) => f.sourceId && used.has(f.id)).map((f) => f.sourceId as string))];
}

/** 원문 받을 목록 엑셀을 드라이브 ‘08_출력물’ 에 저장 (내 컴퓨터 전용, 같은 이름 있으면 _2) */
export async function saveDownloadListAction(projectId: string): Promise<Result<{ name: string }>> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  if (ONLINE) return { ok: false, error: "드라이브 폴더에 저장은 내 컴퓨터에서만 돼요. ‘엑셀 내려받기’를 써 주세요." };
  try {
    const p = await project(projectId);
    const { downloadXlsx } = await import("@/lib/pdf-download-list");
    const { workroomDir } = await import("@/lib/pdf-local");
    const { existsSync, promises: fs } = await import("fs");
    const path = await import("path");
    const dir = path.join(await workroomDir(), p.name, "08_출력물");
    await fs.mkdir(dir, { recursive: true });
    const stem = `원문_받을목록_${new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" })}`;
    let name = `${stem}.xlsx`;
    for (let n = 2; existsSync(path.join(dir, name)); n++) name = `${stem}_${n}.xlsx`;
    await fs.writeFile(path.join(dir, name), await downloadXlsx(await citedSourceIds(projectId)), { flag: "wx" });
    return { ok: true, name };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}
