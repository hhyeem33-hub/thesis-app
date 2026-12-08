import { promises as fs } from "fs";
import path from "path";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import JSZip from "jszip";

// HWPX 만들기 — make_hwpx.py 를 그대로 옮긴 TypeScript 판 (온라인 버셀에는 파이썬이 없어서).
// 외대 양식(template.hwpx)의 header.xml·쪽 설정은 그대로 두고, 양식에 있는 문단(제목·이름·목차 표·장·절·목·본문·각주·표·참고문헌)을
// 복제해 내용만 바꿔 끼운다. 내 컴퓨터는 계속 파이썬(검사 포함)을 쓰고, 온라인은 이 판을 쓴다.

const HP = "http://www.hancom.co.kr/hwpml/2011/paragraph";
const HH = "http://www.hancom.co.kr/hwpml/2011/head";
const OPF = "http://www.idpf.org/2007/opf/";
export const TEMPLATE_PATH = path.join(process.cwd(), ".claude", "skills", "hufs-thesis-hwpx", "assets", "template.hwpx");

const STYLE = { title: "35", name: "37", toc: "38", h1: "43", h2: "44", h3: "45", body: "39", body_cn: "41", ref_head: "49", ref: "50", normal: "52", plain: "0" };

type El = Element;
export type HwpxBlock = string | { table: { caption: string; rows: string[][] } };
export type HwpxManuscript = {
  title: string;
  author: string;
  author_note?: string;
  abstract?: string;
  keywords?: string;
  /** 목차를 넣을지 (없으면 넣음 — 파이썬 판과 같음) */
  toc?: boolean;
  /** journal = 학술지 양식(이름 ＊＊ · 목차 표는 장만 · 한양신명조), thesis = 학위논문(표지·국문초록·목차 쪽 따로), 없으면 예전 그대로 */
  form?: "journal" | "thesis";
  /** 영문·중문 초록 (참고문헌 뒤 새 쪽) */
  abstract_en?: string;
  keywords_en?: string;
  abstract_zh?: string;
  keywords_zh?: string;
  chapters: { title: string; blocks: HwpxBlock[]; sections: { title: string; blocks: HwpxBlock[]; subsections: { title: string; blocks: HwpxBlock[] }[] }[] }[];
  references: string[];
};

const all = (el: El | Document, tag: string) => Array.from(el.getElementsByTagNameNS(HP, tag)) as El[];
const kids = (el: El, tag?: string) =>
  (Array.from(el.childNodes) as Node[]).filter((n): n is El => n.nodeType === 1 && (!tag || ((n as El).localName === tag && (n as El).namespaceURI === HP)));
const kid = (el: El, tag: string) => kids(el, tag)[0];
const textOf = (p: El) => all(p, "t").map((t) => t.textContent ?? "").join("");
const has = (p: El, tag: string) => all(p, tag).length > 0;

/** 글자 칸의 글(자식 요소는 그대로) 바꾸기 */
function setT(t: El, text: string, dropChildren = false) {
  for (const n of Array.from(t.childNodes) as Node[]) if (dropChildren || n.nodeType === 3) t.removeChild(n);
  t.insertBefore(t.ownerDocument!.createTextNode(text), t.firstChild);
}

/** 복제한 문단에서 줄 배치 캐시를 지운다 (한글이 열 때 다시 계산) */
function clean<T extends El>(el: T): T {
  for (const l of all(el, "linesegarray")) l.parentNode?.removeChild(l);
  return el;
}
const clone = <T extends El>(el: T) => clean(el.cloneNode(true) as T);

/** 문단의 첫 글자 칸에 글을 넣고 나머지 글자는 비운다 */
function setText(p: El, text: string) {
  const ts = all(p, "t");
  setT(ts[0], text, true);
  for (const t of ts.slice(1)) setT(t, "");
  return p;
}

class Template {
  parts: Record<string, Uint8Array | string> = {};
  root!: El;
  doc!: Document;
  first!: El;
  proto!: Record<string, El>;
  fnRun!: El;
  bodyRun!: El;
  cells = new Map<string, El>();

