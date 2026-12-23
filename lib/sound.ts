import type { ActName } from "@/lib/three/acts";

/**
 * Every sound in the app is played by the browser itself: no audio files to download.
 * Nothing plays before a tap, the phone's silent switch is respected, and it can be turned off.
 */
type Ctx = BaseAudioContext;
export type Voices = ReturnType<typeof createVoices>;
/** [seconds into the show, what to play]; `skip`ped shows only play what comes from the slam on */
export type Cue = [at: number, play: (v: Voices, t: number) => void];

/** Noise and the hall take a moment to compute, so they are made once and shared by every show. */
const made = new WeakMap<Ctx, { noiseBuf: AudioBuffer; ir: AudioBuffer }>();
function buffers(ctx: Ctx) {
  const had = made.get(ctx);
  if (had) return had;
  const rate = ctx.sampleRate;
  const noiseBuf = ctx.createBuffer(1, rate * 3, rate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  // a hall: decaying noise, darker towards the end
  const ir = ctx.createBuffer(2, Math.round(rate * 2.4), rate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const k = i / d.length;
      lp += (Math.random() * 2 - 1 - lp) * (0.75 - 0.6 * k);
      d[i] = lp * Math.pow(1 - k, 2.6) * (i < rate * 0.012 ? i / (rate * 0.012) : 1);
    }
  }
  made.set(ctx, { noiseBuf, ir });
  return { noiseBuf, ir };
}

