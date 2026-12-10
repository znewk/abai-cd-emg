// Общие элементы стартовых экранов ролей (уровень 1): заголовок страницы, строка статуса, блок,
// шкала «факт · план · потенциал», водопад недобора от нуля, воронка результата.
import { useRef, useState } from 'preact/hooks';
import { st, role, mutate, toast } from '../../state.js';
import { go, href } from '../../router.js';
import { BAL, POT_FACTORS, LOSS_GROUPS, FUNNEL, DEV, STAGE, PRICE_T, mln, REPORT_DAY, DATA_AT } from '../../data/asset.js';
import { ChartFrame, VizTip, useWidth, niceTicks, fmt, fmtSigned, withUnit, Legend } from '../viz.jsx';
import { devList } from '../dev/devkit.jsx';
import { formFor } from '../forms.jsx';
import { runAct } from '../../data/works.js';
import { completeTask } from '../../state.js';
import { nodeOf } from '../../engine/exec.js';
import { fmtTime } from '../kit.jsx';
import './Summary.css';

export const NB = ' ';
export const t = (v, d = 0) => withUnit(fmt(v, d), 'т');
export const now = () => fmtTime(st.value.clock);

// ---------- Каркас страницы ----------
export function SumPage({ title, sub, status, children, cls = '' }) {
  return (
    <div class={`sum ${cls}`}>
      <header class="sum-head">
        <div class="sum-head__t">
          <h1 class="sum-title">{title}</h1>
          {sub && <div class="sum-sub">{sub}</div>}
        </div>
        {status && <div class="sum-status">{status}</div>}
      </header>
      {children}
    </div>
  );
}

// Элемент строки статуса: число + подпись; если задан onClick — фильтр (нажатая кнопка)
export function StatusItem({ n, label, on, onClick, tone, title }) {
  if (n === 0 || n == null) return null; // нулевые значения не выводятся
  const body = <>{tone && <i class={`st-mark st-mark--${tone}`} />}<span class="sum-si__l">{label}</span><b class="sum-si__n num">{n}</b></>;
  return onClick
    ? <button type="button" class={`sum-si sum-si--btn ${on ? 'is-on' : ''}`} aria-pressed={!!on} onClick={onClick} title={title}>{body}</button>
    : <span class="sum-si" title={title}>{body}</span>;
}

export function Block({ title, meta, right, children, cls = '', id, foot }) {
  return (
    <section class={`sum-block ${cls}`} id={id}>
      {(title || right) && (
        <header class="sum-block__head">
          {title && <h2 class="sum-block__title">{title}</h2>}
          {meta && <span class="sum-block__meta">{meta}</span>}
          {right && <span class="sum-block__right">{right}</span>}
        </header>
      )}
      <div class="sum-block__body">{children}</div>
      {foot && <footer class="sum-block__foot">{foot}</footer>}
    </section>
  );
}

export const AllLink = ({ to, n, label }) => <a class="sum-all" href={href(to)}>{label || 'Все'}{n != null ? ` ${n}` : ''} →</a>;
export const DevLink = ({ id, children }) => <a class="sum-link" href={href('/dev/' + id)}>{children || DEV[id]?.obj}</a>;
export const WellLink = ({ num }) => <a class="sum-link" href={href('/well/' + num)}>{num}</a>;

// ---------- Шкала «факт · план · потенциал» за сутки ----------
export function ProdScale({ fact = BAL.fact, plan = BAL.plan, pot = BAL.potFact }) {
  const box = useRef(null), W = useWidth(box);
  const lo = Math.floor((fact - (pot - fact) * 0.45) / 20) * 20, hi = Math.ceil((pot + 8) / 10) * 10;
  const P = (v) => 8 + ((v - lo) / (hi - lo)) * (W - 16);
  const H = 58, y0 = 24, bh = 12;
  return (
    <div ref={box} class="sum-scale">
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label={`Факт ${fmt(fact)} т, план ${fmt(plan)} т, потенциал ${fmt(pot)} т`}>
          <rect x={8} y={y0} width={W - 16} height={bh} rx="2" fill="var(--abai-ui-bg-6)" />
          <rect x={8} y={y0 + 2} width={P(fact) - 8} height={bh - 4} rx="1" fill="var(--abai-ui-text-1)"><title>Факт {fmt(fact)} т</title></rect>
          <rect x={P(fact)} y={y0 + 2} width={Math.max(1, P(plan) - P(fact))} height={bh - 4} fill="var(--abai-ui-warning)" opacity=".55"><title>Недобор к плану {fmtSigned(fact - plan)} т</title></rect>
          <rect x={P(plan) - 1} y={y0 - 6} width="2" height={bh + 12} fill="var(--abai-ui-text-1)" />
          <rect x={P(pot) - 1} y={y0 - 6} width="2" height={bh + 12} fill="var(--abai-ui-text-2)" />
          <text class="viz-label" x={P(plan)} y={y0 - 10} text-anchor="middle">план {fmt(plan)}</text>
          <text class="viz-label viz-label--mu" x={Math.min(P(pot), W - 4)} y={y0 - 10} text-anchor="end">потенциал {fmt(pot)}</text>
          <text class="viz-label" x={P(fact)} y={y0 + bh + 16} text-anchor="end">факт {fmt(fact)}</text>
          <text class="viz-label" x={(P(fact) + P(plan)) / 2 + 2} y={y0 + bh + 16} text-anchor="start" style={{ fill: 'var(--abai-viz-warning-text)' }}>▲ {fmtSigned(fact - plan)}</text>
          <text class="viz-tick" x={8} y={y0 + bh + 16}>шкала с {fmt(lo)} т</text>
        </svg>
      )}
    </div>
  );
}

