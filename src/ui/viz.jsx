// Графики системы по спецификации _work/analysis/04_design_system.md (§2, §5.4).
// Правила: реальные пиксели (ResizeObserver), цвет статуса только у отклонений, одна ось Y,
// легенда при ≥ 2 сериях, подсказка при наведении, режим «Таблица», пустое состояние с причиной.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { themeMode } from '../state.js';

// ---------- Токены и шкалы ----------
export const VIZ = {
  dark: {
    cat: ['#3a82dc', '#08b49b', '#867d04', '#a855f7', '#b94f87', '#8e8df5'], context: '#646c84',
    seq: ['#14488f', '#1d60bc', '#347ae0', '#5a98f3', '#88b6fa', '#b2d0fc', '#dbe9fe'],
    divNeg: ['#705034', '#9a6839', '#c28246', '#e3a165', '#f8c69b'], divMid: '#3a3d44',
    divPos: ['#3f597f', '#4a75b4', '#5992e7', '#80b3fe', '#b6d3fe'],
  },
  light: {
    cat: ['#3366ff', '#008f83', '#676000', '#6f2dbd', '#973069', '#615cbf'], context: '#8d93a6',
    seq: ['#dbe9fe', '#b2d0fc', '#88b6fa', '#5a98f3', '#347ae0', '#1d60bc', '#14488f'],
    divNeg: ['#e0c1a7', '#cd9d73', '#b47b46', '#955d27', '#754614'], divMid: '#e6e8eb',
    divPos: ['#b4c9e8', '#84a9e0', '#5589d7', '#2d6ac1', '#174f9e'],
  },
};
export const vz = () => VIZ[themeMode.value] || VIZ.dark;
export const STATUS = { attn: 'var(--abai-ui-warning)', dev: 'var(--abai-ui-warning)', alarm: 'var(--abai-ui-danger)' };
export const LEVEL_WORD = { attn: 'На контроле', dev: 'Отклонение', alarm: 'Критично', nodata: 'Нет данных' };
export const FLOW = { water: 1, inj: 1, liquid: 2, oil: 3, gas: 4 };
export const catColor = (slot) => `var(--abai-viz-cat-${slot})`;

// ΔP → цвет поля (шаг 0,5 МПа, мёртвая зона ±0,25)
export function divColor(dp, step = 0.5, dead = 0.25) {
  const t = vz();
  if (Math.abs(dp) <= dead) return t.divMid;
  const k = Math.min(5, Math.ceil((Math.abs(dp) - dead) / step));
  return (dp < 0 ? t.divNeg : t.divPos)[k - 1];
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
// Непрерывная интерполяция по массиву hex (t 0..1) → [r,g,b]
export function rampRGB(arr, t) {
  const x = Math.max(0, Math.min(0.9999, t)) * (arr.length - 1), i = Math.floor(x), f = x - i;
  const a = hex(arr[i]), b = hex(arr[i + 1]);
  return a.map((v, k) => Math.round(v + (b[k] - v) * f));
}
// Расходящаяся непрерывная: dp в МПа, ±span на краях
export function divRGB(dp, span = 2.75, dead = 0.25) {
  const t = vz();
  if (Math.abs(dp) <= dead) return hex(t.divMid);
  const u = Math.min(1, (Math.abs(dp) - dead) / (span - dead));
  return rampRGB([t.divMid, ...(dp < 0 ? t.divNeg : t.divPos)], u);
}

export function useWidth(ref) {
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return undefined;
    setW(Math.floor(ref.current.getBoundingClientRect().width));
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return w;
}

export function niceTicks(lo, hi, n = 4) {
  if (lo === hi) { lo -= 1; hi += 1; }
  const span = hi - lo, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw)), e = raw / mag;
  const step = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, ticks = [];
  for (let v = a; v <= b + step / 2; v += step) ticks.push(+v.toFixed(10));
  return { lo: a, hi: b, step, ticks };
}

