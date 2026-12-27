
import test from "node:test";
import assert from "node:assert/strict";
import {newGame,readSavedGame,upgradeTimerConfig,applyCommand,displaySnapshot,totals,fmTotal,configSchema,upgradeState} from "../lib/game.ts";
import {sampleConfig} from "../lib/sample.ts";
import {exportCSV,importCSV,parseCSV} from "../lib/csv.ts";
import {emptyFrame,finishMissClip,newScoreFlight,nextFrame,reelStep,visibleFrame} from "../lib/round-award.ts";
import {isGuideRole,printGuide} from "../lib/print-guide.ts";
import {gamePrefix,gameStage,parseHostLink,rememberGame,savedGames} from "../lib/my-games.ts";
import {newTVCode,allocateTVCode} from "../lib/tv-code.ts";

test("TV codes contain four readable characters including a letter and a number", () => {
  for (let i=0; i<256; i++) {
    const code = newTVCode();
    assert.match(code, /^[A-HJ-NP-Z2-9]{4}$/);
    assert.match(code, /[A-Z]/);
    assert.match(code, /[0-9]/);
  }
});

test("TV pairing retries collisions and uses the code reserved by another host tab", async () => {
  let attempts = 0;
  const reserved = await allocateTVCode(async () => ++attempts === 1 ? null : "J7TY");
  assert.equal(reserved,"J7TY");
  assert.equal(attempts,2);
  await assert.rejects(allocateTVCode(async () => null), /assign a TV code/);
  await assert.rejects(allocateTVCode(async () => {throw Error("storage unavailable")}), /storage unavailable/);
});

function harness(config=sampleConfig()){let g=newGame(config),count=0;return {get game(){return g;},run(type,args={},now=1000){g=applyCommand(g,{type,...args},"command-"+(++count),now);return g;},snapshot(now=1000){return displaySnapshot(g,count,now);}}}
function finishReview(h) {
  const {round, revealed} = h.game.state;
  const answers = h.game.config.rounds[round].answers;
  const hidden = answers.map((_, i) => i).filter(i => !revealed[i]);
  hidden.sort((i,j) => answers[i].points - answers[j].points || j - i);
  for (const answer of hidden) h.run("REVEAL", {answer});
}

function mainRounds(h) {
  h.run("START");
  for (let r = 0; r < 8; r++) {
    h.run("FACEOFF", {team: 0});
    h.run("REVEAL", {answer: 0});
    h.run("AWARD", {team: r % 2});
    finishReview(h);
    if (r < 7) h.run("NEXT_ROUND");
  }
}

function localGameStore(){
  const data = new Map();
  return {
    get length(){return data.size;},
    key(index){return [...data.keys()][index] ?? null;},
    getItem(key){return data.get(key) ?? null;},
    setItem(key,value){data.set(key,value);},
    removeItem(key){data.delete(key);}
  };
}

const firstGame = {
  id:"00000000-0000-4000-a000-000000000001",secret:"a".repeat(64),
  title:"Christmas",stage:"Round 3 of 8",code:"A2BC",lastPlayed:1000
};

test("My Games keeps an original and a copy separate, newest first, and ignores damaged entries",()=>{
  const local=localGameStore();
  const copy={...firstGame,id:firstGame.id.slice(0,-1)+"2",secret:"b".repeat(64),code:"7XYZ",stage:"Setup",lastPlayed:2000};
  assert(rememberGame(firstGame,true,local));
  assert(rememberGame(copy,true,local));
  local.setItem(gamePrefix+"bad","{");
  local.setItem(gamePrefix+"wrong-id",JSON.stringify(firstGame));
  local.setItem("other",JSON.stringify(copy));
  assert.deepEqual(savedGames(local),[copy,firstGame]);
  const renamed={...firstGame,title:"New name",lastPlayed:3000};
  assert(rememberGame(renamed,false,local));
  assert.deepEqual(savedGames(local),[renamed,copy]);
  local.removeItem(gamePrefix+copy.id);
  rememberGame(copy,false,local);
  assert.deepEqual(savedGames(local),[renamed]);
  rememberGame(copy,true,local);
  assert.deepEqual(savedGames(local),[renamed,copy]);
});

test("My Games accepts only complete host links for this site and tolerates unavailable storage",()=>{
  const root="https://example.test";
  const host="/host/"+firstGame.id+"#"+firstGame.secret;
  assert.equal(parseHostLink(" "+root+host+" ",root),host);
  for(const link of [root+"/display#A2BC",root+host.split("#")[0],root+".invalid"+host,
    "javascript:alert(1)",root+host+"?more",root+"/host/invalid#"+firstGame.secret]){
    assert.equal(parseHostLink(link,root),null);
  }
  const local=localGameStore();
  assert.equal(rememberGame({...firstGame,secret:""},true,local),false);
  assert.deepEqual(savedGames(local),[]);
  assert.equal(rememberGame(firstGame,true,{setItem(){throw Error("Storage disabled");}}),false);
});

test("My Games labels the current stage without revealing survey answers",()=>{
  const h=harness();
  assert.equal(gameStage(h.game.state,8),"Setup");
  mainRounds(h);
  assert.equal(gameStage(h.game.state,8),"Round 8 of 8");
  h.run("FM_BEGIN");
  assert.equal(gameStage(h.game.state,8),"Fast Money 1 of 2");
});

test("MC guides give each prompt its saved answer count without exposing answers or points",()=>{
  const config=sampleConfig();
  config.rounds[2].prompt="Edited third round";
  config.rounds[2].answers.push({text:"Another answer",points:0});
  config.fastMoney[1][0].answers.pop();
  config.tiebreakers[0].answers=config.tiebreakers[0].answers.slice(0,2);
  config.library=[{prompt:"Spare question",answers:[{text:"Never in the MC guide",points:987}]}];
  const mc=printGuide(config,"mc");
  const printed=[...mc.rounds,...mc.fastMoney.flatMap(group=>group.questions),...mc.tiebreakers,...mc.library];
  const all=[...config.rounds,...config.fastMoney.flat(),...config.tiebreakers,...config.library];
  assert.deepEqual(printed,all.map(q=>({prompt:q.prompt,answerCount:q.answers.length})));
  assert.deepEqual(mc.fastMoney.map(group=>group.team),config.teams.map(team=>team.name));
  assert.doesNotMatch(JSON.stringify(mc),/Never in the MC guide|"answers"|"points"/);
  assert.equal(isGuideRole("mc"),true);
  assert.equal(isGuideRole("judges"),true);
  assert.equal(isGuideRole("other"),false);
});

