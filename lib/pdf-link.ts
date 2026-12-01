// 원문 PDF 연결 (교수님 피드백: 파일은 구글 드라이브에만, 앱에는 연결 정보만)
// 화면·서버가 같이 쓰는 순수 함수
import { guessRegion, isMaterialType, MATERIAL_FOLDER, UNSURE_FOLDER } from "./material-type";

/** 자료의 원문 PDF 연결: 드라이브 파일 ID·이름(·내 컴퓨터 경로)만, 파일 자체는 앱에 올리지 않음 */
export type PdfLink = {
  /** 구글 드라이브 파일 ID (있으면 앱 안 미리보기·새 창 열기) */
  driveId?: string;
  /** 파일 이름 */
  name: string;
  /** <내 드라이브>/논문작업실 기준 경로 (내 컴퓨터에서 바로 열 때) */
  path?: string;
  linkedAt: string;
  /** auto = 자동 짝짓기, manual = 내가 고름, download = 다운로드 폴더에서 옮김, web = 웹페이지를 PDF 로 저장 */
  how: "auto" | "manual" | "download" | "web";
};

type BibLike = { authors?: string; year?: string; journal?: string; publisher?: string; kciId?: string; materialType?: string; pdf?: PdfLink; originalPdf?: string } | null | undefined;
export type SourceLike = { id: string; title: string; origin?: string; type?: string; bib?: BibLike; classification?: { decision?: { status?: string | null } } | null };

export const driveViewUrl = (id: string) => `https://drive.google.com/file/d/${id}/view`;
export const drivePreviewUrl = (id: string) => `https://drive.google.com/file/d/${id}/preview`;

/** 원문이 연결돼 있는지 (예전 칸 bib.originalPdf 도 인정) */
export const hasPdf = (s: SourceLike) => !!(s.bib?.pdf?.driveId || s.bib?.pdf?.path || s.bib?.originalPdf);
const excluded = (s: SourceLike) => s.classification?.decision?.status === "excluded";

/** 원문 있음 n / 전체 n (‘제외’ 자료는 세지 않음) */
export function pdfCounts(sources: SourceLike[]) {
  const list = sources.filter((s) => !excluded(s));
  return { have: list.filter(hasPdf).length, total: list.length };
}

// ── 파일 이름 규칙: 연도_저자(기관)_제목.pdf ─────────────────────────────────────
const safe = (t: string, max = 90) =>
  t
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .replace(/[. ]+$/, "") || "제목 없음";
const host = (o = "") => {
  try {
    return new URL(o).hostname.replace(/^www\.|^m\./, "");
  } catch {
    return "";
  }
};

export function pdfFileName(s: SourceLike) {
  const b = s.bib ?? {};
  const authors = (b.authors ?? "").split(/\s*[,，、;]\s*/).filter(Boolean);
  const who = authors.length > 1 ? `${authors[0]} 외` : authors[0] || b.publisher || b.journal || host(s.origin) || "저자미상";
  return `${safe(`${b.year || "연도미상"}_${safe(who, 30)}_${s.title}`)}.pdf`;
}

/** 넣을 드라이브 폴더 (프로젝트 폴더 아래): 자료 유형(+국내·중국), 모르면 99_분류확인필요 */
export function pdfFolder(s: SourceLike) {
  const t = s.bib?.materialType;
  if (!isMaterialType(t)) return UNSURE_FOLDER;
  return t === "학위논문" || t === "학술지논문" ? `${MATERIAL_FOLDER[t]}/${guessRegion({ title: s.title, origin: s.origin ?? "" })}` : MATERIAL_FOLDER[t];
}

// ── 짝짓기 ──────────────────────────────────────────────────────────────────────
export type PdfCandidate = { name: string; path?: string; driveId?: string; /** 첫 쪽 글자 (있으면 제목으로 확인) */ text?: string };

const norm = (t: string) => t.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** 정리 스크립트가 만든 자료 카드("저자_연도_제목.pdf")·목록은 원문이 아님 */
export const isAppCard = (name: string) => /^00_목록/.test(name) || (/^.+_(\d{4}|연도미상)_.+\.(pdf|docx)$/i.test(name) && !/^(\d{4}|연도미상)_/.test(name) && !/_원문\.pdf$/i.test(name));

