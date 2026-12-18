import { Suspense } from "react";
import { pickProject } from "@/lib/current-project";
import Link from "next/link";
import { connection } from "next/server";
import { DataError } from "@/components/data-error";
import { FinalPaper } from "@/components/final-paper";
import { PageHeader } from "@/components/page-header";
import { PerspectiveGate } from "@/components/perspective-dialog";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { buttonVariants } from "@/components/ui/button";
import { emptyDoc, getDoc } from "@/lib/documents";
import { ONLINE } from "@/lib/online";
import { perspectiveReady } from "@/lib/perspective";
import { getProjectResearch } from "@/lib/research";
import { getSources } from "@/lib/sources";
import { getProjects } from "@/lib/store";

export default function FinalPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="print:hidden">
        <PageHeader
          title="최종 원고"
          description="모든 장을 합친 한 편을 학교 논문양식(A4)으로 봐요."
        />
      </div>
      <Suspense fallback={<ProjectsSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  await connection();
  const { project: wanted } = await searchParams;
  let data;
  try {
    const projects = await getProjects();
    const project = await pickProject(projects, wanted);
    if (project) {
      const [doc, sources, research] = await Promise.all([getDoc(project.id), getSources(), getProjectResearch(project.id)]);
      data = { projects, project, doc, sources, perspective: research.perspective };
    }
  } catch (e) {
    return <DataError error={e} />;
  }
  if (!data)
    return (
      <p className="text-sm text-muted-foreground">
        먼저{" "}
        <Link href="/projects" className={buttonVariants({ size: "sm", variant: "outline" })}>
          프로젝트
        </Link>{" "}
        를 만들어 주세요.
      </p>
    );
  const { project, doc, sources, perspective } = data;
  // ⑤ 통합 집필: 나의 관점이 비었거나 50자 미만이면 팝업이 먼저 (적기 전에는 최종 원고가 열리지 않음)
  if (!perspectiveReady(perspective))
    return <PerspectiveGate key={project.id} projectId={project.id} projectName={project.name} initial={perspective} />;
  const d = doc ?? emptyDoc(project.id);
  return (
    <div className="flex flex-col gap-4">
            <FinalPaper
        doc={d}
        projectId={project.id}
        online={ONLINE}
        savedAt={doc && Date.parse(d.updatedAt) > 0 ? d.updatedAt : null}
        sources={sources.map(({ id, title, origin, type, bib }) => ({ id, title, origin, type, bib }))}
      />
    </div>
  );
}
