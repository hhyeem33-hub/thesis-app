// 구글 드라이브 '논문작업실/<프로젝트>' 를 자료 유형별 폴더로 다시 정리한다. 내 컴퓨터 전용 (데스크톱 앱 폴더).
//   npm run drive:reorganize                → 확인만 (아무것도 쓰지·옮기지 않음, 계획을 보여 줌)
//   npm run drive:reorganize -- --apply     → 실제로 만들고 옮김
//   옵션: --project "한중 수면 건강식품 웰니스 연구"
//
// 만드는 것: 01_학위논문(국내·중국) 02_학술지논문(국내·중국) 03_단행본 04_보고서·통계 05_신문기사·웹자료
//            06_영상자료 07_원고 08_출력물 99_분류확인필요 + 자료마다 .docx + 폴더마다 00_목록.xlsx
// 규칙: 아무것도 지우거나 덮어쓰지 않는다. 같은 이름이 이미 있으면 새 파일은 건너뛰고, 옮길 때는 _2 를 붙인다.
//       예전 폴더·연습용 프로젝트 폴더는 '_정리 전 보관' 으로 옮기기만 한다. 옵시디언은 읽지도 쓰지도 않는다.
import { copyFileSync, constants, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { AlignmentType, BorderStyle, Document, ExternalHyperlink, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import JSZip from "jszip";

const ROOT = process.cwd();
const { MATERIAL_FOLDER, UNSURE_FOLDER, guessMaterial, guessRegion, isMaterialType } = await import(
  pathToFileURL(path.join(ROOT, "lib", "material-type.ts")).href
);

const LISTS = process.argv.includes("--lists"); // 00_목록.xlsx 만 다시 (--apply 와 같이)
const APPLY = process.argv.includes("--apply");
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const PROJECT = arg("--project", "한중 수면 건강식품 웰니스 연구");

const readJson = (f, fb) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : fb);
const settings = readJson(path.join(ROOT, "data", "settings.json"), {});
const driveRoot = settings.driveRootPath;
if (!driveRoot || !existsSync(driveRoot)) {
  console.error("구글 드라이브 폴더를 찾지 못했어요. 앱 설정의 ‘내 드라이브 경로’와 구글 드라이브 앱을 확인해 주세요.");
  process.exit(1);
}
const WORKROOM = path.join(driveRoot, "논문작업실");
const base = path.join(WORKROOM, PROJECT);
const inside = (p) => path.resolve(p).startsWith(path.resolve(WORKROOM) + path.sep);
if (!inside(base) || !existsSync(base)) throw new Error(`프로젝트 폴더가 없어요: ${base}`);

const ARCHIVE = path.join(WORKROOM, "_정리 전 보관");
const OLD_FOLDERS = ["01_선행연구_한국(KCI)", "02_선행연구_중국(CNKI)", "03_시장보고서·기사", "04_유튜브·영상자료", "05_원고", "06_출력물(HWPX·PDF)"];
const OLD_PROJECTS = ["시연 프로젝트", "연습 프로젝트 쓰기", "테스트 프로젝트"];
const DOC_FOLDER = "07_원고";
const OUT_FOLDER = "AI 결과물"; // 앱이 만든 목록·실패 목록 (예전 08_출력물)

// 사람이 보고 정한 것 (자동 짐작을 덮어씀): null = 99_분류확인필요
const OVERRIDE = {
  "45b5fbba": [null, "제목이 ‘카티’뿐이고 본문이 비어 있음 (KATI 농식품수출정보 글)"],
  b1f11b74: [null, "제목이 ‘카티’뿐이고 본문이 비어 있음 (KATI 농식품수출정보 글)"],
  "379c69e1": [null, "제목이 ‘카티’뿐이고 본문이 비어 있음 (KATI 농식품수출정보 글)"],
  "700b0dd6": [null, "제목이 ‘카티’뿐이고 본문이 비어 있음 (KATI 농식품수출정보 글)"],
  "375b2b11": [null, "제목이 기관 이름(한국표준협회)뿐이고 본문이 비어 있음"],
  daf61980: [null, "채용 공고 (연구 자료인지 확인 필요)"],
  b8fa867a: ["신문기사·웹자료", "중국 잡지의 짧은 직업 소개 글 (연구자 확정 2026-11-24)"],
  "8f771ae0": ["보고서·통계", "무역협회 베이징지부 시장 동향"],
};
// 자료 폴더가 아니라 07_원고 에 두기로 한 것 (연구자 확정 2026-11-24): 내 옵시디언 메모(초안)
const TO_DOC = new Set(["c3462d38"]);
// 올린 PDF 의 빈 서지 칸 채우기 (PDF 첫 쪽에서 읽은 것)
const META = {
  "6415ec13": { title: "2025年睡眠健康行业词条报告", bib: { authors: "何婉怡", year: "2025", publisher: "头豹研究院" } },
  "1960e0fe": { title: "健康睡眠的千亿“蓝海”", bib: { kind: "article", authors: "田晖", year: "2025", journal: "健康", issue: "8" } },
};
// 원래 PDF 파일 → 자료 id (docx 에 ‘같은 폴더의 PDF’ 로 적고, PDF 도 그 폴더로 옮김)
const PDF_OF = {
  "6415ec13": "H301_AP202507141708834004_1.pdf",
  "1960e0fe": "健康睡眠的千亿“蓝海”_田晖.pdf",
  b8fa867a: "睡眠疗愈师.pdf",
};

const sources = readJson(path.join(ROOT, "data", "sources.json"), []);
const DECISION = { adopted: "채택", held: "보류", excluded: "제외" };
const host = (o) => {
  try {
    return new URL(o).hostname.replace(/^www\.|^m\./, "");
  } catch {
    return "";
  }
};
const safe = (t, max = 90) =>
  t
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .replace(/[. ]+$/, "") || "제목 없음";
const cleanTitle = (t) => t.replace(/\s*[:|]\s*네이버\s*(블로그|카페)\s*$/, "").replace(/\s+/g, " ").trim();

// 1) 자료마다 갈 곳 정하기
const items = [];
for (const s of sources) {
  if (s.classification?.decision?.status === "excluded") continue;
  const key = s.id.slice(0, 8);
  const meta = META[key];
  const bib = { ...(s.bib ?? {}) };
  if (meta) for (const [k, v] of Object.entries(meta.bib)) if (!bib[k]) bib[k] = v;
  let title = cleanTitle(meta?.title ?? s.title);
  // KISS 제목은 "논문 제목 - 학술지명 - 발행기관" 꼴 → 나눠서 출처 칸에, 연도는 본문 앞 "2004.10" 에서
  if (/kiss\.kstudy\.com/.test(s.origin)) {
    const parts = title.split(" - ");
    if (parts.length >= 3) {
      title = parts.slice(0, -2).join(" - ");
      if (!bib.journal) bib.journal = parts.at(-2);
      if (!bib.publisher) bib.publisher = parts.at(-1);
    }
    if (!bib.year) bib.year = (s.content ?? "").slice(0, 800).match(/\b((?:19|20)\d{2})\.\d{1,2}\b/)?.[1] ?? "";
  }
  const guess = guessMaterial(s);
  const [type, reason] = OVERRIDE[key] ?? (isMaterialType(s.bib?.materialType) ? [s.bib.materialType, "앱에 저장된 유형"] : [guess.type, guess.reason]);
  const region = type === "학위논문" || type === "학술지논문" ? guessRegion({ ...s, title }) : null;
  const folder = TO_DOC.has(key) ? DOC_FOLDER : type ? path.join(MATERIAL_FOLDER[type], region ?? "") : UNSURE_FOLDER;
  const authors = (bib.authors ?? "").split(/\s*[,，、;]\s*/).filter(Boolean);
  const who = authors.length > 1 ? `${authors[0]} 외` : authors[0] || bib.publisher || bib.journal || host(s.origin) || "저자미상";
  const year = bib.year || "연도미상";
  const from = [bib.journal && `${bib.journal}${bib.volume ? ` ${bib.volume}` : ""}${bib.issue ? `(${bib.issue})` : ""}${bib.pages ? `, ${bib.pages}쪽` : ""}`, bib.publisher]
    .filter(Boolean)
    .join(" · ") || host(s.origin) || (s.origin.startsWith("내 파일") ? "내 파일(PDF)" : s.origin.startsWith("내 메모") ? "내 메모(옵시디언)" : "");
  items.push({
    s,
    key,
    bib,
    title,
    type,
    reason,
    region,
    folder,
    who: authors.join(", ") || bib.publisher || "",
    year: bib.year || "",
    from,
    decision: DECISION[s.classification?.decision?.status] ?? "미정",
    fileBase: safe(`${safe(who, 30)}_${year}_${title}`),
    // 원문 PDF 이름 규칙: 연도_저자_제목.pdf
    originalBase: safe(`${year}_${safe(who, 30)}_${title}`),
  });
}
// 같은 폴더에서 이름이 겹치면 _2, _3
const used = new Map();
for (const it of items) {
  const k = `${it.folder}|${it.fileBase.toLowerCase()}`;
  const n = (used.get(k) ?? 0) + 1;
  used.set(k, n);
  it.fileName = `${it.fileBase}${n > 1 ? `_${n}` : ""}.docx`;
}

// 2) 옮길 파일·폴더
const moves = [];
const moveFile = (fromRel, toFolder) => moves.push({ from: path.join(base, fromRel), toDir: path.join(base, toFolder) });
for (const [key, pdf] of Object.entries(PDF_OF)) {
  const it = items.find((x) => x.key === key);
  if (it) moveFile(path.join("02_선행연구_중국(CNKI)", pdf), it.folder);
}
const listFiles = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f !== "desktop.ini" && !f.startsWith("00_목록")) : []);
for (const f of listFiles(path.join(base, "04_유튜브·영상자료"))) if (/\.(gdoc|gsheet|mp4|mov|url)$/i.test(f)) moveFile(path.join("04_유튜브·영상자료", f), MATERIAL_FOLDER["영상자료"]);
for (const f of listFiles(path.join(base, "05_원고"))) if (!/^00_/.test(f)) moveFile(path.join("05_원고", f), DOC_FOLDER);
for (const f of listFiles(path.join(base, "06_출력물(HWPX·PDF)"))) moveFile(path.join("06_출력물(HWPX·PDF)", f), OUT_FOLDER);
const folderMoves = [
  ...OLD_FOLDERS.filter((f) => existsSync(path.join(base, f))).map((f) => ({ from: path.join(base, f), toDir: path.join(ARCHIVE, `${PROJECT} (예전 폴더)`) })),
  ...OLD_PROJECTS.filter((f) => existsSync(path.join(WORKROOM, f))).map((f) => ({ from: path.join(WORKROOM, f), toDir: ARCHIVE })),
];

