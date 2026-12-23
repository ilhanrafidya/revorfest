"use client";

import { useState, useTransition } from "react";
import { deleteMatchday, retimeMatchday } from "@/app/actions/matchday";
import { Popup } from "./popup";

function toLocalWib(iso: string) {
  return new Date(new Date(iso).getTime() + 7 * 3600 * 1000).toISOString().slice(0, 16);
}

const round = "grid size-9 place-items-center rounded-full bg-white/[0.07] text-mute transition hover:text-chalk active:scale-90";
const big = "min-h-12 flex-1 rounded-full px-5 font-semibold transition active:scale-[0.98] disabled:opacity-50";

/** Pencil and bin on a finished matchday. Both ask their question in a popup, so nothing on the tile has to move. */
export function MatchdayTools({ id, name, scheduledAt }: { id: string; name: string; scheduledAt: string }) {
  const [ask, setAsk] = useState<"time" | "delete" | null>(null);
  const [when, setWhen] = useState(toLocalWib(scheduledAt));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const open = (k: "time" | "delete") => {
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
  const cancel = (
    <button type="button" onClick={() => setAsk(null)} className={`${big} bg-white/[0.08]`}>
      Cancel
    </button>
  );

  return (
    <>
      <div className="flex gap-2">
        <button type="button" onClick={() => open("time")} aria-label="Edit kick-off time" title="Edit kick-off time" className={round}>
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
          </svg>
        </button>
        <button type="button" onClick={() => open("delete")} aria-label="Delete this matchday" title="Delete this matchday" className={round}>
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />
          </svg>
        </button>
      </div>

      <Popup open={ask === "time"} title="Kick-off time" onClose={() => setAsk(null)}>
        <p className="mt-1 text-sm text-mute">In WIB. The recap picks up the matches played from here.</p>
        {/* iOS gives this control its own width unless its looks are reset */}
        <input
          type="datetime-local"
          aria-label="Kick-off time (WIB)"
          value={when}
          onChange={(e) => setWhen(e.target.value)}
          className="mt-5 block h-14 w-full min-w-0 appearance-none rounded-2xl bg-white/[0.07] px-4 text-base outline-none focus:ring-2 focus:ring-white/30 [&::-webkit-date-and-time-value]:text-left"
        />
        {error && <p className="mt-3 text-sm text-depleted">{error}</p>}
        <div className="mt-5 flex gap-2">
          {cancel}
          <button type="button" disabled={pending || !when} onClick={() => run(() => retimeMatchday(id, when))} className={`${big} bg-chalk text-black`}>
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      </Popup>

      <Popup open={ask === "delete"} title="Delete this matchday?" onClose={() => setAsk(null)}>
        <p className="mt-1 text-sm text-mute">{name}. Its lineup and attendance go with it, and this can&apos;t be undone.</p>
        {error && <p className="mt-3 text-sm text-depleted">{error}</p>}
        <div className="mt-6 flex gap-2">
          {cancel}
          <button type="button" disabled={pending} onClick={() => run(() => deleteMatchday(id))} className={`${big} bg-depleted text-white`}>
            {pending ? "Deleting…" : "Delete"}
          </button>
        </div>
      </Popup>
    </>
  );
}
