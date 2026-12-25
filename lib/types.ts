import type { MaterialType } from "./material-type";
export type FolderStatus = {
  ok: boolean;
  /** 생성된 폴더의 전체 경로 (성공했을 때) */
  path?: string;
  /** 실패 이유 (실패했을 때) */
  error?: string;
  /** 온라인(버셀)에서 만든 프로젝트: 폴더는 내 컴퓨터에서만 만들어진다 */
  localOnly?: boolean;
};

export type Project = {
  id: string;
  name: string;
  description: string;
  /** ISO 형식 날짜 문자열 */
  createdAt: string;
  obsidian: FolderStatus;
  drive: FolderStatus;
};

export type Settings = {
  /** 옵시디언 보관함 폴더 (예: C:\Users\me\Documents\Obsidian Vault) */
  obsidianVaultPath: string;
  /** 구글 드라이브 데스크톱 앱의 내 드라이브 폴더 (예: G:\내 드라이브) */
  driveRootPath: string;
};

/** 화면에 보여줄 때 붙이는 값 (저장하지 않음) */
export type ProjectRow = Project & {
  /** AI 결과물 폴더의 hwpx 개수. 폴더를 못 읽으면 null */
  aiDocCount: number | null;
};

export type FolderTarget = "obsidian" | "drive";

export type ActionResult =
  | { ok: true; /** 성공했지만 알려줄 문제 (예: 폴더 일부 실패) */ warning?: string; /** 새로 만든 것의 id (프로젝트 만들기) */ id?: string }
  | { ok: false; error: string };

export type DraftResult =
  | {
      ok: true;
      /** AI가 쓴 원고 (화면 표시용) */
      manuscript: import("./ai").Manuscript;
      /** hwpx 저장 위치 (내 컴퓨터에서 저장했을 때) */
      savedPath?: string;
      /** 저장하지 못한 이유 (원고는 화면에 보여 줌) */
      saveNote?: string;
    }
  | { ok: false; error: string };

// ── 자료 (AI WIKI 기능) ───────────────────────────────────────────────────

export const SOURCE_TYPES = ["pdf", "markdown", "web", "youtube"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];
export const SOURCE_TYPE_LABEL: Record<SourceType | "ai", string> = {
  pdf: "PDF",
  markdown: "Markdown",
  web: "웹",
  youtube: "YouTube",
  ai: "AI 생성",
};

export const PARA = ["projects", "areas", "resources", "archives"] as const;
export type Para = (typeof PARA)[number];
export const PARA_LABEL: Record<Para, string> = {
  projects: "Projects",
  areas: "Areas",
  resources: "Resources",
  archives: "Archives",
};

export const CONFIDENCE = ["높음", "중간", "낮음"] as const;
export type Confidence = (typeof CONFIDENCE)[number];

/** 연구자 확정 상태: 채택 · 보류 · 제외 (null = 아직 정하지 않음) */
export const DECISIONS = ["adopted", "held", "excluded"] as const;
export type DecisionStatus = (typeof DECISIONS)[number];
export const DECISION_LABEL: Record<DecisionStatus, string> = { adopted: "채택", held: "보류", excluded: "제외" };

export type Decision = {
  status: DecisionStatus | null;
  /** 최종 토픽 (비우면 미분류) */
  finalTopic: string;
  finalKeywords: string[];
  /** 내 관점 메모 */
  note: string;
  decidedAt: string;
};

export type ClassificationLog = { at: string; who: "AI" | "연구자"; what: string };

/** AI 판단 (+ 연구자 확정). sources.classification 칸에 함께 저장 */
export type Classification = {
  para: Para;
  /** 내 연구와의 관련도 1~5 */
  relevance: number;
  summary: string;
  classifiedAt: string;
  /** 제안 토픽 */
  topic?: string;
  /** 관련 키워드 */
  keywords?: string[];
  /** 분류 근거 */
  reason?: string;
  confidence?: Confidence;
  /** 판단에 쓴 프로젝트 (연구 설정 기준) */
  basisProjectId?: string | null;
  decision?: Decision;
  /** 분류 수정 기록 (최근 30개) */
  log?: ClassificationLog[];
};

