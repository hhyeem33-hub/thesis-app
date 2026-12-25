import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { DataError } from "@/components/data-error";
import { NoteTidy } from "@/components/note-tidy";
import { PageHeader } from "@/components/page-header";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { buttonVariants } from "@/components/ui/button";
import { footnoteNumbers } from "@/lib/bib";
import { pickProject } from "@/lib/current-project";
import { getDoc } from "@/lib/documents";
import { googleConfig } from "@/lib/google";
import { ONLINE } from "@/lib/online";
import { getProjects } from "@/lib/store";

export default function FootnotesPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="각주 정리" description="각주를 문단마다 하나로 모으고, 논문 형식과 쪽수를 맞춰요." />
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
    if (project) data = { project, doc: await getDoc(project.id) };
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
  const { project, doc } = data;
  const used = footnoteNumbers(doc?.body ?? "");
  return (
    <NoteTidy
      key={project.id}
      projectId={project.id}
      notes={used.size}
      merged={!!doc?.footnotes.some((f) => f.cites && used.has(f.id))}
      report={doc?.noteTidy ?? null}
      google={googleConfig()}
      online={ONLINE}
    />
  );
}