// ---------- Водопад недобора к суточному плану (от нуля = план) ----------
const POT_SHORT = { blk3: 'Блок 3, Ю-II', grp: '2 ГРП на январь', base: 'База', vns: 'Ввод из бурения' };
const GRP_SHORT = { rep: 'Ремонты и ожидание', krs: 'КРС и ГТМ', gdis: 'ГДИС', energy: 'Электро­снабжение', avar: 'Аварии и порывы', vnr: 'Вывод на режим', regime: 'Режим и сбор', low: 'Ниже порога' };
const GRP_TO = { rep: '/dev/d-queue', energy: '/dev/d-f12' };
const lossTo = (g) => GRP_TO[g] || `/prod?view=loss&group=${g}`;

export function GapWaterfall({ height = 190, title, meta, expanded: exp0 = false }) {
  const box = useRef(null), W = useWidth(box);
  const [exp, setExp] = useState(exp0);
  const [hov, setHov] = useState(null);
  const pot = exp
    ? POT_FACTORS.map((f) => ({ id: f.id, part: 'pot', label: POT_SHORT[f.id] || f.label, full: f.label, v: f.value, note: f.note, to: f.dev ? '/dev/' + f.dev : '/prod?view=loss' }))
    : [{ id: 'pot', part: 'pot', label: 'Потенциал ниже плана', full: 'Фактор потенциала: потенциал факт 2 638 против планового 2 648', v: BAL.potDelta, expand: true }];
  const neg = LOSS_GROUPS.filter((g) => g.over > 0).sort((a, b) => b.over - a.over);
  const pos = LOSS_GROUPS.filter((g) => g.over <= 0).sort((a, b) => a.over - b.over);
  const over = [...neg, ...pos].map((g) => ({ id: g.id, part: 'over', label: GRP_SHORT[g.id], full: g.label, v: -g.over, g, to: lossTo(g.id) }));
  const cols = [...pot, ...over];
  let cum = 0;
  for (const c of cols) { c.a = cum; cum += c.v; c.b = cum; }
  cols.push({ id: '_t', total: true, label: 'Недобор к плану', full: `Факт ${fmt(BAL.fact)} − план ${fmt(BAL.plan)}`, v: BAL.gap, a: 0, b: BAL.gap });
  const ys = cols.flatMap((c) => [c.a, c.b]);
  const yt = niceTicks(Math.min(0, ...ys) - 12, Math.max(0, ...ys), 4);
  const LB = 40, GH = 18, pad = { t: GH + 14, r: 10, l: 40 };
  const Y = (v) => pad.t + (1 - (v - yt.lo) / (yt.hi - yt.lo)) * (height - pad.t);
  const cw = W > 0 ? (W - pad.l - pad.r) / cols.length : 0;
  const nPot = pot.length;
  const click = (c) => { if (c.total) return; if (c.expand) { setExp(true); return; } if (c.to) go(c.to); };
  const table = {
    head: ['Фактор', 'т за сутки', 'Пояснение'],
    rows: [...cols.map((c) => [c.full, fmtSigned(c.v, c.total ? 0 : 1), c.g ? `потери ${fmt(c.g.t, 1)} т при нормативе ${fmt(c.g.norm)} т${c.g.over > 0 ? ` · ${fmt(mln(c.g.over), 1)} млн ₸` : ''}` : c.note || ''])],
  };
  return (
    <ChartFrame title={title} meta={meta} table={table}
      right={<button type="button" class="abai-button abai-button--text abai-button--small" onClick={() => setExp(!exp)}>{exp ? 'Свернуть потенциал' : 'Раскрыть потенциал'}</button>}
      legend={<Legend items={[{ id: 'l', name: 'Снижает добычу к плану', color: 'var(--abai-viz-loss)', kind: 'bar' }, { id: 'p', name: 'Увеличивает (экономия норматива, рост базы)', color: 'var(--abai-viz-context)', kind: 'bar' }, { id: 't', name: 'Итог', color: 'var(--abai-viz-total)', kind: 'bar' }]} />}>
      <div ref={box} style={{ position: 'relative', height: height + LB }}>
        {W > 0 && (
          <svg width={W} height={height + LB} role="img" aria-label={title} onMouseLeave={() => setHov(null)}>
            <g class="viz-grid">{yt.ticks.map((v) => <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} />)}</g>
            {yt.ticks.map((v) => <text class="viz-tick" x={pad.l - 6} y={Y(v) + 3} text-anchor="end">{v === 0 ? 'план' : fmtSigned(v)}</text>)}
            {/* группы факторов */}
            {[[0, nPot, `Фактор потенциала ${fmtSigned(BAL.potDelta)}`], [nPot, cols.length - 1, `Потери сверх норматива ${fmtSigned(-BAL.overNorm)}`]].map(([i0, i1, lbl]) => (
              <g>
                <line x1={pad.l + i0 * cw + 4} x2={pad.l + i1 * cw - 4} y1={GH - 2} y2={GH - 2} stroke="var(--abai-viz-axis)" />
                <line x1={pad.l + i0 * cw + 4} x2={pad.l + i0 * cw + 4} y1={GH - 2} y2={GH + 3} stroke="var(--abai-viz-axis)" />
                <line x1={pad.l + i1 * cw - 4} x2={pad.l + i1 * cw - 4} y1={GH - 2} y2={GH + 3} stroke="var(--abai-viz-axis)" />
                <text class="viz-tick" x={pad.l + ((i0 + i1) / 2) * cw} y={GH - 6} text-anchor="middle" style={{ fill: 'var(--abai-ui-text-2)', fontSize: 11 }}>{lbl}</text>
              </g>
            ))}
            {cols.map((c, i) => {
              const x = pad.l + i * cw + cw * 0.18, w = cw * 0.64, on = hov === i;
              const top = Y(Math.max(c.a, c.b)), bot = Y(Math.min(c.a, c.b));
              const fill = c.total ? 'var(--abai-viz-total)' : on ? 'var(--abai-ui-primary)' : c.v < 0 ? 'var(--abai-viz-loss)' : 'var(--abai-viz-context)';
              const lblY = c.v < 0 ? bot + 12 : top - 4;
              return (
                <g style={{ cursor: c.total ? 'default' : 'pointer' }} onMouseEnter={() => setHov(i)} onClick={() => click(c)}>
                  <rect x={pad.l + i * cw} y={pad.t - 8} width={cw} height={height - pad.t + LB + 8} fill="transparent" />
                  <rect x={x} y={top} width={w} height={Math.max(2, bot - top)} rx="2" fill={fill} />
                  {i < cols.length - 1 && <line x1={x + w} x2={x + cw} y1={Y(c.b)} y2={Y(c.b)} stroke="var(--abai-viz-axis)" />}
                  <text class="viz-label" x={x + w / 2} y={lblY} text-anchor="middle">{fmtSigned(c.v, c.total ? 0 : 1)}</text>
                  <foreignObject x={pad.l + i * cw} y={height + 4} width={cw} height={LB - 4}><div class={`viz-collab sum-collab ${c.expand ? 'is-exp' : ''}`}>{c.label}{c.expand ? ' ▸' : ''}</div></foreignObject>
                </g>
              );
            })}
            <line x1={pad.l} x2={W - pad.r} y1={Y(0)} y2={Y(0)} stroke="var(--abai-ui-text-2)" />
          </svg>
        )}
        {hov != null && W > 0 && (() => {
          const c = cols[hov];
          const rows = [{ name: c.total ? 'Итог' : 'Влияние на добычу', value: withUnit(fmtSigned(c.v, 1), 'т'), color: 'transparent' }];
          if (c.g) {
            rows.push({ name: 'Потери за сутки', value: withUnit(fmt(c.g.t, 1), 'т'), color: 'transparent' }, { name: 'Норматив плана', value: withUnit(fmt(c.g.norm), 'т'), color: 'transparent' });
            if (c.g.over > 0) rows.push({ name: 'Сверх норматива', value: withUnit(fmt(mln(c.g.over), 1), 'млн ₸'), color: 'transparent' });
          }
          return <VizTip x={pad.l + hov * cw + cw / 2} y={Y(Math.max(c.a, c.b)) + 10} w={W} title={c.full} rows={rows} delta={c.expand ? 'раскрыть по факторам' : c.note || (c.g ? c.g.owner : null)} />;
        })()}
      </div>
    </ChartFrame>
  );
}

