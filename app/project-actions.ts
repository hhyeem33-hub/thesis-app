"use server";

import { cookies } from "next/headers";
import { PROJECT_COOKIE } from "@/lib/current-project";

/** 사이드바의 프로젝트 고르기 — 고른 프로젝트를 쿠키에 기억 (1년) */
export async function setCurrentProject(id: string) {
  if (!/^[\w-]{1,80}$/.test(id)) return;
  (await cookies()).set(PROJECT_COOKIE, id, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}
