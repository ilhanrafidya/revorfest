"use client";

import { AnimatePresence, m } from "motion/react";
import { useEffect, useRef, useState, useTransition } from "react";
import { deleteMatchday, retimeMatchday } from "@/app/actions/matchday";
import { EASE } from "@/lib/motion";

function toLocalWib(iso: string) {
  return new Date(new Date(iso).getTime() + 7 * 3600 * 1000).toISOString().slice(0, 16);
}

type Ask = "time" | "delete";
const S = 36; // button size
const GAP = 8;
/** The panel starts as the button it grows out of: same place, same size, same corners. */
const shut = (k: Ask) => {
  const right = k === "time" ? S + GAP : 0;
  return `inset(0px ${right}px calc(100% - ${S}px) calc(100% - ${right + S}px) round ${S / 2}px)`;
};
const act = "min-h-11 rounded-full px-4 text-sm font-semibold transition active:scale-95 disabled:opacity-50";

/**
 * Pencil and bin on a finished matchday. The one you tap widens over the top of its own tile,
 * and the rest of the tile goes out of focus until you answer.
 */
export function MatchdayTools({ id, scheduledAt }: { id: string; scheduledAt: string }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [when, setWhen] = useState(toLocalWib(scheduledAt));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ask) return;
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setAsk(null);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setAsk(null);
    document.addEventListener("pointerdown", away);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", key);
    };
  }, [ask]);

  const open = (k: Ask) => {
    setError(null);
    setWhen(toLocalWib(scheduledAt));
    setAsk(k);
  };
  const run = (job: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    start(async () => {
      const res = await job();
      if (res.ok) setAsk(null);
      else setError(res.error);
    });

  const pencil = <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />;
  const bin = <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />;
  const icon = (k: Ask) => (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {k === "time" ? pencil : bin}
    </svg>
  );

  return (
    <div ref={root}>
      <AnimatePresence>
        {ask && (
          <m.div
            key="blur"
            aria-hidden
            onClick={() => setAsk(null)}
            className="absolute inset-0 z-10 bg-carbon/45 backdrop-blur-[7px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28 }}
          />
        )}
      </AnimatePresence>

      <div className="absolute right-4 top-4 z-10 flex gap-2">
        {(["time", "delete"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => open(k)}
            aria-label={k === "time" ? "Edit kick-off time" : "Delete this matchday"}
            className={`grid size-9 place-items-center rounded-full bg-white/[0.07] text-mute transition hover:text-chalk active:scale-90 ${ask ? "pointer-events-none opacity-0" : ""}`}
          >
            {icon(k)}
          </button>
        ))}
      </div>

      <AnimatePresence>
        {ask && (
          <m.div
            key={ask}
            role="group"
            aria-label={ask === "time" ? "Edit kick-off time" : "Delete this matchday"}
            className={`absolute inset-x-4 top-4 z-20 ${ask === "delete" ? "bg-depleted text-white" : "bg-[#2c2c30]"}`}
            initial={{ clipPath: shut(ask) }}
            animate={{ clipPath: `inset(0px 0px calc(0% - 0px) calc(0% - 0px) round ${ask === "delete" ? 26 : 24}px)` }}
            exit={{ clipPath: shut(ask), transition: { duration: 0.24, ease: EASE } }}
            transition={{ duration: 0.42, ease: EASE }}
          >
            {ask === "delete" ? (
              <div className="flex min-h-[52px] items-center gap-2 py-1 pl-5 pr-1">
                <p className="min-w-0 flex-1 truncate text-sm font-semibold">{error ?? "Delete for good?"}</p>
                <button type="button" onClick={() => setAsk(null)} className={`${act} text-white/85`}>
                  Cancel
                </button>
                <button type="button" autoFocus disabled={pending} onClick={() => run(() => deleteMatchday(id))} className={`${act} bg-white px-5 text-[#c22a20]`}>
                  {pending ? "Deleting…" : "Delete"}
                </button>
              </div>
            ) : (
              <div className="p-4">
                <p className="px-1 text-[13px] font-semibold text-white/70">Kick-off time (WIB)</p>
                {/* iOS gives this control its own width unless its looks are reset */}
                <input
                  type="datetime-local"
                  aria-label="Kick-off time (WIB)"
                  value={when}
                  onChange={(e) => setWhen(e.target.value)}
                  className="mt-2 block h-12 w-full min-w-0 appearance-none rounded-2xl bg-black/35 px-4 text-base outline-none focus:ring-2 focus:ring-white/30 [&::-webkit-date-and-time-value]:text-left"
                />
                {error && <p className="mt-2 px-1 text-sm text-[#ff8d84]">{error}</p>}
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => setAsk(null)} className={`${act} flex-1 bg-white/[0.08]`}>
                    Cancel
                  </button>
                  <button type="button" disabled={pending || !when} onClick={() => run(() => retimeMatchday(id, when))} className={`${act} flex-1 bg-chalk text-black`}>
                    {pending ? "Saving…" : "Save"}
                  </button>
                </div>
              </div>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
