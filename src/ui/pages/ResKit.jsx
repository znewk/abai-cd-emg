// Общие элементы экранов «Пласт и ППД» и «Наземная инфраструктура»: строки превью, XY-график по правилам 04 §2,
// шаговое поле ввода, добавление варианта в отклонение (devAct + toast со ссылкой).
import { useRef, useState } from 'preact/hooks';
import { st, role, toast } from '../../state.js';
import { go, href } from '../../router.js';
import { DEV } from '../../data/asset.js';
import { devView, devAct, StageText } from '../dev/devkit.jsx';
import { ChartFrame, Legend, VizTip, useWidth, niceTicks, fmt, withUnit, STATUS, LEVEL_WORD } from '../viz.jsx';
import './Res.css';

export const NB = ' ';
export const u = (v, unit, d = 0) => withUnit(fmt(v, d), unit);

// ---------- Мелкие элементы ----------
export const Mark = ({ level, word }) => (level ? <span class="rk-mark"><i class={`st-mark st-mark--${level}`} />{word !== false && <span>{word || LEVEL_WORD[level]}</span>}</span> : null);
export const WellA = ({ num, children }) => <a class="rk-link" href={href('/well/' + num)} onClick={(e) => e.stopPropagation()}>{children || num}</a>;
export const DevA = ({ id, children }) => <a class="rk-link" href={href('/dev/' + id)} onClick={(e) => e.stopPropagation()}>{children || DEV[id]?.obj}</a>;
export function DevLine({ id }) {
  const d = devView(st.value, id);
  if (!d) return null;
  return (
    <div class="rk-devline">
      <span class="rk-devline__l">Отклонение</span>
      <DevA id={id} />
      <span class="rk-devline__s"><StageText d={d} /> · владелец {d.owner} · срок {d.due}</span>
    </div>
  );
}
// Строка превью: подпись — значение (+ база сравнения)
export const Row = ({ l, children, sub }) => (
  <div class="rk-row"><span class="rk-row__l">{l}</span><span class="rk-row__v">{children}{sub && <small>{sub}</small>}</span></div>
);
// Панель превью справа (400 px)
export function Preview({ title, tag, sub, children, actions }) {
  return (
    <section class="card rk-prev">
      <header class="rk-prev__head">
        <div class="rk-prev__t"><h3>{title}</h3>{tag}</div>
        {sub && <div class="rk-prev__sub">{sub}</div>}
      </header>
      <div class="rk-prev__body">{children}</div>
      {actions && <footer class="rk-prev__foot">{actions}</footer>}
    </section>
  );
}
// Подпись модели: «{Модуль} · {что посчитано} · {статус} · {дата}»
export const ModelSig = ({ children }) => <div class="rk-model">{children}</div>;

// Шаговое поле: значение с кнопками ±step
export function Stepper({ value, onChange, step = 5, min = 0, max = 999, unit, label }) {
  const set = (v) => onChange(Math.max(min, Math.min(max, Math.round(v))));
  return (
    <span class="rk-step" role="group" aria-label={label}>
      <button type="button" class="abai-button abai-button--neutral abai-button--small" onClick={() => set(value - step)} disabled={value <= min} aria-label="Уменьшить">−</button>
      <input class="abai-input rk-step__in num" value={value} inputMode="numeric" onChange={(e) => { const v = parseFloat(String(e.target.value).replace(',', '.')); if (!Number.isNaN(v)) set(v); }} aria-label={label} />
      <button type="button" class="abai-button abai-button--neutral abai-button--small" onClick={() => set(value + step)} disabled={value >= max} aria-label="Увеличить">+</button>
      {unit && <small class="mu">{unit}</small>}
    </span>
  );
}

// ---------- Вариант решения → отклонение ----------
export const devVariants = (devId) => devView(st.value, devId)?.data?.variants || [];
export const hasVariant = (devId, id) => devVariants(devId).some((x) => x.id === id);
export function addVariant(devId, v) {
  if (hasVariant(devId, v.id)) return false;
  devAct(devId, { data: { variants: [...devVariants(devId), v] } }, `Добавлен вариант: ${v.title}`);
  toast({ role: role.value, title: 'Вариант добавлен в отклонение', text: `${DEV[devId]?.obj} · ${v.title}`, actionLabel: 'Открыть отклонение', action: () => go('/dev/' + devId), ms: 10000 });
  return true;
}

