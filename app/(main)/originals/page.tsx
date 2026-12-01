import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { citedSourceIds } from "@/app/pdf-actions";
import { DataError } from "@/components/data-error";
import { OriginalsHub } from "@/components/originals-hub";
import { PageHeader } from "@/components/page-header";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { ProjectSwitcher } from "@/components/project-switcher";
import { buttonVariants } from "@/components/ui/button";
import { googleConfig } from "@/lib/google";
import { ONLINE } from "@/lib/online";
import { downloadRows } from "@/lib/pdf-download-list";
import { hasPdf, pdfCounts } from "@/lib/pdf-link";
import { getSources } from "@/lib/sources";
import { getProjects } from "@/lib/store";

const DEFAULT_PROJECT = "한중 수면 건강식품 웰니스 연구";

export default function OriginalsPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="원문 PDF"
        description="자료마다 구글 드라이브에 있는 실제 원문 PDF 를 연결해요. 파일은 드라이브에만 두고 앱에는 연결 정보(파일 ID·이름)만 저장해요."
      />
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
    const project = projects.find((p) => p.id === wanted) ?? projects.find((p) => p.name === DEFAULT_PROJECT) ?? projects[0];
    if (project) {
      const [sources, cited] = await Promise.all([getSources(), citedSourceIds(project.id)]);
      data = { projects, project, sources, cited, rows: await downloadRows(cited) };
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
  const { projects, project, sources, rows } = data;
  const active = sources.filter((s) => s.classification?.decision?.status !== "excluded");
  const byType = new Map<string, { have: number; total: number }>();
  for (const s of active) {
    const t = s.bib?.materialType || "유형 미정";
    const v = byType.get(t) ?? { have: 0, total: 0 };
    v.total++;
    if (hasPdf(s)) v.have++;
    byType.set(t, v);
  }
  const none = active
    .filter((s) => !hasPdf(s))
    .map((s) => ({ id: s.id, title: s.title, who: s.bib?.authors ?? "", year: s.bib?.year ?? "", type: s.bib?.materialType || "유형 미정" }));
  return (
    <div className="flex flex-col gap-4">
      <ProjectSwitcher projects={projects.map((p) => ({ id: p.id, name: p.name }))} current={project.id} basePath="/originals" />
      <OriginalsHub
        projectId={project.id}
        projectName={project.name}
        online={ONLINE}
        google={googleConfig()}
        counts={pdfCounts(sources)}
        byType={[...byType].map(([type, v]) => ({ type, ...v })).sort((a, b) => b.total - a.total)}
        none={none}
        rows={rows}
      />
    </div>
  );
}
