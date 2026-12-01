import { existsSync, promises as fs } from "fs";
import os from "os";
import path from "path";
import { isAppCard, type PdfCandidate } from "./pdf-link";
import { getSettings } from "./store";

// 원문 PDF — 내 컴퓨터 전용 (구글 드라이브 데스크톱 앱 폴더를 읽고, 다운로드 폴더의 PDF 를 옮긴다)
// 드라이브 파일은 지우지 않는다. 옮길 때 같은 이름이 있으면 _2 를 붙인다.

const WORKROOM = "논문작업실";
const TYPE_FOLDERS = /^(0[1-6])_/;

export async function workroomDir() {
  const { driveRootPath } = await getSettings();
  const dir = path.resolve(driveRootPath || "", WORKROOM);
  if (!driveRootPath || !existsSync(/*turbopackIgnore: true*/ dir)) throw new Error("구글 드라이브의 ‘논문작업실’ 폴더를 찾지 못했어요. 설정의 내 드라이브 경로를 확인해 주세요.");
  return dir;
}

const inside = (root: string, p: string) => path.resolve(p).startsWith(path.resolve(root) + path.sep);

/**
 * 드라이브 데스크톱 앱의 메타데이터(읽기 전용 복사본)에서 ‘논문작업실 기준 경로 → 드라이브 파일 ID’.
 * 방금 옮긴 파일은 드라이브에 올라간 뒤에 잡힌다. 못 읽으면 빈 지도(경로만으로 연결).
 */
export async function driveIdIndex(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  try {
    const base = path.join(process.env.LOCALAPPDATA ?? "", "Google", "DriveFS");
    const accounts = (await fs.readdir(/*turbopackIgnore: true*/ base)).filter((n) => /^\d+$/.test(n));
    const tmp = await fs.mkdtemp(/*turbopackIgnore: true*/ path.join(os.tmpdir(), "drivefs-"));
    try {
      // node:sqlite (Node 22.5+ 기본 모듈) — 번들러가 건드리지 않게 실행 중에 꺼냄
      type Db = { prepare(sql: string): { all(): unknown[] }; close(): void };
      const sqlite = (process as unknown as { getBuiltinModule(id: string): { DatabaseSync: new (file: string, o: { readOnly: boolean }) => Db } | undefined }).getBuiltinModule("node:sqlite");
      if (!sqlite) return out;
      const { DatabaseSync } = sqlite;
      for (const acc of accounts) {
        const src = path.join(base, acc, "metadata_sqlite_db");
        if (!existsSync(/*turbopackIgnore: true*/ src)) continue;
        for (const ext of ["", "-wal", "-shm"]) if (existsSync(/*turbopackIgnore: true*/ src + ext)) await fs.copyFile(/*turbopackIgnore: true*/ src + ext, path.join(tmp, `${acc}.db${ext}`));
        const db = new DatabaseSync(path.join(tmp, `${acc}.db`), { readOnly: true });
        const items = db.prepare("select stable_id, id, local_title, trashed from items").all() as { stable_id: number; id: string; local_title: string; trashed: number }[];
        const parent = new Map((db.prepare("select item_stable_id, parent_stable_id from stable_parents").all() as { item_stable_id: number; parent_stable_id: number }[]).map((r) => [r.item_stable_id, r.parent_stable_id]));
        const byStable = new Map(items.map((i) => [i.stable_id, i]));
        for (const it of items) {
          if (it.trashed || !/\.pdf$/i.test(it.local_title)) continue;
          const parts: string[] = [];
          let cur: number | undefined = it.stable_id;
          for (let n = 0; cur != null && byStable.has(cur) && n < 40; n++) {
            parts.unshift(byStable.get(cur)!.local_title);
            cur = parent.get(cur);
          }
          const i = parts.indexOf(WORKROOM);
          if (i >= 0) out.set(parts.slice(i + 1).join("/"), it.id);
        }
        db.close();
      }
    } finally {
      await fs.rm(/*turbopackIgnore: true*/ tmp, { recursive: true, force: true });
    }
  } catch {
    // 드라이브 앱 정보를 못 읽으면 경로만으로 연결 (나중에 다시 누르면 ID 가 채워짐)
  }
  return out;
}