export function createVoices(ctx: Ctx, out: AudioNode) {
  const { noiseBuf, ir } = buffers(ctx);
  const hall = ctx.createConvolver();
  hall.buffer = ir;
  const hallGain = ctx.createGain();
  hallGain.gain.value = 0.55;
  hall.connect(hallGain).connect(out);

  const P = (n: AudioParam, t: number, pts: [number, number][], exp = false) => {
    n.setValueAtTime(pts[0][1], t + pts[0][0]);
    for (const [dt, v] of pts.slice(1)) exp ? n.exponentialRampToValueAtTime(Math.max(v, 0.0001), t + dt) : n.linearRampToValueAtTime(v, t + dt);
  };
  const bus = (t: number, env: [number, number][], wet = 0.2, pan = 0) => {
    const g = ctx.createGain();
    g.gain.value = 0;
    P(g.gain, t, env, false);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p).connect(out);
    if (wet) {
      const w = ctx.createGain();
      w.gain.value = wet;
      p.connect(w).connect(hall);
    }
    return { g, p };
  };
  const osc = (type: OscillatorType, f: number, t: number, len: number, to: AudioNode, detune = 0) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.detune.value = detune;
    o.connect(to);
    o.start(t);
    o.stop(t + len);
    return o;
  };
  const noise = (t: number, len: number, to: AudioNode) => {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    s.connect(to);
    s.start(t, Math.random() * 2);
    s.stop(t + len);
    return s;
  };
  const filter = (type: BiquadFilterType, f: number, q: number, to: AudioNode) => {
    const n = ctx.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = q;
    n.connect(to);
    return n;
  };

  const v = {
    /** the hit when the winner is out */
    boom(t: number, k = 1) {
      const a = bus(t, [[0, 0], [0.004, 0.95 * k], [0.22, 0.42 * k], [1.3, 0]], 0.35);
      const o = osc("sine", 118, t, 1.4, a.g);
      P(o.frequency, t, [[0, 118], [0.09, 62], [0.7, 36]], true);
      const b = bus(t, [[0, 0], [0.002, 0.5 * k], [0.05, 0.12 * k], [0.32, 0]], 0.5);
      noise(t, 0.4, filter("lowpass", 900, 0.6, b.g));
    },
    whoosh(t: number, len: number, k = 0.3, from = 350, to = 2600, pan: [number, number] = [0, 0]) {
      const a = bus(t, [[0, 0], [len * 0.62, k], [len, 0]], 0.25);
      a.p.pan.setValueAtTime(pan[0], t);
      a.p.pan.linearRampToValueAtTime(pan[1], t + len);
      const f = filter("bandpass", from, 1.1, a.g);
      P(f.frequency, t, [[0, from], [len * 0.65, to], [len, from * 1.4]], true);
      noise(t, len + 0.05, f);
    },
    /** tension, cut dead by the slam */
    riser(t: number, len: number, k = 0.2) {
      const a = bus(t, [[0, 0], [len * 0.9, k], [len, k * 1.25], [len + 0.03, 0]], 0.3);
      const f = filter("bandpass", 400, 0.8, a.g);
      P(f.frequency, t, [[0, 260], [len, 5200]], true);
      noise(t, len + 0.05, f);
      const b = bus(t, [[0, 0], [len * 0.95, k * 0.42], [len + 0.03, 0]], 0.2);
      const l = filter("lowpass", 300, 2, b.g);
      P(l.frequency, t, [[0, 200], [len, 2400]], true);
      for (const d of [-9, 7]) {
        const o = osc("sawtooth", 73.4, t, len + 0.05, l, d);
        P(o.frequency, t, [[0, 73.4], [len, 146.8]], true);
      }
    },
    chord(t: number, notes: number[], k = 0.2, len = 3.4) {
      const a = bus(t, [[0, 0], [0.03, k], [0.5, k * 0.62], [len, 0]], 0.7);
      const f = filter("lowpass", 900, 0.5, a.g);
      P(f.frequency, t, [[0, 700], [0.08, 4200], [len, 500]], true);
      notes.forEach((n, i) => {
        const g = ctx.createGain();
        g.gain.value = 0.55 / notes.length;
        g.connect(f);
        osc("sawtooth", n, t, len, g, i % 2 ? 6 : -6);
        osc("triangle", n, t, len, g, 0);
      });
    },
    bell(t: number, n: number, k = 0.12, len = 1.6, pan = 0) {
      const a = bus(t, [[0, 0], [0.004, k], [0.12, k * 0.4], [len, 0]], 0.6, pan);
      osc("sine", n, t, len, a.g);
      const m = ctx.createGain();
      P(m.gain, t, [[0, n * 1.6], [0.25, 1]], true);
      const c = osc("sine", n * 2, t, len, a.g);
      osc("sine", n * 3.51, t, len, m);
      m.connect(c.frequency);
    },
    crack(t: number, k = 0.6) {
      let at = t;
      for (let i = 0; i < 6; i++) {
        const a = bus(at, [[0, 0], [0.001, k * (1 - i * 0.12)], [0.02 + Math.random() * 0.03, 0]], 0.35, Math.random() * 0.8 - 0.4);
        noise(at, 0.07, filter("bandpass", 1500 + Math.random() * 4200, 1.6, a.g));
        at += 0.012 + Math.random() * 0.045;
      }
      const b = bus(t, [[0, 0], [0.002, k * 0.7], [0.13, 0]], 0.2);
      const o = osc("sine", 190, t, 0.2, b.g);
      P(o.frequency, t, [[0, 190], [0.1, 70]], true);
    },
    shatter(t: number, k = 0.5) {
      const a = bus(t, [[0, 0], [0.003, k * 0.9], [0.09, k * 0.35], [0.7, 0]], 0.5);
      noise(t, 0.8, filter("highpass", 2600, 0.7, a.g));
      for (let i = 0; i < 26; i++) {
        const at = t + Math.pow(Math.random(), 1.6) * 0.95;
        const len = 0.06 + Math.random() * 0.24;
        const g = bus(at, [[0, 0], [0.002, k * (0.05 + Math.random() * 0.13)], [len, 0]], 0.5, Math.random() * 1.6 - 0.8);
        osc("sine", 2100 + Math.random() * 5600, at, len + 0.02, g.g);
      }
    },
    /** a camera: mirror up, shutter, mirror down */
    shutter(t: number, k = 0.45, pan = 0) {
      for (const [d, f, g] of [[0, 2300, 1], [0.035, 4100, 0.55], [0.085, 1700, 0.8]] as const) {
        const a = bus(t + d, [[0, 0], [0.001, k * g], [0.022, 0]], 0.25, pan);
        noise(t + d, 0.04, filter("bandpass", f, 1.4, a.g));
      }
      const b = bus(t, [[0, 0], [0.004, k * 0.1], [0.3, 0]], 0.4, pan);
      const o = osc("sine", 5200, t, 0.32, b.g);
      P(o.frequency, t, [[0, 5200], [0.3, 8200]], true);
    },
    kick(t: number, k = 0.75, pan = 0) {
      const a = bus(t, [[0, 0], [0.002, k], [0.13, 0]], 0.12, pan);
      const o = osc("sine", 210, t, 0.18, a.g);
      P(o.frequency, t, [[0, 210], [0.09, 58]], true);
      const b = bus(t, [[0, 0], [0.001, k * 0.45], [0.025, 0]], 0.1, pan);
      noise(t, 0.04, filter("lowpass", 2600, 0.7, b.g));
    },
    net(t: number, k = 0.3, pan = 0) {
      const a = bus(t, [[0, 0], [0.012, k], [0.07, k * 0.5], [0.4, 0]], 0.3, pan);
      const f = filter("bandpass", 3600, 0.9, a.g);
      P(f.frequency, t, [[0, 4600], [0.4, 1500]], true);
      noise(t, 0.45, f);
    },
    /** a card landing on the pile */
    flick(t: number, k = 0.3, up = 0, pan = 0) {
      const a = bus(t, [[0, 0], [0.002, k], [0.05, 0]], 0.18, pan);
      noise(t, 0.07, filter("bandpass", 1300 * Math.pow(2, up), 1.2, a.g));
      const b = bus(t, [[0, 0], [0.002, k * 0.6], [0.07, 0]], 0.1, pan);
      osc("sine", 170 * Math.pow(2, up * 0.6), t, 0.09, b.g);
    },
    tick(t: number, k = 0.2) {
      const a = bus(t, [[0, 0], [0.001, k], [0.055, 0]], 0.3);
      osc("triangle", 1180, t, 0.07, a.g);
      osc("sine", 590, t, 0.07, a.g);
    },
    /** something is wrong */
    dread(t: number, len: number, k = 0.24) {
      const a = bus(t, [[0, 0], [len * 0.7, k], [len, 0]], 0.4);
      const f = filter("lowpass", 240, 3, a.g);
      P(f.frequency, t, [[0, 120], [len * 0.8, 620], [len, 160]], true);
      for (const n of [55, 58.3, 82.4]) osc("sawtooth", n, t, len, f, Math.random() * 8 - 4);
    },
    /** wah, wah, waaah */
    trombone(t: number, k = 0.24) {
      ([[0, 0.34, 233.1], [0.4, 0.34, 220], [0.8, 1.25, 207.7]] as const).forEach(([d, len, n], i) => {
        const at = t + d;
        const a = bus(at, [[0, 0], [0.05, k], [len * 0.7, k * 0.85], [len, 0]], 0.3);
        const f = filter("lowpass", 500, 5, a.g);
        P(f.frequency, at, [[0, 380], [0.12, 1700], [len, 420]], true);
        const o = osc("sawtooth", n, at, len + 0.05, f);
        P(o.frequency, at, [[0, n * 0.97], [0.06, n], [len, i === 2 ? n * 0.9 : n]], true);
        if (i === 2) {
          const lfo = ctx.createOscillator();
          lfo.frequency.value = 5.6;
          const d2 = ctx.createGain();
          d2.gain.value = 5;
          lfo.connect(d2).connect(o.frequency);
          lfo.start(at + 0.25);
          lfo.stop(at + len);
        }
      });
    },
    /** picking a trophy up, or sliding to the next */
    clink(t: number, k = 0.1) {
      v.bell(t, 1975, k, 0.9, -0.1);
      v.bell(t + 0.035, 2960, k * 0.5, 0.6, 0.15);
    },
  };
  return v;
}

