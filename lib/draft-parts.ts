import { countChars, MARK_RE, newFootnoteId } from "./bib";
import type { Footnote } from "./types";

// 절 하나를 여러 부분으로 나눠 쓸 때의 모양과 합치기 (화면·서버 공용)
// 개요 받기 → 부분마다 따로 쓰기 → 합치기. 부분 하나는 1,000자 안팎이라 시간·길이 제한에 걸리지 않는다.

/** 개요의 한 부분 */
export type PlanPart = {
  /** 이 부분부터 새 절(##)이 시작되면 그 제목 (장 전체를 쓸 때만) */
  section: string;
  /** 이 부분의 소제목(###). 없으면 빈 문자열 */
  heading: string;
  /** 무엇을 쓸지 */
  plan: string;
  /** 근거로 쓸 채택 자료 */
  sourceIds: string[];
  /** 목표 글자 수 */
  target: number;
};

/** 다 쓴 부분 하나 */
export type DraftPart = { body: string; footnotes: Footnote[]; used: string[]; needCheck: number; /** 본문 밖 메모 (보완 목록) */ notes?: string[] };

/** 쓰다 만 절: 여기부터 이어서 쓴다 */
export type DraftProgress = { target: number; plan: PlanPart[]; done: DraftPart[]; costUsd: number; ms: number };

type Fail = { ok: false; chapter: string; error: string; timeout?: boolean };
export type PlanReply = { ok: true; target: number; parts: PlanPart[]; costUsd: number } | Fail;
export type PartReply = ({ ok: true; costUsd: number } & DraftPart) | Fail;
/** 같은 내용을 되풀이한 문장 묶음 (문장 번호는 0부터). merged = 합친 문장, 비면 keep 문장 그대로 */
export type TidyGroup = { keep: number; drop: number[]; merged: string };
export type TidyReply = { ok: true; groups: TidyGroup[]; costUsd: number } | Fail;

export type ChapterDraft =
  | {
      ok: true;
      chapter: string;
      /** 제목 없이 그 자리에 들어갈 글: 문단 (+ ### 목, 장 전체면 ## 절). 각주 표시 [^id] 포함 */
      body: string;
      footnotes: Footnote[];
      /** 목표 글자 수 / 받은 글자 수 */
      target: number;
      chars: number;
      /** 실제로 각주에 쓴 자료 제목 */
      used: string[];
      /** [보완 필요] 표시 수 */
      needCheck: number;
      costUsd: number;
      /** 걸린 시간 · 나눠 쓴 부분 수 */
      ms?: number;
      parts?: number;
      /** 보완 목록: 자료 상태·모자란 근거 (본문에는 넣지 않음) */
      notes?: string[];
      /** 되풀이라서 합치거나 뺀 문장 수 */
      tidied?: number;
    }
  | (Fail & { progress?: DraftProgress });

export type OkDraft = Extract<ChapterDraft, { ok: true }>;

export const stripMarks = (t: string) => t.replace(MARK_RE, "");

/** taken 에 이미 있는 각주 id 는 새 id 로 바꾼다 (번호는 본문 순서대로 자동으로 매겨짐) */
export function renewIds<T extends { body: string; footnotes: Footnote[] }>(part: T, taken: Set<string>): T {
  const map = new Map<string, string>();
  const footnotes = part.footnotes.map((f) => {
    let id = f.id;
    while (taken.has(id)) id = newFootnoteId();
    taken.add(id);
    if (id !== f.id) map.set(f.id, id);
    return { ...f, id };
  });
  return map.size ? { ...part, footnotes, body: part.body.replace(MARK_RE, (m, id: string) => (map.has(id) ? `[^${map.get(id)}]` : m)) } : { ...part, footnotes };
}

/** 부분들을 순서대로 합쳐 초안 하나로 */
export function joinParts(chapter: string, p: DraftProgress): OkDraft {
  const taken = new Set<string>();
  const parts = p.done.map((d) => renewIds(d, taken));
  const body = parts.map((d) => d.body).join("\n\n");
  return {
    ok: true,
    chapter,
    body,
    footnotes: parts.flatMap((d) => d.footnotes),
    target: p.target,
    chars: countChars(body),
    used: [...new Set(parts.flatMap((d) => d.used))],
    needCheck: parts.reduce((a, d) => a + d.needCheck, 0),
    costUsd: p.costUsd,
    ms: p.ms,
    parts: parts.length,
    notes: [...new Set(parts.flatMap((d) => d.notes ?? []))],
  };
}