const NBSP = ' ', MINUS = '−';
export const fmt = (v, d = 0) => (v == null || Number.isNaN(v) ? '—'
  : Number(v).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', MINUS));
export const fmtSigned = (v, d = 0) => (v > 0 ? '+' : '') + fmt(v, d);
export const withUnit = (s, u) => (u ? `${s}${NBSP}${u}` : s);
const MON = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
export const fmtDay = (t) => { const d = new Date(t); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`; };
export const fmtMonth = (t, withYear) => { const d = new Date(t); return MON[d.getMonth()] + (withYear ? ` ${d.getFullYear()}` : ''); };
const xLabel = (x, kind) => (typeof x === 'string' ? x : kind === 'month' ? fmtMonth(x, new Date(x).getMonth() === 0) : kind === 'hour' ? `${String(new Date(x).getHours()).padStart(2, '0')}:00` : fmtDay(x));
const xTitle = (x, kind) => (typeof x === 'string' ? x : kind === 'month' ? fmtMonth(x, true) : kind === 'hour' ? `${fmtDay(x)} ${String(new Date(x).getHours()).padStart(2, '0')}:00` : `${fmtDay(x)}.${new Date(x).getFullYear()}`);

// ---------- Статус-маркер (форма обязательна) ----------
export const StatusMark = ({ level, title }) => (level ? <i class={`st-mark st-mark--${level}`} title={title || LEVEL_WORD[level]} /> : null);

// ---------- Рамка ----------
export function ChartFrame({ title, meta, legend, table, empty, children, right }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <figure class="viz">
      {(title || meta || table || right) && (
        <figcaption class="viz__head">
          {title && <h3 class="viz__title">{title}</h3>}
          {meta && <span class="viz__meta">{meta}</span>}
          <span class="viz__actions">
            {right}
            {table && <button type="button" class="abai-button abai-button--text abai-button--small" onClick={() => setAsTable(!asTable)}>{asTable ? 'График' : 'Таблица'}</button>}
          </span>
        </figcaption>
      )}
      {legend && !asTable && legend}
      {asTable ? <VizTable t={table} /> : <div class="viz__plot">{children}{empty && <div class="viz-empty">{empty}</div>}</div>}
    </figure>
  );
}
function VizTable({ t }) {
  return (
    <div style={{ maxHeight: 280, overflow: 'auto' }}>
      <table class="tbl"><thead><tr>{t.head.map((h, i) => <th class={i ? 'r' : ''}>{h}</th>)}</tr></thead>
        <tbody>{t.rows.map((r) => <tr>{r.map((c, i) => <td class={i ? 'r num' : ''}>{c}</td>)}</tr>)}</tbody></table>
    </div>
  );
}

export function Legend({ items, hidden = {}, onToggle }) {
  return (
    <div class="viz-legend">
      {items.map((it) => (
        <button type="button" class="viz-legend__item" aria-pressed={!hidden[it.id]} onClick={() => onToggle && onToggle(it.id)}>
          <i class={`viz-key--${it.kind || 'line'}`} style={{ background: it.kind === 'dash' ? 'none' : it.color, borderTop: it.kind === 'dash' ? `2px dashed ${it.color}` : undefined, height: it.kind === 'dash' ? 0 : undefined, width: 14 }} />
          {it.name}
        </button>
      ))}
    </div>
  );
}

export function VizTip({ x, y, w, title, rows, delta }) {
  const left = Math.max(0, Math.min(x + 12, w - 220));
  return (
    <div class="viz-tip" style={{ left, top: Math.max(0, y) }} role="status">
      <div class="viz-tip__title">{title}</div>
      {rows.map((r) => <div class="viz-tip__row"><i class="k" style={{ background: r.color }} /><span class="n">{r.name}</span><span class="v">{r.value}</span></div>)}
      {delta && <div class="viz-tip__delta">{delta}</div>}
    </div>
  );
}

// ---------- Тренд: факт, план, потенциал, прогноз с коридором, норма ----------
// series: [{ id, name, data:[{x,y}], role:'fact'|'plan'|'forecast'|'context'|'potential', slot, band:[[lo,hi]...] }]
export function TrendChart({ series, norm, refs = [], limits, events = [], today, xKind = 'day', yZero = false, height = 200, unit = '', digits = 1, gap, title, meta, empty, legend = true, tableHead }) {
  const box = useRef(null), W = useWidth(box);
  const [hov, setHov] = useState(null);
  const [hidden, setHidden] = useState({});
  const H = height + 22, pad = { t: 10, r: 64, b: 22, l: 44 };
  const xs = series[0]?.data.map((p) => p.x) || [];
  const vis = series.filter((s) => !hidden[s.id]);
  const ys = vis.flatMap((s) => s.data.map((p) => p.y).concat((s.band || []).flat())).concat(refs.map((r) => r.y), norm ? [norm.lo, norm.hi] : []).filter((v) => v != null && !Number.isNaN(v));
  const yt = niceTicks(yZero ? 0 : Math.min(...ys), Math.max(...ys), 4);
  const n = xs.length;
  const X = (i) => pad.l + (n > 1 ? i / (n - 1) : 0.5) * (W - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - (v - yt.lo) / (yt.hi - yt.lo)) * (height - pad.t);
  const out = (v) => (limits?.alarm && (v < (limits.alarm[0] ?? -Infinity) || v > (limits.alarm[1] ?? Infinity)) ? 'alarm'
    : limits?.dev && (v < (limits.dev[0] ?? -Infinity) || v > (limits.dev[1] ?? Infinity)) ? 'dev' : null);
  const colorOf = (s, i) => (s.color ? s.color : s.role === 'context' ? 'var(--abai-viz-context)' : s.role === 'plan' ? 'var(--abai-ui-text-2)' : s.role === 'potential' ? 'var(--abai-ui-text-2)'
    : series.filter((x) => x.role !== 'plan' && x.role !== 'potential').length === 1 && s.role !== 'forecast' ? 'var(--abai-ui-text-1)' : catColor(s.slot || i + 1));
  const idx = (s) => s.data.map((p, i) => ({ ...p, i })).filter((p) => p.y != null);
  const path = (pts) => pts.map((p, k) => `${k && pts[k - 1].i === p.i - 1 ? 'L' : 'M'}${X(p.i).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left;
    const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (n - 1));
    setHov(Math.max(0, Math.min(n - 1, i)));
  };
  const every = Math.max(1, Math.ceil(n / Math.max(3, Math.floor((W - pad.l - pad.r) / 70))));
  const fact = series.find((s) => s.role === 'fact') || series[0];
  const refLine = series.find((s) => s.role === 'plan');
  // подписи концов без наложения
  const ends = vis.map((s, i) => { const p = idx(s).pop(); return p && s.role !== 'context' ? { s, i, y: Y(p.y), v: p.y } : null; }).filter(Boolean).sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 12) ends[k].y = ends[k - 1].y + 12;
  const legItems = series.length > 1 && legend ? series.map((s, i) => ({ id: s.id, name: s.name, color: colorOf(s, i), kind: s.role === 'plan' || s.role === 'forecast' || s.role === 'potential' ? 'dash' : 'line' })) : null;
  const table = { head: [tableHead || 'Дата', ...series.map((s) => s.name)], rows: xs.map((x, i) => [xTitle(x, xKind), ...series.map((s) => fmt(s.data[i]?.y, digits))]) };
  return (
    <ChartFrame title={title} meta={meta} empty={!n ? empty || 'Нет данных за период' : empty} table={n ? table : null}
      legend={legItems && <Legend items={legItems} hidden={hidden} onToggle={(id) => setHidden({ ...hidden, [id]: !hidden[id] })} />}>
      <div ref={box} style={{ height: H, position: 'relative' }}>
        {W > 0 && n > 0 && (
          <svg width={W} height={H} onMouseMove={move} onMouseLeave={() => setHov(null)} role="img" aria-label={title}>
            <g class="viz-grid">{yt.ticks.map((v) => <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} />)}</g>
            {yt.ticks.map((v) => <text class="viz-tick" x={pad.l - 6} y={Y(v) + 3} text-anchor="end">{fmt(v, yt.step < 1 ? (yt.step < 0.1 ? 2 : 1) : 0)}</text>)}
            {norm && <rect class="viz-norm" x={pad.l} width={W - pad.l - pad.r} y={Y(norm.hi ?? yt.hi)} height={Math.max(0, Y(norm.lo ?? yt.lo) - Y(norm.hi ?? yt.hi))} />}
            {norm?.label && <text class="viz-label viz-label--mu" x={pad.l + 6} y={Y(norm.hi ?? yt.hi) + 12}>{norm.label}</text>}
            {gap && fact && refLine && !hidden[fact.id] && !hidden[refLine.id] && (() => {
              const f = fact.data, p = refLine.data, segs = [];
              for (let i = 0; i < n - 1; i++) if (f[i]?.y != null && f[i + 1]?.y != null && p[i]?.y != null && p[i + 1]?.y != null) segs.push(`M${X(i)},${Y(p[i].y)}L${X(i + 1)},${Y(p[i + 1].y)}L${X(i + 1)},${Y(f[i + 1].y)}L${X(i)},${Y(f[i].y)}Z`);
              return <path d={segs.join('')} fill="var(--abai-viz-loss)" opacity=".16" />;
            })()}
            {refs.map((r) => <g><line class="viz-plan" x1={pad.l} x2={W - pad.r} y1={Y(r.y)} y2={Y(r.y)} /><text class="viz-label viz-label--mu" x={W - pad.r + 6} y={Y(r.y) + 3}>{r.label}</text></g>)}
            {today != null && <g><line class="viz-cursor" x1={X(today)} x2={X(today)} y1={pad.t} y2={height} /><text class="viz-tick" x={X(today) + 4} y={pad.t + 8}>Сегодня</text></g>}
            {vis.map((s) => {
              const i = series.indexOf(s), pts = idx(s), c = colorOf(s, i);
              const band = s.band && s.data.map((p, k) => (s.band[k] ? { i: k, lo: s.band[k][0], hi: s.band[k][1] } : null)).filter(Boolean);
              return (
                <g>
                  {band && band.length > 1 && <path d={`${band.map((b, k) => `${k ? 'L' : 'M'}${X(b.i)},${Y(b.hi)}`).join('')}${band.slice().reverse().map((b) => `L${X(b.i)},${Y(b.lo)}`).join('')}Z`} fill={c} opacity=".12" />}
                  <path d={path(pts)} fill="none" stroke={c} stroke-width={s.role === 'context' || s.role === 'plan' || s.role === 'potential' ? 1.5 : 2}
                    stroke-dasharray={s.role === 'plan' || s.role === 'forecast' || s.role === 'potential' ? '4 3' : undefined} stroke-linejoin="round" stroke-linecap="round" />
                  {(s.role === 'fact' || !s.role) && limits && pts.map((p) => { const o = out(p.y); return o && <circle class="viz-dot" cx={X(p.i)} cy={Y(p.y)} r="4" fill={STATUS[o]} />; })}
                </g>
              );
            })}
            {events.map((ev) => <g><line x1={X(ev.i)} x2={X(ev.i)} y1={height - 6} y2={height} stroke="var(--abai-ui-text-2)" stroke-width="2" /><circle cx={X(ev.i)} cy={height - 10} r="3.5" fill={ev.level ? STATUS[ev.level] : 'var(--abai-ui-text-2)'} class="viz-dot" /></g>)}
            {ends.map((e) => <text class="viz-label" x={W - pad.r + 6} y={e.y + 3}>{fmt(e.v, digits)}</text>)}
            <line class="viz-axis-line" x1={pad.l} x2={W - pad.r} y1={height} y2={height} stroke="var(--abai-viz-axis)" />
            {xs.map((x, i) => (i % every === 0 || i === n - 1) && (i === n - 1 || n - 1 - i >= every * 0.6) && <text class="viz-tick" x={X(i)} y={H - 6} text-anchor="middle">{xLabel(x, xKind)}</text>)}
            {hov != null && <line class="viz-cursor" x1={X(hov)} x2={X(hov)} y1={pad.t} y2={height} />}
            {hov != null && vis.map((s) => { const p = s.data[hov]; return p?.y != null && <circle class="viz-dot" cx={X(hov)} cy={Y(p.y)} r="3.5" fill={colorOf(s, series.indexOf(s))} />; })}
          </svg>
        )}
        {hov != null && W > 0 && (
          <VizTip x={X(hov)} y={6} w={W} title={xTitle(xs[hov], xKind) + (events.find((e) => e.i === hov) ? ` · ${events.find((e) => e.i === hov).label}` : '')}
            rows={vis.filter((s) => s.data[hov]?.y != null).map((s) => ({ name: s.name, color: colorOf(s, series.indexOf(s)), value: withUnit(fmt(s.data[hov].y, digits), unit) }))}
            delta={refLine && fact.data[hov]?.y != null && refLine.data[hov]?.y != null ? `${fmtSigned(fact.data[hov].y - refLine.data[hov].y, digits)} ${unit} к плану (${fmtSigned(((fact.data[hov].y - refLine.data[hov].y) / refLine.data[hov].y) * 100, 1)} %)` : null} />
        )}
      </div>
    </ChartFrame>
  );
}

