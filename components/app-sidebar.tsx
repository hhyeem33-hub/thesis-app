"use client";

import { Suspense, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { BookOpenCheck, Compass, FilePlus2, LayoutDashboard, Library, PenTool, Settings, type LucideIcon } from "lucide-react";
import { Logo } from "@/components/logo";
import { CIRCLED, SECTIONS, sectionOf } from "@/lib/sections";
import { cn } from "@/lib/utils";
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

/** 선택된 메뉴 뒤의 핑크 젤리 캡슐: 메뉴를 바꾸면 새 자리로 말랑하게 미끄러짐 (globals.css .jelly-capsule) */
function useCapsule(active: string | undefined) {
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; height: number; left: number; width: number } | null>(null);
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const root = wrap.current;
    if (!root) return;
    const place = () => {
      const el = root.querySelector<HTMLElement>('[data-sidebar="menu-button"][data-active]');
      if (!el) return setBox(null);
      const a = root.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      setBox({ top: b.top - a.top, height: b.height, left: b.left - a.left, width: b.width });
    };
    place();
    // 처음 자리 잡을 때는 날아오지 않게, 그다음부터 미끄러짐
    const t = requestAnimationFrame(() => setReady(true));
    const ro = new ResizeObserver(place);
    ro.observe(root);
    return () => {
      cancelAnimationFrame(t);
      ro.disconnect();
    };
  }, [active]);
  return { wrap, box, ready };
}

function SidebarNav({ active }: { active: string | undefined }) {
  const { wrap, box, ready } = useCapsule(active);
  return (
    <SidebarGroup className="pt-4">
      <SidebarGroupContent>
        <div ref={wrap} className="relative">
          <span
            aria-hidden="true"
            className={cn("jelly-capsule pointer-events-none absolute z-0 rounded-full", !ready && "transition-none!")}
            style={box ? { top: box.top, height: box.height, left: box.left, width: box.width, opacity: 1 } : { opacity: 0 }}
          />
          <SidebarMenu className="relative z-10">
            {SECTIONS.map((s) => {
              const Icon = ICONS[s.key];
              return (
                <SidebarMenuItem key={s.key} className={s.key === "settings" ? "mt-4 border-t border-sidebar-border pt-4" : undefined}>
                  <SidebarMenuButton
                    isActive={active === s.key}
                    className="h-11 rounded-full px-3 hover:bg-white/60 data-active:bg-transparent data-active:font-semibold data-active:text-ink data-active:hover:bg-transparent data-active:[&_svg]:text-[#9c3d6a]"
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
        </div>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