  static async load(bytes: Uint8Array) {
    const t = new Template();
    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(bytes);
    } catch {
      throw new Error("hwpx 파일이 아니에요.");
    }
    for (const name of Object.keys(zip.files)) {
      const f = zip.files[name];
      if (!f.dir) t.parts[name] = await f.async("uint8array");
    }
    if (!t.parts["Contents/section0.xml"] || !t.parts["Contents/header.xml"]) throw new Error("hwpx 양식 안에 본문(section0.xml)이나 스타일(header.xml)이 없어요.");
    t.doc = new DOMParser().parseFromString(new TextDecoder().decode(t.parts["Contents/section0.xml"] as Uint8Array), "text/xml");
    t.root = t.doc.documentElement;
    const paras = kids(t.root);
    const find = (style: string, pred: (p: El) => boolean = () => true) => {
      const p = paras.find((x) => x.getAttribute("styleIDRef") === style && pred(x));
      if (!p) throw new Error(`양식에서 스타일 ${style} 문단을 찾지 못했어요.`);
      return p;
    };
    const filled = (p: El) => textOf(p).trim() !== "";
    const empty = (p: El) => !filled(p) && !has(p, "tbl") && !has(p, "footNote");
    t.first = paras[0];
    if (t.first.getAttribute("styleIDRef") !== STYLE.title || !has(t.first, "secPr")) throw new Error("양식 첫 문단이 제목 문단이 아니에요.");
    t.proto = {
      after_title: find(STYLE.ref, empty),
      name: find(STYLE.name, (p) => has(p, "footNote")),
      blank: find(STYLE.plain, empty),
      toc: find(STYLE.toc, (p) => has(p, "tbl")),
      after_toc: find(STYLE.ref, empty),
      h1: find(STYLE.h1, filled),
      blank_h1: find(STYLE.h1, empty),
      h2: find(STYLE.h2, filled),
      h3: find(STYLE.h3, filled),
      blank_h3: find(STYLE.h3, empty),
      body: find(STYLE.body, (p) => filled(p) && !has(p, "footNote")),
      body_fn: find(STYLE.body, (p) => has(p, "footNote")),
      before_table: find(STYLE.body_cn, empty),
      table: find(STYLE.plain, (p) => has(p, "tbl")),
      ref_head: find(STYLE.ref_head),
      ref_blank: find(STYLE.normal),
      ref: find(STYLE.ref, filled),
    };
    t.fnRun = all(t.proto.body_fn, "run").find((r) => has(r, "footNote"))!;
    t.bodyRun = all(t.proto.body, "run").find((r) => !!kid(r, "t"))!;
    const tbl = all(t.proto.table, "tbl")[0];
    const last = Number(tbl.getAttribute("colCnt")) - 1;
    for (const tc of all(tbl, "tc")) {
      const addr = kid(tc, "cellAddr");
      const r = Number(addr.getAttribute("rowAddr"));
      const c = Number(addr.getAttribute("colAddr"));
      const key = `${Math.min(r, 1)}:${c === 0 ? 0 : c === last ? 2 : 1}`;
      if (!t.cells.has(key)) t.cells.set(key, tc);
    }
    return t;
  }
}

class Builder {
  out: El[] = [];
  fnNo = 0;
  tblNo = 0;
  constructor(private tpl: Template) {}
  add(p: El) {
    this.out.push(p);
  }
  proto(key: string) {
    return clone(this.tpl.proto[key]);
  }

  front(m: HwpxManuscript) {
    this.add(setText(clone(this.tpl.first), m.title));
    this.add(this.proto("after_title"));
    const form = m.form;
    const star = form === "journal" ? "＊＊" : "＊";
    const name = this.proto("name");
    setText(name, `${m.author}${star}`);
    const note = all(name, "footNote")[0];
    this.fnNo++;
    note.setAttribute("number", String(this.fnNo));
    setT(all(note, "t")[0], `${star} ${m.author_note ?? ""}`.trimEnd() + " ", true);
    this.add(name);
    this.add(this.proto("blank"));
    if (form === "thesis") {
      // 학위논문: 표지(제목·이름) → 새 쪽 국문 초록 → 새 쪽 목차 → 새 쪽 본문
      this.abstract(m, true);
      this.toc(m, false, true);
    } else {
      this.toc(m, form === "journal");
      this.abstract(m);
    }
  }

