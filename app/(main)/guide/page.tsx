import Link from "next/link";
import {
  ArrowRight,
  BookMarked,
  FilePlus2,
  NotebookPen,
  Sparkles,
  Target,
} from "lucide-react";
import { MermaidDiagram } from "@/components/mermaid-diagram";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const flow = `flowchart LR
  R[/① 연구 설계<br/>주제·글 종류·목차/] --> A([② 자료 수집<br/>KCI·드라이브·원문 PDF])
  A --> B[③ 자료 분석<br/>AI 판단 → 채택·보류·제외]
  A -.원문 PDF 연결.-> P[(구글 드라이브<br/>자료 원본)]
  B -->|채택 자료 원문·분석 결과| W[④ 챕터 집필<br/>장별 쓰기 → AI 검토]
  W --> F[⑤ 통합 집필<br/>한 편으로 · 초록 · 학교 양식 출력]
  F -.교수님 피드백.-> W
  W -.저장마다.-> H[(히스토리)]`;

const steps = [
  {
    icon: <Target />,
    title: "① 연구 설계",
    href: "/research",
    menu: "① 연구 설계 → 연구 주제·글 종류 · 목차 짜기",
    text: "프로젝트를 고르고 연구 주제·연구 질문·키워드와 글 종류(학술지·석사·박사)를 정해요. AI가 목차를 비평하면 내 의견으로 고쳐 승인해요.",
  },
  {
    icon: <FilePlus2 />,
    title: "② 자료 수집",
    href: "/sources/new",
    menu: "② 자료 수집",
    text: "KCI·구글 드라이브·옵시디언·링크·엑셀·PDF 로 자료를 모으고, 드라이브의 원문 PDF 를 자료와 짝지어요. 받을 원문 목록도 여기 있어요.",
  },
  {
    icon: <Sparkles />,
    title: "③ 자료 분석",
    href: "/sources",
    menu: "③ 자료 분석",
    text: "AI가 관련도·토픽·근거를 매기고, 서가에서 국가·유형·관련도로 골라 채택·보류·제외를 정해요. 원문 보기·소비자 후기 분석도 여기 있어요.",
  },
  {
    icon: <NotebookPen />,
    title: "④ 챕터 집필",
    href: "/write",
    menu: "④ 챕터 집필 → 장별 집필 · AI 검토",
    text: "장을 골라 채택 자료의 원문과 분석 결과만 근거로 초안을 받아요. 각주·참고문헌은 자동, 근거 없는 문장은 [보완 필요]. 검토로 중복·계획형 문장·근거 없는 주장을 찾아요.",
  },
  {
    icon: <BookMarked />,
    title: "⑤ 통합 집필",
    href: "/final",
    menu: "⑤ 통합 집필 → 최종 원고 · 초록·주제어 · 출력",
    text: "모든 장을 합친 한 편을 학교 논문양식(A4)으로 보고, 초록을 쓰고, PDF·DOCX·HWPX 로 내보내요. 덜 쓴 곳은 노랗게 보여요.",
  },
];

export default function GuidePage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="작동 방법"
        description="한 프로젝트로 논문을 끝까지 써요."
      />
      <Card>
        <CardHeader>
          <CardTitle>전체 흐름</CardTitle>
          <CardDescription>연구 설계 → 자료 수집 → 자료 분석 → 챕터 집필 → 통합 집필</CardDescription>
        </CardHeader>
        <CardContent>
          <MermaidDiagram chart={flow} />
        </CardContent>
      </Card>
      <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {steps.map((s) => (
          <li key={s.title}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle className="inline-flex items-center gap-2 font-heading">
                  <span className="grid size-8 place-items-center rounded-full bg-secondary text-primary [&_svg]:size-4">
                    {s.icon}
                  </span>
                  {s.title}
                </CardTitle>
                <CardDescription>메뉴: {s.menu}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm leading-relaxed">
                <p>{s.text}</p>
                <Link href={s.href} className={buttonVariants({ size: "sm", variant: "outline", className: "w-fit" })}>
                  바로 가기
                  <ArrowRight />
                </Link>
              </CardContent>
            </Card>
          </li>
        ))}
      </ol>
    </div>
  );
}
