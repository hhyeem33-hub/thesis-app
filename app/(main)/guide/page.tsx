import Link from "next/link";
import {
  ArrowRight,
  BookMarked,
  FileDown,
  FilePlus2,
  ListChecks,
  NotebookPen,
  Sparkles,
  Target,
} from "lucide-react";
import { MermaidDiagram } from "@/components/mermaid-diagram";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const flow = `flowchart LR
  R[/연구 설정<br/>주제·질문·분석 기준·분량/] -.기준.-> B
  A([자료 수집<br/>KCI·드라이브·옵시디언·링크·엑셀·PDF]) --> B[자료 분석<br/>AI 판단 → 채택·보류·제외]
  A -.원문 PDF 연결.-> P[(구글 드라이브<br/>자료 원본)]
  B -->|채택 자료 원문·분석 결과| W[AI 집필<br/>목차 → 초록 → 장별 → 검토]
  W --> F[최종 원고<br/>학술지·학위논문 양식]
  F --> O[출력<br/>PDF·DOCX·HWPX]
  O -.교수님 피드백.-> W
  W -.저장마다.-> H[(히스토리)]`;

const steps = [
  {
    icon: <Target />,
    title: "0. 연구 설정",
    href: "/research",
    menu: "연구 설정",
    text: "프로젝트를 고르고 연구 주제·연구 질문·분석 기준과 분량(학술지 20쪽 등)을 적어요. AI 판단과 집필이 이 기준을 써요.",
  },
  {
    icon: <FilePlus2 />,
    title: "1. 자료 수집",
    href: "/sources/new",
    menu: "자료 수집",
    text: "KCI·구글 드라이브·옵시디언·링크·엑셀·PDF 로 자료를 모으고, 드라이브의 원문 PDF 를 자료와 짝지어요. 받을 원문 목록도 여기 있어요.",
  },
  {
    icon: <Sparkles />,
    title: "2. 자료 분석",
    href: "/sources",
    menu: "자료 분석",
    text: "AI가 관련도·토픽·근거를 매기고, 서가에서 유형·연도·관련도로 골라 채택·보류·제외를 정해요. 연표·원문 보기·공유·소비자 후기 분석도 여기 있어요.",
  },
  {
    icon: <ListChecks />,
    title: "3. 목차·초록",
    href: "/write?step=outline",
    menu: "AI 집필 → ① 목차 · ② 초록",
    text: "AI가 자료 분석을 근거로 목차를 비평하면, 내 의견을 적어 고치게 하고 승인해요. 초록·주제어도 AI 초안을 받아 고쳐요.",
  },
  {
    icon: <NotebookPen />,
    title: "4. 장별 집필·검토",
    href: "/write",
    menu: "AI 집필 → ③ 장별 집필 · ④ AI 검토",
    text: "채택 자료의 원문과 분석 결과만 근거로 장마다 초안을 받아요. 각주·참고문헌은 외대 양식으로 자동, 근거 없는 문장은 [보완 필요]. 검토로 중복·계획형 문장·근거 없는 주장을 찾아요.",
  },
  {
    icon: <BookMarked />,
    title: "5. 최종 원고",
    href: "/final",
    menu: "AI 집필 → ⑤ 최종 원고",
    text: "학술지·학위논문 양식(A4)으로 보고 최종 확인을 해요. 덜 쓴 곳은 노랗게 보여요.",
  },
  {
    icon: <FileDown />,
    title: "6. 출력·피드백",
    href: "/write?step=export",
    menu: "AI 집필 → ⑥ 출력 · ⑦ 피드백 반영",
    text: "PDF·DOCX·HWPX 로 내보내요(온라인에서도). 교수님 피드백은 고칠 목록으로 나눠 하나씩 반영하고, 고칠 때마다 히스토리에 남아요.",
  },
];

export default function GuidePage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="작동 방법"
        description="자료 수집 → 자료 분석 → AI 집필 → 출력, 한 프로젝트로 논문을 끝까지 써요."
      />
      <Card>
        <CardHeader>
          <CardTitle>전체 흐름</CardTitle>
          <CardDescription>자료 수집 → 자료 분석 → AI 집필 → 출력</CardDescription>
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
