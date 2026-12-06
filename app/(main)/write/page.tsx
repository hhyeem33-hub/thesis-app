import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { DataError } from "@/components/data-error";
import { OutlineStudio } from "@/components/outline-studio";
import { PageHeader } from "@/components/page-header";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { buttonVariants } from "@/components/ui/button";
import { WriteEditor, type WriteStep } from "@/components/write-editor";
import { getAiKeyStatus } from "@/lib/ai";
import { chapterOutline } from "@/lib/chapter-draft";
import { pickProject } from "@/lib/current-project";
import { ONLINE } from "@/lib/db";
import { emptyDoc, getDoc, listDrafts, listVersions } from "@/lib/documents";
import { listTemplates } from "@/lib/hwpx";
import { getSources } from "@/lib/sources";
import { getProjects } from "@/lib/store";
import { outlineHeadings } from "@/lib/writing";

type Step = WriteStep | "outline";
const STEPS: Record<Step, { title: string; note: string }> = {
  outline: { title: "① 목차", note: "자료 분석을 근거로 AI가 비평 → 내 의견 → AI 수정 → 승인." },
  abstract: { title: "② 국문초록·주제어", note: "제목·이름과 초록·주제어를 써요. 본문을 근거로 AI 초안을 받을 수 있어요." },
  chapters: { title: "③ 장별 집필", note: "채택 자료의 원문과 분석 결과만 근거로 장마다 AI 초안을 받아 고쳐 써요." },
  review: { title: "④ AI 검토", note: "중복 · 계획형 문장 · 근거 없는 주장을 찾아요. 누르면 그 문장으로 가요." },
  export: { title: "⑥ 출력", note: "PDF · DOCX · HWPX로 내보내요." },
  feedback: { title: "⑦ 교수님 피드백 반영", note: "피드백을 고칠 목록으로 나누고, 고친 것은 체크해요 (히스토리에 남음)." },
};
const stepOf = (s?: string): Step => (s && s in STEPS ? (s as Step) : "chapters");

export default function WritePage({ searchParams }: { searchParams: Promise<{ project?: string; step?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<ProjectsSkeleton />}>
        <WriteContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function WriteContent({ searchParams }: { searchParams: Promise<{ project?: string; step?: string }> }) {
  await connection();
  const { project: wanted, step: rawStep } = await searchParams;
  const step = stepOf(rawStep);
  let data;
  try {
    const projects = await getProjects();
    const project = await pickProject(projects, wanted);
    if (project) {
      const [doc, sources, versions, drafts, templates, key] = await Promise.all([
        getDoc(project.id),
        getSources(),
        listVersions(project.id),
        listDrafts(),
        ONLINE ? Promise.resolve([]) : listTemplates(),
        getAiKeyStatus(),
      ]);
      const { outline } = await chapterOutline(project.id);
      data = { project, doc, sources, versions, drafts, templates, outline, hasKey: key.source !== "none" };
    }
  } catch (e) {
    return <DataError error={e} />;
  }
  const header = <PageHeader title={STEPS[step].title} description={STEPS[step].note} />;
  if (!data)
    return (
      <>
        {header}
        <Link href="/projects" className={buttonVariants({ size: "sm", variant: "outline", className: "w-fit" })}>
          프로젝트 만들기
        </Link>
      </>
    );
  const { project, doc, sources, versions, drafts, templates, outline, hasKey } = data;
  const d = doc ?? emptyDoc(project.id, "");

  if (step === "outline") {
    // 처음엔 본문의 장·절 제목, 없으면 연구 설정의 목차
    const fromBody = outlineHeadings(d.body).join("\n");
    const fallback = fromBody || outline.map((o) => `# ${o}`).join("\n");
    return (
      <>
        {header}
        <OutlineStudio key={project.id} projectId={project.id} initial={d.outlinePlan} fallback={fallback} hasKey={hasKey} />
      </>
    );
  }
  return (
    <>
      {header}
      <WriteEditor
        key={project.id}
        step={step}
        hasKey={hasKey}
        initialDoc={d}
        sources={sources.map(({ id, title, origin, type, bib }) => ({ id, title, origin, type, bib }))}
        initialVersions={versions}
        drafts={drafts.filter((x) => !x.projectId || x.projectId === project.id)}
        templates={templates}
        online={ONLINE}
        outline={outline}
        adoptedCount={sources.filter((s) => s.classification?.decision?.status === "adopted").length}
      />
    </>
  );
}
