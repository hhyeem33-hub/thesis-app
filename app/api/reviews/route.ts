import { guestBlock } from "@/lib/auth";
import { getProjects } from "@/lib/store";
import { getReviews, MAX_REVIEWS, parseReviewSheet, saveReviews } from "@/lib/reviews";
import { makeReviewTemplate } from "@/lib/review-template";
import type { Review } from "@/lib/review-types";

/** 소비자후기_수집양식.xlsx 내려받기 (빈 양식) */
export async function GET() {
  const bytes = await makeReviewTemplate();
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent("소비자후기_수집양식.xlsx")}`,
    },
  });
}

/** 수집양식 엑셀 올리기 → 후기를 한 줄씩 저장 (같은 후기는 건너뜀) */
export async function POST(req: Request) {
  const blocked = await guestBlock();
  if (blocked) return Response.json({ error: blocked.error }, { status: 403 });
  const form = await req.formData();
  const file = form.get("file");
  const projectId = String(form.get("projectId") ?? "");
  if (!(file instanceof File)) return Response.json({ error: "엑셀 파일을 골라 주세요." }, { status: 400 });
  if (!/\.xlsx$/i.test(file.name)) return Response.json({ error: ".xlsx 파일만 올릴 수 있어요." }, { status: 400 });
  if (file.size > 10 * 1024 * 1024) return Response.json({ error: "10MB 이하 파일만 돼요." }, { status: 400 });
  if (!(await getProjects()).some((p) => p.id === projectId)) return Response.json({ error: "프로젝트를 찾을 수 없어요." }, { status: 400 });
  try {
    const { rows, skipped: empty } = await parseReviewSheet(Buffer.from(await file.arrayBuffer()));
    const items = await getReviews(projectId);
    const have = new Set(items.map((r) => r.id));
    const fresh: Review[] = [];
    for (const r of rows) {
      if (have.has(r.id)) continue;
      have.add(r.id);
      fresh.push({ ...r, status: "new" });
    }
    const room = Math.max(0, MAX_REVIEWS - items.length);
    await saveReviews(projectId, [...items, ...fresh.slice(0, room)]);
    return Response.json({
      added: Math.min(fresh.length, room),
      duplicate: rows.length - fresh.length,
      empty,
      over: Math.max(0, fresh.length - room),
      noCountry: fresh.filter((r) => !r.country).length,
    });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
