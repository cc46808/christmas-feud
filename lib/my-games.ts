import type { Runtime } from "./game";

export const gamePrefix = "christmas-feud:host:";
const gameId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const hostKey = /^[0-9a-f]{64}$/;

export type SavedGame = {
  id: string;
  secret: string;
  title: string;
  stage: string;
  code: string;
  lastPlayed: number;
};

export function hostPath(id: string, secret: string) {
  if (!gameId.test(id) || !hostKey.test(secret)) return null;
  return "/host/" + id + "#" + secret;
}

export function parseHostLink(input: string, origin: string) {
  try {
    const url = new URL(input.trim());
    if (url.origin !== origin || url.username || url.password) return null;
    const match = /^\/host\/([^/]+)\/?$/.exec(url.pathname);
    return match ? hostPath(match[1], url.hash.slice(1)) : null;
  } catch {
    return null;
  }
}

export function gameStage(s: Runtime, rounds: number) {
  switch (s.mode) {
    case "lobby": return "Setup";
    case "main": return "Round " + (s.round + 1) + " of " + rounds;
    case "fm": return "Fast Money " + (s.fmTeam + 1) + " of 2";
    case "tiebreak": return "Tiebreaker";
    case "final": return s.champion === null ? "Final scores" : "Game over";
  }
}

// Store each verified link separately so two host tabs can't overwrite each other's games.
export function rememberGame(game: SavedGame, opening: boolean, storage?: Storage) {
  try {
    const local = storage ?? window.localStorage;
    const key = gamePrefix + game.id;
    if (!hostPath(game.id, game.secret)) return false;
    // Respect a removal in another tab until the host deliberately opens the link again.
    if (!opening && local.getItem(key) === null) return true;
    local.setItem(key, JSON.stringify(game));
    return true;
  } catch {
    return false;
  }
}

export function savedGames(storage: Storage): SavedGame[] {
  const games: SavedGame[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(gamePrefix)) continue;
    const value = storage.getItem(key);
    if (!value) continue;
    try {
      const g: SavedGame = JSON.parse(value);
      if (g && key === gamePrefix + g.id && typeof g.id === "string" &&
          typeof g.secret === "string" && hostPath(g.id, g.secret) &&
          typeof g.title === "string" && typeof g.stage === "string" &&
          typeof g.code === "string" && Number.isSafeInteger(g.lastPlayed) &&
          g.lastPlayed > 0 && g.lastPlayed <= 8640000000000000) games.push(g);
    } catch {
      // A damaged local entry should not hide other games.
    }
  }
  return games.sort((a,b) => b.lastPlayed - a.lastPlayed);
}
