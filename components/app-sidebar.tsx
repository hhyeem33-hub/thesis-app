"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { BookOpenCheck, Compass, FilePlus2, LayoutDashboard, Library, PenTool, Settings, type LucideIcon } from "lucide-react";
import { Logo } from "@/components/logo";
import { CIRCLED, SECTIONS, sectionOf } from "@/lib/sections";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  design: Compass,
  collect: FilePlus2,
  analyze: Library,
  chapter: PenTool,
  compose: BookOpenCheck,
  settings: Settings,
};

/** picker: 위쪽 프로젝트 고르기, footer: 아래 계정·연결 상태 — 서버에서 그려서 넘겨준다 */
export function AppSidebar({ picker, footer }: { picker?: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <Sidebar>
      <SidebarHeader className="gap-3 border-b border-sidebar-border pb-3">
        <Link href="/dashboard" aria-label="대시보드로" className="px-2 pt-4">
          <Logo />
        </Link>
        {picker}
      </SidebarHeader>
      <SidebarContent>
        {/* 주소를 미리 알 수 없는 화면(/sources/아이디)에서는 켜진 메뉴 없이 먼저 그린다 */}
        <Suspense fallback={<SidebarNav active={undefined} />}>
          <ActiveSidebarNav />
        </Suspense>
      </SidebarContent>
      {footer && <SidebarFooter className="border-t border-sidebar-border">{footer}</SidebarFooter>}
    </Sidebar>
  );
}

function ActiveSidebarNav() {
  return <SidebarNav active={sectionOf(usePathname(), useSearchParams().get("step"))?.key} />;
}

function SidebarNav({ active }: { active: string | undefined }) {
  return (
    <SidebarGroup className="pt-4">
      <SidebarGroupContent>
        <SidebarMenu>
          {SECTIONS.map((s) => {
            const Icon = ICONS[s.key];
            return (
              <SidebarMenuItem key={s.key} className={s.key === "settings" ? "mt-4 border-t border-sidebar-border pt-4" : undefined}>
                <SidebarMenuButton
                  isActive={active === s.key}
                  className="h-11 data-active:bg-ivory data-active:text-espresso data-active:shadow-[inset_3px_0_0_var(--espresso)] data-active:[&_svg]:text-orange"
                  render={<Link href={s.href} />}
                >
                  <Icon />
                  <span>
                    {s.num ? `${CIRCLED[s.num]} ` : ""}
                    {s.title}
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
