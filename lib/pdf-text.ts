// 원문 PDF 를 브라우저에서 읽어 장마다 글자를 뽑는다 (파일은 서버로 보내지 않음)
import { dropLone } from "./safe-text";

export class DriveLoginError extends Error {}

/** token 이 있으면 구글 드라이브에서(읽기만), 없으면 내 컴퓨터 서버에서 */
export async function readPdfPages(job: { sourceId: string; driveId: string }, token: string | null): Promise<string[]> {
  if (token && !job.driveId) throw new Error("연결된 드라이브 원문이 없음");
  const signal = AbortSignal.timeout(90_000);
  const res = token
    ? await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(job.driveId)}?alt=media`, { headers: { Authorization: `Bearer ${token}` }, signal })
    : await fetch(`/api/sources/pdf/${encodeURIComponent(job.sourceId)}`, { signal });
  if (token && res.status === 401) throw new DriveLoginError();
  if (!res.ok) throw new Error(`원문 PDF 를 받지 못함 (${res.status})`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const { extractText, getDocumentProxy } = await import("unpdf");
  // 한국·중국 글꼴 PDF 는 글자표(cmaps)가 있어야 글자가 나옴
  const pdf = await getDocumentProxy(bytes, { cMapUrl: `${location.origin}/cmaps/`, cMapPacked: true, verbosity: 0 });
  try {
    // 글자표가 깨진 PDF 는 반쪽 글자가 섞여 나옴
    return (await extractText(pdf, { mergePages: false })).text.map(dropLone);
  } finally {
    void pdf.cleanup();
  }
}
