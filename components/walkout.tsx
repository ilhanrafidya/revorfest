"use client";

import { m } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DUR, EASE } from "@/lib/motion";
import { verdict } from "@/lib/sound";
import type { ActName } from "@/lib/three/acts";
import { tier } from "@/lib/three/device";
import type { CardFace } from "@/lib/three/card-texture";
import { useKit } from "./kit-provider";
import { FlatCard } from "./player-card";
import { Walkout3D } from "./three/lazy";

export type Show = { face: CardFace; photo: string | null; act: ActName; count?: number; unit?: string };

export type Pad = { top: number; bottom: number };

/** Measures the page's own text above and below the stage, so the card always fits between them. */
export function useStagePad(key?: unknown) {
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const [pad, setPad] = useState<(Pad & { key: unknown }) | null>(null);
  useLayoutEffect(() => {
    setPad({ top: (top.current?.offsetHeight ?? 60) + 14, bottom: (bottom.current?.offsetHeight ?? 200) + 10, key });
  }, [key]);
  return { top, bottom, pad: pad && Object.is(pad.key, key) ? pad : null };
}

/**
 * The entrance itself, full screen behind the page's own text. `pad` is the room that text needs.
 * Without 3D it is a single card flip. Remount it (new key) to play it again.
 */
export function WalkoutStage({ show, skip, still, pad, onReveal }: { show: Show; skip: boolean; still?: boolean; pad: Pad; onReveal: () => void }) {
  const { kit } = useKit();
  const [flat, setFlat] = useState(() => tier() === "off");
  const box = useRef<HTMLDivElement>(null);
  const num = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!flat) return;
    const t = setTimeout(
      () => {
        if (!still) verdict(show.act);
        onReveal();
      },
      skip || still ? 0 : 700,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flat, skip]);

  if (flat)
    return (
      <div className="absolute inset-0 grid place-items-center overflow-hidden" style={{ perspective: 1200, paddingTop: pad.top, paddingBottom: pad.bottom }}>
        <m.div className="[zoom:var(--fit)]" style={{ "--pads": `${pad.top + pad.bottom}px`, "--fit": "min(1, calc((100dvh - var(--pads)) / 520px))" } as React.CSSProperties} initial={still ? false : { rotateY: 90, opacity: 0, scale: 0.9 }} animate={{ rotateY: 0, opacity: 1, scale: 1 }} transition={{ duration: DUR.cine, ease: EASE }}>
          <FlatCard face={show.face} photo={show.photo} />
        </m.div>
      </div>
    );
  return (
    <div className="absolute inset-0">
      <Walkout3D
        face={show.face}
        photo={show.photo}
        kit={kit}
        act={show.act}
        count={show.count}
        still={still}
        skip={skip}
        pad={pad}
        // written straight to the page: this runs every frame
        onCount={(k) => {
          if (box.current) box.current.style.opacity = k === null ? "0" : "1";
          if (num.current && k !== null) num.current.textContent = String(Math.round(k * (show.count ?? 0)));
        }}
        onReveal={onReveal}
        onDone={() => {}}
        onFail={() => setFlat(true)}
      />
      {!!show.count && !still && (
        <div ref={box} aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 grid place-content-center text-center opacity-0 transition-opacity duration-300" style={{ height: pad.bottom }}>
          <span ref={num} className="text-display text-7xl tabular-nums">
            0
          </span>
          <span className="mt-1 block text-sm font-semibold text-white/60">{show.unit}</span>
        </div>
      )}
    </div>
  );
}
