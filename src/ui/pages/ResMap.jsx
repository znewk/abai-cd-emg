// Карта «Пласт и ППД»: подложка AssetMap — поле ΔP = Pпл − Pцелевое (расходящаяся шкала 04 §1.6), изолинии через 0,5 МПа,
// контуры блоков, замеренные точки (квадрат — датчик, КВУ — квадрат с датой), точки ЦРНС.
import { useMemo } from 'preact/hooks';
import { themeMode } from '../../state.js';
import { BLOCKS } from '../../data/field.js';
import { divRGB, fmt, fmtSigned } from '../viz.jsx';
import { pField, pTargetAt, MEAS, ROW, BLOCK_OBJ } from './ResData.jsx';

const X0 = -82, X1 = 82, Z0 = -52, Z1 = 52; // границы AssetMap
const NX = 220, NZ = 140;
const inF = (x, z) => (x / 76) ** 2 + (z / 48) ** 2 < 1;
const gx = (i) => X0 + ((i + 0.5) / NX) * (X1 - X0);
const gz = (j) => Z0 + ((j + 0.5) / NZ) * (Z1 - Z0);

// Сетка ΔP (кэш по объекту)
const GRID = {};
function grid(obj) {
  if (GRID[obj]) return GRID[obj];
  const g = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = gx(i), z = gz(j); g[j * NX + i] = pField(x, z) - pTargetAt(x, z, obj === 'all' ? null : obj); }
  return (GRID[obj] = g);
}
// Изолинии ΔP (marching squares): уровни через 0,5 МПа, без нуля
function contours(g) {
  const out = [];
  for (let L = -2.5; L <= 2.5; L += 0.5) {
    if (Math.abs(L) < 0.01) continue;
    const segs = [];
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
      const x = gx(i), z = gz(j);
      if (!inF(x, z)) continue;
      const v = [g[j * NX + i], g[j * NX + i + 1], g[(j + 1) * NX + i + 1], g[(j + 1) * NX + i]];
      const P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const cr = [];
      for (let k = 0; k < 4; k++) {
        const a = v[k], b = v[(k + 1) % 4];
        if ((a < L) !== (b < L)) { const t = (L - a) / (b - a); const pa = P[k], pb = P[(k + 1) % 4]; cr.push([gx(pa[0] + (pb[0] - pa[0]) * t - 0.5 + 0.5), gz(pa[1] + (pb[1] - pa[1]) * t - 0.5 + 0.5)]); }
      }
      if (cr.length >= 2) segs.push([cr[0], cr[1]]);
      if (cr.length === 4) segs.push([cr[2], cr[3]]);
    }
    if (segs.length) out.push({ L, segs });
  }
  return out;
}
const ISO = {};
const iso = (obj) => ISO[obj] || (ISO[obj] = contours(grid(obj)));

