import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { DataError } from "@/components/data-error";
import { GradeBadge } from "@/components/grade-badge";
import { PageHeader } from "@/components/page-header";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { PdfViewer } from "@/components/pdf-viewer";
import { ShareButton } from "@/components/share-button";
import { pickProject } from "@/lib/current-project";
import { ONLINE } from "@/lib/online";
import { hasPdf } from "@/lib/pdf-link";
import { getSources } from "@/lib/sources";
import { getProjects } from "@/lib/store";
import { cn } from "@/lib/utils";

/** 자료 분석 → 원문 보기: 원문이 연결된 자료를 골라 PDF 를 바로 보고, 공유 링크를 만든다 */
export default function ViewerPage({ searchParams }: { searchParams: Promise<{ id?: string; q?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="원문 보기" description="원문 PDF 가 연결된 자료를 골라 바로 읽고, 공유 링크를 만들어요." />
      <Suspense fallback={<ProjectsSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<{ id?: string; q?: string }> }) {
  await connection();
  const { id, q } = await searchParams;
  let data;
  try {
    const [sources, projects] = await Promise.all([getSources(), getProjects()]);
    data = { sources, project: await pickProject(projects) };
  } catch (e) {
    return <DataError error={e} />;
  }
  const { sources, project } = data;
  const query = (q ?? "").trim().toLowerCase();
  const list = sources
    .filter((s) => hasPdf(s) && s.classification?.decision?.status !== "excluded")
    .filter((s) => !project || s.projectId === project.id || !sources.some((x) => x.projectId === project.id && hasPdf(x)))
    .filter((s) => !query || `${s.title} ${s.bib?.authors ?? ""}`.toLowerCase().includes(query))
    .sort((a, b) => (b.classification?.relevance ?? 0) - (a.classification?.relevance ?? 0) || a.title.localeCompare(b.title, "ko"));
  const cur = list.find((s) => s.id === id) ?? list[0];

  if (!list.length)
    return (
      <p className="text-sm text-muted-foreground">
        원문이 연결된 자료가 없어요 ·{" "}
        <Link href="/originals" className="underline">
          원문 PDF 연결
        </Link>
      </p>
    );
  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-2">
        <form className="flex">
          <input name="q" defaultValue={q} placeholder={`제목·저자 검색 (${list.length}개)`} className="h-9 w-full rounded-lg border bg-card px-3 text-sm" aria-label="원문 검색" />
        </form>
        <ul className="flex max-h-[75vh] flex-col overflow-y-auto rounded-xl border bg-card">
          {list.map((s) => (
            <li key={s.id}>
              <Link
                href={`/viewer?id=${s.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                className={cn("flex items-start gap-2 border-b px-3 py-2 text-sm last:border-0 hover:bg-accent/50", s.id === cur?.id && "bg-secondary font-medium")}
              >
                <GradeBadge grade={s.classification?.relevance} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2">{s.title}</span>
                  <span className="block text-xs font-normal text-muted-foreground">{[s.bib?.authors, s.bib?.year, s.bib?.materialType].filter(Boolean).join(" · ")}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {cur && (
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/sources/${cur.id}`} className="min-w-0 flex-1 truncate font-heading text-lg font-semibold hover:underline">
              {cur.title}
            </Link>
            <ShareButton kind="source" id={cur.id} title={cur.title} online={ONLINE} />
          </div>
          {cur.classification?.summary && <p className="text-sm text-muted-foreground">{cur.classification.summary}</p>}
          <PdfViewer key={cur.id} sourceId={cur.id} pdf={cur.bib?.pdf} legacyPath={cur.bib?.originalPdf} online={ONLINE} defaultOpen />
        </div>
      )}
    </div>
  );
}
