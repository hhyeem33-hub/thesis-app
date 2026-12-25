import { josa } from "./cite-label";

// 본문 문장 다듬기: 중국어 단어는 한국어로, 문장 조각은 완전한 문장으로. (순수 함수)

/** 자주 나오는 말은 바로 옮긴다 (긴 말부터 찾음). 여기 없는 말은 AI 에게 옮기게 한다 */
const WORDS: Record<string, string> = {
  作息: "생활 리듬", 亚健康: "아건강", 熬夜: "밤샘", 养生: "양생", 朋克养生: "펑크 양생", 保健食品: "보건식품", 保健品: "보건식품", 功能性食品: "기능성 식품",
  失眠: "불면", 睡眠经济: "수면경제", 睡眠质量: "수면의 질", 睡眠障碍: "수면장애", 助眠: "수면 보조", 睡眠: "수면", 褪黑素: "멜라토닌", 酸枣仁: "산조인", 蓝帽子: "블루햇 인증",
  小红书: "샤오훙수", 抖音: "더우인", 微博: "웨이보", 微信: "위챗", 淘宝: "타오바오", 天猫: "티몰", 京东: "징둥", 口碑: "입소문", 种草: "추천 콘텐츠", 直播带货: "라이브 커머스",
  国潮: "궈차오", 消费者: "소비자", 年轻人: "젊은 층", 中医: "중의학", 药食同源: "약식동원", 食药同源: "식약동원", 健康中国: "건강 중국", 健康: "건강", 焦虑: "불안", 压力: "스트레스", 中国: "중국", 韩国: "한국",
};
const HAN = "\\u3400-\\u9fff";
const WORD_RE = new RegExp(`(?<![${HAN}])(${Object.keys(WORDS).sort((a, b) => b.length - a.length).join("|")})(?![${HAN}])(?:(은|는|이|가|을|를|과|와|으로|로)(?=[\\s,.]))?`, "g");
const HAN_RE = new RegExp(`[${HAN}]`);

/** 그대로 둬도 되는 한자: 저자(연도) · 한국어(원어) · 「제목」 */
function keepable(names: string[]) {
  const esc = names.filter((n) => HAN_RE.test(n)).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(
    [
      `[${HAN}A-Za-z·、,\\s]*[${HAN}](?:\\s*(?:等|외))?\\((?:\\d{4}[a-z]?|연도 미상)\\)`,
      `(?<=[가-힣A-Za-z0-9’”]\\s?)\\([^()]*[${HAN}][^()]*\\)`,
      "「[^」]*」",
      "『[^』]*』",
      ...esc,
    ].join("|"),
    "g"
  );
}

/** 번역되지 않은 중국어가 본문에 남아 있는지 */
export const hasBareChinese = (text: string, names: string[] = []) => HAN_RE.test(text.replace(keepable(names), ""));

/** 사전에 있는 말을 옮긴다. 조사도 받침에 맞춤. 저자 이름·괄호 속 원어·제목은 그대로 */
export function translateWords(text: string, names: string[] = []): string {
  // 亚健康(아건강) → 아건강(亚健康)
  const turned = text.replace(new RegExp(`([${HAN}]+)\\s*\\(([가-힣][가-힣\\s]*)\\)`, "g"), "$2($1)");
  let out = "";
  let at = 0;
  const change = (t: string) => t.replace(WORD_RE, (_all, zh: string, particle: string | undefined) => `${WORDS[zh]}${particle ? josa(WORDS[zh], particle) : ""}`);
  for (const m of turned.matchAll(keepable(names))) {
    out += change(turned.slice(at, m.index)) + m[0];
    at = m.index + m[0].length;
  }
  return out + change(turned.slice(at));
}

type Piece = { text: string; sources: string[] };
const ENDS = /[.?!。][”"’'」』)\]]*(?:\s*\[(?:보완|확인) 필요\])?$/;
/** 앞 문장에서 떨어져 나온 조각으로 시작하는지. ‘이 연구’의 ‘이’처럼 멀쩡한 말은 넣지 않음 */
const ORPHAN = /^(?:등(?:은|이|을|의|에|에서|으로|과)?|및|은|는|을|를|의|와|과|에|에서|에게|으로|로|이며|이고|라고|고)(?=[\s.,]|$)|^[,.·;:)\]]/;
/** 떼어 내도 뒤가 온전한 문장으로 남는 조각 */
const LOOSE = /^(?:(?:등|및)(?=[\s,.]|$)|[,.·;:)\]])\s*/;

/**
 * AI 가 쪼개 보낸 조각을 완전한 문장으로 맞춘다.
 * 끝나지 않은 조각은 다음 조각과 잇고, 앞이 없는 조각("등 다양한 …")은 조각만 떼거나 문장째 뺀다(dropped).
 */
export function wholeSentences(list: Piece[]): { sentences: Piece[]; dropped: string[] } {
  const sentences: Piece[] = [];
  const dropped: string[] = [];
  let open: Piece | null = null;
  const close = (p: Piece) => {
    let text = p.text.trim();
    while (LOOSE.test(text)) text = text.replace(LOOSE, "");
    if (!text) return;
    if (ORPHAN.test(text) || text.replace(/[^가-힣A-Za-z0-9]/g, "").length < 5) return void dropped.push(p.text.trim());
    if (!ENDS.test(text)) {
      // 마침표만 빠진 문장은 살리고, 중간에서 끊긴 글은 뺌
      if (!/[다까]$/.test(text)) return void dropped.push(text);
      text += ".";
    }
    sentences.push({ ...p, text });
  };
  for (const s of list) {
    const text = s.text.trim();
    if (!text) continue;
    // 앞 조각이 안 끝났으면 이어 붙임. 새 문장이 분명하면(앞이 ‘다’로 끝남) 따로 닫음
    if (open && !/[다까]$/.test(open.text)) {
      open = { text: `${open.text}${/^[,.·;:)\]]/.test(text) ? "" : " "}${text}`, sources: [...new Set([...open.sources, ...s.sources])] };
    } else {
      if (open) close(open);
      open = { text, sources: s.sources };
    }
    if (ENDS.test(open.text)) {
      close(open);
      open = null;
    }
  }
  if (open) close(open);
  return { sentences, dropped };
}
