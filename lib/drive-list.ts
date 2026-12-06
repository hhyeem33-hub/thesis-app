// 브라우저에서 구글 드라이브 PDF 목록 읽기 (원문 연결용). 구글 로그인 토큰 또는 공유 링크(API 키) 둘 다.
import { isAppCard } from "./pdf-link";

export const FOLDER = "application/vnd.google-apps.folder";
export class ScopeError extends Error {}
export type DriveAuth = { token: string } | { key: string };
export type DrivePdf = { name: string; driveId: string; path: string };

/** 원본 자료 폴더: 유형별 01~06 (예전 구조) · ‘자료(원본)’ (새 구조) */
const SOURCE_DIR = /^(0[1-6]_|자료\(원본\)$)/;

async function api(auth: DriveAuth, q: string) {
  const out: { id: string; name: string; mimeType: string }[] = [];
  let pageToken = "";
  do {
    const p = new URLSearchParams({
      q,
      fields: "nextPageToken,files(id,name,mimeType)",
      pageSize: "1000",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
      ...(pageToken ? { pageToken } : {}),
      ...("key" in auth ? { key: auth.key } : {}),
    });
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?${p}`, "token" in auth ? { headers: { Authorization: `Bearer ${auth.token}` } } : undefined);
    if ("token" in auth && (res.status === 401 || res.status === 403)) throw new ScopeError("scope");
    if (!res.ok) throw new Error("key" in auth ? "폴더를 읽지 못했어요. 폴더가 ‘링크가 있는 모든 사용자’에게 공유돼 있는지 확인해 주세요." : `드라이브를 읽지 못했어요 (${res.status})`);
    const d = (await res.json()) as { files?: { id: string; name: string; mimeType: string }[]; nextPageToken?: string };
    out.push(...(d.files ?? []));
    pageToken = d.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

/** 폴더들 아래 PDF 를 모두 (앱이 만들던 자료 카드는 빼고, 최대 2000개) */
async function walk(auth: DriveAuth, start: { id: string; path: string }[]) {
  const files: DrivePdf[] = [];
  const queue = [...start];
  while (queue.length && files.length < 2000) {
    const { id, path } = queue.shift()!;
    for (const f of await api(auth, `'${id}' in parents and trashed = false`)) {
      if (f.mimeType === FOLDER) queue.push({ id: f.id, path: `${path}/${f.name}` });
      else if (/\.pdf$/i.test(f.name) && !isAppCard(f.name)) files.push({ name: f.name, driveId: f.id, path: `${path}/${f.name}` });
    }
  }
  return files;
}

/** 구글 로그인: 내 드라이브 ‘논문작업실/<프로젝트>’ 의 원본 자료 폴더 */
export async function listProjectPdfs(token: string, projectName: string) {
  const auth = { token };
  const esc = (t: string) => t.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const [room] = await api(auth, `name = '논문작업실' and mimeType = '${FOLDER}' and 'root' in parents and trashed = false`);
  if (!room) throw new Error("내 드라이브에 ‘논문작업실’ 폴더가 없어요.");
  // 프로젝트 이름과 같은 폴더가 있으면 그 폴더만, 없으면(예: ‘AI 논문’) 논문작업실의 모든 프로젝트 폴더 (보관·공유 폴더 빼고)
  const [proj] = await api(auth, `name = '${esc(projectName)}' and mimeType = '${FOLDER}' and '${room.id}' in parents and trashed = false`);
  const projs = proj
    ? [proj]
    : (await api(auth, `'${room.id}' in parents and mimeType = '${FOLDER}' and trashed = false`)).filter((f) => !/^(_|공유$)/.test(f.name));
  const dirs: { id: string; path: string }[] = [];
  for (const pf of projs)
    for (const f of await api(auth, `'${pf.id}' in parents and mimeType = '${FOLDER}' and trashed = false`))
      if (SOURCE_DIR.test(f.name)) dirs.push({ id: f.id, path: `${pf.name}/${f.name}` });
  if (!dirs.length) throw new Error("‘논문작업실’ 안에서 원본 자료 폴더(01~06, 자료(원본))를 찾지 못했어요.");
  return walk(auth, dirs);
}

/** 공유 링크의 폴더 ID (drive.google.com/drive/folders/<ID>…, ?id=<ID>) */
export function folderIdFromLink(link: string) {
  const t = link.trim();
  const m = t.match(/\/folders\/([\w-]{10,})/) ?? t.match(/[?&]id=([\w-]{10,})/);
  if (m) return m[1];
  return /^[\w-]{10,}$/.test(t) ? t : null;
}

/** 공유 링크(‘링크가 있는 모든 사용자’): 로그인 없이 API 키로 그 폴더 아래 PDF 전부 */
export async function listSharedPdfs(apiKey: string, link: string, label: string) {
  const id = folderIdFromLink(link);
  if (!id) throw new Error("드라이브 폴더 공유 링크가 아니에요. (drive.google.com/drive/folders/… 꼴)");
  return walk({ key: apiKey }, [{ id, path: label }]);
}
