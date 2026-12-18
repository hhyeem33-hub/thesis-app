"use server";

import { guestBlock } from "@/lib/auth";
import { MIN_PERSPECTIVE, perspectiveLength } from "@/lib/perspective";
import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { aiErrorMessage, classifySource, extractBib, getAiKeyStatus, type BibSuggestion } from "@/lib/ai";
import { ONLINE } from "@/lib/online";
import { ruleClassify } from "@/lib/rule-classify";
import { getSource, getSources, saveResearch, saveSource, updateClassifications } from "@/lib/sources";
import { getProjects, getSettings } from "@/lib/store";
import { execFile } from "child_process";
import { promises as fs } from "fs";
import path from "path";
import { getProjectResearch, researchBasis, saveProjectResearch } from "@/lib/research";
import {
  DECISIONS,
  SOURCE_TYPES,
  type ActionResult,
  type Classification,
  type Decision,
  type Source,
  type SourceType,
} from "@/lib/types";

const MAX_TITLE = 200;
const MAX_ORIGIN = 1000;
/** 붙여넣기 내용 한도 (약 20만 자) */
const MAX_CONTENT = 200_000;

function refresh(id?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/sources");
  revalidatePath("/classify");
  if (id) revalidatePath(`/sources/${id}`);
}

export async function addSource(input: {
  title: string;
  type: string;
  origin: string;
  content: string;
  projectId: string;
}): Promise<ActionResult & { id?: string }> {
  // 둘러보기 모드에서는 바꾸거나 비용이 드는 일을 막는다
  const blocked = await guestBlock();
  if (blocked) return blocked;
  const title = input.title.trim();
  if (!title) return { ok: false, error: "제목을 적어 주세요." };
  if (title.length > MAX_TITLE) return { ok: false, error: `제목은 ${MAX_TITLE}자까지 쓸 수 있어요.` };
  if (!SOURCE_TYPES.includes(input.type as SourceType))
    return { ok: false, error: "자료 유형을 골라 주세요." };
  if (input.content.length > MAX_CONTENT)
    return { ok: false, error: "내용이 너무 길어요. 20만 자 이하로 나눠서 저장해 주세요." };

  try {
    const projectId = input.projectId || null;
    if (projectId && !(await getProjects()).some((p) => p.id === projectId))
      return { ok: false, error: "연결할 프로젝트를 찾을 수 없어요." };

    const now = new Date().toISOString();
    const source: Source = {
      id: randomUUID(),
      projectId,
      title,
      type: input.type as SourceType,
      origin: input.origin.trim().slice(0, MAX_ORIGIN),
      content: input.content.trim(),
      createdAt: now,
      updatedAt: now,
      classification: null,
    };
    await saveSource(source);
    refresh();
    return { ok: true, id: source.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** 판단 기록 한 줄 추가 (최근 30개) */
function withLog(c: Classification, who: "AI" | "연구자", what: string): Classification {
  return { ...c, log: [{ at: new Date().toISOString(), who, what }, ...(c.log ?? [])].slice(0, 30) };
}

/** AI 판단이 아직 없는 자료에 연구자가 먼저 결정할 때 쓰는 빈 판단 (관련도 0 = AI 미판단) */
function blankClassification(): Classification {
  return { para: "resources", relevance: 0, summary: "", classifiedAt: "" };
}

/**
 * 자료 하나를 AI가 판단한다: 관련도·제안 토픽·키워드·근거·신뢰도 (프로젝트 연구 설정 기준).
 * 연구자의 확정 분류(decision)와 기록(log)은 그대로 둔다.
 */
export async function classifySourceAction(
  id: string,
  /** 이 프로젝트의 연구 설정을 기준으로 (AI 분류 화면에서 고른 프로젝트). 없으면 자료의 프로젝트 */
  basisProjectId?: string | null
): Promise<ActionResult & { relevance?: number }> {
  // 둘러보기 모드에서는 바꾸거나 비용이 드는 일을 막는다
  const blocked = await guestBlock();
  if (blocked) return blocked;
  try {
    const source = await getSource(id);
    if (!source) return { ok: false, error: "자료를 찾을 수 없어요." };
    const projectId = basisProjectId || source.projectId;
    const basis = await researchBasis(projectId);
    // 온라인에서 쓸 수 있는 AI 키가 없으면(주인이 아닌 사람이 키를 안 넣음) 비용 없는 규칙 기반으로
    const useRules = ONLINE && (await getAiKeyStatus()).source === "none";
    const result = useRules ? ruleClassify({ ...source, research: basis }) : await classifySource({ ...source, research: basis });
    const now = new Date().toISOString();
    const prev = source.classification ?? blankClassification();
    const next = withLog(
      { ...prev, ...result, classifiedAt: now, basisProjectId: basis.projectId },
      "AI",
      `${useRules ? "규칙 기반 " : ""}${result.relevance}등급 · 토픽 ‘${result.topic}’ · 신뢰도 ${result.confidence}`
    );
    await saveSource({ ...source, updatedAt: now, classification: next });
    refresh(id);
    return { ok: true, relevance: result.relevance };
  } catch (e) {
    return { ok: false, error: aiErrorMessage(e) };
  }
}

/** 한꺼번에 분류할 자료 번호 (all=false 면 아직 AI 판단이 없는 것만) */
export async function classifyTargets(all: boolean, category?: string): Promise<string[]> {
  if (await guestBlock()) return []; // 둘러보기는 판단하지 않음
  const sources = await getSources();
  return sources
    .filter((s) => !category || s.bib?.category === category)
    .filter((s) => all || !s.classification || !s.classification.relevance)
    .map((s) => s.id);
}

/** 예전 버튼용: 미분류를 10개씩 */
export async function classifyPending(): Promise<ActionResult & { done?: number; left?: number }> {
  // 둘러보기 모드에서는 바꾸거나 비용이 드는 일을 막는다
  const blocked = await guestBlock();
  if (blocked) return blocked;
  const pending = await classifyTargets(false);
  let done = 0;
  for (const id of pending.slice(0, 10)) {
    const r = await classifySourceAction(id);
    if (!r.ok) return { ok: false, error: `${done}개 분류 후 멈췄어요: ${r.error}` };
    done++;
  }
  return { ok: true, done, left: pending.length - done };
}

type DecisionPatch = Partial<Pick<Decision, "status" | "finalTopic" | "finalKeywords" | "note">>;

/** 판단에 연구자 결정을 덧붙인다 (+ 기록 한 줄) */
function applyDecision(c: Classification | null, patch: DecisionPatch, what: string): Classification {
  const base = c ?? blankClassification();
  const prev: Decision = base.decision ?? { status: null, finalTopic: "", finalKeywords: [], note: "", decidedAt: "" };
  const decision: Decision = {
    ...prev,
    ...patch,
    finalTopic: (patch.finalTopic ?? prev.finalTopic).trim().slice(0, 40),
    finalKeywords: (patch.finalKeywords ?? prev.finalKeywords).map((k) => k.trim()).filter(Boolean).slice(0, 12),
    note: (patch.note ?? prev.note).slice(0, 3000),
    decidedAt: new Date().toISOString(),
  };
  return withLog({ ...base, decision }, "연구자", what);
}

// 결정 저장은 판단 칸만 바꾸고(본문 PDF 글자는 다시 읽거나 쓰지 않음), 화면 전체를 다시 그리지 않는다.
// (예전에는 누를 때마다 서가 전체 — 자료 본문 수 MB — 를 다시 읽어서 느렸고, 여러 번 누르면 줄을 서서
//  기다리다 새로고침하면 저장이 안 된 채로 사라졌다.) 서가·대시보드는 열 때마다 새로 읽으므로 그대로 맞다.

/** 연구자 확정 분류 바꾸기 (자료 하나) */
export async function decideSource(
  id: string,
  patch: DecisionPatch,
  what: string
): Promise<ActionResult & { classification?: Classification }> {
  // 둘러보기 모드에서는 바꾸거나 비용이 드는 일을 막는다
  const blocked = await guestBlock();
  if (blocked) return blocked;
  if (patch.status !== undefined && patch.status !== null && !DECISIONS.includes(patch.status))
    return { ok: false, error: "잘못된 상태예요." };
  try {
    const done = await updateClassifications([id], (c) => applyDecision(c, patch, what));
    const next = done.get(id);
    if (!next) return { ok: false, error: "자료를 찾을 수 없어요." };
    return { ok: true, classification: next };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** 여러 자료를 한 번에 채택·보류·제외 (status null = 미정으로) */
export async function decideSources(
  ids: string[],
  status: Decision["status"],
  what: string
): Promise<ActionResult & { saved?: Record<string, Classification> }> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  if (status !== null && !DECISIONS.includes(status)) return { ok: false, error: "잘못된 상태예요." };
  const list = [...new Set(ids.filter((x) => typeof x === "string" && x))].slice(0, 2000);
  if (!list.length) return { ok: false, error: "고른 자료가 없어요." };
  try {
    const done = await updateClassifications(list, (c) =>
      (c?.decision?.status ?? null) === status ? null : applyDecision(c, { status }, what.slice(0, 200))
    );
    return { ok: true, saved: Object.fromEntries(done) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** 서가에서 누른 결정들을 한 번에 저장 (자료마다 상태가 달라도 됨, 같은 상태면 건너뜀) */
export async function decideBatch(
  changes: { id: string; status: Decision["status"]; what: string }[]
): Promise<ActionResult & { saved?: Record<string, Classification> }> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  const byId = new Map<string, { status: Decision["status"]; what: string }>();
  for (const c of changes.slice(0, 3000)) {
    if (typeof c?.id !== "string" || !c.id) continue;
    if (c.status !== null && !DECISIONS.includes(c.status)) return { ok: false, error: "잘못된 상태예요." };
    byId.set(c.id, { status: c.status, what: String(c.what ?? "").slice(0, 200) });
  }
  if (!byId.size) return { ok: true, saved: {} };
  try {
    const done = await updateClassifications([...byId.keys()], (c, id) => {
      const want = byId.get(id)!;
      return (c?.decision?.status ?? null) === want.status ? null : applyDecision(c, { status: want.status }, want.what);
    });
    return { ok: true, saved: Object.fromEntries(done) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** 자세히 창에 필요한 것: 자료 + 그 프로젝트의 목차(토픽 고르기용) */
export async function sourceForReview(id: string) {
  const source = await getSource(id);
  if (!source) return null;
  const basis = await researchBasis(source.projectId);
  return {
    source: { ...source, content: source.content.slice(0, 3000) },
    outline: basis.outline,
    keywords: basis.keywords,
  };
}

/** 프로젝트별 연구 설정 저장 (+ 수정 이력) */
export async function updateProjectResearch(
  projectId: string,
  /** perspective 를 빼고 보내면 저장된 나의 관점을 그대로 둠 */
  input: { purpose: string; keywords: string; perspective?: string; questions: string; outline: string }
): Promise<ActionResult & { changed?: string[] }> {
  // 둘러보기 모드에서는 바꾸거나 비용이 드는 일을 막는다
  const blocked = await guestBlock();
  if (blocked) return blocked;
  if (!(await getProjects()).some((p) => p.id === projectId)) return { ok: false, error: "프로젝트를 찾을 수 없어요." };
  const uniq = (list: string[]) => [...new Set(list.map((x) => x.trim()).filter(Boolean))];
  try {
    const { changed } = await saveProjectResearch(projectId, {
      purpose: input.purpose.trim().slice(0, 1000),
      keywords: uniq(input.keywords.split(/[,，\n]/).map((k) => k.replace(/^#/, "").slice(0, 40))).slice(0, 30),
      perspective: input.perspective === undefined ? (await getProjectResearch(projectId)).perspective : input.perspective.trim().slice(0, 2000),
      questions: uniq(input.questions.split("\n").map((q) => q.slice(0, 300))).slice(0, 20),
      outline: uniq(input.outline.split(/[/\n]/).map((o) => o.slice(0, 60))).slice(0, 40),
    });
    revalidatePath("/research");
    revalidatePath("/sources");
    return { ok: true, changed };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** ① 연구 설계 맨 위 ‘나의 관점’ 카드: 관점만 바꿔 저장 (다른 칸은 그대로, 수정 이력 남음) */
export async function updatePerspective(projectId: string, text: string): Promise<ActionResult & { changed?: string[] }> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  if (!(await getProjects()).some((p) => p.id === projectId)) return { ok: false, error: "프로젝트를 찾을 수 없어요." };
  // 세 칸 합쳐 50자(MIN_PERSPECTIVE) 미만이면 저장하지 않음 (화면에서도 막지만 서버에서 한 번 더)
  if (perspectiveLength(text) < MIN_PERSPECTIVE) return { ok: false, error: `나의 관점을 세 칸 합쳐 ${MIN_PERSPECTIVE}자 이상 적어 주세요.` };
  try {
    const r = await getProjectResearch(projectId);
    const { changed } = await saveProjectResearch(projectId, {
      purpose: r.purpose,
      keywords: r.keywords,
      perspective: String(text ?? "").trim().slice(0, 2400),
      questions: r.questions,
      outline: r.outline,
    });
    revalidatePath("/research");
    return { ok: true, changed };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function updateResearch(input: {
  topic: string;
  keywords: string;
}): Promise<ActionResult> {
  // 둘러보기 모드에서는 바꾸거나 비용이 드는 일을 막는다
  const blocked = await guestBlock();
  if (blocked) return blocked;
  const topic = input.topic.trim().slice(0, 300);
  // 쉼표·줄바꿈으로 나누고, # 은 떼고, 같은 키워드는 하나만
  const keywords = [
    ...new Set(
      input.keywords
        .split(/[,，\n]/)
        .map((k) => k.trim().replace(/^#/, ""))
        .filter(Boolean)
        .map((k) => k.slice(0, 40))
    ),
  ].slice(0, 20);
  try {
    await saveResearch({ topic, keywords });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
  revalidatePath("/research");
  revalidatePath("/dashboard");
  return { ok: true };
}

/** 유튜브 스크립트(자막) 붙여넣기에서 시간 표시(0:12, 1:02:33) 줄과 빈 줄을 빼고 문장만 남긴다 */
function cleanTranscript(raw: string) {
  return raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !/^\d{1,2}(:\d{2}){1,2}$/.test(l) && !/^\d+분( \d+초)?$|^\d+초$/.test(l))
    .map((l) => l.replace(/^\d{1,2}(:\d{2}){1,2}\s+/, ""))
    .join(" ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * 유튜브 자료에 스크립트(자막)를 붙여 넣어 저장하고, 바로 AI 판단을 다시 한다.
 * 내용 = 채널·게시일·주소 머리말 + "## 자막 (직접 붙여넣음)" + 영상 설명(있으면). [보완 필요: 자막…] 표시는 뗀다.
 */
export async function saveTranscript(
  id: string,
  raw: string
): Promise<ActionResult & { relevance?: number; classifyError?: string; chars?: number }> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  try {
    const source = await getSource(id);
    if (!source) return { ok: false, error: "자료를 찾을 수 없어요." };
    const transcript = cleanTranscript(raw).slice(0, MAX_CONTENT - 5000);
    if (transcript.length < 20) return { ok: false, error: "스크립트가 너무 짧아요. 유튜브의 ‘스크립트 표시’ 내용을 통째로 붙여 넣어 주세요." };

    const old = source.content;
    const head = old.split(/\n## /)[0].trim();
    const description = old.match(/## 영상 설명\n+([\s\S]*?)(?:\n+\[보완 필요[^\]]*\]|\n## |$)/)?.[1]?.trim() ?? "";
    const content = [
      head,
      `## 자막 (직접 붙여넣음)\n\n${transcript}`,
      description && description !== "(설명 없음)" ? `## 영상 설명\n\n${description}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    await saveSource({ ...source, content, updatedAt: new Date().toISOString() });
    refresh(id);

    // 새 내용으로 AI 판단 다시 (실패해도 스크립트 저장은 된 상태)
    const r = await classifySourceAction(id);
    return r.ok
      ? { ok: true, relevance: r.relevance, chars: transcript.length }
      : { ok: true, classifyError: r.error, chars: transcript.length };
  } catch (e) {
    return { ok: false, error: aiErrorMessage(e) };
  }
}

/** 자료에 연결된 원문 PDF 를 기본 PDF 프로그램으로 연다 (내 컴퓨터 전용, 논문작업실 폴더 안의 .pdf 만) */
export async function openOriginalPdf(id: string): Promise<ActionResult> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  if (ONLINE) return { ok: false, error: "원문 PDF 는 내 컴퓨터에서만 열 수 있어요." };
  const rel = (await getSource(id))?.bib?.originalPdf;
  if (!rel) return { ok: false, error: "연결된 원문 PDF 가 없어요." };
  const { driveRootPath } = await getSettings();
  const workroom = path.resolve(driveRootPath, "논문작업실");
  const file = path.resolve(workroom, rel);
  if (!file.startsWith(workroom + path.sep) || !/\.pdf$/i.test(file)) return { ok: false, error: "열 수 없는 위치예요." };
  try {
    await fs.access(file);
  } catch {
    return { ok: false, error: "파일이 그 자리에 없어요. 옮겼다면 정리 스크립트(--lists)를 다시 돌려 주세요." };
  }
  // explorer.exe 는 성공해도 종료 코드 1을 돌려줄 때가 있어 오류는 무시한다
  execFile("explorer.exe", [file], () => {});
  return { ok: true };
}

/**
 * PDF 첫 쪽으로 서지 정보 채우기 (AI 제안만 돌려준다 — 서지 칸에 넣고 저장하는 것은 사람이).
 * 내 컴퓨터: 연결된 원문 PDF(bib.originalPdf)의 첫 쪽 · 온라인이거나 연결이 없으면: 올린 PDF 자료 본문의 앞부분
 */
export async function suggestBibFromPdf(id: string): Promise<ActionResult & { bib?: BibSuggestion; from?: string }> {
  const blocked = await guestBlock();
  if (blocked) return blocked;
  try {
    const source = await getSource(id);
    if (!source) return { ok: false, error: "자료를 찾을 수 없어요." };
    let text = "";
    let from = "";
    const rel = source.bib?.originalPdf;
    if (!ONLINE && rel) {
      const { driveRootPath } = await getSettings();
      const workroom = path.resolve(driveRootPath, "논문작업실");
      const file = path.resolve(workroom, rel);
      if (file.startsWith(workroom + path.sep) && /\.pdf$/i.test(file)) {
        const bytes = await fs.readFile(file).catch(() => null);
        if (bytes) {
          const { extractText, getDocumentProxy } = await import("unpdf");
          const pdf = await getDocumentProxy(new Uint8Array(bytes));
          const { text: pages } = await extractText(pdf, { mergePages: false });
          text = (Array.isArray(pages) ? pages.slice(0, 2).join("\n") : String(pages)).trim();
          from = `원문 PDF 첫 쪽 (${path.basename(file)})`;
        }
      }
    }
    if (!text && source.type === "pdf") {
      text = source.content.slice(0, 5000).trim();
      from = "올린 PDF 의 앞부분";
    }
    if (!text)
      return {
        ok: false,
        error: rel && ONLINE ? "원문 PDF 는 내 컴퓨터에서만 읽을 수 있어요." : "읽을 PDF 가 없어요. PDF 로 올린 자료나 원문 PDF 가 연결된 자료에서 써 주세요.",
      };
    const bib = await extractBib({ title: source.title, text });
    if (!bib.found) return { ok: false, error: `${from}에서 서지 정보를 찾지 못했어요. 스캔한 이미지 PDF 일 수 있어요.` };
    return { ok: true, bib, from };
  } catch (e) {
    return { ok: false, error: aiErrorMessage(e) };
  }
}
