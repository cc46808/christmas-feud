"use client";

import {useEffect, useRef, useState, type KeyboardEvent} from "react";
import {autoSize, maxScreenSize, minScreenSize} from "./use-screen-fit";
import {Maximize, Minimize, Scan, Settings, Volume2, VolumeX} from "lucide-react";
import {Button} from "@/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {Switch} from "@/components/ui/switch";
import {AwakeControl, type useScreenAwake} from "./awake";

type Props = {
  connected: boolean;
  rehearsal: boolean;
  awake: ReturnType<typeof useScreenAwake>;
  muted: boolean;
  setMuted: (value: boolean) => void;
  screenSize: number;
  setScreenSize: (value: number) => void;
  volume: number;
  setVolume: (value: number) => void;
  soundCheck: () => void;
  changeCode: () => void;
  fullscreen: boolean;
  toggleFullscreen?: () => void;
};

export default function TVSettings({
  connected, rehearsal, awake, muted, setMuted, volume, setVolume,
  screenSize, setScreenSize, soundCheck, changeCode, fullscreen, toggleFullscreen,
}: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const percent = Math.round(volume * 100);
  const automatic = screenSize === autoSize;

  // After the opening screen disappears, a remote may have no focused element.
  useEffect(() => {
    function focusGear(event: globalThis.KeyboardEvent) {
      if (event.defaultPrevented || document.activeElement !== document.body || event.repeat) return;
      if (event.key === "Enter" || event.key.startsWith("Arrow")) {
        event.preventDefault();
        trigger.current?.focus();
        if (event.key === "Enter") setOpen(true);
      }
    }
    if (!open) document.addEventListener("keydown", focusGear);
    return () => document.removeEventListener("keydown", focusGear);
  }, [open]);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (["BrowserBack", "GoBack", "Backspace"].includes(event.key)) {
      event.preventDefault();
      setOpen(false);
      return;
    }
    // Leave Left/Right to the sliders, except within the action rows.
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      const current = document.activeElement;
      if (!current?.closest(".tv-settings-actions")) return;
      const target = event.key === "ArrowLeft" ? current.previousElementSibling : current.nextElementSibling;
      if (target instanceof HTMLButtonElement && !target.disabled) {
        event.preventDefault();
        target.focus();
      }
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
      "button:enabled, input:enabled"
    ));
    const index = controls.findIndex(item => item === document.activeElement);
    if (index === -1) return;
    event.preventDefault();
    const step = event.key === "ArrowDown" ? 1 : -1;
    controls[(index + step + controls.length) % controls.length].focus();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button ref={trigger} type="button" className="tv-settings-trigger" aria-label="TV settings">
          <Settings size={21} aria-hidden="true" />
        </button>
      </DialogTrigger>
      <DialogContent className="tv-settings" showCloseButton={false} onKeyDownCapture={navigate}>
        <div>
          <DialogTitle>TV settings</DialogTitle>
          <DialogDescription>
            <span className={connected ? "tv-online" : "tv-offline"} aria-hidden="true" />
            {connected ? "TV connected" : "Reconnecting…"}{rehearsal && " · Rehearsal"}
          </DialogDescription>
        </div>
        <div className="tv-preferences">
          <div className="tv-volume tv-size">
            <label htmlFor="tv-size">
              <Scan size={19} aria-hidden="true"/>Screen size
              <span>{automatic ? "Auto" : "Manual"} · {screenSize}%</span>
            </label>
            <input id="tv-size" type="range" min={minScreenSize} max={maxScreenSize} step={1}
              aria-label="Screen size" aria-valuetext={automatic ? "Auto fit, 100%" : screenSize + "% of auto fit"} aria-describedby="tv-size-help"
              value={screenSize} onChange={event => setScreenSize(event.target.valueAsNumber)}/>
            <div className="tv-size-help">
              <span id="tv-size-help">{screenSize > autoSize ? "Zooming in may crop the edges." : "Use Left or Right to adjust."}</span>
              <button type="button" onClick={() => setScreenSize(autoSize)}>Auto fit</button>
            </div>
          </div>
          <AwakeControl awake={awake} />
          <div className="tv-mute">
            <Switch id="tv-mute" checked={muted} onCheckedChange={setMuted} />
            <label htmlFor="tv-mute">Mute sounds</label>
          </div>
          <div className="tv-volume">
            <label htmlFor="tv-volume">
              {muted || !percent ? <VolumeX size={19}/> : <Volume2 size={19}/>}
              Sound volume <span>{percent}%</span>
            </label>
            <input id="tv-volume" type="range" min={0} max={100} value={percent}
              aria-valuetext={percent + "%"} onChange={event => setVolume(event.target.valueAsNumber / 100)} />
          </div>
        </div>
        <div className="tv-settings-actions">
          <Button variant="secondary" disabled={muted || !percent} onClick={soundCheck}>
            <Volume2 size={18}/>Sound check
          </Button>
          {toggleFullscreen && (
            <Button variant="secondary" onClick={toggleFullscreen}>
              {fullscreen ? <Minimize size={18}/> : <Maximize size={18}/>}
              {fullscreen ? "Exit fullscreen" : "Fullscreen"}
            </Button>
          )}
        </div>
        <div className="tv-settings-actions">
          <Button variant="secondary" onClick={changeCode}>Change code</Button>
          <DialogClose asChild><Button className="gold-button">Done</Button></DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
