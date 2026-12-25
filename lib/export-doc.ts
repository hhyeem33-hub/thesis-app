import { dropNeed, footnoteNumbers, MARK_RE } from "./bib";
import { formatNotes } from "./notes";
import { parseTable } from "./table";
import type { Bib, Footnote, Source, ThesisDoc } from "./types";

// 글쓰기 원고 → 출력용 구조 (HTML · Markdown · PDF(인쇄) · Word 공용)
// 장 "# " → 1. / 절 "## " → 1.1. / 목 "### " → 1.1.1, 각주 [^id] → 본문 순서 번호

export type ExportDoc = Pick<ThesisDoc, "title" | "author" | "affiliation" | "body" | "footnotes" | "abstract" | "keywords" | "plan"> &
  Partial<Pick<ThesisDoc, "abstractEn" | "keywordsEn" | "abstractZh" | "keywordsZh" | "noteBib">>;

/**
 * 출력 양식: journal = 학교 학술지 양식(A4 · 여백 위20 아래15 좌우30mm · 명조 · 제목 14pt 가운데 · 이름 11.5pt 오른쪽＊＊ ·
 * 작은 ＜목 차＞ 표(장만) · 장 13pt 가운데 / 절 11pt / 목 10pt · 본문 10pt 180% 첫줄 10pt · 본문 인용 (저자 연도:쪽) · 참고문헌 9pt 내어쓰기)
 * thesis = 학위논문(석사·박사): 표지 · 국문초록 · 목차 쪽을 따로, 번호는 같은 아라비아 숫자, 출처는 각주
 */
export type PaperForm = "journal" | "thesis";

/** 글자와 각주 번호가 번갈아 나온다 */
export type Parts = (string | { note: number })[];

export type Block =
  | { kind: "heading"; level: 0 | 1 | 2; num: string; text: string }
  | { kind: "para"; parts: Parts }
  /** 표: 첫 행은 머리글, no = <표 N> 번호 */
  | { kind: "table"; no: number; caption: string; rows: Parts[][] };

/** 표 제목: 외대 양식처럼 "<표 1> 제목" */
export const tableCaption = (b: { no: number; caption: string }) => `<표 ${b.no}>${b.caption ? ` ${b.caption}` : ""}`;

export type Outline = {
  title: string;
  author: string;
  affiliation: string;
  /** 국문 초록 (문단은 빈 줄로) · 주제어 (없으면 빈 문자열) */
  abstract: string;
  keywords: string;
  blocks: Block[];
  /** 본문 순서대로의 각주 글 */
  notes: string[];
  references: string[];
  /** 목차를 넣을지 (제목·저자 아래, 국문 초록 위) */
  toc: boolean;
  form: PaperForm;
  /** 영문·중문 초록 (참고문헌 뒤) */
  abstractEn: string;
  keywordsEn: string;
  abstractZh: string;
  keywordsZh: string;
};

/** 목차 줄: 학술지 양식은 장 제목만 */
export function tocLines(o: Pick<Outline, "blocks" | "references" | "form">) {
  return o.form === "journal" ? tocEntries(o).filter((e) => e.level === 0 && e.num) : tocEntries(o);
}

/** 목차 줄: 장(#)·절(##)·목(###) 제목 + 참고문헌. num 은 본문과 같은 번호(1. / 1.1. / 1.1.1) */
export function tocEntries(o: Pick<Outline, "blocks" | "references">) {
  const out: { level: 0 | 1 | 2; num: string; text: string }[] = [];
  for (const b of o.blocks) if (b.kind === "heading") out.push({ level: b.level, num: b.num, text: b.text });
  if (o.references.length) out.push({ level: 0, num: "", text: "참고문헌" });
  return out;
}