// ---------- Ранжированные горизонтальные бары ----------
// rows: [{ id, label, value, level, extra, sub }]
export function BarRank({ rows, limit = 12, target, unit = '', digits = 1, selected, onSelect, restLabel, title, meta, empty, extraHead, labelW = 170, valueHead }) {
  const box = useRef(null), W = useWidth(box);
  const [hov, setHov] = useState(null);
  const sorted = [...rows].sort((a, b) => b.value - a.value), top = sorted.slice(0, limit), rest = sorted.slice(limit);
  const EW = top.some((r) => r.extra) ? 76 : 0, VW = 56;
  const max = Math.max(...top.map((r) => r.value), target?.value || 0) || 1;
  const X = (v) => labelW + (v / max) * Math.max(10, W - labelW - VW - EW);
  const RH = 26;
  const table = { head: ['Объект', valueHead || `Значение${unit ? ', ' + unit : ''}`, ...(EW ? [extraHead || ''] : [])], rows: sorted.map((r) => [r.label, fmt(r.value, digits), ...(EW ? [r.extra || ''] : [])]) };
  return (
    <ChartFrame title={title} meta={meta} table={rows.length ? table : null} empty={!rows.length ? empty || 'Нет данных' : null}>
      <div ref={box} style={{ position: 'relative', minHeight: rows.length ? top.length * RH : 60 }}>
        {W > 0 && top.length > 0 && (
          <svg width={W} height={top.length * RH} role="img" aria-label={title}>
            {target && <g><line x1={X(target.value)} x2={X(target.value)} y1="0" y2={top.length * RH} stroke="var(--abai-ui-text-1)" stroke-width="2" /></g>}
            {top.map((r, i) => {
              const y = i * RH, on = selected === r.id || hov === r.id;
              return (
                <g style={{ cursor: onSelect ? 'pointer' : 'default' }} onClick={() => onSelect && onSelect(selected === r.id ? null : r.id)} onMouseEnter={() => setHov(r.id)} onMouseLeave={() => setHov(null)}>
                  <rect x="0" y={y} width={W} height={RH} fill={selected === r.id ? 'var(--abai-ui-primary-soft)' : 'transparent'} />
                  <foreignObject x="0" y={y} width={labelW - 8} height={RH}>
                    <div class="viz-rowlab" title={r.label}>{r.level && <i class={`st-mark st-mark--${r.level}`} />}<span>{r.label}</span></div>
                  </foreignObject>
                  <rect x={labelW} y={y + 6} width={Math.max(2, X(r.value) - labelW)} height="14" rx="3" fill={on ? 'var(--abai-ui-primary)' : 'var(--abai-viz-context)'} />
                  <text class="viz-label" x={X(r.value) + 6} y={y + 17}>{fmt(r.value, digits)}</text>
                  {EW > 0 && <text class="viz-tick" x={W - 2} y={y + 17} text-anchor="end">{r.extra}</text>}
                </g>
              );
            })}
          </svg>
        )}
        {hov && (() => { const r = top.find((x) => x.id === hov); const i = top.indexOf(r); return r && r.sub ? <VizTip x={X(r.value)} y={i * RH + RH} w={W} title={r.label} rows={r.sub.map((s) => ({ name: s[0], value: s[1], color: 'transparent' }))} /> : null; })()}
      </div>
      {target && <div class="viz__meta" style={{ marginTop: 2 }}>│ {target.label}</div>}
      {rest.length > 0 && <div class="viz__meta" style={{ marginTop: 4 }}>{restLabel ? restLabel(rest.length, rest.reduce((a, r) => a + r.value, 0)) : `Ещё ${rest.length} · ${fmt(rest.reduce((a, r) => a + r.value, 0), digits)} ${unit}`}</div>}
    </ChartFrame>
  );
}

