"use client";

import { useOpened } from "@/lib/reveals";
import { hideResults } from "@/lib/seals";
import { PlayerAvatar } from "./player-avatar";
import { FOIL, type SquadPlayer } from "./squad-card";
import { ViewCardButton } from "./view-card-button";

const LINE = { default: null, gold: "Player of the Week", violet: "Player of the Season", weak: "Player of the Weak" } as const;

/** The top of a player's page, in the material of their card. */
export function ProfileHero({ p: raw, eaId, joined }: { p: Omit<SquadPlayer, "clips" | "me">; eaId: string; joined: string }) {
  const p = hideResults(raw, useOpened());
  const f = FOIL[p.finish];
  return (
    <div className={`foil ${f.cls} rounded-[32px] p-6 md:p-10`}>
      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(0_0_0/0.30),rgb(0_0_0/0.45)_40%,rgb(0_0_0/0.82))]" />
      <div className="flex flex-col gap-7 md:flex-row md:items-end md:gap-9">
        <div className="flex items-start justify-between md:contents">
          <PlayerAvatar name={p.name} src={p.avatar} className={`size-32 text-4xl shadow-[0_18px_40px_-10px_rgb(0_0_0/0.8)] ring-[3px] md:size-44 ${f.ring}`} />
          <span className={`text-display text-7xl tabular-nums md:order-3 md:ml-auto md:self-start md:text-9xl ${f.ink}`}>{p.number}</span>
        </div>
        <div className="min-w-0">
          {LINE[p.finish] && <p className={`mb-2 text-sm font-semibold ${f.ink}`}>{LINE[p.finish]}</p>}
          <h1 className="text-display truncate pb-1 text-5xl md:text-7xl">{p.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 text-[15px] font-semibold">
            {p.positions.map((x, i) => (
              <span key={x} className={i ? "text-white/65" : ""}>
                {x}
              </span>
            ))}
            {p.captain && <span className="grid size-5 place-items-center rounded-[6px] bg-white text-[11px] font-extrabold leading-none text-black" title="Captain" aria-label="Captain">C</span>}
          </p>
          <p className="mt-2 text-sm text-white/65">
            EA ID <span className="font-medium text-white">{eaId}</span> · Joined {joined}
          </p>
          <div className="mt-5">
            <ViewCardButton slug={p.slug} />
          </div>
        </div>
      </div>
    </div>
  );
}
