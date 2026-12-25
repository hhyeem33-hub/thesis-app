// 사이드바 메뉴와 각 메뉴 안의 탭(단계). 화면·사이드바·흐름 줄이 같이 씀
// 2026-12-08 메뉴 개편: 대시보드 · ① 연구 설계 · ② 자료 수집 · ③ 자료 분석 · ④ 챕터 집필 · ⑤ 통합 집필 (+ 아래 설정)
// 화면 주소는 예전 그대로라 예전 주소(/write?step=… 등)로 들어와도 새 메뉴 안의 그 화면이 열린다.
export type SectionTab = { title: string; href: string };
export type Section = {
  key: string;
  title: string;
  /** 흐름 단계 번호 (1~5). 대시보드·설정은 없음 */
  num?: number;
  /** 흐름 줄에 쓰는 짧은 설명 */
  note?: string;
  href: string;
  tabs: SectionTab[];
  /** 이 주소로 시작하면 이 메뉴. "/write?step=outline" 처럼 step 까지 적으면 그 step 일 때만 */
  owns: string[];
};

// 숨긴 화면(2026-12-07): 자료 현황 /sources/stats · 자료 연표 /timeline · 연결 상태 /connections · 작동 방법 /guide — 탭에서만 뺐고 주소로는 열림
// ⑦ 피드백 반영(/write?step=feedback)은 메뉴에서 숨김 — 주소로는 열림(④ 챕터 집필 안)
export const SECTIONS: Section[] = [
  { key: "dashboard", title: "대시보드", href: "/dashboard", tabs: [], owns: ["/dashboard"] },
  {
    key: "design",
    title: "연구 설계",
    num: 1,
    note: "주제·글 종류·목차",
    href: "/research",
    tabs: [
      { title: "연구 주제·글 종류", href: "/research" },
      { title: "목차 짜기", href: "/write?step=outline" },
    ],
    owns: ["/research", "/write?step=outline"],
  },
  {
    key: "collect",
    title: "자료 수집",
    num: 2,
    note: "KCI·원문 PDF",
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
    num: 3,
    note: "서가·관련도·채택",
    href: "/sources",
    tabs: [
      { title: "서가", href: "/sources" },
      { title: "AI 판단·분류", href: "/classify" },
      { title: "원문 보기", href: "/viewer" },
      { title: "소비자 후기", href: "/reviews" },
    ],
    owns: ["/sources", "/classify", "/timeline", "/viewer", "/reviews"],
  },
  {
    key: "chapter",
    title: "챕터 집필",
    num: 4,
    note: "장별 쓰기·AI 검토",
    href: "/write",
    tabs: [
      { title: "장별 집필", href: "/write" },
      { title: "AI 검토", href: "/write?step=review" },
    ],
    owns: ["/write", "/write?step=review", "/write?step=feedback"],
  },
  {
    key: "compose",
    title: "통합 집필",
    num: 5,
    note: "한 편으로·초록·출력",
    href: "/final",
    tabs: [
      { title: "최종 원고", href: "/final" },
      { title: "최종 정리", href: "/final/cleanup" },
      { title: "각주 정리", href: "/final/footnotes" },
      { title: "초록·주제어", href: "/write?step=abstract" },
      { title: "출력 (학교 양식)", href: "/write?step=export" },
    ],
    owns: ["/final", "/write?step=abstract", "/write?step=export"],
  },
  {
    key: "settings",
    title: "설정",
    href: "/projects",
    tabs: [
      { title: "프로젝트", href: "/projects" },
      { title: "경로·키", href: "/settings" },
    ],
    owns: ["/projects", "/connections", "/settings", "/guide"],
  },
];

/** 흐름 다섯 단계 (① 연구 설계 ~ ⑤ 통합 집필) */
export const FLOW = SECTIONS.filter((s) => s.num);

export const CIRCLED = ["", "①", "②", "③", "④", "⑤"];

/** 주소 → 메뉴 (step 까지 맞는 것이 먼저, 그다음 경로가 가장 길게 맞는 것; /sources/new 는 자료 수집, /sources/abc 는 자료 분석) */
export function sectionOf(pathname: string, step?: string | null): Section | undefined {
  let best: { s: Section; score: number } | undefined;
  for (const s of SECTIONS)
    for (const o of s.owns) {
      const [p, q] = o.split("?");
      const want = q ? new URLSearchParams(q).get("step") : null;
      let score = -1;
      if (want) {
        if (pathname === p && step === want) score = 1000 + p.length;
      } else if (pathname === p || pathname.startsWith(`${p}/`)) score = p.length;
      if (score >= 0 && (!best || score > best.score)) best = { s, score };
    }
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
