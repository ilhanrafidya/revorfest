"use client";

import { useEffect, useRef } from "react";
import type { Kit } from "@/lib/kits";
import { mountCard, type CardStage } from "@/lib/three/card-scene";
import type { CardFace } from "@/lib/three/card-texture";
import { tier } from "@/lib/three/device";

export default function Card3D({
  face,
  photo,
  kit,
  gyro,
  label,
  onReady,
  onFail,
}: {
  face: CardFace;
  photo: string | null;
  kit: Kit;
  gyro: boolean;
  label: string;
  onReady: () => void;
  onFail: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<CardStage | null>(null);
  const cb = useRef({ onReady, onFail });
  cb.current = { onReady, onFail };
  const printed = JSON.stringify(face);
  const shown = useRef(printed);

  useEffect(() => {
    let live = true;
    shown.current = printed;
    const s = mountCard(host.current!, {
      face,
      photo,
      kit,
      low: tier() === "low",
      onReady: () => live && cb.current.onReady(),
      onFail: () => live && cb.current.onFail(),
    });
    stage.current = s;
    return () => {
      live = false;
      stage.current = null;
      s.dispose();
    };
    // new numbers are reprinted below without rebuilding the card
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face.finish, photo, kit]);

  useEffect(() => {
    if (shown.current === printed) return;
    shown.current = printed;
    stage.current?.setFace(face);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [printed]);

  useEffect(() => stage.current?.gyro(gyro), [gyro, face.finish, photo, kit]);

  return <div ref={host} role="img" aria-label={label} className="size-full select-none" />;
}
