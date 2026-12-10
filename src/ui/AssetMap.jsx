// Карта месторождения (план), один компонент для трёх точек входа (06b §3.4):
// Отклонения → «Карта», Скважины → «Карта», Пласт и ППД → «Ячейки».
// Серая подложка: скважины — нейтральные точки; цвет и маркер получают только объекты с отклонением.
import { useRef, useState } from 'preact/hooks';
import { GEO, BLOCKS, NODE, FIELD } from '../data/field.js';
import { useWidth } from './viz.jsx';
import './AssetMap.css';

const X0 = -82, X1 = 82, Z0 = -52, Z1 = 52;
// Ориентация плана: север вверху (z < 0 — север)

// Выпуклая оболочка (монотонная цепь) для контура группы скважин
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}

/**
 * props:
 *  marks: { [wellId]: 'attn'|'dev'|'alarm'|'sel'|'muted' } — уровень отклонения скважины (остальные — нейтральные)
 *  groups: [{ id, wells:[ids], label, level, n }] — контур группы с номером приоритета
 *  show: { inj: true, gzu: false, sp: false, blocks: false, labels: false }
 *  selected: id скважины или группы; onSelect(id, kind)
 *  under: (sx, sz, W, H) => JSX — подложка (например, поле давления) под точками
 *  height, legend
 */
export function AssetMap({ marks = {}, groups = [], show = {}, selected, onSelect, under, height = 520, legend, title }) {
  const ref = useRef(null);
  const W = Math.max(320, useWidth(ref) || 800);
  const H = height;
  const k = Math.min((W - 24) / (X1 - X0), (H - 24) / (Z1 - Z0));
  const ox = (W - (X1 - X0) * k) / 2, oz = (H - (Z1 - Z0) * k) / 2;
  const sx = (x) => ox + (x - X0) * k;
  const sz = (z) => oz + (z - Z0) * k;
  const [hov, setHov] = useState(null);
  const wells = GEO.wells.filter((w) => w.type === 'prod' || (show.inj !== false && w.type === 'inj'));
  const r = Math.max(2.2, k * 1.05);
  const sel = (id, kind) => onSelect && onSelect(id, kind);
  const hw = hov && GEO.wells.find((w) => w.id === hov);
  return (
    <div class="amap" ref={ref} style={{ height: H }}>
      <svg width={W} height={H} role="img" aria-label={title || `План месторождения ${FIELD.name}`}>
        <rect x="0" y="0" width={W} height={H} class="amap-bg" />
        {/* контур месторождения */}
        <ellipse cx={sx(0)} cy={sz(0)} rx={76 * k} ry={48 * k} class="amap-outline" />
        {under && under(sx, sz, W, H, k)}
        {show.blocks && BLOCKS.map((b) => (
          <g>
            <ellipse cx={sx(b.x)} cy={sz(b.z)} rx={b.rx * k} ry={b.rz * k} class="amap-block" />
            <text x={sx(b.x)} y={sz(b.z - b.rz) - 4} class="amap-blabel" text-anchor="middle">{b.name}</text>
          </g>
        ))}
        {show.gzu && GEO.agzu.map((a) => {
          const sp = NODE[a.sp];
          return <line x1={sx(a.x)} y1={sz(a.z)} x2={sx(sp.x)} y2={sz(sp.z)} class="amap-pipe" />;
        })}
        {/* контуры групп */}
        {groups.map((g, i) => {
          const pts = g.wells.map((id) => GEO.wells.find((w) => w.id === id)).filter(Boolean).map((w) => [sx(w.x), sz(w.z)]);
          if (!pts.length) return null;
          const hpts = hull(pts);
          const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = Math.min(...pts.map((p) => p[1]));
          const pad = r * 2.2;
          const ccx = pts.reduce((a, p) => a + p[0], 0) / pts.length, ccy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
          const path = hpts.length >= 3
            ? 'M' + hpts.map(([x, y]) => { const dx = x - ccx, dy = y - ccy, d = Math.hypot(dx, dy) || 1; return `${x + (dx / d) * pad},${y + (dy / d) * pad}`; }).join('L') + 'Z'
            : null;
          return (
            <g class={`amap-group amap-group--${g.level || 'dev'} ${selected === g.id ? 'is-sel' : ''}`} onClick={() => sel(g.id, 'group')}>
              {path ? <path d={path} /> : <circle cx={ccx} cy={ccy} r={pad * 1.6} />}
              {g.n != null && (
                <g transform={`translate(${cx},${cy - pad - 12})`}>
                  <rect x="-11" y="-10" width="22" height="20" rx="3" class="amap-num" />
                  <text y="5" text-anchor="middle" class="amap-numt">{g.n}</text>
                </g>
              )}
            </g>
          );
        })}
        {/* скважины */}
        {wells.map((w) => {
          const m = marks[w.id];
          const inj = w.type === 'inj';
          const cls = `amap-w ${inj ? 'amap-w--inj' : ''} ${m ? 'amap-w--' + m : ''} ${selected === w.id ? 'is-sel' : ''}`;
          const x = sx(w.x), y = sz(w.z);
          return inj
            ? <path class={cls} d={`M${x},${y - r * 1.25}L${x + r * 1.1},${y + r * 0.8}L${x - r * 1.1},${y + r * 0.8}Z`} onClick={() => sel(w.id, 'well')} onMouseEnter={() => setHov(w.id)} onMouseLeave={() => setHov(null)} />
            : <circle class={cls} cx={x} cy={y} r={m && m !== 'muted' ? r * 1.35 : r} onClick={() => sel(w.id, 'well')} onMouseEnter={() => setHov(w.id)} onMouseLeave={() => setHov(null)} />;
        })}
        {show.gzu && GEO.agzu.map((a) => <rect x={sx(a.x) - 3} y={sz(a.z) - 3} width="6" height="6" class="amap-gzu"><title>{a.name}</title></rect>)}
        {show.sp && GEO.sp.map((p) => (
          <g><rect x={sx(p.x) - 6} y={sz(p.z) - 6} width="12" height="12" class="amap-sp" /><text x={sx(p.x) + 9} y={sz(p.z) + 4} class="amap-label">{p.name}</text></g>
        ))}
        {/* масштаб и север */}
        <g transform={`translate(${W - 34},${30})`} class="amap-north"><path d="M0,-14L6,6L0,2L-6,6Z" /><text y="20" text-anchor="middle">С</text></g>
        <g transform={`translate(16,${H - 16})`} class="amap-scale"><line x1="0" x2={20 * k} y1="0" y2="0" /><text x={10 * k} y="-5" text-anchor="middle">1 км</text></g>
      </svg>
      {hw && (
        <div class="amap-tip" style={{ left: Math.min(W - 180, sx(hw.x) + 10), top: Math.max(4, sz(hw.z) - 40) }}>
          <b>скв. {hw.num}</b><span>{hw.type === 'inj' ? 'нагнетательная' : hw.gno}{NODE[hw.agzu] ? ` · ${NODE[hw.agzu].name}` : ''}</span>
        </div>
      )}
      {legend && <div class="amap-legend">{legend}</div>}
    </div>
  );
}