// ---------- Воронка «Результат за месяц» (учитывает действия на показе) ----------
const SI = (id) => STAGE[id]?.i ?? 0;
export function funnelLive(s = st.value) {
  const f = { ...FUNNEL };
  let decided = 0, executed = 0, confirmed = 0, eff = 0;
  for (const d of devList(s)) {
    const o = DEV[d.id];
    if (SI(o.stage) <= SI('decision') && SI(d.stage) >= SI('exec') && !d.outcome) decided++;
    if (SI(o.stage) <= SI('exec') && SI(d.stage) >= SI('effect')) executed++;
    if (SI(o.stage) <= SI('effect') && d.stage === 'closed') { confirmed++; eff += d.effect?.fact || 0; }
  }
  f.decided += decided; f.executed += executed; f.confirmed += confirmed; f.eff = +(f.eff + eff).toFixed(1);
  if (confirmed && f.awaiting) f.awaiting = Math.max(0, f.awaiting - confirmed);
  return f;
}

export function Funnel({ compact }) {
  const f = funnelLive();
  const steps = [['Выявлено', f.found], ['Решено', f.decided], ['Исполнено', f.executed], ['Эффект подтверждён', f.confirmed]];
  return (
    <div class={`sum-funnel ${compact ? 'is-compact' : ''}`}>
      <div class="sum-funnel__steps">
        {steps.map(([l, n], i) => (
          <a class="sum-funnel__step" href={href(i === 3 ? '/measures?view=effect' : '/measures')} title={`${l}: ${n} из ${f.found}`}>
            <span class="sum-funnel__l">{l}</span>
            <b class="sum-funnel__n num">{n}</b>
            <span class="sum-funnel__bar"><i style={{ width: `${(n / f.found) * 100}%` }} /></span>
            {i === 3 && <span class="sum-funnel__eff num">+{fmt(f.eff, 1)}{NB}т/сут · {fmt(mln(f.eff), 1)}{NB}млн ₸/сут</span>}
          </a>
        ))}
      </div>
      <div class="sum-funnel__foot">
        Ждут проверки эффекта: <b class="num">{f.awaiting}</b>, ближайшая {f.nextCheck} · <a class="sum-link" href={href('/measures?view=effect')}>Проверка эффекта →</a>
      </div>
    </div>
  );
}