  /** 목차 (m.toc 가 false 면 뺌). 장 / 절(한 칸) / 목(두 칸) / 참고문헌. 학술지는 장 제목만 */
  toc(m: HwpxManuscript, chaptersOnly = false, pageBreak = false) {
    if (m.toc !== false) {
      const toc = this.proto("toc");
      if (pageBreak) toc.setAttribute("pageBreak", "1");
      const cell = all(toc, "tc").find((tc) => kid(tc, "cellAddr").getAttribute("rowAddr") === "2")!;
      const sub = kid(cell, "subList");
      const lineProto = kid(sub, "p");
      for (const p of kids(sub)) sub.removeChild(p);
      const line = (text: string) => sub.appendChild(setText(lineProto.cloneNode(true) as El, text));
      m.chapters.forEach((ch, c0) => {
        line(`${c0 + 1}. ${ch.title}`);
        if (chaptersOnly) return;
        (ch.sections ?? []).forEach((sec, s0) => {
          line(`  ${c0 + 1}.${s0 + 1}. ${sec.title}`);
          (sec.subsections ?? []).forEach((s3, t0) => line(`    ${c0 + 1}.${s0 + 1}.${t0 + 1} ${s3.title}`));
        });
      });
      if (m.references?.length && !chaptersOnly) line("참고문헌");
      this.add(toc);
      this.add(this.proto("blank"));
      this.add(this.proto("after_toc"));
    }
  }

  /** 국문 초록·주제어 (원고에 있을 때만): 제목은 참고문헌 제목 문단 모양, 내용은 본문 문단 */
  abstract(m: HwpxManuscript, pageBreak = false) {
    const abstract = (m.abstract ?? "").trim();
    const keywords = (m.keywords ?? "").trim();
    if (abstract || keywords) {
      const head = setText(this.proto("ref_head"), "국문 초록");
      if (pageBreak) head.setAttribute("pageBreak", "1");
      this.add(head);
      this.add(this.proto("ref_blank"));
      for (const para of abstract.split(/\n\s*\n/)) if (para.trim()) this.body(para.split(/\s+/).filter(Boolean).join(" "));
      if (keywords) this.body(`주제어: ${keywords}`);
      this.add(this.proto("blank"));
    }
  }

  /** 본문 문단: "[^각주 내용]" 은 그 자리에 각주로 들어간다 (각주 안 대괄호는 한 겹까지) */
  body(text: string) {
    const p = this.proto("body");
    for (const r of all(p, "run")) r.parentNode?.removeChild(r);
    const parts = text.split(/\[\^((?:[^[\]]|\[[^[\]]*\])+)\]/);
    parts.forEach((part, i) => {
      if (i % 2 === 0) {
        if (!part) return;
        const r = this.tpl.bodyRun.cloneNode(true) as El;
        setT(kid(r, "t"), part);
        p.appendChild(r);
      } else {
        this.fnNo++;
        const r = clone(this.tpl.fnRun);
        all(r, "footNote")[0].setAttribute("number", String(this.fnNo));
        all(r, "autoNum")[0]?.setAttribute("num", String(this.fnNo));
        setT(all(all(r, "footNote")[0], "t")[0], ` ${part.trim()}`, true);
        p.appendChild(r);
      }
    });
    const end = this.tpl.bodyRun.cloneNode(true) as El;
    setT(kid(end, "t"), "");
    p.appendChild(end);
    this.add(p);
  }

