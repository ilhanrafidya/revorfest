import Link from "next/link";
import { db } from "@/lib/db";
import { clipCounts, windowState } from "@/lib/clips";
import { currentPlayer } from "@/lib/session";

/** Monday-only Home banner: Showdown voting is open. Shows how many of the two categories you've voted in. */
export async function VoteBanner() {
  const w = windowState();
  if (!w.votingKey) return null;
  const counts = await clipCounts(w.votingKey);
  if (counts.gotw + counts.notw === 0) return null;
  const me = await currentPlayer();
  const cats = (["gotw", "notw"] as const).filter((c) => counts[c] > 0);
  let voted = 0;
  if (me) {
    const rows = (await db()`SELECT category FROM clip_votes WHERE week_key = ${w.votingKey} AND voter_id = ${me.id}`) as { category: string }[];
    voted = cats.filter((c) => rows.some((r) => r.category === c)).length;
  }
  const done = me && voted >= cats.length;
  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 md:px-6">
      <Link
        href="/showdown"
        className="group relative flex items-center gap-4 overflow-hidden rounded-[28px] p-5 ring-1 ring-accent/30 transition active:scale-[0.99] md:p-6"
        style={{ background: "linear-gradient(120deg, rgba(215,255,58,0.16), rgba(255,69,58,0.10) 70%)" }}
      >
        <span className="relative grid size-12 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
          {!done && <span className="soft-ping absolute inset-0 rounded-full bg-accent/25" aria-hidden />}
          <svg viewBox="0 0 24 24" className="relative size-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 13h16v7H4zM8 13V5h8v8M10.5 9l1.5 1.5L15 7.5" />
          </svg>
        </span>
        <span className="min-w-0 flex-1">
          <span className="eyebrow flex items-center gap-2 text-accent">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-accent" />
            </span>
            Voting open · today only
          </span>
          <span className="block text-xl font-semibold tracking-tight md:text-2xl">
            {done ? "You've voted — winners on Tuesday" : "Pick Goal + Nyunda of the Week"}
          </span>
          <span className="block text-sm text-white/70">
            {counts.gotw} goal{counts.gotw === 1 ? "" : "s"} · {counts.notw} nyunda · {me ? `${voted}/${cats.length} voted` : "log in to vote"} · closes 23:59 WIB
          </span>
        </span>
        <span className="text-2xl text-white/70 transition group-hover:translate-x-1">›</span>
      </Link>
    </div>
  );
}
