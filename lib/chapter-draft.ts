import { matchTopic, planSection, writeIntro, writePart, type ChapterSourceInput } from "./ai";
import { countChars, footnoteCitation, newFootnoteId } from "./bib";
import { getDoc } from "./documents";
import { stripMarks, type DraftPart, type PartReply, type PlanPart, type PlanReply } from "./draft-parts";
import { outlineItems, type OutlineItem } from "./outline-plan";
import { researchBasis } from "./research";
import { getSourceContents, getSources } from "./sources";
import type { Footnote, Source } from "./types";

// 절별 AI 초안: 연구자가 '채택'한 자료만 근거로, 문장마다 근거 자료를 각주([^id])로 단다.
// 각주의 sourceId 덕분에 본문에 넣으면 참고문헌에도 자동으로 들어간다.
// 한 번에 다 쓰지 않고 개요(planDraft) → 부분 하나씩(draftPart)으로 나눠 부른다. 순서는 화면(chapter-drafter)이 맡는다.

/** 개요를 짤 때 보여 줄 자료 수 (학위논문의 이론·선행 부분은 더 많이) · 자료마다 앞부분 글자 수 */
const PLAN_SOURCES = 24;
const PLAN_SOURCES_REVIEW = 40;
const PLAN_EXCERPT = 500;
/** 부분 하나를 쓸 때 보여 줄 자료 수와 앞부분 글자 수 */
const PART_SOURCES = 8;
const PART_MIN_SOURCES = 4;
const PART_EXCERPT = 2500;
/** 부분 하나의 글자 수 */
const PART_CHARS = 1000;
/** 앞에서 쓴 글은 뒤쪽 이만큼만 넘김 */
const BEFORE_CHARS = 5000;
const NEED_CHECK = "[보완 필요]";

const isAdopted = (s: Source) => s.classification?.decision?.status === "adopted";

/** 이 프로젝트의 목차 (연구 설정 → 비어 있으면 공통·최근 연구 설정) */
export async function chapterOutline(projectId: string) {
  const basis = await researchBasis(projectId);
  return { outline: basis.outline.map((o) => o.trim()).filter(Boolean), basisProjectId: basis.projectId };
}

export async function countAdopted() {
  return (await getSources()).filter(isAdopted).length;
}

function meta(s: Source) {
  const b = s.bib;
  return [b?.authors, b?.year, b?.journal || b?.publisher].filter(Boolean).join(", ") || s.origin || "서지 정보 없음";
}

const topicOf = (s: Source) => s.classification?.decision?.finalTopic || s.classification?.topic || "";

async function load(projectId: string, chapter: string) {
  const [basis, doc] = await Promise.all([researchBasis(projectId), getDoc(projectId).catch(() => null)]);
  const outline = basis.outline.map((o) => o.trim()).filter(Boolean);
  const items = outlineItems(outline, doc?.plan);
  const index = items.findIndex((i) => i.raw === chapter);
  if (index < 0) throw new Error("연구 설정의 목차에서 이 항목을 찾지 못했어요. 화면을 새로고침해 주세요.");
  const item = items[index];
  const top = items.find((i) => i.chapter === item.chapter)?.raw ?? chapter;
  return { basis, outline, items, index, item, top, kind: doc?.plan?.kind };
}

/** 채택 자료: 이 절로 배정된 것 → 같은 장의 다른 절 → 나머지, 그 안에서 관련도 높은 순 */
async function adoptedFor(outline: string[], items: OutlineItem[], item: OutlineItem) {
  const near = (s: Source) => {
    const t = matchTopic(topicOf(s), outline);
    if (t === item.raw) return 2;
    return items.some((i) => i.raw === t && i.chapter === item.chapter) ? 1 : 0;
  };
  const rank = new Map<string, number>();
  const list = (await getSources()).filter(isAdopted);
  for (const s of list) rank.set(s.id, near(s) * 10 + (s.classification?.relevance ?? 0));
  return list.sort((a, b) => (rank.get(b.id) ?? 0) - (rank.get(a.id) ?? 0));
}

