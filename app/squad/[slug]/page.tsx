import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { notFound } from "next/navigation";
import { Reveal } from "@/components/motion-primitives";
import { PlayerAvatar } from "@/components/player-avatar";
import { avatarUrl, getPlayerBySlug } from "@/lib/players";
import { currentPlayer } from "@/lib/session";
import { memberStats, recentRatings } from "@/lib/stats";
import { ResultPill } from "@/components/stat-bits";
import { ViewCardButton } from "@/components/view-card-button";
import { TrophyCabinet } from "@/components/trophy-cabinet";
import { allAwards, hattricks, maestros, milestonesFor, seasonStats } from "@/lib/awards";
import { seasonAt } from "@/lib/seasons";
import { weekStart } from "@/lib/honors";
import { wrappedSeasons } from "@/lib/wrapped";
import { clipHonours } from "@/lib/clips";
import { WrappedBadge } from "@/components/wrapped-badge";
import { FormChart } from "@/components/form-chart";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getPlayerBySlug((await params).slug);
  return { title: p ? p.display_name : "Player" };
}

export default async function PlayerPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ welcome?: string }>;
}) {
  const [{ slug }, { welcome }] = await Promise.all([params, searchParams]);
  const [p, me] = await Promise.all([getPlayerBySlug(slug), currentPlayer()]);
  if (!p) notFound();
  const season = seasonAt();
  const [ea, recent, awards, tricks, wraps, sz] = await Promise.all([
    memberStats(p.ea_gamertag),
    recentRatings(p.ea_gamertag, 10),
    allAwards(),
    hattricks(p.ea_gamertag),
    wrappedSeasons(p.ea_gamertag),
    seasonStats(p.ea_gamertag, season),
  ]);
  const clipWins = await clipHonours(p.slug);
  const assistTricks = (await maestros(p.ea_gamertag)).filter((m) => new Date(m.playedAt) >= weekStart());
  const wrapList = wraps.filter((w) => w.finished || me?.role === "admin");
  const isMe = me?.id === p.id;
  const joined = new Date(p.created_at).toLocaleDateString("en-GB", { month: "short", year: "numeric" });

  return (
    <section className="relative mx-auto max-w-5xl px-4 pb-40 pt-24 md:px-6 md:pt-32">
      <span
        aria-hidden
        className="text-display pointer-events-none absolute right-0 top-10 select-none text-[14rem] leading-none text-white/[0.04] md:text-[22rem]"
      >
        {p.jersey_number}
      </span>

      <Reveal className="relative mb-0 md:mb-8">
        <BackLink href="/squad" label="Squad" />
      </Reveal>

      {welcome && isMe && (
        <Reveal className="mb-8">
          <p className="rounded-2xl bg-accent/10 px-5 py-4 text-sm text-accent">
            Welcome to Revorfest, {p.display_name}. You&apos;re officially on the roster.
          </p>
        </Reveal>
      )}

      <Reveal blur className="relative flex flex-col items-start gap-6 md:flex-row md:items-end">
        <PlayerAvatar name={p.display_name} src={avatarUrl(p)} className="size-32 text-4xl md:size-40" />
        <div>
          <p className="eyebrow">
            #{p.jersey_number} · {p.primary_position}
          </p>
          <h1 className="text-display mt-2 text-5xl md:text-7xl">{p.display_name}</h1>
          <p className="mt-3 text-mute">
            EA ID <span className="font-medium text-chalk">{p.ea_gamertag}</span> · Joined {joined}
          </p>
        </div>
      </Reveal>

      <Reveal delay={0.1} className="relative mt-8 flex flex-wrap gap-2">
        <span className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-on-accent">{p.primary_position}</span>
        {p.secondary_positions.map((s) => (
          <span key={s} className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold">
            {s}
          </span>
        ))}
        {p.role !== "player" && (
          <span className="rounded-full bg-gold/15 px-4 py-2 text-sm font-semibold text-gold">Captain</span>
        )}
      </Reveal>

      <Reveal delay={0.15} className="relative mt-6">
        <ViewCardButton slug={p.slug} />
      </Reveal>

      {/* this season first (league + playoff), all-time in the club underneath */}
      <p className="eyebrow relative mt-12">{season.name} · league + playoff</p>
      <div className="relative mt-3 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        {[
          { label: "Matches", value: String(sz.matches) },
          { label: "Goals", value: String(sz.goals) },
          { label: "Assists", value: String(sz.assists) },
          { label: "Avg rating", value: sz.rating ? sz.rating.toFixed(1) : "—" },
        ].map((t, i) => (
          <Reveal key={t.label} delay={0.05 * i}>
            <div className="tile p-5">
              <p className="eyebrow">{t.label}</p>
              <p className={`text-display mt-6 text-5xl tabular-nums ${t.value === "—" ? "text-mute/40" : ""}`}>{t.value}</p>
            </div>
          </Reveal>
        ))}
      </div>
      <p className="relative mt-4 text-sm text-mute">
        {sz.matches > 0 && `${season.name}: ${sz.motm} Man of the Match${sz.winRate != null ? ` · ${sz.winRate}% won` : ""}`}
        {sz.matches > 0 && <br />}
        {ea
          ? `All-time in the club: ${ea.gamesPlayed} matches · ${ea.goals} goals · ${ea.assists} assists · ${ea.ratingAve ? ea.ratingAve.toFixed(1) : "—"} avg · ${ea.motm} MOTM`
          : `No EA stats found for "${p.ea_gamertag}" yet — check the EA ID matches in-game exactly.`}
      </p>

      <Reveal className="relative mt-12">
        <TrophyCabinet slug={p.slug} name={p.display_name} awards={awards.get(p.id) ?? null} hattricks={tricks.filter((h) => new Date(h.playedAt) >= weekStart())} maestros={assistTricks} milestones={milestonesFor(ea)} clips={clipWins} />
      </Reveal>

      {wrapList.length > 0 && (
        <Reveal className="relative mt-10">
          <p className="eyebrow mb-3">Wrapped</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {wrapList.map((w) => (
              <Link
                key={w.n}
                href={`/wrapped/${w.n}/${p.slug}`}
                className="gold-sheen group tile flex items-center gap-4 p-4 transition active:scale-[0.99]"
              >
                <WrappedBadge n={w.n} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{w.name} Wrapped</span>
                  <span className="block text-xs text-mute">{w.finished ? `${w.matches} matches · your season in one story` : "Admin preview · opens for everyone when the season ends"}</span>
                </span>
                <span className="text-lg text-mute transition group-hover:translate-x-0.5">›</span>
              </Link>
            ))}
          </div>
        </Reveal>
      )}

      {recent.filter((r) => r.rating != null).length >= 3 && (
        <Reveal className="relative mt-10">
          <FormChart ratings={recent.filter((r) => r.rating != null).map((r) => Number(r.rating)).reverse()} />
        </Reveal>
      )}

      {recent.length > 0 && (
        <Reveal className="relative mt-10">
          <p className="eyebrow mb-3">Recent matches</p>
          <ul className="tile divide-y divide-white/[0.06] p-1">
            {recent.slice(0, 8).map((r) => (
              <li key={r.match_id}>
                <Link href={`/matches/${r.match_id}`} className="flex items-center gap-4 rounded-2xl px-4 py-3 hover:bg-white/[0.04]">
                  <ResultPill result={r.result} />
                  <span className="min-w-0 flex-1 truncate text-sm">vs {r.opponent_name ?? "Unknown"}</span>
                  <span className="text-xs text-mute">
                    {r.goals}G {r.assists}A
                  </span>
                  <span className="w-10 text-right font-semibold tabular-nums">{r.rating != null ? Number(r.rating).toFixed(1) : "—"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Reveal>
      )}

      {isMe && (
        <Reveal className="relative mt-10 flex gap-3">
          <Link href="/me" className="glass hairline rounded-full px-5 py-3 text-sm font-semibold">
            Edit profile
          </Link>
          {me?.role === "admin" && (
            <Link href="/admin" className="rounded-full bg-gold/15 px-5 py-3 text-sm font-semibold text-gold">
              Admin panel
            </Link>
          )}
        </Reveal>
      )}
    </section>
  );
}
