import type { Hattrick, Maestro, Milestone, PlayerAwards } from "@/lib/awards";
import { MILESTONES } from "@/lib/awards";
import { weekFromKey, weekLabel } from "@/lib/honors";
import { TrophyShelf, type Shelf } from "./trophy-shelf";

type ClipWin = { weekKey: string; weekLabel: string; caption: string | null; votes: number | null; provider?: string; url?: string };
export type ClipHonours = { gotw: ClipWin[]; assist: ClipWin[]; notw: ClipWin[] };

export type Item = {
  group: string;
  key: string;
  tone: "gold" | "goldSolid" | "violet" | "violetSolid" | "red" | "volt" | "blue" | "sky";
  icon: string;
  title: string;
  sub: string;
  url: string;
  file: string;
  video?: string | null;
  /** still a secret on devices that haven't opened it */
  seal?: string | null;
};

export type Tone = Record<Item["tone"], { box: string; icon: string; btn: string }>;
const TONE: Tone = {
  violetSolid: { box: "ring-1 ring-[#A78BFA]/50 bg-[#8B5CF6]/[0.08]", icon: "bg-gradient-to-br from-[#C4B5FD] to-[#8B5CF6] text-[#1a0b3d]", btn: "bg-[#A78BFA]/20 text-[#C4B5FD]" },
  violet: { box: "ring-1 ring-[#A78BFA]/30", icon: "bg-[#A78BFA]/15 text-[#C4B5FD]", btn: "bg-[#A78BFA]/15 text-[#C4B5FD]" },
  goldSolid: { box: "ring-1 ring-gold/50 bg-gold/[0.08]", icon: "bg-gold text-[#2b1d03]", btn: "bg-gold/20 text-gold" },
  gold: { box: "ring-1 ring-gold/25", icon: "bg-gold/15 text-gold", btn: "bg-gold/15 text-gold" },
  red: { box: "ring-1 ring-depleted/25", icon: "bg-depleted/15 text-[#FF6B61]", btn: "bg-depleted/15 text-[#FF6B61]" },
  volt: { box: "ring-1 ring-win/25", icon: "bg-win/15 text-win", btn: "bg-win/15 text-win" },
  blue: { box: "ring-1 ring-white/10", icon: "bg-white/10 text-chalk", btn: "bg-white/[0.07] text-chalk" },
  sky: { box: "ring-1 ring-[#8AB4FF]/30", icon: "bg-[#8AB4FF]/15 text-[#8AB4FF]", btn: "bg-[#8AB4FF]/15 text-[#8AB4FF]" },
};

const SEASON = {
  pots: { title: "Player of the Season", icon: "crown" },
  boot: { title: "Golden Boot", icon: "cleat" },
  assist: { title: "Playmaker", icon: "assist" },
} as const;