test("judges' guides keep original ranks and values through double points, Fast Money and tiebreakers",()=>{
  const config=sampleConfig();
  config.rounds[4].answers.push({text:"Last place",points:0});
  const guide=printGuide(config,"judges");
  assert.deepEqual(guide.rounds,config.rounds);
  assert.deepEqual(guide.fastMoney.map(team=>team.questions),config.fastMoney);
  assert.deepEqual(guide.tiebreakers,config.tiebreakers);
  assert.equal(guide.rounds[4].answers.at(-1).points,0);
  config.rounds=config.rounds.slice(0,4);
  assert.equal(printGuide(config,"mc").rounds.length,4);
  assert.deepEqual(printGuide(config,"judges").rounds,config.rounds);
});

test("the Christmas survey uses every prompt once and keeps raw values on the board", () => {
  const h = harness();
  const {rounds, fastMoney, tiebreakers} = h.game.config;
  const survey = [...rounds, ...fastMoney.flat(), ...tiebreakers];
  assert.deepEqual([rounds.length, ...fastMoney.map(set => set.length), tiebreakers.length], [8, 5, 5, 2]);
  assert.equal(new Set(survey.map(q => q.prompt)).size, 20);
  for (const question of survey) {
    assert.equal(question.answers.length, 5);
    assert.equal(question.answers.reduce((sum, answer) => sum + answer.points, 0), 100);
  }
  h.run("START");
  for (const [index, question] of rounds.entries()) {
    assert.equal(h.snapshot().roundCount, 8);
    assert.equal(h.snapshot().multiplier, index < 4 ? 1 : 2);
    h.run("FACEOFF", {team: 0});
    h.run("REVEAL", {answer: 0});
    const rawPoints = question.answers[0].points;
    assert.equal(h.snapshot().answers[0].points, rawPoints);
    const bank = rawPoints * (index < 4 ? 1 : 2);
    assert.equal(h.snapshot().bank, bank);
    h.run("STRIKES", {count: 3});
    h.run("STEAL", {success: true, answer: 1});
    assert.deepEqual(h.game.state.awards[index], {team: 1, points: bank});
    if (index === 7) assert.throws(() => h.run("FM_BEGIN"), /remaining answers/);
    finishReview(h);
    assert.equal(h.snapshot().bank, bank);
    assert.deepEqual(h.game.state.awards[index], {team: 1, points: bank});
    if (index < 7) {
      assert.throws(() => h.run("FM_BEGIN"));
      h.run("NEXT_ROUND");
    }
  }
  assert.throws(() => h.run("NEXT_ROUND"));
  h.run("FM_BEGIN");
  assert.equal(h.snapshot().multiplier, 1);
  h.run("RESET");
  assert.deepEqual(h.game.state.awards, Array(8).fill(null));
});

test("four-round backups keep their scoring and can switch surveys after reset", () => {
  const legacy = sampleConfig();
  legacy.rounds = legacy.rounds.slice(0, 4);
  const h = harness(importCSV(exportCSV(legacy), sampleConfig()));
  assert.equal(h.snapshot().roundCount, 4);
  assert.equal(h.game.state.awards.length, 4);
  h.run("START");
  for (const [round, factor] of [1, 1, 2, 3].entries()) {
    assert.equal(h.snapshot().multiplier, factor);
    h.run("FACEOFF", {team: 0});
    h.run("REVEAL", {answer: 0});
    h.run("AWARD", {team: 0});
    assert.equal(h.game.state.awards[round].points, legacy.rounds[round].answers[0].points * factor);
    finishReview(h);
    if (round < 3) h.run("NEXT_ROUND");
  }
  h.run("FM_BEGIN");
  h.run("RESET", {rehearsal: true});
  assert.equal(h.game.state.awards.length, 4);
  h.run("SAVE_CONFIG", {config: sampleConfig()});
  assert.equal(h.game.state.awards.length, 8);
  assert.equal(h.game.state.rehearsal, true);
  assert.throws(() => h.run("UNDO"));
  const incomplete = sampleConfig();
  incomplete.rounds.pop();
  assert.equal(configSchema.safeParse(incomplete).success, false);
  assert.equal(draftSchema.safeParse(incomplete).success, false);
});
function completeFM(h){h.run("FM_BEGIN");for(let t=0;t<2;t++)for(let p=0;p<2;p++){h.run("FM_START");for(let q=0;q<5;q++)h.run("FM_CAPTURE",{question:q,answer:"Spoken "+t+p+q});h.run("FM_STOP");for(let q=0;q<5;q++)h.run("FM_SCORE",{question:q,match:null,points:10});h.run("FM_REVEAL_BEGIN");for(let q=0;q<5;q++){h.run("FM_REVEAL",{question:q});h.run("FM_REVEAL",{question:q});}h.run("FM_NEXT");}}
test("only the last four banks are doubled and awards cannot be repeated",()=>{const h=harness();mainRounds(h);assert.deepEqual(h.game.state.awards.map(a=>a.points),[46,40,38,44,76,88,82,96]);assert.deepEqual(totals(h.game.state),[242,268]);assert.throws(()=>h.run("AWARD",{team:1}));});
test("steal awards only the frozen revealed bank",()=>{const h=harness();h.run("START");h.run("REVEAL",{answer:0});h.run("FACEOFF",{team:0,pass:true});h.run("REVEAL",{answer:1});h.run("STRIKES",{count:3});assert.throws(()=>h.run("REVEAL",{answer:2}));h.run("STEAL",{success:true,answer:2});assert.deepEqual(h.game.state.awards[0],{team:0,points:77});h.run("REVEAL_ALL");assert.equal(h.game.state.bank,77);assert.deepEqual(totals(h.game.state),[77,0]);});
test("failed steal keeps bank with playing team",()=>{const h=harness();h.run("START");h.run("FACEOFF",{team:1});h.run("REVEAL",{answer:0});h.run("STRIKES",{count:3});h.run("STEAL",{success:false});assert.deepEqual(totals(h.game.state),[0,46]);});
test("undo restores awards, strikes, reveals and reset",()=>{const h=harness();h.run("START");h.run("FACEOFF",{team:0});h.run("REVEAL",{answer:0});h.run("AWARD",{team:0});h.run("UNDO");assert.deepEqual(totals(h.game.state),[0,0]);assert.equal(h.game.state.phase,"play");h.run("STRIKES",{count:3});h.run("UNDO");assert.equal(h.game.state.strikes,0);h.run("RESET",{rehearsal:true});h.run("UNDO");assert.equal(h.game.state.bank,46);});
test("same command ID is idempotent and cannot duplicate an award",()=>{let g=newGame(sampleConfig());g=applyCommand(g,{type:"START"},"unique-001");const duplicate=applyCommand(g,{type:"START"},"unique-001");assert.equal(duplicate,g);});
test("survey prompts stay on the host through all rounds, Fast Money and sudden death", () => {
  const config = sampleConfig();
  const questions = [...config.rounds, ...config.fastMoney.flat(), ...config.tiebreakers];
  questions.forEach((q,i) => { q.prompt = "PRIVATE_SURVEY_PROMPT_" + i; });
  const host = harness(config);

  // Check the full TV response after every action, including the answer reveals.
  function run(type, args) {
    host.run(type, args);
    const tv = host.snapshot();
    assert.equal(tv.question, "", type);
    assert(!JSON.stringify(tv).includes("PRIVATE_SURVEY_PROMPT_"), type);
    return tv;
  }

  mainRounds({run, get game() {return host.game;}});
  completeFM({run});
  const [a,b] = totals(host.game.state);
  if (a !== b) run("ADJUST_SCORE", {team:0, delta:b-a});
  for (let i=0; i<3; i++) run("FINAL_REVEAL");
  assert.equal(run("TIE_BEGIN").mode, "tiebreak");
  assert.equal(run("TIE_FACEOFF", {team:1}).active, 1);
  assert.equal(run("TIE_RESULT", {correct:false}).active, 0);
  run("TIE_RESULT", {correct:false});
  assert.equal(host.game.state.tieIndex, 1);
  assert.deepEqual(host.game.config, config);
});

