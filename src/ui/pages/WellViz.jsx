// Графики карточки скважины (уровень 3–4): динамограмма ШГН, напорная характеристика УЭЦН, 2D-конструкция,
// наработка к МРП аналогов. Правила 04 §2: реальные пиксели, нейтральная норма, цвет только у отклонения,
// одна ось Y, легенда при ≥ 2 сериях, подсказка, «Таблица».
import { useRef, useState } from 'preact/hooks';
import { ChartFrame, Legend, VizTip, useWidth, niceTicks, fmt, withUnit, STATUS } from '../viz.jsx';

// ---------- Динамограмма ШГН: нагрузка — ход ----------
export const DYN_NORMAL = 'Нормальная работа';
function dynShape(cls, S, P0, P1, fill) {
  const d = P1 - P0, dl = S * 0.12;
  switch (cls) {
    case 'Недостаточный приток': {
      const f = Math.max(0.35, Math.min(0.8, fill || 0.55));
      return [[0, P0], [dl, P1], [S, P1], [S * f + dl * 0.3, P1 - d * 0.04], [S * f - dl * 0.5, P0 + d * 0.05], [S * f - dl, P0], [0, P0]];
    }
    case 'Утечка в нагнетательной части':
      return [[0, P0], [S * 0.18, P0 + d * 0.55], [S * 0.42, P1 - d * 0.06], [S * 0.75, P1 - d * 0.08], [S, P1 - d * 0.2], [S - dl * 0.8, P0 + d * 0.12], [S * 0.5, P0 + d * 0.02], [0, P0]];
    case 'Влияние газа':
      return [[0, P0], [dl, P1], [S, P1], [S * 0.82, P1 - d * 0.28], [S * 0.62, P0 + d * 0.16], [S * 0.45, P0], [0, P0]];
    case 'Обрыв штанг': {
      const a = P0 * 0.55, b = P0 * 0.72;
      return [[0, a], [dl, b], [S, b], [S - dl, a], [0, a]];
    }
    case 'Заклинивание плунжера':
      return [[0, P1 * 0.92], [dl * 0.6, P1 * 1.12], [S, P1 * 1.1], [S - dl * 0.6, P1 * 0.94], [0, P1 * 0.92]];
    default:
      return [[0, P0], [dl, P1], [S, P1], [S - dl, P0], [0, P0]];
  }
}
// Сглаживание ломаной (Catmull-Rom → кубические Безье)
function smooth(pts, X, Y) {
  const p = pts.map(([a, b]) => [X(a), Y(b)]);
  let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
    const t = 0.18;
    d += `C${p1[0] + (p2[0] - p0[0]) * t},${p1[1] + (p2[1] - p0[1]) * t} ${p2[0] - (p3[0] - p1[0]) * t},${p2[1] - (p3[1] - p1[1]) * t} ${p2[0]},${p2[1]}`;
  }
  return d;
}
export function Dynamogram({ gno, height = 150, title = 'Динамограмма, кН — м', meta, compact }) {
  const box = useRef(null), W = useWidth(box);
  const S = gno.stroke, P0 = gno.pMin, P1 = gno.pMax;
  const fact = dynShape(gno.cls, S, P0, P1, gno.fillLast);
  const theo = dynShape(DYN_NORMAL, S, P0, P1);
  const yt = niceTicks(0, Math.max(P1 * 1.15, ...fact.map((p) => p[1])), 3);
  const pad = { l: 30, r: 8, t: 6, b: 18 };
  const X = (s) => pad.l + (s / S) * (W - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - v / yt.hi) * (height - pad.t - pad.b);
  const abn = gno.cls !== DYN_NORMAL;
  const table = { head: ['Точка', 'Ход, м', 'Нагрузка факт, кН'], rows: fact.slice(0, -1).map((p, i) => [String(i + 1), fmt(p[0], 2), fmt(p[1], 1)]) };
  const legend = !compact && <Legend items={[{ id: 'f', name: 'Факт', color: 'var(--abai-ui-text-1)' }, { id: 't', name: 'Теоретическая', color: 'var(--abai-ui-text-2)', kind: 'dash' }]} />;
  return (
    <ChartFrame title={title} meta={meta} table={compact ? null : table} legend={legend}>
      <div ref={box} style={{ height }}>
        {W > 0 && (
          <svg width={W} height={height} role="img" aria-label={`Динамограмма: ${gno.cls}`}>
            <g class="viz-grid">{yt.ticks.map((v) => <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} />)}</g>
            {yt.ticks.map((v) => <text class="viz-tick" x={pad.l - 4} y={Y(v) + 3} text-anchor="end">{fmt(v)}</text>)}
            <line x1={pad.l} x2={W - pad.r} y1={Y(0)} y2={Y(0)} stroke="var(--abai-viz-axis)" />
            {[0, S / 2, S].map((s) => <text class="viz-tick" x={X(s)} y={height - 4} text-anchor={s === 0 ? 'start' : s === S ? 'end' : 'middle'}>{fmt(s, 1)}</text>)}
            <path d={theo.map(([a, b], i) => `${i ? 'L' : 'M'}${X(a)},${Y(b)}`).join('')} fill="none" stroke="var(--abai-ui-text-2)" stroke-width="1.5" stroke-dasharray="4 3" />
            <path d={smooth(fact, X, Y)} fill="none" stroke={abn ? 'var(--abai-ui-warning)' : 'var(--abai-ui-text-1)'} stroke-width="2" stroke-linejoin="round" />
          </svg>
        )}
      </div>
    </ChartFrame>
  );
}