// 3) 계획 보여 주기
const ALL_FOLDERS = [
  path.join(MATERIAL_FOLDER["학위논문"], "국내"),
  path.join(MATERIAL_FOLDER["학위논문"], "중국"),
  path.join(MATERIAL_FOLDER["학술지논문"], "국내"),
  path.join(MATERIAL_FOLDER["학술지논문"], "중국"),
  MATERIAL_FOLDER["단행본"],
  MATERIAL_FOLDER["보고서·통계"],
  MATERIAL_FOLDER["신문기사·웹자료"],
  MATERIAL_FOLDER["영상자료"],
  DOC_FOLDER,
  OUT_FOLDER,
  UNSURE_FOLDER,
];
const LIST_FOLDERS = [...ALL_FOLDERS, MATERIAL_FOLDER["학위논문"], MATERIAL_FOLDER["학술지논문"]];
const rel = (p) => path.relative(WORKROOM, p);
console.log(`정리할 곳: ${base}`);
console.log(`자료 ${items.length}개 (‘제외’ 결정 ${sources.length - items.length}개 빼고)`);
for (const f of ALL_FOLDERS) {
  const n = items.filter((x) => x.folder === f).length;
  const m = moves.filter((x) => path.relative(base, x.toDir) === f).length;
  console.log(`  ${f.padEnd(18)} 자료 .docx ${n}개${m ? ` + 옮길 파일 ${m}개` : ""}`);
}
console.log(`\n[${UNSURE_FOLDER}] 목록`);
for (const it of items.filter((x) => x.folder === UNSURE_FOLDER)) console.log(`  - ${it.title.slice(0, 60)}  ← ${it.reason}`);
console.log("\n[옮길 파일]");
for (const m of moves) console.log(`  ${rel(m.from)}  →  ${rel(m.toDir)}${existsSync(m.from) ? "" : "  (없음, 건너뜀)"}`);
console.log("\n[‘_정리 전 보관’으로 옮길 폴더]");
for (const m of folderMoves) console.log(`  ${rel(m.from)}  →  ${rel(m.toDir)}`);
// ── 여기부터 실제 쓰기 ─────────────────────────────────────────────────────────
const FONT = "맑은 고딕";
const p = (text, opts = {}) => new Paragraph({ children: [new TextRun({ text, font: FONT, ...opts })], spacing: { after: 120 } });
const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: "C9B8A6" };
const borders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };
const row = (label, value) =>
  new TableRow({
    children: [
      new TableCell({
        width: { size: 22, type: WidthType.PERCENTAGE },
        borders,
        shading: { fill: "F5EDE3" },
        children: [new Paragraph({ children: [new TextRun({ text: label, bold: true, font: FONT, size: 20 })] })],
      }),
      new TableCell({
        width: { size: 78, type: WidthType.PERCENTAGE },
        borders,
        children: [
          typeof value === "string"
            ? new Paragraph({ children: [new TextRun({ text: value || "—", font: FONT, size: 20 })] })
            : new Paragraph({ children: [value] }),
        ],
      }),
    ],
  });

