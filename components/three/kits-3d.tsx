"use client";

import { useEffect, useRef } from "react";
import type { Kit } from "@/lib/kits";
import { tier } from "@/lib/three/device";
import { mountKits, type KitStage } from "@/lib/three/kit-scene";

export default function Kits3D({ kit, player, onPick, onReady, onFail }: { kit: Kit; player: { name: string; number: number | null } | null; onPick: (k: Kit) => void; onReady: () => void; onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<KitStage | null>(null);
  const cb = useRef({ onPick, onReady, onFail });
  cb.current = { onPick, onReady, onFail };
  useEffect(() => {
    let live = true;
    const s = mountKits(host.current!, { kit, player, low: tier() === "low", onPick: (k) => live && cb.current.onPick(k), onReady: () => live && cb.current.onReady(), onFail: () => live && cb.current.onFail() });
    stage.current = s;
    return () => {
      live = false;
      stage.current = null;
      s.dispose();
    };
    // built once; a new kit arrives through wear()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => stage.current?.wear(kit), [kit]);
  return <div ref={host} aria-hidden className="size-full select-none" />;
}
