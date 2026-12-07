import { cookies } from "next/headers";
import { getHiddenProjectIds } from "./hidden-projects";

/** 사이드바 위쪽에서 고른 프로젝트 (모든 화면이 같이 씀) */
export const PROJECT_COOKIE = "cur_project";
/** 아직 고른 적 없을 때: 온라인은 ‘AI 논문’, 내 컴퓨터는 ‘한중 수면 건강식품 웰니스 연구’ */
const DEFAULT_NAME = process.env.VERCEL && process.platform !== "win32" ? "AI 논문" : "한중 수면 건강식품 웰니스 연구";

/** 주소의 ?project= → 사이드바에서 고른 것 → 기본 프로젝트 → 첫 프로젝트 */
export async function pickProject<T extends { id: string; name: string }>(projects: T[], wanted?: string | null): Promise<T | undefined> {
  const chosen = (await cookies()).get(PROJECT_COOKIE)?.value;
  // 숨긴 프로젝트는 주소·사이드바에서 직접 고른 때만
  const hidden = await getHiddenProjectIds();
  const shown = projects.filter((p) => !hidden.has(p.id));
  return (
    projects.find((p) => p.id === wanted) ??
    projects.find((p) => p.id === chosen) ??
    shown.find((p) => p.name === DEFAULT_NAME) ??
    shown[0] ??
    projects[0]
  );
}