async function makeDocx(it) {
  const c = it.s.classification ?? {};
  const d = c.decision ?? {};
  const link = /^https?:\/\//.test(it.s.origin)
    ? new ExternalHyperlink({ link: it.s.origin, children: [new TextRun({ text: it.s.origin.slice(0, 200), style: "Hyperlink", font: FONT, size: 20 })] })
    : PDF_OF[it.key]
      ? `같은 폴더의 원본 PDF: ${PDF_OF[it.key]}`
      : it.s.origin || "—";
  const rows = [
    row("자료 유형", it.type ? `${it.type}${it.region ? ` (${it.region})` : ""}` : "분류 확인 필요"),
    row("저자", it.who || "[확인 필요]"),
    row("연도", it.year || "[확인 필요]"),
    row("출처", it.from || "[확인 필요]"),
    row("링크", link),
    row("내 결정", it.decision),
    row("관련도", c.relevance ? `${c.relevance} / 5` : "아직 AI 판단 안 함"),
    row("토픽·키워드", [d.finalTopic || c.topic, (d.finalKeywords?.length ? d.finalKeywords : c.keywords ?? []).join(", ")].filter(Boolean).join(" · ") || "—"),
  ];
  if (!it.type) rows.push(row("확인할 점", it.reason));
  const children = [
    new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: it.title, font: FONT, bold: true, size: 30 })], spacing: { after: 240 } }),
    new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }),
    new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: "AI 요약", font: FONT, bold: true, size: 24 })], spacing: { before: 300, after: 120 } }),
    p(c.summary || "아직 AI 요약이 없어요."),
  ];
  if (c.reason) children.push(p(`AI 판단 근거: ${c.reason}`, { color: "6B5B4B", size: 20 }));
  if (d.note) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: "내 메모", font: FONT, bold: true, size: 24 })], spacing: { before: 300, after: 120 } }));
    children.push(p(d.note));
  }
  children.push(
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { before: 400 },
      children: [new TextRun({ text: `논문작업실에서 만듦 · ${new Date().toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })}`, font: FONT, size: 16, color: "9A8A7A" })],
    })
  );
  const doc = new Document({ creator: "논문작업실", title: it.title, sections: [{ children }] });
  return Packer.toBuffer(doc);
}

// 아주 작은 xlsx (머리글 굵게·고정, 필터)
const xmlEsc = (v) => String(v ?? "").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const colName = (i) => String.fromCharCode(65 + i);
async function makeXlsx(sheetName, headers, rows, widths) {
  const all = [headers, ...rows];
  const sheetRows = all
    .map(
      (r, ri) =>
        `<row r="${ri + 1}">${r
          .map((v, ci) =>
            // { link } = 누르면 열리는 주소 (엑셀 HYPERLINK 는 255자까지)
            v && typeof v === "object" && v.link && v.link.length <= 255
              ? `<c r="${colName(ci)}${ri + 1}" t="str" s="3"><f>${xmlEsc(`HYPERLINK("${v.link.replace(/"/g, '""')}","${v.link.replace(/"/g, '""')}")`)}</f><v>${xmlEsc(v.link)}</v></c>`
              : v && typeof v === "object" && v.link
              ? `<c r="${colName(ci)}${ri + 1}" t="inlineStr" s="2"><is><t xml:space="preserve">${xmlEsc(v.link)}</t></is></c>`
              : typeof v === "number"
              ? `<c r="${colName(ci)}${ri + 1}" s="${ri ? 2 : 1}"><v>${v}</v></c>`
              : `<c r="${colName(ci)}${ri + 1}" t="inlineStr" s="${ri ? 2 : 1}"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`
          )
          .join("")}</row>`
    )
    .join("");
  const last = `${colName(headers.length - 1)}${all.length}`;
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
  );
  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEsc(sheetName).slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${xmlEsc(sheetName).slice(0, 31)}'!$A$1:$${colName(headers.length - 1)}$${all.length}</definedName></definedNames></workbook>`
  );
  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
  );
  zip.file(
    "xl/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="10"/><name val="${FONT}"/></font><font><b/><sz val="10"/><name val="${FONT}"/></font><font><u/><sz val="10"/><color rgb="FF1F5FBF"/><name val="${FONT}"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF5EDE3"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border/><border><left style="thin"><color rgb="FFC9B8A6"/></left><right style="thin"><color rgb="FFC9B8A6"/></right><top style="thin"><color rgb="FFC9B8A6"/></top><bottom style="thin"><color rgb="FFC9B8A6"/></bottom></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/><xf fontId="0" borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf fontId="2" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>`
  );
  zip.file(
    "xl/worksheets/sheet1.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths
      .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
      .join("")}</cols><sheetData>${sheetRows}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`
  );
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

// --sample <폴더>: 드라이브는 건드리지 않고 견본 .docx 몇 개와 00_목록.xlsx 만 그 폴더에 만들어 봄
const SAMPLE = arg("--sample", "");
if (SAMPLE) {
  mkdirSync(SAMPLE, { recursive: true });
  const pick = [items.find((x) => x.type === "학술지논문"), items.find((x) => x.key === "1960e0fe"), items.find((x) => !x.type)].filter(Boolean);
  for (const it of pick) writeFileSync(path.join(SAMPLE, it.fileName), await makeDocx(it));
  const list = items.filter((x) => x.folder === pick[0].folder).slice(0, 20);
  writeFileSync(path.join(SAMPLE, "00_목록.xlsx"), await makeXlsx("견본", ["번호", "저자", "연도", "제목", "출처(학술지·기관)", "내 결정", "파일 이름"], list.map((it, i) => [i + 1, it.who, it.year, it.title, it.from, it.decision, it.fileName]), [6, 22, 8, 60, 30, 9, 50]));
  console.log(`\n견본을 만들었어요: ${SAMPLE}`);
  process.exit(0);
}
// --trash-cards 는 --apply 없이 돌리면 지울 개수만 보여 줌 (아래 그 블록에서 처리)
if (!APPLY && !process.argv.includes("--trash-cards")) {
  console.log("\n확인만 했어요. 실제로 하려면 --apply 를 붙여 다시 실행해요.");
  process.exit(0);
}

