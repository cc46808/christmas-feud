import type {Sound} from "./game";

let context: AudioContext | null = null;
let output: GainNode | null = null;
const fallbackTones = new Set<OscillatorNode>();
let upload: HTMLAudioElement | null = null;
let playback = 0;
let complete: (() => void) | null = null;
export async function enableAudio() {
  context ??= new AudioContext();
  await context.resume();
  if (!output) {
    output = context.createGain();
    output.connect(context.destination);
  }
}

export function audioIsReady() {
  return context?.state === "running";
}

export function stopSound() {
  playback++;
  for (const tone of fallbackTones) tone.stop();
  fallbackTones.clear();
  upload?.pause();
  upload = null;
  complete?.();
}

export function setSoundVolume(volume: number) {
  if (output) output.gain.value = volume;
  if (upload) upload.volume = volume;
  if (volume === 0) stopSound();
}

function fallback(ctx: AudioContext, destination: GainNode, kind: Sound, ended: () => void) {
  const notes = kind === "correct" || kind === "review" ? [659,880]
    : kind === "win" || kind === "intro" ? [523,659,784,1047]
    : kind === "timer" ? [880,660,440] : kind === "repeat" ? [220,165] : [110,87];
  notes.forEach((freq,i) => {
    const at = ctx.currentTime + i * .14, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = kind === "strike" || kind === "repeat" ? "sawtooth" : "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(.18, at + .015);
    gain.gain.exponentialRampToValueAtTime(.001, at + (kind === "strike" ? .5 : .3));
    osc.connect(gain);
    gain.connect(destination);
    fallbackTones.add(osc);
    osc.onended = () => {
      fallbackTones.delete(osc);
      if (i === notes.length - 1) ended();
    };
    osc.start(at);
    osc.stop(at + .55);
  });
}

export async function playSound(kind: Sound, volume: number, code: string, sounds: Record<string,string>, onFinished?: () => void) {
  const ctx = context, master = output;
  if (!ctx || !master || volume <= 0) {
    // Keep the X readable even on a TV started with “Continue muted”.
    if (onFinished) setTimeout(onFinished, kind === "strike" ? 1200 : 0);
    return;
  }
  stopSound();
  setSoundVolume(volume);
  const ticket = playback;
  const ended = () => {
    if (ticket === playback) complete?.();
  };
  if (onFinished) {
    // End events set the timing, including for custom uploads. Only bail out
    // when playback stops progressing (e.g. a suspended TV audio context).
    let lastTime = 0;
    const watchdog = setInterval(() => {
      const time = upload ? upload.currentTime : fallbackTones.size ? ctx.currentTime : 0;
      if (time <= lastTime) stopSound();
      lastTime = time;
    }, 6000);
    complete = () => {
      clearInterval(watchdog);
      complete = null;
      onFinished();
    };
  }
  const key = sounds[kind];
  if (key) {
    const audio = new Audio("/api/audio/" + code + "?key=" + encodeURIComponent(key));
    upload = audio;
    audio.volume = volume;
    audio.onended = ended;
    try {
      await audio.play();
      // A failed start falls through to the built-in cue. An error after
      // playback has begun must also release a waiting TV sequence.
      audio.onerror = ended;
      if (audio.error) ended();
      return;
    } catch {
      if (ticket !== playback) return;
      audio.onended = audio.onerror = null;
      upload = null;
    }
  }
  if (ticket === playback) fallback(ctx, master, kind, ended);
}
