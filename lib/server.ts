import {env} from "cloudflare:workers";
import {applyCommand,displaySnapshot,newGame,normalize,readSavedGame,type Game,type Command} from "./game";
import {sampleConfig} from "./sample";
import {allocateTVCode} from "./tv-code";
export type Row={id:string;secret_hash:string;display_code:string;short_code:string|null;document:string;revision:number;config_revision:number;draft_revision:number;draft_document:string|null;draft_updated_at:number|null;updated_at:number};
export function db(){if(!env.DB)throw Error("Game storage is unavailable. Please try again.");return env.DB;}
export const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"}});
export async function hash(s:string){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))).map(b=>b.toString(16).padStart(2,"0")).join("");}
export function sameOrigin(req:Request){const origin=req.headers.get("origin");if(origin&&origin!==new URL(req.url).origin)throw Error("Cross-origin request rejected.");}
export async function hostRow(req:Request,id:string){
 const token=req.headers.get("authorization")?.replace(/^Bearer /,"")||"";
 if(!/^[a-f0-9]{64}$/.test(token))return null;
 const row=await db().prepare("SELECT * FROM games WHERE id = ? AND secret_hash = ?").bind(id,await hash(token)).first<Row>();
 // Older games get one permanent short code on the next authenticated host visit.
 // Leave the original TV link, game document, timestamps and revision untouched.
 if(row && !row.short_code){
  row.short_code = await allocateTVCode(async code => {
   const update = await db().prepare("UPDATE OR IGNORE games SET short_code = ? WHERE id = ? AND short_code IS NULL")
     .bind(code,id).run();
   if(update.meta.changes===1)return code;
   // Another host tab may have just assigned this game's code.
   return db().prepare("SELECT short_code FROM games WHERE id = ?").bind(id).first<string>("short_code");
  });
 }
 return row;
}

export async function codeRow(input:string){
 const code=input.trim().toUpperCase();
 if(/^[A-Z0-9]{4}$/.test(code))
  return db().prepare("SELECT * FROM games WHERE short_code = ?").bind(code).first<Row>();
 if(/^[A-F0-9]{12}$/.test(code))
  return db().prepare("SELECT * FROM games WHERE display_code = ?").bind(code).first<Row>();
 return null;
}

export async function createGame(config?:Game["config"]){
 const id=crypto.randomUUID();
 const secret=crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
 const secretHash=await hash(secret);
 const displayCode=crypto.randomUUID().replaceAll("-","").slice(0,12).toUpperCase();
 const document=JSON.stringify(newGame(config??sampleConfig()));
 const now=Date.now();
 const code=await allocateTVCode(async candidate=>{
  const result=await db().prepare(
    "INSERT INTO games (id, secret_hash, display_code, short_code, document, revision, created_at, updated_at) " +
    "VALUES (?, ?, ?, ?, ?, 0, ?, ?) ON CONFLICT(short_code) DO NOTHING"
  ).bind(id,secretHash,displayCode,candidate,document,now,now).run();
  return result.meta.changes===1?candidate:null;
 });
 return {id,secret,code};
}
export function hostPayload(row:Row){const g=readSavedGame(row.document);return{id:row.id,code:row.short_code,revision:row.revision,configRevision:row.config_revision??0,draftRevision:row.draft_revision??0,hasDraft:!!row.draft_document,gameUpdatedAt:row.updated_at,config:g.config,state:normalize(g.state,Date.now()),canUndo:g.history.length>0,serverNow:Date.now()};}
export async function processCommand(row:Row,body:{id:string;revision:number;command:Command}){
 const g=readSavedGame(row.document);
 if(g.receipts.includes(body.id))return json(hostPayload(row));
 if(body.revision!==row.revision)return json({error:"The game changed on another screen. Your controls have refreshed."},409);
 const publishing=body.command.type==="SAVE_CONFIG";
 if(publishing&&((body.command.draftRevision??(row.draft_document?-1:row.draft_revision))!==row.draft_revision||(body.command.configRevision??row.config_revision)!==row.config_revision))return json({error:"A newer preparation draft exists. Review it before saving the game."},409);
 const next=applyCommand(g,body.command,body.id);
 const updated=publishing?await db().prepare("UPDATE games SET document = ?, revision = revision + 1, updated_at = ?, config_revision = config_revision + 1, draft_document = NULL, draft_revision = draft_revision + 1, draft_updated_at = NULL WHERE id = ? AND revision = ? AND draft_revision = ? AND config_revision = ?").bind(JSON.stringify(next),Date.now(),row.id,row.revision,row.draft_revision,row.config_revision).run():await db().prepare("UPDATE games SET document = ?, revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ?").bind(JSON.stringify(next),Date.now(),row.id,row.revision).run();
 if(updated.meta.changes!==1)return json({error:"Another action arrived first. Your controls have refreshed."},409);
 return json(hostPayload({...row,document:JSON.stringify(next),revision:row.revision+1,updated_at:Date.now(),...(publishing?{config_revision:row.config_revision+1,draft_revision:row.draft_revision+1,draft_document:null,draft_updated_at:null}:{})}));
}
export function displayPayload(row:Row){return displaySnapshot(readSavedGame(row.document),row.revision);}
export function failure(e:unknown){if(e instanceof Error&&e.name==="ZodError")return json({error:"Check your questions, answers, team names, and point values before saving."},400);return json({error:e instanceof Error?e.message:"Something went wrong. Please retry."},400);}
