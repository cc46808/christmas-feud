"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Switch} from "@/components/ui/switch";
type Lock={release:()=>Promise<void>;addEventListener:(event:"release",fn:()=>void)=>void};
export function useScreenAwake(storageKey:string){
 const [enabled,setEnabled]=useState(false),[status,setStatus]=useState<"active"|"off"|"released"|"unsupported">("off");
 const wanted=useRef(false),lock=useRef<Lock|null>(null),acquiring=useRef(false);
 const acquire=useCallback(async()=>{if(!wanted.current||document.visibilityState!=="visible"||lock.current||acquiring.current)return;const wake=(navigator as Navigator&{wakeLock?:{request:(type:"screen")=>Promise<Lock>}}).wakeLock;if(!wake){setStatus("unsupported");return;}acquiring.current=true;try{const next=await wake.request("screen");if(!wanted.current){await next.release();return;}lock.current=next;setStatus("active");next.addEventListener("release",()=>{if(lock.current===next){lock.current=null;setStatus(wanted.current?"released":"off")}});}catch{setStatus("released")}finally{acquiring.current=false}},[]);
 const toggle=useCallback((value:boolean)=>{wanted.current=value;setEnabled(value);try{localStorage.setItem(storageKey,String(value))}catch{}if(value)void acquire();else{const old=lock.current;lock.current=null;if(old)void old.release().catch(()=>{});setStatus("off")}},[storageKey,acquire]);
 useEffect(()=>{try{if(localStorage.getItem(storageKey)==="true"){wanted.current=true;setEnabled(true);void acquire();}}catch{}if(!("wakeLock" in navigator))setStatus("unsupported");const changed=()=>{if(document.visibilityState==="visible")void acquire()};document.addEventListener("visibilitychange",changed);return()=>{wanted.current=false;document.removeEventListener("visibilitychange",changed);void lock.current?.release().catch(()=>{});lock.current=null}},[storageKey,acquire]);
 return{enabled,status,toggle,retry:acquire};
}
export function AwakeControl({awake}:{awake:ReturnType<typeof useScreenAwake>}){return <div className="awake-control"><Switch aria-label="Keep screen awake" checked={awake.enabled} onCheckedChange={awake.toggle} disabled={awake.status==="unsupported"}/><span>Keep screen awake <small>{awake.status==="active"?"Active":awake.status==="unsupported"?"Unavailable in this browser":awake.status==="released"?"Released — return here to retry":"Off"}</small></span>{awake.enabled&&awake.status==="released"&&<button type="button" className="quiet-link" onClick={()=>void awake.retry()}>Retry</button>}</div>}
