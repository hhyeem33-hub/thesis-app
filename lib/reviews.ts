import { createHash } from "crypto";
import { getState, setState } from "./app-state";
import type { ReviewAiCoding } from "./ai";
import { COUNTRIES, REVIEW_COLUMNS } from "./review-template";
import { emptyCoding, quoteInText, VALUE_AREAS, type Review, type ReviewCoding, type ReviewStore } from "./review-types";

// 소비자 후기 저장 (프로젝트마다): 작은 저장소 app_state 의 'reviews:<프로젝트 id>'
// 내 컴퓨터는 data/app-state.json, 온라인은 슈파베이스 app_state 표 (사람마다 따로)

const key = (projectId: string) => `reviews:${projectId}`;
export const MAX_REVIEWS = 2000;

export async function getReviews(projectId: string): Promise<Review[]> {
  return (await getState<ReviewStore>(key(projectId)))?.items ?? [];
}

export async function saveReviews(projectId: string, items: Review[]) {
  await setState(key(projectId), { items } satisfies ReviewStore);
}

/** 같은 후기 = 국가·플랫폼·원문(띄어쓰기 무시)이 같음 */
const reviewId = (country: string, platform: string, text: string) =>
  createHash("sha1").update(`${country}|${platform}|${text.replace(/\s+/g, "")}`).digest("hex").slice(0, 16);

