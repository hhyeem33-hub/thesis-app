import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { DataError } from "@/components/data-error";
import { PageHeader } from "@/components/page-header";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { ProjectSwitcher } from "@/components/project-switcher";
import { ReviewAnalysis } from "@/components/review-analysis";
import { buttonVariants } from "@/components/ui/button";
import { getReviews } from "@/lib/reviews";
import { getProjects } from "@/lib/store";

const DEFAULT_PROJECT = "한중 수면 건강식품 웰니스 연구";

export default function ReviewsPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="소비자 후기 분석"
        description="모은 소비자 후기를 AI가 후기 원문만 근거로 분류하고, 내가 확인·확정한 것만 국가별로 집계해요. 논문 Ⅳ장 예비 분석용이에요."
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
    data = project ? { projects, project, reviews: await getReviews(project.id) } : null;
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
  return (
    <div className="flex flex-col gap-4">
      <ProjectSwitcher projects={data.projects.map((p) => ({ id: p.id, name: p.name }))} current={data.project.id} basePath="/reviews" />
      <ReviewAnalysis key={data.project.id} projectId={data.project.id} initialReviews={data.reviews} />
    </div>
  );
}
