"use client";

import { AnimatePresence, m } from "motion/react";
import { useState, useTransition } from "react";
import { retimeMatchday } from "@/app/actions/matchday";

function toLocalWib(iso: string) {
  return new Date(new Date(iso).getTime() + 7 * 3600 * 1000).toISOString().slice(0, 16);
}

/** Pencil next to delete on a finished matchday: fix its kick-off time so the recap picks up the right matches. */
export function RetimeMatchday({ id, scheduledAt }: { id: string; scheduledAt: string }) {
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState(toLocalWib(scheduledAt));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Edit kick-off time"
        className={`inline-flex size-9 items-center justify-center rounded-full transition active:scale-95 ${open ? "bg-chalk text-black" : "bg-white/[0.06] text-mute hover:text-chalk"}`}
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
        </svg>
        <span className="sr-only">Edit time</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <m.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="w-64 space-y-2 rounded-2xl bg-black/80 p-3 ring-1 ring-white/10 backdrop-blur-md"
          >
            <p className="text-xs font-semibold">Kick-off time (WIB)</p>
            <input
              type="datetime-local"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
              className="block w-full min-w-0 rounded-xl bg-white/[0.06] px-3 py-2 text-sm ring-1 ring-white/10"
            />
            {error && <p className="text-xs text-depleted">{error}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-full px-3 py-1.5 text-xs text-mute">
                Cancel
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const res = await retimeMatchday(id, when);
                    if (!res.ok) setError(res.error);
                    else setOpen(false);
                  })
                }
                className="flex-1 rounded-full bg-chalk px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-50"
              >
                {pending ? "Saving…" : "Save"}
              </button>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
