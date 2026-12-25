import { cut } from "./safe-text";
import { basisText, findRepeats, matchTopic, planSection, toKorean, writeIntro, writePart, type ChapterSourceInput } from "./ai";
import { countChars, footnoteCitation, MARK_RE, newFootnoteId } from "./bib";
import { citeLabel, dropPages, isAcademic, nameSources } from "./cite-label";
import { getDoc } from "./documents";
import { collectionFacts, earlierText, evidenceMode, matchScore, numbersKnown, type EvidenceMode } from "./draft-evidence";
import { stripMarks, type DraftPart, type PartReply, type PlanPart, type PlanReply, type TidyReply } from "./draft-parts";
import { hasBareChinese, translateWords, wholeSentences } from "./draft-korean";
import { scopeText, toldBefore, toldText, type PendingDraft } from "./draft-scope";
import { nearSame } from "./draft-tidy";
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
/** 자료가 주된 근거인 절에 배정할 서로 다른 자료 수 (절 전체 / 부분마다 최소·최대) */
const SECTION_SOURCES = 8;
const PART_MIN_SOURCES = 3;
const PART_SOURCES = 5;
const PART_EXCERPT = 2500;
/** 부분 하나의 글자 수 */
const PART_CHARS = 1000;
/** 앞부분은 모두 넘긴다 (장 전체를 쓸 때만 이 길이에서 앞쪽을 자름) */
const BEFORE_CHARS = 20_000;
/** 앞 장들의 원고를 근거로 넘길 때의 글자 수 (결론은 전체를 정리하므로 넉넉히) */
const EARLIER_CHARS: Record<EvidenceMode, number> = { intro: 3000, design: 6000, method: 6000, conclusion: 28_000, literature: 0 };
/** 남은 중국어를 옮기는 짧은 호출의 시간 제한 */
const KOREAN_MS = 25_000;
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

/**
 * 논문 글이 아니라 자료 상태를 설명하는 작업 메모인지 ("S2는 초록만 확인되어 [보완 필요]로 둔다").
 * AI 가 지시를 어기고 본문에 쓰면 보완 목록으로 옮긴다
 */
const MEMO = [
  /(초록|본문|원문|앞부분|전문)[^.]{0,15}(만|일부)[^.]{0,20}(확인|제공|제시|수록|주어|공개)/,
  /보완\s*필요\]?\s*(으로|로)\s*(둔|남|표시|처리)/,
  /(제공된|주어진|배정된|채택)\s*자료[^.]{0,25}(확인되지|확인할 수 없|확인하기 어|알 수 없|판단하기 어)/,
  /(근거|채택|관련|해당|직접적인)\s*자료(가|는|도)?\s*(부족|없|충분하지|제한적)/,
  /추가\s*(자료|확인|보완)[^.]{0,15}필요/,
];
const isMemo = (t: string) => MEMO.some((re) => re.test(t));

const topicOf = (s: Source) => s.classification?.decision?.finalTopic || s.classification?.topic || "";

async function load(projectId: string, chapter: string, pending: PendingDraft[]) {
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
  // 결론은 앞 내용을 정리하는 장이고 도입은 안내만 하므로 ‘이미 쓴 내용’을 막지 않는다
  const told = mode === "intro" || mode === "conclusion" ? [] : toldBefore(doc, items, index, pending);
  const usedBefore = new Set(told.flatMap((t) => t.sourceIds));
  const adopted = adoptedFor(all, outline, items, item, usedBefore);
  return { basis, outline, items, index, item, top, kind: doc?.plan?.kind, mode, facts, earlier, guide: GUIDE[mode], adopted, scope: scopeText(items, index), told };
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

/** 채택 자료 전체를 이 절에 맞는 순서로. 배정·제목/토픽/키워드 일치·관련도를 더하고, 학위논문·학술지논문을 신문·보고서보다 앞세운다 */
function adoptedFor(all: Source[], outline: string[], items: OutlineItem[], item: OutlineItem, usedBefore: Set<string>) {
  const near = (s: Source) => {
    const t = matchTopic(topicOf(s), outline);
    if (t === item.raw) return 12;
    return items.some((i) => i.raw === t && i.chapter === item.chapter) ? 3 : 0;
  };
  const rank = new Map<string, number>();
  const list = all.filter(isAdopted);
  for (const s of list) rank.set(s.id, near(s) + matchScore(item, s) * 2 + (s.classification?.relevance ?? 0) + (isAcademic(s) ? 10 : 0) - (usedBefore.has(s.id) ? 4 : 0)); // 앞 절에서 쓴 자료는 조금 뒤로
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
      label: citeLabel(s).label,
      title: s.title,
      meta: meta(s),
      summary: c?.summary ?? "",
      excerpt: cut(contents.get(s.id) ?? "", excerpt),
      topic: topicOf(s),
      analysis: [keywords.length ? `키워드 ${keywords.join(", ")}` : "", c?.reason ? `관련 이유 ${c.reason}` : "", c?.decision?.note ? `연구자 메모 ${c.decision.note}` : ""]
        .filter(Boolean)
        .join(" / "),
    };
  });
  const find = (keys: string[]) => [...new Set(keys.map((k) => k.trim().toUpperCase()))].map((k) => byKey.get(k)).filter((s): s is Source => !!s);
  return { inputs, find, byKey: (k: string) => byKey.get(k) };
}

