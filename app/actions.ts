"use server";

import { guestBlock } from "@/lib/auth";
import { perspectiveLength } from "@/lib/perspective";
import { execFile } from "child_process";
import { randomUUID } from "crypto";
import { existsSync, promises as fs } from "fs";
import os from "os";
import path from "path";
import { revalidatePath } from "next/cache";
import {
  AI_FOLDER,
  OLD_AI_FOLDER,
  createDriveFolder,
  createObsidianFolder,
  projectFolderExists,
} from "@/lib/folders";
import {
  aiErrorMessage,
  deleteApiKey,
  saveApiKey,
  testConnection,
  writeDraft,
  type Manuscript,
} from "@/lib/ai";
import { dbAddDraft, ONLINE as ON_VERCEL } from "@/lib/db";
import { emptyDoc, recordLocalDraft, saveDocOnly } from "@/lib/documents";
import { presetPlan } from "@/lib/writing";
import { researchBasis, saveProjectResearch } from "@/lib/research";
import {
  addProject,
  getProjects,
  getSettings,
  isDirectory,
  saveProjects,
  saveSettings,
} from "@/lib/store";
import { DOC_KINDS, type ActionResult, type DocKind, type DraftResult, type FolderTarget, type Project } from "@/lib/types";
import { MIN_PERSPECTIVE, validateProjectName } from "@/lib/validate";

/** 새 프로젝트의 글 종류 기본값(장 수·목표 쪽수)을 원고 분량 설정에 넣는다 (실패해도 프로젝트는 그대로) */
async function seedPlan(projectId: string, kind?: DocKind) {
  if (!kind || !DOC_KINDS.includes(kind)) return;
  try {
    await saveDocOnly({ ...emptyDoc(projectId), plan: presetPlan(kind) });
  } catch {
    /* 분량 설정은 연구 설정에서 다시 고를 수 있음 */
  }
}

/** 새 프로젝트의 연구 주제·나의 관점을 연구 설계(프로젝트 연구 설정)에 넣는다 (실패해도 프로젝트는 그대로) */
async function seedResearch(projectId: string, topic: string, perspective: string) {
  try {
    await saveProjectResearch(projectId, { purpose: topic, keywords: [], perspective, questions: [], outline: [] });
  } catch {
    /* 연구 설계 화면에서 다시 적을 수 있음 */
  }
}

