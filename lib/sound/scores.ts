import type { ActName } from "@/lib/three/acts";
import type { Voices } from "./voices";

export type Play = (v: Voices, t: number) => void;
/** [seconds into the show, what to play]; "win" is the award's own finish. Skipped shows start from the slam. */
export type Cue = [at: number, play: Play | "win"];

/** MIDI note to Hz: 60 is middle C */
const n = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const N = (...m: number[]) => m.map(n);

/** How each award sounds the moment its winner is out. No two share an instrument up front. */
export const WIN: Record<ActName, { len: number; play: Play }> = {
  // Player of the Week: the walkout. Sub, a wide blast, two stabs.
  spin: {
    len: 4.4,
    play(v, t) {
      v.sub(t, 43.7, 1.5, 0.85);
      v.braam(t, 87.3, 2.6, 0.42);
      v.crash(t, 0.2, 1.8);
      v.snare(t + 0.46, 0.34);
      v.brass(t + 0.46, N(53, 60, 65, 68), 0.26, 0.3, 1.1, 0.02);
      v.snare(t + 0.69, 0.38);
      v.brass(t + 0.69, N(56, 63, 68, 72), 1.7, 0.34, 1.15, 0.02);
      v.sub(t + 0.69, 51.9, 1.1, 0.6);
      v.crowd(t + 0.3, 3.6, 0.17);
    },
  },
  // Player of the Weak: it comes down, the stand groans, the trombone has the last word.
  fracture: {
    len: 4.6,
    play(v, t) {
      v.boom(t, 0.85);
      v.shatter(t, 0.45);
      v.crowd(t + 0.12, 2.1, 0.34, true);
      v.trombone(t + 1.0, 0.27);
    },
  },
  // Ever-present: the terrace clap, and everyone shouts at the end.
  stream: {
    len: 4.8,
    play(v, t) {
      v.taiko(t, 0.95);
      v.brass(t, N(43, 50, 55, 59), 0.9, 0.24, 0.7, 0.05);
      const s = 0.158;
      [0, 2, 4, 5, 6, 8, 9, 10, 11].forEach((b) => v.claps(t + 0.42 + b * s, 0.42));
      [0, 4, 8].forEach((b) => v.taiko(t + 0.42 + b * s, 0.55));
      const end = t + 0.42 + 13 * s;
      v.taiko(end, 1, 50);
      v.claps(end, 0.5, 18);
      v.crowd(end, 1.9, 0.4);
      v.brass(end, N(43, 50, 55, 59, 62, 67), 1.5, 0.3, 0.9, 0.03);
    },
  },
  // Most MOTM: one last flashbulb and a front-page headline.
  flashes: {
    len: 4.2,
    play(v, t) {
      v.shutter(t, 0.6);
      v.boom(t, 0.7);
      v.brass(t + 0.02, N(56, 60, 63, 68), 0.24, 0.36, 1.35, 0.015);
      v.brass(t + 0.3, N(46, 58, 62, 65, 70, 74), 2.3, 0.36, 1.3, 0.02);
      v.timpani(t + 0.3, n(46), 0.6);
      v.crash(t + 0.3, 0.26, 2.2);
      [0.75, 0.98, 1.3, 1.75].forEach((d, i) => v.shutter(t + d, 0.26, i % 2 ? 0.6 : -0.6));
      v.crowd(t + 0.35, 3.2, 0.2);
    },
  },
  // Playmaker: silk. A harp runs up the pitch into strings.
  pass: {
    len: 5,
    play(v, t) {
      v.kick(t, 0.45);
      [48, 52, 55, 59, 60, 64, 67, 71, 72, 76, 79, 83].forEach((m, i) => v.harp(t + i * 0.052, n(m), 0.2 + i * 0.006, 1.3, i / 6 - 1 + 0.08));
      v.strings(t + 0.42, N(48, 55, 64, 67, 71, 74), 3.6, 0.34, 0.4);
      v.sub(t + 0.62, 65.4, 1.8, 0.34, 1);
      v.strings(t + 1.5, N(79, 83), 2.5, 0.1, 0.7);
    },
  },
  // Golden Boot: it's in. Net, horn, roar.
  volley: {
    len: 5.4,
    play(v, t) {
      v.kick(t, 0.95);
      v.net(t + 0.09, 0.5);
      v.boom(t + 0.1, 0.6);
      v.goalHorn(t + 0.3, 2.1, 0.42);
      v.crowd(t + 0.16, 4.9, 0.46);
    },
  },
  // Player of the Season: the full orchestra, home to the final chord.
  assemble: {
    len: 7.2,
    play(v, t) {
      v.crash(t, 0.32, 2);
      v.timpani(t, n(38), 0.9);
      v.brass(t, N(50, 57, 62, 66, 69, 74), 0.62, 0.36, 1.1);
      v.timpani(t + 0.66, n(43), 0.55);
      v.brass(t + 0.66, N(43, 55, 59, 62, 67, 74), 0.34, 0.33, 1.1, 0.025);
      v.timpani(t + 1.02, n(45), 0.65);
      v.brass(t + 1.02, N(45, 57, 61, 64, 69, 76), 0.36, 0.35, 1.15, 0.025);
      const end = t + 1.42;
      v.crash(end, 0.4, 3.4);
      v.boom(end, 0.8);
      v.timpani(end, n(38), 1, 2);
      v.brass(end, N(38, 50, 57, 62, 66, 69, 74, 78), 3.4, 0.42, 1.2);
      v.choir(end, N(62, 66, 69, 74), 4.6, 0.2);
      v.strings(end, N(50, 57, 66, 74, 81), 4.4, 0.24, 0.12);
      v.crowd(end + 0.15, 4.4, 0.26);
    },
  },
};

