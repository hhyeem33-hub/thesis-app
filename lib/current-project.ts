import { cookies } from "next/headers";

/** 사이드바 위쪽에서 고른 프로젝트 (모든 화면이 같이 씀) */
export const PROJECT_COOKIE = "cur_project";
const DEFAULT_NAME = "한중 수면 건강식품 웰니스 연구";

/** 주소의 ?project= → 사이드바에서 고른 것 → 기본 프로젝트 → 첫 프로젝트 */
export async function pickProject<T extends { id: string; name: string }>(projects: T[], wanted?: string | null): Promise<T | undefined> {
  const chosen = (await cookies()).get(PROJECT_COOKIE)?.value;
  return (
    projects.find((p) => p.id === wanted) ??
    projects.find((p) => p.id === chosen) ??
    projects.find((p) => p.name === DEFAULT_NAME) ??
    projects[0]
  );
}
