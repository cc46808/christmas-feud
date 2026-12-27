
import { z } from "zod";
export const answerSchema=z.object({text:z.string().trim().min(1).max(100),points:z.number().int().min(0).max(1000)});
export const questionSchema=z.object({prompt:z.string().trim().min(1).max(240),answers:z.array(answerSchema).min(1).max(8)});
const mainMultipliers = [1, 1, 1, 1, 2, 2, 2, 2];
const legacyMultipliers = [1, 1, 2, 3];

export function mainRoundsSchema<T extends z.ZodTypeAny>(question: T) {
 return z.array(question).refine(
  rounds => rounds.length === mainMultipliers.length || rounds.length === legacyMultipliers.length,
  "Provide eight main rounds or a complete four-round game."
 );
}

export function multiplier(round: number, roundCount = mainMultipliers.length) {
 const schedule = roundCount === legacyMultipliers.length ? legacyMultipliers : mainMultipliers;
 return schedule[round] ?? 1;
}

export const configSchema=z.object({
 title:z.string().trim().min(1).max(80),sample:z.boolean(),
 teams:z.array(z.object({name:z.string().trim().min(1).max(40),players:z.array(z.string().max(40)).length(4)})).length(2),
 rounds:mainRoundsSchema(questionSchema),fastMoney:z.array(z.array(questionSchema).length(5)).length(2),
 tiebreakers:z.array(questionSchema).min(1).max(20),library:z.array(questionSchema).max(100),
 durations:z.array(z.number().int().min(5).max(300)).length(2),
 timerVersion:z.literal(2).optional(),
 sounds:z.record(z.string().max(200)).default({})
});
export type Config=z.infer<typeof configSchema>;

export const fastMoneyDefaults = () => ({durations:[60,60], timerVersion:2 as const});

// Mark upgraded settings so hosts can still deliberately select 30 and 35 later.
export function upgradeTimerConfig(config:Config):Config {
 if(config.timerVersion===2) return config;
 if(config.durations[0]===30 && config.durations[1]===35) return {...config,...fastMoneyDefaults()};
 return {...config,timerVersion:2};
}
export type Question=z.infer<typeof questionSchema>;
export const soundLabels = {
  intro: "Intro",
  correct: "Correct answer",
  strike: "Strike",
  win: "Round win",
  timer: "Time’s up",
  repeat: "Repeated answer",
  review: "Answer reveal",
} as const;
export type Sound = keyof typeof soundLabels;
export const soundKinds = Object.keys(soundLabels) as Sound[];
export type FMPlayer={answers:string[];points:(number|null)[];matches:(number|null)[];shown:number[]};
export type FMTeam={players:FMPlayer[];done:boolean};
export type Runtime={
 runId:string;presentation:"board"|"intro"|"intermission";introTeam:number;finalStep:number;fmRoster:number[][];fmStarted:boolean[];
 mode:"lobby"|"main"|"fm"|"final"|"tiebreak";rehearsal:boolean;
 round:number;phase:"faceoff"|"play"|"steal"|"awarded";active:number;faceoff:number;
 revealed:boolean[];strikes:number;strikeAt:number;bank:number;winner:number|null;
 awards:({team:number;points:number}|null)[];adjustments:number[];
 fm:FMTeam[];fmTeam:number;fmPlayer:number;fmQuestion:number;
 fmStage:"ready"|"running"|"paused"|"judge"|"reveal"|"done";deadline:number|null;remaining:number;
 fmTurnSeconds?:number;
 finalRevealed:boolean;champion:number|null;tieIndex:number;tieAttempts:number;
 introPlayed?:boolean;
 sound:{id:string;kind:Sound;at:number}|null;
};
export type RoundAward={id:string;at:number;round:number;team:number;points:number;failedSteal?:true};
export type Game={config:Config;state:Runtime;history:Runtime[];receipts:string[];lastAward?:RoundAward};
export type Command={type:string;[key:string]:unknown};
const clone=<T,>(v:T):T=>structuredClone(v);
const player=():FMPlayer=>({answers:Array(5).fill(""),points:Array(5).fill(null),matches:Array(5).fill(null),shown:Array(5).fill(0)});
export function initialState(rehearsal=false,runId:string=crypto.randomUUID(),roundCount=mainMultipliers.length):Runtime{return{
 runId,presentation:"board",introTeam:0,finalStep:0,fmRoster:[[0,1],[0,1]],fmStarted:[false,false],
 mode:"lobby",rehearsal,round:0,phase:"faceoff",active:0,faceoff:0,revealed:[],strikes:0,strikeAt:0,bank:0,winner:null,
 awards:Array(roundCount).fill(null),adjustments:[0,0],fm:[{players:[player(),player()],done:false},{players:[player(),player()],done:false}],
 fmTeam:0,fmPlayer:0,fmQuestion:0,fmStage:"ready",deadline:null,remaining:0,finalRevealed:false,champion:null,tieIndex:0,tieAttempts:0,sound:null
};}
export function newGame(config:Config):Game{
 const parsed = upgradeTimerConfig(configSchema.parse(config));
 return {config:parsed,state:initialState(false,undefined,parsed.rounds.length),history:[],receipts:[]};
}

