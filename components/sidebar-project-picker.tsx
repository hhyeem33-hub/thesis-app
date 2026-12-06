"use client";

import { useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { setCurrentProject } from "@/app/project-actions";

/** 사이드바 위쪽: 지금 작업할 프로젝트 (모든 화면이 이 프로젝트를 봄) */
export function SidebarProjectPicker({ projects, current }: { projects: { id: string; name: string }[]; current: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  // 주소에 ?project= 가 있으면 그 프로젝트를 보여 줌
  const fromUrl = params.get("project");
  const value = projects.some((p) => p.id === fromUrl) ? (fromUrl as string) : current;

  if (!projects.length)
    return (
      <Link href="/projects" className="mx-2 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground hover:bg-accent">
        + 프로젝트 만들기
      </Link>
    );
  return (
    <label className="mx-2 flex flex-col gap-1">
      <span className="text-[11px] font-medium text-sidebar-foreground/70">프로젝트</span>
      <select
        value={value}
        disabled={pending}
        onChange={(e) => {
          const id = e.target.value;
          start(async () => {
            await setCurrentProject(id);
            const next = new URLSearchParams(params);
            next.delete("project");
            const q = next.toString();
            router.replace(q ? `${pathname}?${q}` : pathname);
            router.refresh();
          });
        }}
        className="h-9 w-full rounded-lg border border-sidebar-border bg-sidebar-accent px-2 text-sm font-medium text-sidebar-accent-foreground outline-none [&_option]:bg-white [&_option]:text-neutral-900 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
      >
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  );
}
