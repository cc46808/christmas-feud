"use client";

import {memo, useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties} from "react";
import type { Snapshot } from "@/lib/game";
import {emptyFrame, finishMissClip, nextFrame, reelStep, visibleFrame, type MissClip, type ScoreFlight} from "@/lib/round-award";
import GoldPoints from "./gold-points";

// Move the board and its animation together so the final number never flashes
// on the scoreboard before the points arrive.
export function useTVFrame() {
  const [frame,setFrame]=useState(emptyFrame);
  const receive=useCallback((next: Snapshot, enabled: boolean)=>{
    const live=enabled && !document.hidden &&
      next.presentation==="board" && (next.mode==="main" || (next.mode==="fm" && next.fmStage==="ready"));
    const motion=!matchMedia("(prefers-reduced-motion: reduce)").matches;
    setFrame(previous=>nextFrame(previous,next,live,motion));
  },[]);
  const finish=useCallback(()=>setFrame(frame=>({...frame,flight:null})),[]);
  const finishClip=useCallback((clip:MissClip)=>
    setFrame(frame=>finishMissClip(frame,clip)),[]);
  const board=useMemo(()=>visibleFrame(frame),[frame]);
  return {...board,receive,finish,finishClip};
}

// The leading slots reserve the final width, including 99 → 100 and score corrections.
export const ScoreReel=memo(function ScoreReel({flight}:{flight:ScoreFlight}){
  const slots=Math.max(String(flight.from).length,String(flight.to).length);
  return <strong className="score-reel" aria-label={String(flight.to)}>
    {[...String(flight.from).padStart(slots)].map((digit,i)=>
      <i aria-hidden="true" key={i}>{digit.trim()}</i>)}
  </strong>;
});

function roll(digits:HTMLElement[],flight: ScoreFlight,progress:number) {
  const {current,next,fraction}=reelStep(flight,progress);
  const start=String(current).padStart(digits.length);
  const end=String(next).padStart(digits.length);
  for(let i=0;i<digits.length;i++){
    const slot=digits[i],value=start[i].trim(),after=end[i].trim();
    if(slot.textContent!==value)slot.textContent=value;
    if(slot.dataset.next!==after)slot.dataset.next=after;
    slot.style.transform=value===after ? "" : `translateY(${-100*fraction}%)`;
  }
}

const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const launch=1100, impact=1630, countTime=940;

export const AwardAnimation=memo(function AwardAnimation({flight,teamName,finish}:{
  flight:ScoreFlight;teamName:string;finish:()=>void;
}){
  const overlay=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const root=overlay.current!;
    const counter=root.parentElement?.querySelector<HTMLElement>(".team-"+flight.team+" .score-reel");
    const card=counter?.parentElement;
    if(!counter||!card){finish();return;}
    const digits=Array.from(counter.querySelectorAll("i"));
    const amount=root.querySelector<HTMLElement>(".award-amount")!;
    const burst=root.querySelector<HTMLElement>(".award-impact")!;
    const backdrop=root.querySelector<HTMLElement>(".award-backdrop")!;
    const started=performance.now();
    let frame=0,landed=false,dx=0,dy=0;
    function aim(){
      const rect=counter!.getBoundingClientRect(),area=root.getBoundingClientRect();
      dx=rect.left+rect.width/2-area.left-area.width/2;
      dy=rect.top+rect.height/2-area.top-area.height/2;
      burst.style.transform=`translate3d(${dx}px,${dy}px,0)`;
    }
    function tick(now:number){
      const ms=Math.max(0,now-started);
      if(ms>=impact+countTime || document.hidden){finish();return;}
      if(!landed){
        // Manual TV zoom transforms the stage without changing its layout size.
        if(ms>=launch)aim();
        const enter=clamp(ms/400), t=enter-1;
        const pop=1+2.4*t*t*t+1.4*t*t;
        const fly=clamp((ms-launch)/(impact-launch));
        const travel=fly*(.25+.75*fly);
        const arc=Math.sin(travel*Math.PI);
        const scale=(.14+.86*pop+.055*Math.sin(Math.PI*clamp((ms-launch+180)/180)))*(1-.92*travel);
        const x=dx*travel, y=dy*(travel-.24*arc);
        const tilt=(1-enter)*-48+arc*12;
        amount.style.transform=`translate3d(${x}px,${y}px,0) perspective(1100px) rotateX(${tilt}deg) rotateZ(${(flight.team?1:-1)*arc*9}deg) scale(${scale})`;
        amount.style.opacity=String(clamp(ms/110));
        const fade=clamp(ms/155)*(1-clamp((ms-launch+55)/380));
        backdrop.style.opacity=String(fade);
        if(ms>=impact){
          landed=true;
          amount.style.visibility="hidden";
          card!.classList.add("award-landed");
          burst.classList.add("award-sparks");
        }
      }
      if(landed)roll(digits,flight,clamp((ms-impact)/countTime));
      frame=requestAnimationFrame(tick);
    }
    aim();
    tick(started);
    window.addEventListener("resize",aim);
    return ()=>{
      cancelAnimationFrame(frame);
      window.removeEventListener("resize",aim);
      card.classList.remove("award-landed");
    };
  },[flight,finish]);

  return <div className="award-stage" ref={overlay} aria-hidden="true">
    <div className="award-backdrop">
      <div className="award-rays"/>
      <div className="award-caption">Round {flight.round+1} winner</div>
      <div className="award-team">{teamName}</div>
    </div>
    <div className="award-amount">
      <GoldPoints points={flight.points}/>
      <i className="award-glint"/><i className="award-glint"/>
    </div>
    <div className="award-impact">
      {Array.from({length:14},(_,i)=><i key={i} style={{
        "--angle":(i*360/14)+"deg","--distance":(8+(i*7)%9)+"vmin"
      } as CSSProperties}/>)}
    </div>
  </div>;
});
