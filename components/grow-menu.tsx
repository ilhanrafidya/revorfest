"use client";

import { AnimatePresence, m } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { EASE } from "@/lib/motion";

export type Anchor = { x: number; y: number; w: number; h: number };
export function anchorOf(el: Element): Anchor {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

const EDGE = 12; // px kept free around the menu
const GAP = 10;

/**
 * Like holding an app on the home screen: what you pressed stays sharp and lifts a little, everything
 * else goes out of focus, and the options grow out of it. `chip` redraws the pressed thing on top.
 */
export function GrowMenu({ anchor, label, chip, width = 272, onClose, children }: { anchor: Anchor | null; label: string; chip: ReactNode; width?: number; onClose: () => void; children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const open = !!anchor;
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    const key = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.documentElement.style.overflow = "hidden";
    window.addEventListener("keydown", key);
    return () => {
      document.documentElement.style.overflow = "";
      window.removeEventListener("keydown", key);
      back?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {anchor && (
        <Panel key="menu" anchor={anchor} label={label} chip={chip} width={width} onClose={onClose}>
          {children}
        </Panel>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function Panel({ anchor: a, label, chip, width, onClose, children }: { anchor: Anchor; label: string; chip: ReactNode; width: number; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [tall, setTall] = useState<number | null>(null);
  const [place] = useState(() => {
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const w = Math.min(width, vw - EDGE * 2);
    const cx = a.x + a.w / 2;
    const left = Math.min(Math.max(cx - w / 2, EDGE), vw - w - EDGE);
    const under = vh - (a.y + a.h) - GAP - EDGE - 20;
    const over = a.y - GAP - EDGE - 40; // the clock and the notch
    const down = under >= 300 || under >= over;
    return { left, w, down, room: Math.max(down ? under : over, 180), top: a.y + a.h + GAP, bottom: vh - a.y + GAP, ox: cx - left };
  });

  // the menu changes size as its content does
  useLayoutEffect(() => {
    const el = inner.current!;
    const size = () => setTall(el.offsetHeight);
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);
    box.current?.focus({ preventScroll: true });
    return () => ro.disconnect();
  }, []);

  const spring = { type: "spring", stiffness: 420, damping: 32, mass: 0.9 } as const;
  return (
    <div className="fixed inset-0 z-[70] touch-none text-chalk">
      <m.div
        aria-hidden
        onClick={onClose}
        className="absolute inset-0 bg-black/45 backdrop-blur-[16px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.26, ease: EASE }}
      />
      <m.div
        aria-hidden
        className="pointer-events-none absolute grid place-items-center"
        style={{ left: a.x, top: a.y, width: a.w, height: a.h }}
        initial={{ scale: 1 }}
        animate={{ scale: 1.14 }}
        exit={{ scale: 1, opacity: 0 }}
        transition={spring}
      >
        {chip}
      </m.div>
      <m.div
        ref={box}
        role="dialog"
        aria-modal
        aria-label={label}
        tabIndex={-1}
        className="absolute overflow-hidden rounded-[22px] bg-[#26262a] shadow-[0_24px_70px_rgb(0_0_0/0.6),inset_0_0_0_1px_rgb(255_255_255/0.09)] outline-none"
        style={{ left: place.left, width: place.w, ...(place.down ? { top: place.top } : { bottom: place.bottom }), transformOrigin: `${place.ox}px ${place.down ? "0%" : "100%"}` }}
        initial={{ scale: 0.12, opacity: 0 }}
        animate={{ scale: 1, opacity: 1, height: tall === null ? "auto" : Math.min(tall, place.room) }}
        exit={{ scale: 0.12, opacity: 0, transition: { duration: 0.2, ease: EASE } }}
        transition={{ ...spring, opacity: { duration: 0.14 } }}
      >
        <div className="size-full touch-pan-y overflow-y-auto overscroll-contain [scrollbar-width:none]">
          <div ref={inner}>{children}</div>
        </div>
      </m.div>
    </div>
  );
}

/** The quiet line on top that says what the options are about. */
export function MenuTitle({ title, sub }: { title: ReactNode; sub?: ReactNode }) {
  return (
    <div className="border-b border-white/[0.09] px-4 py-3">
      <p className="truncate text-[15px] font-semibold">{title}</p>
      {sub && <p className="mt-0.5 truncate text-[13px] text-white/55">{sub}</p>}
    </div>
  );
}

/** One option: the words on the left, its icon on the right. */
export function MenuItem({ icon, danger, disabled, onClick, children }: { icon: ReactNode; danger?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex min-h-[50px] w-full items-center justify-between gap-4 border-b border-white/[0.09] px-4 text-left text-[16px] transition-colors last:border-0 active:bg-white/10 disabled:opacity-50 [@media(hover:hover)]:hover:bg-white/[0.07] ${danger ? "text-[#ff6961]" : ""}`}
    >
      {children}
      <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {icon}
      </svg>
    </button>
  );
}

export const MENU_ICON = {
  pencil: <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />,
  bin: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />,
  card: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2.5" />
      <circle cx="12" cy="10" r="2.5" />
      <path d="M8.5 16.5c.8-1.6 2-2.4 3.5-2.4s2.7.8 3.5 2.4" />
    </>
  ),
  swap: <path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4" />,
  out: <path d="M6 6l12 12M18 6 6 18" />,
};
