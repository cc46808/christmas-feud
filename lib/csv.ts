
import {configSchema,type Config,type Question} from "./game.ts";
export const columns=["section","team","question","prompt","rank","answer","points"];
export function parseCSV(input:string):string[][]{
 if(input.length>2000000)throw Error("Use a CSV file under 2 MB.");
 const rows:string[][]=[];let row:string[]=[],value="",quoted=false;
 for(let i=0;i<input.length;i++){const c=input[i];if(c==='"'){if(quoted&&input[i+1]==='"'){value+='"';i++;}else if(quoted||value===""){quoted=!quoted;}else throw Error("Unexpected quote in CSV.");}
 else if(c===","&&!quoted){row.push(value);value="";}else if((c==="\n"||c==="\r")&&!quoted){if(c==="\r"&&input[i+1]==="\n")i++;row.push(value);if(row.some(v=>v.trim()))rows.push(row);row=[];value="";}else value+=c;}
 if(quoted)throw Error("Unclosed quote in CSV.");row.push(value);if(row.some(v=>v.trim()))rows.push(row);return rows;
}
const cell=(value:unknown)=>{let v=String(value??"");if(/^[=+@\-\t\r]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"';};
export function exportCSV(c:Config){const rows:unknown[][]=[columns];const add=(section:string,team:number,qs:Question[])=>qs.forEach((q,qi)=>q.answers.forEach((a,ai)=>rows.push([section,team||"",qi+1,q.prompt,ai+1,a.text,a.points])));
 add("round",0,c.rounds);c.fastMoney.forEach((qs,i)=>add("fastmoney",i+1,qs));add("tiebreaker",0,c.tiebreakers);add("library",0,c.library);return rows.map(r=>r.map(cell).join(",")).join("\r\n");}
export function importCSV(input:string,base:Config){
 const rows=parseCSV(input.replace(/^\uFEFF/,""));if(!rows.length)throw Error("The file is empty.");
 const header=rows.shift()!.map(v=>v.trim().toLowerCase());if(columns.some(k=>!header.includes(k)))throw Error("Use the template columns: "+columns.join(", ")+".");
 const groups=new Map<string,{section:string;team:number;qi:number;prompt:string;answers:Map<number,{text:string;points:number}>}>();
 rows.forEach((r,i)=>{const data=Object.fromEntries(header.map((h,j)=>[h,(r[j]??"").trim()]));const line=i+2;
  const section=data.section.toLowerCase(),team=Number(data.team||0),qi=Number(data.question),rank=Number(data.rank),points=Number(data.points);
  if(!["round","fastmoney","tiebreaker","library"].includes(section)||!Number.isInteger(qi)||qi<1||!Number.isInteger(rank)||rank<1||rank>8||data.points===""||!Number.isInteger(points)||points<0||points>1000||!data.prompt||!data.answer)throw Error("Invalid question or answer on CSV row "+line+".");
  if(section==="fastmoney"?(team!==1&&team!==2):team!==0)throw Error("Incorrect team on row "+line+".");
  const key=section+":"+team+":"+qi;let g=groups.get(key);if(!g){g={section,team,qi,prompt:data.prompt,answers:new Map()};groups.set(key,g);}
  if(g.prompt!==data.prompt||g.answers.has(rank))throw Error("Conflicting prompt or duplicate rank on row "+line+".");
  const clean=(s:string)=>/^'[=+@\-\t\r]/.test(s)?s.slice(1):s;
  g.answers.set(rank,{text:clean(data.answer),points});
 });
 const pick=(section:string,team=0)=>Array.from(groups.values()).filter(g=>g.section===section&&g.team===team).sort((a,b)=>a.qi-b.qi).map((g,i)=>{
  if(g.qi!==i+1)throw Error("Question numbers must be consecutive in "+section+".");const entries=[...g.answers.entries()].sort((a,b)=>a[0]-b[0]);if(entries.some(([rank],j)=>rank!==j+1))throw Error("Answer ranks must be consecutive.");
  return{prompt:g.prompt.replace(/^'(?=[=+@\-])/,""),answers:entries.map(([,a])=>a)};
 });
 return configSchema.parse({...base,sample:false,rounds:pick("round"),fastMoney:[pick("fastmoney",1),pick("fastmoney",2)],tiebreakers:pick("tiebreaker"),library:pick("library")});
}
export function download(filename:string,content:string,type:string){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
