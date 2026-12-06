import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Check, ChevronRight, Circle } from "lucide-react";
import { CountUp } from "@/components/count-up";
import { DataError } from "@/components/data-error";
import { PageHeader } from "@/components/page-header";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { ProgressKanban, type ProgressCard } from "@/components/progress-kanban";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { countChars } from "@/lib/bib";
import { pickProject } from "@/lib/current-project";
import { getDoc } from "@/lib/documents";
import { hasPdf } from "@/lib/pdf-link";
import { getStages } from "@/lib/progress";
import { getProjectResearch } from "@/lib/research";
import { getSources } from "@/lib/sources";
import { getProjects } from "@/lib/store";
import { cn } from "@/lib/utils";
import { pagesOf, TARGET_PAGES } from "@/lib/writing";

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<ProjectsSkeleton />}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}

function Stat({ label, value, unit, note, href }: { label: string; value: number; unit?: string; note?: string; href: string }) {
  return (
    <Link href={href}>
      <Card className="h-full transition-colors hover:bg-accent/40">
        <CardHeader>
          <CardDescription>{label}</CardDescription>
          <CardTitle className="font-heading text-3xl tabular-nums">
            <CountUp value={value} decimals={Number.isInteger(value) ? 0 : 1} />
            {unit && <span className="ml-1 text-base font-normal text-muted-foreground">{unit}</span>}
          </CardTitle>
        </CardHeader>
        {note && <CardContent className="text-xs text-muted-foreground">{note}</CardContent>}
      </Card>
    </Link>
  );
}

