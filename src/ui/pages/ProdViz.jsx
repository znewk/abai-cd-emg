// Графики экранов «Добыча» и «Планирование», которых нет в viz.jsx. Правила те же (04 §2):
// реальные пиксели, нейтральная норма, цвет только у отклонения, подсказка при наведении, «Таблица» в рамке.
import { useRef, useState } from 'preact/hooks';
import { ChartFrame, Legend, VizTip, useWidth, niceTicks, fmt, fmtSigned, withUnit, vz, catColor } from '../viz.jsx';

// ---------- Горизонтальный мост от нуля: потенциал → потери → оперативная → товарная ----------
// rows: [{ id, label, kind: 'total' | 'loss' | 'acc', value, cols: [..] , tip: [[name, value]], hint }]
// cols — дополнительные числовые колонки (заголовки в colsHead). ref — вертикальная линия плана.
export function HBridge({ rows, colsHead = [], planRef: refLine, max, selected, onSelect, title, meta, unit = 'т', digits = 1, table }) {
  const box = useRef(null), BW = useWidth(box);
  const [hov, setHov] = useState(null);
  const hi = max || Math.max(...rows.map((r) => r.value)) * 1.03;
  const ticks = niceTicks(0, hi, 5).ticks.filter((t) => t <= hi);
  const X = (v) => (Math.max(0, Math.min(hi, v)) / hi) * Math.max(10, BW - 8);
  // положение каждого шага
  let cur = 0;
  const geo = rows.map((r) => {
    if (r.kind === 'total') { cur = r.value; return { a: 0, b: r.value }; }
    const g = { a: cur - r.value, b: cur }; cur -= r.value; return g;
  });
  const RH = 24;
  const grid = `minmax(180px, 260px) minmax(0, 1fr) 64px${colsHead.map(() => ' 72px').join('')}`;
  return (
    <ChartFrame title={title} meta={meta} table={table}>
      <div class="pv-hb" style={{ gridTemplateColumns: grid }}>
        <div class="pv-hb__h" />
        <div class="pv-hb__h pv-hb__axis" ref={box}>
          {BW > 0 && <svg width={BW} height="16">{ticks.filter((t) => !refLine || Math.abs(X(t) - X(refLine.value)) > 70).map((t) => <text class="viz-tick" x={Math.min(BW - 14, Math.max(10, X(t)))} y="11" text-anchor="middle">{fmt(t)}</text>)}
            {refLine && <text class="viz-label viz-label--mu" x={Math.min(BW - 4, X(refLine.value) + 4)} y="11" text-anchor={X(refLine.value) > BW - 90 ? 'end' : 'start'}>{refLine.label}</text>}</svg>}
        </div>
        <div class="pv-hb__h r">{unit}</div>
        {colsHead.map((h) => <div class="pv-hb__h r">{h}</div>)}
        {rows.map((r, i) => {
          const g = geo[i], on = selected === r.id || hov === i;
          const fill = r.kind === 'total' ? 'var(--abai-viz-total)' : r.kind === 'acc' ? 'url(#pv-hatch)' : on ? 'var(--abai-ui-primary)' : 'var(--abai-viz-loss)';
          return (
            <div class={`pv-hb__row ${r.kind === 'total' ? 'is-total' : ''} ${onSelect && r.kind === 'loss' ? 'click' : ''} ${selected === r.id ? 'sel' : ''}`}
              onMouseEnter={() => setHov(i)} onMouseLeave={() => setHov(null)} onClick={() => onSelect && r.kind === 'loss' && onSelect(r.id)}>
              <div class="pv-hb__lab" title={r.hint || r.label}>{r.kind !== 'total' && <span class="pv-hb__sign">{r.kind === 'acc' ? '±' : '−'}</span>}{r.label}</div>
              <div class="pv-hb__bar">
                {BW > 0 && (
                  <svg width={BW} height={RH}>
                    <defs><pattern id="pv-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="transparent" /><line x1="0" y1="0" x2="0" y2="5" stroke="var(--abai-ui-text-2)" stroke-width="1.5" /></pattern></defs>
                    {ticks.map((t) => <line x1={X(t)} x2={X(t)} y1="0" y2={RH} stroke="var(--abai-viz-grid)" />)}
                    <rect x={X(g.a)} y="6" width={Math.max(2, X(g.b) - X(g.a))} height="12" rx="2" fill={fill} stroke={r.kind === 'acc' ? 'var(--abai-ui-text-2)' : 'none'} />
                    {refLine && <line class="viz-plan" x1={X(refLine.value)} x2={X(refLine.value)} y1="0" y2={RH} />}
                  </svg>
                )}
                {hov === i && r.tip && BW > 0 && <VizTip x={Math.min(X(g.b), BW - 240)} y={RH} w={BW} title={r.label} rows={r.tip.map(([n, v]) => ({ name: n, value: v, color: 'transparent' }))} delta={r.delta} />}
              </div>
              <div class="pv-hb__v num">{r.kind === 'total' ? fmt(r.value, 0) : fmt(r.value, digits)}</div>
              {colsHead.map((_, k) => <div class="pv-hb__c num">{r.cols?.[k] ?? ''}</div>)}
            </div>
          );
        })}
      </div>
    </ChartFrame>
  );
}

