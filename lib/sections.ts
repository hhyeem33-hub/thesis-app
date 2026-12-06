// 사이드바 5개 메뉴와 각 메뉴 안의 탭(단계). 화면·사이드바가 같이 씀
export type SectionTab = { title: string; href: string };
export type Section = { key: string; title: string; href: string; tabs: SectionTab[]; /** 이 주소로 시작하면 이 메뉴 */ owns: string[] };

export const SECTIONS: Section[] = [
  { key: "dashboard", title: "대시보드", href: "/dashboard", tabs: [], owns: ["/dashboard"] },
  {
    key: "collect",
    title: "자료 수집",
    href: "/sources/new",
    tabs: [
      { title: "자료 넣기", href: "/sources/new" },
      { title: "원문 PDF 연결", href: "/originals" },
      { title: "받을 원문 목록", href: "/originals/list" },
    ],
    owns: ["/sources/new", "/originals", "/kci"],
  },
  {
    key: "analyze",
    title: "자료 분석",
    href: "/sources",
    tabs: [
      { title: "서가", href: "/sources" },
      { title: "AI 판단·분류", href: "/classify" },
      { title: "자료 현황", href: "/sources/stats" },
      { title: "자료 연표", href: "/timeline" },
      { title: "원문 보기", href: "/viewer" },
      { title: "소비자 후기", href: "/reviews" },
    ],
    owns: ["/sources", "/classify", "/timeline", "/viewer", "/reviews"],
  },
  {
    key: "write",
    title: "AI 집필",
    href: "/write?step=outline",
    tabs: [
      { title: "① 목차", href: "/write?step=outline" },
      { title: "② 초록·주제어", href: "/write?step=abstract" },
      { title: "③ 장별 집필", href: "/write" },
      { title: "④ AI 검토", href: "/write?step=review" },
      { title: "⑤ 최종 원고", href: "/final" },
      { title: "⑥ 출력", href: "/write?step=export" },
      { title: "⑦ 피드백 반영", href: "/write?step=feedback" },
    ],
    owns: ["/write", "/final"],
  },
  {
    key: "settings",
    title: "연구 설정",
    href: "/research",
    tabs: [
      { title: "연구 주제·분량", href: "/research" },
      { title: "프로젝트", href: "/projects" },
      { title: "연결 상태", href: "/connections" },
      { title: "경로·키", href: "/settings" },
      { title: "작동 방법", href: "/guide" },
    ],
    owns: ["/research", "/projects", "/connections", "/settings", "/guide"],
  },
];

/** 주소 → 메뉴 (가장 길게 맞는 것; /sources/new 는 자료 수집, /sources/abc 는 자료 분석) */
export function sectionOf(pathname: string): Section | undefined {
  let best: { s: Section; len: number } | undefined;
  for (const s of SECTIONS)
    for (const o of s.owns)
      if ((pathname === o || pathname.startsWith(`${o}/`)) && (!best || o.length > best.len)) best = { s, len: o.length };
  return best?.s;
}

/** 지금 켜진 탭: 경로가 같고, 탭 주소의 ?step= 이 지금과 같은 것 (없으면 경로가 가장 길게 맞는 것) */
export function activeTab(section: Section, pathname: string, step: string | null): string | undefined {
  const exact = section.tabs.find((t) => {
    const [p, q] = t.href.split("?");
    const tStep = new URLSearchParams(q ?? "").get("step");
    return p === pathname && (tStep ?? null) === (step ?? null);
  });
  if (exact) return exact.href;
  return section.tabs
    .filter((t) => {
      const p = t.href.split("?")[0];
      return !t.href.includes("?") && pathname.startsWith(`${p}/`);
    })
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}