export function TrophyCabinet({
  slug,
  name,
  awards,
  hattricks,
  maestros = [],
  milestones,
  clips,
}: {
  slug: string;
  name: string;
  awards: PlayerAwards | null;
  hattricks: Hattrick[];
  maestros?: Maestro[];
  milestones: Milestone[];
  clips?: ClipHonours;
}) {
  const items: Item[] = [];
  for (const a of awards?.season ?? [])
    items.push({
      group: a.kind,
      key: `s-${a.kind}-${a.n}`,
      tone: a.kind === "pots" ? "violetSolid" : "violet",
      icon: SEASON[a.kind].icon,
      title: SEASON[a.kind].title,
      sub: `${a.season}${a.kind === "boot" ? ` · ${a.value} goals` : a.kind === "assist" ? ` · ${a.value} assists` : ""}`,
      url: `/share/award?kind=${a.kind}&season=${a.n}`,
      file: `revorfest-${a.kind}-s${a.n}.png`,
    });
  for (const w of awards?.potwWeeks ?? [])
    items.push({ group: "potw", key: `p-${w}`, tone: "gold", icon: "trophy", title: "Player of the Week", sub: weekLabel(weekFromKey(w)), url: `/share/honors?kind=potw&week=${w}`, file: `revorfest-potw-${w}.png` });
  for (const h of hattricks)
    items.push({
      group: "hattrick",
      key: `h-${h.matchId}`,
      tone: "volt",
      icon: "hat3",
      title: h.goals >= 5 ? "Five-star show" : h.goals === 4 ? "Poker" : "Hattrick Hero",
      sub: `${h.goals} goals vs ${h.opponent} · ${h.gf}–${h.ga}`,
      url: `/share/hattrick?match=${h.matchId}&tag=${encodeURIComponent(h.gamertag)}`,
      file: `revorfest-hattrick-${h.matchId}.png`,
    });
  for (const m of maestros)
    items.push({
      group: "maestro",
      key: `ma-${m.matchId}`,
      tone: "sky",
      icon: "maestro",
      title: m.assists >= 5 ? "Assist machine" : m.assists === 4 ? "Grand Maestro" : "Maestro",
      sub: `${m.assists} assists vs ${m.opponent} · ${m.gf}–${m.ga}`,
      url: `/share/hattrick?kind=assist&match=${m.matchId}&tag=${encodeURIComponent(m.gamertag)}`,
      file: `revorfest-maestro-${m.matchId}.png`,
    });
  // only the highest milestone per stat — the lower ones are implied
  const top = milestones.filter((m, i) => milestones.findIndex((x) => x.stat === m.stat) === i);
  for (const m of top)
    items.push({
      group: "milestone",
      key: `m-${m.stat}-${m.n}`,
      tone: "blue",
      icon: "trophy",
      title: `${m.n} ${MILESTONES[m.stat].label}`,
      sub: "Club career milestone",
      url: `/share/milestone?slug=${slug}&stat=${m.stat}&n=${m.n}`,
      file: `revorfest-${slug}-${m.n}-${m.stat}.png`,
    });
  const clipSub = (c: ClipWin) => `${c.weekLabel}${c.votes ? ` · ${c.votes} vote${c.votes === 1 ? "" : "s"}` : ""}`;
  for (const c of clips?.gotw ?? [])
    items.push({ group: "gotw", key: `g-${c.weekKey}`, tone: "volt", icon: "ball", title: "Goal of the Week", sub: clipSub(c), url: `/share/showdown?cat=gotw&week=${c.weekKey}&style=poster`, file: `revorfest-gotw-${c.weekKey}.png` });
  for (const c of clips?.assist ?? [])
    items.push({ group: "aotw", key: `a-${c.weekKey}`, tone: "sky", icon: "pass", title: "Assist of the Week", sub: clipSub(c), url: `/share/showdown?cat=gotw&as=assist&week=${c.weekKey}&style=poster`, file: `revorfest-aotw-${c.weekKey}.png` });
  for (const c of clips?.notw ?? [])
    items.push({ group: "notw", key: `n-${c.weekKey}`, tone: "red", icon: "banana", title: "Nyunda of the Week", sub: clipSub(c), url: `/share/showdown?cat=notw&week=${c.weekKey}&style=poster`, file: `revorfest-notw-${c.weekKey}.png` });
  for (const w of awards?.weakWeeks ?? [])
    items.push({ group: "weak", key: `w-${w}`, tone: "red", icon: "sad", title: "Player of the Weak", sub: weekLabel(weekFromKey(w)), url: `/share/honors?kind=wpotw&week=${w}`, file: `revorfest-weak-${w}.png` });

  const ORDER: { group: string; title: string }[] = [
    { group: "pots", title: "Player of the Season" },
    { group: "boot", title: "Golden Boot" },
    { group: "assist", title: "Playmaker" },
    { group: "potw", title: "Player of the Week" },
    { group: "gotw", title: "Goal of the Week" },
    { group: "aotw", title: "Assist of the Week" },
    { group: "hattrick", title: "Hattricks this week" },
    { group: "maestro", title: "Maestro this week" },
    { group: "milestone", title: "Career milestones" },
    { group: "weak", title: "Player of the Weak" },
    { group: "notw", title: "Nyunda of the Week" },
  ];
  const shelves = ORDER.map((o) => {
    const list = items.filter((i) => i.group === o.group);
    return list.length ? { ...o, tone: list[0].tone, icon: list[0].icon, items: list } : null;
  }).filter(Boolean) as Shelf[];

  return <TrophyShelf name={name} shelves={shelves} tones={TONE} />;
}