test("all four Fast Money turns start with a full 60 seconds", () => {
  const h=harness();
  mainRounds(h);
  h.run("FM_BEGIN");
  for(const team of [0,1])for(const player of [0,1]){
    const ready=h.snapshot();
    assert.equal(ready.fmTeam,team);
    assert.equal(ready.fmPlayer,player);
    assert.equal(ready.fmDuration,60);
    assert.equal(ready.remaining,60000);
    h.run("FM_START",{},1000);
    assert.equal(h.snapshot(60999).fmStage,"running");
    assert.equal(h.snapshot(61000).fmStage,"judge");
    h.run("FM_STOP",{},61000);
    for(let q=0;q<5;q++)h.run("FM_SCORE",{question:q,match:null,points:0});
    h.run("FM_REVEAL_BEGIN");
    for(let q=0;q<5;q++){
      h.run("FM_REVEAL",{question:q});
      h.run("FM_REVEAL",{question:q});
    }
    h.run("FM_NEXT");
  }
});

test("saved settings and copies upgrade the old defaults once and keep custom timers",()=>{
  const old=sampleConfig();
  delete old.timerVersion;
  old.durations=[30,35];
  const upgraded=upgradeTimerConfig(old);
  assert.deepEqual(upgraded.durations,[60,60]);
  assert.deepEqual(newGame(old).config.durations,[60,60]);
  assert.deepEqual(upgradeTimerConfig({...old,durations:[30,45]}).durations,[30,45]);
  const h=harness(upgraded);
  h.run("SAVE_CONFIG",{config:{...upgraded,durations:[30,35]}});
  assert.deepEqual(readSavedGame(JSON.stringify(h.game)).config.durations,[30,35]);
});

test("upgrading a saved game protects running and paused turns and updates ready turns, including Undo",()=>{
  const h=harness();
  mainRounds(h);
  h.game.config.durations=[30,35];
  delete h.game.config.timerVersion;
  h.run("FM_BEGIN");
  const load=()=>readSavedGame(JSON.stringify(h.game));
  assert.equal(load().state.remaining,60000);
  h.run("FM_START",{},1000);
  delete h.game.state.fmTurnSeconds;
  const running=load();
  assert.deepEqual(running.config.durations,[60,60]);
  assert.deepEqual(totals(running.state),totals(h.game.state));
  assert.equal(running.state.deadline,31000);
  assert.equal(displaySnapshot(running,1,2000).fmDuration,30);
  h.run("FM_PAUSE",{},5000);
  const paused=load();
  assert.equal(paused.state.remaining,26000);
  assert.equal(displaySnapshot(paused,2,5100).fmDuration,30);
  const resumed=applyCommand(paused,{type:"FM_RESUME"},"resume-old",6000);
  assert.equal(resumed.state.deadline,32000);
  const ready=applyCommand(running,{type:"UNDO"},"undo-start",2000);
  assert.equal(ready.state.fmStage,"ready");
  assert.equal(ready.state.remaining,60000);
  const restart=applyCommand(ready,{type:"FM_START"},"new-start",3000);
  assert.equal(restart.state.deadline,63000);
  assert.equal(displaySnapshot(restart,3,3000).fmDuration,60);
});

test("the TV retains the Fast Money timer and position without the active prompt", () => {
  const h = harness();
  mainRounds(h);
  h.run("FM_BEGIN");
  h.run("FM_START", {}, 1000);
  h.run("FM_NAV", {question:3}, 2000);
  const prompt = h.game.config.fastMoney[0][3].prompt;
  assert.equal(h.snapshot(2000).deadline, 61000);
  h.run("FM_PAUSE", {}, 4000);
  const paused = h.snapshot(5000);
  assert.equal(paused.fmQuestion, 3);
  assert.equal(paused.remaining, 57000);
  assert.equal(paused.question, "");
  assert(!JSON.stringify(paused).includes(JSON.stringify(prompt)));
  h.run("FM_RESUME", {}, 6000);
  assert.equal(h.snapshot(6000).deadline, 63000);
  assert.equal(h.snapshot(6000).question, "");
});