/** The run-up to each winner, on the same clock as its animation. */
export function cuesFor(act: ActName, count = 0): Cue[] {
  switch (act) {
    case "spin":
      return [
        [0.3, (v, t) => v.riser(t, 2.8)],
        ...[0.75, 1.15, 1.6, 2.15].map((c, i): Cue => [c, (v, t) => v.whoosh(t, 0.42 + i * 0.07, 0.2, 300, 1700, i % 2 ? [0.6, -0.6] : [-0.6, 0.6])]),
        ...[0.7, 1.3, 1.9, 2.3, 2.6, 2.8, 2.95].map((c, i): Cue => [c, (v, t) => v.sub(t, 43.7, 0.28, 0.22 + i * 0.05)]),
        [3.1, "win"],
      ];
    case "fracture":
      return [
        [0.3, (v, t) => v.whoosh(t, 0.9, 0.18, 200, 1200)],
        // ta-daa! (it won't last)
        [0.92, (v, t) => (v.brass(t, N(60, 64, 67), 0.15, 0.24, 1.2, 0.015), v.brass(t + 0.17, N(65, 69, 72, 77), 0.75, 0.27, 1.2, 0.02))],
        [1.5, (v, t) => v.dread(t, 2.8)],
        ...[2.45, 3.05, 3.6, 4.05].map((c, i): Cue => [c, (v, t) => v.crack(t, 0.42 + i * 0.13)]),
        [4.3, "win"],
      ];
    case "stream": {
      const k = Math.min(Math.max(count, 8), 44);
      return [
        ...Array.from({ length: k }, (_, i): Cue => [0.45 + 2.75 * (1 - Math.pow(1 - (i + 1) / k, 1.7)), (v, t) => v.flick(t, 0.24 + 0.18 * (i / k), i / k, ((i * 0.618) % 1) - 0.5)]),
        [2.0, (v, t) => v.roll(t, 1.6, 0.5, (at, g) => v.taiko(at, g, 62), 0.13)],
        [3.7, "win"],
      ];
    }
    case "flashes":
      return [...[0.5, 0.95, 1.35, 1.7, 1.95, 2.2, 2.42, 2.6, 2.76, 2.9, 3.02, 3.13, 3.23, 3.32].map((c, i): Cue => [c, (v, t) => v.shutter(t, 0.34, i % 2 ? 0.55 : -0.55)]), [2.1, (v, t) => v.roll(t, 1.44, 0.34, (at, g) => v.snare(at, g, 0.09), 0.052)], [3.6, "win"]];
    case "pass":
      return [
        [0.4, (v, t) => (v.kick(t, 0.7, -0.5), v.whoosh(t + 0.05, 2.5, 0.26, 420, 1500, [-0.8, 0.8]))],
        // every man it passes: a string further up the harp
        ...[1.0, 1.55, 2.05, 2.5].map((c, i): Cue => [c, (v, t) => (v.kick(t, 0.3, [-0.4, 0.1, 0.5, 0.1][i]), v.harp(t, n([48, 55, 60, 64][i]), 0.28, 1.1), v.harp(t, n([55, 60, 64, 67][i]), 0.2, 1.1))]),
        [1.9, (v, t) => v.strings(t, N(43, 50, 55), 1.2, 0.16, 0.9)],
        [3.0, "win"],
      ];
    case "volley":
      return (
        [
          ...[0.75, 1.25, 1.62, 1.92, 2.16, 2.36, 2.54, 2.7].flatMap((c, i): Cue[] => [
            [c - 0.42, (v, t) => v.kick(t, 0.55 + i * 0.03, i % 2 ? 0.45 : -0.45)],
            [c, (v, t) => v.net(t, 0.28, i % 2 ? 0.25 : -0.25)],
          ]),
          // the stand gets up as the ball drops
          [1.4, (v, t) => v.crowd(t, 2.3, 0.13)],
          [2.75, (v, t) => v.riser(t, 0.85, 0.15)],
          [3.6, "win"],
        ] as Cue[]
      ).sort((a, b) => a[0] - b[0]);
    case "assemble":
      return [
        [0.2, (v, t) => v.whoosh(t, 2.2, 0.16, 260, 1400, [-0.7, 0.7])],
        [0.5, (v, t) => v.strings(t, N(38, 45), 4, 0.24, 2.4)],
        // pieces finding their place
        ...Array.from({ length: 14 }, (_, i): Cue => [1.3 + 2.8 * Math.pow(i / 13, 0.8), (v, t) => v.flick(t, 0.09 + 0.1 * (i / 13), 0.5 + i / 13, ((i * 0.618) % 1) * 1.4 - 0.7)]),
        [2.3, (v, t) => v.strings(t, N(57, 62, 66), 2.25, 0.2, 1.9)],
        [2.7, (v, t) => v.roll(t, 1.78, 0.42, (at, g) => v.timpani(at, n(38), g, 0.4))],
        [4.5, "win"],
      ];
  }
}

