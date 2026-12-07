import { citedSourceIds } from "@/app/pdf-actions";
import { downloadXlsx } from "@/lib/pdf-download-list";
import { getProjects } from "@/lib/store";

/** 원문 받을 목록 엑셀 내려받기 (내 컴퓨터·온라인) */
export async function GET(req: Request) {
  const projectId = new URL(req.url).searchParams.get("project") ?? "";
  if (!(await getProjects()).some((p) => p.id === projectId)) return new Response("프로젝트를 찾을 수 없어요.", { status: 404 });
  const bytes = await downloadXlsx(await citedSourceIds(projectId), projectId);
  const name = `원문_받을목록_${new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" })}.xlsx`;
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="list.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`,
    },
  });
}