/** 프로젝트 폴더의 유형별 폴더(01~06, 하위 폴더 포함)에 있는 PDF — 앱이 만든 자료 카드·목록은 빼고 */
export async function scanProjectPdfs(projectName: string): Promise<PdfCandidate[]> {
  const root = await workroomDir();
  const base = path.join(root, projectName);
  if (!existsSync(/*turbopackIgnore: true*/ base)) throw new Error(`드라이브에 ‘${projectName}’ 폴더가 없어요.`);
  const ids = await driveIdIndex();
  const out: PdfCandidate[] = [];
  const walk = async (dir: string) => {
    for (const e of await fs.readdir(/*turbopackIgnore: true*/ dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) await walk(full);
      else if (/\.pdf$/i.test(e.name) && !isAppCard(e.name)) {
        const rel = path.relative(root, full).split(path.sep).join("/");
        out.push({ name: e.name, path: rel, driveId: ids.get(rel) });
      }
    }
  };
  for (const e of await fs.readdir(/*turbopackIgnore: true*/ base, { withFileTypes: true })) if (e.isDirectory() && TYPE_FOLDERS.test(e.name)) await walk(path.join(base, e.name));
  return out;
}

const downloadsDir = () => path.join(os.homedir(), "Downloads");

/** 다운로드 폴더(맨 위)의 PDF — 첫 2쪽 글자도 읽어서 제목으로 짝지을 수 있게 (최대 60개) */
export async function scanDownloads(): Promise<(PdfCandidate & { file: string; size: number })[]> {
  const dir = downloadsDir();
  if (!existsSync(/*turbopackIgnore: true*/ dir)) throw new Error("다운로드 폴더를 찾지 못했어요.");
  const files = (await fs.readdir(/*turbopackIgnore: true*/ dir, { withFileTypes: true })).filter((e) => e.isFile() && /\.pdf$/i.test(e.name)).slice(0, 60);
  const { extractText, getDocumentProxy } = await import("unpdf");
  const out: (PdfCandidate & { file: string; size: number })[] = [];
  for (const e of files) {
    const full = path.join(dir, e.name);
    const stat = await fs.stat(/*turbopackIgnore: true*/ full);
    let text = "";
    try {
      const pdf = await getDocumentProxy(new Uint8Array(await fs.readFile(/*turbopackIgnore: true*/ full)));
      const { text: pages } = await extractText(pdf, { mergePages: false });
      text = (Array.isArray(pages) ? pages.slice(0, 2).join("\n") : String(pages)).slice(0, 6000);
    } catch {
      // 글자 없는(스캔) PDF 는 이름으로만
    }
    out.push({ name: e.name, file: e.name, size: stat.size, text });
  }
  return out;
}

/** 다운로드 폴더의 PDF 를 드라이브 유형별 폴더로 옮기고 이름을 규칙대로 (같은 이름 있으면 _2). 지우지 않음 */
export async function moveDownloadInto(file: string, projectName: string, folder: string, fileName: string) {
  if (file !== path.basename(file) || !/\.pdf$/i.test(file)) throw new Error("고를 수 없는 파일이에요.");
  const from = path.join(downloadsDir(), file);
  if (!existsSync(/*turbopackIgnore: true*/ from)) throw new Error(`다운로드 폴더에 ‘${file}’ 이 없어요.`);
  const root = await workroomDir();
  const dir = path.join(root, projectName, ...folder.split("/"));
  if (!inside(root, dir)) throw new Error("논문작업실 밖으로는 옮길 수 없어요.");
  await fs.mkdir(/*turbopackIgnore: true*/ dir, { recursive: true });
  const stem = fileName.replace(/\.pdf$/i, "");
  let name = `${stem}.pdf`;
  for (let n = 2; existsSync(/*turbopackIgnore: true*/ path.join(dir, name)); n++) name = `${stem}_${n}.pdf`;
  // 다른 드라이브(C: → G:)로는 rename 이 안 될 수 있어서 복사 후 원본 이동 확인
  try {
    await fs.rename(/*turbopackIgnore: true*/ from, path.join(dir, name));
  } catch {
    await fs.copyFile(/*turbopackIgnore: true*/ from, path.join(dir, name), 1 /* COPYFILE_EXCL */);
    await fs.unlink(/*turbopackIgnore: true*/ from);
  }
  return { name, path: path.relative(root, path.join(dir, name)).split(path.sep).join("/") };
}

/** 원문 PDF 파일 (내 컴퓨터에서 앱 안 보기용) — 논문작업실 안의 .pdf 만 */
export async function readLinkedPdf(rel: string) {
  const root = await workroomDir();
  const file = path.resolve(root, rel);
  if (!inside(root, file) || !/\.pdf$/i.test(file)) throw new Error("열 수 없는 위치예요.");
  return fs.readFile(/*turbopackIgnore: true*/ file);
}
