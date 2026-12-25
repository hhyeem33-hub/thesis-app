"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// .t1.ts
var import_fs = __toESM(require("fs"));

// lib/author-name.ts
var MEDIA = [
  [/blog\.naver\.com$/, "\uB124\uC774\uBC84 \uBE14\uB85C\uADF8"],
  [/cafe\.naver\.com$/, "\uB124\uC774\uBC84 \uCE74\uD398"],
  [/tistory\.com$/, "\uD2F0\uC2A4\uD1A0\uB9AC \uBE14\uB85C\uADF8"],
  [/(youtube\.com|youtu\.be)$/, "\uC720\uD29C\uBE0C"],
  [/kati\.net$/, "\uB18D\uC2DD\uD488\uC218\uCD9C\uC815\uBCF4"],
  [/dream\.kotra\.or\.kr$/, "KOTRA \uD574\uC678\uC2DC\uC7A5\uB274\uC2A4"],
  [/kita\.net$/, "\uD55C\uAD6D\uBB34\uC5ED\uD611\uD68C"],
  [/(^|\.)korea\.kr$/, "\uB300\uD55C\uBBFC\uAD6D \uC815\uCC45\uBE0C\uB9AC\uD551"],
  [/datalab\.visitkorea\.or\.kr$/, "\uD55C\uAD6D\uAD00\uAD11 \uB370\uC774\uD130\uB7A9"],
  [/designdb\.com$/, "\uB514\uC790\uC778DB"],
  [/news\.kbs\.co\.kr$/, "KBS \uB274\uC2A4"],
  [/thinkfood\.co\.kr$/, "\uC2DD\uD488\uC74C\uB8CC\uC2E0\uBB38"],
  [/fnnews\.com$/, "\uD30C\uC774\uB0B8\uC15C\uB274\uC2A4"],
  [/mkhealth\.co\.kr$/, "\uB9E4\uACBD\uD5EC\uC2A4"],
  [/k-health\.com$/, "\uD5EC\uC2A4\uACBD\uD5A5"],
  [/etoday\.co\.kr$/, "\uC774\uD22C\uB370\uC774"],
  [/fashionbiz\.co\.kr$/, "\uD328\uC158\uBE44\uC988"],
  [/(^|\.)mk\.co\.kr$/, "\uB9E4\uC77C\uACBD\uC81C"],
  [/kormedi\.com$/, "\uCF54\uBA54\uB514\uB2F7\uCEF4"],
  [/sphericalinsights\.com$/, "Spherical Insights"],
  [/kfri\.re\.kr$/, "\uD55C\uAD6D\uC2DD\uD488\uC5F0\uAD6C\uC6D0"],
  [/foodsafetykorea\.go\.kr$/, "\uC2DD\uD488\uC548\uC804\uB098\uB77C"],
  [/mfds\.go\.kr$/, "\uC2DD\uD488\uC758\uC57D\uD488\uC548\uC804\uCC98"],
  [/bioin\.or\.kr$/, "\uBC14\uC774\uC624\uC778"],
  [/kiwoom\.com$/, "\uD0A4\uC6C0\uC99D\uAD8C"],
  [/news\.nate\.com$/, "\uB124\uC774\uD2B8 \uB274\uC2A4"],
  [/seoulnutri\.co\.kr$/, "\uC11C\uC6B8\uD2B9\uBCC4\uC2DC \uC2DD\uC0DD\uD65C\uC885\uD569\uC9C0\uC6D0\uC13C\uD130"],
  [/nexteconomy\.co\.kr$/, "\uB125\uC2A4\uD2B8\uC774\uCF54\uB178\uBBF8"],
  [/(^|\.)donga\.com$/, "\uB3D9\uC544\uC77C\uBCF4"],
  [/yakup\.com$/, "\uC57D\uC5C5\uC2E0\uBB38"],
  [/medigatenews\.com$/, "\uBA54\uB514\uAC8C\uC774\uD2B8\uB274\uC2A4"],
  [/econovill\.com$/, "\uC774\uCF54\uB178\uBBF9\uB9AC\uBDF0"],
  [/viva100\.com$/, "\uBE0C\uB9BF\uC9C0\uACBD\uC81C"],
  [/dailypop\.kr$/, "\uB370\uC77C\uB9AC\uD31D"],
  [/gycitizen\.com$/, "\uAD11\uC591\uC2DC\uBBFC\uC2E0\uBB38"],
  [/snakorea\.com$/, "\uC11C\uC6B8\uB274\uC2A4\uD1B5\uC2E0"],
  [/amc\.seoul\.kr$/, "\uC11C\uC6B8\uC544\uC0B0\uBCD1\uC6D0"],
  [/theplaza\.global$/, "The Plaza"]
];
var DOMAIN = /^(?:https?:\/\/)?(?:www\.)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:\/\S*)?$/i;
var mediaName = (host2) => MEDIA.find(([re]) => re.test(host2))?.[1] ?? host2.replace(/\.(?:co|or|go|ac|re)?\.?[a-z]{2,}$/i, "").split(".").at(-1);
var hostOf = (text) => text?.trim().match(DOMAIN)?.[1].toLowerCase() ?? "";
var urlHost = (url) => {
  try {
    return new URL(url ?? "").hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
var TITLES = "\uAE30\uC790|\uD2B9\uD30C\uC6D0|\uB17C\uC124\uC704\uC6D0|\uC6D0\uC7A5|\uAD50\uC218|\uB300\uD45C|\uBC15\uC0AC|\uC57D\uC0AC|\uC758\uC0AC|\uD55C\uC758\uC0AC|\uCE7C\uB7FC\uB2C8\uC2A4\uD2B8|\uC5D0\uB514\uD130|\uD3B8\uC9D1\uC7A5|\uBC1C\uD589\uC778";
function cleanAuthors(raw) {
  const first = (raw ?? "").trim().split(/\s*[|｜ㅣ]\s*/)[0];
  if (!first || hostOf(first)) return "";
  return first.split(/\s*[,;、，]\s*/).map(
    (a) => a.replace(/의\s*Blog$/i, "").replace(new RegExp(`^([\uAC00-\uD7A3]{2,4})\\s+(?:[^\\s]+\\s+){0,3}(?:${TITLES})(\\s*\uC678)?$`), "$1$2").replace(/\s+/g, " ").trim()
  ).filter(Boolean).join(", ");
}
function shortAuthor(authors) {
  const list = cleanAuthors(authors).split(/\s*(?:[;·、，]|,(?=\s*[가-힣一-鿿])|\band\b|&)\s*/).map((a) => a.trim()).filter(Boolean);
  if (!list.length) return "";
  const en = !/[가-힣一-鿿]/.test(list[0]);
  const name = (a) => en ? a.split(/,\s*/)[0] : a;
  if (list.length === 1) return name(list[0]);
  if (list.length === 2) return en ? `${name(list[0])} & ${name(list[1])}` : `${list[0]}\xB7${list[1]}`;
  return en ? `${name(list[0])} et al.` : `${list[0].replace(/\s*(?:외|等)$/, "")} \uC678`;
}
function mediaOf(s) {
  const named = s.bib?.journal?.trim() || s.bib?.publisher?.trim();
  if (named) return named;
  const host2 = hostOf(s.bib?.authors) || urlHost(s.origin);
  return host2 && !/drive\.google\.com$/.test(host2) ? mediaName(host2) : "";
}
function shortTitle(title, max = 24) {
  const t = title.replace(/^\s*\[[^\]]*\]\s*/, "").replace(/[‘’“”"'「」『』]/g, "").trim() || title.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1).replace(/\s+\S*$/, "");
  return `${(cut.length >= 8 ? cut : t.slice(0, max)).replace(/[\s,.!?:;…·-]+$/, "")}\u2026`;
}
var isPersonalMedia = (name) => /블로그$|카페$/.test(name);
function nameOf(s, academic) {
  const author = shortAuthor(s.bib?.authors);
  if (author) return author;
  if (academic) return "";
  const media = mediaOf(s);
  return media && isPersonalMedia(media) ? `${media} \u300C${shortTitle(s.title)}\u300D` : media;
}
var yearOf = (s) => s.bib?.year?.match(/\d{4}/)?.[0] ?? "";

// lib/bib.ts
var NEED = "[\uBCF4\uC644 \uD544\uC694]";
var dropNeed = (t) => t.replace(/[ \t]*\[보완 필요[^\]]*\]/g, "").replace(/『』|「」|\(\)/g, "").replace(/[ \t]+([.,])/g, "$1");
var or = (v) => v && v.trim() || NEED;
function emptyBib(kind = "web") {
  return {
    kind,
    authors: "",
    year: "",
    journal: "",
    volume: "",
    issue: "",
    pages: "",
    publisher: "",
    place: "",
    doi: "",
    kciId: "",
    category: ""
  };
}
function refLang(s) {
  const author = cleanAuthors(s.bib?.authors).replace(/\s*외(?=,|$)/g, "");
  if (/[一-鿿]/.test(author) && !/[가-힣]/.test(author)) return "zh";
  const text = `${author} ${s.title}`;
  if (/[가-힣]/.test(text)) return "ko";
  if (/[一-鿿]/.test(text)) return "zh";
  return "en";
}
function volIssue(b) {
  if (!b.volume && !b.issue) return NEED;
  return `${b.volume || NEED}${b.issue ? `(${b.issue})` : ""}`;
}
function volIssueKo(b, zh = false) {
  const v = b.volume?.trim() ?? "";
  const i = b.issue?.trim() ?? "";
  if (!v && !i) return NEED;
  const vol = !v ? zh ? "" : NEED : /^\d+$/.test(v) ? zh ? `\u7B2C${v}\u5377` : `\uC81C${v}\uAD8C` : v;
  const iss = !i ? "" : /^\d+$/.test(i) ? `${vol ? " " : ""}${zh ? `\u7B2C${i}\u671F` : `\uC81C${i}\uD638`}` : `(${i})`;
  return vol + iss;
}
function formatReference(s) {
  const b = s.bib ?? emptyBib(s.type === "pdf" ? "article" : "web");
  const lang = refLang(s);
  const head = `${or(b.authors)}(${or(b.year)})`;
  const pages = b.pages ? `, ${b.pages}` : "";
  const url = /^https?:\/\//.test(s.origin) ? s.origin : "";
  if (lang === "en") {
    if (b.kind === "book") return `${head}, ${s.title}. ${or(b.place)}: ${or(b.publisher)}.`;
    if (b.kind === "article") return `${head}, ${s.title}. ${or(b.journal)} ${volIssue(b)}${pages}.`;
    return `${head}, ${s.title}. ${url || NEED}`;
  }
  if (b.materialType === "\uD559\uC704\uB17C\uBB38") return `${head}, \u300C${s.title}\u300D, ${or(b.publisher)} ${b.journal?.trim() || `${NEED} \uD559\uC704\uB17C\uBB38`}`;
  if (b.kind === "book") return `${head}, \u300E${s.title}\u300F, ${b.place?.trim() ? `${b.place.trim()}: ` : ""}${or(b.publisher)}`;
  if (b.kind === "article") return `${head}, \u300C${s.title}\u300D, \u300E${or(b.journal)}\u300F${volIssueKo(b, lang === "zh")}${pages}`;
  return `${head}, \u300C${s.title}\u300D, ${url || NEED}`;
}
function printReference(s) {
  const b = s.bib ?? emptyBib(s.type === "pdf" ? "article" : "web");
  const lang = refLang(s);
  const academic = ["\uD559\uC704\uB17C\uBB38", "\uD559\uC220\uC9C0\uB17C\uBB38"].includes(b.materialType ?? "");
  const media = mediaOf(s);
  const who = cleanAuthors(b.authors).replace(/,\s*(?=[가-힣一-鿿])/g, "\xB7") || nameOf(s, academic).replace(/ 「.*$/, "");
  const head = who ? `${who}(${yearOf(s) || "\uC5F0\uB3C4 \uBBF8\uC0C1"})` : "";
  const url = /^https?:\/\//.test(s.origin) ? s.origin : "";
  const join = (...parts) => parts.map((p) => p.trim()).filter(Boolean).join(", ");
  const has = (v) => v?.trim() ?? "";
  const place = [has(b.place), has(b.publisher)].filter(Boolean).join(": ");
  if (lang === "en") {
    const volume = b.volume || b.issue ? ` ${b.volume}${b.issue ? `(${b.issue})` : ""}` : "";
    const tail = b.kind === "book" ? place : b.kind === "article" ? join(`${has(b.journal)}${volume}`, has(b.pages)) : url;
    return `${join(head, s.title)}.${tail ? ` ${tail}${b.kind === "web" ? "" : "."}` : ""}`;
  }
  const degree = b.materialType === "\uD559\uC704\uB17C\uBB38" ? s.title.match(/\s*\(([가-힣]+대)(?:학교)?\s*(석사|박사)(?:학위)?\s*논문\)\s*$/) : null;
  if (degree && !has(b.publisher) && !has(b.journal)) return join(head, `\u300C${s.title.slice(0, degree.index)}\u300D`, `${degree[1]}\uD559\uAD50 \uB300\uD559\uC6D0 ${degree[2]}\uD559\uC704\uB17C\uBB38`);
  if (b.materialType === "\uD559\uC704\uB17C\uBB38") return join(head, `\u300C${s.title}\u300D`, [has(b.publisher), has(b.journal) || "\uD559\uC704\uB17C\uBB38"].filter(Boolean).join(" "));
  if (b.kind === "book") return join(head, `\u300E${s.title}\u300F`, place);
  if (b.kind === "article") {
    const volume = b.volume || b.issue ? volIssueKo(b, lang === "zh") : "";
    const journal = has(b.journal) ? `\u300E${has(b.journal)}\u300F${dropNeed(volume).trim()}` : "";
    return join(head, `\u300C${s.title}\u300D`, journal || (has(b.publisher) !== who ? has(b.publisher) : ""), has(b.pages));
  }
  return join(head, `\u300C${s.title}\u300D`, media && media !== who ? media : "", url);
}
var MARK_RE = /\[\^([a-z0-9]{4,12})\]/g;
function footnoteNumbers(body) {
  const map = /* @__PURE__ */ new Map();
  for (const m2 of body.matchAll(MARK_RE)) if (!map.has(m2[1])) map.set(m2[1], map.size + 1);
  return map;
}
function buildReferences(doc2, sources) {
  const used = footnoteNumbers(doc2.body);
  const ids = new Set(
    doc2.footnotes.filter((f) => f.sourceId && used.has(f.id)).map((f) => f.sourceId)
  );
  const order = { ko: 0, zh: 1, en: 2 };
  const collator = { ko: "ko", zh: "zh", en: "en" };
  return sources.filter((s) => ids.has(s.id)).map((s) => ({ id: s.id, lang: refLang(s), key: `${cleanAuthors(s.bib?.authors) || mediaOf(s) || "\uD7A3"} ${s.title}`, text: printReference(s), draft: formatReference(s) })).sort((a, b) => order[a.lang] - order[b.lang] || a.key.localeCompare(b.key, collator[a.lang]));
}

// lib/material-type.ts
var MATERIAL_TYPES = ["\uD559\uC704\uB17C\uBB38", "\uD559\uC220\uC9C0\uB17C\uBB38", "\uB2E8\uD589\uBCF8", "\uBCF4\uACE0\uC11C\xB7\uD1B5\uACC4", "\uC2E0\uBB38\uAE30\uC0AC\xB7\uC6F9\uC790\uB8CC", "\uC601\uC0C1\uC790\uB8CC"];
function isMaterialType(v) {
  return typeof v === "string" && MATERIAL_TYPES.includes(v);
}
var REPORT_HOSTS = [
  "sphericalinsights.com",
  "fortunebusinessinsights.com",
  "gminsights.com",
  "straitsresearch.com",
  "giikorea.co.kr",
  "businessresearchinsights.com",
  "eiec.kdi.re.kr",
  "dream.kotra.or.kr",
  "datalab.visitkorea.or.kr",
  "tradesupport.gwd.go.kr",
  "kostat.go.kr"
];
var host = (origin = "") => {
  try {
    return new URL(origin).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
function guessMaterial(s) {
  const origin = s.origin ?? "";
  const h = host(origin);
  const title = s.title ?? "";
  const head = (s.content ?? "").slice(0, 3e3);
  const top = (s.content ?? "").slice(0, 400);
  if (s.type === "youtube" || /(^|\.)youtube\.com$|^youtu\.be$/.test(h)) return { type: "\uC601\uC0C1\uC790\uB8CC", reason: "\uC720\uD29C\uBE0C \uC8FC\uC18C" };
  if (origin.startsWith("\uB0B4 \uBA54\uBAA8")) return { type: null, reason: "\uB0B4\uAC00 \uC4F4 \uBA54\uBAA8 (\uC790\uB8CC\uAC00 \uC544\uB2C8\uB77C \uC6D0\uACE0\xB7\uBA54\uBAA8\uC77C \uC218 \uC788\uC74C)" };
  if (/^scholar\.google\./.test(h)) return { type: null, reason: "\uAD6C\uAE00 \uD559\uC220 \uAC80\uC0C9 \uACB0\uACFC \uD654\uBA74 (\uB17C\uBB38 1\uD3B8\uC774 \uC544\uB2D8)" };
  if (/(석사|박사)\s*학위\s*논문|学位论文/.test(title)) return { type: "\uD559\uC704\uB17C\uBB38", reason: "\uC81C\uBAA9\uC5D0 \uD559\uC704\uB17C\uBB38" };
  if (/kci\.go\.kr$/.test(h) || s.bib?.kciId) return { type: "\uD559\uC220\uC9C0\uB17C\uBB38", reason: "KCI \uB17C\uBB38" };
  if (/dbpia/.test(h)) {
    if (/논문 검색 결과/.test(title)) return { type: null, reason: "DBpia \uAC80\uC0C9 \uACB0\uACFC \uD654\uBA74 (\uB17C\uBB38 1\uD3B8\uC774 \uC544\uB2D8)" };
    if (/nodeId=T\d/.test(origin) || /\)\s*학위논문\s*\[|\s학위논문\s/.test(head.slice(0, 2e3)))
      return { type: "\uD559\uC704\uB17C\uBB38", reason: "DBpia \uD559\uC704\uB17C\uBB38" };
    if (/학술대회자료/.test(head)) return { type: null, reason: "\uD559\uC220\uB300\uD68C \uBC1C\uD45C\uC790\uB8CC (\uD559\uC220\uC9C0 \uB17C\uBB38\uC778\uC9C0 \uD655\uC778 \uD544\uC694)" };
    if (/학술저널/.test(head)) return { type: "\uD559\uC220\uC9C0\uB17C\uBB38", reason: "DBpia \uD559\uC220\uC800\uB110" };
    return { type: null, reason: "DBpia \uC790\uB8CC \uC885\uB958\uB97C \uBABB \uC77D\uC74C" };
  }
  if (/kiss\.kstudy\.com$/.test(h)) {
    if (/초록집/.test(title)) return { type: null, reason: "\uD559\uD68C \uCD08\uB85D\uC9D1 (\uD559\uC220\uC9C0 \uB17C\uBB38\uC778\uC9C0 \uD655\uC778 \uD544\uC694)" };
    if (/브리프|산업연구원|연구원$/.test(title)) return { type: "\uBCF4\uACE0\uC11C\xB7\uD1B5\uACC4", reason: "\uC5F0\uAD6C\uAE30\uAD00 \uBCF4\uACE0\uC11C" };
    return { type: "\uD559\uC220\uC9C0\uB17C\uBB38", reason: "KISS \uD559\uC220\uC9C0" };
  }
  if (/scienceon\.kisti\.re\.kr$/.test(h)) {
    if (/^\s*\[보고서\]/.test(title)) return { type: "\uBCF4\uACE0\uC11C\xB7\uD1B5\uACC4", reason: "ScienceON \uBCF4\uACE0\uC11C" };
    return { type: "\uD559\uC220\uC9C0\uB17C\uBB38", reason: "ScienceON \uB17C\uBB38" };
  }
  if (s.type === "pdf" || origin.startsWith("\uB0B4 \uD30C\uC77C")) {
    if (/第\s*\d+\s*期|\d+권\s*\d+호|Vol\.\s*\d+/i.test(top.slice(0, 80))) return { type: "\uD559\uC220\uC9C0\uB17C\uBB38", reason: "PDF \uCCAB\uBA38\uB9AC\uC5D0 \uAD8C\xB7\uD638(\u671F)" };
    if (/报告|보고서|Report/i.test(top)) return { type: "\uBCF4\uACE0\uC11C\xB7\uD1B5\uACC4", reason: "PDF \uC55E\uBD80\uBD84\uC5D0 \uBCF4\uACE0\uC11C" };
    return { type: null, reason: "\uC62C\uB9B0 \uD30C\uC77C \u2014 \uD559\uC220\uC9C0\xB7\uC7A1\uC9C0\xB7\uBCF4\uACE0\uC11C \uC911 \uBB34\uC5C7\uC778\uC9C0 \uBABB \uC77D\uC74C" };
  }
  if (REPORT_HOSTS.some((r2) => h === r2 || h.endsWith(`.${r2}`))) return { type: "\uBCF4\uACE0\uC11C\xB7\uD1B5\uACC4", reason: "\uC2DC\uC7A5\uC870\uC0AC\xB7\uAE30\uAD00 \uBCF4\uACE0\uC11C \uC0AC\uC774\uD2B8" };
  if (/보고서|통계|조사\s*결과|매뉴얼|민원인안내서|백서|report/i.test(title)) return { type: "\uBCF4\uACE0\uC11C\xB7\uD1B5\uACC4", reason: "\uC81C\uBAA9\uC5D0 \uBCF4\uACE0\uC11C\xB7\uD1B5\uACC4" };
  if (/^https?:\/\//.test(origin)) return { type: "\uC2E0\uBB38\uAE30\uC0AC\xB7\uC6F9\uC790\uB8CC", reason: "\uC6F9 \uC8FC\uC18C (\uAE30\uC0AC\xB7\uBE14\uB85C\uADF8\xB7\uB204\uB9AC\uC9D1)" };
  return { type: null, reason: "\uCD9C\uCC98\uAC00 \uC5C6\uC5B4 \uC720\uD615\uC744 \uBABB \uC815\uD568" };
}
function materialTypeOf(s) {
  const saved = s.bib?.materialType;
  if (isMaterialType(saved)) return saved;
  return guessMaterial(s).type;
}

// lib/cite-label.ts
var isAcademic = (s) => ["\uD559\uC704\uB17C\uBB38", "\uD559\uC220\uC9C0\uB17C\uBB38"].includes(materialTypeOf(s) ?? "");
function citeLabel(s) {
  const missing = [];
  let name = nameOf(s, isAcademic(s));
  if (!name) {
    missing.push(isAcademic(s) ? "\uC800\uC790" : "\uC800\uC790 \uB610\uB294 \uB9E4\uCCB4\uBA85");
    name = `\u300C${shortTitle(s.title, 30)}\u300D`;
  }
  const year = yearOf(s);
  if (!year) missing.push("\uC5F0\uB3C4");
  return { name, year, label: `${name}(${year || "\uC5F0\uB3C4 \uBBF8\uC0C1"})`, missing };
}
var PAIRS = [["\uC740", "\uB294"], ["\uC774", "\uAC00"], ["\uC744", "\uB97C"], ["\uACFC", "\uC640"], ["\uC73C\uB85C", "\uB85C"]];
function josa(name, particle) {
  const code = name.replace(/[^가-힣]+$/, "").slice(-1).charCodeAt(0) - 44032;
  const pair = PAIRS.find((p) => p.includes(particle));
  if (!pair || !(code >= 0 && code < 11172)) return particle;
  const final = code % 28;
  return final && !(pair[1] === "\uB85C" && final === 8) ? pair[0] : pair[1];
}
var ONE = String.raw`(?:자료\s*)?(?:S\d+|[DMF])`;
var BRACKETED = new RegExp(String.raw`\s*[(\[（]\s*(?:근거\s*:?\s*)?${ONE}(?:\s*[,·;、/]\s*${ONE})*\s*[)\]）]`, "g");

// lib/cite-fix.ts
var BREAK = /(?<!(?:al|vs|No|Vol|pp?)\.)(?<=[.?!。][”"’)]?(?:\s*\[보완 필요\])?(?:\[\^[a-z0-9]+\])*)\s+(?!\[보완 필요\])(?=\S)/g;
var TRAD = "\u5F35\u5289\u9673\u694A\u8D99\u9EC3\u5433\u5B6B\u99AC\u912D\u8B1D\u8A31\u9127\u99AE\u97D3\u856D\u8449\u8523\u76E7\u9322\u9418\u95BB\u8CC8\u9112\u9678\u9F8D\u6E6F\u7F85\u8607\u9F90\u9280\u5F90\u5BE6\u8A9E\u5B78\u570B\u969B\u83EF\u6771\u5049\u9E97\u840D\u7A4E\u92B3\u6FE4\u8F1D\u8ECD\u5F37\u98DB\u9CF3\u862D\u6F54\u5A77\u744B\u74CA\u9D6C";
var SIMP = "\u5F20\u5218\u9648\u6768\u8D75\u9EC4\u5434\u5B59\u9A6C\u90D1\u8C22\u8BB8\u9093\u51AF\u97E9\u8427\u53F6\u848B\u5362\u94B1\u949F\u960E\u8D3E\u90B9\u9646\u9F99\u6C64\u7F57\u82CF\u5E9E\u94F6\u5F90\u5B9E\u8BED\u5B66\u56FD\u9645\u534E\u4E1C\u4F1F\u4E3D\u840D\u9896\u9510\u6D9B\u8F89\u519B\u5F3A\u98DE\u51E4\u5170\u6D01\u5A77\u73AE\u743C\u9E4F";
var simple = (t) => t.replace(/[一-鿿]/g, (c2) => TRAD.includes(c2) ? SIMP[TRAD.indexOf(c2)] : c2);
var HAN = /[㐀-鿿]/;
var NOT_NAME = /(보고서|백서|조사|연구|법|법률|계획|표준|규정|기준|시장|통계|매출|고시|가이드|지침|협회|판|호|년|자료|기사|결과|이후|이전|현재|규모|제도|정책|방안|소비|경제)$/;
function describe(s) {
  const c2 = citeLabel(s);
  const raw = s.bib?.authors?.trim() ?? "";
  const people = cleanAuthors(raw).split(/\s*,\s*/).filter(Boolean);
  const alias = /* @__PURE__ */ new Set([raw, raw.replace(/\s*기자$/, "")]);
  if (people.length === 2) for (const j of ["\uC640 ", "\uACFC ", " \uBC0F ", ", ", " & ", "\xB7", " \xB7 "]) alias.add(people.join(j));
  const media = mediaOf(s);
  if (media && !people.length) alias.add(media);
  if (media === "\uD55C\uAD6D\uBB34\uC5ED\uD611\uD68C") ["KITA \uBCA0\uC774\uC9D5\uC9C0\uBD80", "KITA \uBCA0\uC774\uC9D5 \uC9C0\uBD80", "KITA", "\uD55C\uAD6D\uBB34\uC5ED\uD611\uD68C \uBCA0\uC774\uC9D5\uC9C0\uBD80"].forEach((a) => alias.add(a));
  alias.delete("");
  alias.delete(c2.name);
  return { s, raw, name: c2.name, year: c2.year || "\uC5F0\uB3C4 \uBBF8\uC0C1", label: c2.label, first: people[0]?.replace(/\s*외$/, "") ?? "", alias: [...alias].sort((a, b) => b.length - a.length) };
}
function fixCitations(blocks, footnotes, sources) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const noteSource = new Map(footnotes.map((f) => [f.id, f.sourceId]));
  const cache = /* @__PURE__ */ new Map();
  const known = (id) => {
    if (!cache.has(id)) cache.set(id, describe(byId.get(id)));
    return cache.get(id);
  };
  const sourcesOf = (text) => [...new Set([...text.matchAll(MARK_RE)].map((m2) => noteSource.get(m2[1])).filter((id) => !!id && byId.has(id)))].map(known);
  const all = sourcesOf(blocks.join("\n"));
  const names = new Set(sources.map((s) => citeLabel(s).label));
  const changes = [];
  const unknown = /* @__PURE__ */ new Set();
  const fixSentence = (sentence, near) => {
    const here = sourcesOf(sentence);
    const pool = [.../* @__PURE__ */ new Set([...here, ...near, ...all])];
    let text = sentence;
    const swap = (at, len, to, name) => {
      const from2 = text.slice(at, at + len);
      if (from2 === to) return at + len;
      const rest = text.slice(at + len);
      const p = rest.match(/^\s?(은|는|이|가|을|를|과|와|으로|로)(?=[\s,.])/);
      const tail = p ? `${josa(name, p[1])}${rest.slice(p[0].length)}` : rest;
      text = text.slice(0, at) + to + tail;
      changes.push({ from: from2, to });
      return at + to.length;
    };
    for (const raw of [...new Set(pool.filter((k) => k.raw && k.raw !== k.name && /\.[a-z]{2,}|기자|[ㅣ|｜]|원장|대표|Blog/i.test(k.raw)).map((k) => k.raw))].sort((a, b) => b.length - a.length)) {
      let from2 = 0;
      for (let at = text.indexOf(raw, from2); at >= 0; at = text.indexOf(raw, from2)) {
        const tail = text.slice(at + raw.length).match(/^\s*\((\d{4}|연도 미상)\)/);
        const same = pool.filter((k) => k.raw === raw && (!tail || k.year === tail[1]));
        const pick = same[0] ?? pool.find((k) => k.raw === raw);
        const full = !!tail || isPersonalMedia(mediaOf(pick.s)) || !cleanAuthors(raw);
        from2 = swap(at, raw.length + (tail?.[0].length ?? 0), full ? pick.label : pick.name, pick.name);
      }
    }
    for (const m2 of [...text.matchAll(/(연도 미상|[가-힣]{2,5})\s?\(([㐀-鿿]{2,4})(?:\s*외)?\)(?!\s*외?\s*\()/g)].reverse()) {
      const k = pool.find((x) => x.first && simple(x.first) === simple(m2[2]));
      if (k) swap(m2.index, m2[0].length, k.label, k.name);
    }
    let from = 0;
    for (; ; ) {
      const m2 = /\s?\((\d{4}[a-z]?|연도 미상)\)/g;
      m2.lastIndex = from;
      const hit = m2.exec(text);
      if (!hit) break;
      from = hit.index + hit[0].length;
      const year = hit[1].replace(/[a-z]$/, "");
      const before = text.slice(0, hit.index);
      if (names.has([...names].find((n) => `${before}(${year})`.endsWith(n)) ?? "")) continue;
      const other = pool.map((k2) => ({ k: k2, a: k2.year === year ? k2.alias.find((a) => before.endsWith(a)) : void 0 })).find((x) => x.a);
      if (other) {
        from = swap(hit.index - other.a.length, other.a.length + hit[0].length, other.k.label, other.k.name);
        continue;
      }
      const cand = before.match(/([가-힣A-Za-z㐀-鿿·.]+(?:\s?\([^()\d]*\))?(?:\s(?:외|등|et al\.))?)$/)?.[1];
      if (!cand || NOT_NAME.test(cand)) continue;
      const bare = cand.replace(/\s?\(.*\)/, "").replace(/\s(?:외|등)$/, "");
      const inside = cand.match(/\(([㐀-鿿]{2,4})/)?.[1] ?? (HAN.test(bare) ? bare : "");
      const same = (list) => list.filter((k2) => k2.year === year && !text.includes(k2.label));
      let k = inside ? pool.find((x) => x.year === year && x.first && simple(x.first) === simple(inside)) : void 0;
      if (!k) {
        const lead = bare.split(/·|와\s|과\s/)[0];
        const list = lead !== bare ? pool.filter((x) => x.year === year && x.first === lead) : [];
        if (list.length === 1) k = list[0];
      }
      if (!k && /^[가-힣]{2,4}$/.test(bare))
        for (const list of [here, near]) {
          const zh = same(list).filter((x) => HAN.test(x.first));
          if (zh.length === 1) k = zh[0];
          if (k) break;
        }
      if (!k) {
        const media = same(here).filter((x) => !x.first);
        if (media.length === 1 && here.length === 1) k = media[0];
      }
      if (k) from = swap(hit.index - cand.length, cand.length + hit[0].length, k.label, k.name);
      else unknown.add(`${cand}(${hit[1]})`);
    }
    return text;
  };
  const out = blocks.map((b) => {
    if (/^(#|\||<)/.test(b.trim())) return b;
    const near = sourcesOf(b);
    return b.split(BREAK).map((s) => fixSentence(s, near)).join(" ");
  });
  return { blocks: out, changes, unknown: [...unknown] };
}

// lib/citation.ts
function citePage(text) {
  const m2 = text.match(/(\d+(?:\s*[-–~]\s*\d+)?)\s*쪽/) ?? text.match(/\bpp?\.\s*(\d+(?:\s*[-–]\s*\d+)?)/);
  return m2 ? m2[1].replace(/\s+/g, "") : "";
}
function shortNotes(doc2, sources) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  return {
    ...doc2,
    footnotes: doc2.footnotes.map((f) => {
      if (!f.sourceId) return f;
      const s = byId.get(f.sourceId);
      if (!s) return { ...f, text: dropNeed(f.text) };
      const page = citePage(f.text);
      const verb = /인용/.test(f.text) ? "\uC778\uC6A9" : "\uCC38\uACE0";
      const c2 = citeLabel({ title: s.title, origin: s.origin ?? "", type: s.type ?? "web", bib: s.bib ?? void 0 });
      return { ...f, text: `${c2.name}(${c2.year || "\uC5F0\uB3C4 \uBBF8\uC0C1"}${page ? `:${page}` : ""}) ${verb}.` };
    })
  };
}

// .t1.ts
var S = process.argv[2];
var { doc } = JSON.parse(import_fs.default.readFileSync(S + "/on/doc.json", "utf8"));
var src = JSON.parse(import_fs.default.readFileSync(S + "/on/sources.json", "utf8"));
var bl = doc.body.split(/\n{2,}/);
var r = fixCitations(bl, doc.footnotes, src);
console.log(r.changes.length);
var c = {};
for (const x of r.changes) c[x.from + " => " + x.to] = (c[x.from + " => " + x.to] || 0) + 1;
console.log(c);
console.log("UNKNOWN", r.unknown);
var again = fixCitations(r.blocks, doc.footnotes, src);
console.log("again", again.changes.length);
var m = (t) => (t.match(/\[\^\w+\]/g) || []).length;
console.log("marks", m(doc.body), m(r.blocks.join("\n\n")));
console.log(buildReferences(doc, src).map((x) => x.lang + " " + x.text).join("\n"));
console.log([...new Set(shortNotes(doc, src).footnotes.map((f) => f.text))].join(" / "));
