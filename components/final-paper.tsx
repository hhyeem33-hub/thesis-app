"use client";

import { Fragment, useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, Printer } from "lucide-react";
import { toast } from "sonner";
import { markDocStage } from "@/app/write-actions";
import { FinalExport } from "@/components/final-export";
import { Button } from "@/components/ui/button";
import { buildReferences } from "@/lib/bib";
import { MYEONGJO_CSS, outline, tableCaption, tocLines, type Block, type Parts } from "@/lib/export-doc";
import type { Bib, Source, ThesisDoc } from "@/lib/types";
import { cn } from "@/lib/utils";
import { chapterChars, DOC_KIND_LABEL, missingBib, tocDefault } from "@/lib/writing";

// 최종 원고 화면 (/final): 글쓰기에 저장된 원고만으로 A4 학술 논문 모양을 그린다. 내용은 하나도 만들어 넣지 않는다.
// 글 종류(학술지·석사·박사)와 상관없이 학교 논문양식(논문양식.hwpx) 하나: 제목 14pt 가운데 → 이름 11.5pt 오른쪽＊＊ →
// 작은 ＜목  차＞ 표(장만) → 본문(장 1. 13pt 가운데 / 절 1.1. 11pt / 목 1.1.1 10pt · 10pt 180% 양쪽 정렬) → 참고문헌 9pt 내어쓰기.
// 표지·국문초록은 양식에 없어서 출력에서 뺌(원고의 초록 칸은 그대로). 자료 각주 = 처음은 전체 서지, 다음부터 저자(연도:쪽)

type PaperSource = Pick<Source, "id" | "title" | "origin" | "type"> & { bib?: Bib | null };


/** [보완 필요]·[확인 필요] 같은 덜 쓴 자리를 노랗게 */
function marked(text: string) {
  return text.split(/(\[(?:보완 필요|확인 필요|예시 결과)[^\]]*\])/g).map((p, i) =>
    /^\[(보완 필요|확인 필요|예시 결과)/.test(p) ? (
      <mark key={i} className="rounded-sm bg-yellow-200 px-0.5 text-inherit print:bg-yellow-200">
        {p}
      </mark>
    ) : (
      <Fragment key={i}>{p}</Fragment>
    )
  );
}

function Inline({ parts }: { parts: Parts }) {
  return (
    <>
      {parts.map((p, i) =>
        typeof p === "string" ? (
          <Fragment key={i}>{marked(p)}</Fragment>
        ) : (
          <sup key={i} className="ml-px text-[0.68em] leading-none">
            {p.note}
          </sup>
        )
      )}
    </>
  );
}

type Chapter = { title: string; no: number; blocks: Block[] };

/** 장("# ")마다 묶기. 장 앞 글은 제목 없는 덩어리로 */
function chapters(blocks: Block[]): Chapter[] {
  const out: Chapter[] = [];
  let cur: Chapter = { title: "", no: 0, blocks: [] };
  for (const b of blocks) {
    if (b.kind === "heading" && b.level === 0) {
      if (cur.no || cur.blocks.length) out.push(cur);
      cur = { title: b.text, no: out.filter((c) => c.no).length + 1, blocks: [] };
    } else cur.blocks.push(b);
  }
  if (cur.no || cur.blocks.length) out.push(cur);
  return out;
}

const notesIn = (blocks: Block[]) => {
  const seen = new Set<number>();
  const take = (parts: Parts) => parts.forEach((p) => typeof p !== "string" && seen.add(p.note));
  for (const b of blocks) {
    if (b.kind === "para") take(b.parts);
    if (b.kind === "table") b.rows.forEach((r) => r.forEach(take));
  }
  return [...seen].sort((a, b) => a - b);
};

