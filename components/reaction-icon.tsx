import { REACTIONS } from "@/lib/reactions";

/** Native emoji in a fixed square so it lines up like an icon. */
export function ReactionIcon({ kind, size = 20, className = "" }: { kind: string; size?: number; className?: string }) {
  const r = REACTIONS.find((x) => x.key === kind);
  return (
    <span aria-hidden className={`inline-grid shrink-0 place-items-center leading-none ${className}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.9) }}>
      {r?.emoji ?? "👍"}
    </span>
  );
}
