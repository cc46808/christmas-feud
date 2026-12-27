"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { multiplier } from "@/lib/game";
import type { GuideData, GuideQuestion, GuideRole } from "@/lib/print-guide";

function roleName(role: GuideRole) {
  return role === "mc" ? "MC guide" : "Judges’ guide";
}

function Sheet({guide, heading, note, children}:{
  guide: GuideData; heading: string; note?: string; children: ReactNode;
}) {
  return <section className="guide-sheet">
    <header>
      <div className="guide-masthead">
        <Image unoptimized src="/favicon.svg" alt="" width={30} height={30} loading="eager"/>
        <span>{guide.title}</span>
        <strong>{roleName(guide.role)}</strong>
      </div>
      <h2>{heading}</h2>
      {note&&<p>{note}</p>}
    </header>
    {children}
  </section>;
}

function Questions({questions, start=0, rounds=false}:{
  questions: GuideQuestion[]; start?: number; rounds?: boolean;
}) {
  return <>{questions.map((q,i)=>
    <article key={i} className={rounds?"guide-question guide-round":"guide-question"}>
      <h3>
        <span className="guide-number">{rounds ? "Round " : ""}{start+i+1}</span>
        <span>
          {"answerCount" in q&&<span className="guide-cue">
            The top <strong>{q.answerCount}</strong> {q.answerCount===1?"answer is":"answers are"} on the board.
          </span>}
          <span className="guide-prompt">{q.prompt}</span>
        </span>
      </h3>
      {"answers" in q&&<ol className="guide-answers">
        {q.answers.map((answer,index)=><li key={index}>
          <span className="guide-rank">{index+1}</span>
          <span>{answer.text}</span>
          <strong>{answer.points}</strong>
        </li>)}
      </ol>}
    </article>
  )}</>;
}

function groups(questions: GuideQuestion[], count: number) {
  return Array.from({length:Math.ceil(questions.length/count)},(_,index)=>{
    const start=index*count;
    return {start,items:questions.slice(start,start+count)};
  });
}

function GuidePages({guide, extras}:{guide: GuideData; extras: boolean}) {
  const {rounds,fastMoney,tiebreakers}=guide;
  const mc=guide.role==="mc";
  return <>
    {mc ? <>
      <Sheet guide={guide} heading="Main rounds">
        <Questions questions={rounds} rounds/>
      </Sheet>
      <Sheet guide={guide} heading="Fast Money">
        {fastMoney.map(({team,questions},i)=><section className="guide-set" key={i}>
          <h2>{i+1} · {team}</h2>
          <Questions questions={questions}/>
        </section>)}
        <section className="guide-set">
          <h2>Tiebreakers</h2>
          <Questions questions={tiebreakers}/>
        </section>
      </Sheet>
    </> : <>
      {groups(rounds,4).map(({start,items})=>{
        const factors=items.map((_,i)=>multiplier(start+i,rounds.length));
        const scoring=factors.every(f=>f===factors[0])
          ? (factors[0]===1 ? "Single points" : "Double the round bank")
          : factors.map((f,i)=>"Round "+(start+i+1)+" ×"+f).join(" · ");
        return <Sheet key={start} guide={guide} heading={"Rounds "+(start+1)+"–"+(start+items.length)}
          note={scoring+" · Original survey points shown"}>
          <Questions questions={items} start={start} rounds/>
        </Sheet>;
      })}
      {fastMoney.map(({team,questions},i)=><Sheet key={i} guide={guide}
        heading={"Fast Money "+(i+1)+" · "+team} note="Answers in survey order · Points at right">
        <Questions questions={questions}/>
      </Sheet>)}
      {groups(tiebreakers,5).map(({start,items})=><Sheet key={start} guide={guide}
        heading="Tiebreakers" note="Only the number-one answer wins sudden death.">
        <Questions questions={items} start={start}/>
      </Sheet>)}
    </>}
    {extras&&groups(guide.library,mc?8:5).map(({start,items})=><Sheet key={start} guide={guide}
      heading="Spare questions" note="From the question library · Outside the playing order">
      <Questions questions={items} start={start}/>
    </Sheet>)}
  </>;
}

export default function GameGuide({id,role}:{id:string;role:GuideRole}) {
  const [guide,setGuide]=useState<GuideData|null>(null);
  const [error,setError]=useState("");
  const [extras,setExtras]=useState(true);
  const secret=useRef("");
  useEffect(()=>{
    // Never put the host key in a printed browser header or a saved PDF.
    if(location.hash){
      secret.current=location.hash.slice(1);
      history.replaceState(history.state,"",location.pathname);
    }
    if(!secret.current){
      setError("Reopen this guide from the Prepare tab on your host screen.");
      return;
    }
    const controller=new AbortController();
    async function load() {
      const response=await fetch("/api/games/"+id+"?guide="+role,{
        headers:{Authorization:"Bearer "+secret.current}, cache:"no-store",signal:controller.signal
      });
      if(!response.ok)throw Error("Guide unavailable");
      const saved: GuideData=await response.json();
      if(saved.role!==role)throw Error("Guide unavailable");
      if(controller.signal.aborted)return;
      document.title=saved.title+" · "+roleName(role);
      setGuide(saved);
    }
    void load().catch(()=>{
      if(!controller.signal.aborted)setError("Couldn’t load the saved game. Check your connection and reopen the guide from Prepare.");
    });
    return ()=>controller.abort();
  },[id,role]);

  if(!guide)return <main className="join-screen"><h1>{roleName(role)}</h1><p role="status">{error||"Preparing the guide…"}</p></main>;
  return <main className={"game-guide guide-"+role}>
    <div className="guide-toolbar no-print">
      <h1>{roleName(role)}</h1>
      {guide.library.length>0&&<label><input type="checkbox" checked={extras} onChange={e=>setExtras(e.target.checked)}/>Include spare questions</label>}
      <Button className="gold-button" onClick={()=>window.print()}><Printer size={16}/>Print / Save as PDF</Button>
    </div>
    <GuidePages guide={guide} extras={extras}/>
  </main>;
}