/* ── Wrapped: one tune under the whole story, and each page adds its own noises ── */

export const BEAT = 60 / 100;
/** four bars */
export const LOOP = BEAT * 16;
const CHORDS = [
  { bass: 38, keys: [53, 57, 60, 64] }, // Dm9
  { bass: 34, keys: [50, 53, 57, 60] }, // Bbmaj9
  { bass: 41, keys: [52, 57, 60, 67] }, // Fmaj9
  { bass: 36, keys: [52, 55, 57, 62] }, // C6/9
];
const S16 = BEAT / 4;
export const TUNE: Play = (v, t) => {
  CHORDS.forEach((c, bar) => {
    const b = t + bar * BEAT * 4;
    for (const [s, g, l] of [[0, 1, 0.95], [6, 0.7, 0.5], [10, 0.85, 0.8]] as const) v.keys(b + s * S16, N(...c.keys), l, 0.3 * g);
    for (const [s, l, o] of [[0, 0.75, 0], [7, 0.32, 0], [10, 0.5, 0], [14, 0.24, 12]] as const) v.sub(b + s * S16, n(c.bass + o), l, 0.36, 1.05);
    v.strings(b, N(c.keys[1] + 12, c.keys[3] + 12), BEAT * 4 + 0.3, 0.05, 0.8);
  });
};
export const DRUMS: Play = (v, t) => {
  for (let bar = 0; bar < 4; bar++) {
    const b = t + bar * BEAT * 4;
    for (const s of bar % 2 ? [0, 7, 10] : [0, 10]) v.kick(b + s * S16, 0.62);
    for (const s of [4, 12]) (v.snare(b + s * S16, 0.2), v.claps(b + s * S16, 0.13, 5));
    for (let s = 0; s < 16; s++) v.hat(b + s * S16 + (s % 2 ? S16 * 0.18 : 0), s % 4 === 2 ? 0.11 : s % 2 ? 0.035 : 0.06, s % 8 === 6 ? 0.12 : 0.04, s % 2 ? 0.3 : -0.1);
    if (bar === 3) [13, 14, 15].forEach((s, i) => v.snare(b + s * S16, 0.07 + i * 0.03, 0.08));
  }
};
const SCALE = [62, 65, 67, 69, 72, 74, 77, 79, 81, 84];
const step = (i: number, of: number) => n(SCALE[Math.min(Math.floor((i / Math.max(of, 1)) * SCALE.length), SCALE.length - 1)] - 12);

/**
 * When things happen on each page, in seconds after it appears. The page's animations and its sounds both
 * read from here, and everything sits on the music's grid, so what you see and what you hear land together.
 */
