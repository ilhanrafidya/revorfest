"use client";

import { useEffect, useRef } from "react";
import type { CabinetSlot, SlotKind } from "@/lib/cabinet-meta";
import { mountCabinet, type Cabinet, type Focus } from "@/lib/three/cabinet-scene";
import { tier } from "@/lib/three/device";

export default function Cabinet3D({
  name,
  slots,
  focus,
  pad,
  onPick,
  onReady,
  onFail,
}: {
  name: string;
  slots: CabinetSlot[];
  focus: Focus;
  pad: { top: number; bottom: number; panel: number };
  onPick: (kind: SlotKind, i: number) => void;
  onReady: () => void;
  onFail: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const cabinet = useRef<Cabinet | null>(null);
  const cb = useRef({ onPick, onReady, onFail });
  cb.current = { onPick, onReady, onFail };
  useEffect(() => {
    let live = true;
    const c = mountCabinet(host.current!, {
      name,
      slots,
      pad,
      low: tier() === "low",
      onPick: (k, i) => live && cb.current.onPick(k, i),
      onReady: () => live && cb.current.onReady(),
      onFail: () => live && cb.current.onFail(),
    });
    cabinet.current = c;
    return () => {
      live = false;
      cabinet.current = null;
      c.dispose();
    };
    // the page gives it a new key when its contents change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => cabinet.current?.focus(focus), [focus]);
  return <div ref={host} aria-hidden className="size-full select-none" />;
}