let written = 0;
let skipped = 0;
let moved = 0;
// --lists 에서 예전 내용을 보관 폴더에 복사해 둔 목록 파일만 그 자리에 덮어써도 된다
const listOverwrite = new Set();
const writeNew = (file, buf) => {
  if (!inside(file)) throw new Error(`논문작업실 밖에는 쓸 수 없어요: ${file}`);
  if (listOverwrite.has(path.resolve(file))) {
    writeFileSync(file, buf);
    written++;
    return;
  }
  try {
    writeFileSync(file, buf, { flag: "wx" });
    written++;
  } catch (e) {
    if (e.code === "EEXIST") skipped++;
    else throw e;
  }
};
// 덮어쓰지 않는 옮기기: 같은 이름이 있으면 _2, _3 …
const freeName = (dir, name) => {
  const ext = path.extname(name);
  const stem = ext ? name.slice(0, -ext.length) : name;
  let candidate = name;
  for (let n = 2; existsSync(path.join(dir, candidate)); n++) candidate = `${stem}_${n}${ext}`;
  return candidate;
};
const safeMove = (from, toDir, isDir = false) => {
  if (!existsSync(from)) return null;
  if (!inside(from) || !inside(toDir)) throw new Error(`논문작업실 밖은 옮길 수 없어요: ${from}`);
  mkdirSync(toDir, { recursive: true });
  const name = isDir ? (() => { let c = path.basename(from); for (let n = 2; existsSync(path.join(toDir, c)); n++) c = `${path.basename(from)}_${n}`; return c; })() : freeName(toDir, path.basename(from));
  const to = path.join(toDir, name);
  if (existsSync(to)) throw new Error(`이미 있어요(옮기지 않음): ${to}`);
  renameSync(from, to);
  moved++;
  return to;
};

// 자료 카드 파일: .docx 를 PDF 로 바꿨으면(같은 이름 .pdf 가 있으면) .pdf 를 쓴다
const cardBase = (it) => it.fileName.replace(/\.docx$/i, "");
const cardName = (it) =>
  existsSync(path.join(base, it.folder, `${cardBase(it)}.pdf`))
    ? `${cardBase(it)}.pdf`
    : existsSync(path.join(base, it.folder, it.fileName))
      ? it.fileName
      : "(카드는 보관함 — 원문 PDF 참고)";
