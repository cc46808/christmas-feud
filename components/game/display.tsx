"use client";
import { Logo } from "./brand";
import { FastMoneyTimer, SurveyBoard } from "./survey-board";
import {useEffect,useRef,useState,type KeyboardEvent} from "react";
import {Button} from "@/components/ui/button";
import TVSettings from "./tv-settings";
import {AwardAnimation, ScoreReel, useTVFrame} from "./round-award";
import {useScreenFit} from "./use-screen-fit";
import {Maximize,RefreshCw,Snowflake,Star,Trophy} from "lucide-react";
import {useScreenAwake} from "./awake";
import {enableAudio,playSound,audioIsReady,setSoundVolume,stopSound} from "@/lib/audio";
import type {Snapshot} from "@/lib/game";
export default function Display(){
 const [code,setCode]=useState("");
 useEffect(()=>{
   // Back, Forward and TV links can change only the fragment, without a page reload.
   const syncCode=()=>setCode(location.hash.slice(1).toUpperCase());
   syncCode();
   window.addEventListener("hashchange",syncCode);
   window.addEventListener("pageshow",syncCode);
   return ()=>{
     window.removeEventListener("hashchange",syncCode);
     window.removeEventListener("pageshow",syncCode);
   };
 },[]);

 function changeCode(){
   // Replace the old pairing so Back won't rejoin the game we just left.
   history.replaceState(history.state,"",location.pathname+location.search);
   setCode("");
 }

 if(!code)return <CodeEntry onJoin={next=>{location.hash=next;setCode(next)}}/>;
 // A new game gets its own polling, heartbeat, sound events and ready screen.
 return <TVBoard key={code} code={code} changeCode={changeCode}/>;
}

