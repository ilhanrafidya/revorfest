"use client";

import { useEffect, useRef } from "react";
import type { Kit } from "@/lib/kits";
import type { ActName } from "@/lib/three/acts";
import type { CardFace } from "@/lib/three/card-texture";
import { tier } from "@/lib/three/device";
import { mountWalkout, type Walkout } from "@/lib/three/walkout-scene";

export default function Walkout3D({
  face,
  photo,
  kit,
  act,
  count,
  still,
  skip,
  pad,
  onCount,
  onReveal,
  onDone,
  onFail,
}: {
  face: CardFace;
  photo: string | null;
  kit: Kit;
  act?: ActName;
  count?: number;
  still?: boolean;
  /** Flip to true to jump straight to the reveal. */
  skip: boolean;
  pad?: { top: number; bottom: number };
  onCount?: (k: number | null) => void;
  onReveal: () => void;
  onDone: () => void;
  onFail: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const show = useRef<Walkout | null>(null);
  const cb = useRef({ onCount, onReveal, onDone, onFail });
  cb.current = { onCount, onReveal, onDone, onFail };

  useEffect(() => {
    let live = true;
    const s = mountWalkout(host.current!, {
      face,
      photo,
      kit,
      act,
      count,
      still,
      pad,
      onCount: (k) => live && cb.current.onCount?.(k),
      low: tier() === "low",
      onReveal: () => live && cb.current.onReveal(),
      onDone: () => live && cb.current.onDone(),
      onFail: () => live && cb.current.onFail(),
    });
    show.current = s;
    return () => {
      live = false;
      show.current = null;
      s.dispose();
    };
    // one show per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (skip) show.current?.skip();
  }, [skip]);

  return <div ref={host} role="img" aria-label={`${face.name}'s card`} className="size-full select-none" />;
}