// 원문 PDF 이름 규칙: "연도_저자_제목.pdf" (원문_다운로드_목록.xlsx 의 ‘저장할 파일 이름’). 예전 규칙 "<카드 이름>_원문.pdf" 도 알아봄
const ORIGINAL_SUFFIX = "_원문.pdf";
const originalName = (it) => `${it.originalBase}.pdf`;
const norm = (t) => String(t ?? "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
// 자료마다 같은 폴더의 원문 PDF 찾기 (자료 카드 PDF 는 빼고, PDF 하나는 자료 하나에만):
//   ① 정해 둔 원본(PDF_OF) ② "<카드 이름>_원문.pdf" ③ 파일 이름에 KCI 번호(ART…) ④ 파일 이름에 제목 앞 14자(하나만 맞을 때)
const originals = new Map();
{
  const byFolder = new Map();
  for (const it of items) byFolder.set(it.folder, [...(byFolder.get(it.folder) ?? []), it]);
  for (const [folder, list] of byFolder) {
    const cards = new Set(list.flatMap((it) => [it.fileName, `${cardBase(it)}.pdf`]));
    const pdfs = listFiles(path.join(base, folder)).filter((n) => /\.pdf$/i.test(n) && !cards.has(n));
    const taken = new Set();
    const take = (it, n) => {
      if (!n || taken.has(n)) return;
      taken.add(n);
      originals.set(it, n);
    };
    for (const it of list) if (pdfs.includes(PDF_OF[it.key])) take(it, PDF_OF[it.key]);
    for (const it of list)
      if (!originals.has(it)) take(it, pdfs.find((n) => n === originalName(it) || n === `${cardBase(it)}${ORIGINAL_SUFFIX}`));
    for (const it of list)
      if (!originals.has(it) && it.bib.kciId) take(it, pdfs.find((n) => !taken.has(n) && n.toUpperCase().includes(it.bib.kciId.toUpperCase())));
    for (const it of list) {
      if (originals.has(it)) continue;
      const key = norm(it.title).slice(0, 14);
      if (key.length < 6) continue;
      const hits = pdfs.filter((n) => !taken.has(n) && norm(n.replace(/\.pdf$/i, "")).includes(key));
      if (hits.length === 1) take(it, hits[0]);
    }
  }
}
const originalOf = (it) => originals.get(it) ?? "";

// ── --archive-cards: 원문 PDF 가 연결된 자료의 자료 카드 PDF 를 '_정리 전 보관/자료카드_pdf/<프로젝트>/<같은 폴더>' 로 옮김 (지우지 않음) ──
const linkedPdf = (it) => !!(it.s.bib?.pdf || it.s.bib?.originalPdf || originals.has(it));

// ── --trash-cards: 앱이 만든 자료 카드(PDF·DOCX)를 구글 드라이브 휴지통으로 ──────────────────
//   (드라이브 데스크톱 폴더에서 지우면 드라이브 휴지통으로 가서 30일 안에 되살릴 수 있음)
//   대상: 프로젝트 01~06 폴더(국내·중국 포함) + _정리 전 보관/자료카드_pdf·자료카드_docx
//   지키는 것: 앱이 원문으로 연결한 파일, 카드 이름이 아닌 파일(원문·직접 받은 파일), 00_목록, 07·08·09·99 폴더
//   카드 = 정리 스크립트가 지은 그 자료의 카드 이름과 정확히 같은 파일. 카드 모양인데 정확히 같지 않으면 ‘헷갈림’ → 안 지움
//   --apply 없이 = 폴더별 개수만 보여 줌
if (process.argv.includes("--trash-cards")) {
  const cardLike = (n) => /^.+_(\d{4}|연도미상)_.+\.(pdf|docx)$/i.test(n) && !/^(\d{4}|연도미상)_/.test(n) && !/_원문\.pdf$/i.test(n);
  const linkedRel = new Set(
    readJson(path.join(ROOT, "data", "sources.json"), [])
      .flatMap((s) => [s.bib?.pdf?.path, s.bib?.originalPdf])
      .filter(Boolean)
      .map((p) => p.split(/[\\/]/).join("/"))
  );
  const relOf = (full) => path.relative(WORKROOM, full).split(path.sep).join("/");
  const plan = []; // { group, trash: [full], keep: n, unsure: [{ full, why }] }
  const walk = (dir) => {
    const out = [];
    if (!existsSync(dir)) return out;
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) out.push(...walk(full));
      else if (e.name !== "desktop.ini") out.push(full);
    }
    return out;
  };
  // 1) 프로젝트 01~06 폴더 (각 폴더 바로 안 파일만 — 국내·중국은 따로 셈)
  const TYPE_FOLDERS = ALL_FOLDERS.filter((f) => /^0[1-6]_/.test(f)).concat([MATERIAL_FOLDER["학위논문"], MATERIAL_FOLDER["학술지논문"]]);
  for (const f of [...new Set(TYPE_FOLDERS)]) {
    const dir = path.join(base, f);
    const exact = new Set(items.filter((it) => it.folder === f).flatMap((it) => [`${cardBase(it)}.pdf`, it.fileName]));
    const g = { group: f, trash: [], keep: 0, unsure: [] };
    for (const n of listFiles(dir)) {
      const full = path.join(dir, n);
      if (statSync(full).isDirectory()) continue;
      const linked = linkedRel.has(relOf(full));
      if (linked && exact.has(n)) g.unsure.push({ full, why: "앱이 원문으로 연결했는데 이름이 카드와 같음" });
      else if (linked) g.keep++;
      else if (exact.has(n)) g.trash.push(full);
      else if (cardLike(n)) g.unsure.push({ full, why: "카드 이름 모양이지만 이 폴더 자료의 카드 이름과 다름" });
      else g.keep++;
    }
    plan.push(g);
  }
  // 2) 보관함의 카드 폴더
  for (const sub of ["자료카드_pdf", "자료카드_docx"]) {
    const g = { group: `_정리 전 보관/${sub}`, trash: [], keep: 0, unsure: [] };
    for (const full of walk(path.join(ARCHIVE, sub))) {
      const n = path.basename(full);
      if (linkedRel.has(relOf(full))) g.unsure.push({ full, why: "앱이 원문으로 연결한 파일" });
      else if (cardLike(n)) g.trash.push(full);
      else g.unsure.push({ full, why: "카드 이름 모양이 아님" });
    }
    plan.push(g);
  }
  console.log("\n폴더 · 지울 카드 · 남길 파일(원문 등) · 헷갈림(안 지움)");
  for (const g of plan) console.log(`  ${g.group.padEnd(30)} ${String(g.trash.length).padStart(4)} · ${String(g.keep).padStart(4)} · ${g.unsure.length}`);
  const total = plan.reduce((a, g) => a + g.trash.length, 0);
  console.log(`합계: 지울 카드 ${total}개 · 남길 파일 ${plan.reduce((a, g) => a + g.keep, 0)}개 · 헷갈림 ${plan.reduce((a, g) => a + g.unsure.length, 0)}개`);
  for (const g of plan) for (const u of g.unsure) console.log(`  ? ${relOf(u.full)} — ${u.why}`);
  if (!APPLY) {
    console.log("\n확인만 했어요. 지우려면 --apply 를 붙여요 (드라이브 휴지통으로, 30일 안에 되살릴 수 있음).");
    process.exit(0);
  }
  let done = 0;
  const failed = [];
  for (const g of plan)
    for (const full of g.trash) {
      try {
        if (!inside(full)) throw new Error("논문작업실 밖");
        unlinkSync(full);
        done++;
      } catch (e) {
        failed.push(`${relOf(full)}: ${e instanceof Error ? e.message : e}`);
      }
    }
  console.log(`휴지통으로 보냄 ${done}개 · 실패 ${failed.length}개`);
  for (const f of failed) console.log("  실패:", f);
  process.exit(0);
}
if (process.argv.includes("--archive-cards")) {
  const targets = items.filter((it) => linkedPdf(it) && existsSync(path.join(base, it.folder, `${cardBase(it)}.pdf`)));
  console.log(`원문이 연결된 자료 ${items.filter(linkedPdf).length}개 · 옮길 카드 PDF ${targets.length}개`);
  for (const it of targets) {
    const to = safeMove(path.join(base, it.folder, `${cardBase(it)}.pdf`), path.join(ARCHIVE, "자료카드_pdf", PROJECT, it.folder));
    if (to) console.log(`  보관: ${it.folder}/${cardBase(it)}.pdf → ${rel(to)}`);
  }
  console.log("끝. 00_목록을 맞추려면 --lists 도 한 번 돌려 주세요.");
  process.exit(0);
}

