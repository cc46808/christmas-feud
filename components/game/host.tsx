"use client";
import { HomeLink, Logo } from "./brand";
import {gameStage,rememberGame} from "@/lib/my-games";
import {useCallback,useEffect,useRef,useState} from "react";
import {Monitor,Copy,Undo2,Play,Check,Volume2,Settings2,Radio,Pause,Timer,Eye,Save,Printer} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Tabs,TabsContent,TabsList,TabsTrigger} from "@/components/ui/tabs";
import {Switch} from "@/components/ui/switch";
import {Choice,Confirm} from "./common";
import {AwakeControl,useScreenAwake} from "./awake";
import Readiness from "./readiness";
import {useAnswerOutbox,RecoveryPanel,type AnswerOutbox} from "./use-answer-outbox";
import Editor from "./editor";
import {totals,fmTotal,multiplier,nextRemainingAnswer,soundKinds,soundLabels,type Config,type Runtime,type Command} from "@/lib/game";

type HostData={id:string;code:string;revision:number;config:Config;state:Runtime;canUndo:boolean;serverNow:number;configRevision:number;draftRevision:number;hasDraft:boolean;gameUpdatedAt:number};
type Send=(command:Command)=>Promise<any>;
export default function Host({id}:{id:string}){
 const awake=useScreenAwake("christmas-host-awake");
 const [editorDirty,setEditorDirty]=useState(false);
 const [remembered,setRemembered]=useState(true);
 const [secret,setSecret]=useState(""),[data,setData]=useState<HostData|null>(null),[connected,setConnected]=useState(false),[error,setError]=useState(""),[pending,setPending]=useState(0),[tab,setTab]=useState("prepare"),[notice,setNotice]=useState(""),[clock,setClock]=useState(Date.now());
 const current=useRef<HostData|null>(null),queue=useRef<Promise<unknown>>(Promise.resolve()),pendingRef=useRef(0),offset=useRef(0),initialized=useRef(false);
 useEffect(()=>{const key=location.hash.slice(1);setSecret(key);},[]);
 const accept=useCallback((d:HostData)=>{
   const previous=current.current;
   if(!previous||d.revision>=previous.revision){
     if(!previous||previous.revision!==d.revision){
       const saved=rememberGame({
         id:d.id, secret, title:d.config.title, code:d.code,
         stage:gameStage(d.state,d.config.rounds.length), lastPlayed:d.gameUpdatedAt
       },!previous);
       setRemembered(saved);
     }
     current.current=d;setData(d);offset.current=d.serverNow-Date.now();
     if(!initialized.current){initialized.current=true;setTab(d.state.mode==="lobby"?"prepare":"live");}
   }
   setConnected(true);
 },[secret]);
 const refresh=useCallback(async()=>{if(!secret)return;const r=await fetch("/api/games/"+id,{headers:{Authorization:"Bearer "+secret},cache:"no-store",signal:AbortSignal.timeout(5000)});const d=await r.json() as HostData & {error:string};if(!r.ok)throw Error(d.error);accept(d);},[id,secret,accept]);
 useEffect(()=>{if(!secret)return;let stop=false,reading=false;const poll=async()=>{if(reading||pendingRef.current)return;reading=true;try{await refresh();}catch(e){if(!stop){setConnected(false);setError(String(e));}}finally{reading=false}};void poll();const t=setInterval(poll,1000);return()=>{stop=true;clearInterval(t)}},[secret,refresh]);
 useEffect(()=>{const t=setInterval(()=>setClock(Date.now()),100);return()=>clearInterval(t)},[]);
 const send:Send=useCallback((command:Command)=>{
  pendingRef.current++;setPending(pendingRef.current);
  const task=queue.current.catch(()=>{}).then(async()=>{
   if(!current.current)throw Error("Reconnect to your game first.");
   const body=JSON.stringify({id:crypto.randomUUID(),revision:current.current.revision,command});
   try{let response:Response|null=null;
    for(let attempt=0;attempt<2;attempt++){try{response=await fetch("/api/games/"+id,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+secret},body,signal:AbortSignal.timeout(6000)});break;}catch(e){if(attempt===1)throw e;}}
    if(!response)throw Error("Could not reach the game.");const d=await response.json() as HostData & {error:string;secret?:string};if(!response.ok){if(response.status===409)await refresh();throw Error(d.error);}
    if(command.type!=="COPY")accept(d);setError("");return d;
   }catch(e){setError(String(e));try{await refresh();}catch{setConnected(false);}throw e;}
  }).finally(()=>{pendingRef.current--;setPending(pendingRef.current)});
  queue.current=task;return task;
 },[id,secret,refresh,accept]);
 const box=useAnswerOutbox(id,data?.state??null,send,connected);
 const act=(cmd:Command)=>{void send(cmd).catch(()=>{});};
 useEffect(()=>{const context=(document as Document&{modelContext?:{registerTool:(tool:any,options:any)=>void}}).modelContext;if(!context)return;const lifecycle=new AbortController();try{context.registerTool({name:"read_christmas_game",description:"Read the host’s current Christmas Feud round, phase, and team totals.",inputSchema:{type:"object",properties:{},additionalProperties:false},annotations:{readOnlyHint:true},execute:(input:unknown)=>{if(input===null||typeof input!=="object"||Object.keys(input).length)throw Error("No arguments expected.");if(!current.current)throw Error("Game is not connected.");const d=current.current;return{mode:d.state.mode,round:d.state.round+1,phase:d.state.phase,scores:totals(d.state),revision:d.revision};}},{signal:lifecycle.signal});}catch{/* Browser does not support tools. */}return()=>lifecycle.abort()},[]);
 // Reset the viewport between rounds, never while answers or timers update.
 const state=data?.state;
 const step=state?.mode==="fm" ? state.fmStage : state?.round;
 useEffect(()=>{
   if(tab==="live"&&(state?.presentation==="intermission"||(step!=="running"&&step!=="paused")))window.scrollTo(0,0);
 },[tab,state?.mode,step,state?.presentation]);
 if(!secret)return <main className="join-screen"><Logo/><h1>Open your secret host link.</h1><p>The host link includes a private key after the # symbol. Use the complete link you saved.</p><a href="/#my-games">Back to My Games</a></main>;
 if(!data)return <main className="join-screen"><Logo/><h1>{error?"Your game needs a connection.":"Getting your game ready…"}</h1><p role="status">{error||"Loading your saved questions and controls."}</p><Button onClick={()=>void refresh().catch(e=>setError(String(e)))}>Retry</Button>{error&&<a href="/#my-games">Back to My Games</a>}</main>;
 const s=data.state,c=data.config,busy=pending>0,score=totals(s);
 async function copy(value:string,label:string){try{await navigator.clipboard.writeText(value);setNotice(label+" copied.");}catch{setNotice("Copy this link: "+value);}}
 async function duplicate(){try{const next=await send({type:"COPY"});location.href="/host/"+next.id+"#"+next.secret}catch{}}
 return <main className="host-shell" data-host-tab={tab}>
 <header className="host-header">
   <HomeLink games/>
   <div className="host-connection"><span className={connected?"live-dot":"offline-dot"}/>{connected?(busy?"Saving…":"Connected"):"Offline · controls paused"}</div>
   {tab==="live"&&<Button aria-label="Undo last action" variant="outline" className="host-undo" disabled={!data.canUndo||busy||!connected} onClick={()=>act({type:"UNDO"})}><Undo2 size={16}/>Undo</Button>}
 </header>
 <Tabs value={tab} onValueChange={next=>{setTab(next);setNotice("")}}>
   <TabsList className="host-tabs" aria-label="Host controls">
     <TabsTrigger value="prepare"><Settings2 size={16}/>Prepare</TabsTrigger>
     <TabsTrigger value="live"><Radio size={16}/>Run the show</TabsTrigger>
     <TabsTrigger value="setup"><Monitor size={16}/>TV setup</TabsTrigger>
   </TabsList>
   {error&&<p className="notice error" role="alert">{error}<Button variant="ghost" onClick={()=>{setError("");void refresh().catch(e=>setError(String(e)))}}>Retry connection</Button></p>}
   {!remembered&&<p className="notice" role="status">This browser couldn’t save your game link. Bookmark the full host link to return later.</p>}
   {notice&&<p className="notice" role="status">{notice}</p>}
   {tab==="live" ? <h1 className="sr-only">{c.title}</h1> :
     <div className="host-title">
       <div><a className="host-games-link" href="/#my-games">‹ My Games</a><h1>{c.title}</h1></div>
       <Button variant="outline" onClick={()=>void copy(location.href,"Secret host link")}><Copy size={16}/>Save host link</Button>
     </div>
   }
 <TabsContent value="prepare" forceMount hidden={tab!=="prepare"}>
   <section className="guide-picker" aria-labelledby="print-guides">
     <h2 id="print-guides"><Printer size={17} aria-hidden="true"/>Print guides</h2>
     <div className="guide-links">
       <a href={"/host/"+id+"/guide/mc#"+secret} target="_blank" rel="noopener noreferrer">
         <strong>MC guide</strong><span>Questions and answer counts</span>
       </a>
       <a href={"/host/"+id+"/guide/judges#"+secret} target="_blank" rel="noopener noreferrer">
         <strong>Judges’ guide</strong><span>Answers &amp; points</span>
       </a>
     </div>
     {(editorDirty||data.hasDraft)&&<p role="status">Guides use the saved game. Save your changes to include them.</p>}
   </section>
   {s.mode==="lobby"?<Editor key={id} initial={c} onDirty={setEditorDirty} busy={busy||!connected} gameId={id} secret={secret} onSave={(config,meta)=>send({type:"SAVE_CONFIG",config,...meta})}/>:<section className="panel"><h2>Your game is in progress.</h2><p>Questions are locked to keep the live board and scores consistent. Copy this game to prepare a new edition, or reset from the live controls.</p><Button onClick={duplicate} disabled={busy||!connected}>Copy game for another Christmas</Button></section>}</TabsContent>
 <TabsContent value="live" className="show-controls">{editorDirty&&s.mode==="lobby"&&<p className="notice">You have unsaved preparation changes. Save them on the Prepare tab before starting.</p>}<div className="host-scores">{c.teams.map((t,i)=><div key={i}><span>{t.name}</span><strong>{score[i]}</strong><small>{t.players.filter(Boolean).join(" · ")}</small></div>)}</div>
 {c.sample&&<p className="notice">Sample game · These survey points are invented. Replace them with your own before game day.</p>}
 {s.rehearsal&&<p className="rehearsal-flag">Rehearsal · Practice scores</p>}
 {s.presentation==="intermission" ?
   <section className="panel break-panel">
     <div><h3>Intermission</h3>{s.mode==="fm"&&s.fmStage==="paused"&&<p className="small muted">The timer stays paused until you tap Resume.</p>}</div>
     <Button className="gold-button" disabled={busy||!connected} onClick={()=>act({type:"PRESENTATION",view:"board"})}>Return to board</Button>
   </section>
   : s.mode==="lobby"&&<section className="panel presentation-controls">
     <h3>Team entrances</h3>
     <div className="actions">
       {c.teams.map((t,i)=><Button key={i} variant="outline" disabled={busy||!connected} onClick={()=>act({type:"PRESENTATION",view:"intro",team:i})}>Introduce {t.name}</Button>)}
     </div>
     {s.presentation==="intro"&&<>
       <p role="status">Introducing {c.teams[s.introTeam].name}</p>
       <div className="actions">
         <Button disabled={busy||!connected} onClick={()=>act({type:"PRESENTATION",view:"board"})}>Return to board</Button>
         {s.sound?.kind==="intro"&&<Button variant="outline" disabled={busy||!connected} onClick={()=>act({type:"STOP_SOUND"})}>Stop intro</Button>}
       </div>
     </>}
   </section>}
 <fieldset disabled={!connected||s.presentation!=="board"} className="live-controls" aria-busy={busy}>
 {s.mode==="lobby"&&<section className="panel ready-panel"><p>Enable sound on the TV. Each introduction restarts the music. If you skip entrances, the music starts with round 1.</p><div className="switch-row"><Switch id="rehearsal" checked={s.rehearsal} onCheckedChange={v=>act({type:"RESET",rehearsal:v})}/><label htmlFor="rehearsal">Rehearsal mode</label></div><Button className="gold-button" disabled={editorDirty||data.hasDraft} onClick={()=>act({type:"START"})}>Start round 1</Button></section>}
 {s.mode==="main"&&<MainControls key={s.round} c={c} s={s} act={act} busy={busy} now={clock+offset.current}/>}
 {s.mode==="fm"&&<FastMoney key={s.runId+":"+s.fmTeam+":"+s.fmPlayer} c={c} s={s} box={box} send={send} act={act} now={clock+offset.current}/>}
 {s.mode==="final"&&<section className="panel"><span className="eyebrow-text">THE GRAND FINALE</span><h2>{s.finalStep===3?(s.champion===null?"It’s a tie!":c.teams[s.champion].name+" win!"):"Ready for the final reveal?"}</h2><p>Current totals are {score.join(" to ")}. {!s.finalRevealed?"Fast Money is held until you reveal the totals.":""}</p><div className="fm-host-totals">{c.teams.map((t,i)=><p key={i}>{t.name}: <b>+{fmTotal(s,i)} Fast Money points</b></p>)}</div>{s.finalStep<3?<Button className="gold-button" onClick={()=>act({type:"FINAL_REVEAL"})}>{s.finalStep===0?"Reveal "+c.teams[0].name+" total":s.finalStep===1?"Reveal "+c.teams[1].name+" total":"Announce the winner"}</Button>:s.champion===null&&<Button className="gold-button" onClick={()=>act({type:"TIE_BEGIN"})}>Start sudden death</Button>}</section>}
 {s.mode==="tiebreak"&&<TieControls c={c} s={s} act={act}/>}
 </fieldset>
 <RecoveryPanel box={box} state={s}/>
 <div className="host-extras">
   {s.presentation!=="intermission"&&<div className="actions break-controls">
     <Button variant="outline" disabled={busy||!connected} onClick={()=>act({type:"PRESENTATION",view:"intermission"})}><Pause size={16}/>Intermission</Button>
     {s.presentation==="board"&&s.sound?.kind==="intro"&&<Button variant="outline" disabled={busy||!connected} onClick={()=>act({type:"STOP_SOUND"})}>Stop intro</Button>}
   </div>}
   <Roster c={c} s={s} act={act} disabled={busy||!connected}/>
   <details className="panel utility-panel"><summary>Host overrides &amp; sound desk</summary><p className="small muted">Adjustments change the total by the amount entered. Undo reverses the last gameplay action; an undone timer returns paused.</p><ScoreAdjust c={c} act={act} disabled={busy||!connected}/><div className="actions sound-buttons">{soundKinds.map(kind=><Button key={kind} variant="secondary" disabled={busy||!connected} onClick={()=>act({type:"SOUND",kind})}><Volume2 size={15}/>{soundLabels[kind]}</Button>)}<Button variant="outline" disabled={busy||!connected} onClick={()=>act({type:"STOP_SOUND"})}>Stop sound</Button></div><div className="actions"><Confirm label="Reset scores & replay" title="Reset this game?" description="Questions and settings are kept. Round scores, answers, and Fast Money progress are cleared. You can undo this immediately." onConfirm={()=>act({type:"RESET",rehearsal:s.rehearsal})} disabled={busy||!connected}/><Button variant="outline" disabled={busy||!connected} onClick={duplicate}>Copy game</Button></div></details>
 </div>
 </TabsContent>
 <TabsContent value="setup">
   <div className="pairing-bar">
     <span><Monitor size={18}/> TV address <strong>{typeof window === "undefined" ? "/display" : window.location.host + "/display"}</strong></span>
     <span>TV code <b>{data.code}</b></span>
     <div className="actions">
       <Button asChild variant="outline"><a href={"/display#"+data.code} target="_blank" rel="noreferrer"><Monitor size={16}/>Open TV</a></Button>
       <Button variant="secondary" onClick={()=>void copy(location.origin+"/display#"+data.code,"TV link")}><Copy size={16}/>Copy TV link</Button>
     </div>
     <span className="muted">Only share the TV link. Keep the host link private.</span>
   </div>
   <Readiness gameId={id} secret={secret} revision={data.revision} updatedAt={data.gameUpdatedAt}/>
   <div className="actions host-awake">
     <AwakeControl awake={awake}/>
     <Button asChild variant="outline"><a href={"/host/"+id+"/print#"+secret} target="_blank" rel="noreferrer">Printable host backup</a></Button>
   </div>