function fieldImage(obj, theme) {
  const g = grid(obj);
  const c = document.createElement('canvas');
  c.width = NX; c.height = NZ;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(NX, NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const o = (j * NX + i) * 4;
    if (!inF(gx(i), gz(j))) { img.data[o + 3] = 0; continue; }
    const [r, gg, b] = divRGB(g[j * NX + i]);
    img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = 235;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

// Подложка для AssetMap: under(sx, sz, W, H, k)
export function usePressureLayer({ obj, selBlock, onBlock, showMeas = true, showField = true, points = [], selPoint, onPoint }) {
  const theme = themeMode.value;
  const url = useMemo(() => (showField ? fieldImage(obj, theme) : null), [obj, theme, showField]);
  const lines = useMemo(() => (showField ? iso(obj) : []), [obj, showField]);
  return (sx, sz) => {
    const w = sx(X1) - sx(X0), h = sz(Z1) - sz(Z0);
    const kx = w / (X1 - X0);
    return (
      <g>
        {url && <image href={url} x={sx(X0)} y={sz(Z0)} width={w} height={h} preserveAspectRatio="none" style={{ imageRendering: 'auto' }} />}
        {lines.map((l) => (
          <g>
            <path class="rm-iso" d={l.segs.map(([a, b]) => `M${sx(a[0]).toFixed(1)},${sz(a[1]).toFixed(1)}L${sx(b[0]).toFixed(1)},${sz(b[1]).toFixed(1)}`).join('')} />
            {Number.isInteger(l.L) && (() => { const s = l.segs[Math.floor(l.segs.length * 0.35)]; return s && <text class="rm-isol" x={sx(s[0][0])} y={sz(s[0][1])} text-anchor="middle">{fmtSigned(l.L, 0)}</text>; })()}
          </g>
        ))}
        {BLOCKS.map((b) => {
          const r = ROW[b.id];
          const on = selBlock === b.id;
          const dim = obj !== 'all' && BLOCK_OBJ[b.id] !== obj;
          return (
            <g class={`rm-blk ${on ? 'is-sel' : ''} ${r.level ? 'rm-blk--' + r.level : ''} ${dim ? 'is-dim' : ''}`} onClick={() => onBlock && onBlock(b.id)}>
              <ellipse cx={sx(b.x)} cy={sz(b.z)} rx={b.rx * kx} ry={b.rz * kx} />
              <text x={sx(b.x)} y={sz(b.z - b.rz) - 5} text-anchor="middle">{b.name} · {BLOCK_OBJ[b.id]}</text>
            </g>
          );
        })}
        {showMeas && MEAS.map((m, mi) => {
          const x = sx(m.x), y = sz(m.z), s = m.kind === 'kvu' ? 10 : 8;
          const [r, gg, b] = divRGB(m.p - pTargetAt(m.x, m.z, obj === 'all' ? null : obj));
          return (
            <g class="rm-meas">
              <rect x={x - s / 2} y={y - s / 2} width={s} height={s} fill={`rgb(${r},${gg},${b})`}><title>{`${m.kind === 'kvu' ? 'КВУ' : 'Датчик'} скв. ${m.num} · ${m.when} · Pпл ${fmt(m.p, 1)} МПа`}</title></rect>
              {m.kind === 'kvu' && (m.p >= 9
                ? <text class="rm-measl" x={x + 8} y={y - 7}>КВУ {m.when} · {fmt(m.p, 1)}</text>
                : <text class="rm-measl" x={x - 8} y={y + 16} text-anchor="end">КВУ {m.when} · {fmt(m.p, 1)}</text>)}
            </g>
          );
        })}
        {points.map((p) => (
          <g class={`rm-pt ${p.pick ? 'is-pick' : ''} ${selPoint === p.id ? 'is-sel' : ''}`} onClick={() => onPoint && onPoint(p.id)}>
            <circle cx={sx(p.x)} cy={sz(p.z)} r={p.pick ? 9 : 6} />
            {p.pick && <text x={sx(p.x)} y={sz(p.z) + 4} text-anchor="middle">{p.n}</text>}
          </g>
        ))}
      </g>
    );
  };
}

// Легенда шкалы ΔP: деления в МПа, подписи краёв, мёртвая зона
export function DPLegend({ extra, meas = true }) {
  themeMode.value;
  const span = 2.75, stops = [];
  for (let k = 0; k <= 22; k++) { const v = -span + (k / 22) * span * 2; const [r, g, b] = divRGB(v); stops.push(`rgb(${r},${g},${b}) ${((k / 22) * 100).toFixed(1)}%`); }
  const ticks = [-2, -1, 0, 1, 2];
  const pos = (v) => ((v + span) / (span * 2)) * 100;
  return (
    <div class="rm-leg">
      <div class="rm-leg__scale">
        <div class="rm-leg__cap">Pпл − Pцелевое, МПа</div>
        <div class="rm-leg__bar" style={{ background: `linear-gradient(90deg, ${stops.join(',')})` }}>
          <span class="rm-leg__dead" style={{ left: `${pos(-0.25)}%`, width: `${pos(0.25) - pos(-0.25)}%` }} />
        </div>
        <div class="rm-leg__ticks">{ticks.map((t) => <span style={{ left: `${pos(t)}%` }}>{t === 0 ? '0' : fmtSigned(t, 0)}</span>)}</div>
        <div class="rm-leg__ends"><span>ниже целевого</span><span>норма ±0,25</span><span>выше целевого</span></div>
      </div>
      <div class="rm-leg__keys">
        {meas && <span><i class="rm-k rm-k--meas" />замер: датчик, КВУ с датой</span>}
        <span><i class="rm-k rm-k--field" />поле — расчёт ГДМ на 01.12</span>
        <span><i class="rm-k rm-k--prod" />добывающая</span>
        <span><i class="rm-k rm-k--inj" />нагнетательная</span>
        <span><i class="rm-k rm-k--iso" />изолинии через 0,5 МПа</span>
        {extra}
      </div>
    </div>
  );
}