/* ── what each award sounds like, on the same clock as its animation ── */
const D = 293.66;
const n = (semi: number) => D * Math.pow(2, semi / 12);
const WIN = [n(-24), n(-12), n(-5), n(0), n(4), n(9)]; // D6/9, open and warm
const GRAND = [n(-24), n(-12), n(-5), n(2), n(4), n(7), n(11)];
const win = (at: number, chord = WIN, bells = [12, 16, 19, 24]): Cue => [
  at,
  (v, t) => {
    v.boom(t);
    v.chord(t + 0.01, chord);
    bells.forEach((s, i) => v.bell(t + 0.12 + i * 0.09, n(s), 0.07, 1.8, i % 2 ? 0.35 : -0.35));
  },
];

export function cuesFor(act: ActName, count = 0): Cue[] {
  switch (act) {
    case "spin":
      return [[0.3, (v, t) => v.riser(t, 2.8)], ...[0.75, 1.15, 1.6, 2.15].map((c, i): Cue => [c, (v, t) => v.whoosh(t, 0.42 + i * 0.07, 0.2, 300, 1700, i % 2 ? [0.6, -0.6] : [-0.6, 0.6])]), win(3.1)];
    case "fracture":
      return [
        [0.3, (v, t) => v.whoosh(t, 0.9, 0.18, 200, 1200)],
        [0.95, (v, t) => [0, 4, 7].forEach((s, i) => v.bell(t + i * 0.09, n(12 + s), 0.07, 0.9))],
        [1.35, (v, t) => v.dread(t, 2.95)],
        ...[2.45, 3.05, 3.6, 4.05].map((c, i): Cue => [c, (v, t) => v.crack(t, 0.42 + i * 0.13)]),
        [4.3, (v, t) => (v.boom(t, 0.85), v.shatter(t))],
        [5.25, (v, t) => v.trombone(t)],
      ];
    case "stream": {
      const k = Math.min(Math.max(count, 8), 44);
      return [
        ...Array.from({ length: k }, (_, i): Cue => [0.45 + 2.75 * (1 - Math.pow(1 - (i + 1) / k, 1.7)), (v, t) => v.flick(t, 0.2 + 0.16 * (i / k), i / k, ((i * 0.618) % 1) - 0.5)]),
        [2.2, (v, t) => v.riser(t, 1.5, 0.13)],
        win(3.7),
      ];
    }
    case "flashes":
      return [...[0.5, 0.95, 1.35, 1.7, 1.95, 2.2, 2.42, 2.6, 2.76, 2.9, 3.02, 3.13, 3.23, 3.32].map((c, i): Cue => [c, (v, t) => v.shutter(t, 0.34, i % 2 ? 0.55 : -0.55)]), win(3.6)];
    case "pass":
      return [
        [0.4, (v, t) => (v.kick(t, 0.7, -0.5), v.whoosh(t + 0.05, 2.5, 0.26, 420, 1500, [-0.8, 0.8]))],
        ...[1.0, 1.55, 2.05, 2.5].map((c, i): Cue => [c, (v, t) => v.bell(t, n([12, 16, 19, 24][i]), 0.08, 1.1, [-0.4, 0.1, 0.5, 0.1][i])]),
        win(3.0),
      ];
    case "volley":
      return ([
        ...[0.75, 1.25, 1.62, 1.92, 2.16, 2.36, 2.54, 2.7].flatMap((c, i): Cue[] => [
          [c - 0.42, (v, t) => v.kick(t, 0.55 + i * 0.03, i % 2 ? 0.45 : -0.45)],
          [c, (v, t) => v.net(t, 0.28, i % 2 ? 0.25 : -0.25)],
        ]),
        [2.75, (v, t) => v.riser(t, 0.85, 0.15)],
        win(3.6),
      ] as Cue[]).sort((a, b) => a[0] - b[0]);
    case "assemble":
      return [
        [0.2, (v, t) => v.whoosh(t, 2.2, 0.16, 260, 1400, [-0.7, 0.7])],
        ...Array.from({ length: 18 }, (_, i): Cue => [1.3 + 2.9 * Math.pow(i / 17, 0.8), (v, t) => v.bell(t, n([12, 14, 16, 19, 21, 24, 26, 28][(i * 5) % 8]), 0.03 + 0.03 * (i / 17), 0.9, ((i * 0.618) % 1) * 1.4 - 0.7)]),
        [2.5, (v, t) => v.riser(t, 2.0, 0.2)],
        win(4.5, GRAND, [12, 16, 19, 23, 26, 28]),
      ];
  }
}