export function readSavedGame(document:string):Game {
 const game:Game=JSON.parse(document);
 const old=game.config;
 game.config=upgradeTimerConfig(old);
 if(game.config.durations!==old.durations){
  // Include Undo snapshots. Never restart a timer or change the scale of a live countdown.
  for(const state of [game.state,...game.history]){
   if(state.mode!=="fm") continue;
   if(state.fmStage==="ready") state.remaining=game.config.durations[state.fmPlayer]*1000;
   if(state.fmStage==="running" || state.fmStage==="paused") state.fmTurnSeconds=old.durations[state.fmPlayer];
  }
 }
 return game;
}
export function fmTotal(s:Runtime,team:number){return s.fm[team].players.reduce((sum,p)=>sum+p.points.reduce<number>((n,v)=>n+(v??0),0),0);}
export function totals(s:Runtime){return [0,1].map(t=>s.adjustments[t]+s.awards.reduce((sum,a)=>sum+(a?.team===t?a.points:0),0)+(s.finalRevealed?fmTotal(s,t):0));}
function requireRule(ok:unknown,message:string):asserts ok{if(!ok)throw Error(message);}
function index(value:unknown,max:number){requireRule(Number.isInteger(value)&&Number(value)>=0&&Number(value)<max,"Invalid selection.");return Number(value);}
function text(value:unknown,max:number){requireRule(typeof value==="string"&&value.length<=max,"Invalid text.");return value;}
function points(value:unknown,min=0,max=1000){requireRule(Number.isInteger(value)&&Number(value)>=min&&Number(value)<=max,"Enter a whole-number score in range.");return Number(value);}
function sound(s:Runtime,kind:Sound,id:string,now:number){
 if(kind==="intro")s.introPlayed=true;
 s.sound={id,kind,at:now};
}
export function upgradeState(s:Runtime):Runtime{return{...s,runId:s.runId??"legacy",presentation:s.presentation??"board",introTeam:s.introTeam??0,finalStep:s.finalStep??(s.finalRevealed?3:0),fmRoster:s.fmRoster??[[0,1],[0,1]],fmStarted:s.fmStarted??[s.mode==="final"||s.mode==="tiebreak"||s.fmTeam>0||s.mode==="fm"&&(s.fmPlayer>0||s.fmStage!=="ready"),s.mode==="final"||s.mode==="tiebreak"||s.mode==="fm"&&s.fmTeam===1&&(s.fmPlayer>0||s.fmStage!=="ready")]};}
export function normalize(s:Runtime,now:number):Runtime{const out=clone(upgradeState(s));if(out.mode==="fm"&&out.fmStage==="running"&&out.deadline!==null&&now>=out.deadline){out.fmStage="judge";out.remaining=0;out.deadline=null;}return out;}
// Work from the bottom up for ties. Custom surveys need not be sorted by points.
export function nextRemainingAnswer(answers: Question["answers"], revealed: boolean[]) {
  let next = -1;
  for (let i = answers.length - 1; i >= 0; i--) {
    if (!revealed[i] && (next === -1 || answers[i].points < answers[next].points)) next = i;
  }
  return next;
}

