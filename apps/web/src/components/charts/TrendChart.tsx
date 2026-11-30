import { ChartEmpty } from "./ChartCard";

export type TrendPoint = {
  key: string;
  label: string;
  value: number;
};

export function TrendChart({ points, label }: { points: TrendPoint[]; label: string }) {
  if (points.length === 0) return <ChartEmpty />;

  const width = 320;
  const height = 120;
  const padX = 14;
  const padY = 14;
  const max = Math.max(1, ...points.map((p) => p.value));
  const step = points.length > 1 ? (width - padX * 2) / (points.length - 1) : 0;
  const coords = points.map((p, i) => ({
    ...p,
    x: padX + step * i,
    y: height - padY - (p.value / max) * (height - padY * 2),
  }));
  const path = coords.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const description = points.map((p) => `${p.label} ${p.value}`).join(", ");

  return (
    <div className="chart-trend">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${label}: ${description}`} tabIndex={0}>
        <title>{label}</title>
        {[0.25, 0.5, 0.75].map((ratio) => (
          <line
            key={ratio}
            x1={padX}
            x2={width - padX}
            y1={padY + ratio * (height - padY * 2)}
            y2={padY + ratio * (height - padY * 2)}
            className="chart-grid-line"
          />
        ))}
        <path d={path} className="chart-trend-line" fill="none" />
        {coords.map((p) => (
          <circle key={p.key} cx={p.x} cy={p.y} r="3" className="chart-trend-dot">
            <title>{`${p.label}: ${p.value}`}</title>
          </circle>
        ))}
      </svg>
      <div className="chart-trend-labels" aria-hidden="true">
        {points.map((p) => (
          <span key={p.key}>{p.label}</span>
        ))}
      </div>
      <span className="chart-sr-only">{`${label}: ${description}`}</span>
    </div>
  );
}
