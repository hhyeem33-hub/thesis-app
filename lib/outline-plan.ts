import { countChars } from "./bib";
import { pageCharsOf, TARGET_PAGES } from "./writing";
import type { DocPlan } from "./types";

// 목차 한 줄 한 줄("Ⅱ. 이론적 배경" · "2.1. 웰니스…" · "2.4.1. 한국의…")을 절 단위로 읽어
// 목표 글자 수를 나누고, 원고에서 그 절 자리를 찾아 그 자리에만 글을 넣는다. (화면·서버 공용)

export type OutlineItem = {
  /** 연구 설정 목차에 적힌 그대로 (번호 포함) */
  raw: string;
  /** 번호를 뗀 제목 (원고에는 번호 없이 들어가고, 출력할 때 번호가 붙음) */
  title: string;
  /** 1 = 장(#), 2 = 절(##), 3 = 목(###) */
  level: 1 | 2 | 3;
  /** 몇 번째 장인지 (0부터) */
  chapter: number;
  /**
   * intro = 아래에 절·목이 있는 제목 줄 → 짧은 도입 1~2문단
   * section = 실제로 글을 쓰는 절
   * chapter = 아래 절이 목차에 없는 장 → 장 전체를 씀
   */
  role: "intro" | "section" | "chapter";
  /** 목표 글자 수 */
  target: number;
};

/** 도입(제목 줄만 있는 항목)의 목표 글자 수 */
export const INTRO_CHARS = 400;

const NUMBER_RE = /^(?:제\s*\d+\s*[장절]\s*\.?|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]+\s*\.?|[IVX]+\s*\.|\d+\.(?:\d+\.?)*)\s*/;

