import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Check, ChevronRight, Circle, CircleAlert, Compass, ExternalLink } from "lucide-react";
import { CountUp } from "@/components/count-up";
import { DataError } from "@/components/data-error";
import { PageHeader } from "@/components/page-header";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { countChars } from "@/lib/bib";
import { citesOf } from "@/lib/notes";
import { pickProject } from "@/lib/current-project";
import { getDoc } from "@/lib/documents";
import { guessRegion } from "@/lib/material-type";
import { ONLINE } from "@/lib/online";
import { driveViewUrl, hasPdf } from "@/lib/pdf-link";
import { MIN_PERSPECTIVE, perspectiveLine, perspectiveReady } from "@/lib/perspective";
import { getProjectResearch } from "@/lib/research";
import { getSources } from "@/lib/sources";
import { getProjects } from "@/lib/store";
import { cn } from "@/lib/utils";
import { chapterChars, DOC_KIND_LABEL, goalPagesOf, pageCharsOf, pagesOf, recommendedRefs } from "@/lib/writing";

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
      <Card className="h-full transition-colors hover:bg-white/90">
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
  const pvLine = perspectiveLine(research?.perspective);
  const pvReady = perspectiveReady(research?.perspective);
  if (!project)
    return (
      <>
        <PageHeader title="대시보드" description="프로젝트를 먼저 만들어요." />
        <Link href="/projects" className="jelly jelly-primary w-fit rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground">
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
  const kind = doc?.plan?.kind;
  const pages = pagesOf(chars, kind);
  const TARGET_PAGES = goalPagesOf(doc?.plan);
  // 참고문헌 = 원고 각주에 쓴 자료 수 (같은 자료는 한 번) · 권장 편수는 글 종류 기본값
  const refCount = new Set((doc?.footnotes ?? []).flatMap((f) => citesOf(f).map((c) => c.sourceId))).size;
  const refRec = recommendedRefs(kind); // 분량 설정의 목표 쪽수 (없으면 20쪽)
  // 본문 목표 쪽수 = 장별 목표의 합 (초록·목차·참고문헌 빼고). 장별 목표가 없으면 전체 목표
  const bodyGoal = doc?.plan?.targets?.length ? Math.round(doc.plan.targets.reduce((a, b) => a + b, 0) / pageCharsOf(kind)) : TARGET_PAGES;
  const needs = (doc?.body.match(/\[보완 필요\]/g) ?? []).length;
  const feedbackLeft = (doc?.feedback ?? []).filter((f) => !f.doneAt).length;

  // 작업 흐름 5단계 (끝났는지) — 사이드바 ①~⑤ 메뉴와 같은 순서
  const designed = !!(research?.purpose && research.questions.length) && !!doc?.outlinePlan?.approvedAt;
  const flow = [
    { title: "① 연구 설계", href: "/research", done: designed, note: doc?.outlinePlan?.approvedAt ? "목차 승인" : "주제·목차" },
    { title: "② 자료 수집", href: "/sources/new", done: mine.length >= 10, note: `자료 ${mine.length}개` },
    { title: "③ 자료 분석", href: "/sources", done: mine.length > 0 && decided === mine.length, note: `분석 ${decided}/${mine.length}` },
    { title: "④ 챕터 집필", href: "/write", done: pages >= bodyGoal || !!doc?.marks?.finalAt, note: `본문 ${pages}/${bodyGoal}쪽` },
    { title: "⑤ 통합 집필", href: "/final", done: !!doc?.marks?.formatAt, note: doc?.marks?.formatAt ? "내보냄" : "초록·출력" },
  ];
  const current = flow.findIndex((f) => !f.done);

  // 다음에 할 일 하나 (위에서부터 차례로 첫 번째 안 한 것)
  const todo: { label: string; done: boolean; href: string }[] = [
    { label: "연구 주제·연구 질문 적기", done: !!(research?.purpose && research.questions.length), href: "/research" },
    { label: "목차 승인", done: !!doc?.outlinePlan?.approvedAt, href: "/write?step=outline" },
    { label: `자료 10개 이상 모으기 (${mine.length}개)`, done: mine.length >= 10, href: "/sources/new" },
    { label: `AI 판단 받기 (남은 ${mine.length - judged}개)`, done: mine.length > 0 && judged === mine.length, href: "/classify" },
    { label: `채택·보류·제외 정하기 (남은 ${mine.length - decided}개)`, done: mine.length > 0 && decided === mine.length, href: "/sources" },
    { label: `채택 자료 원문 PDF 연결 (없음 ${adoptedNoPdf}개)`, done: adopted.length > 0 && adoptedNoPdf === 0, href: "/originals" },
    { label: `본문 ${bodyGoal}쪽 채우기 (${pages}쪽)`, done: pages >= bodyGoal, href: "/write" },
    { label: `[보완 필요] 채우기 (${needs}곳)`, done: chars > 0 && needs === 0, href: "/write" },
    { label: "AI 검토", done: !!doc?.review, href: "/write?step=review" },
    { label: "최종 원고 확인", done: !!doc?.marks?.finalAt, href: "/final" },
    { label: "국문초록·주제어", done: !!(doc?.abstract?.trim() && doc?.keywords?.trim()), href: "/write?step=abstract" },
    { label: "출력 (PDF·DOCX·HWPX)", done: !!doc?.marks?.formatAt, href: "/write?step=export" },
    ...(doc?.feedback?.length ? [{ label: `교수님 피드백 반영 (남은 ${feedbackLeft}개)`, done: feedbackLeft === 0, href: "/write?step=feedback" }] : []),
  ];
  const next = todo.find((t) => !t.done);

  // 장별 원고 진행 (목표: 분량 설정의 장별 글자 수, 없으면 목표 쪽수를 장 수로 나눔)
  const chapters = chapterChars(doc?.body ?? "");
  const goalPages = (i: number) => {
    const t = doc?.plan?.targets?.[i];
    return t ? Math.max(1, Math.round(t / pageCharsOf(kind))) : Math.max(1, Math.round(TARGET_PAGES / Math.max(chapters.length, 1)));
  };

  // 한국 · 중국 자료 비교 (드라이브 폴더의 국내/중국, 없으면 제목 글자로)
  const region = (s: (typeof mine)[number]) => {
    const p = s.bib?.pdf?.path ?? s.bib?.category ?? "";
    return /(^|\/|\s)중국(\/|\s|$)/.test(p) ? "중국" : /(^|\/|\s)국내(\/|\s|$)/.test(p) ? "국내" : guessRegion(s);
  };
  const KINDS = [
    { label: "학위논문", types: ["학위논문"] },
    { label: "학술지", types: ["학술지논문"] },
    { label: "보고서", types: ["보고서·통계"] },
    { label: "기사", types: ["신문기사·웹자료"] },
  ];
  const compare = KINDS.map((k) => {
    const list = active.filter((s) => k.types.includes(s.bib?.materialType ?? ""));
    return { label: k.label, kr: list.filter((s) => region(s) === "국내").length, cn: list.filter((s) => region(s) === "중국").length };
  });
  const compareMax = Math.max(1, ...compare.flatMap((c) => [c.kr, c.cn]));

  // AI 관련도 분포 (1~5등급, 제외한 자료 빼고)
  const grades = [5, 4, 3, 2, 1].map((g) => ({ g, n: active.filter((s) => s.classification?.relevance === g).length }));
  const graded = grades.reduce((a, b) => a + b.n, 0);
  const avg = graded ? grades.reduce((a, b) => a + b.g * b.n, 0) / graded : 0;
  const gradeMax = Math.max(1, ...grades.map((x) => x.n));

  // 핵심 선행연구 TOP 5: 학술지·학위논문 중 관련도 높은 순 (채택 먼저, 최신 먼저)
  const top = active
    .filter((s) => ["학술지논문", "학위논문"].includes(s.bib?.materialType ?? "") && (s.classification?.relevance ?? 0) > 0)
    .sort(
      (a, b) =>
        (b.classification?.relevance ?? 0) - (a.classification?.relevance ?? 0) ||
        Number(b.classification?.decision?.status === "adopted") - Number(a.classification?.decision?.status === "adopted") ||
        (b.bib?.year ?? "").localeCompare(a.bib?.year ?? "")
    )
    .slice(0, 5);
  const openHref = (s: (typeof mine)[number]) =>
    s.bib?.pdf?.driveId ? driveViewUrl(s.bib.pdf.driveId) : !ONLINE && (s.bib?.pdf?.path || s.bib?.originalPdf) ? `/api/sources/pdf/${s.id}` : hasPdf(s) ? `/viewer?id=${s.id}` : null;

  return (
    <>
      <PageHeader title="대시보드" description={`${project.name} · 지금 ${current < 0 ? "모든 단계 완료" : `${current + 1}단계 ${flow[current].title.slice(2)}`}`} />

      <nav aria-label="작업 흐름" className="flex flex-wrap items-center gap-1.5 rounded-full border border-jelly/50 bg-card p-1.5 shadow-(--soft-shadow) backdrop-blur-md">
        {flow.map((f, i) => (
          <div key={f.title} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight className="size-4 text-gold" />}
            <Link
              href={f.href}
              className={cn(
                "jelly flex items-center gap-2 rounded-full px-3 py-2 text-sm hover:bg-accent",
                i === current && "jelly-primary bg-primary text-primary-foreground hover:bg-primary"
              )}
            >
              {f.done ? <Check className="size-4 text-success" /> : <Circle className="size-3.5 opacity-60" />}
              <span className="font-semibold">{f.title}</span>
              <span className={cn("text-xs", i === current ? "opacity-80" : "text-muted-foreground")}>{f.note}</span>
            </Link>
          </div>
        ))}
        {next && (
          <Link href={next.href} className="jelly ml-auto flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-primary hover:bg-accent">
            다음: {next.label}
            <ArrowRight className="size-4" />
          </Link>
        )}
      </nav>

      {/* 나의 관점 한 줄 (주장 → 이유 → 보여 줄 것 중 먼저 있는 것). 누르면 ① 연구 설계 카드에서 고침 */}
      {pvLine ? (
        <Link
          href="/research"
          title="① 연구 설계에서 고치기"
          className="jelly flex items-center gap-2 rounded-full border border-jelly/50 bg-card px-4 py-2 text-sm hover:bg-accent"
        >
          <Compass className="size-4 shrink-0 text-primary" />
          <span className="shrink-0 font-semibold">나의 관점</span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{pvLine}</span>
          {!pvReady && (
            <span className="shrink-0 rounded-full bg-gold/20 px-2 py-0.5 text-xs font-medium">{MIN_PERSPECTIVE}자 미만 — 더 적어야 집필 가능</span>
          )}
          <ChevronRight className="size-4 shrink-0 text-gold" />
        </Link>
      ) : (
        <Link href="/research" className="jelly flex items-center gap-2 rounded-full border border-gold/60 bg-gold/10 px-4 py-2 text-sm hover:bg-gold/20">
          <CircleAlert className="size-4 shrink-0 text-gold" />
          <span className="font-semibold">나의 관점이 아직 없어요</span>
          <span className="text-muted-foreground">— 적어야 ④ 챕터 집필·⑤ 통합 집필을 시작할 수 있어요</span>
          <ChevronRight className="ml-auto size-4 shrink-0 text-gold" />
        </Link>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="자료" value={mine.length} unit="개" note={`제외 ${mine.length - active.length}개`} href="/sources" />
        <Stat label="원문 확보" value={withPdf} unit="개" note={`서지정보만 ${active.length - withPdf}개`} href="/originals" />
        <Stat label="분석 완료" value={decided} unit={`/ ${mine.length}`} note={`AI 판단 ${judged}개 · 채택 ${adopted.length}개`} href="/sources" />
        <Stat
          label="원고"
          value={pages}
          unit={`/ ${TARGET_PAGES}쪽`}
          note={`본문 ${chars.toLocaleString()}자${bodyGoal !== TARGET_PAGES ? ` · 본문 목표 ${bodyGoal}쪽` : ""} · ${kind ? DOC_KIND_LABEL[kind] : "학술지 논문"} 기준 · 참고문헌 ${refCount} / 권장 ${refRec.text}${refCount < refRec.min ? ` (${refRec.min - refCount}편 더)` : " ✓"}`}
          href="/write"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>한국 · 중국 자료 비교</CardTitle>
            <CardDescription className="flex gap-3 text-xs">
              <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-primary" /> 국내</span>
              <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-gold" /> 중국</span>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {compare.some((c) => c.kr || c.cn) ? (
              <ul className="flex flex-col gap-3">
                {compare.map((c) => (
                  <li key={c.label} className="grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-3 text-sm">
                    <span className="font-medium">{c.label}</span>
                    <span className="flex flex-col gap-1">
                      {[
                        { n: c.kr, cls: "bg-primary", who: "국내" },
                        { n: c.cn, cls: "bg-gold", who: "중국" },
                      ].map((x) => (
                        <span key={x.who} className="flex items-center gap-2" title={`${c.label} ${x.who} ${x.n}개`}>
                          <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-secondary">
                            <span className={cn("block h-full rounded-full", x.cls)} style={{ width: `${(x.n / compareMax) * 100}%` }} />
                          </span>
                          <span className="w-8 text-right text-xs tabular-nums text-muted-foreground">{x.n}</span>
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">아직 없음</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>AI 관련도 분포</CardTitle>
            <CardDescription className="text-xs">
              {graded ? <>평균 <b className="text-foreground tabular-nums">{avg.toFixed(1)}</b>등급 · 판단 {graded}개</> : "AI 판단 전"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {graded ? (
              <ul className="flex flex-col gap-2.5">
                {grades.map((x) => (
                  <li key={x.g} className="grid grid-cols-[3rem_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm">
                    <span className="font-medium tabular-nums">{x.g}등급</span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-secondary">
                      <span className={cn("block h-full rounded-full", x.g >= 4 ? "bg-primary" : x.g === 3 ? "bg-gold" : "bg-muted-foreground/40")} style={{ width: `${(x.n / gradeMax) * 100}%` }} />
                    </span>
                    <span className="text-right text-xs tabular-nums text-muted-foreground">{x.n}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">아직 없음</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>핵심 선행연구 TOP 5</CardTitle>
            <CardDescription className="text-xs">학술지·학위논문 중 AI 관련도 높은 순</CardDescription>
          </CardHeader>
          <CardContent>
            {top.length ? (
              <ol className="flex flex-col divide-y">
                {top.map((s, i) => {
                  const href = openHref(s);
                  return (
                    <li key={s.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-primary">{i + 1}</span>
                      <Link href={`/sources/${s.id}`} className="min-w-0 flex-1 hover:underline">
                        <span className="line-clamp-2 text-sm font-medium">{s.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {[s.bib?.authors || "저자 미상", s.bib?.year || "연도 미상"].join(" · ")} · 관련도 {s.classification?.relevance}
                        </span>
                      </Link>
                      {href ? (
                        <a href={href} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-accent">
                          원문 열기 <ExternalLink className="size-3" />
                        </a>
                      ) : (
                        <span className="shrink-0 px-2 py-1 text-xs text-muted-foreground">원문 없음</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">아직 없음</p>
            )}
          </CardContent>
        </Card>
        <Card>
        <CardHeader>
          <CardTitle>장별 원고 진행</CardTitle>
        </CardHeader>
        <CardContent>
          {chapters.length ? (
            <ul className="flex flex-col gap-3">
              {chapters.map((c, i) => {
                const p = pagesOf(c.chars, kind);
                const goal = goalPages(i);
                return (
                  <li key={`${i}-${c.title}`} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_5rem] items-center gap-3 text-sm">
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
      </div>
    </>
  );
}