export function applyCommand(input:Game,cmd:Command,id:string,now=Date.now()):Game{
 requireRule(typeof id==="string"&&id.length>=8&&id.length<=100,"Invalid command ID.");
 if(input.receipts.includes(id))return input;
 const g=clone(input),before=clone(upgradeState(g.state));g.state=normalize(g.state,now);const s=g.state,c=g.config;
 if(before.mode==="fm"&&before.fmStage==="running"&&before.deadline!==null&&now>=before.deadline){s.sound={id:"expiry-"+before.deadline,kind:"timer",at:before.deadline};}
 requireRule(s.presentation==="board"||["PRESENTATION","UNDO","SOUND","STOP_SOUND","SAVE_CONFIG","RESET","FM_ROSTER"].includes(cmd.type),"Return to the board before continuing gameplay.");
 const main=()=>requireRule(s.mode==="main","Open a main round first.");
 const fm=()=>requireRule(s.mode==="fm","Open Fast Money first.");
 const p=()=>s.fm[s.fmTeam].players[s.fmPlayer];
 const emit=(kind:Sound)=>sound(s,kind,id,now);
 const requireReviewComplete=()=>requireRule(!s.revealed.includes(false),"Show all remaining answers before continuing.");
 let history=true;
 switch(cmd.type){
 case "SAVE_CONFIG": {
  requireRule(s.mode==="lobby","Finish or reset the game before editing questions.");
  const next = upgradeTimerConfig(configSchema.parse(cmd.config));
  // A reset can be undone, but its saved board and awards belong to the previous questions.
  if (JSON.stringify([c.rounds,c.fastMoney,c.tiebreakers]) !== JSON.stringify([next.rounds,next.fastMoney,next.tiebreakers])) {
   g.history = [];
   s.awards = Array(next.rounds.length).fill(null);
  }
  g.config = next;
  history = false;
  break;
 }
 case "RESET":g.state=initialState(cmd.rehearsal===true,id,c.rounds.length);break;
 case "PRESENTATION":{requireRule(["board","intro","intermission"].includes(String(cmd.view)),"Invalid presentation.");if(cmd.view==="intro")requireRule(s.mode==="lobby","Team introductions are available before the game starts.");if(cmd.view==="intermission"&&s.fmStage==="running"&&s.deadline!==null){s.remaining=Math.max(0,s.deadline-now);s.deadline=null;s.fmStage="paused";}s.presentation=cmd.view as Runtime["presentation"];
  if(cmd.view==="intro"){
   s.introTeam=index(cmd.team,2);
   emit("intro");
  }else if(cmd.view==="intermission")s.sound=null;
  break;
 }
 case "FM_ROSTER":{const t=index(cmd.team,2);requireRule(!s.fmStarted[t],"Contestants are locked after their team’s first timer starts.");requireRule(Array.isArray(cmd.players)&&cmd.players.length===2,"Choose two contestants.");const a=index(cmd.players[0],4),b=index(cmd.players[1],4);requireRule(a!==b,"Choose two different players.");s.fmRoster[t]=[a,b];break;}
 case "START":requireRule(s.mode==="lobby","Game already started.");s.mode="main";s.revealed=c.rounds[0].answers.map(()=>false);if(!s.introPlayed)emit("intro");break;
 case "FACEOFF":main();requireRule(s.phase==="faceoff","Face-off is already settled.");s.faceoff=index(cmd.team,2);s.active=cmd.pass===true?1-s.faceoff:s.faceoff;s.phase="play";if(s.sound?.kind==="intro")s.sound=null;break;
 case "REVEAL_ALL": // An older host tab can still request a review. Limit it to one answer.
 case "REVEAL":{
  main();
  const answers = c.rounds[s.round].answers;
  if (s.phase === "awarded") {
   const next = nextRemainingAnswer(answers, s.revealed);
   requireRule(next !== -1, "All answers are already shown.");
   requireRule(cmd.type === "REVEAL_ALL" || cmd.answer === next, "Show the lowest remaining answer first.");
   s.revealed[next] = true;
   emit("review");
   break;
  }
  requireRule(cmd.type === "REVEAL", "Award the round before revealing remaining answers.");
  requireRule(s.phase !== "steal", "Resolve the steal before revealing extra answers.");
  const i = index(cmd.answer, answers.length);
  requireRule(!s.revealed[i], "Answer is already revealed.");
  s.revealed[i] = true;
  s.bank += answers[i].points;
  emit("correct");
  break;
 }
 case "STRIKES":main();requireRule(s.phase==="play"||s.phase==="steal","Strikes are available during play.");s.strikes=points(cmd.count,0,3);s.strikeAt=now;s.phase=s.strikes===3?"steal":"play";if(s.strikes>before.strikes)emit("strike");break;
 case "AWARD":main();requireRule(s.phase==="play","Use the steal result controls after three strikes.");requireRule(!s.awards[s.round],"This round was already awarded.");s.winner=index(cmd.team,2);s.awards[s.round]={team:s.winner,points:s.bank*multiplier(s.round,c.rounds.length)};s.phase="awarded";emit("win");break;
 case "STEAL":main();requireRule(s.phase==="steal"&&!s.awards[s.round],"No steal is pending.");s.winner=cmd.success===true?1-s.active:s.active;
  if(cmd.success===true){const a=index(cmd.answer,c.rounds[s.round].answers.length);requireRule(!s.revealed[a],"A steal must name an unrevealed answer.");s.revealed[a]=true;}
  s.awards[s.round]={team:s.winner,points:s.bank*multiplier(s.round,c.rounds.length)};s.phase="awarded";emit(cmd.success===true?"win":"strike");break;
 case "NEXT_ROUND":
   main();
   requireRule(s.phase==="awarded","Award the round first.");
   requireRule(s.round+1<c.rounds.length,"All main rounds are complete.");
   requireReviewComplete();
   s.round++;
   s.phase="faceoff";
   s.revealed=c.rounds[s.round].answers.map(()=>false);
   s.bank=0;s.strikes=0;s.strikeAt=0;s.winner=null;
   emit("intro");
   break;
 case "ADJUST_SCORE":{const team=index(cmd.team,2);s.adjustments[team]+=points(cmd.delta,-100000,100000);if(s.finalRevealed&&s.mode==="final"){const n=totals(s);s.champion=n[0]===n[1]?null:n[0]>n[1]?0:1;}break;}
 case "FM_BEGIN":requireRule(s.mode==="main"&&s.round===c.rounds.length-1&&s.phase==="awarded","Complete all main rounds first.");requireReviewComplete();s.mode="fm";s.fmTeam=0;s.fmPlayer=0;s.fmQuestion=0;s.fmStage="ready";s.remaining=c.durations[0]*1000;break;
 case "FM_START":
  fm();requireRule(s.fmStage==="ready","The player is not ready to start.");
  s.fmStarted[s.fmTeam]=true;s.fmStage="running";s.fmTurnSeconds=c.durations[s.fmPlayer];
  s.remaining=s.fmTurnSeconds*1000;s.deadline=now+s.remaining;break;
 case "FM_CAPTURE":fm();requireRule(cmd.runId===undefined||cmd.runId===s.runId,"This response belongs to an earlier game run.");requireRule(cmd.team===undefined||cmd.team===s.fmTeam,"Review this response: the team has changed.");requireRule(cmd.player===undefined||cmd.player===s.fmPlayer,"Review this response: the contestant has changed.");requireRule(cmd.expectedAnswer===undefined||cmd.expectedAnswer===p().answers[index(cmd.question,5)],"Review this response: the saved answer changed on another screen.");requireRule(["running","paused","judge"].includes(s.fmStage),"Answers cannot be edited during a reveal.");p().answers[index(cmd.question,5)]=text(cmd.answer,100);history=false;break;
 case "FM_NAV":fm();requireRule(["running","paused","ready"].includes(s.fmStage),"Question navigation is only available before or during the timer.");s.fmQuestion=index(cmd.question,5);history=false;break;
 case "FM_PASS":fm();requireRule(s.fmStage==="running"||s.fmStage==="paused","Start the timer first.");p().answers[s.fmQuestion]="";s.fmQuestion=(s.fmQuestion+1)%5;history=false;break;
 case "FM_REPEAT":fm();requireRule(s.fmPlayer===1&&s.fmStage==="running","Repeat is available during player 2’s timer.");p().answers[s.fmQuestion]="";emit("repeat");history=false;break;
 case "FM_PAUSE":fm();requireRule(s.fmStage==="running"&&s.deadline,"Timer is not running.");s.remaining=Math.max(0,s.deadline-now);s.deadline=null;s.fmStage="paused";break;
 case "FM_RESUME":fm();requireRule(s.fmStage==="paused","Timer is not paused.");s.deadline=now+s.remaining;s.fmStage="running";break;
 case "FM_STOP":fm();requireRule(["running","paused","judge"].includes(s.fmStage),"Timer is not active.");s.deadline=null;s.remaining=0;s.fmStage="judge";if(!(before.fmStage==="running"&&before.deadline!==null&&now>=before.deadline))emit("timer");break;
 case "FM_SCORE":{
  fm();requireRule(s.fmStage==="judge","Score answers before starting the reveal.");const q=index(cmd.question,5);
  if(cmd.match===null){p().matches[q]=null;p().points[q]=points(cmd.points);}
  else{const a=index(cmd.match,c.fastMoney[s.fmTeam][q].answers.length);p().matches[q]=a;p().points[q]=c.fastMoney[s.fmTeam][q].answers[a].points;}
  break;
 }
 case "FM_REVEAL_BEGIN":fm();requireRule(s.fmStage==="judge"&&p().points.every(v=>v!==null),"Assign points to all five answers first.");s.fmStage="reveal";break;
 case "FM_REVEAL":{
  fm();requireRule(s.fmStage==="reveal","Start the answer reveal first.");const q=index(cmd.question,5);requireRule(p().shown[q]<2,"Answer and points are already visible.");p().shown[q]++;
  emit(p().shown[q]===1?"review":p().points[q]===0?"strike":"correct");break;
 }
 case "FM_NEXT":fm();requireRule(s.fmStage==="reveal"&&p().shown.every(v=>v===2),"Reveal all answers and points first.");
  if(s.fmPlayer===0){s.fmPlayer=1;s.fmQuestion=0;s.fmStage="ready";s.remaining=c.durations[1]*1000;}
  else{s.fm[s.fmTeam].done=true;if(s.fmTeam===0){s.fmTeam=1;s.fmPlayer=0;s.fmQuestion=0;s.fmStage="ready";s.remaining=c.durations[0]*1000;}else{s.fmStage="done";s.mode="final";}}
  break;
 case "FINAL_REVEAL":requireRule(s.mode==="final"&&s.fm.every(t=>t.done)&&s.finalStep<3,"The final reveal is complete or Fast Money is unfinished.");s.finalStep++;if(s.finalStep===1)s.finalRevealed=true;if(s.finalStep===3){const score=totals(s);s.champion=score[0]===score[1]?null:score[0]>score[1]?0:1;emit("win");}else emit("correct");break;
 case "TIE_BEGIN":requireRule(s.mode==="final"&&s.finalStep===3&&s.finalRevealed&&totals(s)[0]===totals(s)[1],"A tiebreaker is only needed for a tied final score.");s.mode="tiebreak";s.tieAttempts=0;break;
 case "TIE_FACEOFF":requireRule(s.mode==="tiebreak"&&s.tieAttempts===0,"Select the face-off winner before answers.");s.active=index(cmd.team,2);s.tieAttempts=1;break;
 case "TIE_RESULT":requireRule(s.mode==="tiebreak"&&s.tieAttempts>0,"Select the face-off winner first.");
  if(cmd.correct===true){s.champion=s.active;s.mode="final";emit("win");}
  else{emit("strike");if(s.tieAttempts===1){s.active=1-s.active;s.tieAttempts=2;}else{requireRule(s.tieIndex+1<c.tiebreakers.length,"No unused tiebreaker remains. Add a question using the tiebreaker control.");s.tieIndex++;s.tieAttempts=0;}}
  break;
 case "TIE_ADD":requireRule(s.mode==="tiebreak","Only available during a tiebreaker.");requireRule(c.tiebreakers.length<20,"Maximum tiebreakers reached.");c.tiebreakers.push(questionSchema.parse(cmd.question));break;
 case "SOUND":requireRule(typeof cmd.kind==="string"&&soundKinds.includes(cmd.kind as Sound),"Unknown sound.");emit(cmd.kind as Sound);history=false;break;
 case "STOP_SOUND":s.sound=null;history=false;break;
 case "UNDO":{
   requireRule(g.history.length>0,"Nothing to undo.");
   // Restore the bank, awards, phase, winner and answers as a single snapshot.
   // Transient effects must not replay, even when the last strike was recent.
   const restored=upgradeState(g.history.pop()!);
   restored.sound=null;
   restored.strikeAt=0;
   if(restored.fmStage==="running"){
     restored.fmStage="paused";
     restored.remaining=Math.max(0,(restored.deadline??now)-now);
     restored.deadline=null;
   }
   g.state=restored;
   history=false;
   break;
 }
 default:throw Error("Unknown command.");
 }
 // Keep this cue outside undo history. It must survive answer reviews, never be restored by Undo.
 if(cmd.type==="AWARD"||cmd.type==="STEAL"){
   const award=s.awards[s.round]!;
   g.lastAward={id,at:now,round:s.round,...award};
   if(cmd.type==="STEAL"&&cmd.success!==true)g.lastAward.failedSteal=true;
 }else if(cmd.type==="UNDO"||cmd.type==="RESET"||cmd.type==="ADJUST_SCORE"){
   delete g.lastAward;
 }
 if(history){g.history.push(before);if(g.history.length>60)g.history.shift();}
 g.receipts.push(id);g.receipts=g.receipts.slice(-128);return g;
}