test("display has no unrevealed answers, point values or host metadata",()=>{const h=harness();h.run("START");const snap=h.snapshot();assert(snap.answers.every(a=>a.text===null&&a.points===null));const raw=JSON.stringify(snap);assert(!raw.includes("Chocolate chip cookies"));assert(!raw.includes("fastMoney"));assert(!raw.includes("secret"));h.run("REVEAL",{answer:0});assert.equal(h.snapshot().answers[0].text,"Chocolate chip cookies");assert.equal(h.snapshot().answers[1].text,null);});
test("timers expire automatically and preserve last typed answer for judging",()=>{const h=harness();mainRounds(h);h.run("FM_BEGIN");h.run("FM_START",{},1000);assert.equal(h.snapshot(1000).deadline,61000);assert.equal(h.snapshot(61000).fmStage,"judge");assert.throws(()=>h.run("FM_NAV",{question:1},61001));h.run("FM_CAPTURE",{question:0,answer:"Last answer"},61001);assert.equal(h.game.state.fm[0].players[0].answers[0],"Last answer");});
test("pause/resume uses remaining duration; undo never restarts a timer",()=>{const h=harness();mainRounds(h);h.run("FM_BEGIN");h.run("FM_START",{},1000);h.run("FM_PAUSE",{},6000);assert.equal(h.game.state.remaining,55000);h.run("FM_RESUME",{},12000);assert.equal(h.game.state.deadline,67000);h.run("UNDO",{},13000);assert.equal(h.game.state.fmStage,"paused");assert.equal(h.game.state.deadline,null);});
test("Fast Money hides responses during entry; scores require deliberate reveals",()=>{const h=harness();mainRounds(h);h.run("FM_BEGIN");h.run("FM_START");h.run("FM_CAPTURE",{question:0,answer:"red scarf"});assert(!JSON.stringify(h.snapshot()).includes("red scarf"));h.run("FM_STOP");assert.throws(()=>h.run("FM_REVEAL_BEGIN"));for(let i=0;i<5;i++)h.run("FM_SCORE",{question:i,match:0});h.run("FM_REVEAL_BEGIN");h.run("FM_REVEAL",{question:0});assert.equal(h.snapshot().fmRows[0].first.answer,"red scarf");assert.equal(h.snapshot().fmRows[0].first.points,null);h.run("FM_REVEAL",{question:0});assert.equal(h.snapshot().fmRows[0].first.points,39);});
test("Fast Money marks only a revealed #1 survey match, including after Undo and teammate recap",()=>{
  const config=sampleConfig();
  for(const questions of config.fastMoney){
    // Rank still distinguishes two answers with the same survey value.
    questions[0].answers[1].points=questions[0].answers[0].points;
  }
  const h=harness(config);
  mainRounds(h);
  h.run("FM_BEGIN");
  for(const team of [0,1])for(const player of [0,1]){
    const column=player===0?"first":"second";
    const cell=q=>h.snapshot().fmRows[q][column];
    const points=config.fastMoney[team][0].answers[0].points;
    h.run("FM_START");
    for(let q=0;q<3;q++)h.run("FM_CAPTURE",{question:q,answer:"Response "+player+"-"+q});
    h.run("FM_STOP");
    h.run("FM_SCORE",{question:0,match:player});
    h.run("FM_SCORE",{question:1,match:1-player});
    for(let q=2;q<5;q++)h.run("FM_SCORE",{question:q,match:null,points:q===2?config.fastMoney[team][q].answers[0].points:0});
    assert(!JSON.stringify(h.snapshot()).includes("topAnswer"));
    h.run("FM_REVEAL_BEGIN");
    if(player===1)assert.equal(h.snapshot().fmRows[0].first.topAnswer,true);
    for(let q=0;q<5;q++){
      assert.deepEqual(cell(q),{answer:null,points:null});
      h.run("FM_REVEAL",{question:q});
      assert.equal(cell(q).points,null);
      assert(!("topAnswer" in cell(q)));
      h.run("FM_REVEAL",{question:q});
      if(q===0)assert.equal(cell(q).points,points);
      if(q===player){
        assert.equal(cell(q).topAnswer,true);
        h.run("UNDO");
        assert(!("topAnswer" in cell(q)));
        assert.equal(cell(q).points,null);
        h.run("FM_REVEAL",{question:q});
        assert.equal(cell(q).topAnswer,true);
      }else assert(!("topAnswer" in cell(q)));
    }
    h.run("FM_NEXT");
    assert.deepEqual(h.snapshot().fmRows,[]);
  }
});