type CallOpts = { signal?: AbortSignal; noThinking?: boolean };
const labels = (list: Source[]) => list.map((s) => ({ id: s.id, label: citeLabel(s).label }));

/** ① 개요 받기. chapter = 목차에 적힌 그대로 */
export async function planDraft(projectId: string, chapter: string, pending: PendingDraft[], opts: CallOpts): Promise<PlanReply> {
  const { basis, item, top, kind, mode, facts, earlier, guide, adopted, scope, told } = await load(projectId, chapter, pending);
  // 도입은 한두 문단이라 개요가 필요 없음
  if (item.role === "intro")
    return { ok: true, target: item.target, parts: [{ section: "", heading: "", plan: "짧은 도입", sourceIds: [], target: item.target }], costUsd: 0 };
  const pool = adopted.slice(0, mode === "literature" ? PLAN_SOURCES : PLAN_SOURCES_DESIGN);
  const { inputs, find, byKey } = await toInputs(pool, PLAN_EXCERPT);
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
    scope,
    told: toldText(told, labels(pool)),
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
  // 한 자료는 한 부분에만. AI 가 고른 것부터 넣고, 모자라면 그 부분의 소주제에 맞는 자료로 채운다
  const taken = new Set<string>();
  const assigned = parts.map((p) => {
    const mine = find(p.sources).filter((s) => !taken.has(s.id)).slice(0, PART_SOURCES);
    mine.forEach((s) => taken.add(s.id));
    return mine;
  });
  if (mode === "literature") {
    const min = Math.min(PART_SOURCES, Math.max(PART_MIN_SOURCES, Math.ceil(SECTION_SOURCES / parts.length)));
    for (let round = 1; round <= min; round++)
      assigned.forEach((mine, i) => {
        if (mine.length >= round) return;
        const about = { ...item, title: `${parts[i].section} ${parts[i].heading} ${parts[i].plan}` };
        // pool 은 이미 이 절에 맞는 순서 → 앞순위일수록 조금 더
        const next = pool
          .map((s, k) => ({ s, score: matchScore(about, s) * 2 + (isAcademic(s) ? 6 : 0) - k * 0.5 }))
          .filter((x) => !taken.has(x.s.id))
          .sort((a, b) => b.score - a.score)[0]?.s;
        if (!next) return;
        mine.push(next);
        taken.add(next.id);
      });
  }
  const clean = (t: string) => translateWords(nameSources(t, byKey).text);
  return {
    ok: true,
    target: item.target,
    costUsd: usage.costUsd,
    parts: parts.map((p, i) => ({
      section: whole ? clean(p.section) : "",
      heading: whole || item.level === 2 ? clean(p.heading) : "",
      plan: clean(p.plan),
      sourceIds: assigned[i].map((s) => s.id),
      target: each,
    })),
  };
}

