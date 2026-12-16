type Pt = { at: Date; sys: number; dia: number };

/** Простий графік тиску за останні візити (SVG, без бібліотек). */
export default function BpChart({ points, target }: { points: Pt[]; target?: { sys: number; dia: number } | null }) {
  if (points.length < 2) return <p className="note">Графік з&apos;явиться після двох візитів з вимірюванням тиску.</p>;
  const W = 460, H = 230, L = 34, R = 10, T = 12, B = 28;
  const vals = points.flatMap((p) => [p.sys, p.dia]).concat(target ? [target.sys, target.dia] : []);
  const lo = Math.floor((Math.min(...vals) - 10) / 10) * 10, hi = Math.ceil((Math.max(...vals) + 10) / 10) * 10;
  const x = (i: number) => L + (i * (W - L - R)) / (points.length - 1);
  const y = (v: number) => T + ((hi - v) * (H - T - B)) / (hi - lo);
  const line = (k: "sys" | "dia") => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(" ");
  const ticks: number[] = [];
  for (let v = lo; v <= hi; v += 20) ticks.push(v);
  const fmt = new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", day: "numeric", month: "numeric" });
  return (
    <figure className="chart" style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Динаміка артеріального тиску">
        {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#dde3ee" /><text x={L - 6} y={y(v) + 4} fontSize="13" textAnchor="end" fill="#53607a">{v}</text></g>)}
        {target && <line x1={L} x2={W - R} y1={y(target.sys)} y2={y(target.sys)} stroke="#1d8a4e" strokeDasharray="5 4" />}
        <path d={line("sys")} fill="none" stroke="#1f5fd1" strokeWidth="2.5" />
        <path d={line("dia")} fill="none" stroke="#7aa2e8" strokeWidth="2.5" />
        {points.map((p, i) => <g key={i}>
          <circle cx={x(i)} cy={y(p.sys)} r="3.5" fill="#1f5fd1"><title>{`${fmt.format(p.at)}: ${p.sys}/${p.dia}`}</title></circle>
          <circle cx={x(i)} cy={y(p.dia)} r="3.5" fill="#7aa2e8" />
          {(points.length <= 8 || i % 2 === 0 || i === points.length - 1) && <text x={x(i)} y={H - 8} fontSize="13" textAnchor="middle" fill="#53607a">{fmt.format(p.at)}</text>}
        </g>)}
      </svg>
      <figcaption className="note">Синя лінія — верхній тиск, блакитна — нижній{target ? `, пунктир — ціль лікаря (до ${target.sys})` : ""}.</figcaption>
    </figure>
  );
}