// ---------- Вертикальный каскад отклонения от нуля (знаковый) ----------
// steps: [{ id, label, short, value, kind: 'step' | 'sub' | 'total', hint }]
// Шаг вниз — тёплое плечо расходящейся шкалы, вверх — синее; итоги — серые (04 §1.6, §2.3).
export function DeltaWaterfall({ steps, unit = 'т', digits = 1, height = 200, title, meta, money, onSelect, selected }) {
  const box = useRef(null), W = useWidth(box);
  const [hov, setHov] = useState(null);
  const t = vz();
  let cum = 0;
  const cols = steps.map((s) => {
    if (s.kind === 'sub' || s.kind === 'total') return { ...s, a: 0, b: s.value, v: s.value };
    const c = { ...s, a: cum, b: cum + s.value, v: s.value }; cum += s.value; return c;
  });
  const ys = cols.flatMap((c) => [c.a, c.b]).concat(0);
  const yt = niceTicks(Math.min(...ys), Math.max(...ys), 4);
  const LB = 30, pad = { t: 16, l: 40, r: 8 };
  const Y = (v) => pad.t + (1 - (v - yt.lo) / (yt.hi - yt.lo)) * (height - pad.t - 6);
  const cw = (W - pad.l - pad.r) / cols.length;
  const fillOf = (c, on) => (c.kind !== 'step' ? 'var(--abai-viz-total)' : on ? 'var(--abai-ui-primary)' : c.v < 0 ? 'var(--abai-viz-loss)' : t.divPos[2]);
  const table = { head: ['Фактор', unit], rows: cols.map((c) => [(c.kind !== 'step' ? '= ' : '') + c.label, fmtSigned(c.v, digits)]) };
  return (
    <ChartFrame title={title} meta={meta} table={table}
      legend={<Legend items={[{ id: 'n', name: 'Снижает', color: 'var(--abai-viz-loss)', kind: 'bar' }, { id: 'p', name: 'Увеличивает', color: t.divPos[2], kind: 'bar' }, { id: 't', name: 'Итог', color: 'var(--abai-viz-total)', kind: 'bar' }]} />}>
      <div ref={box} style={{ position: 'relative', height: height + LB }}>
        {W > 0 && (
          <svg width={W} height={height + LB} role="img" aria-label={title} onMouseLeave={() => setHov(null)}>
            <g class="viz-grid">{yt.ticks.map((v) => <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} />)}</g>
            {yt.ticks.map((v) => <text class="viz-tick" x={pad.l - 6} y={Y(v) + 3} text-anchor="end">{fmtSigned(v)}</text>)}
            <line x1={pad.l} x2={W - pad.r} y1={Y(0)} y2={Y(0)} stroke="var(--abai-ui-text-2)" />
            {cols.map((c, i) => {
              const x = pad.l + i * cw + cw * 0.14, w = cw * 0.72, on = hov === i || selected === c.id;
              const top = Math.min(Y(c.a), Y(c.b)), bot = Math.max(Y(c.a), Y(c.b));
              const lblY = c.v < 0 ? bot + 11 : top - 4;
              return (
                <g style={{ cursor: onSelect && c.kind === 'step' ? 'pointer' : 'default' }} onMouseEnter={() => setHov(i)} onClick={() => onSelect && c.kind === 'step' && onSelect(c.id)}>
                  <rect x={pad.l + i * cw} y={pad.t} width={cw} height={height - pad.t} fill="transparent" />
                  <rect x={x} y={top} width={w} height={Math.max(2, bot - top)} rx="2" fill={fillOf(c, on)} />
                  {i < cols.length - 1 && c.kind === 'step' && <line x1={x + w} x2={x + cw} y1={Y(c.b)} y2={Y(c.b)} stroke="var(--abai-viz-axis)" />}
                  <text class="viz-label" x={x + w / 2} y={Math.min(height - 2, Math.max(pad.t - 4, lblY))} text-anchor="middle" style={{ fontSize: cw < 44 ? '10px' : undefined }}>{fmtSigned(c.v, Math.abs(c.v) >= 100 ? 0 : digits)}</text>
                  <foreignObject x={pad.l + i * cw} y={height + 2} width={cw} height={LB - 2}><div class={`viz-collab ${c.kind !== 'step' ? 'pv-collab-total' : ''}`}>{c.short || c.label}</div></foreignObject>
                </g>
              );
            })}
          </svg>
        )}
        {hov != null && W > 0 && (() => {
          const c = cols[hov];
          return <VizTip x={pad.l + hov * cw + cw / 2} y={8} w={W} title={c.label}
            rows={[{ name: c.kind === 'step' ? 'Влияние' : 'Итог', value: withUnit(fmtSigned(c.v, digits), unit), color: 'transparent' }, ...(money && c.v < 0 && c.money !== false ? [{ name: 'В деньгах', value: money(-c.v), color: 'transparent' }] : [])]} delta={c.hint} />;
        })()}
      </div>
    </ChartFrame>
  );
}

