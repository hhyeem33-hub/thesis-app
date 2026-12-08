"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowRight, ChevronRight, LayoutDashboard } from "lucide-react";
import { activeTab, CIRCLED, FLOW, sectionOf } from "@/lib/sections";
import { cn } from "@/lib/utils";

/** 흐름 줄: ① 연구 설계 → ② 자료 수집 → ③ 자료 분석 → ④ 챕터 집필 → ⑤ 통합 집필 (지금 단계 강조, 누르면 이동) */
export function FlowBar({ current }: { current?: string }) {
  return (
    <nav aria-label="논문 작업 흐름" className="print:hidden -mx-1 mb-3 flex items-center gap-1 overflow-x-auto pb-1">
      {FLOW.map((s, i) => (
        <div key={s.key} className="flex shrink-0 items-center gap-1">
          {i > 0 && <ChevronRight className="size-3.5 text-gold" aria-hidden />}
          <Link
            href={s.href}
            aria-current={current === s.key ? "step" : undefined}
            className={cn(
              "rounded-full px-3 py-1 text-xs transition-colors",
              current === s.key
                ? "bg-primary font-semibold text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            {CIRCLED[s.num ?? 0]} {s.title}
          </Link>
        </div>
      ))}
    </nav>
  );
}

/** 화면 맨 위: 흐름 줄 + 지금 메뉴 안의 탭 — 자료 상세처럼 탭에 없는 화면도 그 메뉴의 탭을 보여 줌 */
export function SectionTabs() {
  const pathname = usePathname();
  const step = useSearchParams().get("step");
  const section = sectionOf(pathname, step);
  if (!section || section.key === "dashboard") return null;
  const active = activeTab(section, pathname, step);
  return (
    <>
      {section.num && <FlowBar current={section.key} />}
      {section.tabs.length > 0 && (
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
      )}
    </>
  );
}

/** 화면 아래: [다음 단계로 →] (⑤ 통합 집필에서는 대시보드로) */
export function NextStepButton() {
  const pathname = usePathname();
  const step = useSearchParams().get("step");
  const section = sectionOf(pathname, step);
  if (!section?.num) return null;
  const next = FLOW.find((s) => s.num === section.num! + 1);
  return (
    <div className="print:hidden mt-10 flex items-center justify-end gap-3 border-t pt-4">
      <span className="text-xs text-muted-foreground">
        지금: {CIRCLED[section.num]} {section.title}
      </span>
      {next ? (
        <Link
          href={next.href}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          다음 단계로 · {CIRCLED[next.num!]} {next.title}
          <ArrowRight className="size-4" />
        </Link>
      ) : (
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent"
        >
          <LayoutDashboard className="size-4" />
          마지막 단계예요 · 대시보드로
        </Link>
      )}
    </div>
  );
}
