// Гант бригад ТКРС (04 §2.6): строки — бригады, ПРС и КРС раздельными группами; горизонт 10.12–17.12.
// Норма нейтральная: работа — заливка bg-6, план — контур, пауза — серая штриховка; цвет только у НПВ (штриховка danger).
import { useRef, useState } from 'preact/hooks';
import { ChartFrame, VizTip, useWidth, fmt, withUnit } from '../viz.jsx';
import { H0, H1, NOW_T, tLabel, dayStart, dayLabel, NPV_CODE } from './RepModel.jsx';

const TYPE = {
  work: 'Бригада на скважине', plan: 'Следующая заявка', cond: 'План при условии', pause: 'Технологическая пауза', move: 'Переезд', npv: 'НПВ',
};
const STATUS = { work: 'в работе', plan: 'по очереди', cond: 'при условии', pause: 'пауза', move: 'переезд', npv: 'НПВ' };
const LW = 150, RH = 32, GH = 24, TOP = 22;

function Swatch({ type }) {
  const st = { width: 16, height: 10, borderRadius: 2, display: 'inline-block', boxSizing: 'border-box' };
  if (type === 'work') return <i style={{ ...st, background: 'var(--abai-ui-bg-6)' }} />;
  if (type === 'plan') return <i style={{ ...st, border: '1px solid var(--abai-ui-text-2)' }} />;
  if (type === 'cond') return <i style={{ ...st, border: '1px dashed var(--abai-ui-text-2)' }} />;
  if (type === 'pause') return <i class="rep-sw-pause" style={st} />;
  if (type === 'move') return <i style={{ ...st, height: 2, background: 'var(--abai-ui-text-2)' }} />;
  return <i class="rep-sw-npv" style={st} />;
}

