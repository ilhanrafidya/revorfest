import type { Metadata } from "next";
import Link from "next/link";
import { currentPlayer } from "@/lib/session";
import { TrophyIcon } from "@/components/icons";
import { Reveal, Ticker } from "@/components/motion-primitives";
import { BoardTabs } from "@/components/board-tabs";
import { clubSeasons } from "@/lib/club-history";
import { DivisionFix } from "@/components/division-fix";
import { PlayerAvatar } from "@/components/player-avatar";
import { ShareButton } from "@/components/share-button";
import { WalkoutButton } from "@/components/walkout";
import { lineFace } from "@/lib/card-face";
import { TrophyViewer, type Trophy } from "@/components/trophy-viewer";
import { ResultPill, WhoLink } from "@/components/stat-bits";
import { MIN_MATCHES, honorsFor, weekFromKey, weekLabel, weekStart, type WeeklyLine } from "@/lib/honors";
import { MATCH_TYPE_LABEL, matchDate, timeAgo } from "@/lib/format";
import { lastSync, leaderboards, recentMatches, seasonBoards, type BoardEntry } from "@/lib/stats";
import { seasonTable as tableForSeason } from "@/lib/honors";
import { finishedSeasons, seasonAt } from "@/lib/seasons";
import { Countdown } from "@/components/countdown";
import { seasonWinners, seasonRace, MIN_SEASON_MATCHES } from "@/lib/awards";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Stats" };

