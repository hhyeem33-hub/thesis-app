import { citesOf } from "./notes";
import { stripMarks } from "./draft-parts";
import { splitSentences } from "./draft-tidy";
import { sectionState, type OutlineItem } from "./outline-plan";
import type { Footnote } from "./types";

// 절마다의 담당 범위와, 앞 절에서 이미 쓴 내용 (순수 함수 — 원고를 읽기만 함)

/** 제목에 들어 있는 말 → 그 절이 맡는 내용. 위에서부터 처음 맞는 것 */
const SCOPES: [RegExp, string][] = [
  [/선행\s*연구/, "기존 연구의 흐름과 한계, 본 연구의 분석 관점"],
  [/논의/, "결과가 뜻하는 바에 대한 종합 해석"],
  [/시장|제도/, "시장 규모·유통 현황과 법·제도·인증·표시 규제"],
  [/제품\s*특성/, "실제 제품의 유형·성분·가격·표시의 비교"],
  [/구매\s*동기|선택\s*기준/, "왜 사고 무엇을 보고 고르는지"],
  [/정보\s*탐색|신뢰/, "어디에서 정보를 얻고 무엇을 믿는지"],
  [/이용\s*경험|소비자\s*평가/, "써 본 뒤의 만족·불만과 재구매"],
  [/가치\s*지향/, "소비에 나타난 웰니스 가치의 비교와 해석"],
  [/슬리포노믹스|수면\s*관리/, "수면 관리의 뜻, 슬리포노믹스의 개념과 등장 배경"],
  [/건강식품.*(개념|소비\s*특성)/, "수면 건강식품의 정의·분류·제품 사례와 소비 특성"],
  [/웰니스.*개념/, "웰니스와 웰니스 소비의 정의·구성 차원·이론적 흐름 (시장 규모·제도·제품 사례는 맡지 않음)"],
  [/배경|필요성/, "연구가 필요한 사회적 배경과 문제 제기"],
  [/연구\s*목적|연구\s*문제/, "연구 목적과 연구 문제"],
  [/범위/, "연구의 대상·기간·자료 범위와 방법의 개요"],
  [/자료\s*수집|연구\s*대상/, "연구 대상과 자료를 모은 과정"],
  [/선정\s*기준/, "분석 대상을 고른 기준"],
  [/분석\s*항목|내용\s*분석/, "분석 항목의 정의와 분류 기준"],
  [/분석\s*절차/, "자료를 분석한 순서"],
  [/결과\s*요약/, "앞 장에서 나온 결과의 요약 (새 해석은 다음 절로)"],
  [/의의|시사점/, "학문적·실무적 의의와 시사점"],
  [/한계|제언/, "연구의 한계와 후속 연구 제언"],
];

function scopeOf(item: OutlineItem): string {
  if (item.role === "intro") return "아래 절들을 안내하는 짧은 도입";
  const base = SCOPES.find(([re]) => re.test(item.title))?.[1] ?? "제목 그대로";
  if (/^한국의/.test(item.title)) return `${base} — 한국만`;
  if (/^중국의/.test(item.title)) return `${base} — 중국만`;
  if (/비교$/.test(item.title) && !base.includes("비교")) return `${base}를 한국과 중국 사이에 견줌 (나라별 설명을 되풀이하지 않음)`;
  return base;
}

/** 목차 전체와 절마다의 담당 범위 + 이 절의 범위만 쓰라는 지시 */
export function scopeText(items: OutlineItem[], index: number): string {
  return `${items.map((i, k) => `${"  ".repeat(i.level - 1)}- ${i.raw}: ${scopeOf(i)}${k === index ? "  ← 지금 쓰는 절" : ""}`).join("\n")}
지금 쓰는 ‘${items[index].raw}’의 범위만 쓴다. 다른 절이 맡은 내용은 쓰지 말 것.
- 자료에 다른 절이 맡은 내용(예: 시장 규모, 법·제도, 제품 사례, 소비자 조사 결과)이 있어도, 그 절에서 다루도록 여기서는 쓰지 않는다.
- 이어 가는 데 꼭 필요하면 한 구절로만 언급하고, 수치나 사례를 풀어 쓰지 않는다. “자세한 내용은 다음 절에서 다룬다” 같은 안내 문장은 쓰지 않는다.`;
}

/** 아직 원고에 넣지 않은 초안 (화면이 보내 줌) */
export type PendingDraft = { chapter: string; body: string; footnotes: Pick<Footnote, "id" | "sourceId">[] };
export type Told = { where: string; text: string; sourceIds: string[]; lead: boolean };

/** 목차에서 이 절보다 앞에 있는 절들의 문장. 넣지 않은 새 초안이 있으면 원고의 옛글 대신 그것을 본다 */
export function toldBefore(doc: { body: string; footnotes: Footnote[] } | null, items: OutlineItem[], index: number, pending: PendingDraft[]): Told[] {
  const out: Told[] = [];
  for (let i = 0; i < index; i++) {
    const draft = pending.find((d) => d.chapter === items[i].raw);
    const body = draft?.body ?? (doc ? sectionState(doc.body, items, i).text : "");
    const source = new Map((draft?.footnotes ?? doc?.footnotes ?? []).map((f) => [f.id, citesOf(f as Footnote).map((c) => c.sourceId)]));
    for (const s of splitSentences(body)) {
      const sourceIds = [...new Set(s.marks.flatMap((id) => source.get(id) ?? []))];
      out.push({ where: items[i].raw, text: stripMarks(s.text).replace(/\s*\[보완 필요\]/g, "").trim(), sourceIds, lead: s.first });
    }
  }
  return out;
}

const cut = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);

/** 앞 절에서 이미 쓴 내용: 자료마다 쓴 문장 + 문단 첫 문장 (가까운 절부터 budget 글자 안에서) */
export function toldText(told: Told[], sources: { id: string; label: string }[], budget = 5000): string {
  const byId = sources.flatMap((s) => {
    const mine = told.filter((t) => t.sourceIds.includes(s.id));
    return mine.length ? [`- ${s.label}: ${mine.slice(0, 5).map((t) => `(${t.where.split(" ")[0]}) ${cut(t.text, 120)}`).join(" / ")}`] : [];
  });
  const leads: string[] = [];
  let left = budget;
  for (const t of told.filter((x) => x.lead).reverse()) {
    const row = `- (${t.where.split(" ")[0]}) ${cut(t.text, 120)}`;
    if ((left -= row.length) < 0) break;
    leads.unshift(row);
  }
  return [byId.length ? `이번 자료로 앞 절에서 이미 쓴 내용:\n${byId.join("\n")}` : "", leads.length ? `앞 절들의 문단 요지:\n${leads.join("\n")}` : ""].filter(Boolean).join("\n\n");
}
