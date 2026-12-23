"use client";

import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { abandoned, prizes, SHELVES, SLOT, type CabinetSlot, type SlotKind } from "@/lib/cabinet-meta";
import { DUR, EASE } from "@/lib/motion";
import { useOpened } from "@/lib/reveals";
import { tier } from "@/lib/three/device";
import { AwardIcon } from "./player-card";
import { ShareButton } from "./share-button";
import { Cabinet3D } from "./three/lazy";

const PANEL = 214; // px the details cover at the bottom

/** The player's trophy cabinet. Tap a trophy to walk up to it, drag to turn it. */
export function TrophyCabinet({ name, slots: all }: { name: string; slots: CabinetSlot[] }) {
  const open = useOpened();
  // a result this device hasn't opened yet isn't on the shelf yet
  const slots = useMemo(() => all.map((s) => ({ ...s, items: s.items.filter((i) => !i.seal || open(i.seal)) })), [all, open]);
  const by = useMemo(() => new Map(slots.map((s) => [s.kind, s.items])), [slots]);
  const n = prizes(slots);
  const dusty = abandoned(slots);
  const shame = (by.get("weak")?.length ?? 0) + (by.get("nyunda")?.length ?? 0);

  const box = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"wait" | "flat" | "3d">("wait");
  const [ready, setReady] = useState(false);
  const [focus, setFocus] = useState<{ kind: SlotKind; i: number } | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  // the 3D cabinet is fetched when it is about to scroll into view
  useEffect(() => {
    if (tier() === "off") return setMode("flat");
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setMode("3d"), io.disconnect()), { rootMargin: "500px" });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(null), 2600);
    return () => clearTimeout(t);
  }, [hint]);
  useEffect(() => {
    if (!focus) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocus(null);
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  function pick(kind: SlotKind, i: number) {
    if (i < 0) return setHint(SLOT[kind].none);
    setHint(null);
    setFocus({ kind, i });
    // the details sit at the bottom of the box: bring them clear of the tab bar
    const r = box.current!.getBoundingClientRect();
    const over = r.bottom - (window.innerHeight - (window.innerWidth < 768 ? 104 : 24));
    if (over > 0) window.scrollBy({ top: Math.min(over, r.top + 40), behavior: "smooth" });
    else if (r.top < 0) window.scrollBy({ top: r.top - 70, behavior: "smooth" });
  }
  function step(d: 1 | -1) {
    setFocus((f) => f && { ...f, i: Math.min(Math.max(f.i + d, 0), (by.get(f.kind)?.length ?? 1) - 1) });
  }

  const items = focus ? (by.get(focus.kind) ?? []) : [];
  const item = focus ? items[focus.i] : null;
  const look = focus ? SLOT[focus.kind] : null;
  const arrow = (d: 1 | -1) => (
    <button type="button" onClick={() => step(d)} disabled={!focus || (d < 0 ? focus.i === 0 : focus.i === items.length - 1)} aria-label={d < 0 ? "Newer" : "Older"} className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 transition active:scale-90 disabled:opacity-25">
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={d < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
      </svg>
    </button>
  );

  return (
    <div>
      <div className="mb-4 px-1">
        <p className="eyebrow">Trophy cabinet</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">{!dusty ? `${n} ${n === 1 ? "trophy" : "trophies"}` : shame ? "Spiders moved in" : "Nothing but dust"}</h2>
        {dusty && <p className="mt-1 text-sm text-mute">{shame ? "Weak awards don't count. Win something real and this gets cleaned up." : `${name} hasn't won anything yet.`}</p>}
      </div>

      <div className="grid gap-4 md:grid-cols-[430px_1fr] md:items-start">
        <div ref={box} className="stage hairline relative -mx-4 h-[min(178vw,calc(100svh-150px))] min-h-[520px] overflow-hidden rounded-none border-x-0 md:mx-0 md:h-[780px] md:rounded-[32px] md:border-x">
          {mode === "flat" ? (
            <FlatCabinet name={name} by={by} dusty={dusty} onPick={pick} />
          ) : (
            <>
              {!ready && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src="/brand/crest.png" alt="" className="absolute inset-0 m-auto size-24 animate-pulse" />
              )}
              {mode === "3d" && (
                <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
                  <Cabinet3D key={slots.map((s) => s.items.length).join()} name={name} slots={slots} focus={focus} panel={PANEL} onPick={pick} onReady={() => setReady(true)} onFail={() => setMode("flat")} />
                </div>
              )}
            </>
          )}

          <AnimatePresence>
            {focus && item && look && (
              <m.div key="detail" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: DUR.fast }} className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                <div className="p-4">
                  <button type="button" onClick={() => setFocus(null)} className="glass hairline pointer-events-auto flex min-h-11 items-center gap-1.5 rounded-full pl-3.5 pr-5 text-sm font-semibold transition active:scale-95">
                    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M15 5l-7 7 7 7" />
                    </svg>
                    Cabinet
                  </button>
                </div>
                <div className="pointer-events-auto bg-[linear-gradient(transparent,#050506_34%)] px-4 pb-5 pt-14">
                  <div className="flex items-center gap-2">
                    {items.length > 1 && arrow(-1)}
                    <div className="min-w-0 flex-1 text-center">
                      <p className="text-sm font-semibold" style={{ color: look.tone }}>
                        {look.title}
                        {items.length > 1 && (
                          <span className="ml-2 font-medium tabular-nums text-white/50">
                            {focus.i + 1} of {items.length}
                          </span>
                        )}
                      </p>
                      <AnimatePresence mode="wait" initial={false}>
                        <m.div key={`${focus.kind}-${focus.i}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18, ease: EASE }}>
                          <p className="mt-0.5 line-clamp-2 text-xl font-semibold leading-tight tracking-tight">{item.title}</p>
                          <p className="mt-1 min-h-5 text-[13px] text-white/60">{item.note}</p>
                        </m.div>
                      </AnimatePresence>
                    </div>
                    {items.length > 1 && arrow(1)}
                  </div>
                  <div className="mt-3 flex min-h-11 justify-center gap-2">
                    {item.share && <ShareButton key={item.share.url} url={item.share.url} filename={item.share.file} title={`Revorfest · ${look.title}`} label="Share" className="min-h-11 bg-white px-5 text-black" />}
                    {item.href && (
                      <Link href={item.href} className="glass hairline grid min-h-11 place-items-center rounded-full px-5 text-sm font-semibold">
                        See the match
                      </Link>
                    )}
                  </div>
                </div>
              </m.div>
            )}
            {hint && !focus && (
              <m.p key={hint} role="status" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: DUR.fast, ease: EASE }} className="glass hairline pointer-events-none absolute inset-x-0 bottom-5 mx-auto w-fit max-w-[88%] rounded-full px-5 py-2.5 text-center text-sm font-medium">
                {hint}
              </m.p>
            )}
          </AnimatePresence>
        </div>

        {/* the same cabinet as a list: beside it on wide screens, for screen readers everywhere */}
        <ul className="sr-only md:not-sr-only md:grid md:gap-1">
          {SHELVES.flat().map((k) => {
            const c = by.get(k)?.length ?? 0;
            return (
              <li key={k}>
                <button type="button" onClick={() => pick(k, c ? 0 : -1)} className={`flex w-full items-center gap-4 rounded-2xl px-4 py-3 text-left transition hover:bg-white/[0.05] ${focus?.kind === k ? "bg-white/[0.08]" : ""} ${c ? "" : "opacity-45"}`}>
                  <span style={{ color: SLOT[k].tone }}>
                    <AwardIcon kind={SLOT[k].icon} className="size-6" />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{SLOT[k].title}</span>
                  <span className="text-display text-2xl tabular-nums">{c}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** The cabinet for devices that skip 3D: same shelves, drawn. */
function FlatCabinet({ name, by, dusty, onPick }: { name: string; by: Map<SlotKind, CabinetSlot["items"]>; dusty: boolean; onPick: (k: SlotKind, i: number) => void }) {
  return (
    <div className="absolute inset-0 grid place-items-center p-4">
      <div className="flex size-full max-w-[400px] flex-col rounded-[14px] bg-[#0d0c12] p-2 shadow-[inset_0_0_0_1px_#c08a3e66]">
        <p className="text-display bg-linear-to-b from-[#ffe6b4] to-[#c08a3e] bg-clip-text py-2.5 text-center text-xl uppercase !tracking-[0.04em] text-transparent">{name}</p>
        {SHELVES.map((kinds, r) => (
          <div key={r} className="flex min-h-0 flex-1 flex-col">
            <div className="relative flex min-h-0 flex-1 border-t-2 border-[#ffdcae]/50 bg-[linear-gradient(180deg,rgb(255_214_160/0.16),transparent_75%)]">
              {dusty && r < 3 && (
                <svg viewBox="0 0 60 60" aria-hidden className={`absolute top-0 size-16 text-white/35 ${r % 2 ? "right-0 -scale-x-100" : "left-0"}`} fill="none" stroke="currentColor" strokeWidth=".7">
                  <path d="M0 0L58 4M0 0L46 26M0 0L26 46M0 0L4 58M15 1Q12 6 12 7Q8 10 7 12Q3 13 1 15M30 2Q24 12 24 13Q16 18 13 24Q6 25 2 30M45 3Q36 18 36 20Q26 28 20 36Q10 38 3 45" />
                </svg>
              )}
              {kinds.map((k) => {
                const n = by.get(k)?.length ?? 0;
                return (
                  <button key={k} type="button" aria-hidden tabIndex={-1} onClick={() => onPick(k, n ? 0 : -1)} className="flex min-w-0 flex-1 items-end justify-center gap-0.5 pb-1" style={{ color: SLOT[k].tone }}>
                    {Array.from({ length: Math.min(n, kinds.length === 3 ? 3 : 5) }, (_, i) => (
                      <AwardIcon key={i} kind={SLOT[k].icon} className={r === 0 ? "size-14" : r === 1 ? "size-11" : "size-8"} />
                    ))}
                  </button>
                );
              })}
            </div>
            <div className="flex border-t border-[#d9a659]/60 bg-black/50 py-1 text-[11px] font-semibold">
              {kinds.map((k) => {
                const n = by.get(k)?.length ?? 0;
                return (
                  <span key={k} className={`min-w-0 flex-1 truncate text-center ${n ? "text-white/90" : "text-white/35"}`}>
                    {SLOT[k].label} {n > 0 && <b style={{ color: SLOT[k].tone }}>×{n}</b>}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