// ── --web-pdfs: 기사·웹자료·보고서의 공개 웹페이지를 PDF 로 저장 (공개 PDF 링크면 그 파일을 받음) ──
//   천천히(기본 6초 간격, --delay 초), 한 번에 --limit 개(기본 20). 새 파일만, 실패는 08_출력물 엑셀 목록으로.
if (process.argv.includes("--web-pdfs")) {
  const LIMIT = Math.max(1, Number(arg("--limit", "20")) || 20);
  const DELAY = Math.max(3, Number(arg("--delay", "6")) || 6) * 1000;
  // 크롬은 PDF 를 다 쓴 뒤 끝나고, 엣지는 바로 끝난 뒤 조금 있다가 써서 크롬을 먼저 씀 (엣지면 파일이 생길 때까지 기다림)
  const BROWSERS = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"];
  const browser = BROWSERS.find((b) => existsSync(b));
  const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
  const isPdf = (buf) => buf.length > 3000 && buf.subarray(0, 5).toString("latin1") === "%PDF-";
  const fixUrl = (u) => u.replace(/^https?:\/\/blog\.naver\.com\//, "https://m.blog.naver.com/");
  const webType = (it) => (it.type === "신문기사·웹자료" || it.type === "보고서·통계") && /^https?:\/\//.test(it.s.origin) && !linkedPdf(it);
  const FAILED_FILE = path.join(ROOT, "data", "web-pdf-failed.json");
  const failedMemo = readJson(FAILED_FILE, {});
  const retry = process.argv.includes("--retry-failed");
  const todo = items
    .filter(webType)
    .filter((it) => !existsSync(path.join(base, it.folder, it.originalBase + ".pdf")) && (retry || !failedMemo[it.s.id]))
    .slice(0, LIMIT);
  console.log("PDF 로 저장할 자료 " + todo.length + "개 (한 번에 " + LIMIT + "개, " + DELAY / 1000 + "초 간격) · 브라우저: " + (browser ? path.basename(browser) : "없음"));
  const srcFile = path.join(ROOT, "data", "sources.json");
  const backup = path.join(ROOT, "data", "sources.before-web-pdf.json");
  if (todo.length && !existsSync(backup)) copyFileSync(srcFile, backup, constants.COPYFILE_EXCL);
  const saved = [];
  const failed = [];
  const profile = mkdtempSync(path.join(os.tmpdir(), "webpdf-"));
  for (const [i, it] of todo.entries()) {
    if (i) await new Promise((r) => setTimeout(r, DELAY));
    const url = fixUrl(it.s.origin);
    const dir = path.join(base, it.folder);
    const name = freeName(dir, it.originalBase + ".pdf");
    const out = path.join(dir, name);
    const tag = "  [" + (i + 1) + "/" + todo.length + "] ";
    try {
      let buf = null;
      // 1) 주소가 PDF 파일이면 그대로 받기
      const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error("접속 실패 (" + res.status + ")");
      if (/application\/pdf/i.test(res.headers.get("content-type") ?? "") || /\.pdf($|\?)/i.test(res.url)) {
        const b = Buffer.from(await res.arrayBuffer());
        if (b.length > 50 * 1024 * 1024) throw new Error("50MB 가 넘어요");
        if (isPdf(b)) buf = b;
      } else await res.body?.cancel();
      // 2) 웹페이지면 브라우저로 PDF 인쇄
      if (!buf) {
        if (!browser) throw new Error("Edge·Chrome 을 찾지 못했어요");
        const tmp = path.join(profile, "p" + i + ".pdf");
        execFileSync(browser, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-pdf-header-footer", "--user-data-dir=" + profile, "--virtual-time-budget=15000", "--print-to-pdf=" + tmp, url], { timeout: 90000, stdio: "ignore" });
        for (let w = 0, last = -1; w < 60; w++) {
          const size = existsSync(tmp) ? statSync(tmp).size : -1;
          if (size > 0 && size === last) break;
          last = size;
          await new Promise((r) => setTimeout(r, 1000));
        }
        if (!existsSync(tmp)) throw new Error("PDF 가 만들어지지 않았어요");
        buf = readFileSync(tmp);
        rmSync(tmp, { force: true });
        if (!isPdf(buf) || buf.length < 15000) throw new Error("빈 페이지처럼 보여요 (로그인·차단 페이지일 수 있음)");
      }
      mkdirSync(dir, { recursive: true });
      writeFileSync(out, buf, { flag: "wx" });
      saved.push({ it, name, path: path.relative(WORKROOM, out).split(path.sep).join("/") });
      console.log(tag + "저장: " + it.folder + "/" + name);
    } catch (e) {
      failed.push({ it, url, error: e instanceof Error ? e.message : String(e) });
      console.log(tag + "실패: " + it.title.slice(0, 40) + " — " + (e instanceof Error ? e.message : e));
    }
  }
  // 브라우저가 임시 프로필을 늦게 놓아 줄 때가 있어서, 못 지워도 넘어감 (임시 폴더라 나중에 윈도우가 정리)
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  } catch {}
  // 앱 기록에 연결 (드라이브 파일 ID 는 드라이브에 올라간 뒤 앱의 ‘원문 연결’ 이 채움)
  if (saved.length) {
    const now = new Date().toISOString();
    const byId = new Map(saved.map((x) => [x.it.s.id, x]));
    const next = readJson(srcFile, []).map((s) => {
      const x = byId.get(s.id);
      return x ? { ...s, bib: { ...(s.bib ?? {}), pdf: { name: x.name, path: x.path, linkedAt: now, how: "web" } } } : s;
    });
    writeFileSync(srcFile, JSON.stringify(next, null, 2), "utf8");
  }
  // 실패는 data/web-pdf-failed.json 에 기억 → 다음 실행에서 건너뜀 (--retry-failed 면 다시 시도)
  for (const f of failed) failedMemo[f.it.s.id] = { title: f.it.title, type: f.it.type, url: f.url, error: f.error, at: new Date().toISOString() };
  for (const x of saved) delete failedMemo[x.it.s.id];
  writeFileSync(FAILED_FILE, JSON.stringify(failedMemo, null, 2), "utf8");
  const savedIds = new Set(saved.map((x) => x.it.s.id));
  const left = items.filter(webType).filter((it) => !savedIds.has(it.s.id) && !failedMemo[it.s.id] && !existsSync(path.join(base, it.folder, it.originalBase + ".pdf"))).length;
  // 남은 게 없으면 지금까지의 실패를 엑셀 하나로 (실행마다 파일을 만들지 않게)
  const allFailed = Object.values(failedMemo);
  // 이번에 한 일이 있을 때만 (할 일 없이 다시 돌리면 같은 목록이 또 생기지 않게)
  if (left === 0 && allFailed.length && todo.length) {
    const outDir = path.join(base, OUT_FOLDER);
    mkdirSync(outDir, { recursive: true });
    const fname = freeName(outDir, "웹PDF_실패목록_" + new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }) + ".xlsx");
    writeFileSync(
      path.join(outDir, fname),
      await makeXlsx("실패 목록", ["번호", "제목", "유형", "주소", "까닭"], allFailed.map((f, i) => [i + 1, f.title, f.type, { link: f.url }, f.error]), [6, 60, 14, 60, 40]),
      { flag: "wx" }
    );
    console.log("실패 목록: " + OUT_FOLDER + "/" + fname);
  }
  console.log("저장 " + saved.length + "개 · 실패 " + failed.length + "개 · 지금까지 실패 " + allFailed.length + "개 · 아직 남은 것 " + left + "개");
  process.exit(0);
}

