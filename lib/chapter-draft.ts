import { basisText, matchTopic, planSection, writeIntro, writePart, type ChapterSourceInput } from "./ai";
import { countChars, footnoteCitation, newFootnoteId } from "./bib";
import { getDoc } from "./documents";
import { collectionFacts, earlierText, evidenceMode, matchScore, numbersKnown, type EvidenceMode } from "./draft-evidence";
import { stripMarks, type DraftPart, type PartReply, type PlanPart, type PlanReply } from "./draft-parts";
import { outlineItems, type OutlineItem } from "./outline-plan";
import { researchBasis } from "./research";
import { getReviews } from "./reviews";
import { getSourceContents, getSources } from "./sources";
import type { Footnote, Source } from "./types";

// 절별 AI 초안: 문장마다 근거를 밝히게 하고, 채택 자료가 근거면 각주([^id])로 단다.
// 연구 목적·범위·연구 방법·결론·도입은 연구 설계(D)·앞 원고(M)·앱 기록(F)이 주된 근거, 나머지 절은 채택 자료(S)가 근거 (lib/draft-evidence.ts).
// 각주의 sourceId 덕분에 본문에 넣으면 참고문헌에도 자동으로 들어간다.
// 한 번에 다 쓰지 않고 개요(planDraft) → 부분 하나씩(draftPart)으로 나눠 부른다. 순서는 화면(chapter-drafter)이 맡는다.

/** 개요를 짤 때 보여 줄 자료 수 (자료가 주된 근거인 절 / 연구 설계가 주된 근거인 절) · 자료마다 앞부분 글자 수 */
const PLAN_SOURCES = 40;
const PLAN_SOURCES_DESIGN = 12;
const PLAN_EXCERPT = 500;
/** 부분 하나를 쓸 때 보여 줄 자료 수와 앞부분 글자 수 */
const PART_SOURCES = 8;
const PART_MIN_SOURCES = 4;
const PART_EXCERPT = 2500;
/** 부분 하나의 글자 수 */
const PART_CHARS = 1000;
/** 앞에서 쓴 글은 뒤쪽 이만큼만 넘김 */
const BEFORE_CHARS = 5000;
/** 앞 장들의 원고를 근거로 넘길 때의 글자 수 (결론은 전체를 정리하므로 넉넉히) */
const EARLIER_CHARS: Record<EvidenceMode, number> = { intro: 3000, design: 6000, method: 6000, conclusion: 28_000, literature: 0 };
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
  const mode = evidenceMode(items, item);
  const all = await getSources();
  // 앱 기록의 숫자는 연구 방법 장과 ‘범위·방법’ 절에만 필요
  const needFacts = mode === "method" || (mode === "design" && /범위|방법/.test(item.title));
  const facts = needFacts ? collectionFacts(projectId, all, await getReviews(projectId).catch(() => [])) : "";
  const earlier = EARLIER_CHARS[mode] ? earlierText(doc?.body ?? "", item, items, EARLIER_CHARS[mode]) : "";
  return { basis, outline, items, index, item, top, kind: doc?.plan?.kind, mode, facts, earlier, guide: GUIDE[mode], adopted: adoptedFor(all, outline, items, item) };
}

const GUIDE: Record<EvidenceMode, string> = {
  intro: "",
  design: `- 주된 근거는 D(연구 목적·연구 문제·나의 관점·목차)와 M 이다. 연구 목적과 연구 문제를 분명히 밝히고, 그것이 왜 필요한지와 논문이 어떻게 이어지는지를 풀어 쓴다.
- 연구 문제가 D 에 적혀 있으면 뜻을 바꾸지 않고 모두 쓴다.
- 시장·소비자·선행연구에 대한 사실을 말할 때만 S 를 근거로 쓴다. 꼭 S 를 쓰지 않아도 된다.
- F 가 있으면 자료의 범위와 방법은 F 의 숫자로 설명한다.`,
  method: `- 주된 근거는 F(앱이 실제로 한 자료 수집·분류·분석의 기록)와 D 이다. 이미 한 일이므로 과거형("~하였다")으로 쓴다.
- 이 절 제목에 맞는 F 의 내용을 골라 숫자를 정확히 옮긴다. 어느 묶음(전체 자료·채택 자료)의 숫자인지 늘 밝힌다.
- F 와 D 에 없는 절차·숫자·검증 결과·제품은 했다고 쓰지 않는다. 논문에 꼭 필요하면 무엇이 필요한지 쓰고 "[보완 필요]"를 붙인다.
- 내용분석 같은 방법의 정의나 선행연구를 말할 때만 S 를 쓴다.`,
  conclusion: `- 주된 근거는 M(앞에서 쓴 원고)과 D 이다. 앞 장에서 밝힌 내용을 연구 문제에 답하는 순서로 정리하고 나의 관점과 연결해 뜻을 풀이한다.
- M 에 없는 결과를 새로 만들지 않는다. 앞 장이 아직 비어 있으면 쓸 수 있는 논의만 쓰고, 결과가 들어갈 자리는 "[보완 필요]"로 둔다.
- 새로운 바깥 사실을 말할 때만 S 를 쓴다.`,
  literature: `- 주된 근거는 S 이다. 이 절에 딱 맞는 자료가 적으면 가까운 자료에서 이 절에 쓸 수 있는 내용을 찾아 쓰고, 그 자료가 실제로 다룬 대상(나라·제품·조사 대상)을 밝힌다.
- 한국과 중국 가운데 한쪽 자료만 있으면 있는 쪽을 쓰고, 없는 쪽은 짐작하지 말고 무엇이 필요한지 적은 뒤 "[보완 필요]"를 붙인다.
- D 는 본 연구의 시각과 연결하는 문장에만 쓴다.`,
};