/** 프로젝트별 연구 설정 (AI 분류·AI 초안의 기준) */
export type ProjectResearch = {
  purpose: string;
  keywords: string[];
  perspective: string;
  /** 한 줄에 하나 */
  questions: string[];
  /** 목차 (/ 로 구분해 입력) */
  outline: string[];
  updatedAt: string;
};
export type ProjectResearchRecord = ProjectResearch & {
  /** 수정 이력 (최근 50개, 바뀐 칸과 그때 값) */
  history: { at: string; changed: string[]; snapshot: ProjectResearch }[];
};

export type Source = {
  id: string;
  projectId: string | null;
  title: string;
  type: SourceType;
  /** 출처 (URL, 서지 정보 등). 비어 있으면 "미확인 출처" */
  origin: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  classification: Classification | null;
  /** 서지 정보 (없으면 null) */
  bib?: Bib | null;
};

export type Research = {
  topic: string;
  keywords: string[];
};

// ── 서지 정보 · 논문 원고 · 히스토리 ──────────────────────────────────────────

/** 자료의 서지 정보 (참고문헌·각주에 쓰임). 모르는 칸은 빈 문자열 → [보완 필요] */
export type Bib = {
  kind: "article" | "book" | "web";
  /** 저자. 여러 명이면 쉼표로 (예: 홍길동, 김철수) */
  authors: string;
  year: string;
  /** 학술지명 (논문) */
  journal: string;
  volume: string;
  issue: string;
  pages: string;
  /** 출판사·발행기관 */
  publisher: string;
  /** 출판지 (책) */
  place: string;
  doi: string;
  /** KCI 논문 번호 (ART…) */
  kciId: string;
  /** 자료 분류 표시 (예: 선행연구) */
  category: string;
  /** 자료 유형 (학위논문·학술지논문·단행본·보고서·통계·신문기사·웹자료·영상자료). 비면 제목·주소로 짐작 (lib/material-type.ts) */
  materialType?: MaterialType | "";
  /** 원문 PDF (내 컴퓨터 전용): <내 드라이브>/논문작업실 기준 상대 경로. `npm run drive:reorganize -- --apply --lists` 가 폴더의 PDF 를 찾아 채움 */
  originalPdf?: string;
  /** 원문 PDF 연결 (구글 드라이브 파일 ID·이름만 — 파일은 앱에 올리지 않음). lib/pdf-link.ts */
  pdf?: import("./pdf-link").PdfLink;
};

export type Footnote = {
  /** 본문의 [^id] 표시와 짝 */
  id: string;
  text: string;
  /** 라이브러리 자료를 출처로 쓴 경우 */
  sourceId: string | null;
  /** 합친 각주: 이 각주가 가리키는 자료들 (sourceId 는 첫째) */
  cites?: Cite[];
  /** 앱이 만든 글. text 와 다르면 사람이 고친 것 */
  made?: string;
};

/** 프로젝트 하나의 논문 원고 */
export type ThesisDoc = {
  projectId: string;
  title: string;
  author: string;
  affiliation: string;
  /** "# 장", "## 절", "### 목" 제목 줄 + 빈 줄로 나눈 문단. 각주 자리는 [^id] */
  body: string;
  footnotes: Footnote[];
  updatedAt: string;
  /** 국문 초록 */
  abstract?: string;
  /** 주제어 (쉼표로 나눔) */
  keywords?: string;
  /** 영문 초록 · 영문 주제어 (학술지·학위논문 기본) */
  abstractEn?: string;
  keywordsEn?: string;
  /** 중문 초록 · 중문 주제어 (고를 때만) */
  abstractZh?: string;
  keywordsZh?: string;
  /** 분량 설정: 글 종류 + 장 수 + 장별 목표 글자 수 (장 순서대로) */
  plan?: DocPlan;
  /** 집필 단계 중 저장으로 알 수 없는 것: 양식 적용(출력함)·최종 확인 한 때 */
  marks?: { formatAt?: string; finalAt?: string };
  /** AI 집필 ① 목차: 초안 → AI 비평 → 내 의견 → AI 수정 → 승인 (서버만 바꿈, 원고 저장이 덮어쓰지 않음) */
  outlinePlan?: OutlinePlan;
  /** AI 집필 ④ 검토: 마지막으로 검토한 때와 남은 문제 수 */
  review?: { at: string; issues: number };
  /** AI 집필 ⑦ 교수님 피드백 반영 목록 */
  feedback?: FeedbackItem[];
  /** ⑤ 최종 정리를 마지막으로 한 결과 (서버만 바꿈) */
  finalTidy?: TidyReport;
  /** ⑤ 각주 정리를 마지막으로 한 결과 (서버만 바꿈) */
  noteTidy?: NoteReport;
  /** 서지 칸이 비어 있을 때 원문 PDF 에서 확인한 학술지·권호 (자료는 바꾸지 않음, 서버만 바꿈) */
  noteBib?: Record<string, NoteBib>;
  /** 절마다의 보완 목록 (목차 항목 → AI 초안이 남긴 자료 상태·모자란 근거). 출력에는 나오지 않음 */
  gaps?: Record<string, string[]>;
};