// ---------- Напорная характеристика УЭЦН и рабочая точка ----------
// Паспорт: H(q) = 1,25·H0·(1 − (q / 1,7·Q0)²); характеристика скважины: Hс(q) = a + b·q² через точку техрежима;
// износ — коэффициент к паспортной кривой, при котором рабочая точка совпадает с текущей подачей.
export function pumpModel(gno, qTr, qNow) {
  const Hp = (q) => Math.max(0, 1.25 * gno.h0 * (1 - (q / (1.7 * gno.q0)) ** 2));
  const b = (Hp(qTr) * 0.25) / (qTr * qTr), a = Hp(qTr) - b * qTr * qTr;
  const Hs = (q) => a + b * q * q;
  const wear = qNow != null && qNow > 0 && Math.abs(qNow - qTr) / qTr > 0.03 ? Math.min(1, Hs(qNow) / Hp(qNow)) : 1;
  const Hf = (q) => Hp(q) * wear;
  const zone = [gno.q0 * 0.75, gno.q0 * 1.25];
  return { Hp, Hs, Hf, wear, zone, op: qNow != null ? { q: qNow, h: Hs(qNow) } : null, opTr: { q: qTr, h: Hs(qTr) } };
}
export function PumpChart({ gno, qTr, qNow, height = 230 }) {
  const box = useRef(null), W = useWidth(box);
  const [hov, setHov] = useState(null);
  const [hidden, setHidden] = useState({});
  const m = pumpModel(gno, qTr, qNow);
  const qMax = niceTicks(0, gno.q0 * 1.8, 5);
  const hMax = niceTicks(0, 1.3 * gno.h0, 4);
  const pad = { l: 48, r: 92, t: 10, b: 22 };
  const X = (q) => pad.l + (q / qMax.hi) * (W - pad.l - pad.r);
  const Y = (h) => pad.t + (1 - h / hMax.hi) * (height - pad.t - pad.b);
  const qs = Array.from({ length: 61 }, (_, i) => (i / 60) * qMax.hi);
  const path = (f) => qs.filter((q) => f(q) > 0 && f(q) <= hMax.hi * 1.02).map((q, i) => `${i ? 'L' : 'M'}${X(q).toFixed(1)},${Y(f(q)).toFixed(1)}`).join('');
  const outZone = m.op && (m.op.q < m.zone[0] || m.op.q > m.zone[1]);
  const S = [
    { id: 'p', name: `Паспорт ${gno.size}`, f: m.Hp, color: 'var(--abai-ui-text-2)', dash: true },
    { id: 'f', name: 'Факт с учётом износа', f: m.Hf, color: 'var(--abai-ui-text-1)' },
    { id: 's', name: 'Характеристика скважины', f: m.Hs, color: 'var(--abai-viz-context)', dash: true },
  ];
  const vis = S.filter((s) => !hidden[s.id] && !(s.id === 'f' && m.wear === 1));
  const table = { head: ['Подача, м³/сут', 'Паспорт, м', 'Факт, м', 'Скважина, м'], rows: qs.filter((_, i) => i % 5 === 0).map((q) => [fmt(q), fmt(m.Hp(q)), fmt(m.Hf(q)), fmt(m.Hs(q))]) };
  const move = (e) => { const r = e.currentTarget.getBoundingClientRect(); const q = ((e.clientX - r.left - pad.l) / (W - pad.l - pad.r)) * qMax.hi; setHov(q >= 0 && q <= qMax.hi ? q : null); };
  return (
    <ChartFrame title="Напорная характеристика и рабочая точка, напор м — подача м³/сут" meta={`износ: ${fmt((1 - m.wear) * 100)} % напора`} table={table}
      legend={<Legend items={S.filter((s) => !(s.id === 'f' && m.wear === 1)).map((s) => ({ id: s.id, name: s.name, color: s.color, kind: s.dash ? 'dash' : 'line' }))} hidden={hidden} onToggle={(id) => setHidden({ ...hidden, [id]: !hidden[id] })} />}>
      <div ref={box} style={{ height: height, position: 'relative' }}>
        {W > 0 && (
          <svg width={W} height={height} onMouseMove={move} onMouseLeave={() => setHov(null)} role="img" aria-label="Напорная характеристика насоса">
            <rect class="viz-norm" x={X(m.zone[0])} width={X(m.zone[1]) - X(m.zone[0])} y={pad.t} height={height - pad.t - pad.b} />
            <text class="viz-label viz-label--mu" x={X(m.zone[0]) + 4} y={pad.t + 11}>Рабочая зона</text>
            <g class="viz-grid">{hMax.ticks.map((v) => <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} />)}</g>
            {hMax.ticks.map((v) => <text class="viz-tick" x={pad.l - 6} y={Y(v) + 3} text-anchor="end">{fmt(v)}</text>)}
            {qMax.ticks.map((v) => <text class="viz-tick" x={X(v)} y={height - 6} text-anchor="middle">{fmt(v)}</text>)}
            <line x1={pad.l} x2={W - pad.r} y1={Y(0)} y2={Y(0)} stroke="var(--abai-viz-axis)" />
            {vis.map((s) => <path d={path(s.f)} fill="none" stroke={s.color} stroke-width={s.dash ? 1.5 : 2} stroke-dasharray={s.dash ? '4 3' : undefined} />)}
            {/* подписи кривых — в легенде над графиком */}
            <circle cx={X(m.opTr.q)} cy={Y(m.opTr.h)} r="4" fill="var(--abai-ui-bg-3)" stroke="var(--abai-ui-text-2)" stroke-width="1.5" />
            <text class="viz-label viz-label--mu" x={X(m.opTr.q) + 7} y={Y(m.opTr.h) - 6}>техрежим {fmt(m.opTr.q)}</text>
            {m.op && <circle class="viz-dot" cx={X(m.op.q)} cy={Y(m.op.h)} r="5" fill={outZone ? STATUS.dev : 'var(--abai-ui-text-1)'} />}
            {m.op && <text class="viz-label" x={X(m.op.q) + 8} y={Y(m.op.h) + 14}>сейчас {fmt(m.op.q)}</text>}
            {hov != null && <line class="viz-cursor" x1={X(hov)} x2={X(hov)} y1={pad.t} y2={height - pad.b} />}
          </svg>
        )}
        {hov != null && W > 0 && <VizTip x={X(hov)} y={8} w={W} title={`Подача ${fmt(hov)} м³/сут`} rows={S.map((s) => ({ name: s.name, color: s.color, value: withUnit(fmt(s.f(hov)), 'м') }))} delta={hov >= m.zone[0] && hov <= m.zone[1] ? 'в рабочей зоне' : 'вне рабочей зоны'} />}
      </div>
    </ChartFrame>
  );
}

