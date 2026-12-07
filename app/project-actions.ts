"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { setState } from "@/lib/app-state";
import { PROJECT_COOKIE } from "@/lib/current-project";
import { getHiddenProjectIds, HIDDEN_KEY } from "@/lib/hidden-projects";
import { getProjects } from "@/lib/store";

/** 사이드바의 프로젝트 고르기 — 고른 프로젝트를 쿠키에 기억 (1년) */
export async function setCurrentProject(id: string) {
  if (!/^[\w-]{1,80}$/.test(id)) return;
  (await cookies()).set(PROJECT_COOKIE, id, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}

/** 프로젝트 숨기기·다시 보이기 (목록에서만, 데이터는 지우지 않음) */
export async function setProjectHidden(id: string, hidden: boolean): Promise<{ ok: boolean; error?: string }> {
  try {
    if (!(await getProjects()).some((p) => p.id === id)) return { ok: false, error: "프로젝트를 찾을 수 없어요." };
    const ids = await getHiddenProjectIds();
    if (hidden) ids.add(id);
    else ids.delete(id);
    await setState(HIDDEN_KEY, [...ids]);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
