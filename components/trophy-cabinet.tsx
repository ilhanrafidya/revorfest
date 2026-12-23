"use client";

import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { abandoned, prizes, SHELVES, SLOT, type CabinetSlot, type SlotKind } from "@/lib/cabinet-meta";
import { DUR, EASE } from "@/lib/motion";
import { useOpened } from "@/lib/reveals";
import { play, unlock } from "@/lib/sound";
import { tier } from "@/lib/three/device";
import { AwardIcon } from "./player-card";
import { ShareButton } from "./share-button";
import { SoundButton } from "./sound-button";
import { Cabinet3D, preloadCabinet } from "./three/lazy";

type Shelves = Map<SlotKind, CabinetSlot["items"]>;
const HASH = "#trophies";

const Pic = ({ kind, className = "" }: { kind: SlotKind; className?: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={`/trophies/${kind}.webp`} alt="" loading="lazy" draggable={false} className={className} />
);
const Web = ({ className }: { className: string }) => (
  <svg viewBox="0 0 60 60" aria-hidden className={`absolute top-0 text-white/40 ${className}`} fill="none" stroke="currentColor" strokeWidth=".7">
    <path d="M0 0L58 4M0 0L46 26M0 0L26 46M0 0L4 58M15 1Q12 6 12 7Q8 10 7 12Q3 13 1 15M30 2Q24 12 24 13Q16 18 13 24Q6 25 2 30M45 3Q36 18 36 20Q26 28 20 36Q10 38 3 45" />
  </svg>
);

/** On the profile: the best of the collection on one lit shelf. Tap it and the whole cabinet opens, full screen. */
export function TrophyCabinet({ name, slots: all }: { name: string; slots: CabinetSlot[] }) {
  const opened = useOpened();
  // a result this device hasn't opened yet isn't on the shelf yet
  const slots = useMemo(() => all.map((s) => ({ ...s, items: s.items.filter((i) => !i.seal || opened(i.seal)) })), [all, opened]);
  const by: Shelves = useMemo(() => new Map(slots.map((s) => [s.kind, s.items])), [slots]);
  const n = prizes(slots);
  const dusty = abandoned(slots);
  const shame = (by.get("weak")?.length ?? 0) + (by.get("nyunda")?.length ?? 0);
  const best = SHELVES.flat()
    .filter((k) => by.get(k)?.length && (dusty || (k !== "weak" && k !== "nyunda")))
    .slice(0, 5);
  const [open, setOpen] = useState(false);

  // the phone's own back gesture closes the cabinet instead of leaving the page
  useEffect(() => {
    const sync = () => setOpen(location.hash === HASH);
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  function show() {
    unlock();
    history.pushState(null, "", HASH);
    setOpen(true);
  }
  function hide() {
    setOpen(false);
    if (location.hash === HASH) history.replaceState(null, "", location.pathname + location.search);
  }

  const title = !dusty ? `${n} ${n === 1 ? "trophy" : "trophies"}` : shame ? "Spiders moved in" : "Nothing but dust";
  return (
    <>
      <button
        type="button"
        onPointerDown={preloadCabinet}
        onClick={show}
        className="group relative block w-full overflow-hidden rounded-[28px] bg-[#0d0c12] text-left shadow-[inset_0_0_0_1px_rgb(217_166_89/0.42)] transition active:scale-[0.985]"
      >
        <span className="relative flex h-[168px] items-end justify-center overflow-hidden border-b border-[#d9a659]/50 bg-[radial-gradient(75%_95%_at_50%_100%,rgb(120_96_190/0.34),transparent_75%),linear-gradient(180deg,rgb(255_214_160/0.20),transparent_70%)] px-3 md:h-[210px]">
          <span aria-hidden className={`absolute inset-x-5 top-0 h-[2px] rounded-full ${dusty ? "bg-[#ffdcae]/25" : "bg-[#ffe6c4] shadow-[0_0_22px_4px_rgb(255_214_160/0.55)]"}`} />
          {dusty && (
            <>
              <Web className="left-0 size-28" />
              <Web className="right-0 size-20 -scale-x-100" />
            </>
          )}
          {best.map((k, i) => (
            <Pic
              key={k}
              kind={k}
              className={`-mx-3 -mb-1 shrink drop-shadow-[0_10px_8px_rgb(0_0_0/0.6)] transition duration-500 md:-mx-2 ${best.length > 1 && i ? "w-[27%] max-w-[150px] group-hover:-translate-y-0.5" : "z-10 w-[36%] max-w-[190px] group-hover:-translate-y-1"} ${["order-3", "order-2", "order-4", "order-1", "order-5"][i]}`}
            />
          ))}
        </span>
        <span className="flex items-center justify-between gap-4 px-5 py-4 md:px-6">
          <span className="min-w-0">
            <span className="block text-[13px] font-semibold text-[#d9a659]">Trophy cabinet</span>
            <span className="text-display block pb-0.5 text-3xl">{title}</span>
          </span>
          <span className="shrink-0 rounded-full bg-[#d9a659] px-5 py-2.5 text-sm font-semibold text-[#241702]">Open</span>
        </span>
      </button>
      {open && <CabinetScreen name={name} slots={slots} by={by} title={title} dusty={dusty} shame={shame > 0} onClose={hide} />}
    </>
  );
}

function CabinetScreen({ name, slots, by, title, dusty, shame, onClose }: { name: string; slots: CabinetSlot[]; by: Shelves; title: string; dusty: boolean; shame: boolean; onClose: () => void }) {
  const [flat, setFlat] = useState(() => tier() === "off");
  const [ready, setReady] = useState(false);
  const [focus, setFocus] = useState<{ kind: SlotKind; i: number } | null>(null);
  const [hint, setHint] = useState<string | null>(dusty ? (shame ? "Weak awards don't count. Win something real and this gets cleaned up." : `${name} hasn't won anything yet.`) : null);
  const bar = useRef<HTMLDivElement>(null);
  const [pad, setPad] = useState<{ top: number; bottom: number; panel: number } | null>(null);
  useLayoutEffect(() => {
    const top = (bar.current?.offsetHeight ?? 60) + 6;
    const inset = parseFloat(getComputedStyle(bar.current!).getPropertyValue("padding-top")) - 14; // the notch
    setPad({ top, bottom: inset > 10 ? 26 : 10, panel: 218 + (inset > 10 ? 26 : 0) });
  }, []);

  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, []);
  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(null), 3600);
    return () => clearTimeout(t);
  }, [hint]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") focus ? setFocus(null) : onClose();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  function pick(kind: SlotKind, i: number) {
    if (i < 0) return setHint(SLOT[kind].none);
    setHint(null);
    play((v, t) => (v.whoosh(t, 0.7, 0.07, 300, 1500), v.clink(t + 0.42, 0.07)));
    setFocus({ kind, i });
  }
  const dir = useRef<1 | -1>(1);
  function step(d: 1 | -1) {
    dir.current = d;
    const to = focus ? focus.i + d : -1;
    if (focus && to >= 0 && to < (by.get(focus.kind)?.length ?? 0)) play((v, t) => (v.whoosh(t, 0.4, 0.06, 380, 1700, d > 0 ? [0.5, -0.5] : [-0.5, 0.5]), v.clink(t + 0.24, 0.05)));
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

  return createPortal(
    <m.div role="dialog" aria-modal aria-label={`${name}'s trophy cabinet`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DUR.fast }} className="over-3d fixed inset-0 z-[80] overflow-hidden bg-[#050506] text-chalk">
      <div className="absolute inset-0 lg:right-[360px]">
        {flat ? (
          pad && <FlatCabinet name={name} by={by} dusty={dusty} pad={pad} focus={focus} onPick={pick} />
        ) : (
          <>
            {!ready && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/brand/crest.png" alt="" className="absolute inset-0 m-auto size-24 animate-pulse" />
            )}
            {pad && (
              <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
                <Cabinet3D name={name} slots={slots} focus={focus} pad={pad} onPick={pick} onReady={() => setReady(true)} onFail={() => setFlat(true)} />
              </div>
            )}
          </>
        )}

        <div ref={bar} className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-3 px-4 pt-[calc(env(safe-area-inset-top)+14px)] md:px-6">
          {focus ? (
            <button type="button" onClick={() => setFocus(null)} className="glass hairline pointer-events-auto flex min-h-11 items-center gap-1.5 rounded-full pl-3.5 pr-5 text-sm font-semibold transition active:scale-95">
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M15 5l-7 7 7 7" />
              </svg>
              Cabinet
            </button>
          ) : (
            <p className="text-display min-h-11 content-center text-2xl">{title}</p>
          )}
          <SoundButton className="pointer-events-auto ml-auto size-11" />
          <button type="button" onClick={onClose} aria-label="Close" className="glass hairline pointer-events-auto grid size-11 shrink-0 place-items-center rounded-full transition active:scale-95">
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <AnimatePresence>
          {focus && item && look && (
            <m.div key="detail" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ duration: DUR.fast, ease: EASE }} className="absolute inset-x-0 bottom-0 bg-[linear-gradient(transparent,#050506_30%)] px-4 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-14">
              <div className="mx-auto flex max-w-lg items-center gap-2">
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
                  {/* both lines share one cell, so the panel keeps its height while they cross */}
                  <div className="grid overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)] [&>*]:col-start-1 [&>*]:row-start-1">
                  <AnimatePresence initial={false} custom={dir.current}>
                    <m.div
                      key={`${focus.kind}-${focus.i}`}
                      custom={dir.current}
                      variants={{ in: (d: number) => ({ opacity: 0, x: d * 90 }), on: { opacity: 1, x: 0 }, out: (d: number) => ({ opacity: 0, x: d * -90 }) }}
                      initial="in"
                      animate="on"
                      exit="out"
                      transition={{ duration: 0.45, ease: EASE }}
                    >
                      <p className="mt-0.5 line-clamp-2 px-5 text-2xl font-semibold leading-tight tracking-tight">{item.title}</p>
                      <p className="mt-1 min-h-5 text-balance px-5 text-sm text-white/60">{item.note}</p>
                    </m.div>
                  </AnimatePresence>
                  </div>
                </div>
                {items.length > 1 && arrow(1)}
              </div>
              <div className="mt-4 flex min-h-11 justify-center gap-2">
                {item.share && <ShareButton key={item.share.url} url={item.share.url} filename={item.share.file} title={`Revorfest · ${look.title}`} label="Share" className="min-h-11 bg-white px-5 text-black" />}
                {item.href && (
                  <Link href={item.href} className="glass hairline grid min-h-11 place-items-center rounded-full px-5 text-sm font-semibold">
                    See the match
                  </Link>
                )}
              </div>
            </m.div>
          )}
          {hint && !focus && (
            <m.p key={hint} role="status" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: DUR.fast, ease: EASE }} className="glass hairline pointer-events-none absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+24px)] mx-auto w-fit max-w-[88%] rounded-[22px] px-5 py-3 text-center text-sm font-medium">
              {hint}
            </m.p>
          )}
        </AnimatePresence>
      </div>

      {/* the same cabinet as a list: beside it on wide screens, for screen readers everywhere */}
      <ul className="sr-only lg:not-sr-only lg:!absolute lg:inset-y-0 lg:right-0 lg:!flex lg:w-[360px] lg:flex-col lg:justify-center lg:gap-1 lg:!pr-6">
        {SHELVES.flat().map((k) => {
          const c = by.get(k)?.length ?? 0;
          return (
            <li key={k}>
              <button type="button" onClick={() => pick(k, c ? 0 : -1)} className={`flex w-full items-center gap-4 rounded-2xl px-4 py-2.5 text-left transition hover:bg-white/[0.05] ${focus?.kind === k ? "bg-white/[0.08]" : ""} ${c ? "" : "opacity-45"}`}>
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
    </m.div>,
    document.body,
  );
}

/** The cabinet for devices that skip 3D: same shelves, with pictures of the same trophies. */
function FlatCabinet({ name, by, dusty, pad, focus, onPick }: { name: string; by: Shelves; dusty: boolean; pad: { top: number; bottom: number }; focus: { kind: SlotKind } | null; onPick: (k: SlotKind, i: number) => void }) {
  return (
    <div className="absolute inset-0 flex justify-center px-4" style={{ paddingTop: pad.top + 6, paddingBottom: pad.bottom + 6 }}>
      <div className={`flex size-full max-w-[440px] flex-col rounded-[14px] bg-[#0d0c12] p-2 shadow-[inset_0_0_0_1px_#c08a3e66] transition-opacity duration-300 ${focus ? "opacity-20" : ""}`}>
        <p className="text-display bg-linear-to-b from-[#ffe6b4] to-[#c08a3e] bg-clip-text py-2.5 text-center text-xl uppercase !tracking-[0.04em] text-transparent">{name}</p>
        {SHELVES.map((kinds, r) => (
          <div key={r} className="flex min-h-0 flex-col" style={{ flex: [3.5, 2.95, 2.4, 2.1, 2.1, 2][r] }}>
            <div className="relative flex min-h-0 flex-1 border-t-2 border-[#ffdcae]/50 bg-[linear-gradient(180deg,rgb(255_214_160/0.16),transparent_75%)]">
              {dusty && r < 4 && <Web className={`h-[80%] ${r % 2 ? "right-0 -scale-x-100" : "left-0"}`} />}
              {kinds.map((k) => {
                const n = by.get(k)?.length ?? 0;
                return (
                  <button key={k} type="button" aria-hidden tabIndex={-1} onClick={() => onPick(k, n ? 0 : -1)} className="flex min-w-0 flex-1 items-end justify-center overflow-hidden">
                    {Array.from({ length: Math.min(n, 4) }, (_, i) => (
                      <Pic key={i} kind={k} className="-mx-[7%] h-[96%] w-auto min-w-0 object-contain" />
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
      {focus && <Pic kind={focus.kind} className="fade-up-in pointer-events-none absolute left-1/2 top-[16%] h-[42%] w-auto -translate-x-1/2 object-contain" />}
    </div>
  );
}
