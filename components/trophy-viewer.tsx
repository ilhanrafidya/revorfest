"use client";

import { AnimatePresence, m } from "motion/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { DUR, EASE } from "@/lib/motion";
import { tier } from "@/lib/three/device";
import type { TrophyKind } from "@/lib/three/trophies";
import { AwardIcon } from "./player-card";
import { ShareButton } from "./share-button";
import { Trophies3D, preloadTrophies } from "./three/lazy";

export type Trophy = {
  kind: TrophyKind;
  title: string;
  /** engraved on the plinth */
  plaque: [string, string];
  /** one line under the title */
  note: string;
  share: { url: string; file: string };
};

const LOOK: Record<TrophyKind, { icon: string; text: string; chip: string }> = {
  pots: { icon: "crown", text: "text-violet-hi", chip: "bg-violet/20 text-violet-hi" },
  boot: { icon: "cleat", text: "text-violet-hi", chip: "bg-violet/20 text-violet-hi" },
  assist: { icon: "assist", text: "text-violet-hi", chip: "bg-violet/20 text-violet-hi" },
  potw: { icon: "trophy", text: "text-gold", chip: "bg-gold/20 text-gold" },
};
const PAD = { top: 76, bottom: 236 };

/** Opens the 3D cabinet. Renders nothing on devices that skip 3D: the flat shelf is always there. */
export function TrophyViewer({ trophies, title, className = "" }: { trophies: Trophy[]; title: string; className?: string }) {
  const [can, setCan] = useState(false);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [i, setI] = useState(0);
  useEffect(() => setCan(tier() !== "off"), []);

  const n = trophies.length;
  const go = (k: number) => setI(Math.min(Math.max(k, 0), n - 1));
  useEffect(() => {
    if (!open) return;
    document.documentElement.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "ArrowRight") setI((k) => Math.min(k + 1, n - 1));
      if (e.key === "ArrowLeft") setI((k) => Math.max(k - 1, 0));
    };
    window.addEventListener("keydown", key);
    return () => {
      document.documentElement.style.overflow = "";
      window.removeEventListener("keydown", key);
    };
  }, [open, n]);

  if (!can || !n) return null;
  const t = trophies[Math.min(i, n - 1)];
  const arrow = (dir: -1 | 1) => (
    <button
      type="button"
      onClick={() => go(i + dir)}
      disabled={dir < 0 ? i === 0 : i === n - 1}
      aria-label={dir < 0 ? "Previous trophy" : "Next trophy"}
      className="glass hairline grid size-11 shrink-0 place-items-center rounded-full transition active:scale-95 disabled:opacity-25"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={dir < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
      </svg>
    </button>
  );

  return (
    <>
      <button
        type="button"
        onPointerDown={preloadTrophies}
        onClick={() => {
          setI(0);
          setReady(false);
          setOpen(true);
        }}
        className={`stage hairline flex w-full items-center gap-4 rounded-[28px] p-5 text-left transition active:scale-[0.985] ${className}`}
      >
        <span className="flex -space-x-2">
          {trophies.map((x) => (
            <span key={x.kind} className="grid size-10 place-items-center rounded-full bg-[#050506]">
              <span className={`grid size-9 place-items-center rounded-full ${LOOK[x.kind].chip}`}>
                <AwardIcon kind={LOOK[x.kind].icon} className="size-5" />
              </span>
            </span>
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{n === 1 ? "See the trophy" : "See the trophies"}</span>
          <span className="block text-xs text-mute">Turn it, pinch to look closer</span>
        </span>
        <span className="text-mute" aria-hidden>
          ›
        </span>
      </button>

      {open &&
        createPortal(
          <div role="dialog" aria-modal aria-label={title} className="fixed inset-0 z-[80] overflow-hidden bg-[#020203] text-chalk">
            <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
              <Trophies3D
                items={trophies.map(({ kind, plaque }) => ({ kind, plaque }))}
                index={i}
                pad={PAD}
                label={`${t.title}, ${t.note}`}
                onReady={() => setReady(true)}
                onFail={() => {
                  setOpen(false);
                  setCan(false);
                }}
              />
            </div>
            {!ready && <span className="absolute inset-0 m-auto size-6 animate-spin rounded-full border-2 border-white/20 border-t-white/80" />}
            <div className="absolute inset-x-0 top-0 flex items-center justify-between px-5 pt-[calc(env(safe-area-inset-top)+16px)]">
              <p className="caps truncate text-white/60">{title}</p>
              <button type="button" onClick={() => setOpen(false)} className="glass hairline min-h-11 rounded-full px-5 text-sm font-semibold transition active:scale-95">
                Close
              </button>
            </div>
            <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-md flex-col items-center gap-4 px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] text-center">
              <div className="flex w-full items-center gap-3">
                {arrow(-1)}
                <div className="min-w-0 flex-1">
                  <AnimatePresence mode="wait" initial={false}>
                    <m.div key={t.kind} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: DUR.fast, ease: EASE }}>
                      <p className={`text-sm font-semibold ${LOOK[t.kind].text}`}>{t.title}</p>
                      <p className="text-display mt-1 truncate text-3xl">{t.plaque[0]}</p>
                      <p className="mt-1.5 text-sm text-mute">{t.note}</p>
                    </m.div>
                  </AnimatePresence>
                </div>
                {arrow(1)}
              </div>
              <ShareButton key={t.kind} url={t.share.url} filename={t.share.file} title={`Revorfest · ${t.title}`} className="bg-white py-2.5 text-black" />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
