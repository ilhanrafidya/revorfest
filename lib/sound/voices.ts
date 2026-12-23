/**
 * Every sound in the app is played by the browser itself: no audio files to download.
 * These are the instruments; what they play is in scores.ts.
 */
type Ctx = BaseAudioContext;
export type Voices = ReturnType<typeof createVoices>;
/** Noise and the hall take a moment to compute, so they are made once and shared by every show. */
const made = new Map<number, { noiseBuf: AudioBuffer; ir: AudioBuffer }>();
function buffers(ctx: Ctx) {
  const rate = ctx.sampleRate;
  const had = made.get(rate);
  if (had) return had;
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
  made.set(rate, { noiseBuf, ir });
  return { noiseBuf, ir };
}

/** The last thing before the speaker: rounds off peaks instead of letting them crackle. */
export function softClip(ctx: Ctx) {
  const s = ctx.createWaveShaper();
  const c = new Float32Array(2049);
  for (let i = 0; i < c.length; i++) {
    const x = (i / 1024 - 1) * 2; // takes up to twice full scale
    const a = Math.abs(x);
    c[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.36 * Math.tanh((a - 0.6) / 0.36));
  }
  s.curve = c;
  const g = ctx.createGain();
  g.gain.value = 0.5;
  g.connect(s);
  return { in: g, out: s };
}
/** How far to turn a finished mix up or down so every award lands equally hard. */
export function level(buf: AudioBuffer, target = 0.25) {
  const a = buf.getChannelData(0);
  const b = buf.getChannelData(1);
  const w = Math.round(buf.sampleRate * 0.2) * 2;
  let peak = 0;
  let sum = 0;
  let loud = 0;
  for (let i = 0; i < a.length; i += 2) {
    const m = (a[i] + b[i]) / 2;
    peak = Math.max(peak, Math.abs(a[i]), Math.abs(b[i]));
    sum += m * m;
    if (i >= w) {
      const o = (a[i - w] + b[i - w]) / 2;
      sum -= o * o;
    }
    loud = Math.max(loud, sum);
  }
  return Math.min(target / Math.sqrt((loud * 2) / w), 1.25 / peak);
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

  const drive = (amount: number, to: AudioNode) => {
    const s = ctx.createWaveShaper();
    const c = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) c[i] = Math.tanh((i / 511.5 - 1) * amount);
    s.curve = c;
    s.connect(to);
    return s;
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
    /** picking a trophy up, or setting it down: felt and wood, with a little metal in it */
    clink(t: number, k = 0.3) {
      v.pop(t, 210, k, 0.12);
      const a = bus(t, [[0, 0], [0.002, k * 0.1], [0.16, 0]], 0.4);
      noise(t, 0.18, filter("bandpass", 3100, 9, a.g));
    },
    /** a soft round blip */
    pop(t: number, f: number, k = 0.3, len = 0.1, pan = 0) {
      const a = bus(t, [[0, 0], [0.003, k], [len, 0]], 0.12, pan);
      const o = osc("sine", f * 1.7, t, len + 0.02, a.g);
      P(o.frequency, t, [[0, f * 1.7], [0.03, f]], true);
    },
    /** a stick on a covered drum */
    tap(t: number, k = 0.3, f = 150) {
      const a = bus(t, [[0, 0], [0.002, k], [0.1, 0]], 0.22);
      const o = osc("sine", f * 1.5, t, 0.12, a.g);
      P(o.frequency, t, [[0, f * 1.5], [0.05, f]], true);
      const b = bus(t, [[0, 0], [0.001, k * 0.5], [0.05, 0]], 0.25);
      noise(t, 0.06, filter("bandpass", 1900, 0.8, b.g));
    },
    snare(t: number, k = 0.3, len = 0.17) {
      const a = bus(t, [[0, 0], [0.001, k], [0.03, k * 0.5], [len, 0]], 0.25);
      noise(t, len + 0.02, filter("highpass", 1400, 0.6, a.g));
      const b = bus(t, [[0, 0], [0.002, k * 0.8], [0.09, 0]], 0.1);
      osc("triangle", 196, t, 0.1, b.g);
    },
    hat(t: number, k = 0.1, len = 0.04, pan = 0.15) {
      const a = bus(t, [[0, 0], [0.001, k], [len, 0]], 0.03, pan);
      noise(t, len + 0.02, filter("highpass", 7600, 0.8, a.g));
    },
    /** a big skin drum */
    taiko(t: number, k = 0.8, f = 58) {
      const a = bus(t, [[0, 0], [0.003, k], [0.12, k * 0.5], [0.75, 0]], 0.4);
      const o = osc("sine", f * 2.1, t, 0.8, a.g);
      P(o.frequency, t, [[0, f * 2.1], [0.06, f * 1.12], [0.6, f]], true);
      const b = bus(t, [[0, 0], [0.001, k * 0.5], [0.07, 0]], 0.5);
      noise(t, 0.09, filter("lowpass", 1100, 0.7, b.g));
    },
    timpani(t: number, f: number, k = 0.6, len = 1.3) {
      const a = bus(t, [[0, 0], [0.004, k], [0.16, k * 0.55], [len, 0]], 0.45);
      const o = osc("sine", f * 1.25, t, len, a.g);
      P(o.frequency, t, [[0, f * 1.25], [0.05, f]], true);
      const b = bus(t, [[0, 0], [0.003, k * 0.32], [len * 0.5, 0]], 0.4);
      osc("sine", f * 1.5, t, len * 0.5, b.g);
      osc("sine", f * 1.99, t, len * 0.5, b.g);
      const c = bus(t, [[0, 0], [0.001, k * 0.35], [0.06, 0]], 0.4);
      noise(t, 0.08, filter("lowpass", 700, 0.7, c.g));
    },
    /** sticks speeding up into something */
    roll(t: number, len: number, k: number, hit: (at: number, k: number) => void, step = 0.066) {
      const n = Math.floor(len / step);
      for (let i = 0; i < n; i++) hit(t + i * step + (i % 2) * 0.006, k * (0.12 + 0.88 * Math.pow(i / n, 2.1)));
    },
    crash(t: number, k = 0.3, len = 2.4) {
      const a = bus(t, [[0, 0], [0.004, k], [0.25, k * 0.42], [len, 0]], 0.35, 0.2);
      noise(t, len, filter("highpass", 4200, 0.5, a.g));
      const b = bus(t, [[0, 0], [0.004, k * 0.5], [len * 0.45, 0]], 0.35, -0.2);
      noise(t, len, filter("bandpass", 2700, 1.4, b.g));
    },
    /** trumpets, horns and trombones on one chord */
    brass(t: number, notes: number[], len: number, k = 0.3, bright = 1, attack = 0.04) {
      for (const side of [-1, 1]) {
        const a = bus(t, [[0, 0], [attack, k], [attack + 0.12, k * 0.78], [Math.max(len * 0.75, attack + 0.13), k * 0.7], [len, 0]], 0.42, side * 0.32);
        const f = filter("lowpass", 700, 1.1, a.g);
        P(f.frequency, t, [[0, 420], [attack + 0.03, 3600 * bright], ...(len > attack + 0.4 ? [[attack + 0.25, 2300 * bright] as [number, number]] : []), [len, 900]], true);
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 5.2;
        const depth = ctx.createGain();
        P(depth.gain, t, [[0, 0], [Math.min(0.35, len * 0.5), 0], [Math.max(len * 0.9, 0.36), 9]]);
        lfo.connect(depth);
        lfo.start(t);
        lfo.stop(t + len);
        notes.forEach((n, i) => {
          if (notes.length > 2 && i % 2 === (side > 0 ? 1 : 0) && i > 1) return; // spread across the stage
          const g = ctx.createGain();
          g.gain.value = 0.62 / Math.sqrt(notes.length);
          g.connect(f);
          for (const d of [-6, 5]) {
            const o = osc("sawtooth", n, t, len, g, d + side * 2);
            P(o.frequency, t, [[0, n * 0.972], [attack + 0.015, n]], true);
            depth.connect(o.detune);
          }
        });
      }
    },
    /** a whole string section */
    strings(t: number, notes: number[], len: number, k = 0.2, attack = 0.35) {
      notes.forEach((n, i) => {
        const a = bus(t, [[0, 0], [attack, k / Math.sqrt(notes.length)], [Math.max(len * 0.7, attack + 0.05), (k * 0.85) / Math.sqrt(notes.length)], [len, 0]], 0.5, notes.length > 1 ? (i / (notes.length - 1)) * 1.1 - 0.55 : 0);
        const f = filter("lowpass", 2100, 0.4, a.g);
        P(f.frequency, t, [[0, 900], [attack, 2600], [len, 1100]], true);
        for (const d of [-13, -4, 6, 12]) osc("sawtooth", n, t + Math.random() * 0.02, len, f, d);
      });
    },
    /** voices on an open "aah" */
    choir(t: number, notes: number[], len: number, k = 0.2, attack = 0.3) {
      const a = bus(t, [[0, 0], [attack, k], [len * 0.7, k * 0.8], [len, 0]], 0.75);
      const mouth = [[690, 1, 7], [1120, 0.55, 9], [2550, 0.3, 11]].map(([f, g, q]) => {
        const e = ctx.createGain();
        e.gain.value = g * 1.6;
        e.connect(a.g);
        return filter("bandpass", f, q, e);
      });
      notes.forEach((n) => {
        for (const d of [-9, 8]) {
          const g = ctx.createGain();
          g.gain.value = 1.4 / notes.length;
          mouth.forEach((m) => g.connect(m));
          const o = osc("sawtooth", n, t, len, g, d);
          const lfo = ctx.createOscillator();
          lfo.frequency.value = 4.7 + Math.random();
          const w = ctx.createGain();
          w.gain.value = 11;
          lfo.connect(w).connect(o.detune);
          lfo.start(t);
          lfo.stop(t + len);
        }
      });
    },
    /** a low, wide, distorted blast */
    braam(t: number, f0: number, len = 2.2, k = 0.4) {
      const a = bus(t, [[0, 0], [0.05, k], [len * 0.35, k * 0.7], [len, 0]], 0.5);
      const f = filter("lowpass", 300, 1.6, a.g);
      P(f.frequency, t, [[0, 180], [0.09, 2100], [len * 0.5, 700], [len, 160]], true);
      const d = drive(5, f);
      for (const [m, g] of [[1, 0.5], [1.006, 0.5], [0.5, 0.6], [1.498, 0.28], [2.004, 0.2]] as const) {
        const e = ctx.createGain();
        e.gain.value = g * 0.4;
        e.connect(d);
        osc("sawtooth", f0 * m, t, len, e, Math.random() * 8 - 4);
      }
    },
    /** the sub that rattles the car */
    sub(t: number, f0: number, len = 0.9, k = 0.7, from = 2.4) {
      const a = bus(t, [[0, 0], [0.004, k], [len * 0.4, k * 0.7], [len, 0]], 0.05);
      const o = osc("sine", f0 * from, t, len, drive(1.7, a.g));
      P(o.frequency, t, [[0, f0 * from], [0.05, f0 * 1.06], [len, f0]], true);
    },
    /** the horn they blow when it goes in */
    goalHorn(t: number, len = 1.9, k = 0.3) {
      const a = bus(t, [[0, 0], [0.05, k], [len - 0.12, k * 0.92], [len, 0]], 0.55);
      const f = filter("lowpass", 2900, 0.9, a.g);
      const d = drive(3.2, f);
      for (const n of [174.6, 220, 261.6]) {
        const g = ctx.createGain();
        g.gain.value = 0.26;
        g.connect(d);
        for (const c of [-11, 9]) {
          const o = osc("sawtooth", n, t, len, g, c);
          P(o.frequency, t, [[0, n * 0.93], [0.11, n], [len - 0.1, n], [len, n * 0.94]], true);
        }
      }
    },
    /** a stand full of people. `sad` lets it sink into a groan */
    crowd(t: number, len = 3.2, k = 0.3, sad = false) {
      const env: [number, number][] = sad ? [[0, 0], [0.12, k], [len * 0.45, k * 0.75], [len, 0]] : [[0, 0], [0.18, k * 0.75], [0.55, k], [len * 0.45, k * 0.7], [len, 0]];
      for (const side of [-1, 1]) {
        const a = bus(t, env, 0.4, side * 0.55);
        for (const [f, g, q] of sad ? [[420, 1, 2.2], [760, 0.6, 3], [1900, 0.12, 2]] : [[480, 0.7, 2], [700, 1, 2.2], [1150, 0.85, 2.4], [2300, 0.2, 1.6], [4000, 0.05, 1]]) {
          const e = ctx.createGain();
          e.connect(a.g);
          // the stand breathes: it is never one flat hiss
          let at = 0;
          const pts: [number, number][] = [];
          while (at < len) {
            pts.push([at, g * (0.55 + Math.random() * 0.75)]);
            at += 0.09 + Math.random() * 0.16;
          }
          P(e.gain, t, pts);
          const b = filter("bandpass", f * (1 + side * 0.04), q, e);
          if (sad) P(b.frequency, t, [[0, f * 1.12], [len, f * 0.72]], true);
          noise(t, len, b);
        }
      }
      // single voices sticking out of it
      const mouth = sad ? [[430, 5], [820, 6]] : [[700, 5], [1200, 6], [2600, 8]];
      const n = sad ? 10 : 16;
      for (let i = 0; i < n; i++) {
        const s = t + Math.random() * (sad ? 0.16 : 0.5);
        const l = len * (0.45 + Math.random() * 0.35);
        const pitch = 130 + Math.random() * 230;
        const a = bus(s, [[0, 0], [0.09, k * 0.27], [l * 0.6, k * 0.19], [l, 0]], 0.5, Math.random() * 1.6 - 0.8);
        const g = ctx.createGain();
        g.gain.value = 0.9;
        const o = osc("sawtooth", pitch, s, l, g);
        P(o.frequency, s, sad ? [[0, pitch * 1.08], [l, pitch * 0.62]] : [[0, pitch * 0.8], [0.22, pitch * 1.18], [l, pitch * 0.95]], true);
        mouth.forEach(([f, q]) => g.connect(filter("bandpass", f * (0.92 + Math.random() * 0.16), q, a.g)));
      }
    },
    /** everybody claps once, nearly together */
    claps(t: number, k = 0.3, n = 13) {
      for (let i = 0; i < n; i++) {
        const at = t + Math.random() * 0.028;
        const a = bus(at, [[0, 0], [0.001, k * (0.35 + Math.random() * 0.5)], [0.05 + Math.random() * 0.03, 0]], 0.3, Math.random() * 1.7 - 0.85);
        noise(at, 0.09, filter("bandpass", 950 + Math.random() * 1300, 1.5, a.g));
      }
    },
    /** a harp string */
    harp(t: number, f0: number, k = 0.2, len = 0.95, pan = 0) {
      const a = bus(t, [[0, 0], [0.004, k], [0.1, k * 0.5], [len, 0]], 0.5, pan);
      const f = filter("lowpass", 2600, 0.6, a.g);
      P(f.frequency, t, [[0, 3000], [len, 420]], true);
      osc("triangle", f0, t, len, f);
      osc("sawtooth", f0, t, len, filter("lowpass", f0 * 2.4, 0.5, f), 3);
    },
    /** a mellow electric piano */
    keys(t: number, notes: number[], len = 0.7, k = 0.16) {
      const a = bus(t, [[0, 0], [0.008, k], [0.14, k * 0.55], [len, 0]], 0.22);
      const f = filter("lowpass", 1500, 0.4, a.g);
      notes.forEach((n) => {
        const g = ctx.createGain();
        g.gain.value = 1 / notes.length;
        g.connect(f);
        osc("sine", n, t, len, g);
        const h = ctx.createGain();
        h.gain.value = 0.22;
        h.connect(g);
        osc("triangle", n * 2, t, len, h, 4);
      });
    },
    /** a rubber stamp landing */
    stamp(t: number, k = 0.6) {
      v.taiko(t, k * 0.8, 74);
      const a = bus(t, [[0, 0], [0.001, k * 0.6], [0.045, 0]], 0.2);
      noise(t, 0.06, filter("bandpass", 1500, 0.8, a.g));
    },
  };
  return v;
}