// ---------- Bullet: показатель против нормы или цели ----------
export function Bullet({ value, min = 0, max, norm, target, level, unit, digits = 0, refText, compact, width }) {
  const box = useRef(null), W0 = useWidth(box), W = width || W0;
  const h = compact ? 8 : 10, bar = compact ? 3 : 4;
  const P = (v) => ((Math.max(min, Math.min(max, v)) - min) / (max - min || 1)) * W;
  const c = level ? STATUS[level] : 'var(--abai-ui-text-1)';
  return (
    <div class="bullet" title={refText}>
      <div ref={box} style={{ minWidth: 40 }}>
        {W > 0 && (
          <svg width={W} height={h} role="img" aria-label={`${fmt(value, digits)} ${unit || ''}${refText ? ', ' + refText : ''}`}>
            <rect width={W} height={h} rx="2" fill="var(--abai-ui-bg-6)" />
            {norm && <rect x={P(norm[0])} width={Math.max(0, P(norm[1]) - P(norm[0]))} height={h} fill="var(--abai-viz-norm)" />}
            <rect y={(h - bar) / 2} width={Math.max(1, P(value))} height={bar} rx="1" fill={c} />
            {target != null && <rect x={P(target) - 1} width="2" height={h} fill="var(--abai-ui-text-1)" />}
          </svg>
        )}
      </div>
      <span class="bullet__val">{level && <i class={`st-mark st-mark--${level}`} style={{ marginRight: 5 }} />}{fmt(value, digits)}{unit && <small>{unit}</small>}</span>
      {refText && !compact && <span class="bullet__ref">{refText}</span>}
    </div>
  );
}