test("both Fast Money teams see the full teammate column before any Player 2 answer",()=>{
  const h=harness();
  mainRounds(h);
  const mainScores=h.snapshot().scores;
  h.run("FM_BEGIN");
  for(const team of [0,1]){
    const first=["red scarf","mittens","coat","hat",""].map((answer,i)=>({
      answer:answer ? answer+" "+team : "Pass", points: i===4 ? 0 : 10+i+team
    }));
    const subtotal=first.reduce((sum,r)=>sum+r.points,0);
    const hidden=()=>{
      const tv=h.snapshot();
      assert.deepEqual(tv.fmRows,[]);
      assert.equal(tv.fmVisibleTotal,0);
      assert(!JSON.stringify(tv).includes("red scarf"));
      assert(!JSON.stringify(tv).includes("green scarf"));
    };
    const revealBoth=question=>{
      h.run("FM_REVEAL",{question});
      h.run("FM_REVEAL",{question});
    };

    h.run("FM_START");
    for(let q=0;q<4;q++)h.run("FM_CAPTURE",{question:q,answer:first[q].answer});
    h.run("FM_STOP");
    first.forEach(({points},question)=>h.run("FM_SCORE",{question,match:null,points}));
    h.run("FM_REVEAL_BEGIN");
    for(let q=0;q<5;q++)revealBoth(q);
    h.run("FM_NEXT");
    hidden();
    h.run("FM_START");
    h.run("FM_CAPTURE",{question:0,answer:"blue scarf"});
    h.run("FM_REPEAT");
    assert.equal(h.game.state.fm[team].players[1].answers[0],"");
    h.run("FM_CAPTURE",{question:0,answer:"green scarf"});
    hidden();
    h.run("FM_STOP");
    for(let q=0;q<5;q++)h.run("FM_SCORE",{question:q,match:null,points:q===0?20:0});
    hidden();

    h.run("FM_REVEAL_BEGIN");
    const recap=first.map(row=>({first:row,second:{answer:null,points:null}}));
    assert.deepEqual(h.snapshot().fmRows,recap);
    assert.equal(h.snapshot().fmVisibleTotal,subtotal);
    assert.deepEqual(h.snapshot().scores,mainScores);
    h.run("FM_REVEAL",{question:0});
    assert.deepEqual(h.snapshot().fmRows[0].second,{answer:"green scarf",points:null});
    assert.equal(h.snapshot().fmVisibleTotal,subtotal);
    h.run("UNDO");
    assert.deepEqual(h.snapshot().fmRows,recap);
    h.run("UNDO");
    assert.equal(h.game.state.fmStage,"judge");
    hidden();

    h.run("FM_REVEAL_BEGIN");
    h.run("PRESENTATION",{view:"intermission"});
    hidden();
    h.run("PRESENTATION",{view:"board"});
    assert.deepEqual(h.snapshot().fmRows,recap);
    for(let q=0;q<5;q++){
      revealBoth(q);
      assert.equal(h.snapshot().fmVisibleTotal,subtotal+20);
      assert.deepEqual(h.snapshot().fmRows.map(row=>row.first),first);
    }
    assert.deepEqual(h.snapshot().scores,mainScores);
    h.run("FM_NEXT");
    hidden();
  }
  assert.equal(h.game.state.mode,"final");
});
test("full game holds Fast Money additions until final reveal; no bonus",()=>{const h=harness();mainRounds(h);completeFM(h);assert.equal(h.game.state.mode,"final");assert.deepEqual(totals(h.game.state),[242,268]);assert.equal(fmTotal(h.game.state,0),100);assert.equal(h.snapshot().fmTotals,null);h.run("FINAL_REVEAL");assert.deepEqual(totals(h.game.state),[342,368]);assert.deepEqual(h.snapshot().scores,[342,268]);assert.deepEqual(h.snapshot().fmTotals,[100,null]);assert.equal(h.snapshot().champion,null);h.run("FINAL_REVEAL");assert.deepEqual(h.snapshot().scores,[342,368]);assert.equal(h.snapshot().champion,null);h.run("FINAL_REVEAL");assert.equal(h.game.state.champion,1);assert.throws(()=>h.run("FINAL_REVEAL"));});
test("sudden death alternates attempts and progresses to a new question",()=>{const h=harness();mainRounds(h);completeFM(h);h.run("ADJUST_SCORE",{team:0,delta:26});h.run("FINAL_REVEAL");h.run("FINAL_REVEAL");h.run("FINAL_REVEAL");assert.equal(h.game.state.champion,null);h.run("TIE_BEGIN");h.run("TIE_FACEOFF",{team:1});h.run("TIE_RESULT",{correct:false});assert.equal(h.game.state.active,0);h.run("TIE_RESULT",{correct:false});assert.equal(h.game.state.tieIndex,1);h.run("TIE_FACEOFF",{team:0});h.run("TIE_RESULT",{correct:true});assert.equal(h.game.state.champion,0);});
test("CSV survives commas, quotes and multiline questions",()=>{const c=sampleConfig();c.rounds[0].prompt='Name a "red",\nChristmas thing';const imported=importCSV(exportCSV(c),c);assert.deepEqual(imported.rounds,c.rounds);assert.deepEqual(imported.fastMoney,c.fastMoney);assert.equal(imported.sample,false);assert.throws(()=>parseCSV('"unclosed'));assert.throws(()=>importCSV('section,answer\nround,cookie',c));});
test("malformed scores, oversized boards and incomplete sets are rejected",()=>{const c=sampleConfig();c.rounds[0].answers[0].points=-1;assert.equal(configSchema.safeParse(c).success,false);const d=sampleConfig();d.fastMoney[0].pop();assert.equal(configSchema.safeParse(d).success,false);const h=harness();assert.throws(()=>h.run("ADJUST_SCORE",{team:2,delta:1}));});

test("an answer arriving at expiry preserves a deduplicated timer sound",()=>{const h=harness();mainRounds(h);h.run("FM_BEGIN");h.run("FM_START",{},1000);h.run("FM_CAPTURE",{question:0,answer:"Red"},61001);assert.equal(h.game.state.sound.id,"expiry-61000");assert.equal(h.game.state.sound.kind,"timer");assert.equal(h.game.state.fmStage,"judge");});

import {draftSchema,recoveryDisposition,displayHealth} from "../lib/recovery.ts";
test("incomplete drafts are accepted but cannot publish invalid questions",()=>{const c=sampleConfig();c.title="";c.rounds[0].prompt="";c.rounds[0].answers[0]={text:"",points:-1.5};assert(draftSchema.safeParse(c).success);assert(!configSchema.safeParse(c).success);c.rounds[0].answers=Array(9).fill({text:"",points:0});assert(!draftSchema.safeParse(c).success)});
test("introductions show selected roster without survey data",()=>{const h=harness();h.run("PRESENTATION",{view:"intro",team:1});assert.deepEqual(h.snapshot().introPlayers,h.game.config.teams[1].players);assert.equal(h.snapshot().question,"");assert.deepEqual(h.snapshot().answers,[]);assert.throws(()=>h.run("START"));h.run("PRESENTATION",{view:"board"});h.run("START");assert.throws(()=>h.run("PRESENTATION",{view:"intro",team:0}))});
test("intermission freezes timer and returning never resumes automatically",()=>{const h=harness();mainRounds(h);h.run("FM_BEGIN");h.run("FM_START",{},1000);h.run("PRESENTATION",{view:"intermission"},6000);assert.equal(h.game.state.remaining,55000);assert.equal(h.game.state.deadline,null);assert.equal(h.snapshot().question,"");assert.throws(()=>h.run("FM_RESUME"));h.run("PRESENTATION",{view:"board"},20000);assert.equal(h.game.state.fmStage,"paused");h.run("FM_RESUME",{},22000);assert.equal(h.game.state.deadline,77000)});
test("Fast Money contestant order is distinct, displayed, and locked per team",()=>{const h=harness();h.run("FM_ROSTER",{team:0,players:[3,2]});assert.throws(()=>h.run("FM_ROSTER",{team:0,players:[2,2]}));assert.deepEqual(h.snapshot().fmNames,[h.game.config.teams[0].players[3],h.game.config.teams[0].players[2]].map((n,i)=>n||"Player "+(i+1)));mainRounds(h);h.run("FM_BEGIN");h.run("FM_START");assert.throws(()=>h.run("FM_ROSTER",{team:0,players:[0,1]}));h.run("FM_ROSTER",{team:1,players:[2,3]});});
test("answer recovery checks game run, player, and base answer",()=>{const h=harness();mainRounds(h);h.run("FM_BEGIN");h.run("FM_START");const a={runId:h.game.state.runId,team:0,player:0,question:0,answer:"Cocoa",baseAnswer:"",id:"pending-1",updatedAt:1000};assert.equal(recoveryDisposition(a,h.game.state),"retry");h.run("FM_CAPTURE",{...a,expectedAnswer:a.baseAnswer});assert.equal(recoveryDisposition(a,h.game.state),"acknowledged");assert.equal(recoveryDisposition({...a,answer:"Cookies"},h.game.state),"review");assert.throws(()=>h.run("FM_CAPTURE",{...a,answer:"Cookies",expectedAnswer:""}));assert.throws(()=>h.run("FM_CAPTURE",{...a,player:1}));h.run("RESET");assert.equal(recoveryDisposition(a,h.game.state),"review");assert.notEqual(h.game.state.runId,a.runId)});
test("staged final reveal supports undo without duplicating points",()=>{const h=harness();mainRounds(h);completeFM(h);h.run("FINAL_REVEAL");assert.throws(()=>h.run("TIE_BEGIN"));h.run("UNDO");assert.deepEqual(totals(h.game.state),[242,268]);h.run("FINAL_REVEAL");h.run("FINAL_REVEAL");h.run("FINAL_REVEAL");h.run("UNDO");assert.equal(h.snapshot().champion,null);assert.deepEqual(totals(h.game.state),[342,368]);h.run("FINAL_REVEAL");assert.deepEqual(totals(h.game.state),[342,368])});
test("existing games upgrade without resetting scores or completed finals",()=>{const s=newGame(sampleConfig()).state;for(const k of ["runId","presentation","introTeam","finalStep","fmRoster","fmStarted"])delete s[k];s.finalRevealed=true;s.mode="final";s.adjustments=[123,456];const upgraded=upgradeState(s);assert.equal(upgraded.finalStep,3);assert.deepEqual(upgraded.adjustments,[123,456]);assert.deepEqual(upgraded.fmStarted,[true,true]);});
test("TV health distinguishes missing heartbeat and delayed rendering",()=>{assert.equal(displayHealth({lastSeen:9000,renderedRevision:4},5,9000,10000),"connected");assert.equal(displayHealth({lastSeen:9000,renderedRevision:4},5,5000,10000),"behind");assert.equal(displayHealth({lastSeen:2000,renderedRevision:5},5,5000,10000),"offline")});

