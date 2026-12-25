import type { Bib } from "./types";

// 서지의 저자 칸을 인용에 쓰는 이름으로: 기자·직함은 떼고, 저자 칸에 적힌 웹 주소는 매체명으로. (순수 함수, 저장된 서지는 바꾸지 않음)

/** 웹 주소 → 매체명 */
const MEDIA: [RegExp, string][] = [
  [/blog\.naver\.com$/, "네이버 블로그"],
  [/cafe\.naver\.com$/, "네이버 카페"],
  [/tistory\.com$/, "티스토리 블로그"],
  [/(youtube\.com|youtu\.be)$/, "유튜브"],
  [/kati\.net$/, "농식품수출정보"],
  [/dream\.kotra\.or\.kr$/, "KOTRA 해외시장뉴스"],
  [/kita\.net$/, "한국무역협회"],
  [/(^|\.)korea\.kr$/, "대한민국 정책브리핑"],
  [/datalab\.visitkorea\.or\.kr$/, "한국관광 데이터랩"],
  [/designdb\.com$/, "디자인DB"],
  [/news\.kbs\.co\.kr$/, "KBS 뉴스"],
  [/thinkfood\.co\.kr$/, "식품음료신문"],
  [/fnnews\.com$/, "파이낸셜뉴스"],
  [/mkhealth\.co\.kr$/, "매경헬스"],
  [/k-health\.com$/, "헬스경향"],
  [/etoday\.co\.kr$/, "이투데이"],
  [/fashionbiz\.co\.kr$/, "패션비즈"],
  [/(^|\.)mk\.co\.kr$/, "매일경제"],
  [/kormedi\.com$/, "코메디닷컴"],
  [/sphericalinsights\.com$/, "Spherical Insights"],
  [/kfri\.re\.kr$/, "한국식품연구원"],
  [/foodsafetykorea\.go\.kr$/, "식품안전나라"],
  [/mfds\.go\.kr$/, "식품의약품안전처"],
  [/bioin\.or\.kr$/, "바이오인"],
  [/kiwoom\.com$/, "키움증권"],
  [/news\.nate\.com$/, "네이트 뉴스"],
  [/seoulnutri\.co\.kr$/, "서울특별시 식생활종합지원센터"],
  [/nexteconomy\.co\.kr$/, "넥스트이코노미"],
  [/(^|\.)donga\.com$/, "동아일보"],
  [/yakup\.com$/, "약업신문"],
  [/medigatenews\.com$/, "메디게이트뉴스"],
  [/econovill\.com$/, "이코노믹리뷰"],
  [/viva100\.com$/, "브릿지경제"],
  [/dailypop\.kr$/, "데일리팝"],
  [/gycitizen\.com$/, "광양시민신문"],
  [/snakorea\.com$/, "서울뉴스통신"],
  [/amc\.seoul\.kr$/, "서울아산병원"],
  [/theplaza\.global$/, "The Plaza"],
];

const DOMAIN = /^(?:https?:\/\/)?(?:www\.)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:\/\S*)?$/i;
/** 이름표에 없는 주소는 앞 이름만 (예: hilton.com → hilton) */
export const mediaName = (host: string) => MEDIA.find(([re]) => re.test(host))?.[1] ?? host.replace(/\.(?:co|or|go|ac|re)?\.?[a-z]{2,}$/i, "").split(".").at(-1)!;

const hostOf = (text: string | undefined) => text?.trim().match(DOMAIN)?.[1].toLowerCase() ?? "";
const urlHost = (url: string | undefined) => {
  try {
    return new URL(url ?? "").hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

const TITLES = "기자|특파원|논설위원|원장|교수|대표|박사|약사|의사|한의사|칼럼니스트|에디터|편집장|발행인";
/** 저자 칸의 글 → 이름만 (쉼표로 나눈 여러 명 그대로). 웹 주소면 빈 문자열 */
export function cleanAuthors(raw: string | undefined): string {
  const first = (raw ?? "").trim().split(/\s*[|｜ㅣ]\s*/)[0];
  if (!first || hostOf(first)) return "";
  return first
    .split(/\s*[,;、，]\s*/)
    .map((a) =>
      a
        .replace(/의\s*Blog$/i, "")
        // 김상헌 기자 · 박서정 인턴 기자 · 한진규 서울수면센터 원장 → 이름만 (‘외’ 는 남김)
        .replace(new RegExp(`^([가-힣]{2,4})\\s+(?:[^\\s]+\\s+){0,3}(?:${TITLES})(\\s*외)?$`), "$1$2")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter(Boolean)
    .join(", ");
}

/** 인용에 쓰는 저자 이름: 1명 그대로 · 2명 "가·나" · 3명 이상 "가 외"(영문 et al.). 없으면 빈 문자열 */
export function shortAuthor(authors: string | undefined): string {
  const list = cleanAuthors(authors)
    .split(/\s*(?:[;·、，]|,(?=\s*[가-힣一-鿿])|\band\b|&)\s*/)
    .map((a) => a.trim())
    .filter(Boolean);
  if (!list.length) return "";
  const en = !/[가-힣一-鿿]/.test(list[0]);
  // 영문 "Smith, John" → Smith
  const name = (a: string) => (en ? a.split(/,\s*/)[0] : a);
  if (list.length === 1) return name(list[0]);
  if (list.length === 2) return en ? `${name(list[0])} & ${name(list[1])}` : `${list[0]}·${list[1]}`;
  return en ? `${name(list[0])} et al.` : `${list[0].replace(/\s*(?:외|等)$/, "")} 외`;
}

type Named = { title: string; origin?: string; bib?: Bib | null };

/** 저자가 없는 자료의 매체명 (발행처 칸 → 저자 칸의 주소 → 원래 주소). 모르면 빈 문자열 */
export function mediaOf(s: Named): string {
  const named = s.bib?.journal?.trim() || s.bib?.publisher?.trim();
  if (named) return named;
  const host = hostOf(s.bib?.authors) || urlHost(s.origin);
  return host && !/drive\.google\.com$/.test(host) ? mediaName(host) : "";
}

/** 제목을 짧게 (낱말 중간에서 끊지 않음) */
export function shortTitle(title: string, max = 24) {
  const t = title.replace(/^\s*\[[^\]]*\]\s*/, "").replace(/[‘’“”"'「」『』]/g, "").trim() || title.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1).replace(/\s+\S*$/, "");
  return `${(cut.length >= 8 ? cut : t.slice(0, max)).replace(/[\s,.!?:;…·-]+$/, "")}…`;
}

/** 저자 없는 블로그·카페 글은 매체명만으로는 서로 구별되지 않으므로 제목을 붙인다: 네이버 블로그 「불면증 극복 방법」 */
export const isPersonalMedia = (name: string) => /블로그$|카페$/.test(name);

/** 저장된 서지에서 인용 이름: 저자 → 매체명 → 빈 문자열 */
export function nameOf(s: Named, academic: boolean): string {
  const author = shortAuthor(s.bib?.authors);
  if (author) return author;
  if (academic) return "";
  const media = mediaOf(s);
  return media && isPersonalMedia(media) ? `${media} 「${shortTitle(s.title)}」` : media;
}

export const yearOf = (s: { bib?: Bib | null }) => s.bib?.year?.match(/\d{4}/)?.[0] ?? "";
