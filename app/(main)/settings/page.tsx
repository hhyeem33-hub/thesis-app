import { Suspense } from "react";
import { connection } from "next/server";
import { AiSettingsCard } from "@/components/ai-settings-card";
import { KciSettingsCard } from "@/components/kci-settings-card";
import { PasswordCard } from "@/components/password-card";
import { currentUser } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { SettingsSkeleton } from "@/components/page-skeletons";
import { SettingsForm } from "@/components/settings-form";
import { getAiKeyStatus } from "@/lib/ai";
import { ONLINE } from "@/lib/db";
import { getKciKeyStatus } from "@/lib/kci";
import { getSettings } from "@/lib/store";

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="경로·키"
        description="옵시디언·드라이브 폴더 위치와 AI·KCI 키를 넣어요."
      />
      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}

async function SettingsContent() {
  await connection();
  const user = await currentUser();
  return (
    <div className="flex flex-col gap-4">
      {user && <PasswordCard email={user.email} />}
      <SettingsForm initial={await getSettings()} />
      <AiSettingsCard status={await getAiKeyStatus()} onVercel={ONLINE} />
      <KciSettingsCard status={await getKciKeyStatus()} online={ONLINE} />
    </div>
  );
}