export function outline(
  doc0: ExportDoc,
  references: string[],
  opts: { toc?: boolean; form?: PaperForm; sources?: (Pick<Source, "id" | "title"> & { bib?: Bib | null })[] } = {}
): Outline {
  // 글 종류와 상관없이 학교 논문양식(논문양식.hwpx) 하나: 표지·초록 없음, 자료 각주 = 처음은 전체 서지, 다음부터 저자(연도:쪽)
  // 참고문헌은 바꾸기 전 원고로 만든 것을 그대로 받는다. opts.form 은 예전 호출 호환용(무시)
  const form: PaperForm = "journal";
  const doc = opts.sources ? formatNotes(doc0, opts.sources) : doc0;
  const numbers = footnoteNumbers(doc.body);
  const fnText = new Map(doc.footnotes.map((f) => [f.id, f.text]));
  const notes: string[] = [];
  for (const [id, n] of numbers) notes[n - 1] = dropNeed(fnText.get(id) ?? "").trim() || "출처 확인 중";
  const count = [0, 0, 0];
  const blocks: Block[] = [];
  const toParts = (text: string): Parts => {
    const parts: Parts = [];
    text
      .replace(/\n/g, " ")
      .split(MARK_RE)
      .forEach((piece, i) => {
        if (i % 2 === 1) {
          const n = numbers.get(piece);
          if (n) parts.push({ note: n });
        } else if (piece) parts.push(piece);
      });
    return parts;
  };
  let tableNo = 0;
  for (const raw of doc.body.split(/\n\s*\n|\n(?=#{1,3}\s)/)) {
    // 출력물에는 [보완 필요] 표시를 남기지 않는다 (원고와 보완 목록에는 그대로)
    const b = dropNeed(raw).trim();
    if (!b) continue;
    const h = b.match(/^(#{1,3})\s+(.+)$/);
    if (h && !b.includes("\n")) {
      const level = (h[1].length - 1) as 0 | 1 | 2;
      count[level]++;
      for (let k = level + 1; k < 3; k++) count[k] = 0;
      blocks.push({ kind: "heading", level, num: count.slice(0, level + 1).join(".") + (level < 2 ? "." : ""), text: h[2].trim() });
      continue;
    }
    const t = parseTable(b);
    if (t) {
      if (t.before) blocks.push({ kind: "para", parts: toParts(t.before) });
      blocks.push({ kind: "table", no: ++tableNo, caption: t.caption, rows: t.rows.map((r) => r.map(toParts)) });
      continue;
    }
    blocks.push({ kind: "para", parts: toParts(b) });
  }
  return {
    title: dropNeed(doc.title).trim() || "(제목 없음)",
    author: doc.author.trim(),
    affiliation: doc.affiliation.trim(),
    // 초록·주제어는 원고에만 남기고 출력에는 넣지 않는다 (학교 양식에 없음)
    abstract: "",
    keywords: "",
    blocks,
    notes,
    references,
    toc: !!opts.toc,
    form,
    abstractEn: "",
    keywordsEn: "",
    abstractZh: "",
    keywordsZh: "",
  };
}

/** 영문·중문 초록 묶음 (참고문헌 뒤) */
export function foreignAbstracts(o: Pick<Outline, "abstractEn" | "keywordsEn" | "abstractZh" | "keywordsZh">) {
  return [
    { title: "Abstract", text: o.abstractEn, kwLabel: "Keywords", kw: o.keywordsEn },
    { title: "中文摘要", text: o.abstractZh, kwLabel: "关键词", kw: o.keywordsZh },
  ].filter((a) => a.text || a.kw);
}

/** 소비자 후기 원문을 밝힌 설명 각주 (자료 없이도 출처가 있음) */
export const REVIEW_NOTE = "소비자 후기 원문:";

/** 내려받기 전에 확인할 곳: 원고의 [보완 필요] 자리(출력에서는 표시만 빠짐), 출처(라이브러리 자료)가 없는 각주 */
export function checkPoints(doc: ExportDoc, references: string[]) {
  const used = footnoteNumbers(doc.body);
  const usedNotes: Footnote[] = doc.footnotes.filter((f) => used.has(f.id));
  // 본문에는 있는데 각주 내용이 없는 표시도 "출처 없음"으로 센다
  const missing = [...used.keys()].filter((id) => !doc.footnotes.some((f) => f.id === id)).length;
  const texts = [doc.title, doc.body, ...usedNotes.filter((f) => !f.sourceId).map((f) => f.text), ...references];
  const need = texts.reduce((n, t) => n + (t.match(/\[보완 필요[^\]]*\]/g)?.length ?? 0), 0) + (doc.title.trim() ? 0 : 1);
  const noSource = usedNotes.filter((f) => !f.sourceId && !f.text.startsWith(REVIEW_NOTE)).length + missing;
  return { need, noSource, total: need + noSource };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** 명조 글꼴 (한양신명조가 있으면 그것, 없으면 비슷한 명조) */
export const MYEONGJO_CSS = `"한양신명조", "HYSinMyeongJo-Medium", "HY신명조", "HCR Batang", "함초롬바탕", "Batang", "바탕", "AppleMyungjo", "Nanum Myeongjo", "Noto Serif KR", serif`;

/** 한 파일로 열리는 HTML (인쇄·PDF 저장에도 그대로 쓴다) */
export function toHtml(o: Outline, opts: { print?: boolean } = {}) {
  const journal = o.form === "journal";
  // 같은 각주가 여러 번 나오면 되돌아가기 자리(id)는 처음 한 번만
  const seen = new Set<number>();
  const html = (parts: Parts) =>
    parts
      .map((p) => {
        if (typeof p === "string") return esc(p);
        const id = seen.has(p.note) ? "" : ` id="r${p.note}"`;
        seen.add(p.note);
        return `<sup><a href="#fn${p.note}"${id}>${p.note}</a></sup>`;
      })
      .join("");
  const body = o.blocks
    .map((b) => {
      if (b.kind === "heading") {
        const tag = ["h2", "h3", "h4"][b.level];
        return `<${tag}>${esc(b.num)} ${esc(b.text)}</${tag}>`;
      }
      if (b.kind === "table") {
        const [head, ...rest] = b.rows;
        const row = (r: Parts[], tag: string) => `<tr>${r.map((c) => `<${tag}>${html(c)}</${tag}>`).join("")}</tr>`;
        return `<table><caption>${esc(tableCaption(b))}</caption><thead>${row(head, "th")}</thead><tbody>${rest
          .map((r) => row(r, "td"))
          .join("")}</tbody></table>`;
      }
      return `<p>${html(b.parts)}</p>`;
    })
    .join("\n");
  const star = journal ? "＊＊" : "＊";
  const affNote = o.affiliation ? `<p class="aff">${star} ${esc(o.affiliation)}</p>` : "";
  const notes =
    o.notes.length || affNote
      ? `<section class="notes">${affNote}${o.notes.length ? `<ol>${o.notes.map((n, i) => `<li id="fn${i + 1}">${esc(n)} <a href="#r${i + 1}">↩</a></li>`).join("")}</ol>` : ""}</section>`
      : "";
  const refs = o.references.length
    ? `<section class="refs"><h2 class="refs-head">참고문헌</h2>${o.references.map((r) => `<p>${esc(r)}</p>`).join("")}</section>`
    : "";
  const foreign = foreignAbstracts(o)
    .map(
      (a) =>
        `<section class="abstract foreign"><h2>${esc(a.title)}</h2>${a.text
          .split(/\n\s*\n/)
          .filter((p) => p.trim())
          .map((p) => `<p>${esc(p.replace(/\n/g, " "))}</p>`)
          .join("")}${a.kw ? `<p class="kw"><b>${a.kwLabel}</b>: ${esc(a.kw)}</p>` : ""}</section>`
    )
    .join("\n");
  const author = o.author ? `<p class="byline">${esc(o.author)}${o.affiliation ? `<sup>${star}</sup>` : ""}</p>` : "";
  // 학위논문: 표지 → 국문초록 → 목차 → 본문, 쪽마다 나눔
  const front = journal
    ? `<h1>${esc(o.title)}</h1>\n${author}\n${o.toc ? tocHtml(o) : ""}\n${abstractHtml(o)}`
    : `<section class="cover"><h1>${esc(o.title)}</h1>${author}</section>\n${abstractHtml(o, true)}\n${o.toc ? tocHtml(o, true) : ""}`;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<style>
  @page { size: A4; margin: 20mm 30mm 15mm; @bottom-center { content: counter(page); font-size: 9pt; color: #555; } }
  body { font-family: ${MYEONGJO_CSS}; font-size: 10pt; line-height: 1.8; color: #111; max-width: 150mm; margin: 2rem auto; padding: 0 1rem; }
  h1 { font-size: 14pt; text-align: center; margin: 0 0 1rem; font-weight: bold; }
  .byline { text-align: right; font-size: 11.5pt; margin: 0 0 1.5rem; text-indent: 0; }
  .byline sup { font-size: .7em; }
  h2 { font-size: 13pt; text-align: center; margin: 1.6rem 0 .8rem; }
  h3 { font-size: 11pt; margin: 1.2rem 0 .4rem; }
  h4 { font-size: 10pt; margin: 1rem 0 .3rem; }
  p { text-align: justify; text-indent: 10pt; margin: 0; }
  sup a { text-decoration: none; color: inherit; }
  table { border-collapse: collapse; width: 100%; margin: .8rem 0 1.2rem; font-size: 9pt; line-height: 1.5; page-break-inside: avoid; }
  caption { caption-side: top; text-align: center; font-weight: bold; margin-bottom: .3rem; }
  th, td { border: 1px solid #555; padding: .3rem .5rem; vertical-align: middle; text-align: left; }
  th { background: #f0f0f0; text-align: center; }
  thead { display: table-header-group; }
  @media print { th { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  .toc { margin: 0 auto 1.5rem; padding: .5rem 1rem .6rem; border: 1px solid #333; width: fit-content; min-width: 55mm; max-width: 100mm; font-size: 9pt; line-height: 1.6; }
  .toc h2 { text-align: center; font-size: 10pt; margin: 0 0 .3rem; font-weight: bold; white-space: pre; }
  .toc p { text-indent: 0; margin: 0; text-align: left; }
  .toc .l1 { padding-left: 1.5em; }
  .toc .l2 { padding-left: 3em; }
  .toc.full { width: auto; max-width: none; border: 0; font-size: 10pt; line-height: 1.9; }
  .toc.full .l0 { font-weight: bold; margin-top: .3rem; }
  .notes { margin-top: 2rem; padding-top: .4rem; font-size: 9pt; line-height: 1.3; }
  .notes::before { content: ""; display: block; width: 40%; border-top: 1px solid #555; margin-bottom: .4rem; }
  .notes p { text-indent: 0; }
  .notes ol { padding-left: 1.4rem; margin: 0; }
  .notes a { text-decoration: none; color: #888; }
  .refs { margin-top: 2rem; break-before: page; }
  .refs-head { text-align: center; }
  .refs p { text-indent: -2em; padding-left: 2em; font-size: 9pt; line-height: 1.7; text-align: left; }
  .abstract { margin: 0 0 1.5rem; font-size: 9.5pt; }
  .abstract h2 { font-size: 11pt; margin: 0 0 .5rem; }
  .abstract .kw { text-indent: 0; margin-top: .5rem; }
  .foreign { break-before: page; margin-top: 2rem; }
  .cover { min-height: 230mm; display: flex; flex-direction: column; justify-content: center; }
  .cover h1 { font-size: 18pt; }
  .cover .byline { text-align: center; margin-top: 3rem; }
  .page { break-after: page; }
  ${opts.print ? "@media print { body { margin: 0; max-width: none; } .notes a[href^='#r'] { display: none; } }" : ""}
  ${journal ? "" : "@media print { .cover { break-after: page; } }"}
</style>
</head>
<body>
${front}
${body}
${notes}
${refs}
${foreign}
</body>
</html>`;
}

const md = (parts: Parts) => parts.map((p) => (typeof p === "string" ? p : `[^${p.note}]`)).join("");

/** 목차 (HTML·PDF): 학술지 = 작은 ＜목 차＞ 표(장만) · 학위논문 = 목차 쪽 (장 굵게, 절 한 칸, 목 두 칸) */
function tocHtml(o: Outline, page = false) {
  const lines = tocLines(o)
    .map((e) => `<p class="l${e.level}">${esc([e.num, e.text].filter(Boolean).join(" "))}</p>`)
    .join("");
  return o.form === "journal"
    ? `<section class="toc"><h2>＜목  차＞</h2>${lines}</section>`
    : `<section class="toc full${page ? " page" : ""}"><h2>목 차</h2>${lines}</section>`;
}

/** 국문 초록·주제어 (HTML·PDF) */
function abstractHtml(o: Outline, page = false) {
  if (!o.abstract && !o.keywords) return "";
  const paras = o.abstract
    .split(/\n\s*\n/)
    .map((p) => `<p>${esc(p.replace(/\n/g, " "))}</p>`)
    .join("");
  return `<section class="abstract${page ? " page" : ""}"><h2>국문 초록</h2>${paras}${o.keywords ? `<p class="kw"><b>주제어</b>: ${esc(o.keywords)}</p>` : ""}</section>`;
}

/** Markdown: 각주는 [^1] 형식, 참고문헌은 목록 */
export function toMarkdown(o: Outline) {
  const lines = [`# ${o.title}`, ""];
  const byline = [o.author, o.affiliation].filter(Boolean).join(" · ");
  if (byline) lines.push(`*${byline}*`, "");
  if (o.toc) {
    lines.push(o.form === "journal" ? "## ＜목  차＞" : "## 목 차", "");
    for (const e of tocLines(o)) lines.push(`${"  ".repeat(e.level)}- ${[e.num, e.text].filter(Boolean).join(" ")}`);
    lines.push("");
  }
  if (o.abstract) lines.push("## 국문 초록", "", o.abstract, "");
  if (o.keywords) lines.push(`**주제어**: ${o.keywords}`, "");
  for (const b of o.blocks) {
    if (b.kind === "heading") lines.push(`${"#".repeat(b.level + 2)} ${b.num} ${b.text}`, "");
    else if (b.kind === "table") {
      lines.push(`**${tableCaption(b)}**`, "");
      b.rows.forEach((r, i) => {
        lines.push(`| ${r.map((c) => md(c).replace(/\|/g, "\\|")).join(" | ")} |`);
        if (i === 0) lines.push(`| ${r.map(() => "---").join(" | ")} |`);
      });
      lines.push("");
    } else lines.push(md(b.parts), "");
  }
  if (o.references.length) {
    lines.push("## 참고문헌", "");
    o.references.forEach((r) => lines.push(`- ${r}`));
    lines.push("");
  }
  for (const a of foreignAbstracts(o)) {
    lines.push(`## ${a.title}`, "");
    if (a.text) lines.push(a.text, "");
    if (a.kw) lines.push(`**${a.kwLabel}**: ${a.kw}`, "");
  }
  o.notes.forEach((n, i) => lines.push(`[^${i + 1}]: ${n}`));
  return lines.join("\n").trimEnd() + "\n";
}

/** Word(.docx): 진짜 각주(쪽 아래)로 넣는다. 브라우저에서 만든다 (온라인에서도 됨) */
export async function toDocx(o: Outline): Promise<Blob> {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    Footer,
    FootnoteReferenceRun,
    HeadingLevel,
    Packer,
    PageNumber,
    Paragraph,
    Table,
    TableCell,
    TableOfContents,
    TableRow,
    TextRun,
    VerticalAlign,
    WidthType,
  } = await import("docx");
  const journal = o.form === "journal";
  // 학교 양식: 한양신명조 (워드에 없으면 비슷한 명조로 보임) · 본문 10pt · 180%
  const FONT = journal ? "한양신명조" : "함초롬바탕";
  const BODY = 20; // 10pt (반 포인트 단위)
  const LINE = 432; // 180% (240 = 100%)
  const INDENT = 200; // 첫 줄 10pt (twip)
  // A4(11906) - 좌우 여백 30mm(1701)×2 = 본문 너비 (twip)
  const TEXT_WIDTH = 11906 - 1701 * 2;
  const runs = (parts: Parts, size: number, bold = false) =>
    parts.map((p) => (typeof p === "string" ? new TextRun({ text: p, size, bold, font: FONT }) : new FootnoteReferenceRun(p.note)));
  const line = { style: BorderStyle.SINGLE, size: 4, color: "555555" };
  const table = (b: Extract<Block, { kind: "table" }>) => {
    const cols = b.rows[0].length;
    const widths = Array.from({ length: cols }, (_, i) => Math.floor(TEXT_WIDTH / cols) + (i === cols - 1 ? TEXT_WIDTH % cols : 0));
    return new Table({
      width: { size: TEXT_WIDTH, type: WidthType.DXA },
      columnWidths: widths,
      borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line },
      rows: b.rows.map(
        (r, ri) =>
          new TableRow({
            tableHeader: ri === 0,
            cantSplit: true,
            children: r.map(
              (c, ci) =>
                new TableCell({
                  width: { size: widths[ci], type: WidthType.DXA },
                  verticalAlign: VerticalAlign.CENTER,
                  margins: { top: 60, bottom: 60, left: 100, right: 100 },
                  shading: ri === 0 ? { fill: "F0F0F0" } : undefined,
                  children: [
                    new Paragraph({ alignment: ri === 0 ? AlignmentType.CENTER : AlignmentType.LEFT, children: runs(c, 19, ri === 0) }),
                  ],
                })
            ),
          })
      ),
    });
  };
  type Child = InstanceType<typeof Paragraph> | InstanceType<typeof Table> | InstanceType<typeof TableOfContents>;
  const children: Child[] = [];
  const star = journal ? "＊＊" : "＊";
  // 제목 14pt 가운데 · 이름 11.5pt 오른쪽 + ＊＊ (소속은 바로 아래 작은 글씨)
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: journal ? 0 : 3000, after: 240 },
      children: [new TextRun({ text: o.title, bold: true, size: journal ? 28 : 36, font: FONT })],
    })
  );
  if (o.author)
    children.push(
      new Paragraph({
        alignment: journal ? AlignmentType.RIGHT : AlignmentType.CENTER,
        spacing: { before: journal ? 0 : 1200, after: 120 },
        children: [new TextRun({ text: o.author, size: 23, font: FONT }), ...(o.affiliation ? [new TextRun({ text: star, size: 23, font: FONT, superScript: true })] : [])],
      })
    );
  if (o.affiliation)
    children.push(
      new Paragraph({
        alignment: journal ? AlignmentType.RIGHT : AlignmentType.CENTER,
        spacing: { after: 360 },
        children: [new TextRun({ text: `${star} ${o.affiliation}`, size: 16, font: FONT })],
      })
    );
  const abstract = (pageBreak: boolean) => {
    if (!o.abstract && !o.keywords) return;
    children.push(
      new Paragraph({ pageBreakBefore: pageBreak, alignment: AlignmentType.CENTER, spacing: { before: 120, after: 120 }, children: [new TextRun({ text: "국문 초록", bold: true, size: 22, font: FONT })] })
    );
    for (const p of o.abstract.split(/\n\s*\n/).filter((x) => x.trim()))
      children.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          indent: { firstLine: INDENT },
          spacing: { line: LINE },
          children: [new TextRun({ text: p.replace(/\n/g, " "), size: 19, font: FONT })],
        })
      );
    if (o.keywords)
      children.push(new Paragraph({ spacing: { before: 80, after: 400 }, children: [new TextRun({ text: "주제어: ", bold: true, size: 19, font: FONT }), new TextRun({ text: o.keywords, size: 19, font: FONT })] }));
  };
  const toc = (pageBreak: boolean) => {
    if (!o.toc) return;
    if (journal) {
      // 학술지: 작은 테두리 표 ＜목  차＞ + 장 제목만
      const w = 4800;
      children.push(
        new Table({
          width: { size: w, type: WidthType.DXA },
          columnWidths: [w],
          alignment: AlignmentType.CENTER,
          borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: w, type: WidthType.DXA },
                  margins: { top: 80, bottom: 80, left: 160, right: 160 },
                  children: [
                    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new TextRun({ text: "＜목  차＞", bold: true, size: 19, font: FONT })] }),
                    ...tocLines(o).map((e) => new Paragraph({ children: [new TextRun({ text: [e.num, e.text].filter(Boolean).join(" "), size: 18, font: FONT })] })),
                  ],
                }),
              ],
            }),
          ],
        }),
        new Paragraph({ spacing: { after: 240 }, children: [] })
      );
      return;
    }
    // 학위논문: 워드의 진짜 목차(필드) — 열 때 ‘필드 업데이트’를 누르면 쪽 번호가 채워진다
    children.push(
      new Paragraph({ pageBreakBefore: pageBreak, alignment: AlignmentType.CENTER, spacing: { before: 120, after: 160 }, children: [new TextRun({ text: "목 차", bold: true, size: 24, font: FONT })] }),
      new TableOfContents("목 차", { hyperlink: true, headingStyleRange: "1-3" }),
      new Paragraph({ spacing: { after: 300 }, children: [] })
    );
  };
  if (journal) {
    toc(false);
    abstract(false);
  } else {
    // 학위논문: 표지 → 새 쪽 국문 초록 → 새 쪽 목차 → 새 쪽 본문
    abstract(true);
    toc(true);
  }
  let firstChapter = true;
  // 장 13pt(가운데) · 절 11pt · 목 10pt
  const headingSize = [26, 22, 20];
  const headingLevel = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];
  for (const b of o.blocks) {
    if (b.kind === "heading") {
      const breakHere = !journal && b.level === 0 && firstChapter;
      if (b.level === 0) firstChapter = false;
      children.push(
        new Paragraph({
          heading: headingLevel[b.level],
          pageBreakBefore: breakHere,
          alignment: b.level === 0 ? AlignmentType.CENTER : AlignmentType.LEFT,
          spacing: { before: 240, after: 120 },
          children: [new TextRun({ text: `${b.num} ${b.text}`, bold: true, size: headingSize[b.level], font: FONT, color: "000000" })],
        })
      );
    } else if (b.kind === "table")
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          keepNext: true,
          spacing: { before: 200, after: 80 },
          children: [new TextRun({ text: tableCaption(b), bold: true, size: 20, font: FONT })],
        }),
        table(b),
        new Paragraph({ spacing: { after: 120 }, children: [] })
      );
    else
      children.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          indent: { firstLine: INDENT },
          spacing: { line: LINE },
          children: runs(b.parts, BODY),
        })
      );
  }
  if (o.references.length) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        pageBreakBefore: true,
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [new TextRun({ text: "참고문헌", bold: true, size: 26, font: FONT, color: "000000" })],
      })
    );
    for (const r of o.references)
      children.push(new Paragraph({ indent: { left: 400, hanging: 400 }, spacing: { after: 60 }, children: [new TextRun({ text: r, size: 18, font: FONT })] }));
  }
  for (const a of foreignAbstracts(o)) {
    children.push(
      new Paragraph({ pageBreakBefore: true, alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: a.title, bold: true, size: 24, font: FONT })] })
    );
    for (const p of a.text.split(/\n\s*\n/).filter((x) => x.trim()))
      children.push(
        new Paragraph({ alignment: AlignmentType.JUSTIFIED, indent: { firstLine: INDENT }, spacing: { line: LINE }, children: [new TextRun({ text: p.replace(/\n/g, " "), size: BODY, font: FONT })] })
      );
    if (a.kw)
      children.push(new Paragraph({ spacing: { before: 120 }, children: [new TextRun({ text: `${a.kwLabel}: `, bold: true, size: BODY, font: FONT }), new TextRun({ text: a.kw, size: BODY, font: FONT })] }));
  }
  const footnotes: Record<number, { children: InstanceType<typeof Paragraph>[] }> = {};
  o.notes.forEach((n, i) => {
    footnotes[i + 1] = { children: [new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: 288, before: 0, after: 0 }, children: [new TextRun({ text: n, size: 18, font: FONT })] })] };
  });
  const doc = new Document({
    creator: o.author || "논문작업실",
    title: o.title,
    footnotes,
    features: o.toc && !journal ? { updateFields: true } : undefined,
    sections: [
      {
        // A4 · 여백 위 20mm(1134) 아래 15mm(850) 좌우 30mm(1701) · 머리말·꼬리말 15mm(850)
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 850, left: 1701, right: 1701, header: 850, footer: 850 } } },
        // 쪽 번호 (아래 가운데)
        footers: {
          default: new Footer({
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, font: FONT })] })],
          }),
        },
        children,
      },
    ],
  });
  return Packer.toBlob(doc);
}

/** 파일 이름: 2026-11-13_제목.확장자 */
export function exportName(title: string, ext: string) {
  const safe = title.replace(/[<>:"/\\|?*\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 50) || "논문";
  return `${new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" })}_${safe}.${ext}`;
}
