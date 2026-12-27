"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {upgradeTimerConfig,type Config} from "@/lib/game";
import {draftSchema,readLocal,writeLocal,type DraftPacket,type LocalDraft} from "@/lib/recovery";
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export function useDraft({gameId,secret,initial,onRestore}:{gameId:string;secret:string;initial:Config;onRestore:(c:Config)=>void}){
 const initialRef=useRef(initial);initialRef.current=initial;const committing=useRef(false);
 const key="christmas-fued:draft:"+gameId;
 const remote=useRef<DraftPacket>({config:null,revision:0,configRevision:0,updatedAt:null}),local=useRef<LocalDraft|null>(null),restore=useRef(onRestore),active=useRef(true),ready=useRef(false),flight=useRef<Promise<boolean>|null>(null),conflicted=useRef(false),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 restore.current=onRestore;
 const [status,setStatus]=useState("Loading saved drafts…"),[loaded,setLoaded]=useState(false),[conflict,setConflict]=useState<{local:Config;online:Config}|null>(null);
 const headers=useCallback(()=>({Authorization:"Bearer "+secret,"Content-Type":"application/json"}),[secret]);
 const showConflict=useCallback((packet:DraftPacket,ours:Config)=>{if(local.current)writeLocal(key+":conflict",local.current);remote.current=packet;conflicted.current=true;setConflict({local:ours,online:packet.config??packet.savedConfig??initialRef.current});setStatus("Another version is available. Compare the drafts before saving.")},[key]);
 const saveNow=useCallback(async():Promise<boolean>=>{
  if(flight.current)return flight.current;if(!ready.current||conflicted.current)return false;if(!local.current)return true;
  const snapshot=structuredClone(local.current);
  const task=(async()=>{try{
   const r=await fetch("/api/games/"+gameId+"/draft",{method:"PUT",headers:headers(),body:JSON.stringify({config:snapshot.config,revision:remote.current.revision,configRevision:remote.current.configRevision}),signal:AbortSignal.timeout(6000)});
   const d=await r.json() as DraftPacket&{error?:string;draft?:DraftPacket};if(!active.current)return false;
   if(r.status===409&&d.draft){showConflict(d.draft,local.current?.config??snapshot.config);return false;}if(!r.ok)throw Error(d.error||"Draft save failed");
   remote.current=d;
   if(local.current?.editId===snapshot.editId){local.current=null;writeLocal(key,null);setStatus("Draft saved online · live questions unchanged");}
   else if(local.current){local.current={...local.current,revision:d.revision,configRevision:d.configRevision};writeLocal(key,local.current);setStatus("Saving newer edits…");}
   return true;
  }catch{if(active.current)setStatus("Draft kept on this device · reconnect to save online");return false;}finally{flight.current=null;}})();
  flight.current=task;return task;
 },[gameId,headers,key,showConflict]);
 useEffect(()=>{active.current=true;ready.current=false;setLoaded(false);let stored=readLocal<LocalDraft|null>(key+":conflict",null)??readLocal<LocalDraft|null>(key,null);
  if(stored){
   const parsed=draftSchema.safeParse(stored.config);
   stored=parsed.success?{...stored,config:upgradeTimerConfig(parsed.data)}:null;
  }
  local.current=stored;
  if(stored){restore.current(stored.config);setStatus("Recovered edits from this device");}
  let polling=false;
  const poll=async()=>{if(polling||flight.current||committing.current)return;polling=true;try{const r=await fetch("/api/games/"+gameId+"/draft",{headers:headers(),signal:AbortSignal.timeout(5000)});const d=await r.json() as DraftPacket&{error?:string};if(!r.ok)throw Error(d.error);if(!active.current)return;
    if(!ready.current){ready.current=true;remote.current=d;setLoaded(true);
     if(local.current){if(same(local.current.config,d.config)){local.current=null;writeLocal(key,null);restore.current(d.config!);setStatus("Recovered your saved online draft");}
      else if(local.current.revision!==d.revision||local.current.configRevision!==d.configRevision)showConflict(d,local.current.config);
      else {restore.current(local.current.config);setStatus("Recovered edits · waiting to save online");}}
     else if(d.config){restore.current(d.config);setStatus("Recovered your saved online draft");}else setStatus("Draft autosave ready");
    }else if(d.revision!==remote.current.revision||d.configRevision!==remote.current.configRevision){
      if(local.current)showConflict(d,local.current.config);
      else {remote.current=d;if(d.config){restore.current(d.config);setStatus("Draft updated from another device");}else {restore.current(d.savedConfig??initialRef.current);setStatus("Saved game updated from another device");}}
    }
   }catch{if(active.current)setStatus("Draft service unavailable · local edits are preserved");}finally{polling=false}};
  void poll();const interval=setInterval(()=>{if(committing.current)return;if(local.current&&!conflicted.current&&ready.current)void saveNow();else void poll()},3000);
  return()=>{active.current=false;clearInterval(interval);if(timer.current)clearTimeout(timer.current)};
 },[gameId,secret,key,headers,saveNow,showConflict]);
 const stage=useCallback((config:Config)=>{const entry={config:structuredClone(config),revision:remote.current.revision,configRevision:remote.current.configRevision,editId:crypto.randomUUID()};local.current=entry;if(!writeLocal(key,entry))setStatus("Local recovery storage unavailable. Keep this page open until saved online.");else setStatus("Edits kept on this device · saving draft…");if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>void saveNow(),800)},[key,saveNow]);
 const flush=useCallback(async()=>{if(timer.current)clearTimeout(timer.current);if(flight.current)await flight.current;if(conflicted.current||!ready.current)return null;while(local.current){if(!await saveNow())return null;}committing.current=true;return{draftRevision:remote.current.revision,configRevision:remote.current.configRevision}},[saveNow]);
 const choose=useCallback((which:"local"|"online")=>{if(!conflict)return;const value=conflict[which];writeLocal(key+":conflict",null);conflicted.current=false;setConflict(null);restore.current(value);if(which==="local")stage(value);else{local.current=null;writeLocal(key,null);setStatus("Using the online version");}},[conflict,key,stage]);
 const published=useCallback((d:{draftRevision:number;configRevision:number})=>{committing.current=false;writeLocal(key+":conflict",null);remote.current={config:null,revision:d.draftRevision,configRevision:d.configRevision,updatedAt:null};local.current=null;writeLocal(key,null);setStatus("Game saved · no unpublished draft");},[key]);
 return{status,loaded,conflict,stage,flush,choose,published,release:()=>{committing.current=false}};
}
