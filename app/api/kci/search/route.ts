import { currentUser } from "@/lib/auth";
import { ONLINE } from "@/lib/db";
import { getKciKey, searchKciApi } from "@/lib/kci";

// KCI 논문 검색 (앱 안에서): 서버가 KCI Open API(articleSearch)를 부른다.
// 키는 서버에만 — 온라인 = 버셀 환경 변수 KCI_API_KEY, 내 컴퓨터 = data/kci-key.json. 키 원문은 브라우저로 보내지 않는다.
// 로그인한 사람이면 누구나 (다른 학생 계정도) 쓸 수 있다. 저장은 각자 자기 자료로 (kci-actions 의 saveKciToLibrary).
export async function GET(req: Request) {
  if (ONLINE && !(await currentUser())) return Response.json({ error: "로그인해 주세요." }, { status: 401 });
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const page = Math.max(1, Math.min(100, Math.floor(Number(url.searchParams.get("page")) || 1)));
  const recent = url.searchParams.get("recent") !== "0";
  if (!q) return Response.json({ error: "검색어를 적어 주세요." }, { status: 400 });
  if (!(await getKciKey())) return Response.json({ error: "KCI 키를 설정하세요.", noKey: true }, { status: 400 });
  try {
    const r = await searchKciApi(q, page, recent);
    return Response.json(r);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
