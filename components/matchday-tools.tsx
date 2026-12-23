"use client";

import { useState, useTransition } from "react";
import { deleteMatchday, retimeMatchday } from "@/app/actions/matchday";
import { anchorOf, GrowMenu, MENU_ICON, MenuItem, MenuTitle, type Anchor } from "./grow-menu";

function toLocalWib(iso: string) {
  return new Date(new Date(iso).getTime() + 7 * 3600 * 1000).toISOString().slice(0, 16);
}

type View = "menu" | "time" | "delete";
const act = "min-h-11 flex-1 rounded-full px-4 text-[15px] font-semibold transition active:scale-95 disabled:opacity-50";
const Dots = () => (
  <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
    <circle cx="5" cy="12" r="1.9" />
    <circle cx="12" cy="12" r="1.9" />
    <circle cx="19" cy="12" r="1.9" />
  </svg>
);

/** What you can do with a finished matchday, growing out of its own button. */
export function MatchdayTools({ id, scheduledAt, title, sub }: { id: string; scheduledAt: string; title: string; sub?: string }) {
  const [at, setAt] = useState<Anchor | null>(null);
  const [view, setView] = useState<View>("menu");
  const [when, setWhen] = useState(toLocalWib(scheduledAt));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const go = (v: View) => {
    setError(null);
    setView(v);
  };
  const run = (job: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    start(async () => {
      const res = await job();
      if (res.ok) setAt(null);
      else setError(res.error);
    });

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Options for ${title}`}
        onClick={(e) => {
          setWhen(toLocalWib(scheduledAt));
          go("menu");
          setAt(anchorOf(e.currentTarget));
        }}
        className="absolute right-4 top-4 z-10 grid size-10 place-items-center rounded-full bg-white/[0.07] text-white/75 transition hover:bg-white/[0.12] active:scale-90"
      >
        <Dots />
      </button>
      <GrowMenu
        anchor={at}
        label={`Options for ${title}`}
        width={284}
        onClose={() => !pending && setAt(null)}
        chip={
          <span className="grid size-10 place-items-center rounded-full bg-[#3a3a3f] text-white">
            <Dots />
          </span>
        }
      >
        {view === "menu" && (
          <>
            <MenuTitle title={title} sub={sub} />
            <MenuItem icon={MENU_ICON.pencil} onClick={() => go("time")}>
              Edit kick-off time
            </MenuItem>
            <MenuItem icon={MENU_ICON.bin} danger onClick={() => go("delete")}>
              Delete matchday
            </MenuItem>
          </>
        )}
        {view === "delete" && (
          <div className="p-4">
            <p className="text-[16px] font-semibold">Delete {title}?</p>
            <p className="mt-1 text-[14px] leading-snug text-white/60">{error ?? "The lineup is gone for good. Match stats stay."}</p>
            <div className="mt-4 flex gap-2">
              <button type="button" disabled={pending} onClick={() => go("menu")} className={`${act} bg-white/10`}>
                Cancel
              </button>
              <button type="button" disabled={pending} onClick={() => run(() => deleteMatchday(id))} className={`${act} bg-depleted text-white`}>
                {pending ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        )}
        {view === "time" && (
          <div className="p-4">
            <p className="text-[16px] font-semibold">Kick-off time</p>
            {/* iOS gives this control its own width unless its looks are reset */}
            <input
              type="datetime-local"
              aria-label="Kick-off time (WIB)"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
              className="mt-3 block h-12 w-full min-w-0 appearance-none rounded-2xl bg-black/35 px-4 text-base outline-none focus:ring-2 focus:ring-white/30 [&::-webkit-date-and-time-value]:text-left"
            />
            <p className={`mt-2 text-[13px] ${error ? "text-[#ff6961]" : "text-white/50"}`}>{error ?? "Time is in WIB."}</p>
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={pending} onClick={() => go("menu")} className={`${act} bg-white/10`}>
                Cancel
              </button>
              <button type="button" disabled={pending || !when} onClick={() => run(() => retimeMatchday(id, when))} className={`${act} bg-chalk text-black`}>
                {pending ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        )}
      </GrowMenu>
    </>
  );
}
