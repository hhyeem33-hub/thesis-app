import { Suspense } from "react";
import { pickProject } from "@/lib/current-project";
import Link from "next/link";
import { connection } from "next/server";
import { citedSourceIds } from "@/app/pdf-actions";
import { DataError } from "@/components/data-error";
import { OriginalsHub } from "@/components/originals-hub";
import { PageHeader } from "@/components/page-header";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { buttonVariants } from "@/components/ui/button";
import { googleConfig } from "@/lib/google";
import { ONLINE } from "@/lib/online";
import { downloadRows } from "@/lib/pdf-download-list";
import { hasPdf, pdfCounts } from "@/lib/pdf-link";
import { getSources } from "@/lib/sources";
import { getProjects } from "@/lib/store";

/** 자료 수집 → 원문 PDF 연결(link) · 받을 원문 목록(list) 이 같이 씀 */
export function OriginalsScreen({ view, searchParams }: { view: "link" | "list"; searchParams: Promise<{ project?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={view === "link" ? "원문 PDF 연결" : "받을 원문 목록"}
        description={view === "link" ? "드라이브 원문 PDF 를 자료와 짝지어요." : "원문이 없는 논문을 받을 목록이에요."}
      />
      <Suspense fallback={<ProjectsSkeleton />}>
        <Content view={view} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ view, searchParams }: { view: "link" | "list"; searchParams: Promise<{ project?: string }> }) {
  await connection();
  const { project: wanted } = await searchParams;
  let data;
  try {
    const projects = await getProjects();
    const project = await pickProject(projects, wanted);
    if (project) {
      // 고른 프로젝트의 자료만 센다
      const [all, cited] = await Promise.all([getSources(), citedSourceIds(project.id)]);
      const sources = all.filter((s) => s.projectId === project.id);
      data = { projects, project, sources, cited, rows: await downloadRows(cited, project.id) };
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
  const { project, sources, rows } = data;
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
      <OriginalsHub
        key={`${view}-${project.id}`}
        view={view}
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
