/** Rating over the last few matches (oldest → newest) with a Rising / Steady / Dipping read. Pure SVG, server-rendered. */
export function FormChart({ ratings }: { ratings: number[] }) {
  if (ratings.length < 3) return null;
  const W = 600;
  const H = 150;
  const pad = 14;
  const min = Math.min(...ratings, 5.5);
  const max = Math.max(...ratings, 9);
  const x = (i: number) => pad + (i * (W - pad * 2)) / (ratings.length - 1);
  const y = (v: number) => pad + ((max - v) * (H - pad * 2)) / (max - min || 1);
  const pts = ratings.map((v, i) => [x(i), y(v)] as const);
  const line = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1][0]} ${H} L${pts[0][0]} ${H} Z`;

  const avg = ratings.reduce((a, b) => a + b, 0) / ratings.length;
  const lastN = ratings.slice(-3);
  const recent = lastN.reduce((a, b) => a + b, 0) / lastN.length;
  const delta = recent - avg;
  const trend = delta >= 0.25 ? { k: "Rising", c: "#D7FF3A", cls: "text-win bg-win/15" } : delta <= -0.25 ? { k: "Dipping", c: "#FF453A", cls: "text-depleted bg-depleted/15" } : { k: "Steady", c: "#F5F5F7", cls: "text-chalk bg-white/10" };
  const [lx, ly] = pts[pts.length - 1];
  const avgY = y(avg);

  return (
    <div className="tile p-5 md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Form</p>
          <p className="mt-1 text-sm text-mute">Rating, last {ratings.length} matches</p>
        </div>
        <div className="text-right">
          <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${trend.cls}`}>{trend.k}</span>
          <p className="mt-1.5 text-xs text-mute tabular-nums">
            last 3: <span className="font-semibold text-chalk">{recent.toFixed(1)}</span> · avg {avg.toFixed(1)}
          </p>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 h-auto w-full overflow-visible" aria-label={`Form ${trend.k.toLowerCase()}, latest rating ${ratings[ratings.length - 1].toFixed(1)}`}>
        <defs>
          <linearGradient id="form-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={trend.c} stopOpacity="0.22" />
            <stop offset="1" stopColor={trend.c} stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={pad} x2={W - pad} y1={avgY} y2={avgY} stroke="rgba(255,255,255,0.18)" strokeDasharray="4 6" strokeWidth="1.5" />
        <path d={area} fill="url(#form-fill)" />
        <path d={line} fill="none" stroke={trend.c} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="spark-draw" />
        {pts.slice(0, -1).map(([px, py], i) => (
          <circle key={i} cx={px} cy={py} r="3.5" fill="#000" stroke={trend.c} strokeOpacity="0.6" strokeWidth="2" />
        ))}
        <circle cx={lx} cy={ly} r="11" fill={trend.c} opacity="0.2" />
        <circle cx={lx} cy={ly} r="6" fill={trend.c} />
      </svg>
      <div className="mt-2 flex justify-between text-[11px] text-mute">
        <span>Older</span>
        <span className="font-semibold text-chalk tabular-nums">Latest {ratings[ratings.length - 1].toFixed(1)}</span>
      </div>
    </div>
  );
}
