"use client";

import { useState, useTransition } from "react";
import { fixDivision } from "@/app/actions/club";

/** Captain-only: correct the current division if EA's numbers drift. */
export function DivisionFix({ current }: { current: number | null }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(current ?? 5);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-mute underline-offset-4 hover:text-chalk hover:underline">
        Division wrong? Fix it
      </button>
    );
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-mute">We&apos;re now in</span>
      <select value={value} onChange={(e) => setValue(Number(e.target.value))} className="hairline rounded-full bg-white/[0.06] px-3 py-1.5">
        {[5, 4, 3, 2, 1, 0].map((d) => (
          <option key={d} value={d}>
            {d === 0 ? "Elite" : `Div ${d}`}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await fixDivision(value);
            setMsg(r.ok ? "Saved" : r.error);
            if (r.ok) setOpen(false);
          })
        }
        className="rounded-full bg-accent px-4 py-1.5 font-semibold text-on-accent disabled:opacity-50"
      >
        {pending ? "Saving…" : "Save"}
      </button>
      <button type="button" onClick={() => setOpen(false)} className="text-mute">
        Cancel
      </button>
      {msg && <span className="text-xs text-mute">{msg}</span>}
    </div>
  );
}