/* ── the live player ── */
const KEY = "rf-sound";
let ctx: AudioContext | null = null;
let voices: Voices | null = null;
let show: { gain: GainNode; voices: Voices } | null = null;
let master: AudioNode | null = null;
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
  else hush(0.08);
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
      limit.threshold.value = -12;
      limit.ratio.value = 5;
      limit.attack.value = 0.003;
      limit.release.value = 0.18;
      const g = ctx.createGain();
      g.gain.value = 0.85;
      g.connect(limit).connect(ctx.destination);
      master = g;
      voices = createVoices(ctx, g);
    }
    if (ctx.state !== "running") void ctx.resume();
  } catch {
    ctx = null;
  }
}

/** A small one-off sound. */
export function play(f: (v: Voices, t: number) => void) {
  if (!soundOn()) return;
  unlock();
  const c = ctx;
  const v = voices;
  if (!c || !v) return;
  if (c.state === "running") f(v, c.currentTime + 0.005);
  else c.resume().then(() => f(v, c.currentTime + 0.005), () => {});
}

/** A show has its own channel, so skipping it cuts whatever is still ringing. */
export function startShow() {
  hush(0.05);
  if (!soundOn() || !ctx || !master) return;
  const gain = ctx.createGain();
  gain.connect(master);
  show = { gain, voices: createVoices(ctx, gain) };
}
export function cue(f: Cue[1]) {
  if (!ctx || !soundOn() || ctx.state !== "running") return;
  if (!show) startShow(); // switched on halfway through
  if (show) f(show.voices, ctx.currentTime + 0.005);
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
  const end = cuesFor(act).slice(act === "fracture" ? -2 : -1);
  play((v, t) => end.forEach(([at, f]) => f(v, t + at - end[0][0])));
}
