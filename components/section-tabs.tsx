"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { activeTab, sectionOf } from "@/lib/sections";
import { cn } from "@/lib/utils";

/** 화면 맨 위: 지금 메뉴 안의 탭(단계) — 자료 상세처럼 탭에 없는 화면도 그 메뉴의 탭을 보여 줌 */
export function SectionTabs() {
  const pathname = usePathname();
  const step = useSearchParams().get("step");
  const section = sectionOf(pathname);
  if (!section || !section.tabs.length) return null;
  const active = activeTab(section, pathname, step);
  return (
    <nav aria-label={`${section.title} 탭`} className="print:hidden -mx-1 mb-6 flex gap-1 overflow-x-auto border-b pb-px">
      {section.tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={active === t.href ? "page" : undefined}
          className={cn(
            "shrink-0 rounded-t-lg border-b-2 px-3 py-2 text-sm transition-colors",
            active === t.href ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          {t.title}
        </Link>
      ))}
    </nav>
  );
}
