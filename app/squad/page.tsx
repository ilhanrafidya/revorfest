import type { Metadata } from "next";
import Link from "next/link";
import { Reveal } from "@/components/motion-primitives";
import { avatarUrl, listPlayers } from "@/lib/players";
import { currentPlayer } from "@/lib/session";
import { allAwards, type PlayerAwards } from "@/lib/awards";
import { finishOf } from "@/lib/card";
import { SquadCard } from "@/components/squad-card";
import { weekKey, weekStart } from "@/lib/honors";
import { winners } from "@/lib/clips";


export const metadata: Metadata = { title: "Squad" };

export default async function SquadPage() {
  const [players, me, awards, gotw, notw] = await Promise.all([
    listPlayers(),
    currentPlayer(),
    allAwards(),
    winners("gotw").catch(() => []),
    winners("notw").catch(() => []),
  ]);
  // Showdown wins per player slug
  const count = (list: { featuring: { slug: string } | null; assist?: { slug: string } | null }[], pick: "featuring" | "assist") => {
    const m = new Map<string, number>();
    for (const w of list) {
      const s = pick === "assist" ? w.assist?.slug : w.featuring?.slug;
      if (s) m.set(s, (m.get(s) ?? 0) + 1);
    }
    return m;
  };
  const goals = count(gotw, "featuring");
  const assists = count(gotw, "assist");
  const nyunda = count(notw, "featuring");
  const latest = Math.max(0, ...[...awards.values()].flatMap((a) => a.season.filter((x) => x.kind === "pots").map((x) => x.n)));
  const lastWeek = weekKey(new Date(weekStart().getTime() - 7 * 86400000));
  const none: PlayerAwards = { potw: 0, weak: 0, potwWeeks: [], weakWeeks: [], season: [], notes: {} };

  return (
    <section className="mx-auto max-w-6xl px-4 pb-40 pt-24 md:px-6 md:pt-32">
      <Reveal blur className="flex flex-col gap-6 px-1 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow">Squad</p>
          <h1 className="text-display mt-3 text-5xl md:text-7xl">
            The roster.
            <br />
            <span className="text-gradient">{players.length} strong.</span>
          </h1>
        </div>
        {!me && (
          <div className="flex gap-3">
            <Link href="/login" className="glass hairline rounded-full px-5 py-3 text-sm font-semibold">
              Log in
            </Link>
            <Link href="/join" className="rounded-full bg-accent px-5 py-3 text-sm font-semibold text-on-accent">
              Join the squad
            </Link>
          </div>
        )}
      </Reveal>

      {players.length === 0 ? (
        <p className="mt-16 text-center text-mute">No one has signed up yet.</p>
      ) : (
        <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 md:mt-14 md:gap-4 lg:grid-cols-4">
          {players.map((p, i) => {
            const a = awards.get(p.id) ?? none;
            return (
              <Reveal key={p.id} delay={Math.min(i * 0.04, 0.4)} className="h-full">
                <SquadCard
                  p={{
                    slug: p.slug,
                    name: p.display_name,
                    number: p.jersey_number,
                    positions: [p.primary_position, ...p.secondary_positions],
                    avatar: avatarUrl(p),
                    // admins show as Captain — the admin powers are an implementation detail, not a squad title
                    captain: p.role !== "player",
                    me: me?.id === p.id,
                    ...finishOf(a, lastWeek, latest),
                    awards: { potw: a.potw, weak: a.weak, season: a.season.map(({ kind, n }) => ({ kind, n })) },
                    clips: { gotw: goals.get(p.slug) ?? 0, aotw: assists.get(p.slug) ?? 0, nyunda: nyunda.get(p.slug) ?? 0 },
                    champion: a.season.some((x) => x.kind === "pots" && x.n === latest) ? `S${latest}` : null,
                  }}
                />
              </Reveal>
            );
          })}
        </div>
      )}
    </section>
  );
}
