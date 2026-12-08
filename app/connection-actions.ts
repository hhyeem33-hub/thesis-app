"use server";

import { checkFour, checkOne, type CheckId, type CheckResult } from "@/lib/connections";

// 연결 상태 팝업의 [다시 확인] — 지금 로그인한 사람 기준으로 확인 (키 값은 돌려주지 않음, 설정됨/없음만)
const IDS: Exclude<CheckId, "supabase">[] = ["obsidian", "drive", "kci", "claude"];

export async function recheckConnection(id: string): Promise<CheckResult | null> {
  const ok = IDS.find((x) => x === id);
  if (!ok) return null;
  return checkOne(ok);
}

export async function recheckAllConnections(): Promise<CheckResult[]> {
  return checkFour(true);
}