// ---------- Потери против норматива по группам (Парето) ----------
// rows: [{ id, label, t, norm, n, money, sub: [{ id, label, t, n }] }]; сортировка по превышению норматива
export function ParetoNorm({ rows, open, onOpen, selected, onSelect, unit = 'т', title, meta }) {
  const box = useRef(null), BW = useWidth(box);
  const [hov, setHov] = useState(null);
  const max = Math.max(...rows.map((r) => Math.max(r.t, r.norm))) * 1.05;
  const X = (v) => (v / max) * Math.max(10, BW - 4);
  const ticks = niceTicks(0, max, 4).ticks.filter((t) => t <= max);
  const table = { head: ['Группа · категория', `Потери, ${unit}`, `Норматив, ${unit}`, `Сверх, ${unit}`, 'млн ₸'],
    rows: rows.flatMap((r) => [[r.label, fmt(r.t, 1), fmt(r.norm, 0), fmtSigned(r.t - r.norm, 1), r.t > r.norm ? fmt(r.money, 1) : '—'], ...r.sub.map((c) => ['  · ' + c.label, fmt(c.t, 1), '', '', ''])]) };
  const RH = 26;
  const bar = (v, norm, on, h = 14) => (
    <svg width={BW} height={RH}>
      {ticks.map((t) => <line x1={X(t)} x2={X(t)} y1="0" y2={RH} stroke="var(--abai-viz-grid)" />)}
      <rect x="0" y={(RH - h) / 2} width={Math.max(2, X(Math.min(v, norm ?? v)))} height={h} rx="2" fill={on ? 'var(--abai-ui-primary)' : 'var(--abai-viz-context)'} />
      {norm != null && v > norm && <rect x={X(norm)} y={(RH - h) / 2} width={Math.max(2, X(v) - X(norm))} height={h} rx="2" fill={on ? 'var(--abai-ui-primary)' : 'var(--abai-viz-loss)'} />}
      {norm != null && norm > 0 && <rect x={X(norm) - 1} y="2" width="2" height={RH - 4} fill="var(--abai-ui-text-1)" />}
    </svg>
  );
  return (
    <ChartFrame title={title} meta={meta} table={table}
      legend={<Legend items={[{ id: 'n', name: 'В пределах норматива', color: 'var(--abai-viz-context)', kind: 'bar' }, { id: 'o', name: 'Сверх норматива', color: 'var(--abai-viz-loss)', kind: 'bar' }, { id: 'm', name: 'Норматив', color: 'var(--abai-ui-text-1)', kind: 'line' }]} />}>
      <div class="pv-pn">
        <div class="pv-pn__head">
          <span>Группа потерь</span><span ref={box} class="pv-pn__axis">{BW > 0 && <svg width={BW} height="14">{ticks.map((t) => <text class="viz-tick" x={Math.min(BW - 10, Math.max(6, X(t)))} y="10" text-anchor="middle">{fmt(t)}</text>)}</svg>}</span>
          <span class="r">Потери, {unit}</span><span class="r">Норматив</span><span class="r">Сверх</span><span class="r">млн ₸</span>
        </div>
        {rows.map((r) => {
          const over = r.t - r.norm, isOpen = open === r.id;
          return (
            <>
              <div class={`pv-pn__row click ${isOpen ? 'is-open' : ''}`} onClick={() => onOpen(isOpen ? null : r.id)} onMouseEnter={() => setHov(r.id)} onMouseLeave={() => setHov(null)} title={r.hint}>
                <span class="pv-pn__lab"><i class="pv-caret">{isOpen ? '▾' : '▸'}</i>{r.label}</span>
                <span>{BW > 0 && bar(r.t, r.norm, hov === r.id)}</span>
                <span class="r num b">{fmt(r.t, 1)}</span>
                <span class="r num mu">{fmt(r.norm, 0)}</span>
                <span class={`r num ${over > 0 ? 'pv-over' : 'mu'}`}>{fmtSigned(over, 1)}</span>
                <span class="r num">{over > 0 ? fmt(r.money, 1) : '—'}</span>
              </div>
              {isOpen && r.sub.map((c) => (
                <div class={`pv-pn__row pv-pn__sub click ${selected === c.id ? 'sel' : ''}`} onClick={() => onSelect(selected === c.id ? null : c.id)}>
                  <span class="pv-pn__lab">{c.label}</span>
                  <span>{BW > 0 && bar(c.t, null, selected === c.id, 8)}</span>
                  <span class="r num">{fmt(c.t, 1)}</span>
                  <span class="r xs mu" style={{ gridColumn: 'span 3' }}>{c.n ? `${c.n} скв.` : ''}{c.dev ? ' · отклонение' : ''} ›</span>
                </div>
              ))}
            </>
          );
        })}
      </div>
    </ChartFrame>
  );
}