/** ② 개요의 한 부분 쓰기. before = 앞 부분들의 글 */
export async function draftPart(
  projectId: string,
  chapter: string,
  input: { plan: PlanPart[]; index: number; before: string; pending: PendingDraft[] },
  opts: CallOpts
): Promise<PartReply> {
  const { basis, items, index, item, top, mode, facts, earlier, guide, adopted, scope, told } = await load(projectId, chapter, input.pending);
  const part = input.plan[input.index];
  if (!part) throw new Error("개요에서 이 부분을 찾지 못했어요. 처음부터 다시 받아 주세요.");
  const isIntro = mode === "intro";
  const before = stripMarks(input.before);

  let find: (keys: string[]) => Source[] = () => [];
  let byKey: (key: string) => Source | undefined = () => undefined;
  let notes: string[];
  let paragraphs: { sentences: { text: string; sources: string[] }[] }[];
  let costUsd: number;
  const common = { section: chapter, chapter: top, research: basis, guide, earlier, facts, scope, told: "", ...opts };
  if (isIntro) {
    const r = await writeIntro({ ...common, sources: [], children: childrenOf(items, index), target: item.target });
    paragraphs = r.draft.paragraphs;
    notes = r.draft.notes;
    costUsd = r.usage.costUsd;
  } else {
    // 개요에서 이 부분에 배정한 자료만 (부분마다 다름)
    const chosen = adopted.filter((s) => part.sourceIds.includes(s.id)).slice(0, PART_SOURCES);
    const earlierIds = new Set(input.plan.slice(0, input.index).flatMap((p) => p.sourceIds));
    const shown = adopted.filter((s) => earlierIds.has(s.id)).map((s) => citeLabel(s).label);
    const src = await toInputs(chosen, PART_EXCERPT);
    find = src.find;
    byKey = src.byKey;
    // 앞 부분이 짧거나 길었으면 남은 부분이 나눠서 맞춤
    const left = item.target - countChars(before);
    const target = Math.min(1400, Math.max(600, Math.round(left / (input.plan.length - input.index) / 10) * 10));
    const r = await writePart({ ...common, sources: src.inputs, plan: input.plan, index: input.index, target, before: before.slice(-BEFORE_CHARS), shown, told: toldText(told, labels(chosen)) });
    paragraphs = r.draft.paragraphs;
    notes = r.draft.notes;
    costUsd = r.usage.costUsd;
  }

  // 문장마다 근거 자료를 각주로 (자료가 여럿이면 각주도 여럿 → 참고문헌에 모두 들어감)
  const out: DraftPart = { body: "", footnotes: [] as Footnote[], used: [], needCheck: 0 };
  const list = new Set(notes.map((t) => nameSources(t, byKey).text).filter(Boolean));
  const known = [basisText(basis), earlier, facts, before].join("\n");
  const has: Record<string, boolean> = { D: true, M: !!(earlier || before), F: !!facts };
  // 중국 저자 이름은 원어 그대로 둘 수 있음
  const names = adopted.map((s) => citeLabel(s).name);
  let repeated = 0;
  const sentence = (raw: string, keys: string[]) => {
    // 본문에 남은 자료 번호(S1)는 저자(연도)로, 확인할 수 없는 쪽수는 뺀다
    const named = nameSources(raw, byKey);
    const marked = /\[(보완|확인) 필요\]/.test(named.text);
    const text = translateWords(dropPages(named.text).replace(/\s*\[(보완|확인) 필요\]/g, "").trim(), names);
    if (!text) return null;
    if (isMemo(named.text)) {
      list.add(named.text.replace(/\[((?:보완|확인) 필요)\]/g, "$1"));
      return null;
    }
    // 앞 절에 거의 같은 문장이 이미 있으면 다시 쓰지 않는다
    if (told.some((t) => nearSame(t.text, text))) {
      repeated++;
      return null;
    }
    const srcs = find([...keys, ...named.keys]);
    // 연구 설계·앞 원고·앱 기록이 근거인 문장은 각주 없이 두되, 그 안에 없는 숫자가 있으면 표시한다.
    // 도입의 안내 문장은 근거 번호가 없어도 되고, 숫자만 확인한다
    const inner = isIntro || keys.some((k) => has[k.trim().toUpperCase()]);
    const need = marked || (!srcs.length && !(inner && numbersKnown(text, known)));
    if (need) list.add(`근거 확인: “${text.length > 70 ? `${text.slice(0, 70)}…` : text}”`);
    let marks = "";
    for (const s of srcs) {
      const id = newFootnoteId();
      out.footnotes.push({ id, text: footnoteCitation(s), sourceId: s.id });
      if (!out.used.includes(s.title)) {
        out.used.push(s.title);
        const c = citeLabel(s);
        if (c.missing.length) list.add(`서지 채우기: ${s.title} — ${c.missing.join("·")}`);
      }
      marks += `[^${id}]`;
    }
    return { text, need, marks };
  };
  if (!paragraphs.some((p) => p.sentences.some((s) => s.text.trim()))) throw new Error("AI가 빈 글을 보냈어요.");
  const written = paragraphs.map((p) => {
    // AI 가 한 문장을 쪼개 보냈거나 앞 문장 조각("등 …")으로 시작하면 완전한 문장으로 맞춘다
    const whole = wholeSentences(p.sentences.map((s) => ({ ...s, text: s.text })));
    whole.dropped.forEach((t) => list.add(`끊긴 문장을 뺐어요: “${t.length > 70 ? `${t.slice(0, 70)}…` : t}”`));
    return whole.sentences.map((s) => sentence(s.text, s.sources)).filter((s) => s !== null);
  });

  // 사전에 없는 중국어가 남았으면 그 문장만 한 번 더 옮긴다. 못 옮기면 글은 두고 보완 목록에 알림
  let section = part.section;
  let heading = part.heading;
  const left = written.flat().filter((s) => hasBareChinese(s.text, names));
  const titles = [section, heading].filter((t) => hasBareChinese(t, names));
  if (left.length || titles.length) {
    const from = [...titles, ...left.map((s) => s.text)];
    const signal = AbortSignal.any([AbortSignal.timeout(KOREAN_MS), ...(opts.signal ? [opts.signal] : [])]);
    const r = await toKorean(from, { signal, noThinking: true }).catch(() => null);
    costUsd += r?.usage.costUsd ?? 0;
    const years = (t: string) => (t.match(/[^\s(]+\(\d{4}\)/g) ?? []).join("|");
    const to = from.map((t, i) => {
      const k = r?.draft.sentences.length === from.length ? r.draft.sentences[i].replace(/^\d+\.\s/, "").trim() : "";
      // 숫자·저자 표기가 달라졌거나 중국어가 그대로면 받지 않음
      if (k && !hasBareChinese(k, names) && numbersKnown(k, t) && numbersKnown(t, k) && years(k) === years(t)) return k;
      list.add(`중국어를 한국어로 옮겨 주세요: “${t.length > 70 ? `${t.slice(0, 70)}…` : t}”`);
      return t;
    });
    titles.forEach((t, i) => {
      if (section === t) section = to[i];
      if (heading === t) heading = to[i];
    });
    left.forEach((s, i) => (s.text = to[titles.length + i]));
  }

  // 옮긴 뒤에 앞 절의 문장과 같아졌는지 한 번 더 확인
  const fresh = written.map((p) => p.filter((s) => !(left.includes(s) && told.some((t) => nearSame(t.text, s.text)) && ++repeated)));
  if (repeated) list.add(`앞 절에 이미 있는 문장 ${repeated}개를 뺐어요.`);
  const live = new Set(fresh.flat().flatMap((s) => [...s.marks.matchAll(MARK_RE)].map((m) => m[1])));
  out.footnotes = out.footnotes.filter((f) => live.has(f.id));
  out.used = out.used.filter((t) => out.footnotes.some((f) => f.text.includes(t)));

  const text = fresh
    // 근거 없는 문장이 이어지면 표시는 마지막에 한 번만 (문장마다의 내용은 보완 목록에)
    .map((p) => p.map((s, i) => `${s.text}${s.need && !p[i + 1]?.need ? ` ${NEED_CHECK}` : ""}${s.marks}`).join(" "))
    .filter(Boolean);
  if (!text.length) text.push(NEED_CHECK);
  out.needCheck = text.join("").split(NEED_CHECK).length - 1;
  out.notes = [...list];
  out.body = [section && `## ${section}`, heading && `### ${heading}`, ...text].filter(Boolean).join("\n\n");
  return { ok: true, costUsd, ...out };
}

/** ③ 절 전체에서 말만 바꿔 되풀이한 문장 찾기 */
export async function tidyDraft(sentences: string[], opts: CallOpts): Promise<TidyReply> {
  const { draft, usage } = await findRepeats(sentences, opts);
  const ok = (i: number) => Number.isInteger(i) && i >= 0 && i < sentences.length;
  const groups = draft.groups
    .filter((g) => ok(g.keep))
    .map((g) => {
      const drop = g.drop.filter((i) => ok(i) && i !== g.keep);
      const origin = [g.keep, ...drop].map((i) => sentences[i]).join(" ");
      const merged = nameSources(g.merged, () => undefined).text;
      // 합친 문장에 원래 없던 숫자가 있거나 더 길어졌으면 쓰지 않고 먼저 나온 문장을 그대로 둔다
      return { keep: g.keep, drop, merged: merged && !hasBareChinese(merged) && /[.?!]$/.test(merged) && numbersKnown(merged, origin) && merged.length <= origin.length ? merged : "" };
    })
    .filter((g) => g.drop.length);
  return { ok: true, groups, costUsd: usage.costUsd };
}

/** 도입 제목 바로 아래 단계의 제목들 */
function childrenOf(items: OutlineItem[], index: number) {
  const out: string[] = [];
  for (let i = index + 1; i < items.length && items[i].chapter === items[index].chapter && items[i].level > items[index].level; i++)
    if (items[i].level === items[index].level + 1) out.push(items[i].raw);
  return out;
}
