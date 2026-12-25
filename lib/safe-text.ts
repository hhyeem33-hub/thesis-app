// 이모지·드문 한자처럼 두 칸(서로게이트 쌍)으로 저장되는 글자를 안전하게 다루기 (순수 함수)

/** 짝이 없는 반쪽 글자만 뺀다. 온전한 이모지·한자는 그대로 */
export const dropLone = (t: string) => t.replace(/\p{Surrogate}/gu, "");

/** 앞에서 max 칸까지 자르되, 두 칸짜리 글자 가운데는 자르지 않는다 */
export const cut = (t: string, max: number) => (max > 0 && /[\uD800-\uDBFF]/.test(t[max - 1] ?? "") && /[\uDC00-\uDFFF]/.test(t[max] ?? "") ? t.slice(0, max - 1) : t.slice(0, Math.max(0, max)));

/** 화면에서 온 값을 글자로: 반쪽 글자를 빼고 안전하게 자름 */
export const cleanStr = (v: unknown, max: number) => cut(dropLone(String(v ?? "")), max);

/** AI 로 보내는 JSON 글에서 반쪽 글자(\ud800~\udfff 로 적힌 것)를 뺀다. JSON.stringify 는 온전한 글자를 그대로 두고 반쪽만 이렇게 적음 */
export const dropLoneJson = (json: string) => json.replace(/\\(?:\\|ud[89a-f][0-9a-f]{2})/g, (m) => (m === "\\\\" ? m : ""));
