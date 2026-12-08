import { Suspense } from "react";
import { pickProject } from "@/lib/current-project";
import { connection } from "next/server";
import { DataError } from "@/components/data-error";
import { PageHeader } from "@/components/page-header";
import { SettingsSkeleton } from "@/components/page-skeletons";
import { PerspectiveCard } from "@/components/perspective-card";
import { PlanSettings } from "@/components/plan-settings";
import { ProjectResearchForm } from "@/components/project-research-form";
import { getDoc } from "@/lib/documents";
import { ResearchForm } from "@/components/research-form";
import { getProjectResearch } from "@/lib/research";
import { getResearch } from "@/lib/sources";
import { getProjects } from "@/lib/store";

export default function ResearchPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="연구 주제·글 종류"
        description="주제·연구 문제·키워드와 글 종류(학술지·석사·박사)·분량을 정해요. AI 판단·집필의 기준이 돼요."
      />
      <Suspense fallback={<SettingsSkeleton />}>
        <ResearchContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ResearchContent({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  await connection();
  const { project: wanted } = await searchParams;
  let data;
  try {
    const projects = await getProjects();
    const project = await pickProject(projects, wanted) ?? null;
    data = {
      projects,
      project,
      research: project ? await getProjectResearch(project.id) : null,
      doc: project ? await getDoc(project.id) : null,
      common: await getResearch(),
    };
  } catch (e) {
    return <DataError error={e} />;
  }
  const { project, research, common, doc } = data;
  return (
    <div className="flex flex-col gap-6">
      {project && research ? (
        <>
          <PerspectiveCard key={`pv-${project.id}`} projectId={project.id} initial={research.perspective} />
          <ProjectResearchForm key={project.id} projectId={project.id} initial={research} />
          <PlanSettings key={`plan-${project.id}`} projectId={project.id} body={doc?.body ?? ""} initial={doc?.plan} />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">프로젝트를 먼저 만들면 프로젝트별 연구 설정을 적을 수 있어요.</p>
      )}
      <details className="rounded-xl border p-4">
        <summary className="cursor-pointer text-sm font-medium">
          공통 연구 설정 (프로젝트에 연결되지 않은 자료나, 프로젝트 설정이 비어 있을 때 쓰는 기준)
        </summary>
        <div className="mt-4">
          <ResearchForm initial={common} />
        </div>
      </details>
    </div>
  );
}
