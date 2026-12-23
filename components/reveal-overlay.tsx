"use client";

import { m } from "motion/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { DUR, EASE } from "@/lib/motion";
import { unlock } from "@/lib/sound";
import { ReplayIcon } from "./icons";
import { ShareButton } from "./share-button";
import { SoundButton } from "./sound-button";
import { useStagePad, WalkoutStage, type Show } from "./walkout";

/** Full-screen reveal. Skip from the first frame; replay and share once the winner is out. */
export function RevealOverlay({
  show,
  title,
  sub,
  color,
  share,
  onOpened,
  onClose,
}: {
  show: Show;
  title: string;
  sub: string;
  color: string;
  share?: { url: string; filename: string };
  onOpened: () => void;
  onClose: () => void;
}) {
  const [take, setTake] = useState(0);
  const [skip, setSkip] = useState(false);
  const [out, setOut] = useState(false);
  const { top, bottom, pad } = useStagePad();

  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => {
      document.documentElement.style.overflow = "";
      window.removeEventListener("keydown", key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function replay() {
    unlock();
    setOut(false);
    setSkip(false);
    setTake((t) => t + 1);
  }

  return createPortal(
    <div role="dialog" aria-modal aria-label={title} className="over-3d fixed inset-0 z-[80] overflow-hidden bg-black text-chalk">
      <div aria-hidden className={`absolute inset-0 transition-opacity duration-1000 ${out ? "opacity-100" : "opacity-0"}`} style={{ background: `radial-gradient(90% 55% at 50% 40%, ${color}38, transparent 72%)` }} />
      {pad && (
        <WalkoutStage
          key={take}
          show={show}
          skip={skip}
          pad={pad}
          onReveal={() => {
            setOut(true);
            onOpened();
          }}
        />
      )}
      <div ref={top} className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-3 px-5 pt-[calc(env(safe-area-inset-top)+16px)]">
        <p className="caps truncate text-white/60">{sub}</p>
        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          <SoundButton className="size-11" />
          <button type="button" onClick={() => (out ? onClose() : setSkip(true))} className="glass hairline min-h-11 rounded-full px-5 text-sm font-semibold transition active:scale-95">
            {out ? "Close" : "Skip"}
          </button>
        </div>
      </div>
      <m.div
        ref={bottom}
        inert={!out}
        className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-4 px-6 pb-[calc(env(safe-area-inset-bottom)+24px)] text-center"
        initial={false}
        animate={{ opacity: out ? 1 : 0, y: out ? 0 : 20 }}
        transition={{ duration: out ? DUR.base : 0.1, ease: EASE, delay: out ? 0.3 : 0 }}
      >
        <div className="max-w-full">
          <p className="text-sm font-semibold" style={{ color }}>
            {title}
          </p>
          {/* the name is the result: not in the page before it is out */}
          <p className="text-display mt-1 truncate pb-1 text-4xl">{out ? show.face.name : "\u00a0"}</p>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <button type="button" onClick={replay} className="glass hairline flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold transition active:scale-95">
            <ReplayIcon className="size-4" />
            Replay
          </button>
          {share && <ShareButton url={share.url} filename={share.filename} title={`Revorfest · ${title}`} className="min-h-11 bg-white px-5 text-black" />}
        </div>
      </m.div>
    </div>,
    document.body,
  );
}
