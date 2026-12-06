import { redirect } from "next/navigation";

// 첫 화면은 대시보드 (사용법·흐름도는 ‘연구 설정 → 작동 방법’)
export default function HomePage() {
  redirect("/dashboard");
}