// --lists: 파일은 그대로 두고 폴더마다 00_목록.xlsx 만 지금 상태로 다시 만든다.
//          예전 목록은 지우지 않고 '_정리 전 보관/예전 00_목록 (날짜)/<폴더>' 로 옮긴다.
if (LISTS) {
  // 찾은 원문 PDF 이름을 규칙(연도_저자_제목.pdf)으로 맞춘다 — 같은 폴더 안에서 이름만 바꿈, 같은 이름이 있으면 _2
  // (처음부터 있던 원본 PDF(PDF_OF)는 자료 카드에 그 이름이 적혀 있어서 그대로 둔다)
  for (const [it, n] of originals) {
    // 이미 규칙대로인 이름(같은 제목이 겹쳐 _2·_3 이 붙은 것 포함)은 그대로
    const stem = originalName(it).replace(/\.pdf$/i, "");
    if (n === originalName(it) || n === PDF_OF[it.key] || (n.startsWith(stem + "_") && /^_\d+\.pdf$/i.test(n.slice(stem.length)))) continue;
    const dir = path.join(base, it.folder);
    const to = freeName(dir, originalName(it));
    renameSync(path.join(dir, n), path.join(dir, to));
    originals.set(it, to);
    console.log(`원문 이름 맞춤: ${it.folder}/${n} → ${to}`);
  }
  // 자료 카드는 2026-12-06 에 모두 휴지통으로 보냄 → 카드가 없다는 경고는 하지 않음 (목록의 ‘원문’ 칸이 있음/없음을 보여 줌)
  const stamp = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Seoul" }).replace(/:/g, "").replace(" ", "_").slice(0, 15);
  const old = path.join(ARCHIVE, "중복 폴더", `예전 00_목록 (${stamp})`);
  // 예전 목록은 보관 폴더에 ‘복사’해 두고 그 자리에 덮어쓴다.
  // (옮긴 뒤 같은 이름으로 새로 만들면 구글 드라이브 동기화가 예전 파일을 되살려 놓는 일이 있었음 — 2026-11-24)
  for (const f of LIST_FOLDERS) {
    const file = path.join(base, f, "00_목록.xlsx");
    if (!existsSync(file)) continue;
    const dir = path.join(old, f);
    mkdirSync(dir, { recursive: true });
    // 같은 분에 두 번 돌리면 보관 폴더가 겹쳐서 _2 를 붙임
    copyFileSync(file, path.join(dir, freeName(dir, "00_목록.xlsx")), constants.COPYFILE_EXCL);
    listOverwrite.add(path.resolve(file));
    console.log(`예전 목록 보관(복사): ${f}/00_목록.xlsx → ${rel(dir)}`);
  }
  await writeAllLists();

  // 앱 기록(data/sources.json)에 원문 PDF 연결 (먼저 한 번 백업). 경로는 논문작업실 기준
  const srcFile = path.join(ROOT, "data", "sources.json");
  const backup = path.join(ROOT, "data", "sources.before-original-pdf.json");
  if (!existsSync(backup)) copyFileSync(srcFile, backup, constants.COPYFILE_EXCL);
  const pdfById = new Map(
    items.filter(originalOf).map((it) => [it.s.id, path.relative(WORKROOM, path.join(base, it.folder, originalOf(it))).split(path.sep).join("/")])
  );
  let linked = 0;
  let unlinked = 0;
  const next = readJson(srcFile, []).map((s) => {
    const want = pdfById.get(s.id);
    if (want) {
      if (s.bib?.originalPdf !== want) linked++;
      return { ...s, bib: { ...(s.bib ?? {}), originalPdf: want } };
    }
    // 파일을 다른 데로 옮겼거나 이름을 바꿔 더는 못 찾으면 연결만 푼다 (파일은 건드리지 않음)
    if (s.bib?.originalPdf && !existsSync(path.join(WORKROOM, s.bib.originalPdf))) {
      unlinked++;
      const { originalPdf: _gone, ...bib } = s.bib;
      return { ...s, bib };
    }
    return s;
  });
  writeFileSync(srcFile, JSON.stringify(next, null, 2), "utf8");
  console.log(`앱에 원문 PDF 연결: 새로 ${linked}개 · 연결 해제 ${unlinked}개 · 지금 연결된 자료 ${pdfById.size}개 (백업: data/sources.before-original-pdf.json)`);

  // --download-list: 원문을 직접 받을 논문 목록 (채택했거나 관련도 4~5 인 국내 학술지논문·학위논문)
  if (process.argv.includes("--download-list")) {
    const KCI_URL = (id) => `https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=${id}`;
    const linkOf = (it) =>
      it.bib.kciId ? KCI_URL(it.bib.kciId) : /^https?:\/\//.test(it.s.origin) ? it.s.origin : it.bib.doi ? `https://doi.org/${it.bib.doi}` : "";
    const pick = items
      .filter((it) => it.s.classification?.decision?.status === "adopted" || (it.s.classification?.relevance ?? 0) >= 4)
      .filter((it) => it.type === "학위논문" || (it.type === "학술지논문" && it.region === "국내"))
      .sort((a, b) => a.folder.localeCompare(b.folder, "ko") || (a.who || "힣").localeCompare(b.who || "힣", "ko"));
    const rows = pick.map((it, i) => [
      i + 1,
      it.title,
      it.who,
      it.year,
      it.folder.split(path.sep).join(" / "),
      linkOf(it) ? { link: linkOf(it) } : "[링크 없음 — 제목으로 검색]",
      originalName(it),
      originalOf(it) ? "있음" : "",
      it.decision,
      it.s.classification?.relevance || "",
    ]);
    // 이미 있으면 예전 것은 '중복 폴더'에 복사해 두고 그 자리에 덮어씀
    const name = "원문_다운로드_목록.xlsx";
    const file = path.join(base, name);
    if (existsSync(file)) {
      const dir = path.join(old, "_프로젝트 맨 위");
      mkdirSync(dir, { recursive: true });
      copyFileSync(file, path.join(dir, freeName(dir, name)), constants.COPYFILE_EXCL);
      listOverwrite.add(path.resolve(file));
    }
    writeNew(
      path.join(base, name),
      await makeXlsx("원문 다운로드", ["번호", "제목", "저자", "연도", "들어갈 폴더", "링크", "저장할 파일 이름", "원문 있음", "내 결정", "관련도"], rows, [6, 60, 22, 8, 24, 60, 60, 9, 9, 8])
    );
    console.log(`원문 다운로드 목록: ${name} (논문 ${rows.length}개, 이미 원문 있음 ${rows.filter((r) => r[7]).length}개)`);
  }
  process.exit(0);
}

