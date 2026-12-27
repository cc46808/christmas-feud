import type { RoundAward, Snapshot } from "./game";

export type ScoreFlight = RoundAward & { from: number; to: number };

// Polling can skip the award response if the host reveals an answer straight away.
// Use the recorded award, independently of the latest sound or board revision.
function newAward(previous: Snapshot | null, current: Snapshot): ScoreFlight | null {
  const award = current.lastAward;
  if (!previous || !award || award.id === previous.lastAward?.id ||
      current.serverNow - award.at > 5000) return null;
  const from = previous.scores[award.team];
  const to = current.scores[award.team];
  if (to - from !== award.points) return null;
  return {...award, from, to};
}

export function newScoreFlight(previous: Snapshot | null, current: Snapshot): ScoreFlight | null {
  const award = newAward(previous, current);
  return award && award.points > 0 ? award : null;
}

export type MissClip = {id: string; kind: "strike" | "win"};
export type TVFrame = {data: Snapshot | null; flight: ScoreFlight | null; miss: MissClip | null};
export const emptyFrame: TVFrame = {data:null, flight:null, miss:null};

// Polls and answer reviews can arrive between the two recordings. Keep the
// sequence independent of motion preferences and of the number of points won.
export function nextFrame(previous: TVFrame, data: Snapshot, live: boolean, motion: boolean): TVFrame {
  // An Undo has a newer revision than the award it removed.
  if (previous.data && data.revision < previous.data.revision) return previous;
  const continuing = previous.flight && previous.flight.id === data.lastAward?.id &&
    data.scores[previous.flight.team] === previous.flight.to;
  const flight = !live || !motion ? null : continuing ? previous.flight :
    newScoreFlight(previous.data, data);
  let miss: MissClip | null = null;
  const last = data.lastAward;
  if (live && last?.failedSteal && last.round === data.round && data.mode === "main" &&
      data.phase === "awarded" && (data.sound?.id === last.id || data.sound?.kind === "review")) {
    if (previous.miss?.id === last.id) miss = previous.miss;
    else if (newAward(previous.data, data)) miss = {id:last.id, kind:"strike"};
  }
  return {data, flight, miss};
}

// Ignore a late completion after Undo, a stop command or a different award.
export function finishMissClip(frame: TVFrame, clip: MissClip): TVFrame {
  if (frame.miss !== clip) return frame;
  return {...frame, miss:clip.kind === "strike" ? {id:clip.id, kind:"win"} : null};
}

// Keep the original scores and steal banner on screen while the X is up.
export function visibleFrame(frame: TVFrame): TVFrame {
  const {data, miss} = frame;
  if (miss?.kind !== "strike" || !data?.lastAward) return frame;
  const scores = [...data.scores];
  scores[data.lastAward.team] -= data.lastAward.points;
  return {miss, flight:null, data:{...data, scores, phase:"steal", winner:null}};
}

// Bound the number of mechanical steps so large awards stay legible on slower TVs.
export function reelStep(flight: ScoreFlight, progress: number) {
  const steps = Math.min(16, flight.points);
  const position = steps * (1 - (1 - progress) ** 1.65);
  const index = Math.floor(position);
  const value = (step: number) => flight.from + Math.round(flight.points * Math.min(step, steps) / steps);
  return {current: value(index), next: value(index + 1), fraction: position - index};
}