type FastMoneyCell = {answer:string|null; points:number|null; topAnswer?:true};

function fastMoneyCell(player:FMPlayer, question:number, visible=true):FastMoneyCell {
 const shown=visible ? player.shown[question] : 0;
 const cell:FastMoneyCell={
  answer:shown>0 ? player.answers[question] || "Pass" : null,
  points:shown===2 ? player.points[question] : null
 };
 // Only a revealed #1 survey match earns gold. Manual scores can have the same value.
 if(cell.points!==null && player.matches[question]===0) cell.topAnswer=true;
 return cell;
}

export function displaySnapshot(g:Game,revision:number,now=Date.now()){
 const s=normalize(g.state,now),c=g.config,score=totals(s).map((total,t)=>s.finalRevealed&&s.finalStep<=t?total-fmTotal(s,t):total);
 // Project only the revealed parts of a board. Survey prompts stay on the host.
 const answers=s.mode==="main" && s.presentation==="board"
  ? c.rounds[s.round].answers.map((a,i)=>({
    rank:i+1, text:s.revealed[i]?a.text:null, points:s.revealed[i]?a.points:null
   }))
  : [];
 let fmRows:{first:FastMoneyCell;second:FastMoneyCell}[]=[];
 if(s.mode==="fm" && s.fmStage==="reveal" && s.presentation==="board"){
   const [a,b]=s.fm[s.fmTeam].players;
   // Player 1's completed column returns as soon as Player 2's reveal opens.
   fmRows=Array.from({length:5},(_,i)=>({
    first:fastMoneyCell(a,i),
    second:fastMoneyCell(b,i,s.fmPlayer===1)
   }));
 }
 return {revision,serverNow:now,title:c.title,teams:c.teams.map(t=>({name:t.name})),presentation:s.presentation,introTeam:s.introTeam,introPlayers:s.presentation==="intro"?c.teams[s.introTeam].players:[],finalStep:s.finalStep,fmNames:s.fmRoster[s.fmTeam].map((i,p)=>c.teams[s.fmTeam].players[i]||"Player "+(p+1)),mode:s.mode,rehearsal:s.rehearsal,round:s.round,roundCount:c.rounds.length,phase:s.phase,active:s.active,
 // Keep the blank field for older TV clients.
 question:"",answers,bank:s.bank*multiplier(s.round,c.rounds.length),multiplier:s.mode==="main"?multiplier(s.round,c.rounds.length):1,strikes:s.strikes,strikeAt:s.strikeAt,
 scores:score,lastAward:g.lastAward??null,winner:s.winner,champion:s.finalStep===3?s.champion:null,finalRevealed:s.finalRevealed,
  fmTeam:s.fmTeam,fmPlayer:s.fmPlayer,fmQuestion:s.fmQuestion,fmStage:s.fmStage,
  fmDuration:(s.fmStage==="running"||s.fmStage==="paused")?s.fmTurnSeconds??c.durations[s.fmPlayer]:c.durations[s.fmPlayer],
  deadline:s.deadline,remaining:s.remaining,
 expiry:g.state.mode==="fm"&&g.state.deadline!==null&&now>=g.state.deadline?g.state.deadline:null,
  fmRows,fmVisibleTotal:fmRows.reduce((n,r)=>n+(r.first.points??0)+(r.second.points??0),0),
 fmTotals:s.finalRevealed?[s.finalStep>=1?fmTotal(s,0):null,s.finalStep>=2?fmTotal(s,1):null]:null,sound:s.sound,sounds:c.sounds,tieAttempts:s.tieAttempts};
}
export type Snapshot=ReturnType<typeof displaySnapshot>;