export async function createProject(input: {
  name: string;
  description: string;
  /** 글 종류 (학술지·석사·박사) — 고르면 분량 기본값을 채움 */
  kind?: DocKind;
  /** 연구 주제 (연구 설계의 연구 목적 칸으로) */
  topic?: string;
  /** 나의 관점 (필수, 50자 이상 = MIN_PERSPECTIVE) — 연구 설계 맨 위 카드, AI 집필에 함께 들어감 */
  perspective?: string;
}): Promise<ActionResult> {
  // 둘러보기 모드에서는 바꾸거나 비용이 드는 일을 막는다
  const blocked = await guestBlock();
  if (blocked) return blocked;
  const name = input.name.trim();
  const topic = (input.topic ?? "").trim().slice(0, 500);
  const description = (input.description.trim() || topic).slice(0, 500);
  const perspective = (input.perspective ?? "").trim().slice(0, 2400);
  // 세 칸(① 이유 ② 주장 ③ 보여 줄 것)을 합친 글자 수로 검사 — 칸 이름은 세지 않음
  if (perspectiveLength(perspective) < MIN_PERSPECTIVE) return { ok: false, error: `나의 관점을 ${MIN_PERSPECTIVE}자 이상 적어야 프로젝트를 만들 수 있어요.` };

  let projects: Project[];
  try {
    projects = await getProjects();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
  const nameError = validateProjectName(name, projects.map((p) => p.name));
  if (nameError) return { ok: false, error: nameError };

  // 온라인(버셀): 슈파베이스에 기록만 하고, 폴더는 내 컴퓨터에서만 만든다
  if (ON_VERCEL) {
    const localOnly = { ok: false, localOnly: true };
    const id = randomUUID();
    try {
      await addProject({
        id,
        name,
        description,
        createdAt: new Date().toISOString(),
        obsidian: localOnly,
        drive: localOnly,
      });
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
    await seedPlan(id, input.kind);
    await seedResearch(id, topic, perspective);
    revalidatePath("/", "layout");
    return { ok: true, id, warning: "온라인에 기록했어요. 옵시디언·드라이브 폴더는 내 컴퓨터에서만 만들어져요." };
  }

  // 앱 밖에서 이미 만들어진 같은 이름 폴더는 건드리지 않는다
  const settings = await getSettings();
  if (await projectFolderExists(settings.obsidianVaultPath, name))
    return {
      ok: false,
      error: "옵시디언 '논문작업실' 폴더 안에 같은 이름의 폴더가 이미 있어요. 다른 이름을 써 주세요.",
    };
  if (await projectFolderExists(settings.driveRootPath, name))
    return {
      ok: false,
      error: "구글 드라이브 '논문작업실' 폴더 안에 같은 이름의 폴더가 이미 있어요. 다른 이름을 써 주세요.",
    };

  const project: Project = {
    id: randomUUID(),
    name,
    description,
    createdAt: new Date().toISOString(),
    obsidian: { ok: false },
    drive: { ok: false },
  };
  project.obsidian = await createObsidianFolder(settings.obsidianVaultPath, project);
  project.drive = await createDriveFolder(settings.driveRootPath, project);

  await addProject(project);
  await seedPlan(project.id, input.kind);
  await seedResearch(project.id, topic, perspective);
  revalidatePath("/", "layout");
  const failed = [
    !project.obsidian.ok && "옵시디언",
    !project.drive.ok && "드라이브",
  ].filter(Boolean);
  return failed.length
    ? { ok: true, id: project.id, warning: `${failed.join("·")} 폴더는 만들지 못했어요. 표의 ‘다시 시도’를 눌러 주세요.` }
    : { ok: true, id: project.id };
}

export async function retryFolder(
  id: string,
  target: FolderTarget
): Promise<ActionResult> {
  // 둘러보기 모드에서는 바꾸거나 비용이 드는 일을 막는다
  const blocked = await guestBlock();
  if (blocked) return blocked;
  if (ON_VERCEL) return { ok: false, error: "폴더는 내 컴퓨터에서만 만들어져요." };
  const projects = await getProjects();
  const project = projects.find((p) => p.id === id);
  if (!project) return { ok: false, error: "프로젝트를 찾을 수 없어요." };

  const settings = await getSettings();
  const status =
    target === "obsidian"
      ? await createObsidianFolder(settings.obsidianVaultPath, project)
      : await createDriveFolder(settings.driveRootPath, project);
  project[target] = status;

  await saveProjects(projects);
  revalidatePath("/projects");
  return status.ok ? { ok: true } : { ok: false, error: status.error ?? "실패했어요." };
}

/** 프로젝트 폴더를 윈도우 탐색기로 연다 (저장된 프로젝트 경로만 열 수 있음) */
export async function openFolder(
  id: string,
  target: FolderTarget | "ai"
): Promise<ActionResult> {
  // 둘러보기 모드에서는 바꾸거나 비용이 드는 일을 막는다
  const blocked = await guestBlock();
  if (blocked) return blocked;
  if (ON_VERCEL) return { ok: false, error: "폴더는 내 컴퓨터에서만 열 수 있어요." };
  const project = (await getProjects()).find((p) => p.id === id);
  let folder = target === "ai" ? project?.drive.path && path.join(project.drive.path, AI_FOLDER) : project?.[target].path;
  // 예전 프로젝트는 ‘AI 결과물’ 대신 ‘AI 작성글’ 폴더만 있을 수 있음
  if (target === "ai" && folder && !(await isDirectory(folder)) && project?.drive.path) {
    const old = path.join(project.drive.path, OLD_AI_FOLDER);
    if (await isDirectory(old)) folder = old;
  }
  if (!folder || !(await isDirectory(folder)))
    return { ok: false, error: "폴더를 찾을 수 없어요." };
  // explorer.exe 는 성공해도 종료 코드 1을 돌려줄 때가 있어 오류는 무시한다
  execFile("explorer.exe", [folder], () => {});
  return { ok: true };
}

export async function updateSettings(input: {
  obsidianVaultPath: string;
  driveRootPath: string;
}): Promise<ActionResult> {
  // 둘러보기 모드에서는 바꾸거나 비용이 드는 일을 막는다
  const blocked = await guestBlock();
  if (blocked) return blocked;
  const clean = (p: string) => p.trim().replace(/^"(.*)"$/, "$1");
  const obsidianVaultPath = clean(input.obsidianVaultPath);
  const driveRootPath = clean(input.driveRootPath);

  if (!(await isDirectory(obsidianVaultPath)))
    return { ok: false, error: "옵시디언 보관함 폴더를 찾을 수 없어요. 경로를 확인해 주세요." };
  if (!(await isDirectory(path.join(obsidianVaultPath, ".obsidian"))))
    return {
      ok: false,
      error: "옵시디언 보관함이 아닌 것 같아요 (.obsidian 폴더가 없어요). 보관함 맨 위 폴더를 지정해 주세요.",
    };
  if (!(await isDirectory(driveRootPath)))
    return { ok: false, error: "구글 드라이브 폴더를 찾을 수 없어요. 경로를 확인해 주세요." };

  await saveSettings({ obsidianVaultPath, driveRootPath });
  revalidatePath("/settings");
  return { ok: true };
}

// ── AI 연결 · AI 초안 ────────────────────────────────────────────────────────


export async function saveAiKey(apiKey: string): Promise<ActionResult> {
  // 둘러보기 모드에서는 바꾸거나 비용이 드는 일을 막는다
  const blocked = await guestBlock();
  if (blocked) return blocked;
  const key = apiKey.trim();
  if (!key.startsWith("sk-ant-"))
    return { ok: false, error: "Claude API 키는 ‘sk-ant-’로 시작해요. 키를 다시 확인해 주세요." };
  try {
    await testConnection(key);
  } catch (e) {
    return { ok: false, error: aiErrorMessage(e) };
  }
  await saveApiKey(key);
  revalidatePath("/settings");
  return { ok: true };
}

export async function removeAiKey(): Promise<ActionResult> {
  // 둘러보기 모드에서는 바꾸거나 비용이 드는 일을 막는다
  const blocked = await guestBlock();
  if (blocked) return blocked;
  await deleteApiKey();
  revalidatePath("/settings");
  return { ok: true };
}

/** 입력한 키(없으면 저장된 키)로 연결을 확인한다 */
export async function testAiConnection(apiKey?: string): Promise<ActionResult> {
  // 둘러보기 모드에서는 바꾸거나 비용이 드는 일을 막는다
  const blocked = await guestBlock();
  if (blocked) return blocked;
  try {
    const name = await testConnection(apiKey?.trim() || undefined);
    return { ok: true, warning: `${name} 모델에 연결됐어요.` };
  } catch (e) {
    return { ok: false, error: aiErrorMessage(e) };
  }
}

function pythonPath() {
  const local = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, "Programs", "Python", "Python312", "python.exe")
    : "";
  return local && existsSync(local) ? local : "python";
}

/** hufs-thesis-hwpx 스킬 스크립트로 드라이브 'AI 결과물' 폴더에 hwpx를 저장한다 */
async function saveDraftHwpx(projectName: string, manuscript: Manuscript): Promise<string> {
  const tmp = path.join(os.tmpdir(), `thesis-draft-${randomUUID()}.json`);
  await fs.writeFile(tmp, JSON.stringify(manuscript), "utf8");
  const script = path.join(process.cwd(), ".claude", "skills", "hufs-thesis-hwpx", "scripts", "make_hwpx.py");
  try {
    const out = await new Promise<string>((resolve, reject) =>
      execFile(
        pythonPath(),
        [script, tmp, "--project", projectName],
        { cwd: process.cwd(), encoding: "utf8", timeout: 120_000, env: { ...process.env, PYTHONIOENCODING: "utf-8" } },
        (err, stdout, stderr) =>
          err ? reject(new Error((stderr || stdout || err.message).trim())) : resolve(stdout)
      )
    );
    return out.match(/저장 완료: (.+)/)?.[1]?.trim() ?? "";
  } finally {
    await fs.rm(tmp, { force: true });
  }
}

export async function generateDraft(input: {
  /** 내 컴퓨터에서만 필요 (버셀에는 프로젝트가 없어 주제만으로 쓴다) */
  projectId?: string;
  topic: string;
  purpose: string;
  method: string;
}): Promise<DraftResult> {
  // 둘러보기 모드에서는 바꾸거나 비용이 드는 일을 막는다
  const blocked = await guestBlock();
  if (blocked) return blocked;
  const topic = input.topic.trim().slice(0, 300);
  if (!topic) return { ok: false, error: "주제를 적어 주세요." };
  const project = ON_VERCEL ? null : (await getProjects()).find((p) => p.id === input.projectId);
  if (!ON_VERCEL && !project) return { ok: false, error: "프로젝트를 골라 주세요." };

  let manuscript: Manuscript;
  try {
    manuscript = await writeDraft({
      topic,
      purpose: input.purpose.trim().slice(0, 1000),
      method: input.method.trim().slice(0, 1000),
      // 프로젝트 연구 설정(목적·키워드·관점·질문·목차)을 초안의 기준으로
      research: await researchBasis(project?.id ?? null),
    });
  } catch (e) {
    return { ok: false, error: aiErrorMessage(e) };
  }

  if (!project) {
    try {
      await dbAddDraft({
        projectId: null,
        topic,
        purpose: input.purpose.trim().slice(0, 1000),
        method: input.method.trim().slice(0, 1000),
        title: manuscript.title,
        manuscript,
        savedPath: null,
      });
    } catch (e) {
      console.error("AI 초안 기록 실패", e); // 기록이 안 돼도 초안은 보여 준다
    }
    return { ok: true, manuscript, saveNote: "온라인(버셀)에서는 hwpx 파일을 저장하지 않아요. ‘원고 복사’로 가져가거나, 내 컴퓨터에서 앱을 실행하면 hwpx로 저장돼요." };
  }
  // 글쓰기 화면에서 불러올 수 있게 기록 (실패해도 초안은 보여 준다)
  await recordLocalDraft({ projectId: project.id, topic, title: manuscript.title, manuscript }).catch((e) =>
    console.error("AI 초안 기록 실패", e)
  );
  if (!project.drive.ok)
    return { ok: true, manuscript, saveNote: "드라이브 폴더가 없어 hwpx로 저장하지 못했어요. 표에서 드라이브 ‘다시 시도’를 눌러 주세요." };
  try {
    const savedPath = await saveDraftHwpx(project.name, manuscript);
    revalidatePath("/projects");
    return { ok: true, manuscript, savedPath };
  } catch (e) {
    return { ok: true, manuscript, saveNote: `hwpx로 저장하지 못했어요: ${e instanceof Error ? e.message : e}` };
  }
}
