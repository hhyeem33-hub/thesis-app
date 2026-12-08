import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { savedKciIds } from "@/app/kci-actions";
import { DataError } from "@/components/data-error";
import { PageHeader } from "@/components/page-header";
import { SettingsSkeleton } from "@/components/page-skeletons";
import { SourceIntake } from "@/components/source-intake";
import { getAiKeyStatus } from "@/lib/ai";
import { ONLINE } from "@/lib/db";
import { canUseKciApi } from "@/lib/kci";
import { googleConfig } from "@/lib/google";
import { getProjects, getSettings, isDirectory } from "@/lib/store";
import { pickProject } from "@/lib/current-project";

export default function NewSourcePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="자료 넣기"
        description="넣은 자료는 바로 AI가 판단해요."
      />
      {/* 자료 수집 경로 한 줄 안내 */}
      <p className="-mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-secondary/60 px-3 py-2 text-sm">
        <span className="font-medium">자료 모으는 길</span>
        <span>
          ① <b>KCI 검색</b> — 아래 ‘KCI’ 탭에서 앱 안 검색 → 내 자료에 추가
        </span>
        <span aria-hidden className="text-muted-foreground">→</span>
        <span>
          ② <b>드라이브 원문 PDF</b> —{" "}
          <Link href="/originals" className="underline underline-offset-2">
            원문 PDF 연결
          </Link>
        </span>
        <span aria-hidden className="text-muted-foreground">→</span>
        <span>
          ③ <b>직접 추가</b> — 링크·엑셀·PDF 탭
        </span>
      </p>
      <Suspense fallback={<SettingsSkeleton />}>
        <NewSourceContent />
      </Suspense>
    </div>
  );
}

async function NewSourceContent() {
  await connection();
  let data;
  try {
    data = await Promise.all([
      getProjects(),
      getAiKeyStatus(),
      canUseKciApi(),
      savedKciIds(),
      ONLINE ? false : getSettings().then((s) => (s.driveRootPath ? isDirectory(s.driveRootPath) : false)),
    ]);
  } catch (e) {
    return <DataError error={e} />;
  }
  const [projects, key, apiReady, saved, driveFolder] = data;
  const current = await pickProject(projects);
  return (
    <SourceIntake
      key={current?.id ?? "none"}
      currentProjectId={current?.id ?? ""}
      projects={projects.map((p) => ({ id: p.id, name: p.name }))}
      hasKey={key.source !== "none" || ONLINE}
      online={ONLINE}
      kci={{ apiReady, saved }}
      google={googleConfig()}
      driveFolder={driveFolder}
    />
  );
}