/** AI 에 보낼 모양으로 (본문은 고른 자료만 읽음 — 목록에는 본문이 없음) */
async function toInputs(picked: Source[], excerpt: number) {
  const contents = await getSourceContents(picked.map((s) => s.id));
  const byKey = new Map<string, Source>();
  const inputs = picked.map((s, i): ChapterSourceInput => {
    const key = `S${i + 1}`;
    byKey.set(key, s);
    const c = s.classification;
    const keywords = c?.decision?.finalKeywords?.length ? c.decision.finalKeywords : (c?.keywords ?? []);
    return {
      key,
      title: s.title,
      meta: meta(s),
      summary: c?.summary ?? "",
      excerpt: (contents.get(s.id) ?? "").slice(0, excerpt),
      topic: topicOf(s),
      analysis: [keywords.length ? `키워드 ${keywords.join(", ")}` : "", c?.reason ? `관련 이유 ${c.reason}` : "", c?.decision?.note ? `연구자 메모 ${c.decision.note}` : ""]
        .filter(Boolean)
        .join(" / "),
    };
  });
  const find = (keys: string[]) => [...new Set(keys.map((k) => k.trim().toUpperCase()))].map((k) => byKey.get(k)).filter((s): s is Source => !!s);
  return { inputs, find };
}

type CallOpts = { signal?: AbortSignal; noThinking?: boolean };

/** ① 개요 받기. chapter = 목차에 적힌 그대로 */
export async function planDraft(projectId: string, chapter: string, opts: CallOpts): Promise<PlanReply> {
  const { basis, outline, items, item, top, kind } = await load(projectId, chapter);
  // 도입은 한두 문단이라 개요가 필요 없음
  if (item.role === "intro")
    return { ok: true, target: item.target, parts: [{ section: "", heading: "", plan: "짧은 도입", sourceIds: [], target: item.target }], costUsd: 0 };
  const adopted = await adoptedFor(outline, items, item);
  if (!adopted.length)
    return { ok: false, chapter, insufficient: true, reason: "채택한 자료가 하나도 없어요. 자료 관리에서 자료를 ‘채택’해 주세요.", costUsd: 0 };
  const review = (kind === "thesis" || kind === "doctor") && /이론|선행|배경|문헌/.test(chapter);
  const { inputs, find } = await toInputs(adopted.slice(0, review ? PLAN_SOURCES_REVIEW : PLAN_SOURCES), PLAN_EXCERPT);
  const whole = item.role === "chapter";
  const count = Math.min(whole ? 24 : 8, Math.max(2, Math.round(item.target / PART_CHARS)));
  const { draft, usage } = await planSection({
    section: chapter,
    chapter: top,
    research: basis,
    sources: inputs,
    count,
    target: item.target,
    whole,
    allowHeadings: whole || item.level === 2,
    kind,
    ...opts,
  });
  const parts = draft.parts.filter((p) => p.plan.trim()).slice(0, count);
  if (!draft.enough || !parts.length)
    return { ok: false, chapter, insufficient: true, reason: draft.reason.trim() || "이 부분과 관련된 채택 자료가 부족해요.", costUsd: usage.costUsd };
  const each = Math.round(item.target / parts.length);
  return {
    ok: true,
    target: item.target,
    costUsd: usage.costUsd,
    parts: parts.map((p) => ({
      section: whole ? p.section.trim() : "",
      heading: whole || item.level === 2 ? p.heading.trim() : "",
      plan: p.plan.trim(),
      sourceIds: find(p.sources).map((s) => s.id),
      target: each,
    })),
  };
}

