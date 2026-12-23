import type { ActName } from "@/lib/three/acts";
import { DRUMS, LOOP, PAGES, TUNE, WIN, type Cue, type Page, type Play } from "./scores";
import { createVoices, level, softClip, type Voices } from "./voices";

export { cuesFor, type Cue, type Page } from "./scores";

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
let music: { out: GainNode; tone: BiquadFilterNode; tune: GainNode; drums: GainNode; src: AudioBufferSourceNode[] } | null = null;
let wanted: string | null = null; // the page on screen

function mood(id: string) {
  if (!music || !ctx) return;
  const p = PAGES[id];
  const t = ctx.currentTime;
  music.tune.gain.setTargetAtTime(p.tune, t, 0.18);
  music.drums.gain.setTargetAtTime(p.drums, t, 0.08);
  music.tone.frequency.setTargetAtTime(p.open, t, 0.35);
}
async function startMusic() {
  if (music || !ctx || !master) return;
  const c = ctx;
  // played twice and looped over the second time, so the echo of bar four carries into bar one
  const both: Play[] = [TUNE, DRUMS];
  const [a, b] = await Promise.all(both.map((f, i) => bake(`loop:${i}`, LOOP * 2, (v, t) => (f(v, t), f(v, t + LOOP)))));
  if (!a || !b || music || !wanted || !soundOn()) return;
  const out = c.createGain();
  out.gain.value = 0;
  out.gain.setTargetAtTime(0.5, c.currentTime, 0.5);
  const tone = c.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = 500;
  tone.connect(out).connect(master!);
  const at = c.currentTime + 0.05;
  const src: AudioBufferSourceNode[] = [];
  const [tune, drums] = [a, b].map((buf) => {
    const g = c.createGain();
    g.gain.value = 0;
    g.connect(tone);
    const s = c.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.loopStart = LOOP;
    s.loopEnd = LOOP * 2;
    s.connect(g);
    s.start(at);
    src.push(s);
    return g;
  });
  music = { out, tone, tune, drums, src };
  mood(wanted);
}
function stopMusic(fade = 0.5) {
  if (!music || !ctx) return;
  const { out, src } = music;
  music = null;
  out.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
  setTimeout(() => (src.forEach((s) => s.stop()), out.disconnect()), fade * 1000 + 200);
}
/** Turn the page: the music changes with it and the page's own sounds start. */
export function wrappedPage(id: string, p: Page) {
  wanted = id;
  if (!running() || !PAGES[id]) return false;
  void startMusic();
  mood(id);
  startShow();
  if (show) PAGES[id].play(show.voices, ctx!.currentTime + 0.02, p);
  return true;
}
/** A finger on the screen holds the story: the music steps back with it. */
export function duckMusic(v: boolean) {
  if (!music || !ctx || !wanted) return;
  music.out.gain.setTargetAtTime(v ? 0.18 : 0.5, ctx.currentTime, 0.12);
}
export function endWrapped() {
  wanted = null;
  hush(0.3);
  stopMusic();
}
/** Resolves once audio may play (straight away, or after the tap that unlocks it). */
export function whenRunning(f: () => void) {
  if (!ctx) return;
  if (ctx.state === "running") f();
  else ctx.resume().then(f, () => {});
}
