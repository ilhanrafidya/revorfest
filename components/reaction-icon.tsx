import type { ReactionKey } from "@/lib/reactions";

/** Line icons for vote reactions (no emoji — matches the rest of the UI). */
export function ReactionIcon({ kind, className = "size-5" }: { kind: ReactionKey | string; className?: string }) {
  const p = { viewBox: "0 0 24 24", className, fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (kind) {
    case "fire":
      return (
        <svg {...p}>
          <path d="M12 3c.5 3-2 4.5-2 7a2 2 0 0 0 4 0c0-.8-.3-1.4-.6-2 2.4 1 4.6 3.4 4.6 6.4A6 6 0 0 1 12 21a6 6 0 0 1-6-6.6C6.4 9.6 10.8 7.6 12 3z" />
        </svg>
      );
    case "wow":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9 9.5h.01M15 9.5h.01" strokeWidth="2.6" />
          <circle cx="12" cy="15.5" r="1.8" />
        </svg>
      );
    case "lol":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="9" />
          <path d="M8 9.5l2 1-2 1M16 9.5l-2 1 2 1" />
          <path d="M7.5 14h9a4.5 4.5 0 0 1-9 0z" />
        </svg>
      );
    case "skull":
      return (
        <svg {...p}>
          <path d="M12 3a7.5 7.5 0 0 0-4.5 13.5V20h9v-3.5A7.5 7.5 0 0 0 12 3z" />
          <circle cx="9.3" cy="11" r="1.6" fill="currentColor" />
          <circle cx="14.7" cy="11" r="1.6" fill="currentColor" />
          <path d="M10.5 20v-2M13.5 20v-2" />
        </svg>
      );
    case "clap":
    default:
      return (
        <svg {...p}>
          <path d="M8.5 12.5 6 10a1.4 1.4 0 0 1 2-2l3 3M10 9 8 7a1.4 1.4 0 0 1 2-2l4.5 4.5M12 7l-.6-.6a1.4 1.4 0 0 1 2-2L18 9c2.5 2.5 2.5 6.5 0 9s-6.5 2.5-9 0l-3.5-3.5a1.4 1.4 0 0 1 2-2L9 14" />
          <path d="M16 2.5 17 1M19.5 4.5 21 3.5M20.5 8H22" />
        </svg>
      );
  }
}
