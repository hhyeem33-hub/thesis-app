import { cut } from "./safe-text";
import { createHash } from "crypto";
import { basisText, tidyParagraph, translateQuotes, writeAbstract, writeMethod, type ChapterSourceInput } from "./ai";
import { countChars, dropNeed, MARK_RE, NEED, newFootnoteId, footnoteCitation } from "./bib";
import { fixCitations, type CiteChange } from "./cite-fix";
import { citeLabel, dropPages, nameSources } from "./cite-label";
import { getDoc, saveDocWithVersion, saveVersionOnly } from "./documents";
import { numbersKnown } from "./draft-evidence";
import { hasBareChinese, translateWords } from "./draft-korean";
import { stripMarks } from "./draft-parts";
import { nearSame, splitSentences } from "./draft-tidy";
import {
  fromBlocks,
  gapText,
  HEDGED,
  measure,
  methodFacts,
  methodPart,
  needCount,
  places,
  REPEATS_COUNTS,
  soften,
  softenBlock,
  startTidy,
  toBlocks,
  type Gap,
  type MethodPart,
  type TidyTask,
} from "./final-tidy";
import { citesOf } from "./notes";
import { stripNumber } from "./outline-plan";
import { getProjectResearch, researchBasis } from "./research";
import { reviewFacts, reviewSections, type ReviewQuote } from "./review-chapter4";
import { getReviews } from "./reviews";
import { getSourceContents, getSources } from "./sources";
import type { Footnote, Source, ThesisDoc, TidyReport } from "./types";
import { DOC_KIND_LABEL, missingBib, pagesOf } from "./writing";

// ⑤ 최종 정리 (서버): 시작 → 할 일 하나씩(AI) → 초록 → 마무리(저장). 순서는 화면(final-tidy.tsx)이 맡는다.
// 시작할 때 지금 원고를 히스토리에 저장하고, 마무리 전에는 원고를 바꾸지 않는다.
// 각주는 있던 것을 모두 그대로 두고 새 각주만 더한다. 자료·채택 결정은 읽기만 한다.

type CallOpts = { signal?: AbortSignal; noThinking?: boolean };
export type StartReply = {
  ok: true;
  base: string;
  versionId: string;
  before: TidyReport["before"];
  blocks: string[];
  /** 새로 만든 각주만 */
  added: Footnote[];
  tasks: TidyTask[];
  changes: CiteChange[];
  groups: TidyReport["groups"];
  notes: string[];
};
export type TaskReply = {
  ok: true;
  costUsd: number;
  /** 바꿔 끼울 문단 */
  text?: string;
  added?: Footnote[];
  gaps?: Gap[];
  subjects?: number;
  softened?: number;
  deleted?: number;
  /** 후기 번역: 자리 표시 → 문장 */
  quotes?: Record<string, string>;
};
export type FinishInput = {
  base: string;
  versionId: string;
  blocks: string[];
  added: Footnote[];
  gaps: Gap[];
  changes: CiteChange[];
  notes: string[];
  counts: { subjects: number; softened: number; deleted: number };
  abstract: string;
  keywords: string;
};

const hashOf = (doc: ThesisDoc) => createHash("sha1").update(JSON.stringify([doc.body, doc.footnotes, doc.abstract ?? "", doc.keywords ?? ""])).digest("hex");
const statOf = (doc: Pick<ThesisDoc, "body" | "abstract" | "plan">) => {
  const m = measure(doc.body);
  return { need: m.need + needCount(doc.abstract ?? ""), chars: m.chars, pages: pagesOf(m.chars, doc.plan?.kind) };
};

export async function beginTidy(projectId: string): Promise<StartReply | { ok: false; error: string }> {
  const [doc, sources, reviews] = await Promise.all([getDoc(projectId), getSources(), getReviews(projectId)]);
  if (!doc || countChars(doc.body) < 300) return { ok: false, error: "정리할 원고가 아직 없어요. ④ 챕터 집필에서 원고를 먼저 써 주세요." };
  const version = await saveVersionOnly(doc, "최종 정리 전 원고");
  const cited = fixCitations(toBlocks(doc.body), doc.footnotes, sources);
  const review = reviewSections(reviews);
  const r = startTidy({ projectId, blocks: cited.blocks, footnotes: doc.footnotes, sources, reviews, review: review.sections });
  const old = new Set(doc.footnotes.map((f) => f.id));
  return {
    ok: true,
    base: hashOf(doc),
    versionId: version.id,
    before: statOf(doc),
    blocks: r.blocks,
    added: r.footnotes.filter((f) => !old.has(f.id)),
    tasks: r.tasks,
    changes: cited.changes,
    groups: review.groups,
    notes: [...r.notes, ...cited.unknown.map((u) => `서지 정보에서 찾지 못해 그대로 둔 저자 표기: ${u}`)],
  };
}

