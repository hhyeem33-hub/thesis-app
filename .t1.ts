import fs from "fs";import {fixCitations,arabicChapters} from "./lib/cite-fix";import {buildReferences} from "./lib/bib";import {shortNotes} from "./lib/citation";
const S=process.argv[2];const {doc}=JSON.parse(fs.readFileSync(S+"/on/doc.json","utf8"));const src=JSON.parse(fs.readFileSync(S+"/on/sources.json","utf8"));
const bl=doc.body.split(/\n{2,}/);const r=fixCitations(bl,doc.footnotes,src);
console.log(r.changes.length);const c:any={};for(const x of r.changes)c[x.from+" => "+x.to]=(c[x.from+" => "+x.to]||0)+1;console.log(c);console.log("UNKNOWN",r.unknown);
const again=fixCitations(r.blocks,doc.footnotes,src);console.log("again",again.changes.length);
const m=(t:string)=>(t.match(/\[\^\w+\]/g)||[]).length;console.log("marks",m(doc.body),m(r.blocks.join("\n\n")));
console.log(buildReferences(doc,src).map(x=>x.lang+" "+x.text).join("\n"));
console.log([...new Set(shortNotes(doc,src).footnotes.map((f:any)=>f.text))].join(" / "));
