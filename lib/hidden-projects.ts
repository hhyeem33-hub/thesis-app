import { getState } from "./app-state";

// 숨긴 프로젝트: 목록·사이드바에서만 안 보이게 (데이터는 그대로). 작은 저장소(app_state)의 "hidden-projects" 키 = 프로젝트 id 목록
export const HIDDEN_KEY = "hidden-projects";

export async function getHiddenProjectIds(): Promise<Set<string>> {
  return new Set((await getState<string[]>(HIDDEN_KEY).catch(() => null)) ?? []);
}
