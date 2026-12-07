import { Suspense } from "react";
import { Laptop } from "lucide-react";
import { connection } from "next/server";
import { AiDraftDialog } from "@/components/ai-draft-dialog";
import { AiWritingGuide } from "@/components/ai-writing-guide";
import { NewProjectDialog } from "@/components/new-project-dialog";
import { PageHeader } from "@/components/page-header";
import { ProjectsSkeleton } from "@/components/page-skeletons";
import { ProjectsTable } from "@/components/projects-table";
import { ProjectVisibility } from "@/components/project-visibility";
import { getHiddenProjectIds } from "@/lib/hidden-projects";
import { getAiKeyStatus } from "@/lib/ai";
import { ONLINE } from "@/lib/db";
import { countAiDocs } from "@/lib/folders";
import { getProjects } from "@/lib/store";
import type { Project } from "@/lib/types";

export default function ProjectsPage() {
  return (
    <Suspense fallback={<ProjectsSkeleton />}>
      <ProjectsContent />
    </Suspense>
  );
}

async function ProjectsContent() {
  await connection();
  let projects: Project[];
  try {
    projects = await getProjects();
  } catch (e) {
    // 온라인에서 슈파베이스 표가 아직 없거나 연결이 안 될 때
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="프로젝트" description="만든 프로젝트 (최신순)" />
        <p className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
          프로젝트 기록을 불러오지 못했어요. 슈파베이스에 표가 만들어졌는지 확인해 주세요.
          <br />
          <span className="text-xs">{e instanceof Error ? e.message : String(e)}</span>
        </p>
      </div>
    );
  }
  const keyStatus = await getAiKeyStatus();
  const hiddenIds = await getHiddenProjectIds();
  const shown = projects.filter((p) => !hiddenIds.has(p.id));
  const rows = await Promise.all(
    shown.map(async (p) => ({ ...p, aiDocCount: await countAiDocs(p) }))
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="프로젝트"
        description="만든 프로젝트 (최신순)"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <AiDraftDialog
              projects={projects.map((p) => ({ id: p.id, name: p.name }))}
              hasKey={keyStatus.source !== "none"}
              onVercel={ONLINE}
            />
            <NewProjectDialog existingNames={projects.map((p) => p.name)} online={ONLINE} />
          </div>
        }
      />
      {ONLINE && (
        <p className="inline-flex items-start gap-2 rounded-lg bg-gold/15 px-4 py-3 text-sm">
          <Laptop className="mt-0.5 size-4 shrink-0" />
          <span>
            옵시디언·드라이브 폴더는 내 컴퓨터에서만 만들어져요.
          </span>
        </p>
      )}
      <ProjectsTable projects={rows} online={ONLINE} />
      <ProjectVisibility
        shown={shown.map((p) => ({ id: p.id, name: p.name }))}
        hidden={projects.filter((p) => hiddenIds.has(p.id)).map((p) => ({ id: p.id, name: p.name }))}
      />
      <AiWritingGuide projectName={projects[0]?.name ?? "프로젝트 이름"} />
    </div>
  );
}