// ---------- Наработка к МРП аналогов (ПГНО) ----------
export function MrpRange({ mrp, run, width }) {
  const box = useRef(null), W0 = useWidth(box), W = width || W0;
  const max = Math.max(mrp.p90 * 1.25, (run || 0) * 1.1);
  const P = (v) => 8 + (v / max) * (W - 16);
  const over = run != null && run > mrp.p90;
  return (
    <div ref={box} style={{ width: '100%' }}>
      {W > 0 && (
        <svg width={W} height="48" role="img" aria-label={`наработка ${run} сут, МРП аналогов P50 ${mrp.p50}`}>
          <rect x="8" y="16" width={W - 16} height="10" rx="2" fill="var(--abai-ui-bg-6)" />
          <rect x={P(mrp.p10)} y="16" width={P(mrp.p90) - P(mrp.p10)} height="10" fill="var(--abai-viz-norm)" />
          <rect x={P(mrp.p50) - 1} y="12" width="2" height="18" fill="var(--abai-ui-text-1)" />
          <text class="viz-tick" x={P(mrp.p50)} y="9" text-anchor="middle">P50 {fmt(mrp.p50)}</text>
          {run != null && <g><path d={`M${P(run)},28 l5,9 h-10 z`} fill={over ? STATUS.dev : 'var(--abai-ui-text-1)'} /><text class="viz-label" x={P(run) > W - 90 ? P(run) - 8 : P(run) + 8} text-anchor={P(run) > W - 90 ? 'end' : 'start'} y="44">наработка {fmt(run)} сут</text></g>}
        </svg>
      )}
    </div>
  );
}