export type Cite = {
  sourceId: string;
  /** 원문 PDF 에서 찾은 쪽 ("46", "46, 52") */
  page?: string;
  /** 기사·웹자료 날짜 */
  date?: string;
};
export type NoteBib = Partial<Record<"journal" | "volume" | "issue" | "publisher", string>>;
export type NoteReport = {
  at: string;
  /** 정리하기 전 원고 (히스토리 버전 id) */
  beforeVersion: string;
  before: { notes: number; pages: number; perPage: number };
  after: { notes: number; pages: number; perPage: number };
  /** 쪽수가 필요한 인용 중 찾은 수 (기사·웹자료는 빼고 셈) */
  found: number;
  wanted: number;
  /** 쪽을 못 찾은 자료 */
  missing: { label: string; title: string; count: number; why: string }[];
  filled: string[];
  notes: string[];
};

export type TidyReport = {
  at: string;
  /** 정리하기 전 원고 (히스토리 버전 id) */
  beforeVersion: string;
  before: { need: number; chars: number; pages: number };
  after: { need: number; chars: number; pages: number };
  /** 고친 저자 표기 수 · 보충한 첫 문장 수 · 완화한 문장 수 · 뺀 문장 수 · 보완 목록으로 옮긴 수 */
  authors: number;
  subjects: number;
  softened: number;
  deleted: number;
  moved: number;
  /** 고친 저자 표기 (같은 것은 한 번) */
  changes: { from: string; to: string; count: number }[];
  /** 후기 분류를 묶은 규칙의 결과 */
  groups: { dimension: string; group: string; labels: string[] }[];
  notes: string[];
};

export type OutlineCritique = {
  at: string;
  summary: string;
  points: { issue: string; evidence: string; fix: string }[];
  /** AI 가 고친 목차 ("# 장" / "## 절" 줄) */
  suggested: string;
};
export type OutlinePlan = {
  /** 지금 목차 ("# 장" / "## 절" 줄) */
  draft: string;
  critique?: OutlineCritique;
  /** 비평에 대한 내 의견 */
  comment?: string;
  approvedAt?: string;
  log?: { at: string; what: string }[];
};
export type FeedbackItem = {
  id: string;
  at: string;
  /** 교수님 피드백 원문 (한 항목) */
  text: string;
  /** 고칠 자리 (장·절 제목 또는 "전체") */
  where: string;
  /** 어떻게 고칠지 (AI 제안, 내가 고칠 수 있음) */
  action: string;
  doneAt?: string;
};

/** 글 종류: journal = 학술지 논문 · thesis = 석사 학위논문(예전 ‘학위논문’) · doctor = 박사 학위논문 · report = 연구보고서(예전 것만, 새로 고르는 칸에는 안 보임) */
export const DOC_KINDS = ["journal", "thesis", "doctor", "report"] as const;
export type DocKind = (typeof DOC_KINDS)[number];
/** 분량 설정: 글 종류 · 장 수 · 장별 목표 글자 수 · (있으면) 전체 목표 쪽수(초록·목차·참고문헌 포함) */
export type DocPlan = { kind: DocKind; chapters: number; targets: number[]; pages?: number };

export type DocVersion = {
  id: string;
  projectId: string;
  savedAt: string;
  /** 본문 글자 수 (각주 표시 제외) */
  chars: number;
  memo: string;
  doc: ThesisDoc;
};

/** 글쓰기 화면에서 불러올 AI 초안 */
export type AiDraftRecord = {
  id: string;
  projectId: string | null;
  topic: string;
  title: string;
  createdAt: string;
  manuscript: import("./ai").Manuscript;
};

/** KCI에서 가져온 논문 정보 */
export type KciArticle = {
  kciId: string;
  title: string;
  authors: string;
  journal: string;
  year: string;
  volume: string;
  issue: string;
  pages: string;
  publisher: string;
  doi: string;
  keywords: string;
  abstract: string;
  url: string;
};
