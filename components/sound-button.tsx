"use client";

import { useSyncExternalStore } from "react";
import { onSound, play, setSound, soundOn } from "@/lib/sound";

/** Sound on or off, remembered on this device. */
export function SoundButton({ className = "size-10" }: { className?: string }) {
  const on = useSyncExternalStore(onSound, soundOn, () => true);
  return (
    <button
      type="button"
      onClick={() => {
        setSound(!on);
        if (!on) play((v, t) => (v.pop(t, 260, 0.3), v.pop(t + 0.09, 390, 0.3)));
      }}
      aria-pressed={on}
      aria-label="Sound"
      title={on ? "Sound on" : "Sound off"}
      className={`grid shrink-0 place-items-center rounded-full bg-white/10 transition active:scale-95 ${on ? "" : "text-white/50"} ${className}`}
    >
      <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
        <path d={on ? "M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" : "M16 9.5l5 5M21 9.5l-5 5"} />
      </svg>
    </button>
  );
}
