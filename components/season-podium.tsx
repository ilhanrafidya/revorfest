import { PlayerAvatar } from "./player-avatar";

export type PodiumRow = { name: string; avatar: string | null; value: string; gap: string | null };

const LOOK = {
  pots: { bar: "bg-[linear-gradient(180deg,#8b5cf6,rgb(139_92_246/0.12))]", ring: "ring-violet-hi/70", ink: "text-white" },
  boot: { bar: "bg-[linear-gradient(180deg,#1a150a,#0b0a07)] shadow-[inset_0_2px_0_#f0b548]", ring: "ring-boot/80", ink: "text-boot" },
  play: { bar: "bg-[linear-gradient(180deg,#17a583,rgb(23_165_131/0.12))]", ring: "ring-play/70", ink: "text-white" },
};

/** Top three of a season award, standing where they would if it ended today. */
export function SeasonPodium({ title, unit, rows, empty, look }: { look: keyof typeof LOOK; title: string; unit: string; rows: PodiumRow[]; empty: string }) {
  const [first, second, third] = rows;
  const steps = [
    { r: second, h: 74, place: 2 },
    { r: first, h: 118, place: 1 },
    { r: third, h: 48, place: 3 },
  ];
  return (
    <div className="tile flex flex-col px-4 pt-5 md:px-5">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <p className="font-semibold tracking-tight">{title}</p>
        <p className="text-xs text-mute">{unit}</p>
      </div>
      {!first ? (
        <p className="grid h-[220px] place-items-center text-sm text-mute">{empty}</p>
      ) : (
        <ol className="mt-5 flex items-end gap-1.5">
          {steps.map(({ r, h, place }) => (
            <li key={place} className={`flex min-w-0 flex-1 flex-col items-center ${place === 1 ? "order-2" : place === 2 ? "order-1" : "order-3"}`}>
              {r && (
                <>
                  <PlayerAvatar name={r.name} src={r.avatar} className={place === 1 ? `size-16 text-lg ring-2 ${LOOK[look].ring}` : "size-11 text-sm"} />
                  <span className={`mt-2 w-full truncate text-center font-semibold ${place === 1 ? "text-[15px]" : "text-[13px] text-white/75"}`}>{r.name}</span>
                </>
              )}
              <span
                style={{ height: h }}
                className={`mt-2 flex w-full flex-col items-center rounded-t-[14px] pt-3 ${place === 1 ? LOOK[look].bar : "bg-[linear-gradient(180deg,rgb(255_255_255/0.13),rgb(255_255_255/0.02))]"} ${r ? "" : "opacity-40"}`}
              >
                <span className={`text-display tabular-nums ${place === 1 ? `text-4xl ${LOOK[look].ink}` : "text-xl text-white/85"}`}>{r?.value ?? "–"}</span>
                {r?.gap && place !== 1 && <span className="mt-1 text-[11px] tabular-nums text-mute">−{r.gap}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