test("each team entrance starts a fresh intro and round one does not start a third", () => {
  const h = harness();
  const introductions = [];
  for (const team of [0, 1]) {
    h.run("PRESENTATION", {view:"intro", team});
    const tv = h.snapshot();
    assert.equal(tv.introTeam, team);
    assert.deepEqual(tv.introPlayers, h.game.config.teams[team].players);
    assert.equal(tv.sound.kind, "intro");
    assert(!introductions.includes(tv.sound.id));
    introductions.push(tv.sound.id);
  }
  h.run("PRESENTATION", {view:"board"});
  h.run("START");
  assert.equal(h.snapshot().sound.id, introductions[1]);
  h.run("FACEOFF", {team:0});
  assert.equal(h.snapshot().sound, null);
});

test("Next round starts a fresh walk-up on each new face-off through round eight", () => {
  const h = harness();
  h.run("START");
  const cues = new Set([h.snapshot().sound.id]);
  for (let round = 1; round <= 8; round++) {
    h.run("FACEOFF", {team:0});
    assert.equal(h.snapshot().sound, null);
    h.run("AWARD", {team:0});
    finishReview(h);
    const review = h.snapshot().sound;
    if (round === 8) {
      h.run("FM_BEGIN");
      assert.deepEqual(h.snapshot().sound, review);
      break;
    }
    h.run("NEXT_ROUND");
    const cue = h.snapshot().sound;
    assert.equal(cue.kind, "intro");
    assert.notEqual(cue.id, review.id);
    assert(!cues.has(cue.id));
    cues.add(cue.id);
    if (round === 1) {
      h.run("STOP_SOUND");
      assert.equal(h.snapshot().sound, null);
    }
  }
});

test("stopping one entrance allows the next team or a repeat entrance to start from the top", () => {
  const h = harness();
  h.run("PRESENTATION", {view:"intro", team:1});
  const first = h.snapshot().sound.id;
  h.run("STOP_SOUND");
  assert.equal(h.snapshot().sound, null);
  h.run("PRESENTATION", {view:"intro", team:0});
  const second = h.snapshot().sound;
  assert.equal(second.kind, "intro");
  assert.notEqual(second.id, first);
  h.run("PRESENTATION", {view:"intro", team:0});
  assert.notEqual(h.snapshot().sound.id, second.id);
  h.run("STOP_SOUND");
  h.run("PRESENTATION", {view:"board"});
  h.run("START");
  assert.equal(h.snapshot().sound, null);
  h.run("RESET");
  h.run("START");
  assert.equal(h.snapshot().sound.kind, "intro");
  h.run("FACEOFF", {team:0});
  assert.equal(h.snapshot().sound, null);
});

test("round award cue carries the frozen bank for either steal result, even after review or advancement",()=>{
  for(const success of [false,true]){
    const h=harness();
    h.run("START");
    h.run("FACEOFF",{team:1});
    h.run("REVEAL",{answer:1});
    h.run("REVEAL",{answer:2});
    h.run("STRIKES",{count:3});
    const before=h.snapshot();
    h.run("STEAL",{success,answer:0});
    const won=h.snapshot();
    const flight=newScoreFlight(before,won);
    const frame=nextFrame({...emptyFrame,data:before},won,true,true);
    assert.equal(frame.miss?.kind,success?undefined:"strike");
    assert.deepEqual(visibleFrame(frame).flight,success?flight:null);
    assert.equal(flight.team,success?0:1);
    assert.equal(flight.points,43);
    assert.equal(flight.to,43);
    assert.equal(newScoreFlight(null,won),null);
    assert.equal(newScoreFlight(won,won),null);
    assert.equal(newScoreFlight(before,h.snapshot(7000)),null);
    finishReview(h);
    assert.deepEqual(newScoreFlight(before,h.snapshot()),flight);
    assert.equal(newScoreFlight(won,h.snapshot()),null);
    h.run("NEXT_ROUND");
    assert.deepEqual(newScoreFlight(before,h.snapshot()),flight);
    h.run("UNDO");
    assert.equal(h.snapshot().lastAward,null);
  }
});

