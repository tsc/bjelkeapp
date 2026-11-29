import type { BeamAnalysis, ComboResult } from '../../core/beam';
import { clipLoadSet } from '../../core/loads';
import type { LoadSet } from '../../core/analysis/solver';
import { formatNumber } from '../../core/units';

type Props = {
  a: BeamAnalysis;
  /** Med kombinasjon tegnes lastene med faktor og mønster; ellers karakteristisk. */
  combo?: ComboResult;
};

const W = 600;
const PAD_X = 14;
const ROW = 44;
const BAND = 12;
/** Plass til navnet på lasttilfellet før verdiene. */
const NAME_W = 230;

/** Tegning av bjelken med påsatte laster, ett lasttilfelle per rad. */
export function LoadDiagram({ a, combo }: Props) {
  const L = a.solver.length;
  const sx = (x: number) => PAD_X + (x / L) * (W - 2 * PAD_X);
  const total = a.supportsX[a.supportsX.length - 1];

  const rows = a.loadCases
    .map((lc) => {
      const f = combo ? (combo.combo.factors[lc.id] ?? 0) : 1;
      let set: LoadSet = a.loadSets[lc.id];
      if (combo && lc.category !== 'G' && combo.combo.pattern !== 'all') {
        const mid = a.supportsX[1];
        set =
          combo.combo.pattern === 'span1'
            ? clipLoadSet(set, 0, mid, true)
            : clipLoadSet(set, mid, total, false);
      }
      return { lc, f, set };
    })
    .filter((r) => r.f !== 0 && (r.set.lines.length > 0 || r.set.points.length > 0));

  // Én linje per linjelast, og én linje for punktlastene i hvert lasttilfelle.
  type Lane = {
    lc: (typeof rows)[number]['lc'];
    f: number;
    first: boolean;
    line?: LoadSet['lines'][number];
    points: LoadSet['points'];
  };
  const lanes: Lane[] = rows.flatMap(({ lc, f, set }) => {
    const out: Lane[] = set.lines.map((line) => ({ lc, f, first: false, line, points: [] }));
    if (set.points.length) out.push({ lc, f, first: false, points: set.points });
    out[0].first = true;
    return out;
  });

  const top = 4;
  const beamY = top + lanes.length * ROW + 6;
  const H = beamY + 62;

  return (
    <figure className="diagram load-diagram">
      <figcaption>{combo ? `Laster i ${combo.combo.label}` : 'Karakteristiske laster'}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Bjelke med påsatte laster">
        <defs>
          {(['perm', 'var'] as const).map((k) => (
            <marker
              key={k}
              id={`ld-head-${k}`}
              viewBox="0 0 10 10"
              refX="5"
              refY="10"
              markerWidth="6"
              markerHeight="6"
              orient="0"
            >
              <path d="M0,0 L10,0 L5,10 Z" className={`ld-head-${k}`} />
            </marker>
          ))}
        </defs>
        {lanes.map((lane, r) => {
          const { lc, f } = lane;
          const y0 = top + r * ROW;
          const kind = lc.category === 'G' ? 'perm' : 'var';
          const head = `url(#ld-head-${kind})`;
          const textY = y0 + 14;
          const yb = y0 + 34;
          /** Verdi midt over lastområdet, men ikke oppå navnet til venstre. */
          const valueX = (cx: number) => (lane.first && cx < NAME_W ? NAME_W : cx);
          const valueAnchor = (cx: number) =>
            lane.first && cx < NAME_W ? 'start' : cx > W - 60 ? 'end' : 'middle';
          return (
            <g key={r} className={`ld-${kind}`}>
              {lane.first && (
                <text x={PAD_X} y={textY} className="ld-name">
                  {lc.name ?? lc.id} ({lc.category}){combo ? ` × ${formatNumber(f, 3)}` : ''}
                </text>
              )}
              {lane.line &&
                (() => {
                  const l = lane.line;
                  const x1 = sx(l.x1);
                  const x2 = sx(l.x2);
                  const n = Math.max(2, Math.round((x2 - x1) / 30));
                  const cx = (x1 + x2) / 2;
                  return (
                    <g>
                      <rect
                        x={x1}
                        y={yb - BAND}
                        width={x2 - x1}
                        height={BAND}
                        className="ld-band"
                      />
                      {Array.from({ length: n + 1 }, (_, k) => {
                        const x = x1 + ((x2 - x1) * k) / n;
                        return (
                          <line
                            key={k}
                            x1={x}
                            x2={x}
                            y1={yb - BAND}
                            y2={yb + 6}
                            className="ld-arrow"
                            markerEnd={head}
                          />
                        );
                      })}
                      <text
                        x={valueX(cx)}
                        y={textY}
                        textAnchor={valueAnchor(cx)}
                        className="ld-label"
                      >
                        {formatNumber(l.q * f, 2)} kN/m
                      </text>
                    </g>
                  );
                })()}
              {lane.points.map((p, i) => {
                const x = sx(p.x);
                const anchor = x > W - 70 ? 'end' : 'start';
                return (
                  <g key={i}>
                    <line
                      x1={x}
                      x2={x}
                      y1={y0 + 4}
                      y2={yb + 6}
                      className="ld-arrow strong"
                      markerEnd={head}
                    />
                    <text
                      x={anchor === 'start' ? Math.max(x + 6, lane.first ? NAME_W : 0) : x - 6}
                      y={textY}
                      textAnchor={anchor}
                      className="ld-label"
                    >
                      {formatNumber((p.P * f) / 1000, 2)} kN
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}
        {/* Bjelke */}
        <rect x={sx(0)} y={beamY} width={sx(L) - sx(0)} height={8} className="ld-beam" />
        {a.supportsX.map((x, i) => (
          <path key={i} d={`M${sx(x)},${beamY + 8} l-8,13 h16 Z`} className="ld-support" />
        ))}
        {/* Spennmål */}
        {a.spans.map((Ls, i) => {
          const x1 = sx(a.supportsX[i]);
          const x2 = sx(a.supportsX[i + 1]);
          const y = beamY + 38;
          return (
            <g key={i} className="ld-dim">
              <line x1={x1} x2={x2} y1={y} y2={y} />
              <line x1={x1} x2={x1} y1={y - 5} y2={y + 5} />
              <line x1={x2} x2={x2} y1={y - 5} y2={y + 5} />
              <text x={(x1 + x2) / 2} y={y + 18} textAnchor="middle" className="ld-label">
                {a.spans.length > 1 ? `L${i + 1} = ` : 'L = '}
                {formatNumber(Ls / 1000, 3)} m
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
