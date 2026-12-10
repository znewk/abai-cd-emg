// Простой линейный график (SVG)
import { useState } from 'preact/hooks';
import { fmtNum } from './kit.jsx';

export function LineChart({ series, h = 220, w = 760, yMin, yMax, xFmt = (x) => x, xTicks = 6, unit = '', marks = [], bands = [], legend = true, pad = [16, 14, 30, 44], tipFmt, digits = 1 }) {
  const [hov, setHov] = useState(null);
  const all = series.flatMap((s) => s.data.map((p) => p.y)).filter((v) => v != null);
  let lo = yMin ?? Math.min(...all), hi = yMax ?? Math.max(...all);
  if (yMin == null) lo = lo - (hi - lo) * 0.15;
  if (yMax == null) hi = hi + (hi - lo) * 0.12;
  if (hi === lo) hi = lo + 1;
  const [pt, pr, pb, pl] = pad;
  const n = Math.max(...series.map((s) => s.data.length));
  const xs = series[0].data.map((p) => p.x);
  const X = (i) => pl + (i / Math.max(1, n - 1)) * (w - pl - pr);
  const Y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (h - pt - pb);
  const ticks = 4;
  const yt = Array.from({ length: ticks + 1 }, (_, i) => lo + ((hi - lo) * i) / ticks);
  const step = Math.max(1, Math.round((n - 1) / (xTicks - 1)));
  return (
    <div>
      {legend && (
        <div class="row wrap small mu" style={{ gap: 16, marginBottom: 6 }}>
          {series.map((s) => (
            <span class="row gap6"><svg width="22" height="8"><line x1="0" y1="4" x2="22" y2="4" stroke={s.color} stroke-width="2.5" stroke-dasharray={s.dash ? '4 3' : ''} /></svg>{s.name}</span>
          ))}
        </div>
      )}
      <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ display: 'block', cursor: 'crosshair' }}
        onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width) * w; const i = Math.round(((x - pl) / (w - pl - pr)) * (n - 1)); setHov(i >= 0 && i < n ? { i, px: (X(i) / w) * r.width, pw: r.width } : null); }}
        onMouseLeave={() => setHov(null)}>
        {bands.map((b) => <rect x={X(b.from)} y={pt} width={X(b.to) - X(b.from)} height={h - pt - pb} fill={b.color || 'var(--hover)'} />)}
        {bands.map((b) => b.label && <text x={X(b.from) + 6} y={pt + 13} font-size="11" fill="var(--mu)">{b.label}</text>)}
        {yt.map((v) => (
          <g>
            <line x1={pl} x2={w - pr} y1={Y(v)} y2={Y(v)} stroke="var(--line2)" />
            <text x={pl - 8} y={Y(v) + 4} font-size="11" fill="var(--mu)" text-anchor="end">{fmtNum(v, hi - lo < 10 ? 1 : 0)}</text>
          </g>
        ))}
        {xs.map((x, i) => (i % step === 0 || i === n - 1) && <text x={X(i)} y={h - 9} font-size="11" fill="var(--mu)" text-anchor="middle">{xFmt(x, i)}</text>)}
        {series.map((s) => {
          const pts = s.data.map((p, i) => (p.y == null ? null : [X(i), Y(p.y)])).filter(Boolean);
          const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
          return (
            <g>
              {s.area && pts.length > 1 && <path d={`${d}L${pts[pts.length - 1][0]},${h - pb}L${pts[0][0]},${h - pb}Z`} fill={s.color} opacity="0.08" />}
              <path d={d} fill="none" stroke={s.color} stroke-width={s.width || 2.4} stroke-dasharray={s.dash ? '5 4' : ''} stroke-linejoin="round" stroke-linecap="round" />
              {s.dots && pts.map((p) => <circle cx={p[0]} cy={p[1]} r="2.8" fill="var(--card)" stroke={s.color} stroke-width="1.8" />)}
            </g>
          );
        })}
        {marks.map((m) => (
          <g>
            <line x1={X(m.i)} x2={X(m.i)} y1={pt} y2={h - pb} stroke={m.color || 'var(--bad)'} stroke-dasharray="3 3" />
            <rect x={X(m.i) + (m.left ? -m.label.length * 6.2 - 14 : 4)} y={pt + (m.dy || 0)} width={m.label.length * 6.2 + 10} height="19" rx="5" fill={m.color || 'var(--bad)'} />
            <text x={X(m.i) + (m.left ? -m.label.length * 6.2 - 9 : 9)} y={pt + 13 + (m.dy || 0)} font-size="11" fill="#fff" font-weight="600">{m.label}</text>
          </g>
        ))}
        {unit && <text x={pl} y={10} font-size="11" fill="var(--mu)">{unit}</text>}
        {hov && <line x1={X(hov.i)} x2={X(hov.i)} y1={pt} y2={h - pb} stroke="var(--mu2)" stroke-dasharray="3 3" />}
        {hov && series.map((sr) => sr.data[hov.i]?.y != null && <circle cx={X(hov.i)} cy={Y(sr.data[hov.i].y)} r="4.5" fill="var(--card)" stroke={sr.color} stroke-width="2.2" />)}
      </svg>
      {hov && (
        <div class="chart-tip" style={{ left: Math.min(hov.px + 12, hov.pw - 190) }}>
          <b>{tipFmt ? tipFmt(xs[hov.i], hov.i) : xFmt(xs[hov.i], hov.i)}</b>
          {series.map((sr) => sr.data[hov.i]?.y != null && <div class="r"><span><i style={{ background: sr.color }} />{sr.name}</span><span class="num">{fmtNum(sr.data[hov.i].y, digits)}{unit ? ' ' + unit : ''}</span></div>)}
        </div>
      )}
      </div>
    </div>
  );
}

export function Spark({ data, color = 'var(--accent)', w = 120, h = 34 }) {
  const lo = Math.min(...data), hi = Math.max(...data);
  const X = (i) => (i / (data.length - 1)) * w;
  const Y = (v) => 3 + (1 - (v - lo) / (hi - lo || 1)) * (h - 6);
  return (
    <svg width={w} height={h}><path d={data.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join('')} fill="none" stroke={color} stroke-width="2" /></svg>
  );
}

// Кольцевая диаграмма с подписью в центре
export function Donut({ parts, size = 150, thick = 20, label, sub, onPick, sel }) {
  const tot = parts.reduce((a, p) => a + p.v, 0) || 1;
  const r = (size - thick) / 2, C = 2 * Math.PI * r;
  let acc = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: 'block', flexShrink: 0 }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line2)" stroke-width={thick} />
      {parts.map((p) => {
        const len = (p.v / tot) * C, off = acc;
        acc += len;
        return <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.c} stroke-width={sel === p.k ? thick + 6 : thick} stroke-dasharray={`${Math.max(0, len - 1.5)} ${C}`} stroke-dashoffset={-off} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ cursor: onPick ? 'pointer' : 'default', opacity: sel && sel !== p.k ? 0.35 : 1 }} onClick={() => onPick && onPick(p.k)}><title>{p.l}: {fmtNum(p.v, 1)}</title></circle>;
      })}
      {label && <text x={size / 2} y={size / 2 + 2} text-anchor="middle" font-size="22" font-weight="700" fill="var(--ink)">{label}</text>}
      {sub && <text x={size / 2} y={size / 2 + 20} text-anchor="middle" font-size="11" fill="var(--mu)">{sub}</text>}
    </svg>
  );
}
