"use client";
import {useEffect,useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import type {Command,Runtime} from "@/lib/game";
import {answerKey,clearPending,readOutbox,recoveryDisposition,savePending,type PendingAnswer} from "@/lib/recovery";
export function useAnswerOutbox(gameId:string,state:Runtime|null,send:(c:Command)=>Promise<any>,connected:boolean){
 const [entries,setEntries]=useState<PendingAnswer[]>([]),[warning,setWarning]=useState("");
 const fallback=useRef(new Map<string,PendingAnswer>());
 const getEntries=()=>{const merged=new Map(readOutbox(gameId).map(a=>[answerKey(a),a]));for(const [k,v] of fallback.current)merged.set(k,v);return [...merged.values()]};
 const put=(a:PendingAnswer)=>{const ok=savePending(gameId,a);if(ok)fallback.current.delete(answerKey(a));else fallback.current.set(answerKey(a),a);return ok};
 const remove=(a:PendingAnswer)=>{if(fallback.current.get(answerKey(a))?.id===a.id)fallback.current.delete(answerKey(a));clearPending(gameId,a)};
 const latest=useRef({state,send,connected}),flight=useRef<Promise<boolean>|null>(null);latest.current={state,send,connected};
 const refresh=()=>setEntries(getEntries());
 const flush=async():Promise<boolean>=>{
  if(flight.current)return flight.current;
  const task=(async()=>{if(!latest.current.connected)return false;
   for(const a of getEntries()){
    const s=latest.current.state;if(!s)return false;const disposition=recoveryDisposition(a,s);
    if(disposition==="acknowledged"){remove(a);continue;}if(disposition!=="retry")continue;
    try{const result=await latest.current.send({type:"FM_CAPTURE",runId:a.runId,team:a.team,player:a.player,question:a.question,answer:a.answer,expectedAnswer:a.baseAnswer});
     if(result?.state)latest.current.state=result.state;
     const newer=getEntries().find(b=>answerKey(b)===answerKey(a));
     if(newer&&newer.id!==a.id&&newer.baseAnswer===a.baseAnswer)put({...newer,baseAnswer:a.answer});
     else remove(a);
    }catch{return false;}
   }
   const s=latest.current.state;return !getEntries().some(a=>s&&a.runId===s.runId&&a.team===s.fmTeam&&a.player===s.fmPlayer);
  })().finally(()=>{flight.current=null;refresh()});flight.current=task;return task;
 };
 const flushRef=useRef(flush);flushRef.current=flush;
 useEffect(()=>{refresh();const listener=()=>refresh();window.addEventListener("christmas-outbox",listener);window.addEventListener("storage",listener);const t=setInterval(()=>void flushRef.current(),1200);return()=>{clearInterval(t);window.removeEventListener("christmas-outbox",listener);window.removeEventListener("storage",listener)}},[gameId]);
 const stage=(question:number,answer:string)=>{
  const s=latest.current.state;if(!s)return;const old=getEntries().find(a=>a.runId===s.runId&&a.team===s.fmTeam&&a.player===s.fmPlayer&&a.question===question);
  const a:PendingAnswer={runId:s.runId,team:s.fmTeam,player:s.fmPlayer,question,answer,baseAnswer:old?.baseAnswer??s.fm[s.fmTeam].players[s.fmPlayer].answers[question],id:crypto.randomUUID(),updatedAt:Date.now()};
  if(!put(a))setWarning("This browser cannot store recovery answers. Keep the page open and confirm online saving.");refresh();
 };
 const discard=(a:PendingAnswer)=>{remove(a);refresh()};
 const cancel=(question:number)=>{const s=latest.current.state;getEntries().filter(a=>s&&a.runId===s.runId&&a.team===s.fmTeam&&a.player===s.fmPlayer&&a.question===question).forEach(discard)};
 return{entries,warning,stage,flush,discard,cancel};
}
export type AnswerOutbox=ReturnType<typeof useAnswerOutbox>;
export function RecoveryPanel({box,state}:{box:AnswerOutbox;state:Runtime}){
 if(!box.entries.length&&!box.warning)return null;
 return <section className="panel recovery-panel"><h3>Answer recovery</h3>{box.warning&&<p role="alert">{box.warning}</p>}<p>These responses are kept on this device until the server confirms them. Answers from another player or an older game need review.</p>{box.entries.map(a=><div className="recovery-entry" key={a.id}><span>Team {a.team+1} · Player {a.player+1} · Q{a.question+1}: <b>{a.answer||"(Pass)"}</b><small>{recoveryDisposition(a,state)==="review"?"Review required · not replayed automatically":"Waiting for confirmation"}</small></span><Button variant="outline" onClick={()=>box.discard(a)}>Discard</Button>{a.runId===state.runId&&a.team===state.fmTeam&&a.player===state.fmPlayer&&state.mode==="fm"&&["running","paused","judge"].includes(state.fmStage)&&<Button onClick={()=>{box.discard(a);box.stage(a.question,a.answer);void box.flush()}}>Use this response</Button>}</div>)}</section>
}
