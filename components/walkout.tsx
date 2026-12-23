"use client";

import { AnimatePresence, m } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { DUR, EASE } from "@/lib/motion";
import { tier } from "@/lib/three/device";
import type { CardFace } from "@/lib/three/card-texture";
import { useKit } from "./kit-provider";
import { FlatCard } from "./player-card";
import { ShareButton } from "./share-button";
import { Walkout3D, preloadWalkout } from "./three/lazy";

/** The entrance itself. Without 3D it is a single card flip. Fills its parent. */
export function WalkoutStage({ face, photo, skip, pad, onReveal }: { face: CardFace; photo: string | null; skip: boolean; pad?: { top: number; bottom: number }; onReveal: () => void }) {
  const { kit } = useKit();
  const [flat, setFlat] = useState(() => tier() === "off");
  useEffect(() => {
    if (!flat) return;
    const t = setTimeout(onReveal, skip ? 0 : 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flat, skip]);
  if (!flat) return <Walkout3D face={face} photo={photo} kit={kit} skip={skip} pad={pad} onReveal={onReveal} onDone={() => {}} onFail={() => setFlat(true)} />;
  return (
    <div className="grid size-full place-items-center" style={{ perspective: 1200, paddingTop: pad?.top, paddingBottom: pad?.bottom }}>
      <m.div initial={{ rotateY: 90, opacity: 0, scale: 0.9 }} animate={{ rotateY: 0, opacity: 1, scale: 1 }} transition={{ duration: DUR.cine, ease: EASE }}>
        <FlatCard face={face} photo={photo} />
      </m.div>
    </div>
  );
}

const PAD = { top: 84, bottom: 190 };
const TINT = { default: "#8ab4ff", gold: "#ddb168", violet: "#a78bfa", weak: "#ff453a" } as const;

/** Full-screen walkout, opened by a tap. Skip is there from the first frame. */
export function WalkoutButton({
  face,
  photo,
  title,
  sub,
  share,
  className = "",
  children,
}: {
  face: CardFace;
  photo: string | null;
  title: string;
  sub: string;
  share?: { url: string; filename: string };
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [skip, setSkip] = useState(false);
  const [shown, setShown] = useState(false);
  const tint = TINT[face.finish];

  useEffect(() => {
    if (!open) return;
    document.documentElement.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", key);
    return () => {
      document.documentElement.style.overflow = "";
      window.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onPointerDown={preloadWalkout}
        onClick={() => {
          setSkip(false);
          setShown(false);
          setOpen(true);
        }}
        className={className}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div role="dialog" aria-modal aria-label={title} className="fixed inset-0 z-[80] overflow-hidden bg-black text-chalk">
            <div aria-hidden className={`absolute inset-0 transition-opacity duration-1000 ${shown ? "opacity-100" : "opacity-0"}`} style={{ background: `radial-gradient(90% 55% at 50% 42%, ${tint}38, transparent 72%)` }} />
            <div className="absolute inset-0">
              <WalkoutStage face={face} photo={photo} skip={skip} pad={PAD} onReveal={() => setShown(true)} />
            </div>
            <div className="absolute inset-x-0 top-0 flex items-center justify-between px-5 pt-[calc(env(safe-area-inset-top)+16px)]">
              <p className="caps text-white/60">{sub}</p>
              <button
                type="button"
                onClick={() => (shown ? setOpen(false) : setSkip(true))}
                className="glass hairline min-h-11 rounded-full px-5 text-sm font-semibold transition active:scale-95"
              >
                {shown ? "Close" : "Skip"}
              </button>
            </div>
            <AnimatePresence>
              {shown && (
                <m.div
                  className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-4 px-6 pb-[calc(env(safe-area-inset-bottom)+24px)] text-center"
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: DUR.cine, ease: EASE, delay: 0.35 }}
                >
                  <div>
                    <p className="text-sm font-semibold" style={{ color: tint }}>
                      {title}
                    </p>
                    <p className="text-display mt-1 text-4xl">{face.name}</p>
                  </div>
                  {share && <ShareButton url={share.url} filename={share.filename} title={`Revorfest · ${title}`} className="bg-white py-2.5 text-black" />}
                </m.div>
              )}
            </AnimatePresence>
          </div>,
          document.body,
        )}
    </>
  );
}
