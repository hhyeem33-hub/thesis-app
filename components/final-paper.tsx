"use client";

import { Fragment, useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, Printer } from "lucide-react";
import { toast } from "sonner";
import { markDocStage } from "@/app/write-actions";
import { FinalExport } from "@/components/final-export";
import { Button } from "@/components/ui/button";
import { buildReferences } from "@/lib/bib";
import { foreignAbstracts, MYEONGJO_CSS, outline, tableCaption, tocLines, type Block, type PaperForm, type Parts } from "@/lib/export-doc";
import type { Bib, Source, ThesisDoc } from "@/lib/types";
import { cn } from "@/lib/utils";
import { chapterChars, DOC_KIND_LABEL, missingBib, paperFormOf, tocDefault } from "@/lib/writing";

// 최종 원고 화면 (/final): 글쓰기에 저장된 원고만으로 A4 학술 논문 모양을 그린다. 내용은 하나도 만들어 넣지 않는다.
// 학교 양식: 장 1. / 절 1.1. / 목 1.1.1 (아라비아 숫자) · 명조 10pt 180% · 학술지 = 본문 인용, 학위논문 = 표지·초록·목차 쪽 + 각주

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
  // 양식: 글 종류가 학위논문(석사·박사)이면 학위논문 양식, 나머지는 학교 학술지 양식
  const [form, setForm] = useState<PaperForm>(() => paperFormOf(doc.plan?.kind));
  const journal = form === "journal";
  // 목차: 학술지 = 작은 ＜목 차＞ 표(장만), 학위논문 = 목차 쪽. 연구보고서만 기본으로 끔
  const [toc, setToc] = useState(() => tocDefault(doc));
  const o = outline(doc, refs.map((r) => r.text), { toc, form, sources });
  const chs = chapters(o.blocks);
  const written = chapterChars(doc.body);
  const byId = new Map(sources.map((s) => [s.id, s]));
  const empty = !doc.title.trim() && !doc.body.trim();
  const [finalAt, setFinalAt] = useState(doc.marks?.finalAt);
  const [marking, startMark] = useTransition();
  const lines = tocLines(o);
  const star = journal ? "＊＊" : "＊";
  const foreign = foreignAbstracts(o);

  const abstractBlock = (
    <section className={cn("mt-8 text-[9.5pt] leading-[1.8]", !journal && "paper-break mt-0")}>
      <h2 className="mb-2 text-center text-[11pt] font-bold tracking-[0.4em]">국문초록</h2>
      {o.abstract ? (
        o.abstract.split(/\n\s*\n/).map((p, i) => (
          <p key={i} className="indent-[10pt] text-justify">
            {marked(p.replace(/\n/g, " "))}
          </p>
        ))
      ) : (
        <p className="text-center">{marked("[보완 필요] 국문초록")}</p>
      )}
      <p className="mt-3">
        <b>주제어</b> : {o.keywords ? o.keywords.split(/[,，]/).map((k) => k.trim()).filter(Boolean).join(", ") : marked("[보완 필요]")}
      </p>
    </section>
  );

  const tocBlock =
    toc && lines.length > 0 ? (
      journal ? (
        // 학술지: 작은 테두리 표 — 장 제목만
        <nav className="mx-auto mt-6 w-fit min-w-[55mm] max-w-[100mm] border border-black/70 px-4 py-2 text-[9pt] leading-[1.6]" aria-label="목차">
          <p className="mb-1 text-center text-[10pt] font-bold whitespace-pre">＜목  차＞</p>
          {lines.map((l, i) => (
            <p key={i}>{marked([l.num, l.text].filter(Boolean).join(" "))}</p>
          ))}
        </nav>
      ) : (
        // 학위논문: 목차 쪽 (장 굵게 / 절 한 칸 / 목 두 칸)
        <nav className="paper-break text-[10pt] leading-[1.9]" aria-label="목차">
          <h2 className="mb-4 text-center text-[13pt] font-bold tracking-[0.6em]">목 차</h2>
          {lines.map((l, i) => (
            <p key={i} className={cn(l.level === 0 ? "mt-1 font-bold" : l.level === 1 ? "pl-[1.5em]" : "pl-[3em]")}>
              {marked([l.num.replace(/\.$/, l.level === 0 ? "." : ""), l.text].filter(Boolean).join(" "))}
            </p>
          ))}
        </nav>
      )
    ) : null;

  return (
    <div className="flex flex-col gap-4">
      {/* 인쇄할 때는 이 종이만 나오게. 학교 양식: A4 · 위 20mm · 아래 15mm · 좌우 30mm */}
      <style>{`
        @page { size: A4; margin: 20mm 30mm 15mm; @bottom-center { content: counter(page); font-family: serif; font-size: 9pt; color: #444; } }
        #final-paper .paper-break { border-top: 1px dashed rgba(0,0,0,.25); margin-top: 3rem; padding-top: 2.5rem; }
        @media print {
          body * { visibility: hidden !important; }
          #final-paper, #final-paper * { visibility: visible !important; }
          #final-paper { position: absolute; inset: 0 auto auto 0; width: 100%; box-shadow: none !important; border: 0 !important; padding: 0 !important; margin: 0 !important; }
          #final-paper .paper-break { break-before: page; border-top: 0; margin-top: 0; padding-top: 0; }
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
          form={form}
          sources={sources}
        />
        <div className="inline-flex rounded-lg border p-0.5" role="group" aria-label="양식">
          {(["journal", "thesis"] as const).map((f) => (
            <Button key={f} size="sm" variant={form === f ? "secondary" : "ghost"} onClick={() => setForm(f)}>
              {f === "journal" ? "학술지 양식" : "학위논문 양식"}
            </Button>
          ))}
        </div>
        <label className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm">
          <input type="checkbox" checked={toc} onChange={(e) => setToc(e.target.checked)} />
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
        {journal
          ? "학술지 양식: A4 · 여백 위20·아래15·좌우30mm · 명조 · 제목 14pt 가운데 · 이름 11.5pt 오른쪽＊＊ · 작은 ＜목 차＞ 표(장만) · 장 13pt 가운데 / 절 11pt / 목 10pt · 본문 10pt 양쪽 정렬 180% · 본문 인용 (저자 연도:쪽) · 참고문헌 9pt 내어쓰기"
          : "학위논문 양식: 표지 → 국문초록 → 목차 → 본문 (쪽마다 나눔, 점선 = 새 쪽) · 번호 1. / 1.1. / 1.1.1 · 출처는 각주 · 영문·중문 초록은 참고문헌 뒤"}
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
            {journal ? (
              <>
                {/* 학술지: 제목 14pt 가운데 · 이름 11.5pt 오른쪽 + ＊＊ */}
                <h1 className="text-center text-[14pt] leading-snug font-bold break-keep">{doc.title.trim() ? marked(doc.title) : marked("[보완 필요] 논문 제목")}</h1>
                <p className="mt-4 text-right text-[11.5pt]">
                  {doc.author.trim() || marked("[보완 필요] 저자")}
                  {doc.affiliation.trim() && <sup className="text-[0.7em]">{star}</sup>}
                </p>
                {tocBlock}
                {abstractBlock}
              </>
            ) : (
              <>
                {/* 학위논문: 표지 쪽 */}
                <section className="flex min-h-[200mm] flex-col items-center justify-center gap-10 text-center">
                  <h1 className="text-[18pt] leading-snug font-bold break-keep">{doc.title.trim() ? marked(doc.title) : marked("[보완 필요] 논문 제목")}</h1>
                  <p className="text-[12pt] tracking-[0.2em]">한국외국어대학교 대학원</p>
                  <p className="text-[12pt]">
                    {doc.author.trim() || marked("[보완 필요] 저자")}
                    {doc.affiliation.trim() && <sup className="text-[0.7em]">{star}</sup>}
                  </p>
                  {doc.plan && <p className="font-sans text-[8pt] text-black/40 no-print">{DOC_KIND_LABEL[doc.plan.kind]}</p>}
                </section>
                {abstractBlock}
                {tocBlock}
              </>
            )}

            {/* 본문: 장마다 */}
            {chs.map((ch, ci) => {
              const ids = notesIn(ch.blocks);
              const goal = ch.no && doc.plan ? doc.plan.targets[ch.no - 1] : undefined;
              const chars = ch.no ? written[ch.no - 1]?.chars : undefined;
              return (
                <section key={ci} className={cn("mt-10", !journal && ci === 0 && "paper-break")}>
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
                  {/* 이 장의 각주 (학술지 양식은 출처 각주가 본문 인용으로 바뀌어 설명 각주만 남음) */}
                  {(ids.length > 0 || (ci === 0 && doc.affiliation.trim())) && (
                    <aside className="mt-4 text-[8.5pt] leading-[1.6] before:mb-1.5 before:block before:w-2/5 before:border-t before:border-black/60 before:content-['']">
                      {ci === 0 && doc.affiliation.trim() && (
                        <p>
                          {star} {doc.affiliation}
                        </p>
                      )}
                      {ids.map((n) => (
                        <p key={n} className="pl-[1.2em] -indent-[1.2em]">
                          <sup className="mr-0.5">{n}</sup>
                          {marked(o.notes[n - 1] ?? "[보완 필요]")}
                        </p>
                      ))}
                    </aside>
                  )}
                </section>
              );
            })}

            {/* 참고문헌 (새 쪽 · 가운데 제목 · 9pt 내어쓰기 · 국문→중문→영문) */}
            <section className="paper-break mt-14">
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
                          <span className="ml-1.5 inline-block rounded-sm border border-red-600 px-1 indent-0 font-sans text-[7.5pt] font-semibold text-red-600">
                            서지 정보 보완 필요 · {miss.join("·")}
                          </span>
                        )}
                      </p>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 영문·중문 초록 (있을 때만, 새 쪽) */}
            {foreign.map((a) => (
              <section key={a.title} className="paper-break mt-14 text-[10pt]">
                <h2 className="mb-3 text-center text-[13pt] font-bold">{a.title}</h2>
                {a.text
                  .split(/\n\s*\n/)
                  .filter((p) => p.trim())
                  .map((p, i) => (
                    <p key={i} className="indent-[10pt] text-justify">
                      {marked(p.replace(/\n/g, " "))}
                    </p>
                  ))}
                {a.kw && (
                  <p className="mt-3">
                    <b>{a.kwLabel}</b> : {a.kw}
                  </p>
                )}
              </section>
            ))}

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