// ---------- Конструкция скважины (2D) ----------
// Глубины — линейная шкала; подписи справа раздвигаются без наложения и соединяются выносками.
export function Construction({ m, height = 600 }) {
  const box = useRef(null), W = useWidth(box);
  const c = m.constr, maxD = Math.ceil((c.bottom + 40) / 100) * 100;
  const pad = { t: 16, b: 30 };
  const Y = (d) => pad.t + (d / maxD) * (height - pad.t - pad.b);
  const cx = 150, LX = 250;
  const rad = (dmm) => 6 + dmm / 14;
  const ticks = niceTicks(0, maxD, 6).ticks.filter((v) => v <= maxD);
  const pump = m.gno;
  const esp = m.kind === 'prod' && m.esp;
  const nd = m.kind === 'prod' && !esp ? (pump.nd ?? pump.ndTr) : null;
  const rP = rad(c.casings[2].d);
  // подписи справа
  const labels = [];
  if (m.kind === 'prod') labels.push({ y: Y(pump.depth), x0: cx + 6, a: `${esp ? 'УЭЦН' : 'ШГН'} ${pump.size} · ${fmt(pump.depth)} м`, b: `глубина спуска · ${c.tubing}` });
  else labels.push({ y: Y(c.perf[0].top - 30), x0: cx + 10, a: `пакер · ${fmt(c.perf[0].top - 30)} м`, b: c.tubing });
  c.perf.forEach((p) => labels.push({ y: Y(p.top), x0: cx + rP + 14, a: `${p.hz} · перфорация ${fmt(p.top)}–${fmt(p.bot)} м`, b: `${p.date}${p.note ? ' · ' + p.note : ''}` }));
  labels.push({ y: Y(c.bottom), x0: cx + 24, a: `Забой ${fmt(c.bottom)} м`, b: `${c.casings[2].d} мм до ${fmt(c.casings[2].to)} м` });
  labels.sort((p, q) => p.y - q.y);
  labels.forEach((l, i) => { l.ly = i ? Math.max(l.y, labels[i - 1].ly + 30) : l.y; });
  const H = Math.max(height, labels[labels.length - 1].ly + 26);
  return (
    <div ref={box} style={{ height: H }}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label="Схема конструкции скважины">
          <defs>
            <pattern id="wc-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--abai-ui-text-2)" stroke-width="1" opacity=".45" />
            </pattern>
          </defs>
          {ticks.map((v) => <g><line x1="40" x2="46" y1={Y(v)} y2={Y(v)} stroke="var(--abai-viz-axis)" /><text class="viz-tick" x="36" y={Y(v) + 3} text-anchor="end">{fmt(v)}</text></g>)}
          <line x1="46" x2="46" y1={Y(0)} y2={Y(maxD)} stroke="var(--abai-viz-axis)" />
          {c.casings.map((k, i) => {
            const r = rad(k.d), rh = r + (i === 0 ? 3 : 5);
            return (
              <g>
                {k.cem && <><rect x={cx - rh} y={Y(0)} width={rh - r} height={Y(k.to) - Y(0)} fill="url(#wc-hatch)" /><rect x={cx + r} y={Y(0)} width={rh - r} height={Y(k.to) - Y(0)} fill="url(#wc-hatch)" /></>}
                <line x1={cx - r} x2={cx - r} y1={Y(0)} y2={Y(k.to)} stroke="var(--abai-ui-text-2)" stroke-width="2" />
                <line x1={cx + r} x2={cx + r} y1={Y(0)} y2={Y(k.to)} stroke="var(--abai-ui-text-2)" stroke-width="2" />
                <path d={`M${cx - r - 5},${Y(k.to)}h5M${cx + r},${Y(k.to)}h5`} stroke="var(--abai-ui-text-2)" stroke-width="2" />
                {i === 1 && <text class="viz-label viz-label--mu" x={cx - rh - 8} y={Y(k.to) + 4} text-anchor="end">{k.d} мм · {fmt(k.to)} м</text>}
              </g>
            );
          })}
          {c.perf.map((p) => (
            <g>
              <rect x={cx - rP - 14} y={Y(p.top)} width={(rP + 14) * 2} height={Math.max(4, Y(p.bot) - Y(p.top))} fill="var(--abai-viz-norm)" />
              {[0, 0.5, 1].map((k) => { const y = Y(p.top + (p.bot - p.top) * k); return <path d={`M${cx - rP - 12},${y}h10M${cx + rP + 2},${y}h10`} stroke="var(--abai-ui-text-1)" stroke-width="1.5" />; })}
            </g>
          ))}
          {m.kind === 'prod' && (
            <g>
              <line x1={cx} x2={cx} y1={Y(0)} y2={Y(pump.depth)} stroke="var(--abai-ui-text-1)" stroke-width="2" />
              <rect x={cx - 5} y={Y(pump.depth) - (esp ? 26 : 10)} width="10" height={esp ? 34 : 14} rx="2" fill="var(--abai-ui-bg-6)" stroke="var(--abai-ui-text-1)" stroke-width="1.5" />
              {nd != null && <g><path d={`M${cx - rP - 22},${Y(nd)} l-8,-5 v10 z`} fill="var(--abai-ui-text-2)" /><line x1={cx - rP - 22} x2={cx - 4} y1={Y(nd)} y2={Y(nd)} stroke="var(--abai-ui-text-2)" stroke-dasharray="4 3" /><text class="viz-label viz-label--mu" x={cx - rP - 34} y={Y(nd) + 4} text-anchor="end">Нд {fmt(nd)} м · эхолот {pump.echo}</text></g>}
            </g>
          )}
          {m.kind === 'inj' && <g><line x1={cx} x2={cx} y1={Y(0)} y2={Y(c.perf[0].top - 30)} stroke="var(--abai-ui-text-1)" stroke-width="2" /><rect x={cx - rP} y={Y(c.perf[0].top - 30) - 4} width={rP * 2} height="8" fill="var(--abai-ui-text-2)" /></g>}
          <line x1={cx - 24} x2={cx + 24} y1={Y(c.bottom)} y2={Y(c.bottom)} stroke="var(--abai-ui-text-1)" stroke-width="2" />
          {labels.map((l) => (
            <g>
              <path d={`M${l.x0},${l.y}L${LX - 26},${l.y}L${LX - 8},${l.ly}H${LX - 4}`} fill="none" stroke="var(--abai-viz-axis)" />
              <text class="viz-label" x={LX} y={l.ly + 3}>{l.a}</text>
              <text class="viz-label viz-label--mu" x={LX} y={l.ly + 16}>{l.b}</text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}
