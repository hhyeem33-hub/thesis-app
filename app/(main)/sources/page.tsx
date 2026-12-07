import { pickProject } from "@/lib/current-project";
import { Suspense } from "react";
import Link from "next/link";
import { FileCheck2 } from "lucide-react";
import { connection } from "next/server";
import { DataError } from "@/components/data-error";
import { PageHeader } from "@/components/page-header";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { SourcesKanban } from "@/components/sources-kanban";
import { SourcesList, type SourceListItem } from "@/components/sources-list";
import { getAiKeyStatus } from "@/lib/ai";
import { getSources } from "@/lib/sources";
import { getProjects } from "@/lib/store";
import { ONLINE } from "@/lib/online";
import { pdfCounts } from "@/lib/pdf-link";

export default function SourcesPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="서가"
        description="골라 보고 채택·보류·제외를 정해요."
      />
      <Suspense fallback={<ProjectsSkeleton />}>
        <SourcesContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SourcesContent({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await connection();
  const { view } = await searchParams;
  let data;
  try {
    data = await Promise.all([getSources(), getProjects(), getAiKeyStatus()]);
    data = [...data, await pickProject(data[1])] as const;
  } catch (e) {
    return <DataError error={e} />;
  }
  const [sources, projects, keyStatus, current] = data;
  const names = new Map(projects.map((p) => [p.id, p.name]));
  // 본문 전체 대신 검색용 앞부분만 화면으로 보낸다
  const items: SourceListItem[] = sources.map(({ content, ...s }) => ({
    ...s,
    projectName: s.projectId ? (names.get(s.projectId) ?? null) : null,
    excerpt: content.slice(0, 600),
  }));
  if (view === "kanban")
    return (
      <SourcesKanban
        sources={sources.map((s) => ({
          id: s.id,
          title: s.title,
          relevance: s.classification?.relevance ?? 0,
          topic: s.classification?.decision?.finalTopic || s.classification?.topic || "",
          status: s.classification?.decision?.status ?? null,
          projectName: s.projectId ? (names.get(s.projectId) ?? null) : null,
        }))}
      />
    );
  const pdf = pdfCounts(sources);
  return (
    <div className="flex flex-col gap-3">
      <Link href="/originals" className="flex w-fit items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-sm hover:bg-accent/50">
        <FileCheck2 className="size-4 text-success" />
        원문 있음 <b className="tabular-nums">{pdf.have}</b> / 전체 <span className="tabular-nums">{pdf.total}</span>
      </Link>
      <SourcesList sources={items} hasKey={keyStatus.source !== "none" || ONLINE} currentProjectId={current?.id} />
    </div>
  );
}
