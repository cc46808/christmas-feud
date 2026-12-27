"use client";

import { useEffect, useState } from "react";
import { ChevronDown, History, Link2, Play, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger
} from "@/components/ui/alert-dialog";
import { gamePrefix, hostPath, parseHostLink, savedGames, type SavedGame } from "@/lib/my-games";

function ForgetGame({game, forget}: {game: SavedGame; forget: () => void}) {
  return <AlertDialog>
    <AlertDialogTrigger asChild>
      <button className="forget-game" aria-label={"Remove " + game.title + " from My Games"} title="Remove from My Games">
        <X size={17} aria-hidden="true"/>
      </button>
    </AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Remove from My Games?</AlertDialogTitle>
        <AlertDialogDescription className="forget-description">
          This removes “{game.title}” (TV code {game.code}) from this browser. The game and scores will stay saved.
          Keep the private host link if you want to return.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction onClick={forget}>Remove from list</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}

function OpenLink() {
  const [invalid, setInvalid] = useState(false);
  return <form className="open-game-form" onSubmit={event=>{
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem("hostLink") as HTMLInputElement;
    const path = parseHostLink(field.value, location.origin);
    if (!path) { setInvalid(true); return; }
    field.value = "";
    location.assign(path);
  }}>
    <label htmlFor="private-game-link">Paste your full private host link, including the part after #.</label>
    <div>
      <input type="text" inputMode="url" id="private-game-link" name="hostLink" autoFocus required
        placeholder="Private host link" autoComplete="off" autoCapitalize="none"
        spellCheck={false} autoCorrect="off" aria-invalid={invalid} onChange={()=>setInvalid(false)}/>
      <Button type="submit" variant="secondary">Open game</Button>
    </div>
    {invalid&&<p role="alert" className="error">Use the full host link for this site. A TV code can only open the board.</p>}
  </form>;
}

export default function MyGames() {
  const [games,setGames] = useState<SavedGame[]>([]);
  const [ready,setReady] = useState(false);
  const [error,setError] = useState("");
  const [expanded,setExpanded] = useState(false);
  const [showLink,setShowLink] = useState(false);

  useEffect(()=>{
    function refresh() {
      try {
        setGames(savedGames(window.localStorage));
        setError("");
      } catch {
        setGames([]);
        setError("This browser can’t access My Games. Use your saved host link to open a game.");
      }
      setReady(true);
    }
    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key.startsWith(gamePrefix)) refresh();
    }
    refresh();
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", onStorage);
    return ()=>{
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("storage", onStorage);
    };
  },[]);

  function forget(id: string) {
    try {
      window.localStorage.removeItem(gamePrefix + id);
      setGames(existing=>existing.filter(game=>game.id!==id));
      setError("");
    } catch {
      setError("This browser couldn’t remove the game link. Try again.");
    }
  }

  return <section className="my-games" id="my-games" aria-labelledby="my-games-title">
    <div className="my-games-heading">
      <h2 id="my-games-title"><History size={21} aria-hidden="true"/>My Games</h2>
      <button type="button" className="open-host-link" aria-expanded={showLink}
        onClick={()=>setShowLink(!showLink)}>
        <Link2 size={16} aria-hidden="true"/>{showLink ? "Cancel" : "Open host link"}
      </button>
    </div>
    {showLink&&<OpenLink/>}
    {error&&<p role="status" className="error">{error}</p>}
    {ready&&!games.length&&!error&&!showLink&&<p>
      Games you host in this browser will appear here. To add an earlier game, open its private host link once.
    </p>}
    {games.length>0&&<>
      <ul className="remembered-games">
        {(expanded ? games : games.slice(0,3)).map(game=>{
          const date = new Date(game.lastPlayed);
          return <li key={game.id}>
            <div className="game-summary">
              <div className="game-stage"><span>{game.stage}</span><span>TV {game.code}</span></div>
              <h3>{game.title}</h3>
              <time dateTime={date.toISOString()}>
                <span>Last played </span>
                {date.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}
                {" · "}<span>{date.toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"})}</span>
              </time>
            </div>
            <Button className="resume-game" onClick={()=>{
              const path = hostPath(game.id, game.secret);
              if (path) location.assign(path);
            }}><Play size={14} fill="currentColor" aria-hidden="true"/>Resume Game</Button>
            <ForgetGame game={game} forget={()=>forget(game.id)}/>
          </li>;
        })}
      </ul>
      {games.length>3&&<button className="toggle-games" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
        {expanded ? "Show fewer games" : "Show all " + games.length + " games"}<ChevronDown size={16} aria-hidden="true"/>
      </button>}
      <p className="game-privacy">Anyone using this browser can resume these games. Keep a private copy of your host links.</p>
    </>}
  </section>;
}