async function DashboardContent() {
  await connection();
  let data;
  try {
    const projects = await getProjects();
    const project = await pickProject(projects);
    const [sources, stages, docs, research] = await Promise.all([
      getSources(),
      getStages(),
      Promise.all(projects.map((p) => getDoc(p.id).catch(() => null))),
      project ? getProjectResearch(project.id) : null,
    ]);
    data = { projects, project, sources, stages, docs, research };
  } catch (e) {
    return <DataError error={e} />;
  }
  const { projects, project, sources, stages, docs, research } = data;
  if (!project)
    return (
      <>
        <PageHeader title="대시보드" description="프로젝트를 먼저 만들어요." />
        <Link href="/projects" className="w-fit rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
          프로젝트 만들기
        </Link>
      </>
    );

  const doc = docs[projects.indexOf(project)];
  const mine = sources.filter((s) => s.projectId === project.id);
  const active = mine.filter((s) => s.classification?.decision?.status !== "excluded");
  const withPdf = active.filter(hasPdf).length;
  const decided = mine.filter((s) => s.classification?.decision?.status).length;
  const judged = mine.filter((s) => (s.classification?.relevance ?? 0) > 0).length;
  const adopted = mine.filter((s) => s.classification?.decision?.status === "adopted");
  const adoptedNoPdf = adopted.filter((s) => !hasPdf(s)).length;
  const chars = countChars(doc?.body ?? "");
  const pages = pagesOf(chars);
  const needs = (doc?.body.match(/\[보완 필요\]/g) ?? []).length;
  const feedbackLeft = (doc?.feedback ?? []).filter((f) => !f.doneAt).length;

  // 작업 흐름 4단계 (끝났는지)
  const flow = [
    { title: "자료 수집", href: "/sources/new", done: mine.length >= 10, note: `자료 ${mine.length}개` },
    { title: "자료 분석", href: "/sources", done: mine.length > 0 && decided === mine.length, note: `분석 완료 ${decided}/${mine.length}` },
    { title: "AI 집필", href: "/write?step=outline", done: pages >= TARGET_PAGES || !!doc?.marks?.finalAt, note: `${pages}/${TARGET_PAGES}쪽` },
    { title: "출력", href: "/write?step=export", done: !!doc?.marks?.formatAt, note: doc?.marks?.formatAt ? "내보냄" : "아직" },
  ];
  const current = flow.findIndex((f) => !f.done);

  // 지금 할 일 (위에서부터 차례로)
  const todo: { label: string; done: boolean; href: string }[] = [
    { label: "연구 주제·연구 질문 적기", done: !!(research?.purpose && research.questions.length), href: "/research" },
    { label: `자료 10개 이상 모으기 (${mine.length}개)`, done: mine.length >= 10, href: "/sources/new" },
    { label: `AI 판단 받기 (남은 ${mine.length - judged}개)`, done: mine.length > 0 && judged === mine.length, href: "/classify" },
    { label: `채택·보류·제외 정하기 (남은 ${mine.length - decided}개)`, done: mine.length > 0 && decided === mine.length, href: "/sources?view=kanban" },
    { label: `채택 자료 원문 PDF 연결 (없음 ${adoptedNoPdf}개)`, done: adopted.length > 0 && adoptedNoPdf === 0, href: "/originals" },
    { label: "목차 승인", done: !!doc?.outlinePlan?.approvedAt, href: "/write?step=outline" },
    { label: "국문초록·주제어", done: !!(doc?.abstract?.trim() && doc?.keywords?.trim()), href: "/write?step=abstract" },
    { label: `본문 ${TARGET_PAGES}쪽 채우기 (${pages}쪽)`, done: pages >= TARGET_PAGES, href: "/write" },
    { label: `[보완 필요] 채우기 (${needs}곳)`, done: chars > 0 && needs === 0, href: "/write" },
    { label: "AI 검토", done: !!doc?.review, href: "/write?step=review" },
    { label: "최종 원고 확인", done: !!doc?.marks?.finalAt, href: "/final" },
    { label: "출력 (PDF·DOCX·HWPX)", done: !!doc?.marks?.formatAt, href: "/write?step=export" },
    ...(doc?.feedback?.length ? [{ label: `교수님 피드백 반영 (남은 ${feedbackLeft}개)`, done: feedbackLeft === 0, href: "/write?step=feedback" }] : []),
  ];
  const next = todo.findIndex((t) => !t.done);

  // 논문 진행 칸반: 저장한 단계가 없으면 원고가 있으면 ‘초안’, 없으면 ‘자료 모으기’
  const progress: ProgressCard[] = projects.map((p, i) => {
    const body = docs[i]?.body ?? "";
    return { id: p.id, name: p.name, stage: stages[p.id] ?? (body.trim() ? "draft" : "collect"), sources: sources.filter((s) => s.projectId === p.id).length, chars: countChars(body) };
  });

  return (
    <>
      <PageHeader title="대시보드" description={project.name} />

      <nav aria-label="작업 흐름" className="flex flex-wrap items-center gap-1.5 rounded-xl border bg-card p-2">
        {flow.map((f, i) => (
          <div key={f.title} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight className="size-4 text-gold" />}
            <Link
              href={f.href}
              className={cn(
                "flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-accent",
                i === current && "bg-primary text-primary-foreground hover:bg-primary/90"
              )}
            >
              {f.done ? <Check className="size-4 text-success" /> : <Circle className="size-3.5 opacity-60" />}
              <span className="font-semibold">{f.title}</span>
              <span className={cn("text-xs", i === current ? "opacity-80" : "text-muted-foreground")}>{f.note}</span>
            </Link>
          </div>
        ))}
      </nav>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="자료" value={mine.length} unit="개" note={`제외 ${mine.length - active.length}개`} href="/sources" />
        <Stat label="원문 확보" value={withPdf} unit="개" note={`서지정보만 ${active.length - withPdf}개`} href="/originals" />
        <Stat label="분석 완료" value={decided} unit={`/ ${mine.length}`} note={`AI 판단 ${judged}개 · 채택 ${adopted.length}개`} href="/sources" />
        <Stat label="원고" value={pages} unit={`/ ${TARGET_PAGES}쪽`} note={`${chars.toLocaleString()}자 · 학술지 기준`} href="/write" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card>
          <CardHeader>
            <CardTitle>지금 할 일</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col">
              {todo.map((t, i) => (
                <li key={t.label}>
                  <Link
                    href={t.href}
                    className={cn("flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-accent", i === next && "bg-secondary font-semibold")}
                  >
                    <span className={cn("flex size-5 shrink-0 items-center justify-center rounded border", t.done ? "border-success bg-success text-white" : "border-input")}>
                      {t.done && <Check className="size-3.5" />}
                    </span>
                    <span className={cn("flex-1", t.done && "text-muted-foreground line-through")}>{t.label}</span>
                    {i === next && <ArrowRight className="size-4 text-primary" />}
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>논문 진행 칸반</CardTitle>
          </CardHeader>
          <CardContent>
            <ProgressKanban projects={progress} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
