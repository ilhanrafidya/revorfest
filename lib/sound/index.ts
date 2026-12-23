import type { ActName } from "@/lib/three/acts";
import { BEAT, DRUMS, LOOP, NAMED, PAGES, TUNE, TURN, WIN, type Cue, type Page, type Play } from "./scores";
import { createVoices, level, softClip, type Voices } from "./voices";

export { BEAT, cuesFor, ON, type Cue, type Page } from "./scores";

/** The live player. Nothing plays before a tap, the phone's silent switch is respected, and it can be turned off. */
const KEY = "rf-sound";
let ctx: AudioContext | null = null;
let voices: Voices | null = null;
let master: AudioNode | null = null;
let show: { gain: GainNode; voices: Voices; act?: ActName } | null = null;
let on: boolean | null = null;
const listeners = new Set<() => void>();

export function soundOn(): boolean {
  if (on === null)
    try {
      on = localStorage.getItem(KEY) !== "off";
    } catch {
      on = true;
    }
  return on;
}
export function setSound(v: boolean) {
  on = v;
  try {
    localStorage.setItem(KEY, v ? "on" : "off");
  } catch {
    /* storage unavailable: it lasts until the page is left */
  }
  if (v) unlock();
  else {
    hush(0.08);
    stopMusic(0.1);
  }
  listeners.forEach((f) => f());
}
export function onSound(f: () => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}

/** Call straight from a tap: browsers keep audio locked until then. */
export function unlock() {
  if (!soundOn()) return;
  try {
    if (!ctx) {
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = "ambient"; // plays along with your music, obeys the silent switch
      ctx = new AudioContext({ latencyHint: "interactive" });
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -11;
      limit.ratio.value = 6;
      limit.attack.value = 0.003;
      limit.release.value = 0.2;
      const g = ctx.createGain();
      g.gain.value = 0.8;
      const clip = softClip(ctx);
      g.connect(limit).connect(clip.in);
      clip.out.connect(ctx.destination);
      master = g;
      voices = createVoices(ctx, g);
      // nothing keeps playing in a pocket
      document.addEventListener("visibilitychange", () => void (document.hidden ? ctx?.suspend() : soundOn() && ctx?.resume()));
    }
    if (ctx.state !== "running") void ctx.resume();
  } catch {
    ctx = null;
  }
}
const running = () => !!ctx && soundOn() && ctx.state === "running";

/* ── the big moments are mixed ahead of time, off the main thread, so phones only have to play them back ── */
const baked = new Map<string, AudioBuffer | Promise<AudioBuffer | null>>();
const loud = new WeakMap<AudioBuffer, number>();
function bake(key: string, len: number, f: Play): Promise<AudioBuffer | null> {
  const had = baked.get(key);
  if (had) return Promise.resolve(had);
  if (!ctx) return Promise.resolve(null);
  const job = (async () => {
    try {
      const off = new OfflineAudioContext(2, Math.ceil(len * ctx!.sampleRate), ctx!.sampleRate);
      f(createVoices(off, off.destination), 0);
      const buf = await off.startRendering();
      if (key.startsWith("win:")) loud.set(buf, level(buf));
      baked.set(key, buf);
      return buf;
    } catch {
      baked.delete(key);
      return null;
    }
  })();
  baked.set(key, job);
  // two finishes are plenty to keep around
  const old = [...baked.keys()].filter((k) => k.startsWith("win:") && k !== key);
  if (key.startsWith("win:") && old.length > 1) baked.delete(old[0]);
  return job;
}

/** A small one-off sound. */
export function play(f: Play) {
  if (!soundOn()) return;
  unlock();
  const c = ctx;
  const v = voices;
  if (!c || !v) return;
  if (c.state === "running") f(v, c.currentTime + 0.005);
  else c.resume().then(() => f(v, c.currentTime + 0.005), () => {});
}

