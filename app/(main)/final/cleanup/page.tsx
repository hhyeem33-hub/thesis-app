import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { DataError } from "@/components/data-error";
import { FinalTidy } from "@/components/final-tidy";
import { PageHeader } from "@/components/page-header";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { PerspectiveGate } from "@/components/perspective-dialog";
import { buttonVariants } from "@/components/ui/button";
import { pickProject } from "@/lib/current-project";
import { getDoc } from "@/lib/documents";
import { needCount } from "@/lib/final-tidy";
import { perspectiveReady } from "@/lib/perspective";
import { getProjectResearch } from "@/lib/research";
import { countable } from "@/lib/review-types";
import { getReviews } from "@/lib/reviews";
import { getProjects } from "@/lib/store";
import { countChars } from "@/lib/bib";
import { pagesOf } from "@/lib/writing";

export default function CleanupPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="최종 정리" description="제출하기 전에 원고 전체를 한 번에 다듬어요." />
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
    const project = await pickProject(await getProjects(), wanted);
    if (project) {
      const [doc, research, reviews] = await Promise.all([getDoc(project.id), getProjectResearch(project.id), getReviews(project.id)]);
      data = { project, doc, perspective: research.perspective, reviews: reviews.filter(countable).length };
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
  const { project, doc, perspective, reviews } = data;
  if (!perspectiveReady(perspective)) return <PerspectiveGate key={project.id} projectId={project.id} projectName={project.name} initial={perspective} />;
  const chars = countChars(doc?.body ?? "");
  return (
    <FinalTidy
      key={project.id}
      projectId={project.id}
      now={{ need: needCount(`${doc?.body ?? ""}${doc?.abstract ?? ""}`), chars, pages: pagesOf(chars, doc?.plan?.kind) }}
      reviews={reviews}
      report={doc?.finalTidy ?? null}
      gaps={doc?.gaps ?? {}}
    />
  );
}