function score(s: SourceLike, c: PdfCandidate) {
  const name = norm(c.name.replace(/\.pdf$/i, ""));
  const title = norm(s.title);
  const b = s.bib ?? {};
  let p = 0;
  if (c.name === pdfFileName(s)) p += 20; // 규칙대로 지은 이름
  if (b.kciId && name.includes(norm(b.kciId))) p += 12;
  // 짧은 제목(중국어 등)은 제목 전체가 이름에 있을 때만
  if (title.length >= 4 && title.length < 6 && name.includes(title)) p += 9;
  if (title.length >= 6) {
    if (name.includes(title.slice(0, 40))) p += 9;
    else if (name.includes(title.slice(0, 14))) p += 6;
    else if (title.length >= 10 && name.includes(title.slice(0, 8))) p += 3;
    const text = c.text ? norm(c.text) : "";
    if (text && text.includes(title.slice(0, 20))) p += 8;
  }
  if (b.year && c.name.includes(b.year)) p += 1;
  const first = (b.authors ?? "").split(/\s*[,，、;]\s*/)[0]?.trim();
  if (first && first.length >= 2 && norm(c.name).includes(norm(first))) p += 2;
  return p;
}

export type MatchResult<S extends SourceLike, C extends PdfCandidate> = {
  /** 확실한 짝 (자동 연결) */
  sure: { source: S; cand: C; score: number }[];
  /** 헷갈리는 것: 사람이 고름 */
  unsure: { source: S; options: { cand: C; score: number }[] }[];
  /** 짝이 될 만한 PDF 가 없는 자료 */
  none: S[];
  /** 어느 자료와도 짝이 안 된 PDF */
  orphan: C[];
};

/** 자료 ↔ PDF 짝짓기. 확실 = 점수 8 이상이고 2등과 4점 이상 차이 · PDF 하나는 자료 하나에만 */
export function matchPdfs<S extends SourceLike, C extends PdfCandidate>(sources: S[], cands: C[]): MatchResult<S, C> {
  const pairs: { s: S; c: C; p: number }[] = [];
  for (const s of sources) for (const c of cands) {
    const p = score(s, c);
    if (p >= 4) pairs.push({ s, c, p });
  }
  pairs.sort((a, b) => b.p - a.p);
  const usedS = new Set<string>();
  const usedC = new Set<C>();
  const sure: MatchResult<S, C>["sure"] = [];
  for (const { s, c, p } of pairs) {
    if (usedS.has(s.id) || usedC.has(c) || p < 8) continue;
    const rivals = pairs.filter((x) => (x.s.id === s.id && x.c !== c) || (x.c === c && x.s.id !== s.id));
    if (rivals.some((x) => x.p > p - 4)) continue;
    usedS.add(s.id);
    usedC.add(c);
    sure.push({ source: s, cand: c, score: p });
  }
  const unsure: MatchResult<S, C>["unsure"] = [];
  for (const s of sources) {
    if (usedS.has(s.id)) continue;
    const options = pairs.filter((x) => x.s.id === s.id && !usedC.has(x.c)).slice(0, 4).map((x) => ({ cand: x.c, score: x.p }));
    if (options.length) unsure.push({ source: s, options });
  }
  const none = sources.filter((s) => !usedS.has(s.id) && !unsure.some((u) => u.source.id === s.id));
  const orphan = cands.filter((c) => !usedC.has(c) && !unsure.some((u) => u.options.some((o) => o.cand === c)));
  return { sure, unsure, none, orphan };
}

// ── 학술지·학위논문 받을 목록 (인용한 자료 → 채택 → 나머지) ───────────────────────────
export const kciUrl = (id: string) => `https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=${id}`;
export const rissUrl = (title: string) => `https://www.riss.kr/search/Search.do?isDetailSearch=N&searchGubun=true&viewYn=OP&query=${encodeURIComponent(title)}`;

export type DownloadRow = {
  id: string;
  rank: "인용" | "채택" | "나머지";
  title: string;
  who: string;
  year: string;
  type: string;
  folder: string;
  fileName: string;
  kci: string;
  riss: string;
  origin: string;
};

export function downloadList(sources: SourceLike[], citedIds: Set<string>): DownloadRow[] {
  const rankOf = (s: SourceLike) => (citedIds.has(s.id) ? 0 : s.classification?.decision?.status === "adopted" ? 1 : 2);
  return sources
    .filter((s) => !excluded(s) && !hasPdf(s) && (s.bib?.materialType === "학술지논문" || s.bib?.materialType === "학위논문"))
    .sort((a, b) => rankOf(a) - rankOf(b) || (b.bib?.year ?? "").localeCompare(a.bib?.year ?? "") || a.title.localeCompare(b.title, "ko"))
    .map((s) => ({
      id: s.id,
      rank: (["인용", "채택", "나머지"] as const)[rankOf(s)],
      title: s.title,
      who: s.bib?.authors ?? "",
      year: s.bib?.year ?? "",
      type: s.bib?.materialType ?? "",
      folder: pdfFolder(s),
      fileName: pdfFileName(s),
      kci: s.bib?.kciId ? kciUrl(s.bib.kciId) : "",
      riss: rissUrl(s.title),
      origin: /^https?:\/\//.test(s.origin ?? "") ? (s.origin as string) : "",
    }));
}
