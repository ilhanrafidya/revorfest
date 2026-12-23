"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { tier } from "@/lib/three/device";
import { mountTable, type TableStage, type TableState, type View } from "@/lib/three/table-scene";

export type PitchPlayer = { name: string; number: number } | null;

export default function Pitch3D({
  state,
  view,
  players,
  labels,
  manage,
  paused,
  onTap,
  onMove,
  onFail,
}: {
  state: TableState;
  view: View;
  /** who stands in each slot */
  players: PitchPlayer[];
  labels: string[];
  manage: boolean;
  /** a menu covers the board: stop drawing under it */
  paused: boolean;
  /** `el` is what the player pressed: the name or the empty spot's label */
  onTap: (slot: number, el: Element) => void;
  onMove: (from: number, to: number) => void;
  onFail: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const tags = useRef<(HTMLButtonElement | null)[]>([]);
  const stage = useRef<TableStage | null>(null);
  const cb = useRef({ onTap, onMove, onFail });
  cb.current = { onTap, onMove, onFail };
  const [ready, setReady] = useState(false);
  const drag = useRef<{ id: number; slot: number; x: number; y: number; on: boolean; to: number | null; hold?: ReturnType<typeof setTimeout> } | null>(null);
  const swallow = useRef(false); // a drag ends with a click we don't want
  const key = JSON.stringify(state);

  useEffect(() => {
    let live = true;
    const s = mountTable(host.current!, {
      state,
      low: tier() === "low",
      // real buttons follow the shirts: they stay tappable, readable and reachable by keyboard
      project: (i, x, y, depth) => {
        const el = tags.current[i];
        if (!el) return;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -64px)`;
        el.style.zIndex = String(200 - Math.round(depth * 4));
      },
      onReady: () => live && setReady(true),
      onFail: () => live && cb.current.onFail(),
    });
    stage.current = s;
    return () => {
      live = false;
      stage.current = null;
      s.dispose();
    };
    // the table is built once; new data arrives through set()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => stage.current?.set(JSON.parse(key) as TableState), [key]);
  useEffect(() => stage.current?.view(view), [view]);
  useEffect(() => {
    if (!paused) return void stage.current?.hold(false);
    const t = setTimeout(() => stage.current?.hold(true), 450); // let the pressed shirt finish its hop
    return () => clearTimeout(t);
  }, [paused]);
  useEffect(() => {
    // while a player is in hand the page must not scroll (needs a non-passive listener)
    const stop = (e: TouchEvent) => drag.current?.on && e.preventDefault();
    document.addEventListener("touchmove", stop, { passive: false });
    return () => document.removeEventListener("touchmove", stop);
  }, []);

  const down = (slot: number) => (e: PointerEvent) => {
    if (!manage || !players[slot]) return;
    const d = { id: e.pointerId, slot, x: e.clientX, y: e.clientY, on: false, to: null as number | null, hold: undefined as ReturnType<typeof setTimeout> | undefined };
    const el = e.currentTarget as HTMLElement;
    // on a phone a swipe still scrolls the page: hold a moment to pick the player up
    if (e.pointerType !== "mouse")
      d.hold = setTimeout(() => {
        if (drag.current !== d) return;
        d.on = true;
        el.setPointerCapture(d.id);
        navigator.vibrate?.(12);
        d.to = stage.current?.aim(d.slot, d.x, d.y) ?? null;
      }, 220);
    drag.current = d;
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.on) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 9) return;
      if (d.hold) {
        clearTimeout(d.hold); // moved before the hold: it's a scroll
        drag.current = null;
        return;
      }
      d.on = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    d.to = stage.current?.aim(d.slot, e.clientX, e.clientY) ?? null;
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    clearTimeout(d.hold);
    drag.current = null;
    if (!d.on) return;
    swallow.current = true;
    setTimeout(() => (swallow.current = false), 60);
    stage.current?.drop();
    if (e.type === "pointerup" && d.to != null && d.to !== d.slot) cb.current.onMove(d.slot, d.to);
  };

  return (
    <div className="absolute inset-0">
      <div ref={host} className={`size-full transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`} />
      {!ready && <span className="absolute inset-0 m-auto size-6 animate-spin rounded-full border-2 border-white/20 border-t-accent" />}
      <div className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"}`}>
        {state.slots.map((s, i) => {
          const p = players[i];
          const open = state.focus === i && !!p;
          return (
            <button
              key={i}
              ref={(el) => void (tags.current[i] = el)}
              type="button"
              disabled={!manage && !p}
              aria-label={p ? `${p.name}, number ${p.number}, ${labels[i]}${s.warn ? ", out of position" : ""}` : `${labels[i]}, empty`}
              onPointerDown={down(i)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onContextMenu={(e) => manage && e.preventDefault()}
              onClick={(e) => !swallow.current && onTap(i, e.currentTarget.lastElementChild!)}
              className={`pointer-events-auto absolute left-0 top-0 flex h-[84px] w-[70px] flex-col items-center justify-end ${manage && p ? "touch-pan-y select-none cursor-grab [-webkit-touch-callout:none] active:cursor-grabbing" : ""}`}
            >
              {p ? (
                <span className={`flex max-w-full items-center gap-1 rounded-full px-2 py-[2px] text-[11px] font-semibold transition-colors ${open ? "bg-chalk text-black" : "bg-black/60 text-white"}`}>
                  {s.warn && <span className="grid size-3.5 shrink-0 place-items-center rounded-full bg-gold text-[9px] font-black text-black">!</span>}
                  <span className="truncate">{p.name}</span>
                </span>
              ) : (
                <span className="rounded-full bg-black/45 px-2 py-[3px] text-[11px] font-semibold text-white/80">
                  {labels[i]}
                  {manage && " +"}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