test("Undo removes an award, its winner and effects while keeping earlier scores and the frozen bank",()=>{
  for(const result of ["award","steal","miss"]){
    const h=harness();
    h.run("START");
    for(let r=0;r<4;r++){
      h.run("FACEOFF",{team:r%2});
      h.run("REVEAL",{answer:0});
      h.run("AWARD",{team:r%2});
      finishReview(h);
      h.run("NEXT_ROUND");
    }
    h.run("FACEOFF",{team:1});
    h.run("REVEAL",{answer:1});
    h.run("REVEAL",{answer:2});
    h.run("STRIKES",{count:result==="award"?2:3});
    const before=h.snapshot();
    const team=result==="steal"?0:1;
    const award=()=>result==="award"?h.run("AWARD",{team}):h.run("STEAL",{success:result==="steal",answer:0});
    award();
    const won=h.snapshot();
    assert.equal(won.scores[team],before.scores[team]+before.bank);
    assert.equal(won.multiplier,2);
    const playing=nextFrame({...emptyFrame,data:before},won,true,true);
    const celebrating=playing.miss?finishMissClip(playing,playing.miss):playing;
    h.run("UNDO",{},1200);
    const restored=h.snapshot(1200);
    assert.deepEqual(totals(h.game.state),before.scores);
    assert.equal(h.game.state.awards[4],null);
    assert.deepEqual(restored,{...before,revision:won.revision+1,serverNow:1200,
      strikeAt:0,sound:null,lastAward:null});
    const tv=nextFrame(celebrating,restored,true,true);
    assert.deepEqual(visibleFrame(tv),{data:restored,flight:null,miss:null});
    assert.equal(nextFrame(tv,won,true,true),tv);
    if(celebrating.miss)assert.equal(finishMissClip(tv,celebrating.miss),tv);
    award();
    assert.deepEqual(h.snapshot().scores,won.scores);
    assert.equal(nextFrame(tv,h.snapshot(),true,true).flight.points,before.bank);
  }
});

test("Undo after a review hides one answer per tap, then reverses the steal and its points",()=>{
  const h=harness();
  h.run("START");
  h.run("FACEOFF",{team:1});
  h.run("REVEAL",{answer:1});
  h.run("REVEAL",{answer:2});
  h.run("STRIKES",{count:3});
  const pending=h.snapshot();
  h.run("STEAL",{success:true,answer:0});
  const awarded=h.snapshot();
  h.run("REVEAL",{answer:4});
  h.run("UNDO");
  assert.deepEqual(h.snapshot().answers,awarded.answers);
  assert.deepEqual(h.snapshot().scores,[43,0]);
  assert.equal(h.snapshot().winner,0);
  assert.equal(h.snapshot().lastAward,null);
  h.run("UNDO");
  assert.deepEqual(h.snapshot().answers,pending.answers);
  assert.deepEqual(h.snapshot().scores,[0,0]);
  assert.equal(h.snapshot().bank,43);
  assert.equal(h.snapshot().phase,"steal");
  assert.equal(h.snapshot().winner,null);
});

test("a missed steal holds the displayed total until the buzzer ends, even across a fast review",()=>{
  const h=harness();
  h.run("START");
  h.run("ADJUST_SCORE",{team:1,delta:99});
  h.run("FACEOFF",{team:1});
  h.run("REVEAL",{answer:1});
  h.run("REVEAL",{answer:2});
  h.run("STRIKES",{count:3});
  const before=nextFrame(emptyFrame,h.snapshot(),true,true);
  h.run("STEAL",{success:false});
  const won=h.snapshot();
  h.run("REVEAL",{answer:4});
  assert.equal(h.snapshot().sound.kind,"review");
  for(const motion of [true,false]){
    const strike=nextFrame(before,h.snapshot(),true,motion);
    const x=visibleFrame(strike);
    assert.equal(x.miss.kind,"strike");
    assert.equal(x.data.phase,"steal");
    assert.deepEqual(x.data.scores,[0,99]);
    assert.equal(x.flight,null);
    assert.deepEqual(strike.data.scores,[0,142]);
    const poll=nextFrame(strike,h.snapshot(),true,motion);
    assert.equal(poll.miss,strike.miss);
    const win=finishMissClip(poll,strike.miss);
    assert.equal(win.miss.kind,"win");
    assert.equal(visibleFrame(win).data.winner,1);
    assert.deepEqual(visibleFrame(win).flight,motion?newScoreFlight(before.data,won):null);
    assert.equal(finishMissClip(win,strike.miss),win);
    const done=finishMissClip(win,win.miss);
    assert.equal(nextFrame(done,h.snapshot(),true,motion).miss,null);
  }
  assert.equal(nextFrame(emptyFrame,won,true,true).miss,null);
  assert.equal(nextFrame(before,h.snapshot(7000),true,true).miss,null);
  const waiting=nextFrame(before,won,true,true);
  h.run("UNDO");
  h.run("UNDO");
  const undo=nextFrame(waiting,h.snapshot(),true,true);
  assert.equal(undo.miss,null);
  assert.equal(undo.flight,null);
  assert.equal(finishMissClip(undo,waiting.miss),undo);
});

test("an empty bank still gets both failed-steal sounds, and Stop cancels a queued win",()=>{
  const h=harness();
  h.run("START");
  h.run("FACEOFF",{team:0});
  h.run("STRIKES",{count:3});
  const before=nextFrame(emptyFrame,h.snapshot(),true,true);
  h.run("STEAL",{success:false});
  const strike=nextFrame(before,h.snapshot(),true,true);
  assert.equal(strike.miss.kind,"strike");
  const win=finishMissClip(strike,strike.miss);
  assert.equal(win.miss.kind,"win");
  assert.equal(win.flight,null);
  h.run("STOP_SOUND");
  const stopped=nextFrame(strike,h.snapshot(),true,true);
  assert.equal(finishMissClip(stopped,strike.miss).miss,null);
});

test("round awards animate the exact score increase once and skip corrections, undo and empty banks",()=>{
  const h=harness();
  h.run("START");
  for(let r=0;r<8;r++){
    h.run("FACEOFF",{team:0});
    h.run("REVEAL",{answer:0});
    const before=h.snapshot();
    h.run("AWARD",{team:0});
    const won=h.snapshot(),flight=newScoreFlight(before,won);
    const points=h.game.config.rounds[r].answers[0].points*(r>=4?2:1);
    assert.equal(flight.points,points);
    assert.equal(flight.from,before.scores[0]);
    assert.equal(flight.to,won.scores[0]);
    assert.equal(reelStep(flight,0).current,before.scores[0]);
    assert.equal(reelStep(flight,1).current,won.scores[0]);
    assert.equal(newScoreFlight(won,won),null);
    finishReview(h);
    if(r<7)h.run("NEXT_ROUND");
  }
  h.run("ADJUST_SCORE",{team:0,delta:5});
  assert.equal(h.snapshot().lastAward,null);
  h.run("UNDO");
  assert.equal(h.snapshot().lastAward,null);
  h.run("RESET");
  h.run("START");
  h.run("FACEOFF",{team:0});
  const before=h.snapshot();
  h.run("AWARD",{team:0});
  assert.equal(newScoreFlight(before,h.snapshot()),null);
  h.run("UNDO");
  assert.equal(h.snapshot().lastAward,null);
});

