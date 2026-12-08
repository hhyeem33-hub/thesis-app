import { Suspense } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { GuestBanner } from "@/components/guest-banner";
import { GoogleLoginButton } from "@/components/google-login-button";
import { Hint } from "@/components/hint";
import { isGuest } from "@/lib/auth";
import { ONLINE } from "@/lib/online";
import { connection } from "next/server";
import { SidebarAccount, SidebarAccountSkeleton } from "@/components/sidebar-account";
import { NextStepButton, SectionTabs } from "@/components/section-tabs";
import { SidebarProjectPicker } from "@/components/sidebar-project-picker";
import { NewProjectDialog } from "@/components/new-project-dialog";
import { pickProject } from "@/lib/current-project";
import { getHiddenProjectIds } from "@/lib/hidden-projects";
import { getProjects } from "@/lib/store";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

/** 오른쪽 위: 둘러보기 중인 사람에게만 작은 구글 로그인 버튼 */
async function HeaderLogin() {
  await connection();
  if (!ONLINE || !(await isGuest())) return null;
  return <GoogleLoginButton />;
}

/** 사이드바 위쪽 프로젝트 고르기 */
async function ProjectPicker() {
  await connection();
  let projects: { id: string; name: string }[] = [];
  try {
    projects = (await getProjects()).map((p) => ({ id: p.id, name: p.name }));
  } catch {
    return null;
  }
  const current = await pickProject(projects);
  // 숨긴 프로젝트는 빼고 (지금 고른 것이면 그대로 보여 줌)
  const hidden = await getHiddenProjectIds();
  const shown = projects.filter((p) => !hidden.has(p.id) || p.id === current?.id);
  return (
    <>
      {projects.length > 0 && <SidebarProjectPicker projects={shown} current={current?.id ?? ""} />}
      {/* 프로젝트 고르기 바로 아래 [+ 새 연구 프로젝트] — 누르면 만들기 창 */}
      <NewProjectDialog sidebar existingNames={projects.map((p) => p.name)} online={ONLINE} />
    </>
  );
}

// 사이드바가 있는 앱 화면들. (로그인 전 둘러보기 화면 /welcome 은 이 밖에 있어서 사이드바 없이 보인다)
export default function MainLayout({ children }: LayoutProps<"/">) {
  return (
    <SidebarProvider>
      <AppSidebar
        picker={
          <Suspense fallback={<div className="mx-2 h-14" />}>
            <ProjectPicker />
          </Suspense>
        }
        footer={
          <Suspense fallback={<SidebarAccountSkeleton />}>
            <SidebarAccount />
          </Suspense>
        }
      />
      <SidebarInset className="min-w-0">
        <Suspense fallback={null}>
          <GuestBanner />
        </Suspense>
        <header className="flex h-14 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur">
          <Hint label="사이드바 접기/펼치기 (Ctrl+B)">
            <SidebarTrigger aria-label="사이드바 열기/닫기" />
          </Hint>
          <div className="ml-auto">
            <Suspense fallback={null}>
              <HeaderLogin />
            </Suspense>
          </div>
        </header>
        <main className="flex flex-1 flex-col p-6 md:p-10">
          <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col">
            <Suspense fallback={null}>
              <SectionTabs />
            </Suspense>
            {children}
            <Suspense fallback={null}>
              <NextStepButton />
            </Suspense>
          </div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
