"use client";

import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { DUR, EASE } from "@/lib/motion";
import { ShareButton } from "./share-button";

type Stats = { scope: string; matches: number; goals: number; assists: number; motm: number; winRate: number | null; rating: number | null };
type SeasonAward = { kind: "pots" | "boot" | "assist"; season: string; value: number };
export type CardData = {
  slug: string;
  name: string;
  number: number;
  positions: string[];
  avatar: string | null;
  stats: Stats;
  career?: Stats | null;
  awards: { potw: number; weak: number; season: SeasonAward[] };
  gold: boolean;
};

const AWARD: Record<SeasonAward["kind"], { label: string; icon: string }> = {
  pots: { label: "Player of the Season", icon: "crown" },
  boot: { label: "Golden Boot", icon: "cleat" },
  assist: { label: "Playmaker", icon: "assist" },
};

export function AwardIcon({ kind, className = "size-3.5" }: { kind: string; className?: string }) {
  const p = { viewBox: "0 0 24 24", className, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (kind) {
    case "crown":
      return <svg {...p}><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" /></svg>;
    case "boot":
      return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7l4 3-1.5 4.5h-5L8 10z" /></svg>;
    case "assist":
      return <svg {...p}><path d="M4 17c4-1 6-5 8-10M12 7l-3 1M12 7l1 3" /><circle cx="18" cy="17" r="3" /></svg>;
    case "pass":
      return <svg {...p}><circle cx="5" cy="17" r="2.2" /><circle cx="19" cy="7" r="2.2" /><path d="M7 15.2C9.5 9 13 7.5 16.6 7.3" strokeDasharray="2.2 2.8" /><path d="M14.6 5.6l2.2 1.7-1.6 2.3" /></svg>;
    case "hat3":
      return <svg {...p}><circle cx="6.5" cy="15.5" r="4" /><circle cx="17.5" cy="15.5" r="4" /><circle cx="12" cy="7" r="4" /></svg>;
    case "maestro":
      return <svg {...p}><path d="M4 7l4 5-4 5M10 7l4 5-4 5M16 7l4 5-4 5" /></svg>;
    case "ball":
      return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7.5l3.6 2.6-1.4 4.2H9.8l-1.4-4.2zM12 7.5V3.2M15.6 10.1l4-1.4M14.2 14.3l2.6 3.6M9.8 14.3l-2.6 3.6M8.4 10.1l-4-1.4" /></svg>;
    case "cleat":
      return <svg {...p}><path d="M3 15.5V8h5l1 3.2c3.6.5 7.4 1.6 10 3.2.9.6.6 2.1-.5 2.1H3z" /><path d="M6 17v2M10 17v2M14 17v2M18 17v2" /></svg>;
    case "banana":
      return (
        <svg {...p}>
          <path d="M12 3v3" />
          <path d="M11 6C8 8 5.6 11.4 4.6 16.6c-.2 1 .8 1.7 1.6 1.1C8 16.2 9.9 12.6 11.2 9.6" />
          <path d="M13 6c3 2 5.4 5.4 6.4 10.6.2 1-.8 1.7-1.6 1.1-1.8-1.5-3.7-5.1-5-8.1" />
          <path d="M10.8 9.4c-.7 3.9-.3 7.6 1.2 11.1 1.5-3.5 1.9-7.2 1.2-11.1" />
        </svg>
      );
    case "clip":
      return <svg {...p}><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M10 9.5l4.5 2.5L10 14.5z" /></svg>;
    case "blunder":
      return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M8 9l2 2M10 9l-2 2M14 9l2 2M16 9l-2 2M9 16.5c1.8-1.2 4.2-1.2 6 0" /></svg>;
    case "trophy":
      return <svg {...p}><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6" /></svg>;
    default:
      return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01M9 16c1.6-1.5 4.4-1.5 6 0" /></svg>;
  }
}

/** The Revorfest player card. Gold edition for Player of the Season winners. */
export function PlayerCardView({ c }: { c: CardData }) {
  const s = c.stats;
  const gold = c.gold;
  const ga = s.matches ? ((s.goals + s.assists) / s.matches).toFixed(1) : "—";
  const pots = c.awards.season.find((a) => a.kind === "pots");
  return (
    <div
      className={`relative w-[300px] overflow-hidden rounded-[28px] p-5 text-chalk ${
        gold ? "border border-gold/70 bg-[#1f1708]" : "border border-[color-mix(in_oklab,var(--accent-2)_60%,transparent)] bg-[color-mix(in_oklab,var(--accent-2)_22%,#07090f)]"
      }`}
    >
      <span aria-hidden className={`text-display pointer-events-none absolute -right-2 -top-6 text-[150px] leading-none tracking-[-0.06em] ${gold ? "text-gold/10" : "text-white/[0.07]"}`}>
        {c.number}
      </span>
      <div className="relative flex items-start justify-between">
        <div>
          <p className={`text-display text-5xl leading-[0.9] tabular-nums ${gold ? "text-[#F2CF8A]" : "text-accent"}`}>{s.rating ? s.rating.toFixed(1) : "—"}</p>
          <p className={`mt-1.5 text-sm font-bold tracking-[0.12em] ${gold ? "text-gold" : ""}`}>{c.positions[0]}</p>
        </div>
        {gold ? (
          <p className="text-right text-[11px] font-bold leading-tight tracking-[0.12em] text-gold">
            PLAYER OF
            <br />
            THE SEASON
          </p>
        ) : (
          <div className="text-right">
            <p className="text-2xl font-extrabold tracking-tight">#{c.number}</p>
            <p className="text-[11px] tracking-[0.12em] text-white/55">REVORFEST</p>
          </div>
        )}
      </div>

      <div className={`relative mx-auto mt-2 size-[150px] overflow-hidden rounded-full border-[3px] ${gold ? "border-gold bg-[#3a2b0e]" : "border-accent bg-white/10"}`}>
        {c.avatar ? (
          <img src={c.avatar} alt={c.name} className="size-full object-cover" />
        ) : (
          <span className={`grid size-full place-items-center text-5xl font-bold ${gold ? "text-[#F2CF8A]" : ""}`}>{c.name.slice(0, 2).toUpperCase()}</span>
        )}
      </div>

      <p className={`relative mt-4 truncate text-center text-3xl font-extrabold uppercase tracking-tight ${gold ? "text-[#F7E2B0]" : ""}`}>{c.name}</p>
      <p className={`relative mt-0.5 text-center text-xs ${gold ? "text-gold" : "text-white/60"}`}>
        {gold ? `#${c.number} · ${pots?.season ?? ""}` : c.positions.join(" · ")}
      </p>

      <div className={`relative mt-4 grid grid-cols-3 gap-y-3 border-t pt-4 ${gold ? "border-gold/25" : "border-white/[0.08]"}`}>
        {[
          ["MP", s.matches],
          ["GOL", s.goals],
          ["AST", s.assists],
          ["MOTM", s.motm],
          ["WIN", s.winRate != null ? `${s.winRate}%` : "—"],
          ["G+A/MP", ga],
        ].map(([k, v]) => (
          <div key={k} className="text-center">
            <p className="text-[22px] font-bold leading-none tracking-tight tabular-nums">{v}</p>
            <p className="mt-1 text-[11px] tracking-[0.12em] text-white/55">{k}</p>
          </div>
        ))}
      </div>

      {(c.awards.season.length > 0 || c.awards.potw > 0 || c.awards.weak > 0) && (
        <div className="relative mt-4 flex flex-wrap justify-center gap-1.5">
          {c.awards.season.map((a, i) => (
            <span
              key={i}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                a.kind === "pots" ? "bg-gold text-[#2b1d03]" : "bg-gold/15 text-gold"
              }`}
            >
              <AwardIcon kind={AWARD[a.kind].icon} />
              {AWARD[a.kind].label} <span className="opacity-60">{a.season.replace("Season ", "S")}</span>
            </span>
          ))}
          {c.awards.potw > 0 && (
            <span className="flex items-center gap-1 rounded-full bg-gold/15 px-2.5 py-1 text-[11px] font-semibold text-gold">
              <AwardIcon kind="trophy" />
              POTW ×{c.awards.potw}
            </span>
          )}
          {c.awards.weak > 0 && (
            <span className="flex items-center gap-1 rounded-full bg-depleted/15 px-2.5 py-1 text-[11px] font-semibold text-[#FF6B61]">
              <AwardIcon kind="sad" />
              Weak ×{c.awards.weak}
            </span>
          )}
        </div>
      )}

      <div className={`relative mt-4 flex justify-between text-[11px] tracking-[0.12em] ${gold ? "text-gold/70" : "text-white/45"}`}>
        <span>{s.scope.toUpperCase()}</span>
        <span>{gold ? "GOLD EDITION" : "REVORFEST"}</span>
      </div>
    </div>
  );
}

/** Opens a player's card in a sheet; fetches it on demand. */
export function CardSheet({ slug, onClose, showProfile = true }: { slug: string | null; onClose: () => void; showProfile?: boolean }) {
  const [data, setData] = useState<CardData | null>(null);
  const [failed, setFailed] = useState(false);
  const [scope, setScope] = useState<"season" | "all">("season");
  const view = data ? (scope === "all" && data.career ? { ...data, stats: data.career } : data) : null;

  useEffect(() => {
    if (!slug) return;
    setScope("season");
    let live = true;
    setData(null);
    setFailed(false);
    fetch(`/api/card/${slug}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: CardData) => {
        if (!live) return;
        setData(d);
        if (!d.stats.matches && d.career) setScope("all"); // nothing this season yet
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [slug]);

  return (
    <AnimatePresence>
      {slug && (
        <m.div
          className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-5 bg-black/70 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <m.div
            initial={{ y: 40, scale: 0.92, opacity: 0, rotate: -2 }}
            animate={{ y: 0, scale: 1, opacity: 1, rotate: 0 }}
            exit={{ y: 40, scale: 0.92, opacity: 0 }}
            transition={{ duration: DUR.base, ease: EASE }}
            onClick={(e) => e.stopPropagation()}
          >
            {data?.career && (
              <div className="mb-3 flex justify-center">
                <div className="glass hairline inline-flex rounded-full p-1 text-xs font-semibold">
                  {(["season", "all"] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setScope(k)}
                      className={`rounded-full px-4 py-1.5 transition ${scope === k ? "bg-chalk text-black" : "text-mute"}`}
                    >
                      {k === "season" ? data.stats.scope : "All-time"}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {view ? (
              <PlayerCardView c={view} />
            ) : (
              <div className="grid h-[520px] w-[300px] place-items-center rounded-[28px] border border-white/[0.08] bg-white/[0.04] text-sm text-mute">
                {failed ? "Couldn't load this card." : <span className="size-6 animate-spin rounded-full border-2 border-white/20 border-t-accent" />}
              </div>
            )}
          </m.div>
          <div className="flex flex-wrap justify-center gap-2" onClick={(e) => e.stopPropagation()}>
            <ShareButton key={scope} url={`/share/card?slug=${slug}${scope === "all" ? "&scope=all" : ""}`} filename={`revorfest-card-${slug}${scope === "all" ? "-alltime" : ""}.png`} title="Revorfest player card" className="glass hairline px-5 py-2.5" />
            {showProfile && (
              <Link href={`/squad/${slug}`} className="glass hairline rounded-full px-5 py-2.5 text-sm font-semibold">
                Full profile
              </Link>
            )}
            <button type="button" onClick={onClose} className="rounded-full bg-chalk px-5 py-2.5 text-sm font-semibold text-black">
              Close
            </button>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
