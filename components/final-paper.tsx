"use client";

import { Fragment, useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, Printer } from "lucide-react";
import { toast } from "sonner";
import { markDocStage } from "@/app/write-actions";
import { FinalExport } from "@/components/final-export";
import { Button } from "@/components/ui/button";
import { buildReferences } from "@/lib/bib";
import { outline, tableCaption, type Block, type Parts } from "@/lib/export-doc";
import type { Bib, Source, ThesisDoc } from "@/lib/types";
import { cn } from "@/lib/utils";
import { chapterChars, DOC_KIND_LABEL, missingBib, tocDefault } from "@/lib/writing";

// 최종 원고 화면 (/final): 글쓰기에 저장된 원고만으로 A4 학술 논문 모양을 그린다. 내용은 하나도 만들어 넣지 않는다.
// 장 Ⅰ. Ⅱ. / 절 1.1 / 목 1.1.1 · 문단 첫 줄 들여쓰기·양쪽 정렬·명조 계열 · 각주는 장 끝에 모음 · 참고문헌 맨 끝

type PaperSource = Pick<Source, "id" | "title" | "origin" | "type"> & { bib?: Bib | null };

const ROMAN = ["Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ", "Ⅴ", "Ⅵ", "Ⅶ", "Ⅷ", "Ⅸ", "Ⅹ", "Ⅺ", "Ⅻ"];
const roman = (n: number) => ROMAN[n - 1] ?? String(n);
const SERIF = `"HCR Batang", "함초롬바탕", "Batang", "바탕", "AppleMyungjo", "Nanum Myeongjo", "Noto Serif KR", serif`;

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
  const o = outline(doc, refs.map((r) => r.text));
  const chs = chapters(o.blocks);
  const written = chapterChars(doc.body);
  const byId = new Map(sources.map((s) => [s.id, s]));
  const empty = !doc.title.trim() && !doc.body.trim();
  // 목차: 기본은 분량 설정이 학위논문일 때만 켬 (학술지 논문은 보통 목차가 없음)
  const [toc, setToc] = useState(() => tocDefault(doc));
  // 양식 보기: 학술지 논문(목차 없음·줄 간격 160%) / 학위논문(목차·180%)
  const [form, setForm] = useState<"journal" | "thesis">(() => (tocDefault(doc) ? "thesis" : "journal"));
  const [finalAt, setFinalAt] = useState(doc.marks?.finalAt);
  const [marking, startMark] = useTransition();
  // 목차 줄: 장 Ⅰ. (굵게) / 절 1.1 (한 칸) / 목 1.1.1 (두 칸) / 참고문헌
  const tocLines: { level: 0 | 1 | 2; label: string }[] = [];
  let chNo = 0;
  for (const b of o.blocks)
    if (b.kind === "heading")
      tocLines.push({ level: b.level, label: b.level === 0 ? `${roman(++chNo)}. ${b.text}` : `${b.num.replace(/\.$/, "")} ${b.text}` });
  if (refs.length) tocLines.push({ level: 0, label: "참고문헌" });

  return (
    <div className="flex flex-col gap-4">
      {/* 인쇄할 때는 이 종이만 나오게 */}
      <style>{`
        @page { size: A4; margin: 25mm 25mm 22mm; @bottom-center { content: counter(page); font-family: serif; font-size: 9pt; color: #444; } }
        @media print {
          body * { visibility: hidden !important; }
          #final-paper, #final-paper * { visibility: visible !important; }
          #final-paper { position: absolute; inset: 0 auto auto 0; width: 100%; box-shadow: none !important; border: 0 !important; padding: 0 !important; margin: 0 !important; }
          .paper-break { break-before: page; }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="no-print flex flex-wrap items-center gap-2">
        <Button onClick={() => window.print()} disabled={empty}>
          <Printer />
          PDF로 저장(인쇄)
        </Button>
        <FinalExport doc={doc} projectId={projectId} references={refs.map((r) => r.text)} online={online} disabled={empty} toc={toc} />
        <div className="inline-flex rounded-lg border p-0.5" role="group" aria-label="양식">
          {(["journal", "thesis"] as const).map((f) => (
            <Button
              key={f}
              size="sm"
              variant={form === f ? "secondary" : "ghost"}
              onClick={() => {
                setForm(f);
                setToc(f === "thesis");
              }}
            >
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
            className="mx-auto w-full max-w-[210mm] bg-white px-[9%] py-[11%] text-[10.5pt] text-[#111] shadow-lg ring-1 ring-black/10"
            style={{ fontFamily: SERIF, lineHeight: form === "journal" ? 1.6 : 1.85 }}
          >
            {/* 머리: 학교명 · 제목 · 저자 */}
            <p className="text-center text-[10pt] tracking-[0.3em] text-black/70">한국외국어대학교</p>
            <h1 className="mt-6 text-center text-[17pt] leading-snug font-bold break-keep">{doc.title.trim() ? marked(doc.title) : marked("[보완 필요] 논문 제목")}</h1>
            <p className="mt-5 text-right text-[11pt]">
              {doc.author.trim() || marked("[보완 필요] 저자")}
              {doc.affiliation.trim() && <sup className="text-[0.7em]">＊</sup>}
            </p>

            {/* 목차 (제목·저자 아래, 국문초록 위) */}
            {toc && tocLines.length > 0 && (
              <nav className="mt-8 border border-black/60 px-[6%] py-4 text-[10pt] leading-[1.9]" aria-label="목차">
                <h2 className="mb-3 text-center text-[12pt] font-bold tracking-[0.6em]">목 차</h2>
                {tocLines.map((l, i) => (
                  <p key={i} className={cn(l.level === 0 ? "mt-1 font-bold" : l.level === 1 ? "pl-[1.5em]" : "pl-[3em] text-[9.5pt]")}>
                    {marked(l.label)}
                  </p>
                ))}
              </nav>
            )}

            {/* 국문초록 상자 (아직 없으면 [보완 필요] 로 자리만) */}
            {(
              <section className="mt-8 text-[9.5pt] leading-[1.8]">
                <h2 className="mb-2 text-center text-[11pt] font-bold tracking-[0.4em]">국문초록</h2>
                {o.abstract ? (
                  o.abstract.split(/\n\s*\n/).map((p, i) => (
                    <p key={i} className="indent-[1em] text-justify">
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
            )}

            {/* 본문: 장마다 */}
            {chs.map((ch, ci) => {
              const ids = notesIn(ch.blocks);
              const goal = ch.no && doc.plan ? doc.plan.targets[ch.no - 1] : undefined;
              const chars = ch.no ? written[ch.no - 1]?.chars : undefined;
              return (
                <section key={ci} className="mt-10">
                  {ch.no > 0 && (
                    <h2 className="mb-3 flex items-baseline gap-2 text-[13pt] font-bold">
                      <span>
                        {roman(ch.no)}. {marked(ch.title)}
                      </span>
                      {chars !== undefined && (
                        <span className="no-print ml-auto font-sans text-[8pt] font-normal text-black/45 tabular-nums">
                          {chars.toLocaleString()}
                          {goal ? ` / ${goal.toLocaleString()}자` : "자"}
                        </span>
                      )}
                    </h2>
                  )}
                  <div className="flex flex-col gap-1.5">
                    {ch.blocks.map((b, bi) => {
                      if (b.kind === "heading") {
                        // 절 1.1 · 목 1.1.1 (장 번호는 아라비아 숫자로)
                        const num = b.num.replace(/\.$/, "");
                        return (
                          <h3 key={bi} className={cn("font-bold", b.level === 1 ? "mt-5 text-[11.5pt]" : "mt-3 text-[10.5pt]")}>
                            {num} {marked(b.text)}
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
                        <p key={bi} className="indent-[1em] text-justify">
                          <Inline parts={b.parts} />
                        </p>
                      );
                    })}
                  </div>
                  {/* 이 장의 각주 */}
                  {(ids.length > 0 || (ci === 0 && doc.affiliation.trim())) && (
                    <aside className="mt-4 text-[8.5pt] leading-[1.6] before:mb-1.5 before:block before:w-2/5 before:border-t before:border-black/60 before:content-['']">
                      {ci === 0 && doc.affiliation.trim() && <p>＊ {doc.affiliation}</p>}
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

            {/* 참고문헌 (HUFS 양식, 새 쪽) */}
            <section className="paper-break mt-14">
              <h2 className="mb-4 text-center text-[13pt] font-bold tracking-[0.4em]">참고문헌</h2>
              {refs.length === 0 ? (
                <p className="text-center text-[9.5pt] text-black/50">글쓰기에서 ‘자료로 각주’로 출처를 달면 여기에 모여요.</p>
              ) : (
                <div className="flex flex-col gap-1 text-[9.5pt] leading-[1.7]">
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