function CodeEntry({onJoin}:{onJoin:(code:string)=>void}){
 return <main className="join-screen tv-code-entry">
   <Logo/>
   <h1>Bring the board to life.</h1>
   <p className="muted">Enter the 4-character code from TV setup on the host’s phone.</p>
   <form autoComplete="off" onSubmit={event=>{
     event.preventDefault();
     const value=String(new FormData(event.currentTarget).get("code") ?? "").trim().toUpperCase();
     if(/^[A-Z0-9]{4}$/.test(value)){event.currentTarget.reset();onJoin(value);}
   }}>
     <label className="field">TV code
       <input name="code" autoFocus autoCorrect="off" autoCapitalize="characters" spellCheck={false}
         autoComplete="off" placeholder="4-character code" minLength={4} maxLength={4}
         pattern="[A-Za-z0-9]{4}" title="Enter four letters or numbers" required/>
     </label>
     <Button className="gold-button" type="submit">Connect TV</Button>
   </form>
   {/* Use a full page navigation. Client routing can leave the TV form mounted after a code change. */}
   {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
   <a href="/" className="quiet-link">Back to Christmas Feud</a>
 </main>;
}

function navigateReady(event:KeyboardEvent<HTMLDivElement>){
 const step=event.key==="ArrowDown"||event.key==="ArrowRight"?1:
   event.key==="ArrowUp"||event.key==="ArrowLeft"?-1:0;
 if(!step)return;
 const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"));
 const index=buttons.findIndex(button=>button===document.activeElement);
 if(index<0)return;
 event.preventDefault();
 buttons[(index+step+buttons.length)%buttons.length].focus();
}

function TVBoard({code,changeCode}:{code:string;changeCode:()=>void}){
 const awake=useScreenAwake("christmas-tv-awake");
 const [playbackNotice,setPlaybackNotice]=useState("");
 useEffect(()=>{
   if(!playbackNotice)return;
   const timeout=setTimeout(()=>setPlaybackNotice(""),6500);
   return ()=>clearTimeout(timeout);
 },[playbackNotice]);
 const {data,flight,miss,receive,finish,finishClip}=useTVFrame();
 const [error,setError]=useState(""),[connected,setConnected]=useState(false),[enabled,setEnabled]=useState(false),[muted,setMuted]=useState(false),[volume,setVolume]=useState(.7),[clock,setClock]=useState(Date.now),[offset,setOffset]=useState(0);
 const report=useRef<{renderedRevision:number;audioEnabled:boolean;muted:boolean;volume:number;awake:string}|null>(null);
 useEffect(()=>{report.current=data?{renderedRevision:data.revision,audioEnabled:enabled,muted,volume,awake:awake.status}:null},[data,enabled,muted,volume,awake.status]);
 useEffect(()=>{
   let sessionId=crypto.randomUUID();
   try{
     const key="tv-session:"+code;
     sessionId=sessionStorage.getItem(key)||sessionId;
     sessionStorage.setItem(key,sessionId);
   }catch{}
   let sending=false,stopped=false;
   async function beat(){
     if(sending||stopped||!report.current)return;
     sending=true;
     const visible=document.visibilityState==="visible";
     try{
       await fetch("/api/display/"+encodeURIComponent(code)+"/status",{
         method:"POST",headers:{"Content-Type":"application/json"},
         body:JSON.stringify({...report.current,sessionId,visible,
           audioEnabled:report.current.audioEnabled&&audioIsReady(),fullscreen:!!document.fullscreenElement}),
         // Let the final visibility update finish when Back leaves the TV page.
         keepalive:!visible,signal:AbortSignal.timeout(3500)
       });
     }catch{}finally{sending=false}
   }
   const timer=setInterval(beat,2000);
   void beat();
   document.addEventListener("visibilitychange",beat);
   document.addEventListener("fullscreenchange",beat);
   return ()=>{
     stopped=true;
     clearInterval(timer);
     document.removeEventListener("visibilitychange",beat);
     document.removeEventListener("fullscreenchange",beat);
   };
 },[code]);
 const seen=useRef(new Set<string>());
 useEffect(()=>{if(!code)return;let stop=false,inflight=false;async function poll(){if(inflight)return;inflight=true;try{const started=Date.now();const r=await fetch("/api/display/"+encodeURIComponent(code),{cache:"no-store",signal:AbortSignal.timeout(4000)});const d=await r.json() as Snapshot & {error?:string};if(!r.ok)throw Error(d.error);if(stop)return;setOffset(d.serverNow-(started+Date.now())/2);receive(d,enabled);setConnected(true);setError("");}catch(e){if(!stop){setConnected(false);setError(String(e));}}finally{inflight=false;}}void poll();const t=setInterval(poll,500);return()=>{stop=true;clearInterval(t)}},[code,receive,enabled]);
 useEffect(()=>{const t=setInterval(()=>setClock(Date.now()),100);return()=>clearInterval(t)},[]);
 const now=clock+offset,seconds=data?Math.max(0,Math.ceil((data.deadline?data.deadline-now:data.remaining)/1000)):0;
 useEffect(()=>{setSoundVolume(muted?0:volume)},[muted,volume]);
 useEffect(()=>{if(!data?.sound?.id)stopSound()},[data?.sound?.id]);
 useEffect(()=>()=>stopSound(),[]);
 useEffect(()=>{if(!data||!enabled)return;
 if(miss){
   // Consume the original strike once. Polling must not restart either clip.
   seen.current.add(miss.id);
   const key="miss-"+miss.id+"-"+miss.kind;
   if(!seen.current.has(key)){
     seen.current.add(key);
     void playSound(miss.kind,muted?0:volume,code,data.sounds,()=>finishClip(miss));
   }
   return;
 }
 const event=data.sound;if(event&&!seen.current.has(event.id)){seen.current.add(event.id);if(now-event.at<5000)void playSound(event.kind,muted?0:volume,code,data.sounds);}
 const end=data.expiry??(data.deadline!==null&&now>=data.deadline?data.deadline:null);
 if(end!==null){const key="expiry-"+end;if(!seen.current.has(key)){seen.current.add(key);void playSound("timer",muted?0:volume,code,data.sounds);}}
 },[data,enabled,now,muted,volume,code,miss,finishClip]);
 async function activate(startMuted=false){
   try{
     if(startMuted)void enableAudio().catch(()=>{});
     else await enableAudio();
   }catch{
     setPlaybackNotice("Sound could not start. Check your browser’s audio settings or continue muted.");
     return;
   }
   if(data?.sound)seen.current.add(data.sound.id);
   if(data?.expiry)seen.current.add("expiry-"+data.expiry);
   setPlaybackNotice("");
   setMuted(startMuted);
   setEnabled(true);
 }
 async function fullscreen(exit=false){
   try{
     if(exit)await document.exitFullscreen();
     else if(!document.fullscreenElement)await document.documentElement.requestFullscreen();
   }catch{setPlaybackNotice(exit?"Use the browser controls to exit fullscreen.":"Fullscreen is unavailable. The board will stay open in this window.");}
 }
 function startFullscreen(){
   // Both APIs need the remote's Select gesture. Start both before awaiting either.
   void activate();
   void fullscreen();
 }
 // Intermission swaps the content below the header, never the stage or zoom.
 const surveyStage=data?.mode==="main";
 const survey=surveyStage&&data.presentation==="board";
 const {viewportRef,stageRef,viewportStyle,size,changeSize}=useScreenFit(Boolean(code&&data),surveyStage);
 if(!data)return <main className="join-screen"><Logo/><h1>{error?"Let’s check that code.":"Connecting to your game…"}</h1><p role="status">{error||"The host will control this screen."}</p><Button variant="outline" onClick={changeCode}>Enter a different code</Button></main>;
 const canFullscreen=Boolean(document.fullscreenEnabled&&document.documentElement.requestFullscreen);
 const highlighted=data.phase==="awarded"?data.winner:data.active;
 const fm=data.mode==="fm",showStrike=survey&&data.phase!=="awarded"&&data.strikes>0&&data.strikeAt>0&&now-data.strikeAt<2400;
 return <div ref={viewportRef} className="tv-viewport" data-survey={surveyStage || undefined} style={viewportStyle}>
 {enabled&&<TVSettings
   connected={connected} rehearsal={data.rehearsal} awake={awake} changeCode={changeCode}
   screenSize={size} setScreenSize={changeSize}
   muted={muted} setMuted={setMuted} volume={volume} setVolume={setVolume}
   soundCheck={()=>void playSound("correct",muted?0:volume,code,data.sounds)}
   fullscreen={Boolean(document.fullscreenElement)}
   toggleFullscreen={canFullscreen?()=>void fullscreen(Boolean(document.fullscreenElement)):undefined}
 />}
 <main ref={stageRef} className={surveyStage?"tv-screen survey-stage":"tv-screen"} data-break={data.presentation==="intermission" || undefined}>
 <header className="score-header">
   {[0,1].map(t=><div key={t} className={"team-score team-"+t+(highlighted===t&&data.mode==="main"?" active-team":"")}>
     <span data-long={data.teams[t].name.length>23?"":undefined}>{data.teams[t].name}</span>
     {flight?.team===t ? <ScoreReel flight={flight}/> : <strong>{data.scores[t]}</strong>}
   </div>)}
   <div className="score-logo"><Logo/></div>
 </header>
 {data.presentation==="intro"&&<section className="tv-welcome team-intro"><span className="eyebrow-text">MEET THE TEAM</span><h1>{data.teams[data.introTeam].name}</h1><div className="intro-roster">{data.introPlayers.map((name,i)=><div key={i}><span>{i+1}</span><strong>{name||"Player "+(i+1)}</strong></div>)}</div></section>}
 {data.presentation==="intermission"&&<section className="tv-main intermission" aria-label="Intermission">
   <div className="round-meta"><span>Time for a Christmas break</span></div>
   <div className="lit-board">
     <div className="break-message">
       <Snowflake className="break-snow" aria-hidden="true" strokeWidth={1.2}/>
       <div className="break-copy">
         <h1>We’ll be right back.</h1>
         <p>Refill your cocoa. Rally your team.</p>
       </div>
       <Snowflake className="break-snow" aria-hidden="true" strokeWidth={1.2}/>
     </div>
   </div>
   <p className="break-note">The host will bring back the board</p>
 </section>}
 {data.presentation==="board"&&data.mode==="lobby"&&<section className="tv-welcome"><span className="eyebrow-text">{data.rehearsal?"LET’S PRACTICE":"THE HOLIDAY EDITION"}</span><h1>{data.title}</h1><p>Two teams. {data.roundCount} rounds.<br/>Let the family feud begin.</p><span className="waiting-pill">Waiting for the host to start</span></section>}
 {survey&&<SurveyBoard data={data}/>}
 {data.presentation==="board"&&fm&&<section className="tv-fast"><div className="round-meta"><span>FAST MONEY</span><span>{data.teams[data.fmTeam].name}</span><span>{data.fmNames[data.fmPlayer]}</span></div>{data.fmStage==="reveal"?<><h1 className="tv-question">Survey says…</h1><div className="fm-board"><div className="fm-column-heading">{data.fmNames[0]}</div><div className="fm-column-heading">{data.fmNames[1]}</div>{data.fmRows.map((r,i)=><div className="fm-display-row" key={i}>{[r.first,r.second].map((a,j)=><div className={"answer-tile "+(a.answer!==null?"revealed":"")} key={j}><span style={a.answer&&a.answer.length>28?{fontSize:a.answer.length>55?"clamp(14px,1.3vw,22px)":"clamp(17px,1.7vw,27px)"}:undefined}>{a.answer??""}</span>
   <b className={a.topAnswer?"fm-top-answer":undefined}>
    {a.topAnswer&&<Star role="img" aria-label="Number one answer" size={15} fill="currentColor"/>}
    {a.points??""}
   </b>
  </div>)}</div>)}</div><div className="fm-total">FAST MONEY TOTAL <b>{data.fmVisibleTotal}</b></div></>:data.fmStage==="judge"?<div className="tv-welcome"><span className="eyebrow-text">ANSWERS ARE IN</span><h1>Let’s see how you did.</h1><p>Getting ready for the reveal…</p></div>:<FastMoneyTimer data={data} seconds={seconds}/>}</section>}
 {data.presentation==="board"&&data.mode==="final"&&<section className="tv-welcome final-screen"><Trophy className="trophy"/><span className="eyebrow-text">{data.finalRevealed?"THE FINAL SCORES":"BOTH TEAMS ARE FINISHED"}</span><h1>{data.finalStep<3?"One family. One champion.":data.champion===null?"We have a tie!":data.teams[data.champion].name+" win!"}</h1><p>{data.finalStep<3?"Fast Money points are ready. Time for the big reveal.":data.champion===null?"To the buzzers for sudden death.":"Christmas bragging rights, officially earned."}</p>{data.fmTotals&&<div className="final-breakdown">{data.teams.map((t,i)=><div key={i}><b>{t.name}</b><span>{data.fmTotals![i]===null?"Waiting for the reveal":"Fast Money +"+data.fmTotals![i]}</span><strong>{data.fmTotals![i]===null?"—":data.scores[i]}</strong></div>)}</div>}</section>}
 {data.presentation==="board"&&data.mode==="tiebreak"&&<section className="tv-welcome"><span className="eyebrow-text">SUDDEN DEATH</span><h1>Find the number-one answer</h1><p>{data.tieAttempts?data.teams[data.active].name+" to answer":"Hands on the buzzers!"}</p></section>}
 </main>
 {!connected&&<p className="connection-banner" role="status">Connection lost. Reconnecting automatically…</p>}
 {data.presentation==="board"&&data.mode==="final"&&data.finalStep===3&&data.champion!==null&&<div className="celebration" aria-hidden="true">{Array.from({length:36},(_,i)=><i key={i} style={{left:(i*37%100)+"%",animationDelay:-(i%9)*.3+"s",background:["#e7b951","#fff4d6","#dc4561","#45b69c"][i%4]}}/>)}</div>}
 {flight&&<AwardAnimation key={flight.id} flight={flight} teamName={data.teams[flight.team].name} finish={finish}/>}
 {miss?.kind==="strike" ? <div key={miss.id} className="strike-overlay" aria-hidden="true">×</div>
   : showStrike&&<div key={data.strikeAt} className="strike-overlay" aria-hidden="true">{"×".repeat(data.strikes)}</div>}
 {!enabled&&<div className="audio-gate" onKeyDown={navigateReady}>
   <Logo/><h2>Your board is ready.</h2>
   <p className="tv-ready-game">{data.title}</p>
   {canFullscreen&&<Button autoFocus className="gold-button" onClick={startFullscreen}><Maximize size={18}/>Fullscreen with sound</Button>}
   <div className="actions">
     <Button autoFocus={!canFullscreen} className={canFullscreen?"":"gold-button"} variant={canFullscreen?"outline":"default"} onClick={()=>void activate()}>Enable sound & open board</Button>
     <Button variant="ghost" onClick={()=>void activate(true)}>Continue muted</Button>
   </div>
   <div className="tv-ready-pairing">
     <span>TV code <b>{code}</b></span>
     <Button variant="outline" onClick={changeCode}><RefreshCw size={16} aria-hidden="true"/>Enter a different code</Button>
   </div>
 </div>}
 {playbackNotice&&<p className="tv-playback-notice" role="status">{playbackNotice}</p>}
 </div>;
}
