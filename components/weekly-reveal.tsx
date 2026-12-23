"use client";

import Link from "next/link";
import { useState } from "react";
import { openSeal, useSeal } from "@/lib/reveals";
import { weekSeal } from "@/lib/seals";
import { unlock } from "@/lib/sound";
import type { CardFace } from "@/lib/three/card-texture";
import { LockIcon, ReplayIcon } from "./icons";
import { PlayerAvatar } from "./player-avatar";
import { RevealOverlay } from "./reveal-overlay";
import { ShareButton } from "./share-button";
import { preloadWalkout } from "./three/lazy";

export type WeeklyWinner = { face: CardFace; name: string; slug: string | null; avatar: string | null; matches: number; rating: string; goals: number; assists: number };

const KIND = {
  potw: { title: "Player of the Week", act: "spin", foil: "foil-gold", tone: "#ddb168", ink: "text-[#ffe9bd]", soft: "text-[#e9cf98]", btn: "bg-gold text-[#2b1d03]", tease: "Someone had a week." },
  wpotw: { title: "Player of the Weak", act: "fracture", foil: "foil-weak", tone: "#ff453a", ink: "text-chalk", soft: "text-white/65", btn: "bg-depleted text-white", tease: "Someone slipped." },
} as const;

/** Last week's winner: a card face down until you turn it over, then it stays face up. */
export function WeeklyReveal({ kind, week, label, winner, empty }: { kind: "potw" | "wpotw"; week: string; label: string; winner: WeeklyWinner | null; empty?: string }) {
  const k = KIND[kind];
  const id = weekSeal(week, kind);
  const seal = useSeal(winner ? id : null);
  const [playing, setPlaying] = useState(false);
  const start = () => {
    unlock(); // sound may only start from a tap
    setPlaying(true);
  };
  const share = { url: `/share/honors?kind=${kind}&week=${week}`, filename: `revorfest-${kind}-${week}.png` };

  if (!winner)
    return (
      <div className="tile flex min-h-[270px] flex-col justify-between p-6">
        <p className="text-sm font-semibold" style={{ color: k.tone }}>
          {k.title}
        </p>
        <p className="text-sm text-mute">{empty}</p>
      </div>
    );

  const overlay = playing && (
    <RevealOverlay
      show={{ face: winner.face, photo: winner.avatar, act: k.act }}
      title={k.title}
      sub={label}
      color={k.tone}
      share={share}
      onOpened={() => openSeal(id)}
      onClose={() => setPlaying(false)}
    />
  );

  const tile =
    seal !== "open" ? (
        <button
          type="button"
          onPointerDown={preloadWalkout}
          onClick={start}
          disabled={seal === "unknown"}
          style={{ "--tone": k.tone } as React.CSSProperties}
          className="foil foil-back group flex h-full min-h-[270px] w-full flex-col items-center justify-between rounded-[28px] p-6 text-center transition active:scale-[0.985]"
        >
          <span className="flex w-full items-center justify-between text-sm font-semibold" style={{ color: k.tone }}>
            {k.title}
            <LockIcon className="size-4 opacity-80" />
          </span>
          <span className="flex flex-col items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/crest.png" alt="" className="size-20 transition duration-500 group-hover:scale-105" />
            <span className="text-sm text-white/65">
              {label} · {k.tease}
            </span>
          </span>
          <span className={`rounded-full px-7 py-3 text-sm font-semibold ${k.btn}`}>Reveal</span>
        </button>
    ) : (
    <div className={`foil ${k.foil} flex h-full min-h-[270px] flex-col justify-between rounded-[28px] p-6`}>
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(6_5_4/0.48),rgb(6_5_4/0.80)_48%,rgb(6_5_4/0.93))]" />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={`text-sm font-semibold ${k.ink}`}>{k.title}</p>
          <p className={`text-xs ${k.soft}`}>{label}</p>
        </div>
        <button type="button" onPointerDown={preloadWalkout} onClick={start} aria-label="Replay the reveal" title="Replay the reveal" className="grid size-10 shrink-0 place-items-center rounded-full bg-black/40 text-white backdrop-blur transition active:scale-90">
          <ReplayIcon className="size-[18px]" />
        </button>
      </div>
      <Link href={winner.slug ? `/squad/${winner.slug}` : "/squad"} className="mt-5 flex items-center gap-4">
        <PlayerAvatar name={winner.name} src={winner.avatar} className="size-[72px] text-xl ring-2 ring-white/50" />
        <span className="min-w-0">
          <span className="text-display block truncate pb-1 text-4xl">{winner.name}</span>
          <span className={`text-sm ${k.soft}`}>{winner.matches} matches</span>
        </span>
      </Link>
      <div className="mt-5 flex items-end justify-between gap-3">
        <dl className="flex gap-6">
          {[
            ["Rating", winner.rating],
            ["Goals", winner.goals],
            ["Assists", winner.assists],
          ].map(([n, v]) => (
            <div key={n}>
              <dd className="text-2xl font-semibold tabular-nums">{v}</dd>
              <dt className={`text-xs ${k.soft}`}>{n}</dt>
            </div>
          ))}
        </dl>
        <ShareButton url={share.url} filename={share.filename} title={`Revorfest ${k.title}`} label="Share" className="bg-white/90 px-4 text-black" />
      </div>
    </div>
    );

  // opening the seal swaps the tile; the show keeps its own place, or it would start over halfway
  return (
    <>
      {tile}
      {overlay}
    </>
  );
}
