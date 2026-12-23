"use client";

import { useRouter } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { NightAward, Nominee } from "@/lib/awards-night-meta";
import { DUR, EASE } from "@/lib/motion";
import { isOpen, openSeal, useAllOpen } from "@/lib/reveals";
import { seasonSeal } from "@/lib/seals";
import { play, unlock } from "@/lib/sound";
import type { ActName } from "@/lib/three/acts";
import { LockIcon, ReplayIcon } from "./icons";
import { ShareButton } from "./share-button";
import { SoundButton } from "./sound-button";
import { preloadWalkout } from "./three/lazy";
import { useStagePad, WalkoutStage } from "./walkout";

type Phase = "nominees" | "drumroll" | "winner";

/** Every award has its own entrance. */
const ACT: Record<NightAward["key"], ActName> = { weak: "fracture", engine: "stream", motm: "flashes", assist: "pass", boot: "volley", pots: "assemble" };

function Face({ who, className, ring }: { who: Nominee; className: string; ring: string }) {
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-black/40 font-bold ${className}`} style={{ boxShadow: `0 0 0 2px ${ring}` }}>
      {who.avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={who.avatar} alt="" className="size-full object-cover" />
      ) : (
        who.name.slice(0, 2).toUpperCase()
      )}
    </span>
  );
}

const pill = "min-h-12 whitespace-nowrap rounded-full px-4 font-semibold transition active:scale-95";

export function AwardsNight({ season, awards, preview }: { season: { n: number; name: string }; awards: NightAward[]; preview: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState(-1); // -1 intro, awards.length = finale
  const [phase, setPhase] = useState<Phase>("nominees");
  const [spot, setSpot] = useState<number | null>(null);
  const [take, setTake] = useState(0);
  const [still, setStill] = useState(false); // opened before: the card is simply there
  const [skip, setSkip] = useState(false);
  const [out, setOut] = useState(false); // the winner is showing
  const [again, setAgain] = useState(false); // watching the whole night once more
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const a = step >= 0 && step < awards.length ? awards[step] : null;
  const ids = useMemo(() => awards.map((x) => seasonSeal(season.n, x.key)), [awards, season.n]);
  const allSeen = useAllOpen(ids) && !preview;
  // a neutral order, so the winner isn't obviously first
  const order = useMemo(() => (a ? [...a.nominees].sort((x, y) => x.name.localeCompare(y.name)) : []), [a]);
  const { top, bottom, pad } = useStagePad(`${mounted}-${step}-${phase === "winner"}`);

  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, []);

  // drumroll: the light hops between the nominees, slows down, then goes out. It never hints at who won.
  useEffect(() => {
    if (phase !== "drumroll" || !order.length) return;
    let k = 0;
    let last = -1;
    let t: ReturnType<typeof setTimeout>;
    const hop = () => {
      if (k++ >= 11) {
        setSpot(null);
        t = setTimeout(() => setPhase("winner"), 420);
        return;
      }
      const at = order.length < 2 ? 0 : (last + 1 + Math.floor(Math.random() * (order.length - 1))) % order.length;
      last = at;
      setSpot(at);
      play((v, now) => v.tap(now, 0.2 + k * 0.025, 130 + k * 7));
      t = setTimeout(hop, 90 + k * 13);
    };
    hop();
    return () => clearTimeout(t);
  }, [phase, order.length]);

  function go(to: number, replayAll = again) {
    unlock(); // sound may only start from a tap
    const seen = to >= 0 && to < awards.length && !preview && !replayAll && isOpen(ids[to]);
    setSpot(null);
    setSkip(false);
    setStill(seen);
    setOut(seen);
    setPhase(seen ? "winner" : "nominees");
    setTake((t) => t + 1);
    setStep(to);
  }
  function replay() {
    unlock();
    setStill(false);
    setSkip(false);
    setOut(false);
    setTake((t) => t + 1);
  }
  function close() {
    if (window.history.length > 1) router.back();
    else router.push("/stats");
  }

  if (!mounted) return <div className="fixed inset-0 z-[80] bg-black" />;

  const accent = a?.color ?? "#DDB168";
  const onStage = !!a && phase === "winner";
  const win = a?.nominees[0];
  return createPortal(
    <div className="over-3d fixed inset-0 z-[80] overflow-hidden bg-black text-chalk">
      {/* fixed layers that only fade: repainting a full-screen gradient every frame is far too heavy under 3D */}
      <AnimatePresence>
        <m.div
          key={`${accent}-${onStage}`}
          aria-hidden
          className="absolute inset-0"
          style={{ background: `radial-gradient(90% 60% at 50% ${onStage ? 38 : 0}%, ${accent}${onStage ? "3a" : "2e"}, transparent 74%)` }}
          initial={{ opacity: 0 }}
          animate={{ opacity: onStage && !out ? 0.15 : 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DUR.cine, ease: EASE }}
        />
      </AnimatePresence>

      {/* the stage fills the screen; everything else floats on top, so nothing on it is ever cut off */}
      {onStage && pad && (
        <WalkoutStage
          key={take}
          show={{ face: a.card, photo: win!.avatar, act: ACT[a.key], count: a.count, unit: a.unit }}
          skip={skip}
          still={still}
          pad={pad}
          onReveal={() => {
            setOut(true);
            if (!preview) openSeal(ids[step]);
          }}
        />
      )}

      <div className="pointer-events-none absolute inset-0 mx-auto flex max-w-md flex-col">
        <div ref={top} className="px-5 pt-[calc(env(safe-area-inset-top)+16px)]">
          <div className="flex items-center justify-between gap-3">
            <p className="caps min-w-0 truncate text-white/65">
              Awards night · {season.name}
              {preview && " · preview"}
            </p>
            <div className="pointer-events-auto flex shrink-0 items-center gap-2">
              {onStage && !out && (
                <button type="button" onClick={() => setSkip(true)} className="glass hairline h-10 rounded-full px-4 text-sm font-semibold transition active:scale-95">
                  Skip
                </button>
              )}
              <SoundButton />
              <button type="button" onClick={close} aria-label="Close" className="grid size-10 place-items-center rounded-full bg-white/10 transition active:scale-95">
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
          </div>
          {a && (
            <div className="mt-3 flex gap-1.5">
              {awards.map((x, k) => (
                <span key={x.key} className="h-[3px] flex-1 rounded-full transition-colors duration-500" style={{ background: k < step ? "#ffffffd9" : k === step ? x.color : "#ffffff26" }} />
              ))}
            </div>
          )}
        </div>

        {!onStage && (
          // scrolls on short screens, so the buttons below are never pushed off
          <div className="pointer-events-auto flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-6 py-5 [scrollbar-width:none]">
            <div className="my-auto">
              <AnimatePresence mode="wait">
                {step === -1 && (
                  <m.div key="intro" className="text-center" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 1.04 }} transition={{ duration: DUR.cine, ease: EASE }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/brand/crest.png" alt="" className="mx-auto size-32" />
                    <h1 className="text-display mt-8 text-[3.4rem] leading-[0.95]">
                      Awards Night
                      <br />
                      <span className="text-gradient">{season.name}</span>
                    </h1>
                    <p className="mx-auto mt-5 max-w-[17rem] text-white/70">
                      {allSeen ? "You've opened every envelope. Look back, or watch it all again." : `${awards.length} awards, opened one by one.`}
                    </p>
                  </m.div>
                )}

                {a && (
                  <m.div key={a.key} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: DUR.base, ease: EASE }}>
                    <h2 className="text-display text-center text-[2.9rem] leading-[0.98]" style={{ color: a.color }}>
                      {a.title}
                    </h2>
                    <p className="mt-3 text-center text-white/70">{a.tagline}</p>
                    <div className="mt-9 flex justify-center gap-2.5">
                      {order.map((n, k) => {
                        const lit = spot === k;
                        const dim = phase === "drumroll" && !lit;
                        return (
                          <m.div
                            key={n.name}
                            initial={{ opacity: 0, y: 40, rotate: (k - (order.length - 1) / 2) * 5 }}
                            animate={{ opacity: dim ? 0.28 : 1, y: lit ? -10 : 0, rotate: 0, scale: lit ? 1.05 : 1 }}
                            transition={phase === "drumroll" ? { duration: 0.12 } : { type: "spring", stiffness: 190, damping: 22, delay: 0.15 + k * 0.12 }}
                            style={{ "--tone": a.color, boxShadow: lit ? `0 18px 50px -12px ${a.color}` : "none" } as React.CSSProperties}
                            className="foil foil-back flex aspect-[5/8] w-full max-w-[8rem] min-w-0 flex-1 flex-col items-center justify-center gap-4 rounded-[20px] px-2"
                          >
                            <Face who={n} className="size-[72px] text-xl" ring={lit ? a.color : "#ffffff40"} />
                            <span className="w-full truncate text-center text-[15px] font-semibold">{n.name}</span>
                          </m.div>
                        );
                      })}
                    </div>
                  </m.div>
                )}

                {step === awards.length && (
                  <m.div key="finale" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DUR.base, ease: EASE }}>
                    <h2 className="text-display text-center text-[2.6rem] leading-[0.98]">{season.name} winners</h2>
                    <div className="mt-7 space-y-2">
                      {[...awards].reverse().map((x, k) => (
                        <m.button
                          type="button"
                          key={x.key}
                          onClick={() => {
                            setAgain(false);
                            go(awards.indexOf(x), false);
                          }}
                          initial={{ opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.1 + k * 0.08, duration: DUR.base, ease: EASE }}
                          style={{ "--tone": x.color } as React.CSSProperties}
                          className={`foil ${x.card.motif ? `foil-${x.card.motif}` : `foil-${x.card.finish}`} flex w-full items-center gap-3 rounded-[20px] px-4 text-left ${k === 0 ? "py-5" : "py-3"}`}
                        >
                          <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgb(0_0_0/0.88),rgb(0_0_0/0.62))]" />
                          <Face who={x.nominees[0]} className={k === 0 ? "size-14" : "size-11 text-sm"} ring={x.color} />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[13px] font-semibold" style={{ color: x.color }}>
                              {x.title}
                            </span>
                            <span className={`block truncate font-semibold ${k === 0 ? "text-2xl tracking-tight" : "text-base"}`}>{x.nominees[0].name}</span>
                          </span>
                          <span className={`text-display tabular-nums ${k === 0 ? "text-4xl" : "text-2xl"}`}>{x.nominees[0].value}</span>
                        </m.button>
                      ))}
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
        {onStage && <div className="flex-1" />}

        <div ref={bottom} className="shrink-0 px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-2">
          {onStage && win && (
            <m.div
              inert={!out}
              className="flex flex-col items-center text-center"
              initial={false}
              animate={{ opacity: out ? 1 : 0, y: out ? 0 : 18 }}
              transition={{ duration: out ? DUR.base : 0.1, ease: EASE, delay: out && !still ? 0.35 : 0 }}
            >
              <p className="text-sm font-semibold" style={{ color: a.color }}>
                {a.title}
              </p>
              <p className="text-display mt-0.5 max-w-full truncate pb-1 text-[2.6rem]">{out ? win.name : "\u00a0"}</p>
              <p className="text-sm text-white/70">
                <span className="font-semibold text-white">{win.value}</span> {a.unit}
                {a.key !== "engine" && ` in ${win.matches} matches`}
              </p>
              {a.nominees.length > 1 && (
                <p className="mt-1 max-w-full truncate text-[13px] text-white/50">
                  Ahead of {a.nominees.slice(1).map((n) => `${n.name} ${n.value}`).join(" and ")}
                </p>
              )}
              <div className="pointer-events-auto mt-4 flex w-full items-center gap-2">
                <button type="button" onClick={replay} aria-label="Replay" title="Replay" className="glass hairline grid size-12 shrink-0 place-items-center rounded-full transition active:scale-90">
                  <ReplayIcon className="size-5" />
                </button>
                <ShareButton url={`/share/night?season=${season.n}&key=${a.key}`} filename={`revorfest-s${season.n}-${a.key}.png`} title={`${a.title} · ${season.name}`} label="Share" className="glass hairline min-h-12 px-5" />
                <button type="button" onClick={() => go(step + 1)} className={`${pill} flex-1 text-black`} style={{ background: a.color }}>
                  {step === awards.length - 1 ? "All winners" : "Next award"}
                </button>
              </div>
            </m.div>
          )}
          {!onStage && (
            <div className="pointer-events-auto flex min-h-12 items-center justify-center gap-2">
              {step === -1 && !allSeen && (
                <button type="button" onPointerDown={preloadWalkout} onClick={() => go(0)} className={`${pill} w-full bg-gold text-[#2b1d03]`}>
                  Begin
                </button>
              )}
              {((step === -1 && allSeen) || step === awards.length) && (
                <>
                  <button
                    type="button"
                    onPointerDown={preloadWalkout}
                    onClick={() => {
                      setAgain(true);
                      go(0, true);
                    }}
                    className={`${pill} glass hairline flex flex-1 items-center justify-center gap-2`}
                  >
                    <ReplayIcon className="size-4" />
                    Watch again
                  </button>
                  <button type="button" onClick={() => (step === -1 ? go(awards.length) : close())} className={`${pill} flex-1 bg-gold text-[#2b1d03]`}>
                    {step === -1 ? "See winners" : "Done"}
                  </button>
                </>
              )}
              {a && phase === "nominees" && (
                <button type="button" onPointerDown={preloadWalkout} onClick={() => {
                    unlock();
                    setPhase("drumroll");
                  }} className={`${pill} flex w-full items-center justify-center gap-2 text-black`} style={{ background: a.color }}>
                  <LockIcon className="size-4" />
                  Reveal
                </button>
              )}
              {a && phase === "drumroll" && <span className="text-sm text-white/60">And it goes to…</span>}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
