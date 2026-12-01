import { ONLINE } from "@/lib/online";
import { readLinkedPdf } from "@/lib/pdf-local";
import { getSource } from "@/lib/sources";

/** 연결된 원문 PDF 를 앱 안에서 보기 (내 컴퓨터 전용 — 드라이브 ID 가 아직 없을 때). 논문작업실 안의 .pdf 만 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (ONLINE) return new Response("온라인에서는 구글 드라이브 미리보기로 열어요.", { status: 404 });
  const { id } = await params;
  const s = await getSource(id);
  const rel = s?.bib?.pdf?.path || s?.bib?.originalPdf;
  if (!rel) return new Response("연결된 원문 PDF 가 없어요.", { status: 404 });
  try {
    const bytes = await readLinkedPdf(rel);
    return new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(rel.split("/").pop() ?? "원문.pdf")}`, "Cache-Control": "private, max-age=60" },
    });
  } catch (e) {
    return new Response(e instanceof Error ? e.message : "파일을 열 수 없어요.", { status: 404 });
  }
}