/** A show has its own channel, so skipping it cuts whatever is still ringing. */
export function startShow(act?: ActName) {
  hush(0.05);
  if (!soundOn() || !ctx || !master) return;
  const gain = ctx.createGain();
  gain.connect(master);
  show = { gain, voices: createVoices(ctx, gain), act };
  if (act) void bake(`win:${act}`, WIN[act].len, WIN[act].play);
}
export function cue(f: Cue[1], act?: ActName) {
  if (!running()) return;
  if (!show) startShow(act); // switched on halfway through
  if (!show || !ctx) return;
  const t = ctx.currentTime + 0.005;
  if (f !== "win") return f(show.voices, t);
  const a = act ?? show.act;
  if (!a) return;
  const buf = baked.get(`win:${a}`);
  if (buf instanceof AudioBuffer) {
    const s = ctx.createBufferSource();
    s.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = loud.get(buf) ?? 1;
    s.connect(g).connect(show.gain);
    s.start(t);
  } else WIN[a].play(show.voices, t);
}
export function hush(fade = 0.12) {
  if (!show || !ctx) return;
  const { gain } = show;
  show = null;
  gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
  setTimeout(() => gain.disconnect(), fade * 1000 + 300);
}
/** Without 3D there is no show to follow: only the moment the winner is out. */
export function verdict(act: ActName) {
  play((v, t) => WIN[act].play(v, t));
}

/* ── Wrapped ── */
let music: { out: GainNode; src: AudioBufferSourceNode[] } | null = null;
let page: { id: string; born: number } | null = null; // what is on screen, and since when (performance.now)
const LOUD = 0.5;

const loops = () => Promise.all([TUNE, DRUMS].map((f, i) => bake(`loop:${i}`, LOOP * 2, (v, t) => (f(v, t), f(v, t + LOOP)))));
/** Mix the tune while the first page is still up. */
export function prepareWrapped() {
  unlock();
  void loops();
}
function stopMusic(fade = 0.5) {
  if (!music || !ctx) return;
  const { out, src } = music;
  music = null;
  out.gain.cancelScheduledValues(ctx.currentTime);
  out.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
  setTimeout(() => (src.forEach((s) => s.stop()), out.disconnect()), fade * 1000 + 200);
}
/** How long the speaker lags behind the picture (headphones over Bluetooth can take a while). */
const lag = () => Math.min(ctx?.outputLatency || 0, 0.2);

/** Every page starts the tune on its own bar, so its first beat is the moment the page appears. */
async function startMusic() {
  const mine = page;
  const [a, b] = await loops();
  if (!a || !b || !mine || mine !== page || !running() || !ctx || !master) return;
  stopMusic(0.12);
  const p = PAGES[mine.id];
  const age = (performance.now() - mine.born) / 1000;
  const t = ctx.currentTime + 0.01;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(LOUD, t + (age > 0.2 ? 0.5 : 0.015));
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = p.open;
  tone.connect(out).connect(master);
  // looped over its second half, so the echo of bar four carries into bar one
  const at = LOOP + ((p.bar * BEAT * 4 + age + 0.01 + lag()) % LOOP);
  const src = [a, b].map((buf, i) => {
    const g = ctx!.createGain();
    g.gain.value = i ? p.drums : p.tune;
    g.connect(tone);
    const s = ctx!.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.loopStart = LOOP;
    s.loopEnd = LOOP * 2;
    s.connect(g);
    s.start(t, at);
    return s;
  });
  music = { out, src };
}

/** The old page is on its way out. */
export function wrappedTurn() {
  page = null;
  stopMusic(0.22);
  startShow();
  if (show && running()) TURN(show.voices, ctx!.currentTime);
}
/** The new page is on screen, this very frame. Late to the party (sound just switched on), only the music joins in. */
export function wrappedPage(id: string, p: Page, born: number) {
  if (!page || page.id !== id) page = { id, born };
  if (!running() || !PAGES[id]) return false;
  void startMusic();
  if (performance.now() - born < 150) {
    startShow();
    if (show) PAGES[id].play(show.voices, ctx!.currentTime + 0.01 - lag(), p);
  }
  return true;
}
/** The nickname card has just turned up. */
export function wrappedNamed() {
  if (!running()) return;
  startShow();
  if (show) NAMED(show.voices, ctx!.currentTime);
}
/** A finger on the screen holds the story: the music steps back with it. */
export function duckMusic(v: boolean) {
  if (!music || !ctx) return;
  music.out.gain.setTargetAtTime(v ? 0.18 : LOUD, ctx.currentTime, 0.12);
}
export function endWrapped() {
  page = null;
  hush(0.3);
  stopMusic();
}
/** Resolves once audio may play (straight away, or after the tap that unlocks it). */
export function whenRunning(f: () => void) {
  if (!ctx) return;
  if (ctx.state === "running") f();
  else ctx.resume().then(f, () => {});
}
