"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { removeClip, setClipAssist, unvoteClip, voteClip } from "@/app/actions/showdown";
import { PROVIDER_LABEL, embedUrl, thumbUrl } from "@/lib/clip-url";
import { PlayFilled } from "./icons";
import { ReactionIcon } from "./reaction-icon";
import { REACTIONS, reactionColor } from "@/lib/reactions";
import { AnimatePresence, m } from "motion/react";
import { PlayerAvatar } from "./player-avatar";

export type ClipCardData = {
  id: string;
  provider: string;
  embedId: string;
  url: string;
  caption: string | null;
  submitter: { id: string; name: string; slug: string; avatar: string | null };
  featuring: { id?: string; name: string; slug: string } | null;
  assist?: { name: string; slug: string } | null;
  votes: number | null;
  myVote: boolean;
  myReaction?: string | null;
  reactions?: Record<string, number> | null;
};

/** Lightweight facade: shows a thumbnail and only loads the heavy embed on tap. */
export function ClipPlayer({ provider, embedId, url, tone = "gotw" }: { provider: string; embedId: string; url?: string; tone?: "gotw" | "notw" }) {
  const [playing, setPlaying] = useState(false);
  const thumb = thumbUrl(provider, embedId);
  const tall = provider === "tiktok";
  return (
    <div className={`relative w-full overflow-hidden rounded-2xl bg-black ${tall ? "aspect-[9/16] max-h-[560px]" : "aspect-video"}`}>
      {provider === "upload" && !url ? (
        <div className="absolute inset-0 grid place-items-center">
          {thumb && <img src={thumb} alt="" className="absolute inset-0 size-full object-cover opacity-50" />}
          <span className="relative rounded-full bg-black/70 px-3 py-1.5 text-xs font-semibold text-mute">Video archived after the season</span>
        </div>
      ) : playing && provider === "upload" && url ? (
        <video src={url} poster={thumb ?? undefined} className="fade-up-in absolute inset-0 size-full object-contain" autoPlay playsInline controls />
      ) : playing ? (
        <iframe
          src={embedUrl(provider, embedId)}
          className="absolute inset-0 size-full"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          title="Clip"
        />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 grid place-items-center" aria-label="Play clip">
          {thumb ? (
            <img src={thumb} alt="" className="absolute inset-0 size-full object-cover opacity-80 transition group-hover:opacity-100" />
          ) : (
            <span
              className="absolute inset-0"
              style={{
                background:
                  tone === "gotw"
                    ? "radial-gradient(70% 90% at 70% 20%, color-mix(in oklab, var(--accent-2) 60%, transparent), transparent 70%), linear-gradient(160deg, #07072e, #000 70%)"
                    : "radial-gradient(70% 90% at 70% 20%, rgb(255 69 58 / 0.35), transparent 70%), linear-gradient(160deg, #1a0606, #000 70%)",
              }}
            />
          )}
          <span className="glass hairline relative grid size-16 place-items-center rounded-full transition group-hover:scale-110 group-active:scale-95">
            <PlayFilled className="size-7" />
          </span>
          <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold">{PROVIDER_LABEL[provider] ?? provider}</span>
        </button>
      )}
    </div>
  );
}

