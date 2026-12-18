// ‘나의 관점’ 세 칸 (2026-12-18): ① 이 연구를 하는 이유 ② 나의 주장(가설) ③ 이 논문에서 꼭 보여 주고 싶은 것
// 저장은 예전처럼 글 한 덩어리(ProjectResearch.perspective)로 — 칸마다 "① 이름: 내용" 줄로 이어 붙인다.
// 그래서 저장 자리(로컬 data/project-research.json · 온라인 documents.doc.research)와 AI 프롬프트는 그대로 쓴다.
// 예전에 한 칸으로 적은 관점은 ② 나의 주장 칸으로 읽는다 (지우지 않음).
import { MIN_PERSPECTIVE } from "./validate";

export type PerspectiveParts = { why: string; claim: string; show: string };
export type PerspectiveKey = keyof PerspectiveParts;

export const PERSPECTIVE_PARTS: { key: PerspectiveKey; mark: string; label: string; placeholder: string }[] = [
  { key: "why", mark: "①", label: "이 연구를 하는 이유", placeholder: "예: 수면 건강식품 시장이 두 나라에서 빠르게 커지는데, 소비자가 무엇을 기대하는지 비교한 연구가 드물다." },
  { key: "claim", mark: "②", label: "나의 주장(가설)", placeholder: "예: 두 나라 소비자가 중시하는 가치는 다를 것이고, 그 차이는 ○○에서 온다고 본다." },
  { key: "show", mark: "③", label: "이 논문에서 꼭 보여 주고 싶은 것", placeholder: "예: 같은 제품이라도 나라마다 기대하는 가치가 다르다는 것을 후기와 선행연구로 보여 주고 싶다." },
];

/** 세 칸을 합쳐 이만큼은 적어야 집필을 시작할 수 있음 (lib/validate 와 같은 값) */
export { MIN_PERSPECTIVE };

export const PERSPECTIVE_EXAMPLE =
  "한국 소비자는 수면 건강식품을 ○○ 가치로, 중국 소비자는 ○○ 가치로 소비할 것이라고 본다. 그 이유는 ○○이다.";

export const emptyParts = (): PerspectiveParts => ({ why: "", claim: "", show: "" });

const len = (s: string) => Array.from(s.trim()).length;

/** 세 칸 글자 수 합 (앞뒤 빈칸 빼고) */
export const partsLength = (p: PerspectiveParts) => len(p.why) + len(p.claim) + len(p.show);

/** 세 칸 → 저장할 글 한 덩어리 (빈 칸은 뺌) */
export function composePerspective(p: PerspectiveParts) {
  return PERSPECTIVE_PARTS.filter((x) => p[x.key].trim())
    .map((x) => `${x.mark} ${x.label}: ${p[x.key].trim()}`)
    .join("\n\n");
}

/** 저장된 글 → 세 칸. "① 이름:" 표시가 없는 예전 관점은 통째로 ② 나의 주장 칸에 */
export function parsePerspective(text?: string | null): PerspectiveParts {
  const t = (text ?? "").trim();
  const out = emptyParts();
  if (!t) return out;
  const re = new RegExp(`^(${PERSPECTIVE_PARTS.map((x) => `${x.mark} ${x.label.replace(/[()]/g, "\\$&")}:`).join("|")})`, "m");
  if (!re.test(t)) return { ...out, claim: t };
  let cur: PerspectiveKey | null = null;
  const lines: Record<PerspectiveKey, string[]> = { why: [], claim: [], show: [] };
  for (const line of t.split("\n")) {
    const hit = PERSPECTIVE_PARTS.find((x) => line.startsWith(`${x.mark} ${x.label}:`));
    if (hit) {
      cur = hit.key;
      lines[cur].push(line.slice(`${hit.mark} ${hit.label}:`.length).trimStart());
    } else if (cur) lines[cur].push(line);
    else lines.claim.push(line);
  }
  for (const x of PERSPECTIVE_PARTS) out[x.key] = lines[x.key].join("\n").trim();
  return out;
}

/** 저장된 관점의 글자 수 (칸 이름 빼고) — 서버가 50자 검사에 씀 */
export const perspectiveLength = (text?: string | null) => partsLength(parsePerspective(text));

/** 집필을 시작해도 되나: 세 칸 합쳐 50자 이상 (④ 챕터 집필·⑤ 통합 집필 팝업 기준) */
export const perspectiveReady = (text?: string | null) => perspectiveLength(text) >= MIN_PERSPECTIVE;

/** 대시보드 한 줄: 주장 → 이유 → 보여 줄 것 중 먼저 있는 것 */
export function perspectiveLine(text?: string | null) {
  const p = parsePerspective(text);
  return (p.claim || p.why || p.show).replace(/\s+/g, " ").trim();
}
