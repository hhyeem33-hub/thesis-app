import { downloadList } from "./pdf-link";
import { getSources } from "./sources";
import { makeXlsx } from "./xlsx";

// 학술지·학위논문 원문 받을 목록 (인용한 자료 → 채택 → 나머지) — 앱 화면·엑셀 공용

/** 이 프로젝트 자료만 (projectId 없으면 전체) */
export async function downloadRows(citedIds: string[], projectId?: string) {
  const all = await getSources();
  return downloadList(projectId ? all.filter((s) => s.projectId === projectId) : all, new Set(citedIds));
}

export async function downloadXlsx(citedIds: string[], projectId?: string) {
  const rows = await downloadRows(citedIds, projectId);
  return makeXlsx(
    "원문 받을 목록",
    ["번호", "순서", "제목", "저자", "연도", "유형", "KCI 원문", "RISS 검색", "원래 주소", "들어갈 폴더", "저장할 파일 이름"],
    rows.map((r, i) => [
      i + 1,
      r.rank,
      r.title,
      r.who,
      r.year,
      r.type,
      r.kci ? { link: r.kci, text: "KCI 열기" } : "",
      { link: r.riss, text: "RISS 검색" },
      r.origin ? { link: r.origin, text: "원래 주소" } : "",
      r.folder,
      r.fileName,
    ]),
    [6, 7, 60, 22, 7, 10, 11, 11, 11, 20, 60]
  );
}