const dateText = (v: unknown) => {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const s = String(v ?? "").trim();
  return s.replace(/^(\d{4})[./](\d{1,2})[./](\d{1,2}).*$/, (_, y, m, d) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`);
};

/** 수집양식 엑셀(첫 시트) → 후기들. 머리글 이름으로 칸을 찾는다 (순서가 바뀌어도 됨) */
export async function parseReviewSheet(bytes: Buffer): Promise<{ rows: Omit<Review, "status">[]; skipped: number }> {
  const { readSheet } = await import("read-excel-file/node");
  const sheet = (await readSheet(bytes)) as unknown[][];
  if (!sheet.length) throw new Error("빈 엑셀이에요.");
  const head = sheet[0].map((h) => String(h ?? "").replace(/\s+/g, ""));
  const at = (name: string) => head.indexOf(name.replace(/\s+/g, ""));
  const idx = Object.fromEntries(REVIEW_COLUMNS.map((c) => [c, at(c)])) as Record<(typeof REVIEW_COLUMNS)[number], number>;
  if (idx["후기 원문"] < 0) throw new Error("‘후기 원문’ 칸을 찾지 못했어요. 앱에서 내려받은 소비자후기_수집양식.xlsx 를 써 주세요.");
  const get = (r: unknown[], c: (typeof REVIEW_COLUMNS)[number]) => (idx[c] >= 0 ? r[idx[c]] : "");
  const rows: Omit<Review, "status">[] = [];
  let skipped = 0;
  for (const r of sheet.slice(1)) {
    const text = String(get(r, "후기 원문") ?? "").trim();
    if (!text) {
      if (r.some((c) => String(c ?? "").trim())) skipped++;
      continue;
    }
    const country = String(get(r, "국가") ?? "").trim();
    const platform = String(get(r, "플랫폼") ?? "").trim().slice(0, 30);
    const rating = Number(String(get(r, "별점") ?? "").trim());
    const verified = String(get(r, "구매인증") ?? "").trim();
    rows.push({
      id: reviewId(country, platform, text),
      no: String(get(r, "번호") ?? "").trim().slice(0, 20),
      country: (COUNTRIES as readonly string[]).includes(country) ? (country as Review["country"]) : /[一-鿿]{4,}/.test(text) && !/[가-힣]/.test(text) ? "중국" : "",
      platform,
      product: String(get(r, "제품명") ?? "").trim().slice(0, 200),
      productType: String(get(r, "제품 유형(성분)") ?? "").trim().slice(0, 100),
      postedAt: dateText(get(r, "게시일")).slice(0, 20),
      rating: rating >= 1 && rating <= 5 ? Math.round(rating * 10) / 10 : null,
      verified: verified === "예" || verified === "아니오" ? verified : "",
      text: text.slice(0, 5000),
      collectedAt: dateText(get(r, "수집일")).slice(0, 20),
    });
  }
  return { rows, skipped };
}

/** AI 답변 → 분류. 후기 원문에서 찾을 수 없는 근거 문장은 버리고(그 분류도 버림) 개수만 센다 */
export function verifyCoding(ai: ReviewAiCoding, text: string): ReviewCoding & { droppedQuotes: number } {
  let dropped = 0;
  const keep = (c: { label: string; quote: string }) => {
    const label = c.label.trim().slice(0, 40);
    const quote = c.quote.trim();
    if (!label) return { label: "", quote: "" };
    if (!quoteInText(quote, text)) {
      dropped++;
      return { label: "", quote: "" };
    }
    return { label, quote };
  };
  const exp = keep(ai.experience);
  const values = ai.values.filter((v) => {
    const ok = (VALUE_AREAS as readonly string[]).includes(v.area) && quoteInText(v.quote, text);
    if (!ok) dropped++;
    return ok;
  });
  return {
    motive: keep(ai.motive),
    criteria: keep(ai.criteria),
    info: keep(ai.info),
    experience: { ...exp, sentiment: exp.label && ai.experience.sentiment !== "없음" ? ai.experience.sentiment : "" },
    // 같은 영역은 하나만
    values: values.filter((v, i) => values.findIndex((x) => x.area === v.area) === i).map((v) => ({ area: v.area, quote: v.quote.trim() })),
    ad: { suspect: !!ai.ad.suspect, reason: ai.ad.suspect ? ai.ad.reason.trim().slice(0, 200) : "" },
    droppedQuotes: dropped,
  };
}

/** 화면에서 고친 분류를 정리 (모르는 영역·빈 근거는 버림) */
export function cleanCoding(c: unknown): ReviewCoding {
  const base = emptyCoding();
  if (!c || typeof c !== "object") return base;
  const o = c as Partial<ReviewCoding>;
  const coded = (x: unknown) => {
    const v = (x ?? {}) as { label?: unknown; quote?: unknown };
    return { label: String(v.label ?? "").trim().slice(0, 40), quote: String(v.quote ?? "").trim().slice(0, 1000) };
  };
  const exp = coded(o.experience);
  const sentiment = String((o.experience as { sentiment?: unknown })?.sentiment ?? "");
  return {
    motive: coded(o.motive),
    criteria: coded(o.criteria),
    info: coded(o.info),
    experience: { ...exp, sentiment: ["만족", "불만족", "혼합"].includes(sentiment) ? (sentiment as "만족") : "" },
    values: (Array.isArray(o.values) ? o.values : [])
      .map((v) => ({ area: String(v?.area ?? ""), quote: String(v?.quote ?? "").trim().slice(0, 1000) }))
      .filter((v, i, all) => (VALUE_AREAS as readonly string[]).includes(v.area) && all.findIndex((x) => x.area === v.area) === i) as ReviewCoding["values"],
    ad: { suspect: !!o.ad?.suspect, reason: String(o.ad?.reason ?? "").slice(0, 200) },
  };
}

/** 원고 본문의 넷째 장(Ⅳ장) 끝에 글을 넣는다. 장이 4개보다 적으면 맨 끝에 새 장을 만든다 */
export function insertIntoChapter4(body: string, block: string, newChapterTitle: string): { body: string; chapter: string } {
  const lines = body.split("\n");
  const heads = lines.map((l, i) => (/^#\s+\S/.test(l) ? i : -1)).filter((i) => i >= 0);
  if (heads.length >= 4) {
    const start = heads[3];
    const end = heads[4] ?? lines.length;
    const before = lines.slice(0, end).join("\n").replace(/\s+$/, "");
    const after = lines.slice(end).join("\n");
    return { body: `${before}\n\n${block}${after ? `\n\n${after}` : "\n"}`, chapter: lines[start].replace(/^#\s+/, "").trim() };
  }
  const trimmed = body.replace(/\s+$/, "");
  return { body: `${trimmed ? `${trimmed}\n\n` : ""}# ${newChapterTitle}\n\n${block}\n`, chapter: newChapterTitle };
}
