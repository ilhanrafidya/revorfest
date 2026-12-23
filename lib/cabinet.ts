import "server-only";
import type { Hattrick, Maestro, Milestone, MotmMatch, PlayerAwards } from "./awards";
import { MILESTONES } from "./awards";
import { weekFromKey, weekLabel } from "./honors";
import { announced, seasonSeal, weekSeal } from "./seals";
import type { CabinetItem, CabinetSlot, SlotKind } from "./cabinet-meta";

type ClipWin = { weekKey: string; weekLabel: string; caption: string | null; votes: number | null };
export type ClipHonours = { gotw: ClipWin[]; assist: ClipWin[]; notw: ClipWin[] };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });

/** Everything a player has won, sorted onto the shelves. Newest first in every slot. */
export function cabinetFor(p: {
  slug: string;
  name: string;
  awards: PlayerAwards;
  hattricks: Hattrick[];
  maestros: Maestro[];
  motm: MotmMatch[];
  milestones: Milestone[];
  clips: ClipHonours;
  /** last completed week: the only one that can still be sealed */
  lastWeek: string;
  latestSeason: number;
}): CabinetSlot[] {
  const a = p.awards;
  const season = (kind: "pots" | "boot" | "assist"): CabinetItem[] =>
    a.season
      .filter((s) => s.kind === kind)
      .sort((x, y) => y.n - x.n)
      .map((s) => ({
        plaque: s.season,
        title: s.season,
        note: s.note,
        share: { url: `/share/award?kind=${kind}&season=${s.n}`, file: `revorfest-${kind}-s${s.n}.png` },
        seal: s.n === p.latestSeason && !announced(s.n) ? seasonSeal(s.n, kind) : null,
      }));
  const week = (weeks: string[], kind: "potw" | "wpotw", noteKey: string, file: string): CabinetItem[] =>
    weeks.map((w) => ({
      plaque: weekLabel(weekFromKey(w)),
      title: weekLabel(weekFromKey(w)),
      note: a.notes[`${noteKey}:${w}`] ?? "",
      share: { url: `/share/honors?kind=${kind}&week=${w}`, file: `revorfest-${file}-${w}.png` },
      seal: w === p.lastWeek ? weekSeal(w, kind) : null,
    }));
  const clip = (list: ClipWin[], url: (w: string) => string, file: string): CabinetItem[] =>
    list.map((c) => ({
      plaque: c.weekLabel,
      title: c.caption ? `“${c.caption}”` : c.weekLabel,
      note: [c.caption ? c.weekLabel : null, c.votes ? `${c.votes} vote${c.votes === 1 ? "" : "s"}` : null].filter(Boolean).join(" · "),
      share: { url: url(c.weekKey), file: `revorfest-${file}-${c.weekKey}.png` },
    }));
  const items: Record<SlotKind, CabinetItem[]> = {
    pots: season("pots"),
    boot: season("boot"),
    assist: season("assist"),
    potw: week(a.potwWeeks, "potw", "potw", "potw"),
    motm: p.motm.map((m) => ({
      plaque: `vs ${m.opponent}`,
      title: `vs ${m.opponent}`,
      note: [m.rating != null ? `${m.rating.toFixed(1)} rating` : null, `${m.goals} G ${m.assists} A`, `${m.gf}–${m.ga}`, day(m.playedAt)].filter(Boolean).join(" · "),
      href: `/matches/${m.matchId}`,
    })),
    hattrick: p.hattricks.map((h) => ({
      plaque: `${h.goals} goals vs ${h.opponent}`,
      title: `${h.goals} goals vs ${h.opponent}`,
      note: `${h.gf}–${h.ga} · ${day(h.playedAt)}`,
      href: `/matches/${h.matchId}`,
      share: { url: `/share/hattrick?match=${h.matchId}&tag=${encodeURIComponent(h.gamertag)}`, file: `revorfest-hattrick-${h.matchId}.png` },
    })),
    maestro: p.maestros.map((m) => ({
      plaque: `${m.assists} assists vs ${m.opponent}`,
      title: `${m.assists} assists vs ${m.opponent}`,
      note: `${m.gf}–${m.ga} · ${day(m.playedAt)}`,
      href: `/matches/${m.matchId}`,
      share: { url: `/share/hattrick?kind=assist&match=${m.matchId}&tag=${encodeURIComponent(m.gamertag)}`, file: `revorfest-maestro-${m.matchId}.png` },
    })),
    gotw: clip(p.clips.gotw, (w) => `/share/showdown?cat=gotw&week=${w}&style=poster`, "gotw"),
    aotw: clip(p.clips.assist, (w) => `/share/showdown?cat=gotw&as=assist&week=${w}&style=poster`, "aotw"),
    // the highest step per stat: the lower ones are implied
    milestone: p.milestones
      .filter((m, i) => p.milestones.findIndex((x) => x.stat === m.stat) === i)
      .map((m) => ({
        plaque: `${m.n} ${MILESTONES[m.stat].label}`,
        title: `${m.n} ${MILESTONES[m.stat].label}`,
        note: "Club career",
        share: { url: `/share/milestone?slug=${p.slug}&stat=${m.stat}&n=${m.n}`, file: `revorfest-${p.slug}-${m.n}-${m.stat}.png` },
      })),
    weak: week(a.weakWeeks, "wpotw", "weak", "weak"),
    nyunda: clip(p.clips.notw, (w) => `/share/showdown?cat=notw&week=${w}&style=poster`, "notw"),
  };
  return (Object.keys(items) as SlotKind[]).map((kind) => ({ kind, items: items[kind] }));
}