// a) 폴더 만들기
for (const f of ALL_FOLDERS) mkdirSync(path.join(base, f), { recursive: true });
// b) 자료 카드(.docx) — 교수님 피드백(2026-12-06)으로 만들지 않음: 유형별 폴더에는 실제 원문 PDF 만.
//    꼭 필요하면 --with-cards 로만 (앱 안의 서지·요약은 그대로 있음)
if (process.argv.includes("--with-cards")) for (const it of items) writeNew(path.join(base, it.folder, it.fileName), await makeDocx(it));
else console.log("자료 카드는 만들지 않아요 (원문 PDF 만 둠).");
console.log(`\n자료 .docx: 새로 ${written}개 · 이미 있어 건너뜀 ${skipped}개`);
// c) 파일 옮기기 (원본 PDF·영상 목록·원고·출력물)
const movedInto = new Map(); // 폴더 → 옮겨 온 파일 이름들
for (const m of moves) {
  const to = safeMove(m.from, m.toDir);
  if (to) {
    const k = path.relative(base, m.toDir);
    movedInto.set(k, [...(movedInto.get(k) ?? []), path.basename(to)]);
    console.log(`옮김: ${rel(m.from)} → ${rel(to)}`);
  }
}
// d) 예전 폴더·연습용 프로젝트 → _정리 전 보관 (지우지 않고 옮기기만)
for (const m of folderMoves) {
  const to = safeMove(m.from, m.toDir, true);
  if (to) console.log(`보관: ${rel(m.from)} → ${rel(to)}`);
}

// e) 폴더마다 00_목록.xlsx
await writeAllLists();

async function writeAllLists() {
// 원문: 있음/없음 (앱이 연결했거나 이 폴더에서 찾은 원문 PDF) · 원문 PDF: 그 파일 이름 (자료 카드는 더 이상 만들지 않음)
const hasOriginal = (it) => (linkedPdf(it) ? "있음" : "없음");
const pdfNameOf = (it) => originalOf(it) || (it.s.bib?.pdf?.name ?? "") || (it.s.bib?.originalPdf ?? "").split("/").pop() || "";
const HEAD = ["번호", "저자", "연도", "제목", "출처(학술지·기관)", "내 결정", "원문", "원문 PDF"];
const W = [6, 22, 8, 60, 30, 9, 8, 60];
const rowsOf = (list) => list.map((it, i) => [i + 1, it.who, it.year, it.title, it.from, it.decision, hasOriginal(it), pdfNameOf(it)]);
const sortKo = (a, b) => (a.who || "힣").localeCompare(b.who || "힣", "ko") || a.title.localeCompare(b.title, "ko");
const listWritten = [];
const writeList = async (folder, list, extraFiles = []) => {
  const rows = rowsOf([...list].sort(sortKo));
  for (const f of extraFiles) rows.push([rows.length + 1, "", "", f, "옮겨 온 파일", "", "", f]);
  const file = path.join(base, folder, "00_목록.xlsx");
  const before = written;
  writeNew(file, await makeXlsx(path.basename(folder), HEAD, rows, W));
  listWritten.push(`${folder}${written > before ? "" : " (이미 있어 건너뜀)"}`);
};
for (const f of ALL_FOLDERS) {
  const list = items.filter((x) => x.folder === f);
  // 자료 .docx·원본 PDF 말고 폴더에 실제로 있는 파일(옮겨 온 영상 목록 등)도 목록에 넣는다
  const mine = new Set(list.flatMap((it) => [it.fileName, cardName(it), originalOf(it)]));
  const extra = listFiles(path.join(base, f)).filter((n) => !mine.has(n) && !Object.values(PDF_OF).includes(n));
  if (f === UNSURE_FOLDER) {
    const rows = [...list].sort(sortKo).map((it, i) => [i + 1, it.who, it.year, it.title, it.from, it.decision, it.reason, it.s.origin, cardName(it)]);
    const file = path.join(base, f, "00_목록.xlsx");
    writeNew(file, await makeXlsx("분류확인필요", ["번호", "저자", "연도", "제목", "출처", "내 결정", "확인할 점", "링크", "파일 이름"], rows, [6, 18, 8, 50, 22, 9, 45, 40, 45]));
    listWritten.push(f);
    continue;
  }
  if (f === DOC_FOLDER || f === OUT_FOLDER) {
    const files = listFiles(path.join(base, f));
    const file = path.join(base, f, "00_목록.xlsx");
    writeNew(file, await makeXlsx(f, ["번호", "파일 이름", "종류", "고친 날"], files.map((n, i) => [i + 1, n, path.extname(n).slice(1).toUpperCase(), statSync(path.join(base, f, n)).mtime.toLocaleDateString("ko-KR")]), [6, 70, 10, 14]));
    listWritten.push(f);
    continue;
  }
  await writeList(f, list, extra);
}
// 국내·중국을 나눈 상위 폴더(01, 02)에도 합친 목록
for (const t of ["학위논문", "학술지논문"]) {
  const list = items.filter((x) => x.type === t).sort((a, b) => a.region.localeCompare(b.region, "ko") || sortKo(a, b));
  const rows = list.map((it, i) => [i + 1, it.region, it.who, it.year, it.title, it.from, it.decision, hasOriginal(it), pdfNameOf(it) ? path.join(it.region, pdfNameOf(it)) : ""]);
  writeNew(path.join(base, MATERIAL_FOLDER[t], "00_목록.xlsx"), await makeXlsx(t, ["번호", "구분", "저자", "연도", "제목", "출처(학술지·기관)", "내 결정", "원문", "원문 PDF"], rows, [6, 8, 22, 8, 60, 30, 9, 8, 60]));
  listWritten.push(MATERIAL_FOLDER[t]);
}
console.log(`00_목록.xlsx: ${listWritten.join(", ")}`);
}

// f) 앱 기록(data/sources.json)에 자료 유형 저장 + PDF 서지 빈 칸 채우기 (먼저 백업)
const backup = path.join(ROOT, "data", `sources.before-material-type.json`);
if (!existsSync(backup)) copyFileSync(path.join(ROOT, "data", "sources.json"), backup, constants.COPYFILE_EXCL);
const byId = new Map(items.map((it) => [it.s.id, it]));
let typed = 0;
const next = sources.map((s) => {
  const it = byId.get(s.id);
  if (!it) return s;
  const bib = { kind: s.type === "pdf" ? "article" : "web", authors: "", year: "", journal: "", volume: "", issue: "", pages: "", publisher: "", place: "", doi: "", kciId: "", category: "", ...(s.bib ?? {}) };
  for (const [k, v] of Object.entries(it.bib)) if (!bib[k] && v) bib[k] = v;
  if (it.type && !bib.materialType) {
    bib.materialType = it.type;
    typed++;
  }
  return { ...s, bib };
});
writeFileSync(path.join(ROOT, "data", "sources.json"), JSON.stringify(next, null, 2), "utf8");
console.log(`앱 자료 유형 저장: ${typed}개 (백업: data/sources.before-material-type.json)`);
console.log(`\n완료: 새 파일 ${written}개 · 건너뜀 ${skipped}개 · 옮김 ${moved}개 · 지운 것 0개`);
