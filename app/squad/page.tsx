import type { Metadata } from "next";
import Link from "next/link";
import { Reveal } from "@/components/motion-primitives";
import { PlayerAvatar } from "@/components/player-avatar";
import { avatarUrl, listPlayers } from "@/lib/players";
import { currentPlayer } from "@/lib/session";
import { allAwards } from "@/lib/awards";
import { AwardIcon } from "@/components/player-card";
import { honorsFor, weekStart } from "@/lib/honors";
import { winners } from "@/lib/clips";


export const metadata: Metadata = { title: "Squad" };

// admins show as Captain — the admin powers are an implementation detail, not a squad title
const ROLE_LABEL = { admin: "Captain", captain: "Captain", player: null } as const;

export default async function SquadPage() {
  const lastWeek = new Date(weekStart().getTime() - 7 * 86400000);
  const [players, me, awards, honors, gotw, notw] = await Promise.all([
    listPlayers(),
    currentPlayer(),
    allAwards(),
    honorsFor(lastWeek).catch(() => null),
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
  const latestSeason = Math.max(0, ...[...awards.values()].flatMap((a) => a.season.map((s) => s.n)));
  const champion = [...awards.entries()].find(([, a]) => a.season.some((s) => s.kind === "pots" && s.n === latestSeason));
  const championId = champion?.[0] ?? null;
  const championLabel = champion?.[1].season.find((s) => s.kind === "pots" && s.n === latestSeason)?.season.replace(/^Season\s*/i, "S") ?? null;
  // last week's Player of the Week wears a gold number for the week, the Player of the Weak a red one
  const potwId = honors?.potw?.playerId ?? null;
  const weakId = honors?.wpotw?.playerId ?? null;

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
            const a = awards.get(p.id);
            const tone = p.id === potwId ? "gold" : p.id === weakId ? "weak" : null;
            const champ = p.id === championId;
            const seasonCount = (k: "pots" | "boot" | "assist") => a?.season.filter((s) => s.kind === k).length ?? 0;
            return (
            <Reveal key={p.id} delay={Math.min(i * 0.04, 0.4)}>
              <Link
                href={`/squad/${p.slug}`}
                className={`tile group block h-full p-4 transition hover:border-white/20 active:scale-[0.98] md:p-5 ${
                  champ
                    ? "!border-[#A78BFA]/55 bg-[radial-gradient(120%_70%_at_100%_0%,rgba(139,92,246,0.16),transparent_60%)] shadow-[0_0_0_1px_rgba(167,139,250,0.12),0_0_32px_rgba(139,92,246,0.25)]"
                    : me?.id === p.id
                      ? "ring-1 ring-accent/40"
                      : ""
                }`}
              >
                <span
                  aria-hidden
                  className={`text-display pointer-events-none absolute -right-2 -top-3 text-[6.5rem] transition md:text-[8rem] ${
                    champ
                      ? "bg-gradient-to-b from-[#C4B5FD]/55 via-[#7C3AED]/15 to-transparent bg-clip-text text-transparent"
                      : tone === "gold"
                      ? "bg-gradient-to-b from-[#F7E2B0]/45 via-[#DDB168]/25 to-transparent bg-clip-text text-transparent"
                      : tone === "weak"
                        ? "text-depleted/[0.16]"
                        : "text-white/[0.05] group-hover:text-accent/15"
                  }`}
                >
                  {p.jersey_number}
                </span>
                <div className="relative flex h-full flex-col gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <PlayerAvatar name={p.display_name} src={avatarUrl(p)} className={`size-16 text-lg md:size-20 ${champ ? "ring-2 ring-[#A78BFA]/60" : ""}`} />
                  </div>
                  <div className="mt-auto">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span
                        title={tone === "gold" ? `Player of the Week · ${honors?.label}` : tone === "weak" ? `Player of the Weak · ${honors?.label}` : undefined}
                        className={`text-sm font-bold tabular-nums ${
                          tone === "gold" ? "bg-gradient-to-b from-[#FFF1C9] to-[#C9973F] bg-clip-text text-transparent" : tone === "weak" ? "text-depleted" : "text-accent"
                        }`}
                      >
                        #{p.jersey_number}
                      </span>
                      {champ && championLabel && (
                        <span className="whitespace-nowrap rounded-full bg-gradient-to-r from-[#C4B5FD] to-[#8B5CF6] px-2 py-0.5 text-[10px] font-semibold leading-4 text-[#1a0b3d]">{championLabel} Champion</span>
                      )}
                    </p>
                    <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-lg font-semibold tracking-tight">
                      <span className="truncate">{p.display_name}</span>
                      {ROLE_LABEL[p.role] && (
                        // armband-style "C", like the captain marker in-game
                        <span
                          title={ROLE_LABEL[p.role] ?? undefined}
                          aria-label={ROLE_LABEL[p.role] ?? undefined}
                          className="grid size-[18px] shrink-0 place-items-center rounded-[5px] bg-gold text-[11px] font-extrabold leading-none text-[#2b1d03]"
                        >
                          C
                        </span>
                      )}
                    </p>
                    <p className="mt-1 truncate text-xs text-mute">
                      {[p.primary_position, ...p.secondary_positions].join(" · ")}
                    </p>
                    {((a && (a.potw > 0 || a.weak > 0 || a.season.length > 0)) || goals.has(p.slug) || assists.has(p.slug) || nyunda.has(p.slug)) && (
                      <p className="mt-2 flex flex-wrap gap-1">
                        {seasonCount("pots") > 0 && (
                          <span title="Player of the Season" className="flex items-center gap-0.5 rounded-full bg-gradient-to-r from-[#C4B5FD] to-[#8B5CF6] px-1.5 py-0.5 text-[10px] font-semibold text-[#1a0b3d]">
                            <AwardIcon kind="crown" className="size-3" />
                            {seasonCount("pots")}
                          </span>
                        )}
                        {seasonCount("boot") > 0 && (
                          <span title="Golden Boot" className="flex items-center gap-0.5 rounded-full bg-[#A78BFA]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#C4B5FD]">
                            <AwardIcon kind="cleat" className="size-3" />
                            {seasonCount("boot")}
                          </span>
                        )}
                        {seasonCount("assist") > 0 && (
                          <span title="Playmaker" className="flex items-center gap-0.5 rounded-full bg-[#A78BFA]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#C4B5FD]">
                            <AwardIcon kind="assist" className="size-3" />
                            {seasonCount("assist")}
                          </span>
                        )}
                        {a && a.potw > 0 && (
                          <span title="Player of the Week" className="flex items-center gap-0.5 rounded-full bg-gold/15 px-1.5 py-0.5 text-[10px] font-semibold text-gold">
                            <AwardIcon kind="trophy" className="size-3" />
                            {a.potw}
                          </span>
                        )}
                        {goals.has(p.slug) && (
                          <span title="Goal of the Week" className="flex items-center gap-0.5 rounded-full bg-win/15 px-1.5 py-0.5 text-[10px] font-semibold text-win">
                            <AwardIcon kind="ball" className="size-3" />
                            {goals.get(p.slug)}
                          </span>
                        )}
                        {assists.has(p.slug) && (
                          <span title="Assist of the Week" className="flex items-center gap-0.5 rounded-full bg-[#8AB4FF]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#8AB4FF]">
                            <AwardIcon kind="pass" className="size-3" />
                            {assists.get(p.slug)}
                          </span>
                        )}
                        {a && a.weak > 0 && (
                          <span title="Player of the Weak" className="flex items-center gap-0.5 rounded-full bg-depleted/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#FF6B61]">
                            <AwardIcon kind="sad" className="size-3" />
                            {a.weak}
                          </span>
                        )}
                        {nyunda.has(p.slug) && (
                          <span title="Nyunda of the Week" className="flex items-center gap-0.5 rounded-full bg-depleted/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#FF6B61]">
                            <AwardIcon kind="banana" className="size-3" />
                            {nyunda.get(p.slug)}
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                </div>
              </Link>
            </Reveal>
            );
          })}
        </div>
      )}
    </section>
  );
}
