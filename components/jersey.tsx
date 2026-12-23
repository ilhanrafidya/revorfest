import { KITS, type Kit } from "@/lib/kits";

export function Jersey({ kit, className = "" }: { kit: Kit; className?: string }) {
  return (
    <img
      src={`/jersey/${kit}-shot.webp`}
      alt={`${KITS[kit].label} kit`}
      draggable={false}
      className={`select-none object-contain ${className}`}
    />
  );
}