test("face-off strike sounds are repeatable and leave the bank, turns, strikes and undo history intact",()=>{
  const h=harness();
  h.run("START");
  for(let round=0;round<8;round++){
    h.run("REVEAL",{answer:0});
    const {sound,...before}=h.game.state;
    const history=h.game.history.length;
    let previous=sound.id;
    for(let tap=0;tap<2;tap++){
      h.run("SOUND",{kind:"strike"});
      const {sound:cue,...after}=h.game.state;
      assert.equal(h.snapshot().sound.kind,"strike");
      assert.notEqual(cue.id,previous);
      previous=cue.id;
      assert.deepEqual(after,before);
      assert.equal(h.game.history.length,history);
    }
    h.run("FACEOFF",{team:1,pass:round%2===0});
    assert.equal(h.game.state.strikes,0);
    h.run("AWARD",{team:h.game.state.active});
    finishReview(h);
    if(round<7)h.run("NEXT_ROUND");
  }
});

test("the sound desk never scores points or consumes gameplay undo", () => {
  const h = harness();
  for (const kind of ["intro","correct","strike","win","timer","repeat","review"]) {
    h.run("SOUND", {kind});
    assert.equal(h.snapshot().sound.kind, kind);
    h.run("STOP_SOUND");
    assert.equal(h.snapshot().sound, null);
  }
  assert.throws(() => h.run("SOUND", {kind:"missing"}), /Unknown sound/);
  assert.equal(h.game.history.length, 0);
  assert.deepEqual(totals(h.game.state), [0,0]);
});

test("a steal leaves only the two hidden answers for review, lowest first", () => {
  const h = harness();
  h.run("START");
  h.run("FACEOFF", {team: 1});
  h.run("REVEAL", {answer: 1});
  h.run("REVEAL", {answer: 2});
  h.run("STRIKES", {count: 3});
  h.run("STEAL", {success: true, answer: 0});
  assert.throws(() => h.run("NEXT_ROUND"), /remaining answers/);
  assert.throws(() => h.run("REVEAL", {answer: 3}), /lowest/);
  h.run("REVEAL", {answer: 4});
  assert.deepEqual(h.snapshot().answers.map(a => a.points), [46,31,12,null,4]);
  assert.throws(() => h.run("REVEAL", {answer: 4}));
  assert.throws(() => h.run("NEXT_ROUND"), /remaining answers/);
  h.run("UNDO");
  assert.deepEqual(h.snapshot().answers.map(a => a.points), [46,31,12,null,null]);
  h.run("REVEAL", {answer: 4});
  h.run("REVEAL", {answer: 3});
  assert.deepEqual(h.snapshot().answers.map(a => a.points), [46,31,12,7,4]);
  assert.deepEqual(totals(h.game.state), [43,0]);
  assert.equal(h.snapshot().bank, 43);
  assert.throws(() => h.run("REVEAL_ALL"), /already shown/);
  h.run("NEXT_ROUND");
  assert.equal(h.game.state.round, 1);
});

test("review uses actual points, handles zero and ties, and retains a missed steal", () => {
  const config = sampleConfig();
  config.rounds[0].answers = [12,0,39,0,49].map((points, i) => ({text:"Answer "+i, points}));
  const h = harness(config);
  h.run("START");
  h.run("FACEOFF", {team: 1});
  h.run("REVEAL", {answer: 2});
  h.run("STRIKES", {count: 3});
  h.run("STEAL", {success: false});
  for (const answer of [3,1,0,4]) {
    const before = [...h.game.state.revealed];
    h.run("REVEAL", {answer});
    before[answer] = true;
    assert.deepEqual(h.game.state.revealed, before);
    assert.equal(h.snapshot().sound.kind, "review");
    assert.deepEqual(totals(h.game.state), [0,39]);
  }
});

test("a fully revealed board can advance immediately", () => {
  const config = sampleConfig();
  config.rounds[0].answers = [{text:"Single answer",points:100}];
  const h = harness(config);
  h.run("START");
  h.run("FACEOFF", {team: 0});
  h.run("REVEAL", {answer: 0});
  h.run("AWARD", {team: 0});
  h.run("NEXT_ROUND");
  assert.equal(h.game.state.round, 1);
});

test("reveals after an award use the review clip and leave the score intact", () => {
  const h = harness();
  h.run("START");
  h.run("FACEOFF", {team:0});
  h.run("REVEAL", {answer:0});
  assert.equal(h.snapshot().sound.kind, "correct");
  h.run("STRIKES", {count:1});
  const strike = h.snapshot().sound;
  assert.equal(strike.kind, "strike");
  h.run("STRIKES", {count:0});
  assert.deepEqual(h.snapshot().sound, strike);
  h.run("AWARD", {team:0});
  assert.equal(h.snapshot().sound.kind, "win");
  const points = totals(h.game.state);
  h.run("REVEAL", {answer:4});
  assert.equal(h.snapshot().sound.kind, "review");
  h.run("REVEAL_ALL");
  assert.deepEqual(h.snapshot().answers.map(a => a.points), [46,null,null,7,4]);
  assert.equal(h.snapshot().sound.kind, "review");
  assert.deepEqual(totals(h.game.state), points);
});

test("Fast Money distinguishes answer, points, zero and duplicate cues", () => {
  const h = harness();
  mainRounds(h);
  h.run("FM_BEGIN");
  h.run("FM_START");
  h.run("FM_STOP");
  assert.equal(h.snapshot().sound.kind, "timer");
  for (let question=0; question<5; question++) {
    h.run("FM_SCORE", {question,match:null,points:question ? 10 : 0});
  }
  h.run("FM_REVEAL_BEGIN");
  for (let question=0; question<5; question++) {
    h.run("FM_REVEAL", {question});
    assert.equal(h.snapshot().sound.kind, "review");
    h.run("FM_REVEAL", {question});
    assert.equal(h.snapshot().sound.kind, question ? "correct" : "strike");
  }
  h.run("FM_NEXT");
  h.run("FM_START");
  h.run("FM_REPEAT");
  assert.equal(h.snapshot().sound.kind, "repeat");
});