export function RepGantt({ rows, sel, onSel, contractor, title = 'График бригад · 10.12–17.12', meta }) {
  const box = useRef(null), W = useWidth(box);
  const [hov, setHov] = useState(null);
  const groups = ['ПРС', 'КРС'].map((k) => ({ k, rows: rows.filter((r) => r.kind === k) })).filter((g) => g.rows.length);
  // вертикальная раскладка
  let y = TOP;
  const lay = [];
  for (const g of groups) {
    lay.push({ group: g.k, y, n: g.rows.filter((r) => !r.ext).length });
    y += GH;
    for (const r of g.rows) { lay.push({ row: r, y }); y += RH; }
  }
  const H = y + 4;
  const labels = [];
  const X = (t) => LW + ((Math.max(H0, Math.min(H1, t)) - H0) / (H1 - H0)) * Math.max(10, W - LW - 8);
  const present = new Set(rows.flatMap((r) => r.segs.map((s) => s.type)));
  const legend = (
    <div class="viz-legend">
      {Object.keys(TYPE).filter((k) => present.has(k)).map((k) => <span class="viz-legend__item" style={{ cursor: 'default' }}><Swatch type={k} />{TYPE[k]}</span>)}
    </div>
  );
  const table = {
    head: ['Бригада', 'Подрядчик', 'Скважина', 'Работа', 'Начало', 'Окончание', 'Статус'],
    rows: rows.flatMap((r) => r.segs.filter((s) => s.type !== 'move').map((s) => [r.crew, r.org, s.well ? s.well : '—', s.type === 'npv' ? `${s.code} · ${s.note}` : s.op || s.label, s.t0 <= H0 ? `до ${dayLabel(0)}` : tLabel(s.t0), tLabel(s.t1), STATUS[s.type] + (s.cond ? ` · ${s.cond}` : '')])),
  };
  const tip = hov && (() => {
    const s = hov.s, r = hov.r;
    const rws = [
      { name: 'Бригада', value: `${r.crew} · ${r.org}` },
      { name: 'Начало', value: s.t0 <= H0 ? 'до 10.12' : tLabel(s.t0) },
      { name: 'Окончание', value: tLabel(s.t1) },
      { name: 'Длительность', value: withUnit(fmt((s.t1 - s.t0) * 24, 0), 'ч') },
    ];
    if (s.type === 'npv') rws.push({ name: 'Код НПВ', value: `${s.code} · ${NPV_CODE[s.code]?.side}` });
    if (s.prio && !contractor) rws.push({ name: 'Темп потерь', value: withUnit(fmt(s.rate, 1), 'т/сут') });
    if (s.prio) rws.push({ name: 'Приоритет', value: String(s.prio) });
    return <VizTip x={hov.x} y={hov.y} w={W} title={s.well ? `скв. ${s.well} · ${s.type === 'npv' ? s.note : s.op || s.label}` : s.label} rows={rws.map((x) => ({ ...x, color: 'transparent' }))} delta={s.cond || s.design || (s.type === 'move' ? 'переезд и монтаж подъёмника' : null)} />;
  })();
  return (
    <ChartFrame title={title} meta={meta} legend={legend} table={table}>
      <div ref={box} style={{ position: 'relative', height: H }}>
        {W > 0 && (
          <svg width={W} height={H} role="img" aria-label={title} onMouseLeave={() => setHov(null)}>
            <defs>
              <pattern id="rep-pause" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill="var(--abai-ui-bg-4)" /><line x1="0" y1="0" x2="0" y2="6" stroke="var(--abai-ui-text-2)" stroke-width="1.5" opacity=".45" />
              </pattern>
              <pattern id="rep-npv" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="5" height="5" fill="var(--abai-ui-bg-6)" /><line x1="0" y1="0" x2="0" y2="5" stroke="var(--abai-ui-danger)" stroke-width="2" />
              </pattern>
            </defs>
            {/* выходные и сетка суток */}
            {Array.from({ length: 8 }, (_, k) => k).map((k) => {
              const x0 = X(dayStart(k)), x1 = X(dayStart(k + 1));
              const dow = (4 + k) % 7; // 10.12.2026 — четверг
              return (
                <g>
                  {(dow === 6 || dow === 0) && <rect x={x0} y={TOP} width={x1 - x0} height={H - TOP} fill="var(--abai-ui-bg-4)" />}
                  <line x1={x0} x2={x0} y1={TOP - 4} y2={H} stroke="var(--abai-viz-grid)" />
                  <text class="viz-tick" x={x0 + 4} y={13}>{['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][dow]} {dayLabel(k)}</text>
                </g>
              );
            })}
            {lay.map((l) => (l.group ? (
              <g>
                <rect x="0" y={l.y} width={W} height={GH} fill="var(--abai-ui-bg-4)" opacity=".6" />
                <text x="8" y={l.y + 16} class="rep-g-group">{l.group} · {l.n} {l.n === 1 ? 'бригада' : l.n < 5 ? 'бригады' : 'бригад'}</text>
              </g>
            ) : (
              <g>
                <line x1="0" x2={W} y1={l.y + RH} y2={l.y + RH} stroke="var(--abai-viz-grid)" />
                <text x="8" y={l.y + 14} class="rep-g-crew">{l.row.crew}</text>
                <text x="8" y={l.y + 26} class="viz-tick">{l.row.org}</text>
                {l.row.segs.map((s) => {
                  if (s.t1 <= H0 || s.t0 >= H1) return null;
                  const x0 = X(s.t0), x1 = X(s.t1), w = Math.max(2, x1 - x0), yy = l.y + 6, on = sel && s.well === sel && s.type !== 'move';
                  const enter = (e) => { const r = e.currentTarget.ownerSVGElement.getBoundingClientRect(); setHov({ s, r: l.row, x: e.clientX - r.left, y: l.y + RH }); };
                  const click = () => s.well && s.type !== 'move' && onSel && onSel(s.well === sel ? null : s.well);
                  if (s.type === 'move') return <g onMouseEnter={enter}><rect x={x0} y={yy} width={w} height="20" fill="transparent" /><line x1={x0 + 1} x2={x1 - 1} y1={yy + 10} y2={yy + 10} stroke="var(--abai-ui-text-2)" stroke-width="2" /></g>;
                  const fill = s.type === 'work' ? 'var(--abai-ui-bg-6)' : s.type === 'pause' ? 'url(#rep-pause)' : s.type === 'npv' ? 'url(#rep-npv)' : 'transparent';
                  const stroke = on ? 'var(--abai-ui-primary)' : s.type === 'plan' || s.type === 'cond' || s.type === 'pause' ? 'var(--abai-ui-text-2)' : 'none';
                  const full = s.type === 'npv' ? '' : s.op && s.type !== 'pause' ? `${s.label} · ${s.op.replace(/^(ПРС|КРС|ГТМ): /, '')}` : s.label;
                  const txt0 = full.length * 6 + 12 <= w ? full : s.label.length * 6 + 12 <= w ? s.label : (s.well && s.well.length * 6.5 + 10 <= w ? s.well : '');
                  if (txt0) labels.push(<text x={x0 + 6} y={yy + 14} class={s.type === 'work' ? 'rep-g-lab' : 'rep-g-lab rep-g-lab--mu'}>{txt0}</text>);
                  return (
                    <g style={{ cursor: s.well ? 'pointer' : 'default' }} onMouseEnter={enter} onClick={click}>
                      <rect x={x0 + 0.5} y={yy} width={w - 1} height="20" rx="3" fill={fill} stroke={stroke} stroke-width={on ? 2 : 1} stroke-dasharray={s.type === 'cond' && !on ? '4 3' : undefined} />
                    </g>
                  );
                })}
              </g>
            )))}
            {labels}
            <line x1={X(NOW_T)} x2={X(NOW_T)} y1={TOP - 4} y2={H} stroke="var(--abai-ui-primary)" stroke-width="1" />
            <text x={X(NOW_T) + 4} y={TOP + 16} class="rep-g-now">сейчас 08:38</text>
          </svg>
        )}
        {tip}
      </div>
    </ChartFrame>
  );
}