/** ② 개요의 한 부분 쓰기. before = 앞 부분들의 글 */
export async function draftPart(
  projectId: string,
  chapter: string,
  input: { plan: PlanPart[]; index: number; before: string },
  opts: CallOpts
): Promise<PartReply> {
  const { basis, outline, items, index, item, top } = await load(projectId, chapter);
  const part = input.plan[input.index];
  if (!part) throw new Error("개요에서 이 부분을 찾지 못했어요. 처음부터 다시 받아 주세요.");
  const isIntro = item.role === "intro";
  const before = stripMarks(input.before);

  let find: (keys: string[]) => Source[] = () => [];
  let paragraphs: { sentences: { text: string; sources: string[] }[] }[];
  let costUsd: number;
  const common = { section: chapter, chapter: top, research: basis, ...opts };
  if (isIntro) {
    const r = await writeIntro({ ...common, sources: [], children: childrenOf(items, index), target: item.target });
    paragraphs = r.draft.paragraphs;
    costUsd = r.usage.costUsd;
  } else {
    const adopted = await adoptedFor(outline, items, item);
    // 개요에서 고른 자료를 쓰고, 너무 적으면 이 절의 앞순위 자료로 채움
    const chosen = adopted.filter((s) => part.sourceIds.includes(s.id)).slice(0, PART_SOURCES);
    for (const s of adopted) {
      if (chosen.length >= PART_MIN_SOURCES) break;
      if (!chosen.includes(s)) chosen.push(s);
    }
    const src = await toInputs(chosen, PART_EXCERPT);
    find = src.find;
    // 앞 부분이 짧거나 길었으면 남은 부분이 나눠서 맞춤
    const left = item.target - countChars(before);
    const target = Math.min(1400, Math.max(600, Math.round(left / (input.plan.length - input.index) / 10) * 10));
    const r = await writePart({ ...common, sources: src.inputs, plan: input.plan, index: input.index, target, before: before.slice(-BEFORE_CHARS) });
    paragraphs = r.draft.paragraphs;
    costUsd = r.usage.costUsd;
  }

  // 문장마다 근거 자료를 각주로 (자료가 여럿이면 각주도 여럿 → 참고문헌에 모두 들어감)
  const out: DraftPart = { body: "", footnotes: [] as Footnote[], used: [], needCheck: 0 };
  const sentence = (text: string, keys: string[]) => {
    // 근거 자료가 없는 문장은 모두 [보완 필요] (AI 가 붙인 [확인 필요]도 같은 표시로).
    // 도입의 안내 문장은 근거가 필요 없으니, 숫자가 든 문장만 표시한다
    let t = text.trim().replaceAll("[확인 필요]", NEED_CHECK);
    const srcs = find(keys);
    if (!srcs.length && !t.includes(NEED_CHECK) && (!isIntro || /\d/.test(t))) t = `${t} ${NEED_CHECK}`;
    if (t.includes(NEED_CHECK)) out.needCheck++;
    for (const s of srcs) {
      const id = newFootnoteId();
      out.footnotes.push({ id, text: footnoteCitation(s), sourceId: s.id });
      if (!out.used.includes(s.title)) out.used.push(s.title);
      t += `[^${id}]`;
    }
    return t;
  };
  const text = paragraphs
    .map((p) =>
      p.sentences
        .filter((s) => s.text.trim())
        .map((s) => sentence(s.text, s.sources))
        .join(" ")
    )
    .filter(Boolean);
  if (!text.length) throw new Error("AI가 빈 글을 보냈어요.");
  out.body = [part.section && `## ${part.section}`, part.heading && `### ${part.heading}`, ...text].filter(Boolean).join("\n\n");
  return { ok: true, costUsd, ...out };
}

/** 도입 제목 바로 아래 단계의 제목들 */
function childrenOf(items: OutlineItem[], index: number) {
  const out: string[] = [];
  for (let i = index + 1; i < items.length && items[i].chapter === items[index].chapter && items[i].level > items[index].level; i++)
    if (items[i].level === items[index].level + 1) out.push(items[i].raw);
  return out;
}
