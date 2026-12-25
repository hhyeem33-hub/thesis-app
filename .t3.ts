import fs from "fs";import {startTidy,toBlocks,softenBlock,digest,isProse} from "./lib/final-tidy";import {reviewSections} from "./lib/review-chapter4";
const S=process.argv[2];const {doc}=JSON.parse(fs.readFileSync(S+"/on/doc.json","utf8"));const src=JSON.parse(fs.readFileSync(S+"/on/sources.json","utf8")).map((s:any)=>({...s,projectId:s.project_id,createdAt:s.created_at}));
const rv=JSON.parse(fs.readFileSync(S+"/on/reviews.json","utf8")).flatMap((r:any)=>(r.value||r.data||r).items||[]);
const b=toBlocks(doc.body);const r=startTidy({projectId:doc.projectId,blocks:b,footnotes:doc.footnotes,sources:src,reviews:rv,review:reviewSections(rv).sections});
console.log(r.notes,r.tasks.length,r.tasks.filter(t=>t.kind=="para").length,"subj",r.tasks.filter((t:any)=>t.subject).length,"flag",r.tasks.reduce((a,t:any)=>a+(t.flagged?.length||0),0));
let ch=0;const o:string[]=[];for(const x of []as string[]){if(/^# /.test(x))ch++;if(ch==3||(ch==4&&/^#/.test(x)))o.push(x)}console.log(o.join("\n\n"));
for(const t of r.tasks as any[])if(t.subject)console.log(t.at,t.prev?"P":"-",t.text.replace(/\[\^\w+\]/g,"").slice(0,90));
for(const x of b)if(x.includes("[보완"))for(const s of softenBlock(x,"").text.split(/(?<=\.) /))if(/보인다/.test(s))console.log("SOFT",s.slice(-70));
console.log(digest(doc.body,60000).length);