// ---------- Sparkline ----------
export function Sparkline({ data, norm, level, domain, w = 72, h = 20 }) {
  const v = data.filter((x) => x != null);
  if (v.length < 2) return <span class="viz-tick">—</span>;
  const lo0 = domain ? domain[0] : Math.min(...v, norm ? norm[0] : Infinity), hi0 = domain ? domain[1] : Math.max(...v, norm ? norm[1] : -Infinity);
  const lo = lo0, hi = hi0 === lo0 ? lo0 + 1 : hi0;
  const X = (i) => 2 + (i / (data.length - 1)) * (w - 6), Y = (y) => 3 + (1 - (y - lo) / (hi - lo)) * (h - 6);
  const d = data.map((y, i) => (y == null ? '' : `${i && data[i - 1] != null ? 'L' : 'M'}${X(i).toFixed(1)},${Y(y).toFixed(1)}`)).join('');
  const last = data.length - 1;
  return (
    <svg width={w} height={h} role="img" aria-label={`последнее ${fmt(data[last], 1)}`} style={{ display: 'block' }}>
      {norm && <rect x="0" width={w} y={Y(Math.min(hi, norm[1]))} height={Math.max(0, Y(Math.max(lo, norm[0])) - Y(Math.min(hi, norm[1])))} fill="var(--abai-viz-norm)" />}
      <path d={d} fill="none" stroke="var(--abai-ui-text-2)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" />
      {data[last] != null && <circle cx={X(last)} cy={Y(data[last])} r="2.5" fill={level ? STATUS[level] : 'var(--abai-ui-text-1)'} />}
    </svg>
  );
}

