import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Check, ChevronRight, Circle } from "lucide-react";
import { CountUp } from "@/components/count-up";
import { DataError } from "@/components/data-error";
import { PageHeader } from "@/components/page-header";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { countChars } from "@/lib/bib";
import { pickProject } from "@/lib/current-project";
import { getDoc } from "@/lib/documents";
import { hasPdf } from "@/lib/pdf-link";
import { getProjectResearch } from "@/lib/research";
import { getSources } from "@/lib/sources";
import { getProjects } from "@/lib/store";
import { cn } from "@/lib/utils";
import { chapterChars, PAGE_CHARS, pagesOf, TARGET_PAGES } from "@/lib/writing";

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
    const [sources, doc, research] = await Promise.all([
      getSources(),
      project ? getDoc(project.id).catch(() => null) : null,
      project ? getProjectResearch(project.id) : null,
    ]);
    data = { project, sources, doc, research };
  } catch (e) {
    return <DataError error={e} />;
  }
  const { project, sources, doc, research } = data;
  if (!project)
    return (
      <>
        <PageHeader title="대시보드" description="프로젝트를 먼저 만들어요." />
        <Link href="/projects" className="w-fit rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
          프로젝트 만들기
        </Link>
      </>
    );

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

  // 다음에 할 일 하나 (위에서부터 차례로 첫 번째 안 한 것)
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
  const next = todo.find((t) => !t.done);

  // 장별 원고 진행 (목표: 분량 설정의 장별 글자 수, 없으면 20쪽을 장 수로 나눔)
  const chapters = chapterChars(doc?.body ?? "");
  const goalPages = (i: number) => {
    const t = doc?.plan?.targets?.[i];
    return t ? Math.max(1, Math.round(t / PAGE_CHARS)) : Math.max(1, Math.round(TARGET_PAGES / Math.max(chapters.length, 1)));
  };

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
        {next && (
          <Link href={next.href} className="ml-auto flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-primary hover:bg-accent">
            다음: {next.label}
            <ArrowRight className="size-4" />
          </Link>
        )}
      </nav>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="자료" value={mine.length} unit="개" note={`제외 ${mine.length - active.length}개`} href="/sources" />
        <Stat label="원문 확보" value={withPdf} unit="개" note={`서지정보만 ${active.length - withPdf}개`} href="/originals" />
        <Stat label="분석 완료" value={decided} unit={`/ ${mine.length}`} note={`AI 판단 ${judged}개 · 채택 ${adopted.length}개`} href="/sources" />
        <Stat label="원고" value={pages} unit={`/ ${TARGET_PAGES}쪽`} note={`${chars.toLocaleString()}자 · 학술지 기준`} href="/write" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>장별 원고</CardTitle>
        </CardHeader>
        <CardContent>
          {chapters.length ? (
            <ul className="flex flex-col gap-3">
              {chapters.map((c, i) => {
                const p = pagesOf(c.chars);
                const goal = goalPages(i);
                return (
                  <li key={`${i}-${c.title}`} className="grid grid-cols-[minmax(0,14rem)_minmax(0,1fr)_5.5rem] items-center gap-3 text-sm">
                    <span className="truncate font-medium" title={c.title}>{c.title}</span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-secondary">
                      <span className={cn("block h-full rounded-full", p >= goal ? "bg-success" : "bg-primary")} style={{ width: `${Math.min(100, (p / goal) * 100)}%` }} />
                    </span>
                    <span className="text-right tabular-nums text-muted-foreground">
                      {p} / {goal}쪽
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              아직 원고가 없어요 ·{" "}
              <Link href="/write?step=outline" className="text-primary underline">
                목차부터 만들기
              </Link>
            </p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
