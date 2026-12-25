import { matchTopic, writeChapter, writeSection, type ChapterSourceInput } from "./ai";
import { countChars, footnoteCitation, newFootnoteId } from "./bib";
import { researchBasis } from "./research";
import { getDoc } from "./documents";
import { outlineItems } from "./outline-plan";
import { getSourceContents, getSources } from "./sources";
import type { Footnote, Source } from "./types";

// 장별 AI 초안: 연구자가 '채택'한 자료만 근거로, 문장마다 근거 자료를 각주([^id])로 단다.
// 각주의 sourceId 덕분에 본문에 넣으면 참고문헌에도 자동으로 들어간다.

/** 한 장에 보낼 채택 자료 수와 자료마다 보낼 글자 수 (비용·정확도 균형) */
const MAX_SOURCES = 24;
/** 학위논문의 이론적 배경·선행연구 장은 자료를 더 많이 (최대 40개) */
const MAX_SOURCES_REVIEW = 40;
const EXCERPT_CHARS = 1500;
/** 절 하나를 길게 쓸 때는 자료 수를 줄이고 자료마다 더 많이 읽힌다 */
const SECTION_SOURCES = 20;
const SECTION_EXCERPT = 2500;
/** 목표의 이 비율보다 짧으면 한 번 이어 쓰기 */
const SHORT = 0.75;
const NEED_CHECK = "[보완 필요]";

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
      /** [확인 필요] 표시 수 */
      needCheck: number;
      costUsd: number;
      tokens: { input: number; output: number };
    }
  | { ok: false; chapter: string; insufficient: true; reason: string; costUsd: number }
  | { ok: false; chapter: string; insufficient?: false; error: string; timeout?: boolean };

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

type Para = { heading: string; sentences: { text: string; sources: string[] }[] };