const B = BEAT; // 0.6 s
/** a row of `k` things arriving one after another, never faster than the eye and never longer than `span` */
const run = (k: number, span: number, slow = B / 4) => {
  const show = Math.min(k, 60);
  const gap = show ? Math.min(slow, span / show) : 0;
  return { show, gap, len: show * gap };
};
export const ON = {
  intro: { title: B },
  nights: (k: number) => ({ from: B, gap: k > 24 ? Math.min(B / 8, 3 / k) : B / 4 }),
  goals: (goals: number, assists: number) => {
    const g = { from: B, ...run(goals, B * 3) };
    const cheer = Math.ceil((g.from + g.len) / B - 0.01) * B;
    const a = { from: cheer + B, ...run(assists, B * 2) };
    return { g, cheer, a, end: Math.ceil((a.from + a.len) / B - 0.01) * B };
  },
  best: { count: B, hit: B * 3 },
  victim: { count: B, stamp: B * 3 },
  partner: { meet: B, names: B * 2, tile: (k: number) => B * 3 + (k * B) / 2 },
  style: { grow: B, stat: B * 3 },
  fact: (k: number) => B + k * B,
  awards: (k: number) => ({ land: (i: number) => B + (i * B) / 2, party: Math.ceil((B + ((k - 1) * B) / 2) / B + 0.01) * B }),
  /** the card shows on the first beat after this, once it is ready */
  nickname: { soonest: B * 2 },
  club: (rows: number) => ({ number: (i: number) => (i * B) / 2, bar: B * 2, row: (i: number) => B * 3 + ((rows - 1 - i) * B) / 2 }),
  summary: { stat: (i: number) => B + (i * B) / 4, lines: B * 3, bye: B * 4 },
};

