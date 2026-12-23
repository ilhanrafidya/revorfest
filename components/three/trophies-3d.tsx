"use client";

import { useEffect, useRef } from "react";
import { tier } from "@/lib/three/device";
import { mountTrophies, type TrophyItem, type TrophyStage } from "@/lib/three/trophy-scene";

export default function Trophies3D({ items, index, pad, label, onReady, onFail }: { items: TrophyItem[]; index: number; pad: { top: number; bottom: number }; label: string; onReady: () => void; onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<TrophyStage | null>(null);
  const cb = useRef({ onReady, onFail });
  cb.current = { onReady, onFail };
  useEffect(() => {
    let live = true;
    const s = mountTrophies(host.current!, { items, start: index, pad, low: tier() === "low", onReady: () => live && cb.current.onReady(), onFail: () => live && cb.current.onFail() });
    stage.current = s;
    return () => {
      live = false;
      stage.current = null;
      s.dispose();
    };
    // the viewer is mounted once per opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => stage.current?.go(index), [index]);
  return <div ref={host} role="img" aria-label={label} className="size-full select-none" />;
}