// ---------- Каскад: потенциал → потери → факт ----------
// steps: [{ id, label, value(>0 — потеря), hint, n }]
export function Waterfall({ start, steps, end, refs = [], selected, onSelect, unit = 'т/сут', digits = 1, height = 220, title, meta, money }) {
  const box = useRef(null), W = useWidth(box);
  const [hov, setHov] = useState(null);
  const st = [...steps].sort((a, b) => b.value - a.value);
  const cols = [{ id: '_s', label: start.label, total: true, top: start.value, bot: 0, v: start.value }];
  let cur = start.value;
  for (const s of st) { cols.push({ id: s.id, label: s.label, top: cur, bot: cur - s.value, v: -s.value, s }); cur -= s.value; }
  cols.push({ id: '_e', label: end.label, total: true, top: end.value, bot: 0, v: end.value });
  const yt = niceTicks(Math.min(end.value, ...refs.map((r) => r.y)) - (start.value - end.value) * 0.35, start.value, 4);
  const LB = 34, pad = { t: 16, r: 70, l: 44 };
  const plotH = height;
  const Y = (v) => pad.t + (1 - (Math.max(yt.lo, v) - yt.lo) / (yt.hi - yt.lo)) * (plotH - pad.t);
  const cw = (W - pad.l - pad.r) / cols.length;
  const table = { head: ['Шаг', unit], rows: cols.map((c) => [c.label, fmtSigned(c.v, digits)]) };
  return (
    <ChartFrame title={title} meta={meta} table={table}>
      <div ref={box} style={{ position: 'relative', height: plotH + LB }}>
        {W > 0 && (
          <svg width={W} height={plotH + LB} role="img" aria-label={title}>
            <g class="viz-grid">{yt.ticks.map((v) => <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} />)}</g>
            {yt.ticks.map((v) => <text class="viz-tick" x={pad.l - 6} y={Y(v) + 3} text-anchor="end">{fmt(v)}</text>)}
            <text class="viz-tick" x={pad.l - 6} y={plotH + 4} text-anchor="end">≈</text>
            {refs.map((r) => <g><line class="viz-plan" x1={pad.l} x2={W - pad.r} y1={Y(r.y)} y2={Y(r.y)} /><text class="viz-label viz-label--mu" x={W - pad.r + 6} y={Y(r.y) + 3}>{r.label}</text></g>)}
            {cols.map((c, i) => {
              const x = pad.l + i * cw + cw * 0.16, w = cw * 0.68, on = selected === c.id || hov === i;
              const fill = c.total ? 'var(--abai-viz-total)' : on ? 'var(--abai-ui-primary)' : 'var(--abai-viz-loss)';
              return (
                <g style={{ cursor: !c.total && onSelect ? 'pointer' : 'default' }} onMouseEnter={() => setHov(i)} onMouseLeave={() => setHov(null)} onClick={() => !c.total && onSelect && onSelect(selected === c.id ? null : c.id)}>
                  <rect x={pad.l + i * cw} y={pad.t} width={cw} height={plotH - pad.t} fill="transparent" />
                  <rect x={x} y={Y(c.top)} width={w} height={Math.max(2, Y(c.bot) - Y(c.top))} rx="2" fill={fill} />
                  {i < cols.length - 1 && <line x1={x + w} x2={x + cw} y1={Y(c.total ? c.top : c.bot)} y2={Y(c.total ? c.top : c.bot)} stroke="var(--abai-viz-axis)" />}
                  <text class="viz-label" x={x + w / 2} y={Y(c.top) - 5} text-anchor="middle">{c.total ? fmt(c.v, 0) : fmt(c.v, digits)}</text>
                  <foreignObject x={pad.l + i * cw} y={plotH + 3} width={cw} height={LB - 3}><div class="viz-collab">{c.label}</div></foreignObject>
                </g>
              );
            })}
            <line x1={pad.l} x2={W - pad.r} y1={plotH} y2={plotH} stroke="var(--abai-viz-axis)" />
          </svg>
        )}
        {hov != null && W > 0 && (() => { const c = cols[hov]; return <VizTip x={pad.l + hov * cw + cw / 2} y={Y(c.top) - 10} w={W} title={c.label} rows={[{ name: c.total ? 'Итог' : 'Потери', value: withUnit(fmt(Math.abs(c.v), digits), unit), color: 'transparent' }, ...(money && !c.total ? [{ name: 'В деньгах', value: money(Math.abs(c.v)), color: 'transparent' }] : []), ...(c.s?.n ? [{ name: 'Объектов', value: String(c.s.n), color: 'transparent' }] : [])]} delta={c.s?.hint} />; })()}
      </div>
    </ChartFrame>
  );
}

