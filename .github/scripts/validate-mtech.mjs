import fs from "node:fs";
import vm from "node:vm";
const html=fs.readFileSync("index.html","utf8");
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(x=>x[1]).filter(x=>x.trim());
let failed=0;
for(let i=0;i<scripts.length;i++){
  try { new vm.Script(scripts[i],{filename:"index.html:inline-script-"+i}); console.log("PASS inline script",i,"bytes",scripts[i].length); }
  catch(e){
    failed++;
    const stack=String(e.stack||"").split("\n");
    const caret=stack.findIndex(x=>x.includes("^"));
    const src=caret>0?stack[caret-1]:"";
    const col=caret>=0?stack[caret].indexOf("^"):-1;
    console.error("FAIL inline script",i,"message",e.message,"sourceLine",stack[caret-2]||"","column",col,"context",src.slice(Math.max(0,col-160),col+160));
  }
}
try {
 const db=JSON.parse(fs.readFileSync("market-database.json","utf8"));
 if(!Array.isArray(db.records)||!Array.isArray(db.benchmarks)) throw new Error("records/benchmarks arrays missing");
 const bad=db.records.filter(r=>!r || !String(r.carModel||r.model||"").trim() || !Number.isInteger(Number(r.year)) || Number(r.year)<1980 || Number(r.year)>2035 || !Number.isFinite(Number(r.price)) || Number(r.price)<10000);
 if(bad.length) throw new Error("Invalid market records: "+bad.length);
 console.log("PASS market database",db.records.length,"records",db.benchmarks.length,"benchmarks");
} catch(e){ failed++; console.error("FAIL market database",e.stack||e.message); }
if(failed) process.exit(1);