/** 목차의 한 항목(장·절·목) 초안. chapter = 목차에 적힌 그대로 */
export async function draftChapter(projectId: string, chapter: string, signal?: AbortSignal): Promise<ChapterDraft> {
  const started = Date.now();
  const basis = await researchBasis(projectId);
  const outline = basis.outline.map((o) => o.trim()).filter(Boolean);
  const plan = (await getDoc(projectId).catch(() => null))?.plan;
  const items = outlineItems(outline, plan);
  const index = items.findIndex((i) => i.raw === chapter);
  const item = items[index];
  if (!item) return { ok: false, chapter, error: "연구 설정의 목차에서 이 항목을 찾지 못했어요. 화면을 새로고침해 주세요." };
  const kind = plan?.kind;
  const isIntro = item.role === "intro";

  const byKey = new Map<string, Source>();
  let inputs: ChapterSourceInput[] = [];
  // 도입은 안내 문단이라 자료가 필요 없음
  if (!isIntro) {
    const adopted = (await getSources()).filter(isAdopted);
    if (!adopted.length)
      return { ok: false, chapter, insufficient: true, reason: "채택한 자료가 하나도 없어요. 자료 관리에서 자료를 ‘채택’해 주세요.", costUsd: 0 };
    // 이 절로 배정된 자료 → 같은 장의 다른 절로 배정된 자료 → 나머지, 그 안에서 관련도 높은 순
    const topicOf = (s: Source) => s.classification?.decision?.finalTopic || s.classification?.topic || "";
    const near = (s: Source) => {
      const t = matchTopic(topicOf(s), outline);
      if (t === chapter) return 2;
      return items.some((i) => i.raw === t && i.chapter === item.chapter) ? 1 : 0;
    };
    const review = (kind === "thesis" || kind === "doctor") && /이론|선행|배경|문헌/.test(chapter);
    const [count, excerpt] = review ? [MAX_SOURCES_REVIEW, EXCERPT_CHARS] : item.role === "section" ? [SECTION_SOURCES, SECTION_EXCERPT] : [MAX_SOURCES, EXCERPT_CHARS];
    const picked = [...adopted]
      .sort((a, b) => near(b) - near(a) || (b.classification?.relevance ?? 0) - (a.classification?.relevance ?? 0))
      .slice(0, count);
    // 본문은 고른 자료만 읽는다 (목록에는 본문이 없음)
    const contents = await getSourceContents(picked.map((s) => s.id));
    inputs = picked.map((s, i) => {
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
  }

  // 문장마다 근거 자료를 각주로 (자료가 여럿이면 각주도 여럿 → 참고문헌에 모두 들어감)
  const footnotes: Footnote[] = [];
  const used = new Set<string>();
  let needCheck = 0;
  const sentence = (text: string, keys: string[]) => {
    let t = text.trim();
    const srcs = [...new Set(keys.map((k) => k.trim().toUpperCase()))].map((k) => byKey.get(k)).filter((s): s is Source => !!s);
    // 근거 자료가 없는 문장은 모두 [보완 필요] (AI 가 붙인 [확인 필요]도 같은 표시로).
    // 도입의 안내 문장은 근거가 필요 없으니, 숫자가 든 문장만 표시한다
    t = t.replaceAll("[확인 필요]", NEED_CHECK);
    if (!srcs.length && !t.includes(NEED_CHECK) && (!isIntro || /\d/.test(t))) t = `${t.replace(/\s+$/, "")} ${NEED_CHECK}`;
    if (t.includes(NEED_CHECK)) needCheck++;
    for (const s of srcs) {
      const id = newFootnoteId();
      footnotes.push({ id, text: footnoteCitation(s), sourceId: s.id });
      used.add(s.title);
      t += `[^${id}]`;
    }
    return t;
  };
  const allowHeadings = item.role === "chapter" || (item.role === "section" && item.level === 2);
  const paragraphs = (list: Para[]) =>
    list
      .filter((p) => p.sentences.some((s) => s.text.trim()))
      .flatMap((p) => [...(allowHeadings && p.heading?.trim() ? [`### ${p.heading.trim()}`] : []), p.sentences.map((s) => sentence(s.text, s.sources)).join(" ")])
      .join("\n\n");

  const total = { costUsd: 0, input: 0, output: 0 };
  const spend = (u: { costUsd: number; inputTokens: number; outputTokens: number }) => {
    total.costUsd += u.costUsd;
    total.input += u.inputTokens;
    total.output += u.outputTokens;
  };
  const lacking = (reason: string): ChapterDraft => ({ ok: false, chapter, insufficient: true, reason, costUsd: total.costUsd });

  let body = "";
  if (item.role === "chapter") {
    const { draft, usage } = await writeChapter({ chapter, research: basis, sources: inputs, kind, target: item.target, signal });
    spend(usage);
    if (!draft.enough || !draft.sections.length) return lacking(draft.reason.trim() || "이 장과 관련된 채택 자료가 부족해요.");
    body = draft.sections.map((sec) => `## ${sec.title.trim()}\n\n${paragraphs(sec.paragraphs)}`).join("\n\n");
  } else {
    const ask = {
      section: chapter,
      chapter: items.find((i) => i.chapter === item.chapter)?.raw ?? chapter,
      role: item.role,
      children: isIntro ? childrenOf(items, index) : [],
      allowHeadings,
      research: basis,
      sources: inputs,
      signal,
    };
    const { draft, usage } = await writeSection({ ...ask, target: item.target });
    spend(usage);
    body = paragraphs(draft.paragraphs);
    if (!isIntro && !draft.enough) return lacking(draft.reason.trim() || "이 절과 관련된 채택 자료가 부족해요.");
    if (!body) throw new Error("AI가 빈 글을 보냈어요. 다시 시도해 주세요.");
    // 목표보다 많이 짧으면 한 번만 이어 쓴다 (실패하면 처음 받은 글을 그대로 씀)
    const left = item.target - countChars(body);
    if (!isIntro && countChars(body) < item.target * SHORT && Date.now() - started < 120_000) {
      try {
        const more = await writeSection({ ...ask, target: left, already: body.replace(/\[\^[a-z0-9]+\]/g, "") });
        spend(more.usage);
        const extra = more.draft.enough ? paragraphs(more.draft.paragraphs) : "";
        if (extra) body = `${body}\n\n${extra}`;
      } catch {
        // 이어 쓰기는 덤이라 실패해도 처음 글을 돌려준다
      }
    }
  }

  if (!isIntro && !used.size) return lacking("채택 자료에서 이 부분의 근거를 찾지 못했어요.");
  return {
    ok: true,
    chapter,
    body,
    footnotes,
    target: item.target,
    chars: countChars(body),
    used: [...used],
    needCheck,
    costUsd: total.costUsd,
    tokens: { input: total.input, output: total.output },
  };
}

/** 도입 제목 바로 아래 단계의 제목들 */
function childrenOf(items: ReturnType<typeof outlineItems>, index: number) {
  const out: string[] = [];
  for (let i = index + 1; i < items.length && items[i].chapter === items[index].chapter && items[i].level > items[index].level; i++)
    if (items[i].level === items[index].level + 1) out.push(items[i].raw);
  return out;
}
