"use client";

import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FINISH_LABEL, type Finish } from "@/lib/card-finish";
import { cardFace } from "@/lib/card-face";
import type { CardFace } from "@/lib/three/card-texture";
import { DUR, EASE } from "@/lib/motion";
import { askGyro, gyroIsFree, needsGyroTap, tier } from "@/lib/three/device";
import { isOpen, useOpened } from "@/lib/reveals";
import { hideResults } from "@/lib/seals";
import { useKit } from "./kit-provider";
import { Card3D, preloadCard3D } from "./three/lazy";
import { ShareButton } from "./share-button";

type Stats = { scope: string; matches: number; goals: number; assists: number; motm: number; winRate: number | null; rating: number | null };
type SeasonAward = { kind: "pots" | "boot" | "assist"; season: string; n: number; value: number };
export type CardData = {
  slug: string;
  name: string;
  number: number;
  positions: string[];
  avatar: string | null;
  stats: Stats;
  career?: Stats | null;
  awards: { potw: number; weak: number; season: SeasonAward[] };
  finish: Finish;
  seal: string | null;
  resting: Finish;
  sealedSeason: number | null;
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
    case "star":
      return <svg {...p}><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" /></svg>;
    case "medal":
      return <svg {...p}><circle cx="12" cy="14.5" r="6" /><path d="M8.5 9.5L6 3h12l-2.5 6.5M12 12v5M10.6 13l1.4-1" /></svg>;
    case "trophy":
      return <svg {...p}><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6" /></svg>;
    default:
      return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01M9 16c1.6-1.5 4.4-1.5 6 0" /></svg>;
  }
}

const SKIN: Record<Finish, { box: string; hi: string; soft: string; ring: string; line: string; ghost: string }> = {
  default: {
    box: "foil-kit",
    hi: "text-accent", soft: "text-white/60", ring: "border-accent bg-white/10", line: "border-white/[0.08]", ghost: "text-white/[0.07]",
  },
  gold: {
    box: "foil-gold",
    hi: "text-[#F2CF8A]", soft: "text-gold", ring: "border-gold bg-[#3a2b0e]", line: "border-gold/25", ghost: "text-gold/10",
  },
  violet: {
    box: "foil-violet",
    hi: "text-[#DDD2FF]", soft: "text-violet-hi", ring: "border-violet bg-[#2a1760]", line: "border-violet/25", ghost: "text-violet/15",
  },
  weak: {
    box: "foil-weak",
    hi: "text-[#FF6B61]", soft: "text-white/60", ring: "border-[#8d8587] bg-[#2a1c1d]", line: "border-depleted/25", ghost: "text-depleted/10",
  },
};

/** The flat player card, for devices that skip 3D: same material, no depth. */
export function PlayerCardView({ c }: { c: CardData }) {
  return <FlatCard face={cardFace(c)} photo={c.avatar} />;
}

