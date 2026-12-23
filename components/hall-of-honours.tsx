"use client";

import Link from "next/link";
import { useOpened } from "@/lib/reveals";
import { announced, seasonSeal } from "@/lib/seals";
import { LockIcon, PlayIcon } from "./icons";
import { PlayerAvatar } from "./player-avatar";
import { AwardIcon } from "./player-card";
import { ShareButton } from "./share-button";

type Kind = "pots" | "boot" | "assist";
export type HallWinner = { kind: Kind; name: string; slug: string | null; avatar: string | null; value: string; unit: string };
const TITLE: Record<Kind, [string, string]> = { pots: ["Player of the Season", "crown"], boot: ["Golden Boot", "cleat"], assist: ["Playmaker", "assist"] };

const INK: Record<Kind, string> = { pots: "text-violet-hi", boot: "text-boot", assist: "text-play" };

/** Last season's winners. A season that ended after sealing arrived stays shut until its Awards Night is watched. */
export function HallOfHonours({ season, winners }: { season: { n: number; name: string }; winners: HallWinner[] }) {
  const open = useOpened();
  const shown = winners.filter((w) => announced(season.n) || open(seasonSeal(season.n, w.kind)));
  const all = shown.length === winners.length;
  const night = `/awards/${season.n}`;

  if (!all)
    return (
      <Link href={night} style={{ "--tone": "#a78bfa" } as React.CSSProperties} className="foil foil-back flex min-h-[260px] flex-col items-center justify-center gap-5 rounded-[28px] p-6 text-center transition active:scale-[0.985]">
        <LockIcon className="size-8 text-violet-hi" />
        <span>
          <span className="text-display block text-3xl">The winners are sealed</span>
          <span className="mt-2 block text-sm text-white/65">Open them at the {season.name} Awards Night.</span>
        </span>
        <span className="rounded-full bg-violet px-7 py-3 text-sm font-semibold text-white">Reveal</span>
      </Link>
    );

  const [top, rest] = [winners.find((w) => w.kind === "pots"), winners.filter((w) => w.kind !== "pots")];
  const share = (w: HallWinner) => <ShareButton url={`/share/award?kind=${w.kind}&season=${season.n}`} filename={`revorfest-${w.kind}-s${season.n}.png`} title={`Revorfest ${TITLE[w.kind][0]}`} label="Share" className="glass hairline px-4" />;
  return (
    <div className="grid gap-3 md:grid-cols-2 md:gap-4">
      {top && (
        <div className="foil foil-violet flex min-h-[300px] flex-col justify-between rounded-[28px] p-6 md:row-span-2">
          <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(8_4_20/0.42),rgb(8_4_20/0.80)_50%,rgb(8_4_20/0.94))]" />
          <p className="flex items-center gap-2 text-sm font-semibold text-[#e6dcff]">
            <AwardIcon kind="crown" className="size-5" />
            {TITLE.pots[0]}
          </p>
          <Link href={top.slug ? `/squad/${top.slug}` : "/squad"} className="my-6 flex items-center gap-5">
            <PlayerAvatar name={top.name} src={top.avatar} className="size-24 text-2xl ring-2 ring-[#cdbdff]" />
            <span className="min-w-0">
              <span className="text-display block truncate pb-1 text-5xl">{top.name}</span>
              <span className="text-sm text-[#d9ccff]">
                {top.value} {top.unit}
              </span>
            </span>
          </Link>
          <div className="flex flex-wrap gap-2">
            <Link href={night} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-black transition active:scale-95">
              <PlayIcon className="size-4" />
              Awards Night
            </Link>
            {share(top)}
          </div>
        </div>
      )}
      {rest.map((w) => (
        <div key={w.kind} className={`foil ${w.kind === "boot" ? "foil-net" : "foil-flow"} flex items-center gap-4 rounded-[28px] p-5`}>
          <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgb(5_5_6/0.94)_30%,rgb(5_5_6/0.62))]" />
          <PlayerAvatar name={w.name} src={w.avatar} className={`size-14 text-base ring-2 ${w.kind === "boot" ? "ring-boot/80" : "ring-play/70"}`} />
          <span className="min-w-0 flex-1">
            <span className={`block text-[13px] font-semibold ${INK[w.kind]}`}>{TITLE[w.kind][0]}</span>
            <span className="block truncate text-2xl font-semibold tracking-tight">{w.name}</span>
            <span className="block text-xs text-white/65">
              {w.value} {w.unit}
            </span>
          </span>
          {share(w)}
        </div>
      ))}
    </div>
  );
}

/** Winners' chips in the club history: hidden while that season is still sealed. */
export function HistoryWinners({ n, winners }: { n: number; winners: Record<Kind, string | null> }) {
  const open = useOpened();
  const items = (["pots", "boot", "assist"] as const).filter((k) => winners[k] && (announced(n) || open(seasonSeal(n, k))));
  if (!items.length) return null;
  return (
    <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px]">
      {items.map((k) => (
        <span key={k} title={TITLE[k][0]} className={`flex items-center gap-1.5 font-semibold ${INK[k]}`}>
          <AwardIcon kind={TITLE[k][1]} className="size-4" />
          {winners[k]}
        </span>
      ))}
    </p>
  );
}