export default async function StatsPage() {
  const thisWeek = weekStart();
  const lastWeek = new Date(thisWeek.getTime() - 7 * 86400000);
  const season = seasonAt();
  const lastSeason = finishedSeasons()[0] ?? null;
  const [sync, boards, matches, now, prev, seasonTable, lastTable] = await Promise.all([
    lastSync(),
    leaderboards(),
    recentMatches(15),
    honorsFor(thisWeek),
    honorsFor(lastWeek),
    tableForSeason(season, new Date()),
    lastSeason ? tableForSeason(lastSeason, lastSeason.end) : Promise.resolve([]),
  ]);
  const history = await clubSeasons().catch(() => null);
  const [wk] = (await db()`SELECT count(*) FILTER (WHERE result = 'W')::int AS w, count(*) FILTER (WHERE result = 'D')::int AS d,
                                 count(*) FILTER (WHERE result = 'L')::int AS l, coalesce(sum(goals_for), 0)::int AS gf, coalesce(sum(goals_against), 0)::int AS ga
                          FROM ea_matches WHERE played_at >= ${lastWeek.toISOString()} AND played_at < ${thisWeek.toISOString()}`) as {
    w: number; d: number; l: number; gf: number; ga: number;
  }[];
  const [seasonBoard, me] = await Promise.all([seasonBoards(seasonTable), currentPlayer()]);
  const lastWinners = lastSeason ? seasonWinners(lastTable) : null;
  const race = seasonRace(seasonTable);
  const hall: Trophy[] = !lastSeason || !lastWinners
    ? []
    : (
        [
          ["pots", "Player of the Season", lastWinners.pots, (l: WeeklyLine) => `${l.avgRating.toFixed(1)} avg rating`],
          ["boot", "Golden Boot", lastWinners.boot, (l: WeeklyLine) => `${l.goals} goals`],
          ["assist", "Playmaker", lastWinners.assist, (l: WeeklyLine) => `${l.assists} assists`],
        ] as const
      ).flatMap(([kind, title, l, v]) =>
        l
          ? [{ kind, title, plaque: [l.name, lastSeason.name] as [string, string], note: `${lastSeason.name} · ${v(l)}`, share: { url: `/share/award?kind=${kind}&season=${lastSeason.n}`, file: `revorfest-${kind}-s${lastSeason.n}.png` } }]
          : [],
      );
  const seasonEnds = season.end.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Asia/Jakarta" });

  return (
    <section className="mx-auto max-w-6xl px-4 pb-40 pt-24 md:px-6 md:pt-32">
      <Reveal blur className="flex flex-col gap-4 px-1 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow">Stats</p>
          <h1 className="text-display mt-3 text-5xl md:text-7xl">
            The numbers.
            <br />
            <span className="text-gradient">Straight from EA.</span>
          </h1>
        </div>
        <SyncChip sync={sync} />
      </Reveal>

      {/* Weekly honors */}
      <Reveal className="mt-14">
        <SectionTitle eyebrow="Weekly spotlight" title={`Last week · ${prev.label}`} />
        <div className="grid gap-3 md:grid-cols-2 md:gap-4">
          <HonorCard kind="potw" line={prev.potw} weekKey={prev.key} />
          <HonorCard kind="wpotw" line={prev.wpotw} weekKey={prev.key} />
        </div>
        {prev.table.length > 0 && wk && wk.w + wk.d + wk.l > 0 && (
          <div className="tile mt-3 p-5 md:mt-4 md:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="3.5" y="4.5" width="17" height="16" rx="3" />
                  <path d="M3.5 9.5h17M8 3v3M16 3v3M8 14h3M8 17h6" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="eyebrow">Weekly recap</p>
                <p className="truncate text-base font-semibold">{prev.label}</p>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-[1fr_1fr_1fr_1.45fr] border-y border-white/[0.08] py-4 text-center">
              {[
                { k: "Wins", v: wk.w, c: "text-accent" },
                { k: "Draws", v: wk.d, c: "" },
                { k: "Losses", v: wk.l, c: "text-red-400" },
              ].map((x) => (
                <div key={x.k}>
                  <Ticker value={x.v} className={`text-display block text-3xl ${x.c}`} />
                  <p className="mt-1 text-[11px] text-mute">{x.k}</p>
                </div>
              ))}
              <div className="border-l border-white/[0.08]">
                <p className="text-display text-3xl tabular-nums">
                  <Ticker value={wk.gf} />
                  <span className="text-mute">:</span>
                  <Ticker value={wk.ga} />
                </p>
                <p className="mt-1 text-[11px] text-mute">Goals</p>
              </div>
            </div>
            <ShareButton
              url={`/share/week?week=${prev.key}`}
              filename={`revorfest-week-${prev.key}.png`}
              title="Revorfest weekly recap"
              label="Share weekly recap"
              className="mt-4 w-full justify-center bg-accent py-2.5 text-on-accent"
            />
          </div>
        )}
      </Reveal>

      {/* Season race */}
      <Reveal className="mt-14">
        <SectionTitle eyebrow={`EA ${season.name}`} title={`Season race · ends ${seasonEnds}`} />
        {me?.role === "admin" && (
          <Link href={`/awards/${season.n}`} className="mb-4 -mt-2 inline-flex items-center gap-2 rounded-full bg-white/[0.07] px-3 py-1.5 text-xs text-mute transition hover:text-chalk">
            <TrophyIcon className="size-4 text-violet-hi" /> Preview Awards Night (admin only)
          </Link>
        )}
        <div className="grid gap-3 md:grid-cols-3 md:gap-4">
          {[
            { k: "Player of the Season", rows: race.pots, v: (l: WeeklyLine) => `${l.avgRating.toFixed(1)} avg · ${l.matches} MP`, n: (l: WeeklyLine) => l.avgRating.toFixed(1), gap: null, empty: `Needs ${MIN_SEASON_MATCHES}+ matches` },
            { k: "Golden Boot", rows: race.boot, v: (l: WeeklyLine) => `${l.goals} goals`, n: (l: WeeklyLine) => String(l.goals), gap: (l: WeeklyLine) => l.goals, empty: "No goals yet" },
            { k: "Playmaker", rows: race.assist, v: (l: WeeklyLine) => `${l.assists} assists`, n: (l: WeeklyLine) => String(l.assists), gap: (l: WeeklyLine) => l.assists, empty: "No assists yet" },
          ].map((x) => {
            const [lead, ...rest] = x.rows;
            return (
              <div key={x.k} className="tile p-5 ring-1 ring-violet/20">
                <p className="text-sm font-semibold text-violet-hi">{x.k}</p>
                <div className="mt-4 flex items-center gap-3">
                  <PlayerAvatar name={lead?.name ?? "?"} src={lead?.avatar ?? null} className="size-12 text-sm" />
                  <div className="min-w-0">
                    <p className="truncate text-xl font-semibold">{lead?.name ?? "—"}</p>
                    <p className="text-xs text-mute">{lead ? x.v(lead) : x.empty}</p>
                  </div>
                </div>
                {lead && rest.length > 0 && (
                  <ol className="mt-4 space-y-1.5 border-t border-white/[0.08] pt-3 text-sm">
                    {rest.map((l, i) => (
                      <li key={l.playerId ?? l.name} className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate text-mute">
                          <span className="mr-2 tabular-nums">{i + 2}</span>
                          <span className="text-chalk/90">{l.name}</span>
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {x.n(l)}
                          {x.gap && <span className="ml-1.5 text-xs text-mute">−{x.gap(lead) - x.gap(l)}</span>}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            );
          })}
        </div>
        <div className="tile mt-4 flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold">Awards unlock when {season.name} ends</p>
            <p className="text-xs text-mute">Follows EA&apos;s FC 27 calendar · winners lock in automatically, then each award gets its own story to share.</p>
          </div>
          <Countdown to={season.end.toISOString()} />
        </div>
      </Reveal>

      {lastSeason && lastWinners && (lastWinners.pots || lastWinners.boot || lastWinners.assist) && (
        <Reveal className="mt-14">
          <SectionTitle eyebrow="Hall of honours" title={`${lastSeason.name} awards`} />
          <Link
            href={`/awards/${lastSeason.n}`}
            className="gold-sheen mb-4 flex items-center gap-4 rounded-[28px] bg-[linear-gradient(120deg,rgba(139,92,246,0.22),rgba(139,92,246,0.06))] p-4 ring-1 ring-violet/30 transition active:scale-[0.99]"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-violet/20 text-violet-hi"><TrophyIcon className="size-6" /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Watch the {lastSeason.name} Awards Night</span>
              <span className="block text-xs text-mute">Six awards, revealed one by one</span>
            </span>
            <span className="text-mute">›</span>
          </Link>
          <TrophyViewer trophies={hall} title={`${lastSeason.name} winners`} className="mb-3 md:mb-4" />
          <div className="grid gap-3 md:grid-cols-3 md:gap-4">
            {[
              { kind: "pots", k: "Player of the Season", l: lastWinners.pots, v: lastWinners.pots ? `${lastWinners.pots.avgRating.toFixed(1)} avg rating` : "" },
              { kind: "boot", k: "Golden Boot", l: lastWinners.boot, v: lastWinners.boot ? `${lastWinners.boot.goals} goals` : "" },
              { kind: "assist", k: "Playmaker", l: lastWinners.assist, v: lastWinners.assist ? `${lastWinners.assist.assists} assists` : "" },
            ].map((x) =>
              x.l ? (
                <div key={x.kind} className="tile p-5 ring-1 ring-violet/30">
                  <p className="text-sm font-semibold text-violet-hi">{x.k}</p>
                  <div className="mt-4 flex items-center gap-3">
                    <PlayerAvatar name={x.l.name} src={x.l.avatar} className="size-14 text-base" />
                    <div className="min-w-0">
                      <p className="truncate text-2xl font-semibold">{x.l.name}</p>
                      <p className="text-xs text-mute">{x.v}</p>
                    </div>
                  </div>
                  <ShareButton
                    url={`/share/award?kind=${x.kind}&season=${lastSeason.n}`}
                    filename={`revorfest-${x.kind}-s${lastSeason.n}.png`}
                    title={`Revorfest ${x.k}`}
                    className="mt-4 bg-violet/15 text-violet-hi"
                  />
                </div>
              ) : null,
            )}
          </div>
        </Reveal>
      )}

      <Reveal className="mt-14">
        <SectionTitle eyebrow="Live race" live title={`This week · ${now.label}`} />
        <RaceTable table={now.table} />
        <p className="mt-4 text-xs leading-relaxed text-mute">
          <span className="font-semibold text-chalk">How it&apos;s calculated:</span> minimum {MIN_MATCHES} matches in the week
          (Mon–Sun WIB). Score = avg rating × 10 + (goals + 0.75 × assists) per match × 4 + clean sheets per match × 6 for
          GK/defenders (× 2 for others) + tackles per match × 0.4 + saves per match × 0.8 for keepers + 2 per Man of the
          Match. Player of the Weak = lowest average rating among qualified players. Winners lock in on Monday.
        </p>
      </Reveal>

      {/* Leaderboards */}
      <Reveal className="mt-16">
        <SectionTitle eyebrow="Leaderboards" title="Who leads the club" />
        <BoardTabs
          tabs={[
            {
              key: "season",
              label: season.name,
              note: `Matches synced this season · ends ${seasonEnds}`,
              content:
                seasonBoard.all.length === 0 ? (
                  <Empty>No synced matches this season yet.</Empty>
                ) : (
                  <Boards b={seasonBoard} />
                ),
            },
            {
              key: "career",
              label: "Club career",
              note: "All-time totals straight from EA",
              content: boards.all.length === 0 ? <Empty>Leaderboards appear after the first successful EA sync.</Empty> : <Boards b={boards} />,
            },
          ]}
        />
      </Reveal>

      {/* Club history per season */}
      {history && history.rows.length > 0 && (
        <Reveal className="mt-16">
          <SectionTitle eyebrow="Club history" title="Season by season" />
          <ul className="tile divide-y divide-white/[0.06] p-1">
            {history.rows.map((r) => {
              const pct = r.gp ? Math.round((r.w / r.gp) * 100) : 0;
              return (
                <li key={r.n} className="px-4 py-4 md:px-5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="flex items-center gap-2 font-semibold tracking-tight">
                      {r.name}
                      {r.live && (
                        <span className="flex items-center gap-1.5 rounded-full bg-win/15 px-2 py-0.5 text-[11px] font-semibold text-win">
                          <span className="size-1.5 animate-pulse rounded-full bg-win" />
                          Live
                        </span>
                      )}
                    </p>
                    <p className="text-sm tabular-nums text-mute">
                      {r.gp} MP · <span className="font-semibold text-chalk">{pct}%</span> won
                    </p>
                  </div>
                  {/* W / D / L split */}
                  <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-white/[0.07]">
                    {r.w > 0 && <span className="bg-win" style={{ width: `${(r.w / Math.max(r.gp, 1)) * 100}%` }} />}
                    {r.d > 0 && <span className="bg-white/35" style={{ width: `${(r.d / Math.max(r.gp, 1)) * 100}%` }} />}
                    {r.l > 0 && <span className="bg-depleted" style={{ width: `${(r.l / Math.max(r.gp, 1)) * 100}%` }} />}
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums text-mute">
                    <span>
                      <span className="font-semibold text-win">{r.w}W</span> · <span className="font-semibold text-chalk">{r.d}D</span> ·{" "}
                      <span className="font-semibold text-[#FF6B61]">{r.l}L</span>
                    </span>
                    <span>
                      Goals <span className="font-semibold text-chalk">{r.gf}:{r.ga}</span>
                    </span>
                    {r.division != null && (
                      <span>
                        {r.live ? "Now" : "Finished"} <span className="font-semibold text-chalk">{r.division === 0 ? "Elite" : `Div ${r.division}`}</span>
                      </span>
                    )}
                  </div>
                  {r.winners && (r.winners.pots || r.winners.boot || r.winners.assist) && (
                    <p className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                      {r.winners.pots && <span className="rounded-full bg-gradient-to-r from-[#C4B5FD] to-[#8B5CF6] px-2 py-0.5 font-semibold text-[#1a0b3d]">POTS · {r.winners.pots}</span>}
                      {r.winners.boot && <span className="rounded-full bg-[#A78BFA]/15 px-2 py-0.5 font-semibold text-[#C4B5FD]">Boot · {r.winners.boot}</span>}
                      {r.winners.assist && <span className="rounded-full bg-[#A78BFA]/15 px-2 py-0.5 font-semibold text-[#C4B5FD]">Playmaker · {r.winners.assist}</span>}
                    </p>
                  )}
                </li>
              );
            })}
            {history.allTime && (
              <li className="rounded-b-[inherit] bg-white/[0.04] px-4 py-4 md:px-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold tracking-tight">All-time</p>
                  <p className="text-sm tabular-nums text-mute">
                    {history.allTime.gp} MP ·{" "}
                    <span className="font-semibold text-chalk">{history.allTime.gp ? Math.round((history.allTime.w / history.allTime.gp) * 100) : 0}%</span> won
                  </p>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums text-mute">
                  <span>
                    <span className="font-semibold text-win">{history.allTime.w}W</span> · <span className="font-semibold text-chalk">{history.allTime.d}D</span> ·{" "}
                    <span className="font-semibold text-[#FF6B61]">{history.allTime.l}L</span>
                  </span>
                  <span>
                    Goals <span className="font-semibold text-chalk">{history.allTime.gf}:{history.allTime.ga}</span>
                  </span>
                  {history.allTime.best != null && (
                    <span>
                      Best <span className="font-semibold text-chalk">{history.allTime.best === 0 ? "Elite" : `Div ${history.allTime.best}`}</span>
                    </span>
                  )}
                  <span className="text-mute/70">from EA</span>
                </div>
              </li>
            )}
          </ul>
          <p className="mt-2 px-1 text-xs text-mute">Seasons count league + playoff matches synced since the app went live; all-time is EA&apos;s own total.</p>
          {me?.role === "admin" && (
            <div className="mt-3 px-1">
              <DivisionFix current={history.rows.find((r) => r.live)?.division ?? null} />
            </div>
          )}
        </Reveal>
      )}

      {/* Matches */}
      <Reveal className="mt-16">
        <SectionTitle eyebrow="Match archive" title="Recent matches" />
        {matches.length === 0 ? (
          <Empty>No matches archived yet.</Empty>
        ) : (
          <ul className="tile divide-y divide-white/[0.06] p-1">
            {matches.map((m) => (
              <li key={m.match_id}>
                <Link href={`/matches/${m.match_id}`} className="flex items-center gap-4 rounded-2xl px-4 py-3.5 transition hover:bg-white/[0.04]">
                  <ResultPill result={m.result} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">vs {m.opponent_name ?? "Unknown"}</p>
                    <p className="text-xs text-mute">
                      {MATCH_TYPE_LABEL[m.match_type] ?? m.match_type} · {matchDate(m.played_at)}
                    </p>
                  </div>
                  <p className="text-xl font-semibold tabular-nums">
                    {m.goals_for}–{m.goals_against}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Reveal>
    </section>
  );
}

function SyncChip({ sync }: { sync: Awaited<ReturnType<typeof lastSync>> }) {
  if (!sync) return <span className="glass hairline rounded-full px-4 py-2 text-sm text-mute">Waiting for first EA sync</span>;
  return (
    <span className="glass hairline inline-flex items-center gap-2 self-start rounded-full px-4 py-2 text-sm md:self-auto">
      <span className={`size-2 rounded-full ${sync.ok ? "bg-accent" : "bg-depleted"}`} />
      {sync.ok ? "EA synced" : "EA sync failed"} · {timeAgo(sync.at)}
    </span>
  );
}

function SectionTitle({ eyebrow, title, live = false }: { eyebrow: string; title: string; live?: boolean }) {
  return (
    <div className="mb-5 px-1">
      <p className="eyebrow inline-flex items-center gap-2">
        {live && (
          <span className="relative flex size-2" aria-label="Live">
            <span className="absolute inline-flex size-full rounded-full bg-accent opacity-60 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2 rounded-full bg-accent shadow-[0_0_10px_var(--accent)]" />
          </span>
        )}
        {eyebrow}
      </p>
      <h2 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">{title}</h2>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="tile p-6 text-sm text-mute">{children}</p>;
}

function HonorCard({ kind, line, weekKey }: { kind: "potw" | "wpotw"; line: WeeklyLine | null; weekKey: string }) {
  const gold = kind === "potw";
  return (
    <div className={`tile p-6 md:p-7 ${gold ? "ring-1 ring-gold/25" : "ring-1 ring-depleted/20"}`}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: gold
            ? "radial-gradient(80% 70% at 90% 0%, rgb(221 177 104 / 0.2), transparent 70%)"
            : "radial-gradient(80% 70% at 90% 0%, rgb(255 69 58 / 0.14), transparent 70%)",
        }}
      />
      <div className="relative">
        <p className={`text-sm font-semibold ${gold ? "text-gold" : "text-depleted"}`}>
          {gold ? "Player of the Week" : "Player of the Weak · Stamina depleted"}
        </p>
        {line ? (
          <>
            <div className="mt-5 flex items-center gap-4">
              <PlayerAvatar name={line.name} src={line.avatar} className="size-16 text-lg" />
              <div className="min-w-0">
                <p className="text-display truncate text-4xl">{line.name}</p>
                <p className="text-sm text-mute">{line.matches} matches</p>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/[0.08] pt-4 text-center">
              <Mini label="Avg rating" value={line.avgRating.toFixed(1)} />
              <Mini label="Goals" value={line.goals} />
              <Mini label="Assists" value={line.assists} />
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <WalkoutButton
                face={lineFace(line, gold ? "gold" : "weak", weekLabel(weekFromKey(weekKey)))}
                photo={line.avatar}
                title={gold ? "Player of the Week" : "Player of the Weak"}
                sub={weekLabel(weekFromKey(weekKey))}
                share={{ url: `/share/honors?kind=${kind}&week=${weekKey}`, filename: `revorfest-${kind}-${weekKey}.png` }}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition active:scale-95 ${gold ? "bg-gold text-[#2b1d03]" : "bg-depleted text-white"}`}
              >
                Watch the walkout
              </WalkoutButton>
              <ShareButton
                url={`/share/honors?kind=${kind}&week=${weekKey}`}
                filename={`revorfest-${kind}-${weekKey}.png`}
                title={gold ? "Revorfest Player of the Week" : "Revorfest Player of the Weak"}
                className={gold ? "bg-gold/15 text-gold" : "bg-depleted/15 text-depleted"}
              />
            </div>
          </>
        ) : (
          <p className="mt-4 text-sm text-mute">Nobody played {MIN_MATCHES}+ synced matches that week.</p>
        )}
      </div>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-mute">{label}</p>
    </div>
  );
}

function RaceTable({ table }: { table: WeeklyLine[] }) {
  if (table.length === 0) return <Empty>No synced matches this week yet.</Empty>;
  return (
    <div className="tile overflow-x-auto p-1">
      <table className="w-full min-w-[560px] text-sm">
        <thead className="text-left text-xs text-mute">
          <tr>
            <th className="px-4 py-3 font-medium">Player</th>
            <th className="px-2 py-3 text-right font-medium">MP</th>
            <th className="px-2 py-3 text-right font-medium">Rating</th>
            <th className="px-2 py-3 text-right font-medium">G</th>
            <th className="px-2 py-3 text-right font-medium">A</th>
            <th className="px-4 py-3 text-right font-medium">Score</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {table.map((l, i) => (
            <tr key={l.gamertag} className={l.matches < MIN_MATCHES ? "opacity-45" : ""}>
              <td className="px-4 py-3">
                <WhoLink who={{ name: l.name, slug: l.slug, avatar: l.avatar, number: l.number }} size="size-8 text-[11px]" />
              </td>
              <td className="px-2 py-3 text-right tabular-nums">{l.matches}</td>
              <td className="px-2 py-3 text-right tabular-nums">{l.avgRating.toFixed(1)}</td>
              <td className="px-2 py-3 text-right tabular-nums">{l.goals}</td>
              <td className="px-2 py-3 text-right tabular-nums">{l.assists}</td>
              <td className={`px-4 py-3 text-right font-semibold tabular-nums ${i === 0 && l.matches >= MIN_MATCHES ? "text-gold" : ""}`}>
                {l.score.toFixed(1)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Boards({ b }: { b: Awaited<ReturnType<typeof leaderboards>> }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-5">
      <Board title="Top Scorer" unit="goals" rows={b.goals} value={(m) => m.goals} />
      <Board title="Top Assist" unit="assists" rows={b.assists} value={(m) => m.assists} />
      <Board title="Brick wall" unit="clean sheets" rows={b.cleanSheets} value={(m) => m.cleanSheets} />
      <Board title="MVP" unit="avg rating" rows={b.mvp} value={(m) => m.ratingAve} decimals={1} />
      <Board title="Match played" unit="matches" rows={b.played} value={(m) => m.gamesPlayed} />
    </div>
  );
}

function Board({
  title,
  unit,
  rows,
  value,
  decimals = 0,
}: {
  title: string;
  unit: string;
  rows: BoardEntry[];
  value: (m: BoardEntry) => number;
  decimals?: number;
}) {
  return (
    <div className="tile p-5">
      <p className="eyebrow">{title}</p>
      <p className="text-xs text-mute">{unit}</p>
      <ol className="mt-4 space-y-3">
        {rows.length === 0 && <li className="text-sm text-mute">—</li>}
        {rows.map((m, i) => (
          <li key={m.name} className="flex items-center gap-3">
            <span className={`w-4 text-sm font-semibold tabular-nums ${i === 0 ? "text-accent" : "text-mute"}`}>{i + 1}</span>
            <div className="min-w-0 flex-1">
              <WhoLink who={m.who} size="size-8 text-[11px]" />
            </div>
            <span className={`font-semibold tabular-nums ${i === 0 ? "text-accent" : ""}`}>{value(m).toFixed(decimals)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
