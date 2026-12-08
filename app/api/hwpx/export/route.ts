import { getDoc } from "@/lib/documents";
import { buildHwpx } from "@/lib/hwpx";
import { getSources } from "@/lib/sources";
import { getProjects } from "@/lib/store";
import { paperFormOf } from "@/lib/writing";

/** 저장된 원고를 hwpx 로 만들어 내려준다. 내 컴퓨터 = 파이썬(검사 포함, 올린 양식 가능), 온라인 = TypeScript 판(기본 외대 양식) */
export async function POST(req: Request) {
  const { projectId, templateId, lineSpacing, toc, form } = (await req.json()) as {
    projectId?: string;
    templateId?: string | null;
    lineSpacing?: number;
    toc?: boolean;
    form?: string;
  };
  const spacing = Number(lineSpacing) >= 100 && Number(lineSpacing) <= 300 ? Math.round(Number(lineSpacing)) : undefined;
  const project = (await getProjects()).find((p) => p.id === projectId);
  if (!project) return Response.json({ error: "프로젝트를 찾을 수 없어요." }, { status: 404 });
  const doc = await getDoc(project.id);
  if (!doc) return Response.json({ error: "먼저 원고를 저장해 주세요." }, { status: 400 });
  try {
    const bytes = await buildHwpx(doc, await getSources(), templateId || null, {
      lineSpacing: spacing,
      // 목차: 화면에서 고른 값, 없으면 분량 설정이 학위논문일 때만
      toc: typeof toc === "boolean" ? toc : doc.plan?.kind !== "report",
      // 양식: 화면에서 고른 값, 없으면 글 종류로 (학위논문 → 학위논문 양식, 나머지 → 학술지 양식)
      form: form === "journal" || form === "thesis" ? form : paperFormOf(doc.plan?.kind),
    });
    const safe = (doc.title || project.name).replace(/[<>:"/\|?*\x00-\x1f]/g, " ").trim().slice(0, 50) || "논문";
    const name = `${new Date().toISOString().slice(0, 10)}_${safe}.hwpx`;
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/hwp+zip",
        "Content-Disposition": `attachment; filename="thesis.hwpx"; filename*=UTF-8''${encodeURIComponent(name)}`,
      },
    });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
