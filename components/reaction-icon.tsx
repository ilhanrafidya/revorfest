import type { ReactionKey } from "@/lib/reactions";

/** Full-colour reaction glyphs drawn in-house (emoji-like, but consistent across iOS / Android / desktop). */
export function ReactionIcon({ kind, className = "size-6" }: { kind: ReactionKey | string; className?: string }) {
  const id = `rx-${kind}`;
  switch (kind) {
    case "fire":
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden>
          <defs>
            <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
              <stop offset="0" stopColor="#FF2D2D" />
              <stop offset="0.55" stopColor="#FF7A1A" />
              <stop offset="1" stopColor="#FFC53D" />
            </linearGradient>
          </defs>
          <path d="M16 2c1 4.5-3.2 6.6-3.2 10.4 0 1.7 1.3 3 3 3 2 0 3.1-1.7 2.6-4 3.8 1.8 6.6 5.6 6.6 9.6C25 26 21 30 16 30S7 26 7 21.2C7 13.4 14.2 10 16 2z" fill={`url(#${id})`} />
          <path d="M16 30c-2.8 0-5-2.1-5-4.8 0-3.4 3.2-4.6 4.2-7.7 2.6 1.8 5.8 4.5 5.8 7.7 0 2.7-2.2 4.8-5 4.8z" fill="#FFE58A" />
        </svg>
      );
    case "wow":
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden>
          <defs>
            <radialGradient id={id} cx="0.38" cy="0.3" r="0.8">
              <stop offset="0" stopColor="#FFE680" />
              <stop offset="1" stopColor="#FFB020" />
            </radialGradient>
          </defs>
          <circle cx="16" cy="16" r="14" fill={`url(#${id})`} />
          <ellipse cx="11" cy="12.5" rx="2" ry="2.8" fill="#3A2600" />
          <ellipse cx="21" cy="12.5" rx="2" ry="2.8" fill="#3A2600" />
          <path d="M9 7.6c1.2-1 2.6-1.3 3.8-1M23 7.6c-1.2-1-2.6-1.3-3.8-1" stroke="#7A4E00" strokeWidth="1.4" strokeLinecap="round" fill="none" />
          <ellipse cx="16" cy="22" rx="3.4" ry="4.2" fill="#3A2600" />
        </svg>
      );
    case "lol":
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden>
          <defs>
            <radialGradient id={id} cx="0.38" cy="0.3" r="0.8">
              <stop offset="0" stopColor="#FFF08A" />
              <stop offset="1" stopColor="#FFC21A" />
            </radialGradient>
          </defs>
          <circle cx="16" cy="16" r="14" fill={`url(#${id})`} />
          <path d="M8 11.5l4 2-4 2M24 11.5l-4 2 4 2" stroke="#3A2600" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M7.5 18.5h17a8.5 8.5 0 0 1-17 0z" fill="#3A2600" />
          <path d="M11 23.6a6.2 6.2 0 0 0 10 0c-1.4-1-3.1-1.5-5-1.5s-3.6.5-5 1.5z" fill="#FF5C5C" />
          <path d="M4.5 15.5c-.9 1.6-.9 3.2.4 4 1.2-.6 1.5-2.4-.4-4zM27.5 15.5c.9 1.6.9 3.2-.4 4-1.2-.6-1.5-2.4.4-4z" fill="#5AC8FA" />
        </svg>
      );
    case "skull":
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#FFFFFF" />
              <stop offset="1" stopColor="#B9B9C6" />
            </linearGradient>
          </defs>
          <path d="M16 3C9.4 3 5 7.6 5 13.4c0 3.6 1.7 6.4 4.3 8V26c0 1.1.9 2 2 2h9.4c1.1 0 2-.9 2-2v-4.6c2.6-1.6 4.3-4.4 4.3-8C27 7.6 22.6 3 16 3z" fill={`url(#${id})`} />
          <circle cx="11.4" cy="14" r="3.2" fill="#1C1C22" />
          <circle cx="20.6" cy="14" r="3.2" fill="#1C1C22" />
          <path d="M16 17.5l-1.6 3h3.2z" fill="#1C1C22" />
          <path d="M13 28v-3M16 28v-3M19 28v-3" stroke="#8E8E9A" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case "clap":
    default:
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#FFE0A3" />
              <stop offset="1" stopColor="#E9A84A" />
            </linearGradient>
          </defs>
          <path d="M9.8 16.6 6 12.8a1.9 1.9 0 0 1 2.7-2.7l4.3 4.3M12 13.4 8.9 10.3a1.9 1.9 0 0 1 2.7-2.7l6 6M14.4 10.6l-.9-.9a1.9 1.9 0 0 1 2.7-2.7l7.1 7.1c3.5 3.5 3.5 9.2 0 12.7s-9.2 3.5-12.7 0L5.8 21.9a1.9 1.9 0 0 1 2.7-2.7l3 3" fill={`url(#${id})`} stroke="#9A5B12" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20.5 3.2 21.4 1M25 5.8l1.8-1.4M26.6 10.2H29" stroke="#FFC53D" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
}
