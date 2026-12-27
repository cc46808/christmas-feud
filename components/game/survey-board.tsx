import {BellRing, CircleCheck, Hand, Mic, X} from "lucide-react";
import type {Snapshot} from "@/lib/game";

// All eight silhouettes occupy the same 36 × 50 drawing box. Their position
// never depends on the fallback fonts or line height of a TV browser.
const digits = [
  "M2 10 16 0H26V41H35V50H3V41H14V14L7 19Z",
  "M1 12Q4 0 19 0C40 0 40 20 29 30L17 40H35V50H1V42L20 23C27 16 25 10 19 10Q13 10 11 17Z",
  "M1 9Q6 0 18 0C36 0 40 17 29 24C42 32 36 50 18 50Q6 50 0 41L9 34Q12 40 18 40C27 40 28 29 18 29H12V20H18C26 20 26 10 18 10Q12 10 10 15Z",
  "M19 0H31V30H36V40H31V50H20V40H0V31ZM20 14 10 30H20Z",
  "M5 0H34V10H14L13 18C43 10 44 50 18 50Q6 50 0 41L9 34C15 44 26 40 24 31Q22 23 10 29L2 25Z",
  "M33 5 27 14C20 8 13 9 12 21C23 13 36 20 36 33C36 55 0 59 0 27Q0 0 21 0Q29 0 33 5ZM12 33C12 43 25 43 25 33C25 24 12 24 12 33Z",
  "M0 0H36V9L17 50H4L23 11H0Z",
  "M6 24C-5 16 1 0 18 0C35 0 41 16 30 24C42 32 36 50 18 50C0 50 -6 32 6 24ZM12 15C12 22 24 22 24 15C24 7 12 7 12 15ZM11 34C11 43 25 43 25 34C25 26 11 26 11 34Z",
];

export function RankBadge({rank}: {rank: number}) {
  return (
    <span className="rank-pill">
      <span className="sr-only">{rank}</span>
      <svg viewBox="0 0 36 50" aria-hidden="true">
        <path fill="currentColor" fillRule="evenodd" d={digits[rank - 1]}/>
      </svg>
    </span>
  );
}

function RoundStats({bank, strikes}: Pick<Snapshot, "bank" | "strikes">) {
  return (
    <div className="round-stats">
      <div className="round-bank"><span>Round bank</span><b>{bank}</b></div>
      <div className="round-strikes">
        <span>Strikes</span>
        <div className="strike-counter" role="img" aria-label={strikes + " strikes"}>
          {[1,2,3].map(n => (
            <span className={strikes >= n ? "on" : ""} key={n}>
              <X strokeWidth={4} aria-hidden="true"/>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

const phases = {
  faceoff: {name: "Face-off", icon: BellRing},
  play: {name: "In play", icon: Mic},
  steal: {name: "Chance to steal", icon: Hand},
  awarded: {name: "Round complete", icon: CircleCheck},
};

export function SurveyBoard({data}: {data: Snapshot}) {
  const {answers, round, roundCount, multiplier, phase, active, teams, winner} = data;
  const slots = answers.length === 5 ? 6 : digits.length;
  const {name, icon: Icon} = phases[phase];
  const message = phase === "awarded" && winner !== null ? teams[winner].name + " win the round"
    : phase === "steal" ? teams[1-active].name + " can steal"
    : phase === "faceoff" ? "Hands on the buzzers!" : teams[active].name + " are playing";

  return (
    <section className="tv-main" aria-label="Survey board">
      <h1 className="round-meta">
        <span>Round {round + 1} of {roundCount}</span>
        <span>{multiplier}× points</span>
        <span>{name}</span>
      </h1>
      <div className="lit-board">
        <div className="tv-answer-grid" data-slots={slots}>
          {answers.map(answer => (
            <div key={answer.rank} className={"tv-answer" + (answer.text === null ? "" : " revealed")}>
              {answer.text === null ? <RankBadge rank={answer.rank}/> : <>
                <span className="answer-text" data-size={answer.text.length > 60 ? "long" : answer.text.length > 30 ? "medium" : "short"}>
                  {answer.text}
                </span>
                <b>{answer.points}</b>
              </>}
            </div>
          ))}
          {Array.from({length: slots - answers.length}, (_, i) => (
            <div key={"blank-" + i} className="tv-answer blank" aria-hidden="true"/>
          ))}
        </div>
      </div>
      <div className="board-bottom">
        <RoundStats bank={data.bank} strikes={data.strikes}/>
        <p><Icon aria-hidden="true" />{message}</p>
      </div>
    </section>
  );
}

export function FastMoneyTimer({data, seconds}: {data: Snapshot; seconds: number}) {
  const fraction = Math.min(1, seconds / data.fmDuration);
  return (
    <>
      <div className={"countdown" + (seconds <= 5 ? " urgent" : "")}>
        <svg viewBox="0 0 240 240" aria-hidden="true">
          <circle cx="120" cy="120" r="113" fill="none" stroke="#203e70" strokeWidth="7"/>
          <circle cx="120" cy="120" r="113" fill="none" stroke="currentColor" strokeWidth="7"
            pathLength="100" strokeDasharray="100" strokeDashoffset={100 * (1 - fraction)} />
          <circle cx="120" cy="120" r="101" fill="none" stroke="#85b6fb" strokeWidth="6"
            pathLength="120" strokeDasharray=".38 1.62" />
        </svg>
        <span>{seconds}</span>
        <small>Seconds</small>
      </div>
      <h1 className="timer-caption">
        {data.fmStage === "paused" ? "TIMER PAUSED" :
          data.fmStage === "ready" ? "Waiting for the host to start" : "QUESTION " + (data.fmQuestion + 1) + " OF 5"}
      </h1>
      <div className="fm-step" aria-hidden="true">
        {[0,1,2,3,4].map(i => <span key={i} className={i === data.fmQuestion ? "current" : ""}/>)}
      </div>
    </>
  );
}