// ---------- Выполнение поручения регламента (как в ui/Work.jsx) ----------
function specArgs(run, node, s, vals) {
  const f0 = formFor({ run, node, s, v: vals || {} });
  const v = vals || f0.init || {};
  const f = vals ? f0 : formFor({ run, node, s, v });
  const a = (f.actions || [])[0] || {};
  return { decision: a.decision ? a.decision(v) : undefined, choices: a.choices ? a.choices(v) : undefined, data: a.data ? a.data(v) : undefined, dur: a.dur };
}
// it: элемент inboxFor() — 'act' (работы C1/C2) или 'step' (шаг процесса вне сквозных работ)
export function doInbox(it) {
  const me = role.value;
  if (it.kind === 'act') mutate((s) => runAct(s, it.wid, it.aid, { role: me, specOf: specArgs }));
  else {
    const s = st.value, run = s.runs[it.runId];
    const node = run && formNode(run, it.nodeId);
    completeTask(it.runId, it.nodeId, node ? specArgs(run, node, s, null) : {});
  }
}
const formNode = (run, id) => nodeOf(run.proc, id);

// Журнал решений на экране (state.sum): отметки выполнения, утверждения, возвраты
export function sumMark(key, rec) {
  mutate((s) => { s.sum = s.sum || {}; s.sum[key] = { t: s.clock, role: role.value, ...rec }; });
}
export const sumGet = (key, s = st.value) => (s.sum || {})[key];

export { toast, PRICE_T, REPORT_DAY, DATA_AT };
