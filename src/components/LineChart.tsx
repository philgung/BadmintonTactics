interface Props {
  /** Valeurs dans l'ordre chronologique. */
  values: (number | null)[];
  labels: string[];
  /** Ligne horizontale facultative (objectif). */
  target?: number;
  unit?: string;
}

const W = 300;
const H = 130;
const PAD = { l: 30, r: 10, t: 12, b: 22 };

/** Courbe simple en SVG, sans dépendance. */
export function LineChart({ values, labels, target, unit = '' }: Props) {
  const nums = values.filter((v): v is number => v !== null);
  if (nums.length < 2) {
    return <p className="muted small">Il faut au moins 2 matchs pour tracer une courbe.</p>;
  }
  const all = target !== undefined ? [...nums, target] : nums;
  const min = Math.min(0, ...all);
  const max = Math.max(...all) || 1;
  const x = (i: number) => PAD.l + (i * (W - PAD.l - PAD.r)) / Math.max(1, values.length - 1);
  const y = (v: number) => PAD.t + (1 - (v - min) / (max - min || 1)) * (H - PAD.t - PAD.b);

  const pts = values.map((v, i) => (v === null ? null : { x: x(i), y: y(v), v }));
  const path = pts
    .filter((p): p is { x: number; y: number; v: number } => p !== null)
    .map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img">
      <line x1={PAD.l} x2={W - PAD.r} y1={y(min)} y2={y(min)} className="axis" />
      <text x={PAD.l - 4} y={y(max) + 4} textAnchor="end" className="tick">{Math.round(max)}</text>
      <text x={PAD.l - 4} y={y(min) + 4} textAnchor="end" className="tick">{Math.round(min)}</text>
      {target !== undefined && (
        <>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(target)} y2={y(target)} className="target" />
          <text x={W - PAD.r} y={y(target) - 3} textAnchor="end" className="tick">objectif {target}</text>
        </>
      )}
      <path d={path} className="line" />
      {pts.map(
        (p, i) =>
          p && (
            <g key={i}>
              <circle cx={p.x} cy={p.y} r={3.5} className="dot" />
              <text x={p.x} y={p.y - 7} textAnchor="middle" className="val">{p.v}{unit}</text>
              <text x={p.x} y={H - 6} textAnchor="middle" className="tick">{labels[i]}</text>
            </g>
          ),
      )}
    </svg>
  );
}