// ---------- XY-график (точки и линии на непрерывных осях) ----------
// series: [{ id, name, color, kind:'line'|'dots', dash, width, pts:[{ x, y, title, tip:[[k,v]], level, sel }] }]
// refs: [{ x1, y1, x2, y2, label, dash }] — опорные линии в координатах данных; vlines: [{ x, label }]
export function XYChart({ title, meta, series, refs = [], vlines = [], height = 240, xTitle, yTitle, xFmt = (v) => fmt(v), yFmt = (v) => fmt(v), xLog, xTicks, yTicks, xDom, yDom, table, legend = true, onPick, empty, right }) {
  const box = useRef(null), W = useWidth(box);
  const [hov, setHov] = useState(null);
  const [hidden, setHidden] = useState({});
  const vis = series.filter((s) => !hidden[s.id]);
  const pts = series.flatMap((s) => s.pts);
  const T = (v) => (xLog ? Math.log(v) : v);
  const xsv = pts.map((p) => p.x).concat(refs.flatMap((r) => [r.x1, r.x2])), ysv = pts.map((p) => p.y).concat(refs.flatMap((r) => [r.y1, r.y2]));
  const xt = xTicks ? { lo: xDom ? xDom[0] : xTicks[0], hi: xDom ? xDom[1] : xTicks[xTicks.length - 1], ticks: xTicks } : niceTicks(xDom ? xDom[0] : Math.min(...xsv), xDom ? xDom[1] : Math.max(...xsv), 5);
  const yt = yTicks ? { lo: yTicks[0], hi: yTicks[yTicks.length - 1], ticks: yTicks } : niceTicks(yDom ? yDom[0] : Math.min(...ysv), yDom ? yDom[1] : Math.max(...ysv), 4);
  const pad = { t: 12, r: 60, b: 30, l: 50 };
  const X = (v) => pad.l + ((T(v) - T(xt.lo)) / (T(xt.hi) - T(xt.lo) || 1)) * (W - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - (v - yt.lo) / (yt.hi - yt.lo || 1)) * (height - pad.t - pad.b);
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    let best = null, bd = 28 * 28;
    for (const s of vis) for (const p of s.pts) { const d = (X(p.x) - mx) ** 2 + (Y(p.y) - my) ** 2; if (d < bd) { bd = d; best = { s, p }; } }
    setHov(best);
  };
  const legItems = legend && series.length > 1 ? series.map((s) => ({ id: s.id, name: s.name, color: s.color, kind: s.kind === 'dots' ? 'bar' : s.dash ? 'dash' : 'line' })) : null;
  const tbl = table || { head: ['Серия', xTitle || 'X', yTitle || 'Y'], rows: series.flatMap((s) => s.pts.map((p) => [p.title ? `${s.name} · ${p.title}` : s.name, xFmt(p.x), yFmt(p.y)])) };
  const ends = vis.filter((s) => s.kind !== 'dots' && s.endLabel !== false && s.pts.length).map((s) => ({ s, p: s.pts[s.pts.length - 1] }));
  return (
    <ChartFrame title={title} meta={meta} table={pts.length ? tbl : null} right={right} empty={!pts.length ? empty || 'Нет данных за период' : null}
      legend={legItems && <Legend items={legItems} hidden={hidden} onToggle={(id) => setHidden({ ...hidden, [id]: !hidden[id] })} />}>
      <div ref={box} style={{ position: 'relative', height }}>
        {W > 0 && pts.length > 0 && (
          <svg width={W} height={height} onMouseMove={move} onMouseLeave={() => setHov(null)} onClick={() => hov && onPick && onPick(hov.p, hov.s)} role="img" aria-label={title} style={{ cursor: onPick && hov ? 'pointer' : 'default' }}>
            <g class="viz-grid">{yt.ticks.map((v) => <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} />)}</g>
            {yt.ticks.map((v) => <text class="viz-tick" x={pad.l - 6} y={Y(v) + 3} text-anchor="end">{yFmt(v)}</text>)}
            {xt.ticks.map((v) => <text class="viz-tick" x={X(v)} y={height - pad.b + 14} text-anchor="middle">{xFmt(v)}</text>)}
            <line x1={pad.l} x2={W - pad.r} y1={height - pad.b} y2={height - pad.b} stroke="var(--abai-viz-axis)" />
            {xTitle && <text class="viz-tick" x={W - pad.r} y={height - 2} text-anchor="end">{xTitle}</text>}
            {yTitle && <text class="viz-tick" x={pad.l} y={pad.t - 2} text-anchor="start">{yTitle}</text>}
            {vlines.map((v) => <g><line class="viz-cursor" x1={X(v.x)} x2={X(v.x)} y1={pad.t} y2={height - pad.b} /><text class="viz-tick" x={X(v.x) + 4} y={pad.t + 10}>{v.label}</text></g>)}
            {refs.map((r) => <g><line x1={X(r.x1)} y1={Y(r.y1)} x2={X(r.x2)} y2={Y(r.y2)} stroke={r.color || 'var(--abai-ui-text-2)'} stroke-width="1.5" stroke-dasharray={r.dash === false ? undefined : '4 3'} />{r.label && <text class="viz-label viz-label--mu" x={X(r.x2) + 4} y={Y(r.y2) + 3}>{r.label}</text>}</g>)}
            {vis.map((s) => (
              <g>
                {s.kind !== 'dots' && <path d={s.pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('')} fill="none" stroke={s.color} stroke-width={s.width || 2} stroke-dasharray={s.dash ? '4 3' : undefined} stroke-linejoin="round" stroke-linecap="round" />}
                {s.pts.map((p) => {
                  const show = s.kind === 'dots' || p.level || p.sel || s.markers;
                  if (!show) return null;
                  const c = p.sel ? 'var(--abai-ui-primary)' : p.level ? STATUS[p.level] : s.color;
                  const x = X(p.x), y = Y(p.y);
                  if (p.level === 'dev' && !p.sel) return <path class="viz-dot" d={`M${x},${y - 6}L${x + 5.5},${y + 4}L${x - 5.5},${y + 4}Z`} fill={c} />;
                  return <circle class="viz-dot" cx={x} cy={y} r={p.sel ? 5.5 : s.r || 4} fill={c} />;
                })}
              </g>
            ))}
            {ends.map(({ s, p }) => s.endLabel && <text class="viz-label" x={X(p.x) + 6} y={Y(p.y) + 3}>{s.endLabel}</text>)}
            {hov && <circle cx={X(hov.p.x)} cy={Y(hov.p.y)} r="7" fill="none" stroke="var(--abai-ui-text-1)" stroke-width="1.5" />}
          </svg>
        )}
        {hov && W > 0 && (
          <VizTip x={X(hov.p.x)} y={Math.max(0, Y(hov.p.y) - 70)} w={W} title={hov.p.title || hov.s.name}
            rows={(hov.p.tip || [[xTitle || 'X', xFmt(hov.p.x)], [yTitle || 'Y', yFmt(hov.p.y)]]).map(([n, v]) => ({ name: n, value: v, color: 'transparent' }))} />
        )}
      </div>
    </ChartFrame>
  );
}

// ---------- Горизонтальная полоса загрузки/выполнения (для схем и таблиц) ----------
export function LoadBar({ v, w = 70, warn = 0.75, alarm = 0.9 }) {
  const lv = v > alarm ? 'dev' : v > warn ? 'attn' : null;
  return (
    <span class="rk-load" title={`${fmt(v * 100)} %`}>
      <svg width={w} height="8"><rect width={w} height="8" rx="2" fill="var(--abai-ui-bg-6)" /><rect width={w * warn} height="8" fill="var(--abai-viz-norm)" /><rect y="2" width={Math.max(1, Math.min(1, v) * w)} height="4" rx="1" fill={lv ? STATUS[lv] : 'var(--abai-ui-text-1)'} /></svg>
      <span class="num">{fmt(v * 100)}{NB}%</span>{lv && <i class={`st-mark st-mark--${lv}`} title={LEVEL_WORD[lv]} />}
    </span>
  );
}
