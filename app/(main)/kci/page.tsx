import { redirect } from "next/navigation";

// KCI 검색은 ‘자료 수집 → 자료 넣기’의 KCI 탭으로 옮김
export default function KciPage() {
  redirect("/sources/new?tab=kci");
}