// ---------- Колонки по периодам против плана (сутки к плану) ----------
export function ColumnsVsPlan({ data, plan, tol = 0.02, unit = '', digits = 0, height = 160, title, meta, xKind = 'day' }) {
  const box = useRef(null), W = useWidth(box);
  const [hov, setHov] = useState(null);
  const vals = data.map((d) => d.y).concat(data.map((d) => d.p ?? plan)).filter((v) => v != null);
  const yt = niceTicks(Math.min(...vals) * 0.985, Math.max(...vals) * 1.005, 4);
  const pad = { t: 8, r: 8, l: 44 };
  const Y = (v) => pad.t + (1 - (v - yt.lo) / (yt.hi - yt.lo)) * (height - pad.t);
  const cw = (W - pad.l - pad.r) / data.length;
  const every = Math.max(1, Math.ceil(data.length / Math.max(3, Math.floor((W - pad.l) / 60))));
  return (
    <ChartFrame title={title} meta={meta} table={{ head: ['Дата', `Факт, ${unit}`, `План, ${unit}`], rows: data.map((d) => [xTitle(d.x, xKind), fmt(d.y, digits), fmt(d.p ?? plan, digits)]) }}>
      <div ref={box} style={{ position: 'relative', height: height + 22 }}>
        {W > 0 && (
          <svg width={W} height={height + 22} onMouseLeave={() => setHov(null)}>
            <g class="viz-grid">{yt.ticks.map((v) => <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} />)}</g>
            {yt.ticks.map((v) => <text class="viz-tick" x={pad.l - 6} y={Y(v) + 3} text-anchor="end">{fmt(v)}</text>)}
            {data.map((d, i) => {
              const p = d.p ?? plan, x = pad.l + i * cw + 1, w = Math.max(2, cw - 2);
              const bad = d.y != null && d.y < p * (1 - tol);
              return (
                <g onMouseEnter={() => setHov(i)}>
                  <rect x={pad.l + i * cw} y={pad.t} width={cw} height={height - pad.t} fill="transparent" />
                  {d.y != null && <rect x={x} y={Y(d.y)} width={w} height={height - Y(d.y)} rx="2" fill={hov === i ? 'var(--abai-ui-primary)' : bad ? 'var(--abai-ui-warning)' : 'var(--abai-viz-context)'} opacity={d.est ? 0.5 : 1} />}
                  <rect x={x} y={Y(p) - 1} width={w} height="2" fill="var(--abai-ui-text-1)" />
                  {(i % every === 0) && <text class="viz-tick" x={x + w / 2} y={height + 16} text-anchor="middle">{xLabel(d.x, xKind)}</text>}
                </g>
              );
            })}
            <line x1={pad.l} x2={W - pad.r} y1={height} y2={height} stroke="var(--abai-viz-axis)" />
          </svg>
        )}
        {hov != null && W > 0 && <VizTip x={pad.l + hov * cw} y={4} w={W} title={xTitle(data[hov].x, xKind) + (data[hov].est ? ' · оценка' : '')}
          rows={[{ name: 'Факт', value: withUnit(fmt(data[hov].y, digits), unit), color: 'var(--abai-viz-context)' }, { name: 'План', value: withUnit(fmt(data[hov].p ?? plan, digits), unit), color: 'var(--abai-ui-text-1)' }]}
          delta={data[hov].y != null ? `${fmtSigned(data[hov].y - (data[hov].p ?? plan), digits)} ${unit} к плану` : null} />}
      </div>
      <div class="viz-legend" style={{ marginTop: 4 }}><span class="viz-legend__item"><i class="viz-key--bar" style={{ background: 'var(--abai-viz-context)' }} />Факт</span><span class="viz-legend__item"><i class="viz-key--line" style={{ background: 'var(--abai-ui-text-1)' }} />План</span><span class="viz-legend__item"><i class="viz-key--bar" style={{ background: 'var(--abai-ui-warning)' }} />Ниже плана более {fmt(tol * 100)} %</span></div>
    </ChartFrame>
  );
}

// ---------- Строка «шкала с коридором» (для таблиц и карточек) ----------
export function RangeBar({ value, lo, hi, min, max, level, unit, digits = 1, w = 90 }) {
  const P = (v) => ((Math.max(min, Math.min(max, v)) - min) / (max - min || 1)) * w;
  return (
    <span class="rangebar" title={`норма ${fmt(lo, digits)}–${fmt(hi, digits)} ${unit || ''}`}>
      <svg width={w} height="10" style={{ display: 'block' }}>
        <rect width={w} height="10" rx="2" fill="var(--abai-ui-bg-6)" />
        <rect x={P(lo)} width={Math.max(1, P(hi) - P(lo))} height="10" fill="var(--abai-viz-norm)" />
        <rect x={P(value) - 1.5} y="0" width="3" height="10" rx="1" fill={level ? STATUS[level] : 'var(--abai-ui-text-1)'} />
      </svg>
    </span>
  );
}