export const stripNumber = (t: string) => t.trim().replace(/^#{1,3}\s+/, "").replace(NUMBER_RE, "").trim() || t.trim();

function levelOf(raw: string): 1 | 2 | 3 {
  const t = raw.trim();
  const hash = t.match(/^(#{1,3})\s/);
  if (hash) return hash[1].length as 1 | 2 | 3;
  if (/^제\s*\d+\s*절/.test(t)) return 2;
  const n = t.match(/^\d+(?:\.\d+)*/)?.[0].split(".").length ?? 1;
  return Math.min(3, n) as 1 | 2 | 3;
}

/** 목차 → 항목마다 역할과 목표 글자 수 (장 목표 − 도입 분량 = 절들이 똑같이 나눔) */
export function outlineItems(outline: string[], plan?: DocPlan): OutlineItem[] {
  let chapter = -1;
  const base = outline.map((raw) => {
    const level = levelOf(raw);
    if (level === 1 || chapter < 0) chapter++;
    return { raw, title: stripNumber(raw), level, chapter };
  });
  const roles = base.map((it, i): OutlineItem["role"] => {
    const next = base[i + 1];
    if (next && next.chapter === it.chapter && next.level > it.level) return "intro";
    return it.level === 1 ? "chapter" : "section";
  });
  const chapters = Math.max(1, chapter + 1);
  const fallback = Math.round(((plan?.pages || TARGET_PAGES) * pageCharsOf(plan?.kind)) / chapters);
  return base.map((it, i) => {
    const goal = plan?.targets[it.chapter] || fallback;
    if (roles[i] === "intro") return { ...it, role: roles[i], target: INTRO_CHARS };
    const mine = base.map((b, k) => ({ b, role: roles[k] })).filter((x) => x.b.chapter === it.chapter);
    const intros = mine.filter((x) => x.role === "intro").length;
    const writes = Math.max(1, mine.length - intros);
    return { ...it, role: roles[i], target: Math.max(600, Math.round((goal - intros * INTRO_CHARS) / writes / 10) * 10) };
  });
}

// ── 원고에서 그 절 자리 찾기 ─────────────────────────────────────────────────────

const norm = (t: string) => stripNumber(t).replace(/[\s\p{P}\p{S}]/gu, "").toLowerCase();
type Head = { line: number; level: number; title: string };

const headsOf = (lines: string[]): Head[] =>
  lines.flatMap((l, line) => {
    const m = l.match(/^(#{1,3})\s+(\S.*)$/);
    return m ? [{ line, level: m[1].length, title: m[2].trim() }] : [];
  });

/** 그 줄부터 같은 단계(또는 더 큰 단계) 제목 앞까지 */
const endOf = (heads: Head[], h: Head, total: number) => heads.find((x) => x.line > h.line && x.level <= h.level)?.line ?? total;

function locate(lines: string[], items: OutlineItem[], index: number): { chapter?: Head; parent?: Head; head?: Head; heads: Head[] } {
  const heads = headsOf(lines);
  const it = items[index];
  const tops = heads.filter((h) => h.level === 1);
  const top = items.find((x) => x.chapter === it.chapter && x.level === 1);
  // 장: 제목이 같은 것 → 없으면 장 수가 같을 때만 같은 순서의 장 (제목만 조금 다른 경우)
  const chapters = new Set(items.map((x) => x.chapter)).size;
  const chapter = (top && tops.find((h) => norm(h.title) === norm(top.title))) || (tops.length === chapters ? tops[it.chapter] : undefined);
  if (it.level === 1) return { chapter, head: chapter, heads };
  if (!chapter) return { heads };
  const within = (from: Head) => heads.filter((h) => h.line > from.line && h.line < endOf(heads, from, lines.length));
  if (it.level === 2) return { chapter, head: within(chapter).find((h) => h.level === 2 && norm(h.title) === norm(it.title)), heads };
  const up = items.slice(0, index).findLast((x) => x.chapter === it.chapter && x.level === 2);
  const parent = up && within(chapter).find((h) => h.level === 2 && norm(h.title) === norm(up.title));
  return { chapter, parent, head: within(parent ?? chapter).find((h) => h.level === 3 && norm(h.title) === norm(it.title)), heads };
}

/** 그 절의 글이 차지하는 줄 [제목 다음 줄, 끝). 도입이면 아래 절·목 제목 앞까지만 */
function ownRange(lines: string[], heads: Head[], head: Head, role: OutlineItem["role"]): [number, number] {
  const end = role === "intro" ? (heads.find((x) => x.line > head.line)?.line ?? lines.length) : endOf(heads, head, lines.length);
  return [head.line + 1, end];
}

export type SectionState = {
  /** 원고에 그 제목이 있는지 */
  exists: boolean;
  /** 지금 그 절에 있는 글 (도입이면 도입 글만) */
  text: string;
  chars: number;
  /** 그 안의 소제목 수 · 표가 있는지 (바꾸기 전에 알려 줌) */
  subheads: number;
  hasTable: boolean;
};

export function sectionState(body: string, items: OutlineItem[], index: number): SectionState {
  const lines = body.split("\n");
  const { head, heads } = locate(lines, items, index);
  if (!head) return { exists: false, text: "", chars: 0, subheads: 0, hasTable: false };
  const [from, to] = ownRange(lines, heads, head, items[index].role);
  const own = lines.slice(from, to);
  const text = own.join("\n").trim();
  return { exists: true, text, chars: countChars(text), subheads: headsOf(own).length, hasTable: own.some((l) => l.startsWith("|")) };
}

const join = (...parts: string[]) => parts.map((p) => p.replace(/^\n+|\s+$/g, "")).filter(Boolean).join("\n\n");

/**
 * 초안 글을 그 절 자리에만 넣는다. 다른 절의 글은 한 글자도 바꾸지 않는다.
 * 제목이 원고에 있으면 그 절의 글만 바꾸고, 없으면 목차 순서에 맞는 자리에 제목과 함께 새로 넣는다.
 */
export function placeSection(body: string, items: OutlineItem[], index: number, text: string): string {
  const lines = body.split("\n");
  const it = items[index];
  const { chapter, parent, head, heads } = locate(lines, items, index);
  if (head) {
    const [from, to] = ownRange(lines, heads, head, it.role);
    return join(lines.slice(0, from).join("\n"), text, lines.slice(to).join("\n"));
  }
  const block = `${"#".repeat(it.level)} ${it.title}\n\n${text}`;
  const at = (line: number, what: string) => join(lines.slice(0, line).join("\n"), what, lines.slice(line).join("\n"));
  // 뒤에 올 항목 중 원고에 이미 있는 첫 제목 앞에 넣는다
  const nextIn = (same: (x: OutlineItem) => boolean) => {
    for (let i = index + 1; i < items.length; i++) {
      if (!same(items[i])) continue;
      const h = locate(lines, items, i).head;
      if (h) return h.line;
    }
    return -1;
  };
  if (it.level === 1 || !chapter) {
    const top = items.find((x) => x.chapter === it.chapter && x.level === 1);
    const next = nextIn((x) => x.level === 1 && x.chapter > it.chapter);
    const up = it.level === 3 ? items.slice(0, index).findLast((x) => x.chapter === it.chapter && x.level === 2) : undefined;
    const what = join(it.level > 1 && top ? `# ${top.title}` : "", up ? `## ${up.title}` : "", block);
    return at(next < 0 ? lines.length : next, what);
  }
  if (it.level === 3 && !parent) {
    const up = items.slice(0, index).findLast((x) => x.chapter === it.chapter && x.level === 2);
    const next = nextIn((x) => x.chapter === it.chapter && x.level === 2);
    return at(next < 0 ? endOf(heads, chapter, lines.length) : next, up ? `## ${up.title}\n\n${block}` : block);
  }
  const box = it.level === 3 && parent ? parent : chapter;
  const boxEnd = endOf(heads, box, lines.length);
  const next = nextIn((x) => x.chapter === it.chapter && x.level === it.level);
  return at(next < 0 || next > boxEnd ? boxEnd : next, block);
}