  table(caption: string, rows: string[][]) {
    this.tblNo++;
    this.add(this.proto("before_table"));
    const p = this.proto("table");
    const tbl = all(p, "tbl")[0];
    tbl.setAttribute("id", String(1_000_000_000 + Math.floor(Math.random() * 1_000_000_000)));
    setT(all(kid(tbl, "caption"), "t")[0], `<표 ${this.tblNo}> ${caption}`, true);
    for (const tr of kids(tbl, "tr")) tbl.removeChild(tr);
    const ncols = Math.max(...rows.map((r) => r.length));
    const total = Number(kid(tbl, "sz").getAttribute("width"));
    const widths = Array.from({ length: ncols }, () => Math.floor(total / ncols));
    widths[ncols - 1] += total - widths.reduce((a, b) => a + b, 0);
    const prefix = tbl.prefix ? `${tbl.prefix}:` : "";
    rows.forEach((row, ri) => {
      const tr = tbl.ownerDocument!.createElementNS(HP, `${prefix}tr`);
      tbl.appendChild(tr);
      for (let ci = 0; ci < ncols; ci++) {
        const key = `${Math.min(ri, 1)}:${ci === 0 ? 0 : ci === ncols - 1 ? 2 : 1}`;
        const tc = clone(this.tpl.cells.get(key)!);
        kid(tc, "cellAddr").setAttribute("colAddr", String(ci));
        kid(tc, "cellAddr").setAttribute("rowAddr", String(ri));
        kid(tc, "cellSz").setAttribute("width", String(widths[ci]));
        const run = all(tc, "run")[0];
        for (const n of Array.from(run.childNodes)) run.removeChild(n);
        const t = tbl.ownerDocument!.createElementNS(HP, `${prefix}t`);
        t.appendChild(tbl.ownerDocument!.createTextNode(row[ci] ?? ""));
        run.appendChild(t);
        tr.appendChild(tc);
      }
    });
    tbl.setAttribute("rowCnt", String(rows.length));
    tbl.setAttribute("colCnt", String(ncols));
    kid(tbl, "sz").setAttribute("height", String(1280 * rows.length));
    this.add(p);
    this.add(this.proto("blank"));
  }

  blocks(blocks: HwpxBlock[]) {
    for (const b of blocks) {
      if (typeof b === "string") {
        if (b.trim()) this.body(b.trim());
      } else this.table(b.table.caption ?? "", b.table.rows);
    }
  }

  chapters(m: HwpxManuscript) {
    m.chapters.forEach((ch, ci0) => {
      const ci = ci0 + 1;
      const h1 = setText(this.proto("h1"), `${ci}. ${ch.title}`);
      if (ci === 1 && m.form === "thesis") h1.setAttribute("pageBreak", "1"); // 학위논문: 본문은 새 쪽에서
      this.add(h1);
      this.add(this.proto("blank_h1"));
      this.blocks(ch.blocks ?? []);
      (ch.sections ?? []).forEach((sec, si0) => {
        const si = si0 + 1;
        this.add(this.proto("blank_h1"));
        this.add(setText(this.proto("h2"), `${ci}.${si}. ${sec.title}`));
        this.add(this.proto("blank_h1"));
        this.blocks(sec.blocks ?? []);
        (sec.subsections ?? []).forEach((sub, ti0) => {
          this.add(this.proto("blank_h3"));
          this.add(setText(this.proto("h3"), `${ci}.${si}.${ti0 + 1} ${sub.title}`));
          this.add(this.proto("blank_h1"));
          this.blocks(sub.blocks ?? []);
        });
      });
      this.add(this.proto("blank"));
    });
  }

  references(m: HwpxManuscript) {
    const head = this.proto("ref_head");
    head.setAttribute("pageBreak", "1"); // 참고문헌은 새 쪽에서 시작
    this.add(head);
    this.add(this.proto("ref_blank"));
    for (const item of m.references ?? []) this.add(setText(this.proto("ref"), item));
    // 영문·중문 초록 (원고에 있을 때만): 참고문헌 뒤 새 쪽
    for (const [text0, kw0, title, kwLabel] of [
      [m.abstract_en, m.keywords_en, "Abstract", "Keywords"],
      [m.abstract_zh, m.keywords_zh, "中文摘要", "关键词"],
    ] as const) {
      const text = (text0 ?? "").trim();
      const kw = (kw0 ?? "").trim();
      if (!(text || kw)) continue;
      const head = setText(this.proto("ref_head"), title);
      head.setAttribute("pageBreak", "1");
      this.add(head);
      this.add(this.proto("ref_blank"));
      for (const para of text.split(/\n\s*\n/)) if (para.trim()) this.body(para.split(/\s+/).filter(Boolean).join(" "));
      if (kw) this.body(`${kwLabel}: ${kw}`);
    }
  }
}

// 문서 통째로 직렬화하면 원래 <?xml ?> 선언이 한 번 더 붙어서, 뿌리 요소만 직렬화하고 선언은 직접 붙인다
const xml = (node: Document) =>
  `<?xml version='1.0' encoding='UTF-8' standalone='yes'?>${new XMLSerializer().serializeToString(node.documentElement)}`;