export function FinalPaper({
  doc,
  sources,
  projectId,
  savedAt,
  online,
}: {
  doc: ThesisDoc;
  sources: PaperSource[];
  projectId: string;
  savedAt: string | null;
  online: boolean;
}) {
  const refs = buildReferences(doc, sources);
  // 목차: 제목·이름 아래 작은 ＜목  차＞ 표(장만), 기본 넣음
  const [toc, setToc] = useState(() => tocDefault(doc));
  const o = outline(doc, refs.map((r) => r.text), { toc, sources });
  const chs = chapters(o.blocks);
  const written = chapterChars(doc.body);
  const byId = new Map(sources.map((s) => [s.id, s]));
  const empty = !doc.title.trim() && !doc.body.trim();
  const [finalAt, setFinalAt] = useState(doc.marks?.finalAt);
  const [marking, startMark] = useTransition();
  const lines = tocLines(o);
  const star = "＊＊";

  // 학교 양식의 작은 테두리 표 — 장 제목만
  const tocBlock =
    toc && lines.length > 0 ? (
      <nav className="mx-auto mt-6 w-fit min-w-[55mm] max-w-[100mm] border border-black/70 px-4 py-2 text-[9pt] leading-[1.6]" aria-label="목차">
        <p className="mb-1 text-center text-[10pt] font-bold whitespace-pre">＜목  차＞</p>
        {lines.map((l, i) => (
          <p key={i}>{marked([l.num, l.text].filter(Boolean).join(" "))}</p>
        ))}
      </nav>
    ) : null;

  return (
    <div className="flex flex-col gap-4">
      {/* 인쇄할 때는 이 종이만 나오게. 학교 양식: A4 · 위 20mm · 아래 15mm · 좌우 30mm */}
      <style>{`
        @page { size: A4; margin: 20mm 30mm 15mm; @bottom-center { content: counter(page); font-family: serif; font-size: 9pt; color: #444; } }
        @media print {
          body * { visibility: hidden !important; }
          #final-paper, #final-paper * { visibility: visible !important; }
          #final-paper { position: absolute; inset: 0 auto auto 0; width: 100%; box-shadow: none !important; border: 0 !important; padding: 0 !important; margin: 0 !important; }
          #final-paper .page-break { break-before: page; margin-top: 0; }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="no-print flex flex-wrap items-center gap-2">
        <Button onClick={() => window.print()} disabled={empty}>
          <Printer />
          PDF로 저장(인쇄)
        </Button>
        <FinalExport
          doc={doc}
          projectId={projectId}
          references={refs.map((r) => r.text)}
          online={online}
          disabled={empty}
          toc={toc}
          sources={sources}
        />
        <label className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm">
          <input type="checkbox" className="switch" checked={toc} onChange={(e) => setToc(e.target.checked)} />
          목차
        </label>
        <Button
          variant={finalAt ? "secondary" : "outline"}
          disabled={empty || marking}
          onClick={() =>
            startMark(async () => {
              const r = await markDocStage(projectId, "final", !finalAt);
              if (!r.ok) return void toast.error(r.error);
              setFinalAt(r.marks?.finalAt);
              if (r.marks?.finalAt) toast.success("최종 확인을 표시했어요");
            })
          }
        >
          <CheckCircle2 className={finalAt ? "text-success" : undefined} />
          {finalAt ? "최종 확인 완료" : "최종 확인"}
        </Button>
        <span className="text-xs text-muted-foreground">
          저장한 원고 기준{savedAt ? ` · ${new Date(savedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" })}` : ""} · 노란 곳 = 덜 쓴 자리
        </span>
      </div>
      <p className="no-print -mt-2 text-xs text-muted-foreground">
        학교 논문양식(논문양식.hwpx): A4 · 여백 위20·아래15·좌우30mm · 한양신명조 · 제목 14pt 가운데 · 이름 11.5pt 오른쪽＊＊ · 작은 ＜목  차＞ 표(장만) · 장 13pt 가운데 / 절 11pt / 목 10pt · 본문 10pt 양쪽 정렬 180% · 출처 각주 9pt(처음은 전체 서지, 다음부터 저자(연도:쪽)) · 참고문헌 9pt 내어쓰기 · 표지·초록은 넣지 않음(원고에는 그대로)
      </p>

      {empty ? (
        <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
          아직 원고가 없어요.{" "}
          <Link href="/write" className="underline">장별 집필</Link>
          에서 제목과 본문을 쓰고 저장해 주세요.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-muted/50 px-2 py-6 sm:px-6">
          <article
            id="final-paper"
            className="mx-auto w-full max-w-[210mm] bg-white px-[14.3%] pt-[9.5%] pb-[7%] text-[10pt] text-[#111] shadow-lg ring-1 ring-black/10"
            style={{ fontFamily: MYEONGJO_CSS, lineHeight: 1.8 }}
          >
            {/* 제목 14pt 가운데 · 이름 11.5pt 오른쪽 + ＊＊ · ＜목  차＞ */}
            <h1 className="text-center text-[14pt] leading-snug font-bold break-keep">{doc.title.trim() ? marked(doc.title) : "(제목 없음)"}</h1>
            <p className="mt-4 text-right text-[11.5pt]">
              {doc.author.trim() || "(이름 없음)"}
              {doc.affiliation.trim() && <sup className="text-[0.7em]">{star}</sup>}
            </p>
            {tocBlock}

            {/* 본문: 장마다 */}
            {chs.map((ch, ci) => {
              const ids = notesIn(ch.blocks);
              const goal = ch.no && doc.plan ? doc.plan.targets[ch.no - 1] : undefined;
              const chars = ch.no ? written[ch.no - 1]?.chars : undefined;
              return (
                <section key={ci} className="mt-10">
                  {ch.no > 0 && (
                    <h2 className="relative mb-3 text-center text-[13pt] font-bold">
                      {ch.no}. {marked(ch.title)}
                      {chars !== undefined && (
                        <span className="no-print absolute right-0 bottom-0.5 font-sans text-[8pt] font-normal text-black/45 tabular-nums">
                          {chars.toLocaleString()}
                          {goal ? ` / ${goal.toLocaleString()}자` : "자"}
                        </span>
                      )}
                    </h2>
                  )}
                  <div className="flex flex-col">
                    {ch.blocks.map((b, bi) => {
                      if (b.kind === "heading") {
                        // 절 1.1. (11pt) · 목 1.1.1 (10pt)
                        return (
                          <h3 key={bi} className={cn("font-bold", b.level === 1 ? "mt-5 mb-1 text-[11pt]" : "mt-3 mb-0.5 text-[10pt]")}>
                            {b.num} {marked(b.text)}
                          </h3>
                        );
                      }
                      if (b.kind === "table") {
                        const [head, ...rest] = b.rows;
                        return (
                          <figure key={bi} className="my-3 break-inside-avoid">
                            <figcaption className="mb-1 text-center text-[9.5pt] font-bold">{marked(tableCaption(b))}</figcaption>
                            <table className="w-full border-collapse border-y-2 border-black text-[9pt] leading-snug">
                              <thead>
                                <tr className="border-b border-black">
                                  {head.map((c, i) => (
                                    <th key={i} className="border-x border-black/30 px-2 py-1 text-center font-bold first:border-l-0 last:border-r-0">
                                      <Inline parts={c} />
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {rest.map((r, ri) => (
                                  <tr key={ri} className="border-b border-black/30 last:border-b-0">
                                    {r.map((c, i) => (
                                      <td key={i} className="border-x border-black/30 px-2 py-1 first:border-l-0 last:border-r-0">
                                        <Inline parts={c} />
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </figure>
                        );
                      }
                      return (
                        <p key={bi} className="indent-[10pt] text-justify">
                          <Inline parts={b.parts} />
                        </p>
                      );
                    })}
                  </div>
                  {/* 이 장의 각주 (자료 각주는 처음은 전체 서지, 다음부터 저자(연도:쪽)) */}
                  {(ids.length > 0 || (ci === 0 && doc.affiliation.trim())) && (
                    <aside className="mt-4 text-[9pt] leading-[1.3] before:mb-1.5 before:block before:w-2/5 before:border-t before:border-black/60 before:content-['']">
                      {ci === 0 && doc.affiliation.trim() && (
                        <p>
                          {star} {doc.affiliation}
                        </p>
                      )}
                      {ids.map((n) => (
                        <p key={n} className="pl-[1.2em] -indent-[1.2em]">
                          <sup className="mr-0.5">{n}</sup>
                          {marked(o.notes[n - 1] ?? "")}
                        </p>
                      ))}
                    </aside>
                  )}
                </section>
              );
            })}

            {/* 참고문헌 (새 쪽 · 가운데 제목 · 9pt 내어쓰기 · 국문→중문→영문) */}
            <section className="page-break mt-14">
              <h2 className="mb-4 text-center text-[13pt] font-bold tracking-[0.4em]">참고문헌</h2>
              {refs.length === 0 ? (
                <p className="text-center text-[9pt] text-black/50">글쓰기에서 ‘자료로 각주’로 출처를 달면 여기에 모여요.</p>
              ) : (
                <div className="flex flex-col gap-0.5 text-[9pt] leading-[1.7]">
                  {refs.map((r) => {
                    const s = byId.get(r.id);
                    const miss = s ? missingBib(s) : [];
                    return (
                      <p key={r.id} className="pl-[2em] -indent-[2em]">
                        {marked(r.text)}
                        {miss.length > 0 && (
                          <span className="ml-1.5 inline-block rounded-sm border border-red-600 print:hidden px-1 indent-0 font-sans text-[7.5pt] font-semibold text-red-600">
                            서지 정보 보완 필요 · {miss.join("·")}
                          </span>
                        )}
                      </p>
                    );
                  })}
                </div>
              )}
            </section>

            {doc.plan && (
              <p className="no-print mt-10 border-t pt-2 text-right font-sans text-[8pt] text-black/45 tabular-nums">
                {DOC_KIND_LABEL[doc.plan.kind]} 분량 · {written.reduce((a, c) => a + c.chars, 0).toLocaleString()} / {doc.plan.targets.reduce((a, b) => a + b, 0).toLocaleString()}자
              </p>
            )}
          </article>
        </div>
      )}
    </div>
  );
}