export function ClipCard({
  clip,
  category,
  meId,
  isAdmin,
  votingOpen,
  removable = false,
  players,
}: {
  clip: ClipCardData;
  category: "gotw" | "notw";
  meId: string | null;
  isAdmin: boolean;
  votingOpen: boolean;
  removable?: boolean;
  players?: { id: string; name: string; number: number }[];
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [picking, setPicking] = useState(false);
  const own = meId === clip.submitter.id;
  const starring = meId != null && meId === (clip.featuring?.id ?? clip.submitter.id);
  const accent = category === "gotw" ? "bg-accent text-on-accent" : "bg-depleted text-white";

  return (
    <div className={`tile p-3 ${clip.myVote ? (category === "gotw" ? "ring-2 ring-accent/60" : "ring-2 ring-depleted/60") : ""}`}>
      <ClipPlayer provider={clip.provider} embedId={clip.embedId} url={clip.url} tone={category} />
      <div className="px-2 pb-1 pt-4">
        {clip.caption && <p className="text-lg font-semibold leading-snug tracking-tight">“{clip.caption}”</p>}
        <div className="mt-3 flex items-center gap-2 text-sm text-mute">
          <PlayerAvatar name={clip.submitter.name} src={clip.submitter.avatar} className="size-6 text-[9px]" />
          <span>
            by{" "}
            <Link href={`/squad/${clip.submitter.slug}`} className="text-chalk hover:text-accent">
              {clip.submitter.name}
            </Link>
            {clip.featuring && category === "notw" && (
              <>
                {" "}
                · dedicated to{" "}
                <Link href={`/squad/${clip.featuring.slug}`} className="text-chalk hover:text-accent">
                  {clip.featuring.name}
                </Link>
              </>
            )}
          </span>
        </div>
        {category === "gotw" && clip.featuring && (
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <Link href={`/squad/${clip.featuring.slug}`} className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1.5 font-semibold text-accent">
              <span className="text-[10px] uppercase tracking-[0.14em] opacity-70">Goal</span>
              {clip.featuring.name}
            </Link>
            {clip.assist ? (
              <Link href={`/squad/${clip.assist.slug}`} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 font-semibold text-chalk">
                <span className="text-[10px] uppercase tracking-[0.14em] text-mute">Assist</span>
                {clip.assist.name}
              </Link>
            ) : (
              <span className="inline-flex items-center rounded-full bg-white/[0.04] px-3 py-1.5 font-semibold text-mute">Solo</span>
            )}
            {(own || isAdmin) && players && (
              <select
                aria-label="Change assist"
                disabled={pending}
                value=""
                onChange={(e) => {
                  const v = e.target.value;
                  startTransition(async () => {
                    const res = await setClipAssist(clip.id, v === "none" ? "" : v);
                    setError(res.ok ? null : res.error);
                  });
                }}
                className="rounded-full bg-transparent px-2 py-1.5 font-semibold text-accent"
              >
                <option value="" disabled>
                  {clip.assist ? "Edit assist" : "+ Add assist"}
                </option>
                <option value="none">No assist / solo</option>
                {players
                  .filter((p) => p.name !== clip.featuring?.name)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.number} {p.name}
                    </option>
                  ))}
              </select>
            )}
          </div>
        )}
        <div className="relative mt-4 flex items-center gap-2">
          <AnimatePresence>
            {picking && votingOpen && (
              <m.div
                key="picker"
                initial={{ opacity: 0, y: 10, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: "bottom left", willChange: "transform, opacity" }}
                className="glass hairline absolute bottom-full left-0 z-20 mb-2 flex items-center gap-1 rounded-full p-1.5 shadow-2xl shadow-black/60"
              >
                {REACTIONS.map((r, i) => {
                  const mine = clip.myVote && clip.myReaction === r.key;
                  return (
                    <m.button
                      key={r.key}
                      type="button"
                      aria-label={r.label}
                      title={r.label}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.03 + i * 0.03, duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      whileHover={{ scale: 1.18, y: -3 }}
                      whileTap={{ scale: 0.85 }}
                      onClick={() => {
                        setPicking(false);
                        startTransition(async () => {
                          const res = await voteClip(clip.id, r.key);
                          setError(res.ok ? null : res.error);
                        });
                      }}
                      className="grid size-10 place-items-center rounded-full"
                      style={{ background: mine ? `${r.color}40` : "transparent", boxShadow: mine ? `0 0 0 2px ${r.color}` : "none", willChange: "transform" }}
                    >
                      <ReactionIcon kind={r.key} size={24} />
                    </m.button>
                  );
                })}
                <span className="mx-1 h-6 w-px bg-white/15" />
                <button
                  type="button"
                  onClick={() => {
                    setPicking(false);
                    startTransition(async () => {
                      const res = clip.myVote ? await unvoteClip(clip.id) : await voteClip(clip.id, null);
                      setError(res.ok ? null : res.error);
                    });
                  }}
                  className={`whitespace-nowrap rounded-full px-2.5 py-2 text-[11px] font-semibold transition active:scale-95 ${clip.myVote ? "text-depleted" : "text-mute hover:text-chalk"}`}
                >
                  {clip.myVote ? "Cancel" : "Just vote"}
                </button>
              </m.div>
            )}
          </AnimatePresence>
          {votingOpen && meId && !starring && (
            <button
              type="button"
              disabled={pending}
              onClick={() => setPicking((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition active:scale-95 ${clip.myVote ? accent : "bg-white/[0.08] hover:bg-white/[0.14]"}`}
            >
              {clip.myVote && clip.myReaction && <ReactionIcon kind={clip.myReaction} size={18} className="-ml-1" />}
              {pending ? "Saving…" : clip.myVote ? "Your vote" : picking ? "Pick a reaction" : "Vote"}
            </button>
          )}
          {votingOpen && clip.myVote && !pending && !picking && <span className="text-xs text-mute">Tap to change</span>}
          {votingOpen && starring ? (
            <span className="text-xs text-mute">{category === "gotw" ? "Your goal — can't vote" : "Your nyunda — can't vote"}</span>
          ) : (
            own && <span className="text-xs text-mute">Uploaded by you</span>
          )}
          {clip.votes != null && <span className="text-sm font-semibold tabular-nums">{clip.votes} vote{clip.votes === 1 ? "" : "s"}</span>}
          {(isAdmin || (own && removable)) && (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (!confirm) {
                  setConfirm(true);
                  setTimeout(() => setConfirm(false), 4000);
                  return;
                }
                startTransition(async () => void (await removeClip(clip.id)));
              }}
              className={`ml-auto text-xs transition ${confirm ? "rounded-full bg-depleted px-3 py-1.5 font-semibold text-white" : "text-mute hover:text-depleted"}`}
            >
              {pending ? "Removing…" : confirm ? (clip.votes || votingOpen ? "Tap again — votes are lost too" : "Tap again to delete") : "Remove"}
            </button>
          )}
        </div>
        {clip.reactions && Object.keys(clip.reactions).length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {REACTIONS.filter((r) => clip.reactions?.[r.key]).map((r) => (
              <span key={r.key} className="inline-flex items-center gap-1.5 rounded-full py-1 pl-1.5 pr-2.5 text-xs font-semibold tabular-nums" title={r.label} style={{ background: `${reactionColor(r.key)}1f`, color: reactionColor(r.key) }}>
                <ReactionIcon kind={r.key} size={16} />
                {clip.reactions?.[r.key]}
              </span>
            ))}
          </div>
        )}
        {error && <p className="mt-2 text-xs text-depleted">{error}</p>}
      </div>
    </div>
  );
}