/** 본문 문단 줄 간격만 바꾼 header.xml (예: 학술지 양식 160%) */
function bodyLineSpacing(tpl: Template, percent: number) {
  const header = new DOMParser().parseFromString(new TextDecoder().decode(tpl.parts["Contents/header.xml"] as Uint8Array), "text/xml");
  const ids = new Set([tpl.proto.body.getAttribute("paraPrIDRef"), tpl.proto.body_fn.getAttribute("paraPrIDRef")]);
  let changed = 0;
  for (const pp of Array.from(header.getElementsByTagNameNS(HH, "paraPr")))
    if (ids.has(pp.getAttribute("id")))
      for (const ls of Array.from(pp.getElementsByTagNameNS(HH, "lineSpacing"))) {
        ls.setAttribute("type", "PERCENT");
        ls.setAttribute("value", String(percent));
        changed++;
      }
  if (!changed) throw new Error("양식에서 본문 줄 간격 칸을 찾지 못했어요.");
  return xml(header);
}

const MYEONGJO = "한양신명조";
/** header.xml 고치기: 본문 줄 간격 · 학술지 양식이면 본문 글꼴 한컴바탕 → 한양신명조 */
function patchHeader(tpl: Template, lineSpacing: number | undefined, myeongjo: boolean) {
  if (lineSpacing && !myeongjo) return bodyLineSpacing(tpl, lineSpacing);
  const src = lineSpacing ? bodyLineSpacing(tpl, lineSpacing) : new TextDecoder().decode(tpl.parts["Contents/header.xml"] as Uint8Array);
  const header = new DOMParser().parseFromString(src, "text/xml");
  for (const font of Array.from(header.getElementsByTagNameNS(HH, "font"))) if (font.getAttribute("face") === "한컴바탕") font.setAttribute("face", MYEONGJO);
  return xml(header);
}

/** 원고 JSON(docToManuscript 결과) → hwpx 파일 내용 */
export async function buildHwpxJs(m: HwpxManuscript, opts: { lineSpacing?: number; template?: Uint8Array } = {}): Promise<Buffer> {
  if (!m.title || !m.author || !m.chapters?.length) throw new Error("원고에 제목·이름·장이 있어야 해요.");
  const tpl = await Template.load(opts.template ?? (await fs.readFile(TEMPLATE_PATH)));
  const b = new Builder(tpl);
  b.front(m);
  b.chapters(m);
  b.references(m);

  for (const n of Array.from(tpl.root.childNodes)) tpl.root.removeChild(n);
  for (const p of b.out) tpl.root.appendChild(p);
  const parts: Record<string, Uint8Array | string> = { ...tpl.parts, "Contents/section0.xml": xml(tpl.doc) };
  if (opts.lineSpacing || m.form === "journal")
    parts["Contents/header.xml"] = patchHeader(tpl, opts.lineSpacing ? Math.round(opts.lineSpacing) : undefined, m.form === "journal");
  const hpf = new DOMParser().parseFromString(new TextDecoder().decode(tpl.parts["Contents/content.hpf"] as Uint8Array), "text/xml");
  const title = hpf.getElementsByTagNameNS(OPF, "title")[0];
  if (title) {
    for (const n of Array.from(title.childNodes)) title.removeChild(n);
    title.appendChild(hpf.createTextNode(m.title));
  }
  parts["Contents/content.hpf"] = xml(hpf);
  // 한글이 저장할 때 넣는 미리보기 글 (파일 탐색기 미리보기·호환성용)
  parts["Preview/PrvText.txt"] = b.out.map(textOf).filter((t) => t.trim()).join("\r\n").slice(0, 1024);

  // mimetype 을 맨 앞에 압축 없이 넣는다 (hwpx 규칙)
  const zip = new JSZip();
  zip.file("mimetype", parts["mimetype"], { compression: "STORE" });
  for (const [name, data] of Object.entries(parts)) if (name !== "mimetype") zip.file(name, data, { compression: "DEFLATE" });
  return zip.generateAsync({ type: "nodebuffer", mimeType: "application/hwp+zip" });
}
