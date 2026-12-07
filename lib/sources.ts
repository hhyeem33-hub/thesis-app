import { promises as fs } from "fs";
import path from "path";
import {
  dbCountDrafts,
  dbGetClassifications,
  dbGetContents,
  dbSetClassifications,
  dbGetResearch,
  dbGetSource,
  dbGetSources,
  dbSaveResearch,
  dbSaveSource,
  ONLINE,
} from "./db";
import { countAiDocs } from "./folders";
import { getProjects } from "./store";
import type { Classification, Research, Source } from "./types";

// 자료·연구 설정 저장소: 온라인은 슈파베이스, 내 컴퓨터는 data/sources.json · data/research.json

const DATA_DIR = path.join(process.cwd(), "data");
const SOURCES_FILE = path.join(DATA_DIR, "sources.json");
const RESEARCH_FILE = path.join(DATA_DIR, "research.json");

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

async function writeJson(file: string, data: unknown) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2) + "\n", "utf8");
}

async function readAllSources(): Promise<Source[]> {
  return (await readJson<Source[]>(SOURCES_FILE)) ?? [];
}

/**
 * 자료 목록 (최근 수정한 순서). ⚠️ 본문(content)은 "" — 화면마다 PDF 글자(수 MB)를 읽으면 느려서.
 * 본문이 필요하면 getSource(하나) 또는 getSourceContents(여러 개).
 */
export async function getSources(): Promise<Source[]> {
  if (ONLINE) return dbGetSources();
  const list = await readAllSources();
  return list.map((s) => ({ ...s, content: "" })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** 자료 하나 (본문 포함) */
export async function getSource(id: string): Promise<Source | null> {
  if (ONLINE) return dbGetSource(id);
  return (await readAllSources()).find((s) => s.id === id) ?? null;
}

/** 여러 자료의 본문만 (AI 가 쓸 때) */
export async function getSourceContents(ids: string[]): Promise<Map<string, string>> {
  if (ONLINE) return dbGetContents(ids);
  const want = new Set(ids);
  return new Map((await readAllSources()).filter((s) => want.has(s.id)).map((s) => [s.id, s.content]));
}

/** 내 컴퓨터 파일 저장을 한 번에 하나씩 (AI 판단을 4개씩 동시에 해도 서로 덮어쓰지 않게) */
let saveQueue: Promise<unknown> = Promise.resolve();

/** 새 자료는 추가하고, 같은 id가 있으면 바꾼다 */
export async function saveSource(source: Source) {
  if (ONLINE) return dbSaveSource(source);
  const run = saveQueue.then(async () => {
    const list = (await readJson<Source[]>(SOURCES_FILE)) ?? [];
    const i = list.findIndex((s) => s.id === source.id);
    // 본문이 비어 오면(목록에서 읽은 자료) 원래 본문을 지키기
    if (i >= 0) list[i] = source.content ? source : { ...source, content: list[i].content };
    else list.push(source);
    // 임시 파일에 다 쓴 뒤 바꿔 끼운다 (쓰는 도중에 읽어도 깨진 파일을 보지 않게)
    const tmp = `${SOURCES_FILE}.${process.pid}.tmp`;
    await fs.mkdir(DATA_DIR, { recursive: true });
    const text = JSON.stringify(list, null, 2) + "\n";
    await fs.writeFile(tmp, text, "utf8");
    try {
      await fs.rename(tmp, SOURCES_FILE);
    } catch {
      // 윈도우·원드라이브가 파일을 잠깐 잡고 있으면 바꿔 끼우기가 안 될 수 있다 → 바로 쓴다
      await fs.writeFile(SOURCES_FILE, text, "utf8");
      await fs.rm(tmp, { force: true });
    }
  });
  saveQueue = run.catch(() => {});
  return run;
}

/**
 * 여러 자료의 판단(classification)만 한 번에 바꾼다. 본문은 읽거나 다시 쓰지 않는다.
 * change 가 null 을 돌려주면 그 자료는 그대로 둔다. 바뀐 자료의 새 판단을 돌려준다.
 */
export async function updateClassifications(
  ids: string[],
  change: (c: Classification | null, id: string) => Classification | null
): Promise<Map<string, Classification>> {
  const now = new Date().toISOString();
  const done = new Map<string, Classification>();
  if (ONLINE) {
    const current = await dbGetClassifications(ids);
    const rows: { id: string; classification: Classification; updatedAt: string }[] = [];
    for (const id of ids) {
      if (!current.has(id)) continue; // 내 자료가 아니거나 없음
      const next = change(current.get(id) ?? null, id);
      if (next) rows.push({ id, classification: next, updatedAt: now });
    }
    await dbSetClassifications(rows);
    for (const r of rows) done.set(r.id, r.classification);
    return done;
  }
  const run = saveQueue.then(async () => {
    const list = (await readJson<Source[]>(SOURCES_FILE)) ?? [];
    const want = new Set(ids);
    for (const s of list) {
      if (!want.has(s.id)) continue;
      const next = change(s.classification ?? null, s.id);
      if (!next) continue;
      s.classification = next;
      s.updatedAt = now;
      done.set(s.id, next);
    }
    if (!done.size) return;
    const tmp = `${SOURCES_FILE}.${process.pid}.tmp`;
    const text = JSON.stringify(list, null, 2) + "\n";
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(tmp, text, "utf8");
    try {
      await fs.rename(tmp, SOURCES_FILE);
    } catch {
      await fs.writeFile(SOURCES_FILE, text, "utf8");
      await fs.rm(tmp, { force: true });
    }
  });
  saveQueue = run.catch(() => {});
  await run;
  return done;
}

export async function getResearch(): Promise<Research> {
  const saved = ONLINE ? await dbGetResearch() : await readJson<Research>(RESEARCH_FILE);
  return { topic: saved?.topic ?? "", keywords: saved?.keywords ?? [] };
}

export async function saveResearch(research: Research) {
  if (ONLINE) return dbSaveResearch(research);
  await writeJson(RESEARCH_FILE, research);
}

/** AI 생성물 수: 온라인은 AI 초안 기록, 내 컴퓨터는 드라이브 'AI 결과물' 폴더의 hwpx 수 */
export async function countAiOutputs(): Promise<number> {
  if (ONLINE) return dbCountDrafts();
  const counts = await Promise.all((await getProjects()).map(countAiDocs));
  return counts.reduce<number>((sum, n) => sum + (n ?? 0), 0);
}