export type Page = { nights: number; goals: number; assists: number; facts: number; trophies: number; won: boolean; rows: number };
/** `bar` is where in the tune the page comes in, so its own notes fit the chord underneath; `open` is how bright the tune is. */
export const PAGES: Record<string, { bar: number; tune: number; drums: number; open: number; play: (v: Voices, t: number, p: Page) => void }> = {
  intro: {
    bar: 0, tune: 0.8, drums: 0, open: 900,
    play(v, t) {
      v.sub(t, 36.7, 1.4, 0.5);
      v.strings(t, N(50, 57, 62, 65), 3.4, 0.18, 0.55);
      v.taiko(t + ON.intro.title, 0.7);
      v.crowd(t + ON.intro.title, 2.4, 0.1);
    },
  },
  "showing-up": {
    bar: 1, tune: 1, drums: 0.7, open: 3200,
    play(v, t, p) {
      const { from, gap } = ON.nights(p.nights);
      for (let i = 0; i < p.nights; i++) v.pop(t + from + i * gap, step(i, p.nights), 0.3, 0.12, (i % 7) / 4 - 0.75);
    },
  },
  goals: {
    bar: 0, tune: 1, drums: 1, open: 9000,
    play(v, t, p) {
      const { g, cheer, a, end } = ON.goals(p.goals, p.assists);
      for (let i = 0; i < g.show; i++) v.kick(t + g.from + i * g.gap, 0.17 + (i / g.show) * 0.14, (i / g.show) * 0.8 - 0.4);
      if (g.show) (v.net(t + cheer, 0.4), v.taiko(t + cheer, 0.5), v.crowd(t + cheer, 2.4, 0.22));
      for (let i = 0; i < a.show; i++) v.flick(t + a.from + i * a.gap, 0.2, i / a.show, 0.4 - (i / a.show) * 0.8);
      if (a.show) (v.claps(t + end, 0.4), v.taiko(t + end, 0.4));
    },
  },
  best: {
    bar: 0, tune: 0.9, drums: 0.8, open: 5000,
    play(v, t) {
      const { count, hit } = ON.best;
      v.whoosh(t, 0.42, 0.16, 300, 2200, [-0.7, 0.2]);
      v.riser(t + count, hit - count, 0.08);
      v.brass(t + hit, N(50, 57, 62, 65, 69), 1.3, 0.34, 1.1, 0.015);
      v.taiko(t + hit, 0.6);
      v.crowd(t + hit, 2.8, 0.26);
    },
  },
  victim: {
    bar: 0, tune: 0.55, drums: 0, open: 380,
    play(v, t) {
      const { stamp } = ON.victim;
      v.dread(t, stamp + 0.2, 0.16);
      v.stamp(t + stamp, 0.95);
      v.braam(t + stamp, 73.4, 1.8, 0.2);
    },
  },
  partner: {
    bar: 2, tune: 1, drums: 0.8, open: 5200,
    play(v, t) {
      const { meet, names, tile } = ON.partner;
      // both sides rush in and meet on the beat
      v.whoosh(t + meet - 0.34, 0.52, 0.22, 300, 1900, [-1, 0]);
      v.whoosh(t + meet - 0.34, 0.52, 0.22, 300, 1900, [1, 0]);
      v.taiko(t + meet, 0.65);
      v.claps(t + meet, 0.45, 3); // a high five
      v.strings(t + names, N(57, 60, 65, 69), 2.6, 0.17, 0.12);
      [0, 1, 2].forEach((k) => v.pop(t + tile(k), step(k * 3, 9), 0.32, 0.14));
    },
  },
  style: {
    bar: 0, tune: 1, drums: 1, open: 7000,
    play(v, t) {
      const { grow, stat } = ON.style;
      v.whoosh(t + grow - 0.06, 0.5, 0.17, 260, 3200);
      [50, 57, 62, 65, 69].forEach((m, i) => v.harp(t + grow + i * 0.05, n(m), 0.2, 0.9, i / 2.5 - 0.8));
      v.taiko(t + stat, 0.45);
      v.pop(t + stat, n(62), 0.3, 0.16);
    },
  },
  facts: {
    bar: 0, tune: 1, drums: 0.9, open: 4200,
    play(v, t, p) {
      for (let k = 0; k < p.facts; k++) (v.whoosh(t + ON.fact(k) - 0.2, 0.32, 0.14, 500, 2400), v.taiko(t + ON.fact(k), 0.42, 80));
    },
  },
  awards: {
    bar: 2, tune: 0.9, drums: 0.8, open: 6000,
    play(v, t, p) {
      const { land, party } = ON.awards(p.trophies);
      for (let i = 0; i < p.trophies; i++) v.taiko(t + land(i), 0.4 + 0.05 * i, 84 - i * 4);
      if (!p.won) return;
      v.brass(t + party, N(53, 60, 65, 69, 72), 1.6, 0.3, 1.2, 0.015);
      v.crash(t + party, 0.16, 1.8);
      v.crowd(t + party, 3, 0.26);
    },
  },
  nickname: {
    bar: 0, tune: 0, drums: 0, open: 300, // the music stops for this one
    play(v, t) {
      // sticks until the card is there, however long the phone takes
      for (let i = 0; i < 80; i++) v.snare(t + i * 0.06, 0.03 + 0.17 * Math.min(1, i / 20) * (i % 2 ? 0.8 : 1), 0.08);
      v.riser(t, 1.2, 0.07);
    },
  },
  club: {
    bar: 3, tune: 1, drums: 1, open: 9000,
    play(v, t, p) {
      const c = ON.club(p.rows);
      [0, 1, 2].forEach((i) => v.taiko(t + c.number(i), 0.5, 76 - i * 8));
      v.whoosh(t + c.bar - 0.05, 0.55, 0.15, 300, 2200, [-0.8, 0.8]);
      for (let i = p.rows - 1; i > 0; i--) v.pop(t + c.row(i), step(p.rows - i, p.rows + 1), 0.32, 0.14);
      if (!p.rows) return;
      v.taiko(t + c.row(0), 0.6);
      v.claps(t + c.row(0), 0.5);
      v.crowd(t + c.row(0), 2.4, 0.3);
    },
  },
  summary: {
    bar: 1, tune: 1, drums: 0.9, open: 9000,
    play(v, t) {
      const c = ON.summary;
      v.taiko(t, 0.7);
      v.brass(t, N(46, 53, 58, 62, 65), 0.9, 0.2, 1, 0.02);
      for (let i = 0; i < 6; i++) v.pop(t + c.stat(i), step(i, 6), 0.3, 0.13);
      v.brass(t + c.bye, N(41, 53, 57, 60, 65, 69), 2.8, 0.26, 1.1, 0.02);
      v.taiko(t + c.bye, 0.8);
      v.crash(t + c.bye, 0.16, 2.2);
    },
  },
};
/** the nickname, the moment the card turns up */
export const NAMED: Play = (v, t) => {
  v.sub(t, 36.7, 1.6, 0.6);
  v.braam(t, 73.4, 2.6, 0.26);
  v.crash(t, 0.24, 2.4);
  v.strings(t, N(50, 57, 62, 65, 72), 4.4, 0.24, 0.12);
  v.crowd(t + 0.05, 3.2, 0.2);
};
/** a page leaving: short, so it is over before the next one lands */
export const TURN: Play = (v, t) => v.whoosh(t, 0.26, 0.13, 400, 2400, [0.4, -0.4]);
