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

// .t3.ts
var import_fs = __toESM(require("fs"));

// lib/bib.ts
var NEED = "[\uBCF4\uC644 \uD544\uC694]";
var dropNeed = (t) => t.replace(/[ \t]*\[보완 필요[^\]]*\]/g, "").replace(/『』|「」|\(\)/g, "").replace(/[ \t]+([.,])/g, "$1");
var MARK_RE = /\[\^([a-z0-9]{4,12})\]/g;
function newFootnoteId() {
  return Math.random().toString(36).slice(2, 8);
}

// lib/draft-tidy.ts
var BREAK = /(?<!(?:al|vs|No|Vol|pp?)\.)(?<=[.?!。][”"’)]?(?:\s*\[보완 필요\])?(?:\[\^[a-z0-9]+\])*)\s+(?!\[보완 필요\])(?=\S)/g;
var parse = (body) => {
  const paras = body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const units = [];
  paras.forEach((p, para) => {
    if (!/^(#|\||<)/.test(p)) for (const text of p.split(BREAK)) units.push({ para, text });
  });
  return { paras, units };
};
var splitSentences = (body) => parse(body).units.map((u, i, all) => ({ text: u.text, marks: [...u.text.matchAll(MARK_RE)].map((m) => m[1]), first: all[i - 1]?.para !== u.para }));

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
function guessRegion(s) {
  if (/cnki/i.test(s.origin ?? "")) return "\uC911\uAD6D";
  return /[一-鿿]/.test(s.title) && !/[가-힣]/.test(s.title) ? "\uC911\uAD6D" : "\uAD6D\uB0B4";
}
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

// lib/chapter4.ts
function regionOf(s) {
  const p = s.bib?.pdf?.path ?? s.bib?.category ?? "";
  if (/(^|\/|\s)중국(\/|\s|$)/.test(p)) return "\uC911\uAD6D";
  if (/(^|\/|\s)국내(\/|\s|$)/.test(p)) return "\uAD6D\uB0B4";
  return guessRegion({ title: s.title, origin: s.origin ?? "" });
}

// lib/outline-plan.ts
var NUMBER_RE = /^(?:제\s*\d+\s*[장절]\s*\.?|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]+\s*\.?|[IVX]+\s*\.|\d+\.(?:\d+\.?)*)\s*/;
var stripNumber = (t) => t.trim().replace(/^#{1,3}\s+/, "").replace(NUMBER_RE, "").trim() || t.trim();

// lib/review-types.ts
var VALUE_AREAS = ["\uAC74\uAC15\uAD00\uB9AC", "\uC548\uC804\uC131", "\uAE30\uB2A5\uC131", "\uC2E0\uB8B0", "\uD3B8\uC758\uC131", "\uC0B6\uC758 \uC9C8"];
var DIMENSIONS = [
  { key: "motive", label: "\u2460 \uAD6C\uB9E4 \uB3D9\uAE30" },
  { key: "criteria", label: "\u2461 \uC120\uD0DD \uAE30\uC900" },
  { key: "info", label: "\u2462 \uC815\uBCF4 \uD0D0\uC0C9\xB7\uC2E0\uB8B0" },
  { key: "experience", label: "\u2463 \uC774\uC6A9 \uACBD\uD5D8\xB7\uD3C9\uAC00" }
];
var countable = (r2) => r2.status === "confirmed" && r2.adDecision !== "\uAD11\uACE0" && !!r2.coding;
var COUNTRY = ["\uD55C\uAD6D", "\uC911\uAD6D"];
function summarize(items) {
  const ok = items.filter(countable);
  const by = (c) => ok.filter((r2) => r2.country === c);
  const n = { \uD55C\uAD6D: by("\uD55C\uAD6D").length, \uC911\uAD6D: by("\uC911\uAD6D").length };
  const areas = VALUE_AREAS.map((area) => ({
    area,
    count: {
      \uD55C\uAD6D: by("\uD55C\uAD6D").filter((r2) => r2.coding.values.some((v) => v.area === area)).length,
      \uC911\uAD6D: by("\uC911\uAD6D").filter((r2) => r2.coding.values.some((v) => v.area === area)).length
    }
  }));
  const quotes = [];
  for (const area of VALUE_AREAS)
    for (const country of COUNTRY)
      for (const r2 of by(country)) {
        if (quotes.filter((q2) => q2.area === area && q2.country === country).length >= 2) break;
        const v = r2.coding.values.find((x) => x.area === area && x.quote);
        if (v) quotes.push({ area, country, quote: v.quote, translation: country === "\uC911\uAD6D" ? r2.translation : void 0, reviewNo: r2.no || r2.id.slice(0, 6) });
      }
  const labels = [];
  for (const { key } of DIMENSIONS)
    for (const country of COUNTRY) {
      const tally = /* @__PURE__ */ new Map();
      for (const r2 of by(country)) {
        const l = r2.coding[key].label.trim();
        if (l) tally.set(l, (tally.get(l) ?? 0) + 1);
      }
      labels.push({ key, country, top: [...tally].map(([label, count]) => ({ label, count })).sort((a, b2) => b2.count - a.count).slice(0, 5) });
    }
  const sentiment = { \uD55C\uAD6D: {}, \uC911\uAD6D: {} };
  for (const country of COUNTRY)
    for (const r2 of by(country)) {
      const s = r2.coding.experience.sentiment || "\uC5B8\uAE09 \uC5C6\uC74C";
      sentiment[country][s] = (sentiment[country][s] ?? 0) + 1;
    }
  return { n, adExcluded: items.filter((r2) => r2.status === "confirmed" && r2.adDecision === "\uAD11\uACE0").length, areas, quotes, labels, sentiment };
}
var pct = (count, n) => n ? `${(count / n * 100).toFixed(1)}%` : "\u2014";

// lib/cite-label.ts
var PAIRS = [["\uC740", "\uB294"], ["\uC774", "\uAC00"], ["\uC744", "\uB97C"], ["\uACFC", "\uC640"], ["\uC73C\uB85C", "\uB85C"]];
function josa(name, particle2) {
  const code = name.replace(/[^가-힣]+$/, "").slice(-1).charCodeAt(0) - 44032;
  const pair = PAIRS.find((p) => p.includes(particle2));
  if (!pair || !(code >= 0 && code < 11172)) return particle2;
  const final = code % 28;
  return final && !(pair[1] === "\uB85C" && final === 8) ? pair[0] : pair[1];
}
var ONE = String.raw`(?:자료\s*)?(?:S\d+|[DMF])`;
var BRACKETED = new RegExp(String.raw`\s*[(\[（]\s*(?:근거\s*:?\s*)?${ONE}(?:\s*[,·;、/]\s*${ONE})*\s*[)\]）]`, "g");

// lib/export-doc.ts
var REVIEW_NOTE = "\uC18C\uBE44\uC790 \uD6C4\uAE30 \uC6D0\uBB38:";

// lib/review-chapter4.ts
var COUNTRY2 = ["\uD55C\uAD6D", "\uC911\uAD6D"];
var NONE = "\uC5B8\uAE09 \uC5C6\uC74C";
var RULES = {
  motive: [
    [/부모|가족|선물|자녀|남편|아내/, "\uAC00\uC871\uC758 \uC218\uBA74 \uAC1C\uC120"],
    [/리듬|시차|루틴|교대/, "\uC0DD\uD65C \uB9AC\uB4EC \uC870\uC815"],
    [/스트레스|이완|긴장|불안|안정/, "\uC2A4\uD2B8\uB808\uC2A4\xB7\uAE34\uC7A5 \uC644\uD654"],
    [/수면|불면|입면|잠|숙면/, "\uC218\uBA74 \uBB38\uC81C \uAC1C\uC120"]
  ],
  criteria: [
    [/성분|원료|함량/, "\uC131\uBD84\xB7\uC6D0\uB8CC\xB7\uD568\uB7C9"],
    [/후기|판매|평점/, "\uD6C4\uAE30\xB7\uD310\uB9E4\uB7C9"],
    [/효과|효능/, "\uD6A8\uACFC\xB7\uD6A8\uB2A5"],
    [/가격|구성|용량|구매/, "\uAC00\uACA9\xB7\uAD6C\uC131\xB7\uAD6C\uB9E4\uCC98"],
    [/맛|편의|간편|향|포장|크기|사이즈/, "\uB9DB\xB7\uBCF5\uC6A9 \uD3B8\uC758\xB7\uD3EC\uC7A5"]
  ],
  info: [
    [/불신|부정/, "\uD6C4\uAE30\uC5D0 \uB300\uD55C \uC758\uC2EC\xB7\uBD80\uC815 \uD6C4\uAE30 \uD655\uC778"],
    [/전문/, "\uC804\uBB38\uAC00\xB7\uC804\uBB38 \uC815\uBCF4"],
    [/후기|추천|SNS|다른 사람|지인/, "\uB2E4\uB978 \uC0AC\uB78C\uC758 \uD6C4\uAE30\xB7\uCD94\uCC9C"],
    [/고객센터|문의/, "\uD310\uB9E4\uC790 \uBB38\uC758"],
    [/성분|효능|제품|정보|주의|설명/, "\uC131\uBD84\xB7\uC81C\uD488 \uC815\uBCF4 \uD655\uC778"]
  ],
  experience: [
    [/먹기|복용 편/, "\uBCF5\uC6A9 \uD3B8\uC758"],
    [/부작용|두통|두근|악몽|불편|질 저하|몸살|어지/, "\uBD80\uC791\uC6A9\xB7\uBD88\uD3B8"],
    [/없음|미미|미흡|미약|저하|불만|약함|낮음/, "\uD6A8\uACFC \uC5C6\uC74C\xB7\uBBF8\uD761"],
    [/./, "\uD6A8\uACFC \uCCB4\uAC10"]
  ]
};
var groupOf = (key, label) => label.trim() ? RULES[key].find(([re]) => re.test(label))?.[1] ?? "\uADF8 \uBC16" : NONE;
var particle = (word, p) => josa(word.replace(/[’”)]+$/, ""), p);
var q = (name) => `\u2018${name}\u2019`;
function markdown(t, n) {
  return [
    `<\uD45C> ${t.caption}`,
    `| ${t.head} | \uD55C\uAD6D(\uAC74) | \uD55C\uAD6D \uBE44\uC728 | \uC911\uAD6D(\uAC74) | \uC911\uAD6D \uBE44\uC728 |`,
    "| --- | --- | --- | --- | --- |",
    ...t.rows.map((r2) => `| ${r2.name} | ${r2.count.\uD55C\uAD6D} | ${pct(r2.count.\uD55C\uAD6D, n.\uD55C\uAD6D)} | ${r2.count.\uC911\uAD6D} | ${pct(r2.count.\uC911\uAD6D, n.\uC911\uAD6D)} |`)
  ].join("\n");
}
function describe(t, n, subject) {
  const real = t.rows.filter((r2) => r2.name !== NONE);
  const top = (c) => {
    const max = Math.max(0, ...real.map((r2) => r2.count[c]));
    return { max, names: max ? real.filter((r2) => r2.count[c] === max).map((r2) => r2.name) : [] };
  };
  const say = (c) => {
    const { max, names } = top(c);
    const last = names.at(-1) ?? "";
    return `${names.map(q).join(", ")}${particle(last, "\uC774")} ${names.length > 1 ? "\uAC01\uAC01 " : ""}${max}\uAC74(${pct(max, n[c])})`;
  };
  const [k, z] = [top("\uD55C\uAD6D"), top("\uC911\uAD6D")];
  const out = [];
  if (k.max && z.max) {
    const same = k.names.join() === z.names.join();
    out.push(`${subject}${particle(subject, "\uC744")} \uBCF4\uBA74, \uD55C\uAD6D \uD6C4\uAE30\uC5D0\uC11C\uB294 ${say("\uD55C\uAD6D")}\uC73C\uB85C \uAC00\uC7A5 \uB9CE\uC558\uACE0 \uC911\uAD6D \uD6C4\uAE30\uC5D0\uC11C${same ? "\uB3C4" : "\uB294"} ${say("\uC911\uAD6D")}\uC73C\uB85C \uAC00\uC7A5 \uB9CE\uC558\uB2E4.`);
  }
  const wide = real.map((r2) => ({ r: r2, gap: Math.abs(r2.count.\uD55C\uAD6D / (n.\uD55C\uAD6D || 1) - r2.count.\uC911\uAD6D / (n.\uC911\uAD6D || 1)) })).sort((a, b2) => b2.gap - a.gap)[0];
  if (wide && wide.gap >= 0.05)
    out.push(`\uB450 \uB098\uB77C\uC758 \uBE44\uC728 \uCC28\uC774\uAC00 \uAC00\uC7A5 \uD070 \uD56D\uBAA9\uC740 ${q(wide.r.name)}${particle(wide.r.name, "\uC73C\uB85C")}, \uD55C\uAD6D\uC740 ${pct(wide.r.count.\uD55C\uAD6D, n.\uD55C\uAD6D)}, \uC911\uAD6D\uC740 ${pct(wide.r.count.\uC911\uAD6D, n.\uC911\uAD6D)}\uC600\uB2E4.`);
  const none = t.rows.find((r2) => r2.name === NONE);
  if (none && (none.count.\uD55C\uAD6D || none.count.\uC911\uAD6D)) out.push(`\uC774 \uB0B4\uC6A9\uC744 \uC5B8\uAE09\uD558\uC9C0 \uC54A\uC740 \uD6C4\uAE30\uB294 \uD55C\uAD6D ${none.count.\uD55C\uAD6D}\uAC74(${pct(none.count.\uD55C\uAD6D, n.\uD55C\uAD6D)}), \uC911\uAD6D ${none.count.\uC911\uAD6D}\uAC74(${pct(none.count.\uC911\uAD6D, n.\uC911\uAD6D)})\uC774\uC5C8\uB2E4.`);
  return out.join(" ");
}
function quoteScore(text) {
  const len = Array.from(text).length;
  const han = !/[가-힣]/.test(text);
  let s = len >= (han ? 10 : 18) && len <= (han ? 45 : 75) ? 5 : len >= 8 && len <= 110 ? 1 : -9;
  if (/[요다죠음][.!~]*$|[。！]$/.test(text)) s += 2;
  if (/[ㅋㅎㅠㅜ♡*#@❌]|[.!?~]{2,}|\s{2,}|약빨|공황|항불안|처방|우울/.test(text)) s -= 4;
  return s;
}
var REVIEW_HEAD = "### \uC18C\uBE44\uC790 \uD6C4\uAE30\uB85C \uBCF8";
function reviewKeyOf(title) {
  if (/구매\s*동기|선택\s*기준/.test(title)) return "motive";
  if (/정보\s*탐색|신뢰/.test(title)) return "info";
  if (/이용\s*경험|소비자\s*평가|사용\s*경험/.test(title)) return "experience";
  if (/가치\s*지향|웰니스\s*가치/.test(title)) return "values";
  return null;
}
function reviewSections(items) {
  const ok = items.filter(countable).filter((r2) => r2.country);
  const by = (c) => ok.filter((r2) => r2.country === c);
  const n = { \uD55C\uAD6D: by("\uD55C\uAD6D").length, \uC911\uAD6D: by("\uC911\uAD6D").length };
  const platforms = Object.fromEntries(COUNTRY2.map((c) => [c, [...new Set(by(c).map((r2) => r2.platform).filter(Boolean))].join("\xB7") || "\uC628\uB77C\uC778 \uC1FC\uD551\uBAB0"]));
  const groups = [];
  let token = 0;
  const table = (caption, head, names, of, note2 = "") => ({
    caption,
    head,
    note: note2,
    rows: [...names, NONE].map((name) => ({ name, count: { \uD55C\uAD6D: by("\uD55C\uAD6D").filter((r2) => of(r2) === name).length, \uC911\uAD6D: by("\uC911\uAD6D").filter((r2) => of(r2) === name).length } })).filter((r2) => r2.count.\uD55C\uAD6D || r2.count.\uC911\uAD6D)
  });
  const dim = (key, caption, head) => {
    const of = (r2) => groupOf(key, r2.coding[key].label);
    const names = [...new Set(RULES[key].map(([, g]) => g)), "\uADF8 \uBC16"];
    for (const g of names) {
      const labels = [...new Set(ok.filter((r2) => of(r2) === g).map((r2) => r2.coding[key].label.trim()))];
      if (labels.length) groups.push({ dimension: head, group: g, labels });
    }
    return table(caption, head, names, of);
  };
  const used = /* @__PURE__ */ new Set();
  const voices = (pick, quoteOf, t) => {
    const footnotes = [];
    const quotes = [];
    const text = [];
    for (const c of COUNTRY2) {
      const order = t.rows.filter((r2) => r2.name !== NONE && r2.name !== "\uADF8 \uBC16").sort((a, b2) => b2.count[c] - a.count[c]);
      const best = order.slice(0, 2).flatMap((g, rank) => by(c).filter((r2) => pick(r2) === g.name && quoteOf(r2) && !used.has(r2.id)).map((r2) => ({ r: r2, quote: quoteOf(r2).replace(/\s+/g, " ").trim(), score: quoteScore(quoteOf(r2).trim()) - rank * 3 }))).sort((a, b2) => b2.score - a.score)[0];
      if (!best || best.score < 0) continue;
      used.add(best.r.id);
      const id = newFootnoteId();
      const chinese = !/[가-힣]/.test(best.quote);
      const where = `${best.r.platform || platforms[c]}${best.r.productType ? `, ${best.r.productType.replace(/\(.*$/, "").trim()} \uC81C\uD488` : ""}${best.r.no ? `, \uD6C4\uAE30 \uBC88\uD638 ${c} ${best.r.no}` : ""}`;
      footnotes.push({ id, text: `${REVIEW_NOTE} \u201C${best.quote.replace(/[\[\]]/g, "")}\u201D (${where})`.slice(0, 1500), sourceId: null });
      const lead = `${c === "\uD55C\uAD6D" ? "\uD55C\uAD6D\uC758" : text.length ? "\uBC18\uBA74 \uC911\uAD6D\uC758" : "\uC911\uAD6D\uC758"} \uD55C \uAD6C\uB9E4\uC790\uB294`.replace("\uBC18\uBA74 ", "");
      if (chinese) {
        const tok = `\u27E6Q${++token}\u27E7`;
        quotes.push({ token: tok, quote: best.quote, translation: best.r.translation ?? "", sentence: `${lead} \u201C{ko}\u201D\uB77C\uACE0 \uC801\uC5C8\uB2E4.[^${id}]` });
        text.push(tok);
      } else text.push(`${lead} \u201C${best.quote.replace(/[.\s]+$/, "")}\u201D\uB77C\uACE0 \uC801\uC5C8\uB2E4.[^${id}]`);
    }
    return { footnotes, quotes, text: text.join(" ") };
  };
  const total = n.\uD55C\uAD6D + n.\uC911\uAD6D;
  const base = `${platforms.\uD55C\uAD6D} \uD6C4\uAE30 ${n.\uD55C\uAD6D}\uAC74\uACFC ${platforms.\uC911\uAD6D} \uD6C4\uAE30 ${n.\uC911\uAD6D}\uAC74`;
  const note = `\u203B \uC5F0\uAD6C\uC790\uAC00 \uBD84\uB958\uB97C \uD655\uC815\uD55C \uD6C4\uAE30 ${total}\uAC74(\uD55C\uAD6D ${n.\uD55C\uAD6D}\uAC74, \uC911\uAD6D ${n.\uC911\uAD6D}\uAC74) \uAE30\uC900\uC774\uB2E4. \uBE44\uC728\uC740 \uB098\uB77C\uBCC4 \uD6C4\uAE30 \uC218\uC5D0 \uB300\uD55C \uAC83\uC774\uB2E4.`;
  const sections = [];
  if (!n.\uD55C\uAD6D || !n.\uC911\uAD6D) return { sections, groups, n, platforms };
  const motive = dim("motive", "\uD55C\xB7\uC911 \uC18C\uBE44\uC790 \uD6C4\uAE30\uC5D0 \uB098\uD0C0\uB09C \uAD6C\uB9E4 \uB3D9\uAE30", "\uAD6C\uB9E4 \uB3D9\uAE30");
  const criteria = dim("criteria", "\uD55C\xB7\uC911 \uC18C\uBE44\uC790 \uD6C4\uAE30\uC5D0 \uB098\uD0C0\uB09C \uC81C\uD488 \uC120\uD0DD \uAE30\uC900", "\uC120\uD0DD \uAE30\uC900");
  let v = voices((r2) => groupOf("motive", r2.coding.motive.label), (r2) => r2.coding.motive.quote, motive);
  sections.push({
    key: "motive",
    title: "\uAD6C\uB9E4 \uB3D9\uAE30\uC640 \uC120\uD0DD \uAE30\uC900",
    blocks: [
      `\uBB38\uD5CC\uC5D0\uC11C \uC0B4\uD3B4\uBCF8 \uAD6C\uB9E4 \uB3D9\uAE30\uC640 \uC120\uD0DD \uAE30\uC900\uC774 \uC2E4\uC81C \uC18C\uBE44\uC790\uC758 \uAE00\uC5D0\uC11C\uB3C4 \uB098\uD0C0\uB098\uB294\uC9C0 \uD655\uC778\uD558\uAE30 \uC704\uD574 ${base}\uC744 \uBD84\uC11D\uD558\uC600\uB2E4. \uD6C4\uAE30\uB9C8\uB2E4 \uC801\uD78C \uD45C\uD604\uC740 \uC11C\uB85C \uB2EC\uB77C \uB73B\uC774 \uBE44\uC2B7\uD55C \uAC83\uB07C\uB9AC \uBB36\uC5B4 \uC9D1\uACC4\uD558\uC600\uB2E4.`,
      markdown(motive, n),
      note,
      `${describe(motive, n, "\uAD6C\uB9E4 \uB3D9\uAE30")} ${v.text}`.trim(),
      markdown(criteria, n),
      `${describe(criteria, n, "\uC81C\uD488 \uC120\uD0DD \uAE30\uC900")} \uB2E4\uB9CC \uC774 \uACB0\uACFC\uB294 \uB450 \uD50C\uB7AB\uD3FC\uC5D0\uC11C \uBAA8\uC740 \uC801\uC740 \uC218\uC758 \uD6C4\uAE30\uC5D0\uC11C \uB098\uC628 \uAC83\uC774\uBBC0\uB85C, \uB450 \uB098\uB77C \uC18C\uBE44\uC790 \uC804\uCCB4\uC758 \uBE44\uC728\uC774 \uC544\uB2C8\uB77C \uD6C4\uAE30\uC5D0 \uB4DC\uB7EC\uB09C \uACBD\uD5A5\uC73C\uB85C \uC77D\uC5B4\uC57C \uD55C\uB2E4.`
    ],
    footnotes: v.footnotes,
    quotes: v.quotes
  });
  const info = dim("info", "\uD55C\xB7\uC911 \uC18C\uBE44\uC790 \uD6C4\uAE30\uC5D0 \uB098\uD0C0\uB09C \uC815\uBCF4 \uD0D0\uC0C9\uACFC \uC2E0\uB8B0 \uADFC\uAC70", "\uC815\uBCF4 \uD0D0\uC0C9\xB7\uC2E0\uB8B0 \uADFC\uAC70");
  v = voices((r2) => groupOf("info", r2.coding.info.label), (r2) => r2.coding.info.quote, info);
  sections.push({
    key: "info",
    title: "\uC815\uBCF4 \uD0D0\uC0C9\uACFC \uC2E0\uB8B0 \uADFC\uAC70",
    blocks: [`${base}\uC5D0\uC11C \uC18C\uBE44\uC790\uAC00 \uC81C\uD488 \uC815\uBCF4\uB97C \uC5B4\uB514\uC5D0\uC11C \uC5BB\uACE0 \uBB34\uC5C7\uC744 \uBBFF\uB294\uB2E4\uACE0 \uC801\uC5C8\uB294\uC9C0\uB97C \uC9D1\uACC4\uD558\uC600\uB2E4.`, markdown(info, n), note, `${describe(info, n, "\uC815\uBCF4 \uD0D0\uC0C9\uACFC \uC2E0\uB8B0\uC758 \uADFC\uAC70")} ${v.text}`.trim()],
    footnotes: v.footnotes,
    quotes: v.quotes
  });
  const mood = table("\uD55C\xB7\uC911 \uC18C\uBE44\uC790 \uD6C4\uAE30\uC5D0 \uB098\uD0C0\uB09C \uC774\uC6A9 \uD3C9\uAC00", "\uC774\uC6A9 \uD3C9\uAC00", ["\uB9CC\uC871", "\uBD88\uB9CC\uC871", "\uD63C\uD569"], (r2) => r2.coding.experience.sentiment || NONE);
  const felt = dim("experience", "\uD55C\xB7\uC911 \uC18C\uBE44\uC790 \uD6C4\uAE30\uC5D0 \uB098\uD0C0\uB09C \uC774\uC6A9 \uACBD\uD5D8\uC758 \uB0B4\uC6A9", "\uC774\uC6A9 \uACBD\uD5D8");
  v = voices((r2) => groupOf("experience", r2.coding.experience.label), (r2) => r2.coding.experience.quote, felt);
  sections.push({
    key: "experience",
    title: "\uC774\uC6A9 \uACBD\uD5D8\uACFC \uD3C9\uAC00",
    blocks: [
      `\uC81C\uD488\uC744 \uC368 \uBCF8 \uB4A4\uC758 \uD3C9\uAC00\uB294 ${base}\uC5D0\uC11C \uB9CC\uC871 \uC5EC\uBD80\uC640 \uACBD\uD5D8\uC758 \uB0B4\uC6A9\uC73C\uB85C \uB098\uB204\uC5B4 \uC9D1\uACC4\uD558\uC600\uB2E4.`,
      markdown(mood, n),
      `${note} \uB9CC\uC871\uACFC \uBD88\uB9CC\uC871\uC774 \uD568\uAED8 \uB098\uD0C0\uB09C \uD6C4\uAE30\uB294 \u2018\uD63C\uD569\u2019\uC73C\uB85C \uBD84\uB958\uD558\uC600\uB2E4.`,
      describe(mood, n, "\uC774\uC6A9 \uD3C9\uAC00"),
      markdown(felt, n),
      `${describe(felt, n, "\uC774\uC6A9 \uACBD\uD5D8\uC758 \uB0B4\uC6A9")} ${v.text}`.trim()
    ],
    footnotes: v.footnotes,
    quotes: v.quotes
  });
  const areas = { caption: "\uD55C\xB7\uC911 \uC18C\uBE44\uC790 \uD6C4\uAE30\uC5D0 \uB098\uD0C0\uB09C \uC6F0\uB2C8\uC2A4 \uAC00\uCE58\uC9C0\uD5A5", head: "\uAC00\uCE58\uC9C0\uD5A5 \uC601\uC5ED", note: "", multi: true, rows: summarize(ok).areas.map((a) => ({ name: a.area, count: a.count })) };
  const topArea = (c) => [...areas.rows].sort((a, b2) => b2.count[c] - a.count[c])[0].name;
  v = voices(
    (r2) => r2.coding.values.some((x) => x.area === topArea(r2.country)) ? topArea(r2.country) : "",
    (r2) => r2.coding.values.find((x) => x.area === topArea(r2.country))?.quote ?? "",
    areas
  );
  sections.push({
    key: "values",
    title: "\uC6F0\uB2C8\uC2A4 \uAC00\uCE58\uC9C0\uD5A5",
    blocks: [
      `${base}\uC5D0 \uB4DC\uB7EC\uB09C \uAC00\uCE58\uC9C0\uD5A5\uC744 \uAC74\uAC15\uAD00\uB9AC, \uC548\uC804\uC131, \uAE30\uB2A5\uC131, \uC2E0\uB8B0, \uD3B8\uC758\uC131, \uC0B6\uC758 \uC9C8\uC758 \uC5EC\uC12F \uC601\uC5ED\uC73C\uB85C \uB098\uB204\uC5B4 \uC9D1\uACC4\uD558\uC600\uB2E4.`,
      markdown(areas, n),
      `${note} \uD55C \uD6C4\uAE30\uC5D0 \uC5EC\uB7EC \uAC00\uCE58\uC9C0\uD5A5\uC774 \uD568\uAED8 \uB098\uD0C0\uB0A0 \uC218 \uC788\uC5B4 \uBE44\uC728\uC758 \uD569\uC740 100%\uB97C \uB118\uC744 \uC218 \uC788\uB2E4.`,
      `${describe(areas, n, "\uC6F0\uB2C8\uC2A4 \uAC00\uCE58\uC9C0\uD5A5")} ${v.text}`.trim()
    ],
    footnotes: v.footnotes,
    quotes: v.quotes
  });
  return { sections, groups, n, platforms };
}

// lib/cite-fix.ts
var ROMAN = "\u2160\u2161\u2162\u2163\u2164\u2165\u2166\u2167\u2168\u2169";
var arabicChapters = (t) => t.replace(new RegExp(`\uC81C?\\s?([${ROMAN}])\\s*\uC7A5`, "g"), (all, r2) => `${/^\s/.test(all) ? " " : ""}${ROMAN.indexOf(r2) + 1}\uC7A5`);

// lib/final-tidy.ts
var toBlocks = (body) => body.split(/\n\s*\n|\n(?=#{1,3}\s)/).map((b2) => b2.trim()).filter(Boolean);
var fromBlocks = (blocks) => blocks.map((b2) => b2.trim()).filter(Boolean).join("\n\n");
var levelOf = (b2) => b2.includes("\n") ? 0 : b2.match(/^(#{1,3})\s+\S/)?.[1].length ?? 0;
var isProse = (b2) => !!b2.trim() && !levelOf(b2) && !/^[|<※⟦]/.test(b2.trim());
function places(blocks) {
  let chapter = 0;
  let top = "";
  let section = "";
  let head = "";
  return blocks.map((b2) => {
    const l = levelOf(b2);
    if (l) head = b2.replace(/^#+\s+/, "").trim();
    if (l === 1) {
      chapter++;
      top = head;
      section = "";
    }
    if (l === 2) section = head;
    return { chapter, top, section, head, level: l };
  });
}
function plainForm(blocks) {
  return blocks.map((b2) => {
    const l = levelOf(b2);
    return l ? `${"#".repeat(l)} ${stripNumber(b2)}` : arabicChapters(b2);
  });
}
var isAdopted = (s) => s.classification?.decision?.status === "adopted";
var GRADE = ["", "\uC5F0\uAD6C\uC640 \uAC70\uC758 \uAD00\uB828\uC774 \uC5C6\uB294", "\uBC30\uACBD\uC744 \uC54C\uB824 \uC8FC\uB294 \uC815\uB3C4\uC758", "\uC5F0\uAD6C\uC640 \uBD80\uBD84\uC801\uC73C\uB85C \uAD00\uB828\uB41C", "\uC5F0\uAD6C\uC640 \uC9C1\uC811 \uAD00\uB828\uB41C", "\uC5F0\uAD6C \uC9C8\uBB38\uC5D0 \uBC14\uB85C \uB2F5\uD558\uB294"];
function materialBlocks(projectId, all, cited) {
  const own = all.filter((s) => s.projectId === projectId);
  const list = own.length ? own : all;
  const adopted = list.filter(isAdopted);
  if (!list.length) return [];
  const zh = (s) => regionOf(s) === "\uC911\uAD6D";
  const cells = (pick) => [list, adopted].flatMap((set) => {
    const hit = set.filter(pick);
    return [hit.filter((s) => !zh(s)).length, hit.filter(zh).length, hit.length];
  });
  const types = [...new Set(list.map((s) => materialTypeOf(s) ?? "\uC720\uD615 \uBBF8\uD655\uC778"))].map((t) => ({ t, row: cells((s) => (materialTypeOf(s) ?? "\uC720\uD615 \uBBF8\uD655\uC778") === t) })).sort((a, b2) => b2.row[2] - a.row[2]);
  const grades = [5, 4, 3, 2, 1].map((g) => ({ g, row: cells((s) => s.classification?.relevance === g) })).filter((x) => x.row[2]);
  const line = (name, row) => `| ${name} | ${row.join(" | ")} |`;
  const days = list.map((s) => s.createdAt?.slice(0, 10)).filter(Boolean).sort();
  const day = (d) => `${Number(d.slice(0, 4))}\uB144 ${Number(d.slice(5, 7))}\uC6D4 ${Number(d.slice(8, 10))}\uC77C`;
  return [
    "### \uC790\uB8CC \uC218\uC9D1 \uACFC\uC815",
    `\uBCF8 \uC5F0\uAD6C\uB294 \uBB38\uD5CC \uC790\uB8CC\uC640 \uC18C\uBE44\uC790 \uD6C4\uAE30\uB97C \uD568\uAED8 \uC0AC\uC6A9\uD558\uC600\uB2E4. \uBB38\uD5CC \uC790\uB8CC\uB294 \uC774\uB860\uC801 \uADFC\uAC70\uAC00 \uB418\uB294 \uD559\uC220\uC9C0\uB17C\uBB38\uACFC \uD559\uC704\uB17C\uBB38, \uC2DC\uC7A5 \uB3D9\uD5A5\uC744 \uBCF4\uC5EC \uC8FC\uB294 \uBCF4\uACE0\uC11C\uC640 \uC2E0\uBB38\uAE30\uC0AC, \uC6F9\uC790\uB8CC \uB4F1\uC73C\uB85C \uC774\uB8E8\uC5B4\uC9C4\uB2E4.${days.length ? ` \uC790\uB8CC\uB294 ${day(days[0])}\uBD80\uD130 ${day(days.at(-1))}\uAE4C\uC9C0 \uD558\uB098\uC758 \uBAA9\uB85D\uC73C\uB85C \uC815\uB9AC\uD558\uC600\uB2E4.` : ""} \uD559\uC220 \uB17C\uBB38\uB9CC\uC73C\uB85C\uB294 \uBE60\uB974\uAC8C \uBC14\uB00C\uB294 \uC218\uBA74 \uAC74\uAC15\uC2DD\uD488 \uC2DC\uC7A5\uACFC \uC18C\uBE44\uC790\uC758 \uC2E4\uC81C \uD45C\uD604\uC744 \uCDA9\uBD84\uD788 \uC0B4\uD53C\uAE30 \uC5B4\uB824\uC6B0\uBBC0\uB85C, \uB17C\uBB38\uACFC \uD568\uAED8 \uD604\uC7A5\uC758 \uD750\uB984\uC744 \uBCF4\uC5EC \uC8FC\uB294 \uC790\uB8CC\uB3C4 \uBAA8\uC558\uB2E4.`,
    `\uC218\uC9D1\uD55C \uC790\uB8CC\uC640 \uCD5C\uC885 \uCC44\uD0DD\uD55C \uC790\uB8CC\uC758 \uAD6C\uC131\uC740 \uB2E4\uC74C \uD45C\uC640 \uAC19\uB2E4. \uAD6D\uAC00 \uAD6C\uBD84\uC740 \uC790\uB8CC\uAC00 \uB2E4\uB8E8\uB294 \uB098\uB77C\uAC00 \uC544\uB2C8\uB77C \uC790\uB8CC\uAC00 \uB098\uC628 \uACF3\uC744 \uAE30\uC900\uC73C\uB85C \uD558\uC600\uB2E4.`,
    [
      "<\uD45C> \uBB38\uD5CC \uC790\uB8CC\uC758 \uC218\uC9D1\uACFC \uCC44\uD0DD \uD604\uD669 (\uB2E8\uC704: \uAC1C)",
      "| \uAD6C\uBD84 | \uC804\uCCB4 \uD55C\uAD6D | \uC804\uCCB4 \uC911\uAD6D | \uC804\uCCB4 \uACC4 | \uCC44\uD0DD \uD55C\uAD6D | \uCC44\uD0DD \uC911\uAD6D | \uCC44\uD0DD \uACC4 |",
      "| --- | --- | --- | --- | --- | --- | --- |",
      ...types.map((x) => line(x.t, x.row)),
      line("\uD569\uACC4", cells(() => true)),
      ...grades.map((x) => line(`\uAD00\uB828\uB3C4 ${x.g}\uB4F1\uAE09`, x.row))
    ].join("\n"),
    "### \uC790\uB8CC \uBD84\uB958\uC640 \uCC44\uD0DD \uC808\uCC28",
    `\uC790\uB8CC\uC758 \uBD84\uB958\uB294 \uB450 \uB2E8\uACC4\uB85C \uC9C4\uD589\uD558\uC600\uB2E4. \uBA3C\uC800 \uC778\uACF5\uC9C0\uB2A5(AI) \uB3C4\uAD6C\uAC00 \uC790\uB8CC\uC758 \uC81C\uBAA9\uACFC \uBCF8\uBB38 \uC55E\uBD80\uBD84\uC744 \uC5F0\uAD6C \uBAA9\uC801, \uD575\uC2EC \uD0A4\uC6CC\uB4DC, \uC5F0\uAD6C \uBB38\uC81C, \uBAA9\uCC28\uC5D0 \uBE44\uCD94\uC5B4 \uAD00\uB828\uB3C4\uC640 \uAD00\uB828 \uD56D\uBAA9\uC744 \uC81C\uC548\uD558\uC600\uB2E4. \uAD00\uB828\uB3C4\uB294 \uB2E4\uC12F \uB4F1\uAE09\uC73C\uB85C \uB098\uB204\uC5C8\uC73C\uBA70, ${[5, 4, 3, 2, 1].map((g) => `${g}\uB4F1\uAE09\uC740 ${GRADE[g]}`).join(", ")} \uC790\uB8CC\uB97C \uB73B\uD55C\uB2E4. \uB2E4\uC74C\uC73C\uB85C \uC5F0\uAD6C\uC790\uAC00 \uC774 \uC81C\uC548\uC744 \uCC38\uACE0\uD558\uC5EC \uC790\uB8CC\uB9C8\uB2E4 \uCC44\uD0DD \uC5EC\uBD80\uB97C \uC9C1\uC811 \uACB0\uC815\uD558\uC600\uB2E4.`,
    `\uBCF8 \uC5F0\uAD6C\uC758 \uB17C\uC758\uB294 \uC5F0\uAD6C\uC790\uAC00 \uCC44\uD0DD\uD55C \uC790\uB8CC\uB97C \uADFC\uAC70\uB85C \uD558\uC600\uB2E4.${all.every((s) => !cited.has(s.id) || isAdopted(s)) ? " \uCC44\uD0DD\uD558\uC9C0 \uC54A\uC740 \uC790\uB8CC\uB294 \uC778\uC6A9\uD558\uC9C0 \uC54A\uC558\uB2E4." : ""} \uCC44\uD0DD\uD55C \uC790\uB8CC\uB294 \uC774\uB860\uC801 \uBC30\uACBD\uC758 \uAC80\uD1A0\uC640 \uBD84\uC11D \uACB0\uACFC\uC758 \uD574\uC11D\uC5D0 \uC0AC\uC6A9\uD558\uC600\uB2E4. \uB2E4\uB9CC \uD55C\uAD6D\uC5D0\uC11C \uB098\uC628 \uC790\uB8CC\uC640 \uC911\uAD6D\uC5D0\uC11C \uB098\uC628 \uC790\uB8CC\uC758 \uC218\uAC00 \uAC19\uC9C0 \uC54A\uC73C\uBBC0\uB85C, \uB450 \uB098\uB77C\uB97C \uBE44\uAD50\uD560 \uB54C\uC5D0\uB294 \uC790\uB8CC\uC758 \uC591\uC774 \uC544\uB2C8\uB77C \uC790\uB8CC\uAC00 \uB9D0\uD558\uB294 \uB0B4\uC6A9\uC744 \uAE30\uC900\uC73C\uB85C \uC0BC\uC558\uB2E4.`
  ];
}
var METHOD = [
  {
    match: /제품|선정/,
    parts: [
      { key: "scope", heading: "\uBD84\uC11D \uB300\uC0C1\uC758 \uBC94\uC704", plan: "\uC18C\uBE44\uC790 \uD6C4\uAE30\uB97C \uBD84\uC11D \uB300\uC0C1\uC73C\uB85C \uC0BC\uC740 \uAE4C\uB2ED\uACFC \uB450 \uB098\uB77C\uC758 \uD6C4\uAE30\uB97C \uBAA8\uC740 \uD50C\uB7AB\uD3FC, \uD6C4\uAE30\uB97C \uACE0\uB978 \uB2E8\uC704" },
      { key: "product", heading: "\uC81C\uD488 \uC120\uC815 \uAE30\uC900\uACFC \uC81C\uD488 \uC720\uD615", plan: "\uC131\uBD84\uC5D0 \uB530\uB77C \uB098\uB208 \uC81C\uD488 \uC720\uD615\uACFC \uB450 \uB098\uB77C \uC81C\uD488 \uC720\uD615\uC744 \uACAC\uC904 \uC218 \uC788\uAC8C \uD55C \uAE30\uC900 (\uBC14\uB85C \uC544\uB798\uC5D0 \uC81C\uD488 \uC720\uD615\uBCC4 \uD6C4\uAE30 \uC218 \uD45C\uAC00 \uC788\uC74C)" }
    ]
  },
  {
    match: /항목|기준|코딩|내용\s*분석/,
    parts: [
      { key: "items", heading: "\uBD84\uC11D \uD56D\uBAA9\uC758 \uC124\uC815\uACFC \uBD84\uC11D \uB2E8\uC704", plan: "\uBD84\uC11D \uB2E8\uC704(\uD6C4\uAE30 1\uAC74)\uC640 \uBD84\uC11D \uD56D\uBAA9 \uB124 \uAC00\uC9C0, \uC6F0\uB2C8\uC2A4 \uAC00\uCE58\uC9C0\uD5A5\uC744 \uD56D\uBAA9\uC73C\uB85C \uB454 \uAE4C\uB2ED (\uBC14\uB85C \uC544\uB798\uC5D0 \uD56D\uBAA9\uBCC4 \uC815\uC758 \uD45C\uAC00 \uC788\uC74C)" },
      { key: "coding", heading: "\uCF54\uB529 \uAE30\uC900\uACFC \uBD84\uB958 \uADDC\uCE59", plan: "\uADFC\uAC70 \uBB38\uC7A5\uC774 \uC6D0\uBB38\uC5D0 \uC788\uC744 \uB54C\uB9CC \uBD84\uB958\uD558\uB294 \uADDC\uCE59, \uC5B8\uAE09\uC774 \uC5C6\uB294 \uACBD\uC6B0\uC640 \uC5EC\uB7EC \uAC00\uCE58\uAC00 \uD568\uAED8 \uB098\uD0C0\uB098\uB294 \uACBD\uC6B0, \uAD11\uACE0\uC131 \uD6C4\uAE30\uC758 \uCC98\uB9AC" }
    ]
  },
  {
    match: /절차|방법/,
    parts: [
      { key: "process", heading: "\uC790\uB8CC \uC815\uB9AC\uC640 \uCF54\uB529 \uC808\uCC28", plan: "\uD6C4\uAE30\uB97C \uC815\uB9AC\uD558\uACE0 \uBD84\uB958\uD558\uACE0 \uD655\uC815\uD55C \uC21C\uC11C" },
      { key: "compare", heading: "\uC9D1\uACC4\uC640 \uBE44\uAD50\xB7\uD574\uC11D \uC808\uCC28", plan: "\uB098\uB77C\uBCC4\uB85C \uC138\uACE0 \uACAC\uC8FC\uB294 \uBC29\uBC95, \uBB38\uD5CC \uC790\uB8CC\uC640 \uD568\uAED8 \uD574\uC11D\uD558\uB294 \uBC29\uBC95, \uD574\uC11D\uD560 \uB54C\uC758 \uC8FC\uC758\uC810" }
    ]
  }
];
function methodFacts(key, reviews) {
  const ok = reviews.filter(countable);
  const of = (c) => ok.filter((r2) => r2.country === c);
  const names = (c) => [...new Set(of(c).map((r2) => r2.platform).filter(Boolean))].join("\xB7");
  const types = (c) => [...new Set(of(c).map((r2) => r2.productType.replace(/\(.*$/, "").trim()).filter(Boolean))].join(", ");
  const [kr, cn] = ["\uD55C\uAD6D", "\uC911\uAD6D"].map((c) => types(c).split(", ").filter(Boolean));
  const common = kr.filter((t) => cn.includes(t));
  const alone = [...kr, ...cn].filter((t) => !common.includes(t));
  switch (key) {
    case "scope":
      return [
        "\uBCF8 \uC5F0\uAD6C\uC758 \uB0B4\uC6A9\uBD84\uC11D \uB300\uC0C1\uC740 \uC218\uBA74 \uAC74\uAC15\uC2DD\uD488\uC744 \uAD6C\uB9E4\uD558\uAC70\uB098 \uC0AC\uC6A9\uD55C \uC18C\uBE44\uC790\uAC00 \uC628\uB77C\uC778\uC5D0 \uC9C1\uC811 \uB0A8\uAE34 \uD6C4\uAE30\uC774\uB2E4.",
        `\uD55C\uAD6D \uD6C4\uAE30\uB294 ${names("\uD55C\uAD6D")}, \uC911\uAD6D \uD6C4\uAE30\uB294 ${names("\uC911\uAD6D")}\uC5D0\uC11C \uC218\uC9D1\uD558\uC600\uB2E4.`,
        `\uB098\uB77C\uB9C8\uB2E4 \uBE44\uC2B7\uD55C \uC218\uC758 \uD6C4\uAE30\uB97C \uBAA8\uC544 \uBAA8\uB450 ${reviews.length}\uAC74\uC744 \uC218\uC9D1\uD558\uC600\uACE0, \uC774 \uAC00\uC6B4\uB370 \uC5F0\uAD6C\uC790\uAC00 \uBD84\uB958\uB97C \uD655\uC815\uD55C ${ok.length}\uAC74(\uD55C\uAD6D ${of("\uD55C\uAD6D").length}\uAC74, \uC911\uAD6D ${of("\uC911\uAD6D").length}\uAC74)\uC744 \uBD84\uC11D\uC5D0 \uC0AC\uC6A9\uD558\uC600\uB2E4.`,
        "\uD6C4\uAE30\uB294 \uAD6C\uB9E4 \uB3D9\uAE30, \uC120\uD0DD \uAE30\uC900, \uC815\uBCF4 \uD0D0\uC0C9, \uC774\uC6A9 \uACBD\uD5D8\uC774 \uC18C\uBE44\uC790 \uC790\uC2E0\uC758 \uB9D0\uB85C \uB4DC\uB7EC\uB098\uB294 \uC790\uB8CC\uC774\uB2E4.",
        "\uD6C4\uAE30\uC5D0\uC11C \uC791\uC131\uC790\uC758 \uC544\uC774\uB514\uC640 \uBCC4\uBA85\uC740 \uC218\uC9D1\uD558\uC9C0 \uC54A\uC558\uB2E4.",
        ...names("\uD55C\uAD6D") === "\uCFE0\uD321" && names("\uC911\uAD6D") === "\uC0E4\uC624\uD6D9\uC218" ? ["\uCFE0\uD321\uC758 \uD6C4\uAE30\uB294 \uC81C\uD488\uC744 \uC0B0 \uC0AC\uB78C\uC774 \uC0C1\uD488 \uD654\uBA74\uC5D0 \uB0A8\uAE30\uB294 \uAE00\uC774\uACE0, \uC0E4\uC624\uD6D9\uC218\uC758 \uD6C4\uAE30\uB294 \uC774\uC6A9\uC790\uAC00 \uC790\uC720\uB86D\uAC8C \uC62C\uB9AC\uB294 \uAC8C\uC2DC\uBB3C\uC774\uB77C\uB294 \uC810\uC5D0\uC11C \uB450 \uC790\uB8CC\uC758 \uC131\uACA9\uC774 \uB2E4\uB974\uB2E4."] : []
      ];
    case "product":
      return [
        "\uC81C\uD488\uC740 \uC0C1\uD45C\uAC00 \uC544\uB2C8\uB77C \uC218\uBA74\uACFC \uAD00\uB828\uD558\uC5EC \uB0B4\uC138\uC6B0\uB294 \uC8FC\uB41C \uC131\uBD84\uC744 \uAE30\uC900\uC73C\uB85C \uC720\uD615\uC744 \uB098\uB204\uC5C8\uB2E4.",
        `\uD55C\uAD6D \uD6C4\uAE30\uC758 \uC81C\uD488 \uC720\uD615\uC740 ${types("\uD55C\uAD6D")}\uC774\uACE0, \uC911\uAD6D \uD6C4\uAE30\uC758 \uC81C\uD488 \uC720\uD615\uC740 ${types("\uC911\uAD6D")}\uC774\uB2E4.`,
        ...common.length ? [`${common.join("\xB7")} \uC81C\uD488\uC740 \uB450 \uB098\uB77C \uD6C4\uAE30\uC5D0 \uBAA8\uB450 \uC788\uC5B4 \uAC19\uC740 \uC131\uBD84\uC5D0 \uB300\uD55C \uD3C9\uAC00\uB97C \uACAC\uC904 \uC218 \uC788\uB2E4.`] : [],
        ...alone.length ? [`\uBC18\uBA74 ${alone.join(", ")} \uC81C\uD488\uC740 \uD55C \uB098\uB77C\uC758 \uD6C4\uAE30\uC5D0\uB9CC \uC788\uC5B4, \uB450 \uB098\uB77C\uC5D0\uC11C \uC774\uC57C\uAE30\uB418\uB294 \uC81C\uD488\uC774 \uC11C\uB85C \uB2E4\uB974\uB2E4\uB294 \uC810\uB3C4 \uD568\uAED8 \uBCF4\uC5EC \uC900\uB2E4.`] : [],
        ...ok.some((r2) => /미표기/.test(r2.product)) ? ["\uD6C4\uAE30\uC5D0 \uC81C\uD488\uBA85\uC774 \uC801\uD600 \uC788\uC9C0 \uC54A\uC740 \uAC83\uC740 \uC131\uBD84 \uC720\uD615\uB9CC \uAE30\uB85D\uD558\uC600\uB2E4."] : [],
        "\uC81C\uD488 \uC720\uD615\uBCC4 \uD6C4\uAE30 \uC218\uB294 \uB2E4\uC74C \uD45C\uC640 \uAC19\uB2E4."
      ];
    case "items":
      return [
        "\uBD84\uC11D \uB2E8\uC704\uB294 \uC18C\uBE44\uC790 \uD6C4\uAE30 1\uAC74\uC774\uB2E4.",
        "\uBD84\uC11D \uD56D\uBAA9\uC740 \uAD6C\uB9E4 \uB3D9\uAE30, \uC81C\uD488 \uC120\uD0DD \uAE30\uC900, \uC815\uBCF4 \uD0D0\uC0C9\uACFC \uC2E0\uB8B0, \uC774\uC6A9 \uACBD\uD5D8\uACFC \uD3C9\uAC00\uC758 \uB124 \uAC00\uC9C0\uB85C \uC815\uD558\uC600\uC73C\uBA70, \uC774\uB294 \uC18C\uBE44\uC790\uAC00 \uC81C\uD488\uC744 \uC54C\uAC8C \uB418\uACE0 \uACE0\uB974\uACE0 \uC368 \uBCF8 \uB4A4 \uD3C9\uAC00\uD558\uB294 \uACFC\uC815\uC5D0 \uB300\uC751\uD55C\uB2E4.",
        "\uC774\uC640 \uBCC4\uB3C4\uB85C \uD6C4\uAE30\uC5D0 \uB4DC\uB7EC\uB09C \uC6F0\uB2C8\uC2A4 \uAC00\uCE58\uC9C0\uD5A5\uC744 \uAC74\uAC15\uAD00\uB9AC, \uC548\uC804\uC131, \uAE30\uB2A5\uC131, \uC2E0\uB8B0, \uD3B8\uC758\uC131, \uC0B6\uC758 \uC9C8\uC758 \uC5EC\uC12F \uC601\uC5ED\uC73C\uB85C \uB098\uB204\uC5B4 \uC0B4\uD3B4\uBCF4\uC558\uB2E4.",
        "\uD56D\uBAA9\uBCC4 \uC815\uC758\uB294 \uB2E4\uC74C \uD45C\uC640 \uAC19\uB2E4."
      ];
    case "coding":
      return [
        "\uAC01 \uD56D\uBAA9\uC740 \uADFC\uAC70\uAC00 \uB418\uB294 \uBB38\uC7A5\uC774 \uD6C4\uAE30 \uC6D0\uBB38\uC5D0 \uADF8\uB300\uB85C \uC788\uC744 \uB54C\uC5D0\uB9CC \uBD84\uB958\uD558\uC600\uACE0, \uC6D0\uBB38\uC5D0\uC11C \uADFC\uAC70\uB97C \uCC3E\uC744 \uC218 \uC5C6\uB294 \uBD84\uB958\uB294 \uC81C\uC678\uD558\uC600\uB2E4.",
        "\uD6C4\uAE30\uC5D0 \uC5B8\uAE09\uC774 \uC5C6\uB294 \uD56D\uBAA9\uC740 \uCD94\uCE21\uD558\uC5EC \uCC44\uC6B0\uC9C0 \uC54A\uACE0 \u2018\uC5B8\uAE09 \uC5C6\uC74C\u2019\uC73C\uB85C \uB450\uC5C8\uB2E4.",
        "\uB124 \uAC00\uC9C0 \uBD84\uC11D \uD56D\uBAA9\uC5D0\uB294 \uD6C4\uAE30\uB9C8\uB2E4 \uD558\uB098\uC758 \uBD84\uB958\uB97C \uBD99\uC600\uACE0, \uC6F0\uB2C8\uC2A4 \uAC00\uCE58\uC9C0\uD5A5\uC740 \uD55C \uD6C4\uAE30\uC5D0 \uC5EC\uB7EC \uC601\uC5ED\uC774 \uD568\uAED8 \uB098\uD0C0\uB0A0 \uC218 \uC788\uB3C4\uB85D \uD558\uC600\uB2E4.",
        "\uC774\uC6A9 \uD3C9\uAC00\uB294 \uB9CC\uC871, \uBD88\uB9CC\uC871, \uADF8\uB9AC\uACE0 \uB458\uC774 \uD568\uAED8 \uB098\uD0C0\uB098\uB294 \uD63C\uD569\uC73C\uB85C \uAD6C\uBD84\uD558\uC600\uB2E4.",
        "\uAD11\uACE0\uB098 \uD611\uCC2C\uC73C\uB85C \uD310\uB2E8\uB418\uB294 \uD6C4\uAE30\uB294 \uC9D1\uACC4\uC5D0\uC11C \uC81C\uC678\uD558\uB3C4\uB85D \uD558\uC600\uB2E4.",
        "\uD45C\uD604\uC774 \uC11C\uB85C \uB2E4\uB978 \uBD84\uB958\uB294 \uB73B\uC774 \uBE44\uC2B7\uD55C \uAC83\uB07C\uB9AC \uBB36\uC5B4 \uC9D1\uACC4\uD558\uC600\uB2E4."
      ];
    case "process":
      return [
        "\uCCAB\uC9F8, \uD6C4\uAE30\uB97C \uAD6D\uAC00, \uD50C\uB7AB\uD3FC, \uC81C\uD488\uBA85, \uC81C\uD488 \uC720\uD615, \uAC8C\uC2DC\uC77C, \uC6D0\uBB38\uC744 \uC801\uB294 \uAC19\uC740 \uC591\uC2DD\uC5D0 \uC815\uB9AC\uD558\uACE0, \uB0B4\uC6A9\uC774 \uAC19\uC740 \uD6C4\uAE30\uB294 \uD55C \uBC88\uB9CC \uB0A8\uACBC\uB2E4.",
        "\uB458\uC9F8, \uC778\uACF5\uC9C0\uB2A5(AI) \uB3C4\uAD6C\uAC00 \uD6C4\uAE30 \uC6D0\uBB38\uC744 \uC77D\uACE0 \uD56D\uBAA9\uBCC4 \uBD84\uB958\uC640 \uADFC\uAC70 \uBB38\uC7A5\uC744 1\uCC28\uB85C \uC81C\uC548\uD558\uC600\uC73C\uBA70, \uC911\uAD6D\uC5B4 \uD6C4\uAE30\uB294 \uD55C\uAD6D\uC5B4\uB85C \uC62E\uAE34 \uAE00\uC744 \uD568\uAED8 \uB9CC\uB4E4\uC5C8\uB2E4.",
        "\uC14B\uC9F8, \uC81C\uC548\uB41C \uADFC\uAC70 \uBB38\uC7A5\uC774 \uC6D0\uBB38\uC5D0 \uC2E4\uC81C\uB85C \uC788\uB294\uC9C0 \uB300\uC870\uD558\uC600\uB2E4.",
        "\uB137\uC9F8, \uC5F0\uAD6C\uC790\uAC00 \uC81C\uC548\uB41C \uBD84\uB958\uB97C \uD655\uC778\uD558\uC5EC \uCD5C\uC885 \uBD84\uB958\uB97C \uD655\uC815\uD558\uC600\uB2E4.",
        "\uCD5C\uC885 \uBD84\uB958\uC758 \uD310\uB2E8\uC740 \uC5F0\uAD6C\uC790\uAC00 \uD558\uC600\uACE0, \uC778\uACF5\uC9C0\uB2A5\uC758 \uC81C\uC548\uC740 \uCC38\uACE0\uB85C\uB9CC \uC0AC\uC6A9\uD558\uC600\uB2E4."
      ];
    case "compare":
      return [
        "\uD655\uC815\uD55C \uBD84\uB958\uB294 \uB098\uB77C\uBCC4\uB85C \uAC74\uC218\uB97C \uC138\uACE0, \uADF8 \uB098\uB77C \uD6C4\uAE30 \uC804\uCCB4\uC5D0\uC11C \uCC28\uC9C0\uD558\uB294 \uBE44\uC728\uB85C \uBC14\uAFB8\uC5B4 \uACAC\uC8FC\uC5C8\uB2E4.",
        "\uB450 \uB098\uB77C\uC758 \uD6C4\uAE30 \uC218\uAC00 \uB2E4\uB974\uBBC0\uB85C \uAC74\uC218\uBCF4\uB2E4 \uBE44\uC728\uC744 \uBE44\uAD50\uC758 \uAE30\uC900\uC73C\uB85C \uC0BC\uC558\uB2E4.",
        "\uBE44\uC728\uC758 \uCC28\uC774\uB294 \uB300\uD45C\uC801\uC778 \uD6C4\uAE30 \uBB38\uC7A5\uACFC \uD568\uAED8 \uC77D\uC5B4, \uC22B\uC790\uAC00 \uC5B4\uB5A4 \uACBD\uD5D8\uC5D0\uC11C \uB098\uC628 \uAC83\uC778\uC9C0 \uC0B4\uD3B4\uBCF4\uC558\uB2E4.",
        "\uADF8\uB2E4\uC74C \uD6C4\uAE30\uC5D0\uC11C \uB098\uD0C0\uB09C \uACBD\uD5A5\uC744 \uCC44\uD0DD\uD55C \uBB38\uD5CC\uC758 \uB17C\uC758\uC640 \uACAC\uC8FC\uC5B4 \uD574\uC11D\uD558\uC600\uB2E4.",
        "\uBD84\uC11D\uD55C \uD6C4\uAE30\uC758 \uC218\uAC00 \uC801\uACE0 \uD50C\uB7AB\uD3FC\uC774 \uB098\uB77C\uB9C8\uB2E4 \uD558\uB098\uC774\uBBC0\uB85C, \uD1B5\uACC4\uC801 \uAC80\uC815\uC740 \uD558\uC9C0 \uC54A\uC558\uC73C\uBA70 \uACB0\uACFC\uB97C \uB450 \uB098\uB77C \uC18C\uBE44\uC790 \uC804\uCCB4\uB85C \uB113\uD600 \uB9D0\uD558\uC9C0 \uC54A\uB294\uB2E4."
      ];
  }
}
function methodTable(key, reviews) {
  if (key === "product") {
    const ok = reviews.filter(countable);
    const rows = /* @__PURE__ */ new Map();
    for (const r2 of [...ok].sort((a, b2) => a.country === b2.country ? 0 : a.country === "\uD55C\uAD6D" ? -1 : 1)) {
      const k = `${r2.country} | ${r2.platform} | ${(r2.productType || "\uBBF8\uAE30\uC7AC").replace(/\|/g, "\xB7")}`;
      rows.set(k, (rows.get(k) ?? 0) + 1);
    }
    return ["<\uD45C> \uBD84\uC11D \uB300\uC0C1 \uD6C4\uAE30\uC758 \uC81C\uD488 \uC720\uD615", "| \uAD6D\uAC00 | \uD50C\uB7AB\uD3FC | \uC81C\uD488 \uC720\uD615(\uC131\uBD84) | \uD6C4\uAE30(\uAC74) |", "| --- | --- | --- | --- |", ...[...rows].map(([k, n]) => `| ${k} | ${n} |`), `| \uD569\uACC4 | - | - | ${ok.length} |`].join("\n");
  }
  if (key === "items")
    return [
      "<\uD45C> \uBD84\uC11D \uD56D\uBAA9\uACFC \uCF54\uB529 \uAE30\uC900",
      "| \uBD84\uC11D \uD56D\uBAA9 | \uCF54\uB529 \uAE30\uC900 |",
      "| --- | --- |",
      "| \uAD6C\uB9E4 \uB3D9\uAE30 | \uC81C\uD488\uC744 \uC0AC\uAC8C \uB41C \uAE4C\uB2ED (\uC218\uBA74 \uAC1C\uC120, \uC2A4\uD2B8\uB808\uC2A4 \uC644\uD654 \uB4F1) |",
      "| \uC120\uD0DD \uAE30\uC900 | \uC81C\uD488\uC744 \uACE0\uB97C \uB54C \uBCF8 \uAC83 (\uC131\uBD84, \uAC00\uACA9, \uB9DB, \uD6C4\uAE30 \uB4F1) |",
      "| \uC815\uBCF4 \uD0D0\uC0C9\xB7\uC2E0\uB8B0 | \uC815\uBCF4\uB97C \uC5BB\uC740 \uACF3\uACFC \uBBFF\uC740 \uADFC\uAC70 (\uD6C4\uAE30, \uCD94\uCC9C, \uC131\uBD84 \uD655\uC778 \uB4F1) |",
      "| \uC774\uC6A9 \uACBD\uD5D8\xB7\uD3C9\uAC00 | \uC368 \uBCF8 \uB4A4\uC758 \uACBD\uD5D8\uACFC \uB9CC\uC871\xB7\uBD88\uB9CC\uC871\xB7\uD63C\uD569 |",
      "| \uAC00\uCE58\uC9C0\uD5A5: \uAC74\uAC15\uAD00\uB9AC | \uC218\uBA74\uACFC \uCEE8\uB514\uC158\uC744 \uC2A4\uC2A4\uB85C \uAD00\uB9AC\uD558\uB824\uB294 \uC9C0\uD5A5 |",
      "| \uAC00\uCE58\uC9C0\uD5A5: \uC548\uC804\uC131 | \uBD80\uC791\uC6A9, \uC131\uBD84 \uC548\uC804, \uC758\uC874\uC5D0 \uB300\uD55C \uAC71\uC815\uACFC \uD655\uC778 |",
      "| \uAC00\uCE58\uC9C0\uD5A5: \uAE30\uB2A5\uC131 | \uD6A8\uACFC\xB7\uD6A8\uB2A5\xB7\uD568\uB7C9\uC5D0 \uB300\uD55C \uAE30\uB300\uC640 \uD3C9\uAC00 |",
      "| \uAC00\uCE58\uC9C0\uD5A5: \uC2E0\uB8B0 | \uBE0C\uB79C\uB4DC, \uC778\uC99D, \uC804\uBB38\uAC00, \uB2E4\uB978 \uC0AC\uB78C \uD6C4\uAE30\uC5D0 \uB300\uD55C \uBBFF\uC74C |",
      "| \uAC00\uCE58\uC9C0\uD5A5: \uD3B8\uC758\uC131 | \uBA39\uAE30 \uC26C\uC6C0, \uD734\uB300, \uAD6C\uB9E4\uC640 \uAC00\uACA9\uC758 \uC811\uADFC\uC131 |",
      "| \uAC00\uCE58\uC9C0\uD5A5: \uC0B6\uC758 \uC9C8 | \uD734\uC2DD, \uAE30\uBD84, \uC77C\uC0C1\uC758 \uB9CC\uC871\uC744 \uB192\uC774\uB824\uB294 \uC9C0\uD5A5 |"
    ].join("\n");
  return "";
}
var DANGLING = /^(?:(?:다만|또한|그러나|한편|반면|따라서|특히|나아가|동시에|그럼에도|실제로|이어서|예를 들어),?\s+)?(?:이들(?:은|의|이|에|에게)?\s|이는\s|이 (?!장|절|표|논문)[가-힣]{1,6}(?:은|는|이|가|을|를|의|에|에서|로|으로|와|과)?\s|같은 (?:연구|자료|글|조사|기사|논문|저자)|해당 |그(?:는|들은)\s|위 (?:후기|연구|결과|자료))/;
var STALE = /(?:사용 후|후기|평가|소비자|소비|제품|구매)[^.]{0,60}(?:확보되지 않|확보하지 못|비어 있|아직 충분하지 않|자료 보완|추가로 확보|수집되지 않)/;
function startTidy(input) {
  const notes = [];
  const footnotes = [...input.footnotes];
  const tasks = [];
  let blocks = plainForm(input.blocks);
  const noteOf = new Map(footnotes.map((f) => [f.id, f.sourceId]));
  const cited = new Set([...fromBlocks(blocks).matchAll(MARK_RE)].map((m) => noteOf.get(m[1])).filter((x) => !!x));
  let where = places(blocks);
  const method = where.find((p) => p.level === 1 && /연구\s*(의\s*)?(방법|설계)/.test(p.top))?.chapter;
  const hasReviews = input.reviews.some(countable);
  const filled = [];
  if (!method) notes.push("\u2018\uC5F0\uAD6C \uBC29\uBC95\u2019 \uC7A5\uC744 \uCC3E\uC9C0 \uBABB\uD574 3\uC7A5 \uC815\uB9AC\uB294 \uAC74\uB108\uB6F0\uC5C8\uC5B4\uC694.");
  else {
    const out = [];
    let skipping = false;
    let marks = 0;
    const done = /* @__PURE__ */ new Set();
    blocks.forEach((b2, i) => {
      const p = where[i];
      if (p.level === 1 || p.level === 2) skipping = false;
      if (skipping) {
        marks += [...b2.matchAll(MARK_RE)].length;
        return;
      }
      out.push(b2);
      if (p.chapter !== method || p.level !== 2) return;
      if (/자료\s*수집|연구\s*대상/.test(p.section) && !done.has("material")) {
        const fresh = materialBlocks(input.projectId, input.sources, cited);
        if (!fresh.length) return;
        done.add("material");
        out.push(...fresh);
        skipping = true;
        return;
      }
      const m = METHOD.find((x) => x.match.test(p.section) && !done.has(x.parts[0].key));
      if (!m || !hasReviews) return;
      done.add(m.parts[0].key);
      skipping = true;
      for (const part of m.parts) {
        const slot = `\u27E6M:${part.key}\u27E7`;
        out.push(`### ${part.heading}`, slot);
        filled.push({ at: slot, part });
        const t = methodTable(part.key, input.reviews);
        if (t) out.push(t);
      }
    });
    blocks = out;
    if (!hasReviews) notes.push("\uD655\uC815\uD55C \uC18C\uBE44\uC790 \uD6C4\uAE30\uAC00 \uC5C6\uC5B4 3.2~3.4\uC808\uACFC 4\uC7A5 \uD6C4\uAE30 \uBD84\uC11D\uC740 \uAC74\uB108\uB6F0\uC5C8\uC5B4\uC694.");
    if (marks) notes.push(`3\uC7A5\uC5D0\uC11C \uB2E4\uC2DC \uC4F4 \uBD80\uBD84\uC5D0 \uB2EC\uB824 \uC788\uB358 \uAC01\uC8FC ${marks}\uAC1C\uB294 \uAC01\uC8FC \uBAA9\uB85D\uC5D0 \uADF8\uB300\uB85C \uC788\uC5B4\uC694 (\uBCF8\uBB38 \uD45C\uC2DC\uB9CC \uBE60\uC9D0).`);
  }
  where = places(blocks);
  const drop = /* @__PURE__ */ new Set();
  let inside = false;
  blocks.forEach((b2, i) => {
    if (where[i].level) inside = b2.startsWith(REVIEW_HEAD);
    if (inside) drop.add(i);
  });
  blocks = blocks.filter((_, i) => !drop.has(i));
  where = places(blocks);
  const quotes = [];
  const put = /* @__PURE__ */ new Set();
  const next = [];
  const close = (section, chapter) => {
    const key = chapter === 4 && section ? reviewKeyOf(section) : null;
    const found = key && !put.has(key) ? input.review.find((r2) => r2.key === key) : void 0;
    if (!found) return;
    put.add(found.key);
    next.push(`${REVIEW_HEAD} ${found.title}`, ...found.blocks);
    footnotes.push(...found.footnotes);
    quotes.push(...found.quotes);
  };
  blocks.forEach((b2, i) => {
    if (i && (where[i].level === 1 || where[i].level === 2)) close(where[i - 1].section, where[i - 1].chapter);
    next.push(b2);
  });
  if (blocks.length) close(where.at(-1).section, where.at(-1).chapter);
  blocks = next;
  for (const r2 of input.review) if (!put.has(r2.key)) notes.push(`4\uC7A5\uC5D0\uC11C \u2018${r2.title}\u2019\uC5D0 \uB9DE\uB294 \uC808\uC744 \uCC3E\uC9C0 \uBABB\uD574 \uD6C4\uAE30 \uD45C\uB97C \uB123\uC9C0 \uBABB\uD588\uC5B4\uC694.`);
  if (quotes.length) tasks.push({ kind: "quotes", id: "quotes", label: "\uB300\uD45C \uD6C4\uAE30 \uBC88\uC5ED", quotes });
  for (const f of filled)
    tasks.push({ kind: "method", id: `method-${f.part.key}`, label: `3\uC7A5 \u2018${f.part.heading}\u2019 \uB2E4\uC2DC \uC4F0\uAE30`, at: blocks.indexOf(f.at), part: f.part.key, fallback: methodFacts(f.part.key, input.reviews).join(" ") });
  where = places(blocks);
  const source = new Map(footnotes.map((f) => [f.id, f.sourceId]));
  const own = /* @__PURE__ */ new Set();
  let review = false;
  blocks.forEach((b2, i) => {
    if (where[i].level) review = b2.startsWith(REVIEW_HEAD);
    if (review) own.add(i);
  });
  blocks.forEach((b2, i) => {
    if (!isProse(b2) || own.has(i)) return;
    const sentences = splitSentences(b2);
    const flagged = sentences.flatMap((s, n) => s.text.includes(NEED) || put.size && where[i].chapter >= 4 && STALE.test(s.text) ? [n] : []);
    const subject = DANGLING.test(b2);
    if (!flagged.length && !subject) return;
    const before = blocks.slice(0, i).findLastIndex((x) => isProse(x));
    const joined = before >= 0 && where[before].head === where[i].head && where[before].chapter === where[i].chapter;
    tasks.push({
      kind: "para",
      id: `para-${i}`,
      label: `${where[i].chapter}\uC7A5 \u2018${where[i].head.slice(0, 24)}\u2019`,
      at: i,
      section: [where[i].top, where[i].section, where[i].head].filter((t, k, all) => t && all.indexOf(t) === k).join(" > "),
      prev: joined ? blocks[before].slice(-900) : "",
      text: b2,
      sourceIds: [...new Set([...b2.matchAll(MARK_RE)].map((m) => source.get(m[1])).filter((x) => !!x))].slice(0, 6),
      subject,
      flagged
    });
  });
  return { blocks, footnotes, tasks, notes };
}
var HEDGED = /보인다|보일 수|가능성|추정|짐작|볼 수 있|할 수 있|수도 있|시사|듯하다|것으로 (?:이해|해석|풀이|생각)|필요가? 있|여지가|해야 한다|되어야 한다|한계|과제|볼 수 없|경향을 보|가능하다|필요하다/;
function soften(sentence) {
  const marks = [...sentence.matchAll(MARK_RE)].map((m) => m[0]).join("");
  const t = dropNeed(sentence.replace(MARK_RE, "")).trim();
  if (HEDGED.test(t) || /^(?:이에 |따라서 )?본 (?:장|절|연구|논문)(?:은|는|의|에서|이|가)/.test(t)) return t + marks;
  const rules = [
    [/하였다\.$|했다\.$/, "\uD55C \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/되었다\.$|됐다\.$/, "\uB41C \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/이었다\.$|였다\.$/, "\uC778 \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/이다\.$/, "\uC778 \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/있다\.$/, "\uC788\uB294 \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/없다\.$/, "\uC5C6\uB294 \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/않는다\.$|않다\.$/, "\uC54A\uB294 \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/한다\.$/, "\uD558\uB294 \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/된다\.$/, "\uB418\uB294 \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/진다\.$/, "\uC9C0\uB294 \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/인다\.$/, "\uC774\uB294 \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/난다\.$/, "\uB098\uB294 \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/는다\.$/, "\uB294 \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/크다\.$/, "\uD070 \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/높다\.$/, "\uB192\uC740 \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."],
    [/낮다\.$/, "\uB0AE\uC740 \uAC83\uC73C\uB85C \uBCF4\uC778\uB2E4."]
  ];
  const hit = rules.find(([re]) => re.test(t));
  return (hit ? t.replace(hit[0], hit[1]) : t) + marks;
}
function softenBlock(block, section) {
  if (!block.includes(NEED)) return { text: block, gaps: [] };
  if (!isProse(block)) return { text: dropNeed(block), gaps: [{ section, text: dropNeed(block).replace(MARK_RE, "").slice(0, 300) }] };
  const gaps = [];
  const text = splitSentences(block).map((s) => {
    if (!s.text.includes(NEED)) return s.text;
    gaps.push({ section, text: gapText(s.text) });
    return soften(s.text);
  }).join(" ");
  return { text, gaps };
}
var gapText = (sentence) => `\uADFC\uAC70 \uC790\uB8CC \uD544\uC694: \u201C${dropNeed(sentence.replace(MARK_RE, "")).trim().slice(0, 300)}\u201D`;
function digest(body, budget) {
  if (body.length <= budget) return body.replace(MARK_RE, "");
  const parts = [];
  const blocks = toBlocks(body);
  const where = places(blocks);
  blocks.forEach((b2, i) => {
    if (where[i].level) parts.push({ head: b2, text: "", chapter: where[i].chapter });
    else if (parts.length) parts.at(-1).text += `${b2.replace(MARK_RE, "")}
`;
  });
  const weight = (p) => p.chapter >= 4 || p.chapter === 1 ? 2 : 1;
  const total = parts.filter((p) => p.text).reduce((a, p) => a + weight(p), 0) || 1;
  return parts.map((p) => {
    const max = Math.floor(budget / total * weight(p) * 0.95);
    const text = p.text.length > max ? `${p.text.slice(0, Math.floor(max * 0.65))} \u2026 ${p.text.slice(-Math.floor(max * 0.3))}` : p.text;
    return `${p.head}
${text}`.trim();
  }).join("\n\n");
}

// .t3.ts
var S = process.argv[2];
var { doc } = JSON.parse(import_fs.default.readFileSync(S + "/on/doc.json", "utf8"));
var src = JSON.parse(import_fs.default.readFileSync(S + "/on/sources.json", "utf8")).map((s) => ({ ...s, projectId: s.project_id, createdAt: s.created_at }));
var rv = JSON.parse(import_fs.default.readFileSync(S + "/on/reviews.json", "utf8")).flatMap((r2) => (r2.value || r2.data || r2).items || []);
var b = toBlocks(doc.body);
var r = startTidy({ projectId: doc.projectId, blocks: b, footnotes: doc.footnotes, sources: src, reviews: rv, review: reviewSections(rv).sections });
console.log(r.notes, r.tasks.length, r.tasks.filter((t) => t.kind == "para").length, "subj", r.tasks.filter((t) => t.subject).length, "flag", r.tasks.reduce((a, t) => a + (t.flagged?.length || 0), 0));
var ch = 0;
var o = [];
for (const x of []) {
  if (/^# /.test(x)) ch++;
  if (ch == 3 || ch == 4 && /^#/.test(x)) o.push(x);
}
console.log(o.join("\n\n"));
for (const t of r.tasks) if (t.subject) console.log(t.at, t.prev ? "P" : "-", t.text.replace(/\[\^\w+\]/g, "").slice(0, 90));
for (const x of b) if (x.includes("[\uBCF4\uC644")) {
  for (const s of softenBlock(x, "").text.split(/(?<=\.) /)) if (/보인다/.test(s)) console.log("SOFT", s.slice(-70));
}
console.log(digest(doc.body, 6e4).length);
