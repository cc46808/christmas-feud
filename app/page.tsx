"use client";
import MyGames from "@/components/game/my-games";
import { RankBadge } from "@/components/game/survey-board";
import { HomeLink, Logo } from "@/components/game/brand";
import { useState } from "react";
import { Monitor, Play, ArrowUpRight, Settings2, Smartphone, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
export default function Home() {
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function create(){setBusy(true);setError("");try{const r=await fetch('/api/games',{method:'POST'});const d=await r.json() as {error?:string;id:string;secret:string};if(!r.ok)throw Error(d.error||'Could not create game');location.href='/host/'+d.id+'#'+d.secret;}catch(e){setError(String(e));setBusy(false);}}
 return <main className="home-shell"><header className="site-header"><HomeLink/><span className="season-label">THE FAMILY CHRISTMAS TRADITION</span><a className="quiet-link" href="/display">Open TV board <ArrowUpRight size={16}/></a></header>
 <section className="home-stage"><div className="home-copy"><span className="eyebrow"><Sparkles size={15}/> YOUR FAMILY. YOUR GAME SHOW.</span><h1>A little rivalry.<br/>A lot of <em>Christmas.</em></h1><p>Host a Christmas game night from your phone. Put the board on the TV and bring on the teams.</p><div className="home-actions"><Button className="gold-button" onClick={create} disabled={busy}><Play size={18}/>{busy?'Preparing your game…':'Create a game'}</Button><a href="#how-it-works" className="quiet-link">How to play</a></div>{error&&<p role="alert" className="error">{error}</p>}<div className="feature-line"><span>2 teams</span><i/><span>8 rounds</span><i/><span>2 Fast Money rounds</span></div><MyGames/></div>
 <div className="preview-stage"><Logo/><div className="mini-board"><div className="mini-question">ROUND 1 · FACE-OFF</div>{['Coat','Gloves','',''].map((a,i)=><div className={'answer-tile '+(a?'revealed':'')} key={i}>{a?<><span>{a}</span><b>{[38,28][i]}</b></>:<RankBadge rank={i+1}/>}</div>)}</div><div className="preview-caption"><span className="live-dot"/> BIG SCREEN. BIG CHRISTMAS ENERGY.</div></div></section>
 <section className="setup-strip" id="how-it-works"><div><span className="step-icon"><Settings2/></span><div><b>Make it your game</b><p>Add questions, answers, and your teams.</p></div></div><div><span className="step-icon"><Smartphone/></span><div><b>You’re in control</b><p>Reveal answers and score from your phone.</p></div></div><div><span className="step-icon"><Monitor/></span><div><b>Give it the big screen</b><p>Open the TV board on your laptop.</p></div></div></section>
 <footer className="home-footer"><span>Made for the people around your Christmas tree.</span><form autoComplete="off" onSubmit={event=>{
   event.preventDefault();
   const code=String(new FormData(event.currentTarget).get("code") ?? "").trim().toUpperCase();
   if(!/^[A-Z0-9]{4}$/.test(code))return;
   event.currentTarget.reset();
   location.href="/display#"+code;
 }}><label htmlFor="tv-code">4-character TV code</label><input id="tv-code" name="code" placeholder="TV code" className="uppercase" autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false} minLength={4} maxLength={4} pattern="[A-Za-z0-9]{4}" title="Enter four letters or numbers" required/><Button type="submit" variant="outline">Connect TV</Button></form></footer></main>;
}