export function FlatCard({ face, photo }: { face: CardFace; photo: string | null }) {
  const k = SKIN[face.finish];
  const label = FINISH_LABEL[face.finish];
  const tone = { violet: "bg-violet/20 text-violet-hi", gold: "bg-gold/15 text-gold", red: "bg-depleted/15 text-[#FF6B61]", boot: "bg-black/60 text-boot", teal: "bg-play/15 text-play" };
  return (
    <div className={`foil w-[300px] rounded-[28px] p-5 text-chalk ${face.motif ? `foil-${face.motif}` : k.box}`}>
      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(0_0_0/0.5),rgb(0_0_0/0.14)_30%,rgb(0_0_0/0.45)_52%,rgb(0_0_0/0.72)_62%)]" />
      <span aria-hidden className={`text-display pointer-events-none absolute -right-2 -top-6 text-[150px] leading-none tracking-[-0.06em] ${k.ghost}`}>
        {face.number}
      </span>
      <div className="relative flex items-start justify-between">
        <div>
          <p className={`text-display text-5xl leading-[0.9] tabular-nums ${k.hi}`}>{face.rating}</p>
          <p className="mt-1.5 text-sm font-bold tracking-[0.12em]">{face.positions[0]}</p>
        </div>
        {label.top ? (
          <p className={`text-right text-[11px] font-bold leading-tight tracking-[0.12em] ${k.soft}`}>
            {label.top[0]}
            <br />
            {label.top[1]}
          </p>
        ) : (
          <div className="text-right">
            <p className="text-2xl font-extrabold tracking-tight">#{face.number}</p>
            <p className="text-[11px] tracking-[0.12em] text-white/55">REVORFEST</p>
          </div>
        )}
      </div>

      <div className={`relative mx-auto mt-2 size-[150px] overflow-hidden rounded-full border-[3px] ${k.ring}`}>
        {photo ? (
          <img src={photo} alt={face.name} className="size-full object-cover" />
        ) : (
          <span className={`grid size-full place-items-center text-5xl font-bold ${k.hi}`}>{face.name.slice(0, 2).toUpperCase()}</span>
        )}
      </div>

      <p className="relative mt-4 truncate text-center text-3xl font-extrabold uppercase tracking-tight">{face.name}</p>
      <p className={`relative mt-0.5 text-center text-xs ${k.soft}`}>
        {label.top ? `#${face.number} · ${face.season ?? face.positions.join(" · ")}` : face.positions.join(" · ")}
      </p>

      <div className={`relative mt-4 grid grid-cols-3 gap-y-3 border-t pt-4 ${k.line}`}>
        {face.stats.map(([key, v]) => (
          <div key={key} className="text-center">
            <p className="text-[22px] font-bold leading-none tracking-tight tabular-nums">{v}</p>
            <p className="mt-1 text-[11px] tracking-[0.12em] text-white/55">{key}</p>
          </div>
        ))}
      </div>

      {face.badges.length > 0 && (
        <div className="relative mt-4 flex flex-wrap justify-center gap-1.5">
          {face.badges.map((b) => (
            <span key={b.text} className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone[b.tone]}`}>
              <AwardIcon kind={b.icon} />
              {b.text}
            </span>
          ))}
        </div>
      )}

      <div className={`relative mt-4 flex justify-between text-[11px] tracking-[0.12em] ${face.finish === "default" ? "text-white/45" : k.soft}`}>
        <span>{face.scope.toUpperCase()}</span>
        <span>{label.edition}</span>
      </div>
    </div>
  );
}

const GLOW: Record<Finish, string> = { default: "var(--glow)", gold: "#ddb168", violet: "#8b5cf6", weak: "#ff453a" };

/** The card face down, while its 3D front is on the way. */
export function CardBack({ tone = "var(--accent-2)" }: { tone?: string }) {
  return (
    <div style={{ "--tone": tone } as React.CSSProperties} className="foil foil-back grid h-[min(531px,calc((100svh-170px)*0.885))] max-w-full place-items-center rounded-[26px] [aspect-ratio:0.577]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/crest.png" alt="" className="size-28 animate-pulse" />
    </div>
  );
}

/** The card on show: face down until the 3D one is ready. */
function CardOnShow({ c: data }: { c: CardData }) {
  const c = hideResults(data, useOpened()); // an unopened result doesn't leak through the card
  const { kit } = useKit();
  const [mode, setMode] = useState<"flat" | "loading" | "live">(() => (tier() === "off" ? "flat" : "loading"));
  const [gyro, setGyro] = useState(gyroIsFree);
  const live = mode === "live";
  return (
    <div className="relative grid h-[min(600px,calc(100svh-170px))] w-[300px] place-items-center">
      <div aria-hidden className="pointer-events-none absolute -inset-24" style={{ background: `radial-gradient(closest-side, color-mix(in oklab, ${GLOW[c.finish]} 34%, transparent), transparent)` }} />
      <div className={`relative transition-[opacity,transform] duration-300 ${live ? "pointer-events-none [transform:perspective(900px)_rotateY(90deg)] opacity-0" : "[transform:perspective(900px)]"}`} aria-hidden={live}>
        {mode === "flat" ? <PlayerCardView c={c} /> : <CardBack tone={GLOW[c.finish]} />}
      </div>
      {mode !== "flat" && (
        <div className={`absolute inset-y-0 -inset-x-10 transition-opacity duration-500 ${live ? "opacity-100" : "opacity-0"}`}>
          <Card3D
            face={cardFace(c)}
            photo={c.avatar}
            kit={kit}
            gyro={gyro}
            label={`${c.name}, number ${c.number}. ${FINISH_LABEL[c.finish].edition}`}
            onReady={() => setMode("live")}
            onFail={() => setMode("flat")}
          />
        </div>
      )}
      {live && !gyro && needsGyroTap() && (
        <button type="button" onClick={async () => setGyro(await askGyro())} className="glass hairline absolute -bottom-1 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white/80">
          Tilt with phone
        </button>
      )}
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
    preloadCard3D(); // download the scene while the numbers load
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

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!slug) return;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [slug]);
  if (!mounted) return null;

  // straight into <body>: inside a tile it would be trapped under everything that follows the tile
  return createPortal(
    <AnimatePresence>
      {slug && (
        <m.div
          className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-5 bg-[#050507] p-4"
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
              <CardOnShow key={view.slug} c={view} />
            ) : (
              <div className="grid h-[min(600px,calc(100svh-170px))] w-[300px] place-items-center text-sm text-mute">
                {failed ? "Couldn't load this card." : <CardBack />}
              </div>
            )}
          </m.div>
          <div className="flex flex-wrap justify-center gap-2" onClick={(e) => e.stopPropagation()}>
            <ShareButton key={scope} url={`/share/card?slug=${slug}${scope === "all" ? "&scope=all" : ""}${data && hideResults(data, isOpen) !== data ? "&sealed=1" : ""}`} filename={`revorfest-card-${slug}${scope === "all" ? "-alltime" : ""}.png`} title="Revorfest player card" className="glass hairline px-5 py-2.5" />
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
    </AnimatePresence>,
    document.body,
  );
}
