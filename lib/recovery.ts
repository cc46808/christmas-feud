import {z} from "zod";
import {configSchema,mainRoundsSchema,type Config,type Runtime} from "./game.ts";
const draftAnswer=z.object({text:z.string().max(100),points:z.number().finite().min(-1000000).max(1000000)});
const draftQuestion=z.object({prompt:z.string().max(240),answers:z.array(draftAnswer).min(1).max(8)});
export const draftSchema=configSchema.extend({title:z.string().max(80),teams:z.array(z.object({name:z.string().max(40),players:z.array(z.string().max(40)).length(4)})).length(2),rounds:mainRoundsSchema(draftQuestion),fastMoney:z.array(z.array(draftQuestion).length(5)).length(2),tiebreakers:z.array(draftQuestion).min(1).max(20),library:z.array(draftQuestion).max(100),durations:z.array(z.number().finite().min(-1000000).max(1000000)).length(2)});
export type DraftPacket={config:Config|null;savedConfig?:Config;revision:number;configRevision:number;updatedAt:number|null};
export type LocalDraft={config:Config;revision:number;configRevision:number;editId:string};
export type PendingAnswer={runId:string;team:number;player:number;question:number;answer:string;baseAnswer:string;id:string;updatedAt:number};
export function answerKey(a:Pick<PendingAnswer,"runId"|"team"|"player"|"question">){return [a.runId,a.team,a.player,a.question].join(":");}
export function recoveryDisposition(a:PendingAnswer,s:Runtime):"acknowledged"|"retry"|"review"{
 if(a.runId!==s.runId||a.team!==s.fmTeam||a.player!==s.fmPlayer)return"review";
 const current=s.fm[a.team]?.players[a.player]?.answers[a.question];
 if(current===a.answer)return"acknowledged";
 if(s.mode==="fm"&&s.presentation==="board"&&["running","paused","judge"].includes(s.fmStage)&&current===a.baseAnswer)return"retry";
 return"review";
}
export function readLocal<T>(key:string,fallback:T):T{try{const raw=localStorage.getItem(key);return raw?JSON.parse(raw):fallback;}catch{return fallback}}
export function writeLocal(key:string,value:unknown):boolean{try{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false}}
export const outboxStorageKey=(gameId:string)=>"christmas-fued:answers:"+gameId;
export function readOutbox(gameId:string):PendingAnswer[]{const data=readLocal<unknown>(outboxStorageKey(gameId),[]);if(!Array.isArray(data))return[];return data.filter((a):a is PendingAnswer=>a&&typeof a.runId==="string"&&[0,1].includes(a.team)&&[0,1].includes(a.player)&&Number.isInteger(a.question)&&a.question>=0&&a.question<5&&typeof a.answer==="string"&&a.answer.length<=100&&typeof a.baseAnswer==="string"&&typeof a.id==="string").slice(-100);}
export function savePending(gameId:string,a:PendingAnswer){const entries=readOutbox(gameId).filter(old=>answerKey(old)!==answerKey(a));const ok=writeLocal(outboxStorageKey(gameId),[...entries,a].slice(-100));window.dispatchEvent(new Event("christmas-outbox"));return ok;}
export function clearPending(gameId:string,a:PendingAnswer){const ok=writeLocal(outboxStorageKey(gameId),readOutbox(gameId).filter(old=>old.id!==a.id));window.dispatchEvent(new Event("christmas-outbox"));return ok;}
export function displayHealth(report:{lastSeen:number;renderedRevision:number},revision:number,updatedAt:number,now=Date.now()){return now-report.lastSeen>6000?"offline":report.renderedRevision<revision&&now-updatedAt>2000?"behind":"connected";}
