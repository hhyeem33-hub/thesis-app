import JSZip from "jszip";

// 소비자후기_수집양식.xlsx (앱의 ‘양식 내려받기’ 와 scripts/make-review-template.mjs 가 같이 씀)
// 작성자 아이디·닉네임 칸은 일부러 없다 (개인정보). 첫 시트 ‘후기’ 만 앱이 읽는다.

export const REVIEW_COLUMNS = ["번호", "국가", "플랫폼", "제품명", "제품 유형(성분)", "게시일", "별점", "구매인증", "후기 원문", "수집일"] as const;
export const COUNTRIES = ["한국", "중국"] as const;
export const PLATFORMS = ["쿠팡", "네이버쇼핑", "샤오훙수"] as const;

const WIDTHS = [6, 8, 12, 28, 18, 12, 6, 9, 70, 12];
const ROWS = 1000; // 드롭다운·검사를 걸어 둘 행 수

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const col = (i: number) => String.fromCharCode(65 + i);
const cell = (ref: string, v: string, style: number) => `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;

const GUIDE = [
  "소비자 후기 수집 양식 — 작성 방법",
  "",
  "1. ‘후기’ 시트에 후기 한 개를 한 줄로 적어요. 첫 줄(머리글)은 바꾸지 마세요.",
  "2. 작성자 아이디·닉네임·프로필 사진 등 사람을 알아볼 수 있는 정보는 적지 않아요 (개인정보).",
  "3. 후기 원문은 고치거나 줄이지 말고 그대로 붙여 넣어요. 중국어 후기는 중국어 그대로 (번역은 앱이 따로 붙여요).",
  "4. 국가·플랫폼·구매인증은 칸을 누르면 나오는 목록에서 골라요.",
  "5. 게시일·수집일은 2026-11-29 처럼 연-월-일로, 별점은 1~5 숫자로 적어요. 모르면 비워 둬요.",
  "6. 제품 유형(성분)은 예: 멜라토닌, 마그네슘, 테아닌, 락티움, GABA, 酸枣仁 처럼 적어요.",
  "7. 다 적으면 앱의 ‘소비자 후기 분석’ 화면에서 이 파일을 올려요. 같은 후기(국가·플랫폼·원문이 같음)는 두 번 들어가지 않아요.",
  "",
  "※ 각 플랫폼의 이용약관을 지키고, 공개된 후기만 연구 목적으로 직접 옮겨 적어요. 자동 수집 프로그램은 쓰지 않아요.",
];

export async function makeReviewTemplate(): Promise<Buffer> {
  const head = `<row r="1">${REVIEW_COLUMNS.map((h, i) => cell(`${col(i)}1`, h, 1)).join("")}</row>`;
  const last = col(REVIEW_COLUMNS.length - 1);
  const list = (c: number, values: readonly string[]) =>
    `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="목록에서 골라 주세요" error="${esc(values.join(", "))} 중 하나를 골라 주세요." sqref="${col(c)}2:${col(c)}${ROWS}"><formula1>"${esc(values.join(","))}"</formula1></dataValidation>`;
  const validations = [
    list(1, COUNTRIES),
    list(2, PLATFORMS),
    list(7, ["예", "아니오"]),
    `<dataValidation type="whole" allowBlank="1" showErrorMessage="1" errorTitle="별점" error="1~5 숫자로 적어 주세요." sqref="G2:G${ROWS}"><formula1>1</formula1><formula2>5</formula2></dataValidation>`,
  ];
  const sheet1 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" tabSelected="1"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${WIDTHS.map(
    (w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1" style="${i === 8 ? 3 : 2}"/>`
  ).join("")}</cols><sheetData>${head}</sheetData><autoFilter ref="A1:${last}1"/><dataValidations count="${validations.length}">${validations.join("")}</dataValidations></worksheet>`;
  const sheet2 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="110" customWidth="1"/></cols><sheetData>${GUIDE.map(
    (t, i) => `<row r="${i + 1}">${t ? cell(`A${i + 1}`, t, i === 0 ? 1 : 3) : ""}</row>`
  ).join("")}</sheetData></worksheet>`;

  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
  );
  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="후기" sheetId="1" r:id="rId1"/><sheet name="작성 방법" sheetId="2" r:id="rId2"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'후기'!$A$1:$${last}$1</definedName></definedNames></workbook>`
  );
  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
  );
  zip.file(
    "xl/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="10"/><name val="맑은 고딕"/></font><font><b/><sz val="10"/><name val="맑은 고딕"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF5EDE3"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border/><border><left style="thin"><color rgb="FFC9B8A6"/></left><right style="thin"><color rgb="FFC9B8A6"/></right><top style="thin"><color rgb="FFC9B8A6"/></top><bottom style="thin"><color rgb="FFC9B8A6"/></bottom></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="0" applyAlignment="1"><alignment vertical="top"/></xf><xf fontId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>`
  );
  zip.file("xl/worksheets/sheet1.xml", sheet1);
  zip.file("xl/worksheets/sheet2.xml", sheet2);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