// ---------- Стековые колонки от нуля с линией уровня и целью ----------
// data: [{ x, parts: { key: value }, mark }]; keys: [{ id, name, slot, color }]; mark — уровень (засечка), refs — линии
export function StackCols({ data, keys, mark, refs = [], height = 220, unit = '', digits = 0, title, meta, table, xHead = 'Период' }) {
  const box = useRef(null), W = useWidth(box);
  const [hov, setHov] = useState(null);
  const [hidden, setHidden] = useState({});
  // положительные части складываются вверх от нуля, отрицательные — вниз (например, нормативные потери)
  const pos = data.map((d) => keys.reduce((a, k) => a + (hidden[k.id] ? 0 : Math.max(0, d.parts[k.id] || 0)), 0));
  const neg = data.map((d) => keys.reduce((a, k) => a + (hidden[k.id] ? 0 : Math.min(0, d.parts[k.id] || 0)), 0));
  const yt = niceTicks(Math.min(0, ...neg), Math.max(...pos, ...refs.map((r) => r.y), ...(mark ? data.map((d) => d.mark) : [])) * 1.02, 4);
  const pad = { t: 10, l: 48, r: 96 };
  const Y = (v) => pad.t + (1 - (v - yt.lo) / (yt.hi - yt.lo)) * (height - pad.t);
  const cw = (W - pad.l - pad.r) / data.length;
  const col = (k, i) => k.color || catColor(k.slot || i + 1);
  const tbl = table || { head: [xHead, ...keys.map((k) => k.name), ...(mark ? [mark.name] : [])], rows: data.map((d) => [d.x, ...keys.map((k) => fmt(d.parts[k.id], digits)), ...(mark ? [fmt(d.mark, digits)] : [])]) };
  return (
    <ChartFrame title={title} meta={meta} table={tbl}
      legend={<Legend items={[...keys.map((k, i) => ({ id: k.id, name: k.name, color: col(k, i), kind: 'bar' })), ...(mark ? [{ id: '_m', name: mark.name, color: 'var(--abai-ui-text-1)', kind: 'line' }] : []), ...refs.map((r) => ({ id: '_r' + r.y, name: r.name || r.label, color: 'var(--abai-ui-text-2)', kind: 'dash' }))]}
        hidden={hidden} onToggle={(id) => !id.startsWith('_') && setHidden({ ...hidden, [id]: !hidden[id] })} />}>
      <div ref={box} style={{ position: 'relative', height: height + 22 }}>
        {W > 0 && (
          <svg width={W} height={height + 22} onMouseLeave={() => setHov(null)} role="img" aria-label={title}>
            <g class="viz-grid">{yt.ticks.map((v) => <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} />)}</g>
            {yt.ticks.map((v) => <text class="viz-tick" x={pad.l - 6} y={Y(v) + 3} text-anchor="end">{fmt(v)}</text>)}
            {data.map((d, i) => {
              let acc = 0, accN = 0;
              const x = pad.l + i * cw + cw * 0.15, w = Math.min(cw * 0.7, 40);
              return (
                <g onMouseEnter={() => setHov(i)}>
                  <rect x={pad.l + i * cw} y={pad.t} width={cw} height={height - pad.t} fill="transparent" />
                  {keys.map((k, j) => {
                    if (hidden[k.id]) return null;
                    const v = d.parts[k.id] || 0;
                    if (v < 0) { const y0 = Y(accN), y1 = Y(accN + v); accN += v; return <rect x={x} y={y0 + 1} width={w} height={Math.max(0, y1 - y0 - 1)} fill={col(k, j)} opacity={hov === i ? 1 : 0.85} />; }
                    const y0 = Y(acc), y1 = Y(acc + v); acc += v;
                    return <rect x={x} y={y1} width={w} height={Math.max(0, y0 - y1 - (v > 0 ? 1 : 0))} fill={col(k, j)} opacity={hov === i ? 1 : 0.85} />;
                  })}
                  {mark && <rect x={x - 3} y={Y(d.mark) - 1} width={w + 6} height="2" fill="var(--abai-ui-text-1)" />}
                  <text class="viz-tick" x={x + w / 2} y={height + 15} text-anchor="middle">{d.x}</text>
                </g>
              );
            })}
            {refs.map((r) => <g><line class="viz-plan" x1={pad.l} x2={W - pad.r} y1={Y(r.y)} y2={Y(r.y)} /><text class="viz-label viz-label--mu" x={W - pad.r + 6} y={Y(r.y) + 3}>{r.label}</text></g>)}
            <line x1={pad.l} x2={W - pad.r} y1={Y(0)} y2={Y(0)} stroke="var(--abai-ui-text-2)" />
          </svg>
        )}
        {hov != null && W > 0 && <VizTip x={pad.l + hov * cw + cw / 2} y={4} w={W} title={data[hov].x}
          rows={[...keys.filter((k) => !hidden[k.id]).map((k) => ({ name: k.name, value: withUnit(fmt(data[hov].parts[k.id], digits), unit), color: col(k, keys.indexOf(k)) })), ...(mark ? [{ name: mark.name, value: withUnit(fmt(data[hov].mark, digits), unit), color: 'var(--abai-ui-text-1)' }] : [])]}
          delta={data[hov].delta} />}
      </div>
    </ChartFrame>
  );
}
