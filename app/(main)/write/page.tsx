import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { DataError } from "@/components/data-error";
import { OutlineStudio } from "@/components/outline-studio";
import { PageHeader } from "@/components/page-header";
import { PerspectiveGate } from "@/components/perspective-dialog";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { buttonVariants } from "@/components/ui/button";
import { WriteEditor, type WriteStep } from "@/components/write-editor";
import { getAiKeyStatus } from "@/lib/ai";
import { chapterOutline } from "@/lib/chapter-draft";
import { pickProject } from "@/lib/current-project";
import { ONLINE } from "@/lib/db";
import { emptyDoc, getDoc, listDrafts, listVersions } from "@/lib/documents";
import { listTemplates } from "@/lib/hwpx";
import { perspectiveReady } from "@/lib/perspective";
import { getProjectResearch } from "@/lib/research";
import { getSources } from "@/lib/sources";
import { getProjects } from "@/lib/store";
import { outlineHeadings } from "@/lib/writing";

type Step = WriteStep | "outline";
const STEPS: Record<Step, { title: string; note: string }> = {
  // 메뉴(2026-12-08): 목차 = ① 연구 설계, 장별 집필·AI 검토 = ④ 챕터 집필, 초록·출력 = ⑤ 통합 집필 (주소는 예전 그대로)
  outline: { title: "목차 짜기", note: "AI 비평 → 내 의견 → AI 수정 → 승인 (승인하면 연구 설정 목차로)" },
  abstract: { title: "국문초록·주제어", note: "모든 장을 합친 본문을 근거로 AI 초안을 받아요." },
  chapters: { title: "장별 집필", note: "절을 골라 채택 자료와 연구 설계를 근거로, 나의 관점에 맞춰 써요." },
  review: { title: "AI 검토", note: "중복 · 계획형 문장 · 근거 없는 주장" },
  export: { title: "출력", note: "학교 논문양식(논문양식.hwpx)으로 PDF · DOCX · HWPX 내보내기" },
  feedback: { title: "교수님 피드백 반영", note: "고칠 목록으로 나눠 하나씩 반영해요." },
};
// ④ 챕터 집필(장별 집필·AI 검토·피드백) · ⑤ 통합 집필(초록·출력): 나의 관점이 비었거나 50자 미만이면 팝업이 먼저 뜨고, 적기 전에는 열리지 않음 (목차 짜기는 ① 연구 설계라 제외)
const GATED: Step[] = ["chapters", "review", "feedback", "abstract", "export"];
const stepOf = (s?: string): Step => (s && s in STEPS ? (s as Step) : "chapters");

export default function WritePage({ searchParams }: { searchParams: Promise<{ project?: string; step?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<ProjectsSkeleton />}>
        <WriteContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function WriteContent({ searchParams }: { searchParams: Promise<{ project?: string; step?: string }> }) {
  await connection();
  const { project: wanted, step: rawStep } = await searchParams;
  const step = stepOf(rawStep);
  let data;
  try {
    const projects = await getProjects();
    const project = await pickProject(projects, wanted);
    if (project) {
      const [doc, sources, versions, drafts, templates, key, research] = await Promise.all([
        getDoc(project.id),
        getSources(),
        listVersions(project.id),
        listDrafts(),
        ONLINE ? Promise.resolve([]) : listTemplates(),
        getAiKeyStatus(),
        getProjectResearch(project.id),
      ]);
      const { outline } = await chapterOutline(project.id);
      data = { project, doc, sources, versions, drafts, templates, outline, hasKey: key.source !== "none", perspective: research.perspective };
    }
  } catch (e) {
    return <DataError error={e} />;
  }
  const header = <PageHeader title={STEPS[step].title} description={STEPS[step].note} />;
  if (!data)
    return (
      <>
        {header}
        <Link href="/projects" className={buttonVariants({ size: "sm", variant: "outline", className: "w-fit" })}>
          프로젝트 만들기
        </Link>
      </>
    );
  const { project, doc, sources, versions, drafts, templates, outline, hasKey, perspective } = data;
  if (GATED.includes(step) && !perspectiveReady(perspective))
    return (
      <>
        {header}
        <PerspectiveGate key={project.id} projectId={project.id} projectName={project.name} initial={perspective} />
      </>
    );
  const d = doc ?? emptyDoc(project.id, "");

  if (step === "outline") {
    // 처음엔 본문의 장·절 제목, 없으면 연구 설정의 목차
    const fromBody = outlineHeadings(d.body).join("\n");
    const fallback = fromBody || outline.map((o) => `# ${o}`).join("\n");
    return (
      <>
        {header}
        <OutlineStudio key={project.id} projectId={project.id} initial={d.outlinePlan} fallback={fallback} hasKey={hasKey} />
      </>
    );
  }
  return (
    <>
      {header}
      <WriteEditor
        key={project.id}
        step={step}
        hasKey={hasKey}
        initialDoc={d}
        sources={sources.map(({ id, title, origin, type, bib }) => ({ id, title, origin, type, bib }))}
        initialVersions={versions}
        drafts={drafts.filter((x) => !x.projectId || x.projectId === project.id)}
        templates={templates}
        online={ONLINE}
        outline={outline}
        adoptedCount={sources.filter((s) => s.classification?.decision?.status === "adopted").length}
      />
    </>
  );
}
