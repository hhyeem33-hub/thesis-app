import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { DataError } from "@/components/data-error";
import { FinalPaper } from "@/components/final-paper";
import { PageHeader } from "@/components/page-header";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { ProjectSwitcher } from "@/components/project-switcher";
import { buttonVariants } from "@/components/ui/button";
import { emptyDoc, getDoc } from "@/lib/documents";
import { ONLINE } from "@/lib/online";
import { getSources } from "@/lib/sources";
import { getProjects } from "@/lib/store";

export default function FinalPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="print:hidden">
        <PageHeader
          title="최종 원고"
          description="글쓰기에 저장한 원고를 A4 학술 논문 모양으로 봐요. 내용은 원고에 있는 것만 쓰고, 덜 쓴 곳은 노랗게 보여요."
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
    const project = projects.find((p) => p.id === wanted) ?? projects[0];
    if (project) {
      const [doc, sources] = await Promise.all([getDoc(project.id), getSources()]);
      data = { projects, project, doc, sources };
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
  const { projects, project, doc, sources } = data;
  const d = doc ?? emptyDoc(project.id);
  return (
    <div className="flex flex-col gap-4">
      <div className="print:hidden">
        <ProjectSwitcher projects={projects.map((p) => ({ id: p.id, name: p.name }))} current={project.id} basePath="/final" />
      </div>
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