/** 문장이 논문에 그대로 들어가도 되는지 */
const clean = (t: string, names: string[]) => /[다요]\.$/.test(t) && !t.includes("[보완") && !t.includes("[확인") && !/\bS\d+\b/.test(t) && !hasBareChinese(t, names);

async function paragraph(projectId: string, t: Extract<TidyTask, { kind: "para" }>, opts: CallOpts): Promise<TaskReply> {
  const [all, reviews] = await Promise.all([getSources(), getReviews(projectId)]);
  const picked = t.sourceIds.map((id) => all.find((s) => s.id === id)).filter((s): s is Source => !!s);
  const contents = await getSourceContents(picked.map((s) => s.id));
  const inputs = picked.map(
    (s, i): ChapterSourceInput => ({ key: `S${i + 1}`, label: citeLabel(s).label, title: s.title, meta: "", summary: s.classification?.summary ?? "", excerpt: cut(contents.get(s.id) ?? "", 1800), topic: "", analysis: "" })
  );
  const names = all.map((s) => citeLabel(s).name);
  const sentences = splitSentences(t.text);
  const bare = sentences.map((s) => dropNeed(stripMarks(s.text)).trim());
  const facts = /^4\D|^분석 결과/.test(t.section) || /후기|평가|소비자/.test(t.text) ? reviewFacts(reviewSections(reviews).sections) : "";
  const { draft, usage } = await tidyParagraph({ section: t.section, prev: stripMarks(t.prev), sentences: bare, flagged: t.flagged, subject: t.subject, sources: inputs, reviews: facts }, opts);
  const evidence = [t.section, t.prev, t.text, facts, ...inputs.map((s) => `${s.label} ${s.title} ${s.summary} ${s.excerpt}`)].join("\n");
  const polish = (v: string) => translateWords(dropPages(nameSources(dropNeed(v), (k) => picked[Number(k.replace(/\D/g, "")) - 1]).text), names).replace(MARK_RE, "").replace(/\s+/g, " ").trim();

  const gaps: Gap[] = [];
  const added: Footnote[] = [];
  let softened = 0;
  let deleted = 0;
  let subjects = 0;
  const out: (string | null)[] = sentences.map((s) => s.text);
  for (const n of t.flagged) {
    const s = sentences[n];
    if (!s) continue;
    const marked = s.text.includes(NEED);
    if (marked) gaps.push({ section: t.section, text: gapText(s.text) });
    const a = draft.sentences.find((x) => x.n === n + 1);
    // 각주가 달린 문장은 지우지 않음
    if (a?.action === "delete" && !s.marks.length && out.filter((x) => x !== null).length > 1) {
      out[n] = null;
      deleted++;
      continue;
    }
    const v = a?.action === "soften" ? polish(a.text) : "";
    const good = v && clean(v, names) && numbersKnown(v, evidence) && splitSentences(v).length <= 2 && v.length < bare[n].length * 2 + 60;
    const marks = [...s.text.matchAll(MARK_RE)].map((m) => m[0]).join("");
    if (good) {
      out[n] = marked && !HEDGED.test(v) ? soften(v) + marks : v + marks;
      softened++;
    } else if (marked) {
      out[n] = soften(s.text);
      softened++;
    } else if (!opts.noThinking) throw new Error("고친 문장이 근거와 맞지 않아 다시 받을게요.");
  }
  if (t.subject && draft.missing) {
    const from = picked[Number(draft.source.replace(/\D/g, "")) - 1];
    let v = polish(draft.first);
    const good = clean(v, names) && splitSentences(v).length === 1 && numbersKnown(v, evidence) && (!from || v.includes(citeLabel(from).name)) && (from || !/\(\d{4}/.test(v)) && !bare.some((b) => nearSame(b, v)) && v.length > 15;
    let source: Source | undefined = from;
    if (!good) {
      if (!opts.noThinking) throw new Error("보충한 첫 문장이 근거와 맞지 않아 다시 받을게요.");
      source = picked[0];
      v = source ? `이와 관련하여 ${citeLabel(source).label}의 논의를 살펴볼 필요가 있다.` : "";
    }
    if (v) {
      const id = newFootnoteId();
      if (source) added.push({ id, text: footnoteCitation(source).slice(0, 1500), sourceId: source.id });
      out.unshift(v + (source ? `[^${id}]` : ""));
      subjects = 1;
    }
  }
  return { ok: true, costUsd: usage.costUsd, text: out.filter((x): x is string => !!x).join(" "), added, gaps, softened, deleted, subjects };
}

const METHOD_CHARS = 1200;
async function method(projectId: string, key: MethodPart["key"], opts: CallOpts): Promise<TaskReply> {
  const part = methodPart(key);
  if (!part) throw new Error("다시 쓸 소절을 찾지 못했어요.");
  const [reviews, research] = await Promise.all([getReviews(projectId), researchBasis(projectId)]);
  const facts = methodFacts(key, reviews);
  const keys = ["scope", "product", "items", "coding", "process", "compare"] as const;
  const { draft, usage } = await writeMethod(
    { section: "연구 방법", heading: part.heading, plan: part.plan, others: keys.filter((k) => k !== key).map((k) => methodPart(k)!.heading), facts, research, target: METHOD_CHARS },
    opts
  );
  const evidence = `${facts.join("\n")}\n${basisText(research)}`;
  const seen: string[] = [];
  const paras = draft.paragraphs
    .map((p) =>
      p.sentences
        .map((s) => translateWords(dropNeed(s.text)).replace(MARK_RE, "").replace(/\s+/g, " ").trim())
        .filter((s) => {
          const ok = clean(s, []) && !REPEATS_COUNTS.test(s) && !/검색어|신뢰도\s*(검증|계수|분석)|카파|코더/.test(s) && numbersKnown(s, evidence) && !seen.some((x) => nearSame(x, s));
          if (ok) seen.push(s);
          return ok;
        })
        .join(" ")
    )
    .filter(Boolean);
  const text = paras.join("\n\n");
  if (countChars(text) < (opts.noThinking ? 350 : 600)) throw new Error("이 소절이 너무 짧게 와서 다시 받을게요.");
  return { ok: true, costUsd: usage.costUsd, text };
}

async function quotes(items: ReviewQuote[], opts: CallOpts): Promise<TaskReply> {
  const { draft, usage } = await translateQuotes(items, opts);
  const out: Record<string, string> = {};
  if (draft.translations.length === items.length)
    items.forEach((q, i) => {
      const ko = translateWords(draft.translations[i]).replace(/[“”"]/g, "").replace(/\s+/g, " ").trim().replace(/[.。\s]+$/, "");
      if (/[가-힣]/.test(ko) && !/[㐀-鿿\[\]]/.test(ko) && ko.length >= q.quote.length * 0.6 && ko.length < q.quote.length * 5 + 20 && numbersKnown(ko, `${q.quote} ${q.translation}`)) out[q.token] = q.sentence.replace("{ko}", ko);
    });
  if (Object.keys(out).length < items.length && !opts.noThinking) throw new Error("후기 번역이 덜 와서 다시 받을게요.");
  return { ok: true, costUsd: usage.costUsd, quotes: out };
}

export async function runTask(projectId: string, t: TidyTask, opts: CallOpts): Promise<TaskReply> {
  if (t.kind === "para") return paragraph(projectId, t, opts);
  if (t.kind === "method") return method(projectId, t.part, opts);
  return quotes(t.quotes, opts);
}

export async function tidyAbstract(projectId: string, blocks: string[], opts: CallOpts): Promise<{ ok: true; abstract: string; keywords: string }> {
  const [doc, research] = await Promise.all([getDoc(projectId), getProjectResearch(projectId)]);
  const body = settle(blocks, []).blocks.join("\n\n");
  const r = await writeAbstract({ title: doc?.title ?? "", kind: DOC_KIND_LABEL[doc?.plan?.kind ?? "thesis"], body, perspective: research.perspective, ...opts });
  const paras = r.abstract
    .split(/\n+/)
    .map((p) =>
      splitSentences(translateWords(dropNeed(p)).replace(/\[확인 필요\]/g, "").trim())
        .map((s) => s.text.trim())
        .filter((s) => /다\.$/.test(s) && numbersKnown(s, body) && !hasBareChinese(s))
        .join(" ")
    )
    .filter(Boolean);
  // 한 쪽(약 1,500자)을 넘으면 뒤에서부터 문장을 뺌
  let abstract = paras.join("\n\n");
  while (countChars(abstract) > 1450) {
    const last = splitSentences(paras.at(-1)!);
    if (last.length > 1) paras[paras.length - 1] = last.slice(0, -1).map((s) => s.text).join(" ");
    else paras.pop();
    abstract = paras.join("\n\n");
  }
  const flat = body.replace(/\s+/g, "");
  const words = [...new Set(r.keywords.map((k) => dropNeed(k).trim()).filter(Boolean))];
  const keywords = [...words.filter((k) => flat.includes(k.replace(/\s+/g, ""))), ...words.filter((k) => !flat.includes(k.replace(/\s+/g, "")))].slice(0, 5);
  if (countChars(abstract) < 500 || keywords.length < 5) throw new Error("초록이 너무 짧게 와서 다시 받을게요.");
  return { ok: true, abstract, keywords: keywords.join(", ") };
}

/** 못 받은 자리는 규칙으로 채우고, 남은 [보완 필요] 는 보완 목록으로 */
function settle(blocks: string[], reviews: Parameters<typeof methodFacts>[1]) {
  const where = places(blocks);
  const gaps: Gap[] = [];
  const out = blocks
    .map((b, i) => {
      const slot = b.match(/^⟦M:(\w+)⟧$/)?.[1];
      let text = slot && methodPart(slot) ? (reviews.length ? methodFacts(slot as MethodPart["key"], reviews).join(" ") : "") : b;
      text = text.replace(/\s*⟦[^⟧]*⟧/g, "").trim();
      const r = softenBlock(text, where[i].section || where[i].top);
      gaps.push(...r.gaps);
      return r.text;
    })
    .filter(Boolean);
  return { blocks: out, gaps };
}

export async function finishTidy(projectId: string, input: FinishInput): Promise<{ ok: true; report: TidyReport } | { ok: false; error: string }> {
  const [doc, sources, reviews, research] = await Promise.all([getDoc(projectId), getSources(), getReviews(projectId), researchBasis(projectId)]);
  if (!doc) return { ok: false, error: "원고를 찾을 수 없어요." };
  // 저장은 됐는데 답만 못 받은 경우
  if (doc.finalTidy?.beforeVersion === input.versionId) return { ok: true, report: doc.finalTidy };
  if (hashOf(doc) !== input.base) return { ok: false, error: "정리하는 동안 원고가 바뀌었어요. 바뀐 원고를 덮어쓰지 않으려고 멈췄어요. ‘처음부터 다시’를 눌러 주세요." };

  const done = settle(input.blocks, reviews);
  const have = new Set(doc.footnotes.map((f) => f.id));
  const joined = fromBlocks(done.blocks);
  const marks = new Set([...joined.matchAll(MARK_RE)].map((m) => m[1]));
  const known = new Set(sources.map((s) => s.id));
  const added = input.added.filter((f) => !have.has(f.id) && marks.has(f.id) && (!f.sourceId || known.has(f.sourceId)));
  const footnotes = [...doc.footnotes, ...added];
  const noted = new Set(footnotes.map((f) => f.id));
  const again = fixCitations(toBlocks(joined), footnotes, sources);
  const body = fromBlocks(again.blocks).replace(MARK_RE, (m, id: string) => (noted.has(id) || !input.added.some((f) => f.id === id) ? m : ""));
  if (countChars(body) < countChars(doc.body) * 0.6) return { ok: false, error: "정리한 원고가 너무 짧아져서 저장하지 않았어요. ‘처음부터 다시’를 눌러 주세요." };

  // 보완 목록: 절마다 (목차 이름이 있으면 그 이름으로 → 장별 집필 화면에도 보임)
  const norm = (t: string) => stripNumber(t).replace(/\s+/g, "");
  const nameOf = (section: string) => {
    const parts = section.split(" > ").reverse();
    for (const p of parts) {
      const hit = research.outline.find((o) => norm(o) === norm(p));
      if (hit) return hit.trim();
    }
    return (section.split(" > ")[1] ?? section).slice(0, 200) || "본문";
  };
  const gaps: Record<string, string[]> = { ...doc.gaps };
  const moved = [...input.gaps, ...done.gaps];
  for (const g of moved) {
    const k = nameOf(g.section);
    if (!gaps[k]?.includes(g.text)) gaps[k] = [...(gaps[k] ?? []), g.text];
  }
  const cited = new Set(footnotes.filter((f) => body.includes(`[^${f.id}]`)).flatMap((f) => citesOf(f).map((c) => c.sourceId)));
  const lack = sources.filter((s) => cited.has(s.id)).flatMap((s) => (missingBib(s).length ? [`${citeLabel(s).label} 「${s.title.slice(0, 60)}」 — ${missingBib(s).join("·")} 없음`] : []));
  if (lack.length) gaps["참고문헌 서지 정보"] = lack;
  else delete gaps["참고문헌 서지 정보"];

  const count = new Map<string, TidyReport["changes"][number]>();
  const changes = [...input.changes, ...again.changes];
  for (const c of changes) {
    const k = `${c.from}→${c.to}`;
    count.set(k, { ...c, count: (count.get(k)?.count ?? 0) + 1 });
  }
  const abstract = dropNeed(input.abstract || doc.abstract || "");
  const report: TidyReport = {
    at: new Date().toISOString(),
    beforeVersion: input.versionId,
    before: statOf(doc),
    after: statOf({ body, abstract, plan: doc.plan }),
    authors: changes.length,
    ...input.counts,
    softened: input.counts.softened + done.gaps.length,
    moved: moved.length,
    changes: [...count.values()].sort((a, b) => b.count - a.count).slice(0, 200),
    groups: reviewSections(reviews).groups,
    notes: input.notes.slice(0, 40),
  };
  await saveDocWithVersion({ ...doc, body, footnotes, abstract, keywords: input.keywords || doc.keywords, gaps, finalTidy: report }, "최종 정리");
  return { ok: true, report };
}
