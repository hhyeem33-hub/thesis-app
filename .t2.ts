import fs from "fs";import JSZip from "jszip";import {outline,toHtml,toMarkdown,toDocx,checkPoints} from "./lib/export-doc";import {buildReferences,docToManuscript} from "./lib/bib";import {buildHwpxJs} from "./lib/hwpx-js";
(async()=>{const S=process.argv[2];const doc=JSON.parse(fs.readFileSync(S+"/run/after.json","utf8"));const src=JSON.parse(fs.readFileSync(S+"/run/data/sources.json","utf8"));
const refs=buildReferences(doc,src).map(r=>r.text);const o=(outline as any)(doc,refs,{toc:true,sources:src});
const n=(l:string,t:string)=>console.log(l,t.length,"need",(t.match(/보완 필요|확인 필요/g)||[]).length,"tables",(t.match(/&lt;표 \d+&gt;|<표 \d+>/g)||[]).length,"slot",t.includes("⟦"));
n("html",toHtml(o));n("md",toMarkdown(o));const z=await JSZip.loadAsync(await (await toDocx(o)).arrayBuffer());let t="";for(const f of Object.keys(z.files))if(/\.xml$/.test(f))t+=await z.file(f)!.async("string");n("docx",t);
const m=(docToManuscript as any)(doc,src);const h=await buildHwpxJs({...m,form:"journal"} as any);const hz=await JSZip.loadAsync(h);let ht="";for(const f of Object.keys(hz.files))if(/\.xml$/.test(f))ht+=await hz.file(f)!.async("string");n("hwpx",ht);
console.log(refs.length,refs.slice(0,2),refs.slice(-2));console.log((checkPoints as any)(doc,refs));fs.writeFileSync(S+"/run/o.html",toHtml(o));})();