/** 채택 자료 전체를 이 절에 맞는 순서로: 이 절로 배정된 것 → 제목·토픽·키워드가 이 절과 맞는 것 → 같은 장 → 관련도 높은 순 */
function adoptedFor(all: Source[], outline: string[], items: OutlineItem[], item: OutlineItem) {
  const near = (s: Source) => {
    const t = matchTopic(topicOf(s), outline);
    if (t === item.raw) return 100;
    return items.some((i) => i.raw === t && i.chapter === item.chapter) ? 3 : 0;
  };
  const rank = new Map<string, number>();
  const list = all.filter(isAdopted);
  for (const s of list) rank.set(s.id, near(s) + matchScore(item, s) * 2 + (s.classification?.relevance ?? 0));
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
  const { basis, item, top, kind, mode, facts, earlier, guide, adopted } = await load(projectId, chapter);
  // 도입은 한두 문단이라 개요가 필요 없음
  if (item.role === "intro")
    return { ok: true, target: item.target, parts: [{ section: "", heading: "", plan: "짧은 도입", sourceIds: [], target: item.target }], costUsd: 0 };
  const { inputs, find } = await toInputs(adopted.slice(0, mode === "literature" ? PLAN_SOURCES : PLAN_SOURCES_DESIGN), PLAN_EXCERPT);
  const whole = item.role === "chapter";
  const count = Math.min(whole ? 24 : 8, Math.max(2, Math.round(item.target / PART_CHARS)));
  const { draft, usage } = await planSection({
    section: chapter,
    chapter: top,
    research: basis,
    sources: inputs,
    guide,
    earlier,
    facts,
    count,
    target: item.target,
    whole,
    allowHeadings: whole || item.level === 2,
    kind,
    ...opts,
  });
  const parts = draft.parts.filter((p) => p.plan.trim()).slice(0, count);
  if (!parts.length) throw new Error("AI가 개요를 비워서 보냈어요.");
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
  const { basis, items, index, item, top, mode, facts, earlier, guide, adopted } = await load(projectId, chapter);
  const part = input.plan[input.index];
  if (!part) throw new Error("개요에서 이 부분을 찾지 못했어요. 처음부터 다시 받아 주세요.");
  const isIntro = mode === "intro";
  const before = stripMarks(input.before);

  let find: (keys: string[]) => Source[] = () => [];
  let paragraphs: { sentences: { text: string; sources: string[] }[] }[];
  let costUsd: number;
  const common = { section: chapter, chapter: top, research: basis, guide, earlier, facts, ...opts };
  if (isIntro) {
    const r = await writeIntro({ ...common, sources: [], children: childrenOf(items, index), target: item.target });
    paragraphs = r.draft.paragraphs;
    costUsd = r.usage.costUsd;
  } else {
    // 개요에서 고른 자료를 쓰고, 자료가 주된 근거인 절에서 너무 적으면 앞순위 자료로 채움
    const chosen = adopted.filter((s) => part.sourceIds.includes(s.id)).slice(0, PART_SOURCES);
    for (const s of adopted) {
      if (mode !== "literature" || chosen.length >= PART_MIN_SOURCES) break;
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
  const known = [basisText(basis), earlier, facts, before].join("\n");
  const has: Record<string, boolean> = { D: true, M: !!(earlier || before), F: !!facts };
  const sentence = (text: string, keys: string[]) => {
    // 근거가 없는 문장은 모두 [보완 필요] (AI 가 붙인 [확인 필요]도 같은 표시로).
    // 연구 설계·앞 원고·앱 기록이 근거인 문장은 각주 없이 두되, 그 안에 없는 숫자가 있으면 표시한다.
    // 도입의 안내 문장은 근거 번호가 없어도 되고, 숫자만 확인한다
    let t = text.trim().replaceAll("[확인 필요]", NEED_CHECK);
    const srcs = find(keys);
    const inner = isIntro || keys.some((k) => has[k.trim().toUpperCase()]);
    if (!srcs.length && !t.includes(NEED_CHECK) && !(inner && numbersKnown(t, known))) t = `${t} ${NEED_CHECK}`;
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
