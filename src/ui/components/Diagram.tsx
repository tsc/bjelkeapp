import { formatNumber } from '../../core/units';

type Props = {
  title: string;
  x: number[]; // mm
  values: number[]; // visningsenhet
  unit: string;
  /** Tegn positive verdier nedover (moment på strekksiden, nedbøyning). */
  positiveDown?: boolean;
  supports: number[]; // mm
};

const W = 600;
const H = 150;
const PAD = { l: 8, r: 8, t: 22, b: 22 };

export function Diagram({ title, x, values, unit, positiveDown, supports }: Props) {
  const L = x[x.length - 1] || 1;
  const maxAbs = Math.max(1e-12, ...values.map(Math.abs));
  const sx = (v: number) => PAD.l + (v / L) * (W - PAD.l - PAD.r);
  const mid = PAD.t + (H - PAD.t - PAD.b) / 2;
  const amp = (H - PAD.t - PAD.b) / 2;
  const sy = (v: number) => mid + ((positiveDown ? 1 : -1) * v * amp) / maxAbs;
  const path = x
    .map((xi, i) => `${i === 0 ? 'M' : 'L'}${sx(xi).toFixed(1)},${sy(values[i]).toFixed(1)}`)
    .join(' ');
  const area = `M${sx(x[0])},${mid} ${path.replace(/^M/, 'L')} L${sx(L)},${mid} Z`;
  let iMax = 0;
  let iMin = 0;
  values.forEach((v, i) => {
    if (v > values[iMax]) iMax = i;
    if (v < values[iMin]) iMin = i;
  });
  const labels = [iMax, iMin].filter(
    (i, k, arr) => Math.abs(values[i]) > maxAbs * 1e-3 && arr.indexOf(i) === k,
  );
  return (
    <figure className="diagram">
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        <path d={area} className="diagram-area" />
        <path d={path} className="diagram-line" />
        <line x1={sx(0)} x2={sx(L)} y1={mid} y2={mid} className="diagram-axis" />
        {supports.map((s) => (
          <path key={s} d={`M${sx(s)},${mid} l-6,10 h12 Z`} className="diagram-support" />
        ))}
        {labels.map((i) => {
          const y = sy(values[i]);
          const above = y < mid;
          const anchor = sx(x[i]) < 60 ? 'start' : sx(x[i]) > W - 60 ? 'end' : 'middle';
          return (
            <text
              key={i}
              x={sx(x[i])}
              y={above ? y - 5 : y + 14}
              textAnchor={anchor}
              className="diagram-label"
            >
              {formatNumber(values[i], 2)} {unit}
            </text>
          );
        })}
      </svg>
    </figure>
  );
}
