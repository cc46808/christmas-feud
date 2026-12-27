import type { Config, Question } from "./game";

export type GuideRole = "mc" | "judges";
export type GuideQuestion = Question | { prompt: string; answerCount: number };

export function isGuideRole(value: unknown): value is GuideRole {
  return value === "mc" || value === "judges";
}

// Only the judges' response includes the survey answers. Neither guide needs live host state.
export function printGuide(config: Config, role: GuideRole) {
  function questions(list: Question[]): GuideQuestion[] {
    return list.map(({prompt, answers}) => role === "judges" ? {prompt, answers} : {prompt, answerCount: answers.length});
  }
  return {
    role,
    title: config.title,
    rounds: questions(config.rounds),
    fastMoney: config.fastMoney.map((list,i) => ({
      team: config.teams[i].name,
      questions: questions(list)
    })),
    tiebreakers: questions(config.tiebreakers),
    library: questions(config.library ?? [])
  };
}

export type GuideData = ReturnType<typeof printGuide>;