<section className="panel setup-guide"><h2>A quick game-day sound check.</h2><ol><li><b>Connect your TV.</b> On a Fire TV, open the browser and type <strong>{typeof window === "undefined" ? "/display" : window.location.host + "/display"}</strong>. Enter the 4-character TV code above. On a laptop, use the TV link and move the board to the TV screen.</li><li><b>Start the board.</b> Select “Fullscreen with sound” if available, or open the board in the browser window.</li><li><b>Check the audio output.</b> Open the gear at the bottom right of the TV board. Adjust Screen size if the edges are cut off. Choose Sound check, adjust the volume, then select Done.</li><li><b>Open the secret host link on your phone.</b> Bookmark the full link and select Run the show. Both devices need internet.</li><li><b>Rehearse one round.</b> Use your physical buzzers, select the winning team and Play/Pass, then try a reveal, strike, and award.</li><li><b>Fast Money needs two players per team.</b> Keep player 2 out of earshot while player 1 plays. The MC reads each question aloud. Enter each response on your phone. The timer starts only when you tap Start.</li></ol><p className="notice">Keep the host link private. It gives access to the questions and controls. Share only the TV link or code.</p></section></TabsContent></Tabs></main>
}
function MainControls({c,s,act,busy,now}:{c:Config;s:Runtime;act:(c:Command)=>void;busy:boolean;now:number}){
 const [faceoff,setFaceoff]=useState(0),[steal,setSteal]=useState("");const q=c.rounds[s.round];
 const factor=multiplier(s.round,c.rounds.length);
 const lastRound=s.round===c.rounds.length-1;
 const next=nextRemainingAnswer(q.answers,s.revealed);
 const outcome=useRef<HTMLDivElement>(null);
 useEffect(()=>{
   if(s.phase==="steal"||s.phase==="awarded")outcome.current?.scrollIntoView({block:"nearest"});
 },[s.phase]);
 const remaining=s.revealed.filter(shown=>!shown).length;
 // Allow the TV's 500 ms poll to pick up each review before accepting another tap.
 const waiting=busy || (s.sound?.kind==="review" && now-s.sound.at<650);
 return <section className="panel survey-controls"><div className="section-heading"><div><span className="eyebrow-text">ROUND {s.round+1} OF {c.rounds.length} · {factor}× POINTS</span><h2>{q.prompt}</h2></div><div className="bank-badge"><small><span>ROUND </span>BANK</small><b>{s.bank*factor}</b></div></div>
 {s.phase==="faceoff"&&<div className="phase-box faceoff-box">
   <div className="faceoff-heading">
     <h3 id="faceoff-title">Who won the face-off?</h3>
     <Button type="button" className="faceoff-incorrect" variant="outline"
       aria-label="Incorrect — play strike sound" title="Play the strike sound without adding a strike"
       disabled={busy || (s.sound?.kind==="strike" && now-s.sound.at<650)}
       onClick={()=>act({type:"SOUND",kind:"strike"})}>
       <Volume2 size={17} aria-hidden="true"/>Incorrect
     </Button>
   </div>
   <div className="faceoff-teams" role="group" aria-labelledby="faceoff-title">
     {c.teams.map((team,i)=><Button key={i} variant="outline" aria-pressed={faceoff===i} onClick={()=>setFaceoff(i)}>
       {faceoff===i&&<Check size={16} aria-hidden="true"/>}{team.name}
     </Button>)}
   </div>
   <div className="actions">
     <Button onClick={()=>act({type:"FACEOFF",team:faceoff,pass:false})}>They play</Button>
     <Button variant="outline" onClick={()=>act({type:"FACEOFF",team:faceoff,pass:true})}>They pass</Button>
   </div>
 </div>}
 <div className="host-answer-list">{q.answers.map((a,i)=><Button key={i} className={"host-answer "+(s.revealed[i]?"is-revealed":"")} variant="outline" disabled={s.revealed[i]||s.phase==="steal"||s.phase==="awarded"} onClick={()=>act({type:"REVEAL",answer:i})}><span className="rank-small">{i+1}</span><span>{a.text}</span><b>{a.points}</b>{s.revealed[i]?<Check size={17}/>:<Eye size={17}/>}</Button>)}</div>
 {s.phase==="play"&&<><div className="phase-caption">{c.teams[s.active].name} are playing · {s.strikes} strike{s.strikes!==1?"s":""}</div><div className="strike-buttons">{[1,2,3].map(n=><Button key={n} variant="destructive" aria-pressed={s.strikes===n} onClick={()=>act({type:"STRIKES",count:n})}><span aria-hidden="true" className="strike-symbol">{"×".repeat(n)}</span> <span>{n} strike{n>1?"s":""}</span></Button>)}<Button variant="outline" onClick={()=>act({type:"STRIKES",count:0})}>Clear</Button></div><div className="actions award-actions">{c.teams.map((t,i)=><Confirm key={i} label={"Award to "+t.name} title={"Award "+(s.bank*factor)+" points?"} description={t.name+" receive the revealed bank. Show any remaining answers one at a time afterward. The score stays the same."} onConfirm={()=>act({type:"AWARD",team:i})}/>)}</div></>}
 {s.phase==="steal"&&<div ref={outcome} className="phase-box steal-box"><h3>{c.teams[1-s.active].name} can steal {s.bank*factor} points.</h3><p>The bank is frozen. The steal answer does not add points.</p><Choice label="Steal answer" value={steal} onChange={setSteal} options={q.answers.flatMap((a,i)=>s.revealed[i]?[]:[{value:String(i),label:a.text}])}/><div className="actions"><Button disabled={steal===""||s.revealed[Number(steal)]} onClick={()=>{act({type:"STEAL",success:true,answer:Number(steal)});setSteal("")}}>Correct · steal the bank</Button><Button variant="destructive" onClick={()=>act({type:"STEAL",success:false})}>Miss · original team wins</Button></div><Button variant="ghost" onClick={()=>act({type:"STRIKES",count:2})}>Return to two strikes</Button></div>}
 {s.phase==="awarded"&&<div ref={outcome} className="phase-box round-review">
   <h3>{c.teams[s.winner!].name} win {s.awards[s.round]?.points} points.</h3>
   <p role="status">
     {remaining === 0 ? "All answers shown" : remaining === 1 ? "1 answer left" : remaining + " answers left · Lowest points first"}
   </p>
   <div className="actions">
     <Button variant="outline" disabled={waiting || next === -1}
       onClick={()=>act({type:"REVEAL",answer:next})}>
       <Eye size={17} aria-hidden="true"/>Show next remaining answer
     </Button>
     <Button className="gold-button" disabled={waiting || next !== -1}
       onClick={()=>act({type:lastRound?"FM_BEGIN":"NEXT_ROUND"})}>
       {lastRound?"Go to Fast Money":"Next round"}
     </Button>
   </div>
 </div>}
 </section>
}
function FastMoney({c,s,box,send,act,now}:{c:Config;s:Runtime;box:AnswerOutbox;send:Send;act:(c:Command)=>void;now:number}){
 const player=s.fm[s.fmTeam].players[s.fmPlayer],qs=c.fastMoney[s.fmTeam];
 const [answers,setAnswers]=useState(()=>[...player.answers]),[saveNote,setSaveNote]=useState("");
 const draftRef=useRef(answers),timers=useRef<Record<number,ReturnType<typeof setTimeout>>>({});
 useEffect(()=>()=>{Object.values(timers.current).forEach(clearTimeout)},[]);
 useEffect(()=>{const next=[...player.answers];for(const a of box.entries){if(a.runId===s.runId&&a.team===s.fmTeam&&a.player===s.fmPlayer)next[a.question]=a.answer;}draftRef.current=next;setAnswers(next);},[player.answers,box.entries,s.runId,s.fmTeam,s.fmPlayer]);
 const capture=async(q:number)=>{clearTimeout(timers.current[q]);const ok=await box.flush();setSaveNote(ok?"Saved online":"Kept on this device · reconnect or review recovery");return ok;};
 function type(q:number,value:string){box.stage(q,value);draftRef.current[q]=value;setAnswers([...draftRef.current]);setSaveNote("Saving…");clearTimeout(timers.current[q]);timers.current[q]=setTimeout(()=>void capture(q),400);}
 async function nav(q:number){if(!await capture(s.fmQuestion))return;try{await send({type:"FM_NAV",question:q})}catch{}}
 async function finish(){if(!await capture(s.fmQuestion))return;try{await send({type:"FM_STOP"})}catch{}}
 const seconds=Math.max(0,Math.ceil((s.deadline?s.deadline-now:s.remaining)/1000));
 const edit=["running","paused","judge"].includes(s.fmStage);
 return <section className="panel fm-controls" data-stage={s.fmStage}><div className="section-heading"><div><span className="eyebrow-text">FAST MONEY · {c.teams[s.fmTeam].name}</span><h2>Player {s.fmPlayer+1}{c.teams[s.fmTeam].players[s.fmRoster[s.fmTeam][s.fmPlayer]]?" · "+c.teams[s.fmTeam].players[s.fmRoster[s.fmTeam][s.fmPlayer]]:""}</h2></div><div className={"host-timer "+(seconds<=5?"urgent":"")}><Timer size={18}/>{seconds}s</div></div>
 {s.fmStage==="ready"&&<div className="ready-panel"><h3>{s.fmPlayer===1?"Player 1’s results are hidden.":"Five questions. Let’s make them count."}</h3><p>{s.fmPlayer===1?"Bring in player 2. Repeated or equivalent answers need a new response.":"The MC reads each question aloud. Enter the responses here."}</p><Button className="gold-button" onClick={()=>act({type:"FM_START"})}>Start {c.durations[s.fmPlayer]}-second timer</Button></div>}
 {(s.fmStage==="running"||s.fmStage==="paused")&&<><div className="question-stepper">{qs.map((_,i)=><Button key={i} variant={s.fmQuestion===i?"default":"outline"} onClick={()=>void nav(i)}>Q{i+1}{answers[i]?" ✓":""}</Button>)}</div><h3 className="live-fm-question">{qs[s.fmQuestion].prompt}</h3><label className="field">Contestant’s exact answer<input autoFocus key={s.fmQuestion} value={answers[s.fmQuestion]} maxLength={100} onChange={e=>type(s.fmQuestion,e.target.value)} onBlur={()=>void capture(s.fmQuestion)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void nav((s.fmQuestion+1)%5)}}}/></label><p className="small muted" role="status">{saveNote||"Answers autosave as you type."}</p><div className="actions"><Button onClick={()=>void nav((s.fmQuestion+1)%5)}>Save & next question</Button><Button variant="outline" onClick={()=>{draftRef.current[s.fmQuestion]="";setAnswers([...draftRef.current]);clearTimeout(timers.current[s.fmQuestion]);box.cancel(s.fmQuestion);act({type:"FM_PASS"})}}>Pass</Button>{s.fmPlayer===1&&<Button variant="destructive" disabled={s.fmStage!=="running"} onClick={()=>{draftRef.current[s.fmQuestion]="";setAnswers([...draftRef.current]);clearTimeout(timers.current[s.fmQuestion]);box.cancel(s.fmQuestion);act({type:"FM_REPEAT"})}}>Repeat buzzer</Button>}<Button variant="outline" onClick={()=>act({type:s.fmStage==="paused"?"FM_RESUME":"FM_PAUSE"})}>{s.fmStage==="paused"?<Play size={16}/>:<Pause size={16}/>} {s.fmStage==="paused"?"Resume":"Pause"}</Button><Button variant="secondary" onClick={()=>void finish()}>Finish answers</Button></div></>}
 {s.fmStage==="judge"&&<><p className="notice">Match each response to the survey, or enter a manual score. Equivalent wording is your call. Blank or repeated answers should receive zero. Responses stay hidden on TV.</p>{qs.map((q,i)=><div className="fm-score-row" key={i}><h3>{i+1}. {q.prompt}</h3><label className="field">Spoken answer<input value={answers[i]} maxLength={100} placeholder="Pass / no answer" onChange={e=>type(i,e.target.value)} onBlur={()=>void capture(i)}/></label>{s.fmPlayer===1&&<p className="small muted">Player 1 said: {s.fm[s.fmTeam].players[0].answers[i]||"Pass"}</p>}<div className="inline-fields"><Choice label={"Survey match for question "+(i+1)} value={player.matches[i]===null?"manual":String(player.matches[i])} onChange={v=>act({type:"FM_SCORE",question:i,match:v==="manual"?null:Number(v),points:0})} options={[{value:"manual",label:"No match / manual points"},...q.answers.map((a,ai)=>({value:String(ai),label:a.text+" · "+a.points}))]}/><label className="field">Points<input type="number" min={0} max={1000} key={String(player.points[i])+":"+s.fmStage} defaultValue={player.points[i]??""} placeholder="0" onBlur={e=>{if(e.target.value!==""&&Number(e.target.value)!==player.points[i])act({type:"FM_SCORE",question:i,match:null,points:Number(e.target.value)})}}/></label><Button variant="outline" onClick={()=>act({type:"FM_SCORE",question:i,match:null,points:0})}>Zero</Button></div></div>)}<p className="small muted" role="status">{saveNote}</p><Button className="gold-button" disabled={player.points.some(v=>v===null)} onClick={async()=>{try{for(let i=0;i<5;i++){if(!await capture(i))return;}await send({type:"FM_REVEAL_BEGIN"})}catch{}}}>
    {s.fmPlayer===1?"Show Player 1’s answers":"Start the reveal"}
   </Button></>}
 {s.fmStage==="reveal"&&<>
   <p className="muted">{s.fmPlayer===1
    ?"Player 1’s answers and points are on TV. Tap once for Player 2’s answer, then again for its points."
    :"Tap once for the spoken answer, then again for its points."}</p>
   <div className="host-answer-list">{qs.map((q,i)=><div key={i} className="fm-reveal-control"><div><small>{i+1}. {q.prompt}</small><strong>{player.answers[i]||"Pass"} <span>{player.points[i]} points</span></strong></div><Button variant={player.shown[i]===2?"outline":"default"} disabled={player.shown[i]===2} onClick={()=>act({type:"FM_REVEAL",question:i})}>{player.shown[i]===0?"Reveal answer":player.shown[i]===1?"Reveal points":"Revealed ✓"}</Button></div>)}</div><Button className="gold-button" disabled={player.shown.some(v=>v!==2)} onClick={()=>act({type:"FM_NEXT"})}>{s.fmPlayer===0?"Hide results & bring in player 2":s.fmTeam===0?"Finish team 1 & prepare team 2":"Finish Fast Money"}</Button></>}
 </section>
}
function ScoreAdjust({c,act,disabled}:{c:Config;act:(c:Command)=>void;disabled:boolean}){const [team,setTeam]=useState("0"),[delta,setDelta]=useState("");return <form className="actions" onSubmit={e=>{e.preventDefault();act({type:"ADJUST_SCORE",team:Number(team),delta:Number(delta)});setDelta("")}}><Choice label="Team to adjust" value={team} onChange={setTeam} options={c.teams.map((t,i)=>({value:String(i),label:t.name}))}/><input aria-label="Score adjustment" type="number" value={delta} onChange={e=>setDelta(e.target.value)} placeholder="+ / − points" min={-100000} max={100000} required/><Button type="submit" variant="outline" disabled={disabled}>Apply adjustment</Button></form>}
function TieControls({c,s,act}:{c:Config;s:Runtime;act:(c:Command)=>void}){const [team,setTeam]=useState("0"),[prompt,setPrompt]=useState(""),[answer,setAnswer]=useState("");return <section className="panel"><span className="eyebrow-text">SUDDEN DEATH · QUESTION {s.tieIndex+1}</span><h2>{c.tiebreakers[s.tieIndex].prompt}</h2><p className="notice">Number-one answer: <b>{c.tiebreakers[s.tieIndex].answers[0].text}</b></p>{s.tieAttempts===0?<><Choice label="Tiebreaker face-off winner" value={team} onChange={setTeam} options={c.teams.map((t,i)=>({value:String(i),label:t.name}))}/><Button onClick={()=>act({type:"TIE_FACEOFF",team:Number(team)})}>Select buzzer winner</Button></>:<><h3>{c.teams[s.active].name} to answer</h3><div className="actions"><Button onClick={()=>act({type:"TIE_RESULT",correct:true})}>Correct · declare winner</Button><Button variant="destructive" onClick={()=>act({type:"TIE_RESULT",correct:false})}>Miss</Button></div></>}{s.tieIndex+1>=c.tiebreakers.length&&<div className="phase-box"><h3>Prepare another tiebreaker if both teams miss</h3><label className="field">Question<input value={prompt} onChange={e=>setPrompt(e.target.value)} maxLength={240}/></label><label className="field">Number-one answer<input value={answer} onChange={e=>setAnswer(e.target.value)} maxLength={100}/></label><Button disabled={!prompt.trim()||!answer.trim()} onClick={()=>{act({type:"TIE_ADD",question:{prompt,answers:[{text:answer,points:100}]}});setPrompt("");setAnswer("")}}>Add question</Button></div>}</section>}

function Roster({c,s,act,disabled}:{c:Config;s:Runtime;act:(c:Command)=>void;disabled:boolean}){return <section className="panel roster-panel"><details open={s.mode==="fm"&&s.fmStage==="ready"}><summary className="roster-summary">Fast Money contestants</summary><p className="small muted">Choose two different players per team. Selections lock when that team starts Fast Money.</p><div className="team-edit-grid">{c.teams.map((t,ti)=><fieldset key={ti} disabled={disabled||s.fmStarted[ti]}><legend>{t.name}{s.fmStarted[ti]?" · locked":""}</legend><p className="small muted">{t.players.filter(Boolean).join(" · ")}</p>{[0,1].map(pi=><Choice key={pi} label={"Player "+(pi+1)+" · "+t.name} value={String(s.fmRoster[ti][pi])} options={t.players.flatMap((name,i)=>i===s.fmRoster[ti][1-pi]?[]:[{value:String(i),label:name||"Player "+(i+1)}])} onChange={v=>{const players=[...s.fmRoster[ti]];players[pi]=Number(v);act({type:"FM_ROSTER",team:ti,players})}}/>)}</fieldset>)}</div></details></section>}
