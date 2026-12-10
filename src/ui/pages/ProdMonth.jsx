// «Добыча · Месяц»: накопленным итогом факт / план / прогноз, требуемая среднесуточная, два сценария, факторы.
import { useState } from 'preact/hooks';
import { MONTH, DEC_FACT, REPORT_DAY, mln } from '../../data/asset.js';
import { TrendChart, Bullet, fmt, fmtSigned } from '../viz.jsx';
import { Tabs, Spr } from '../kit.jsx';
import { DeltaWaterfall } from './ProdViz.jsx';

// В asset.js: факторный план-факт с начала месяца (01–09.12), т; метод цепных подстановок; сумма = факт − план на дату (−306)
export const MONTH_FACTORS = [
  { id: 'blk3', label: 'База: блок 3, падение пластового давления', short: 'Блок 3', value: -108 },
  { id: 'grp', label: 'ГТМ: 2 ГРП перенесены на январь', short: 'ГТМ', value: -81 },
  { id: 'base', label: 'База: прочие скважины выше плана', short: 'База прочая', value: 54 },
  { id: 'vns', label: 'Ввод скважины 4588 из бурения досрочно', short: 'Ввод', value: 45 },
  { id: 'ke', label: 'КЭ: простои и ремонты сверх норматива', short: 'КЭ (простои)', value: -131 },
  { id: 'regime', label: 'Режим: ГНО, ПЗП, противодавление в сборе', short: 'Режим и сбор', value: -97 },
  { id: 'low', label: 'Прочие и ниже порога реагирования', short: 'Прочие', value: 12 },
];

const ACT_LINK = ['/repairs?view=queue', '/dev/d-gzu7', '/dev/d-2117', '/well/1088'];
const days = Array.from({ length: MONTH.days }, (_, i) => new Date(2026, 11, i + 1).getTime());
const WA = MONTH.withActions;
const waDay = (i) => (i < MONTH.done + 2 ? MONTH.forecastDay : WA.day); // i — индекс суток (0 = 01.12)

function Chart() {
  const [mode, setMode] = useState('cum');
  const done = MONTH.done, P = MONTH.planDay;
  let s;
  if (mode === 'cum') {
    let c = 0;
    const fact = days.map((x, i) => { if (i < done) { c += DEC_FACT[i] - P; return { x, y: c }; } return { x, y: null }; });
    const c9 = c;
    let b = c9, w = c9;
    const base = days.map((x, i) => { if (i < done - 1) return { x, y: null }; if (i === done - 1) return { x, y: c9 }; b += MONTH.forecastDay - P; return { x, y: b }; });
    const act = days.map((x, i) => { if (i < done - 1) return { x, y: null }; if (i === done - 1) return { x, y: c9 }; w += waDay(i) - P; return { x, y: w }; });
    const need = days.map((x, i) => (i < done - 1 ? { x, y: null } : { x, y: c9 + (i - done + 1) * (MONTH.need - P) }));
    s = [
      { id: 'fact', name: 'Факт', role: 'fact', slot: 1, data: fact },
      { id: 'base', name: 'Прогноз базовый', role: 'forecast', slot: 1, data: base },
      { id: 'act', name: 'Прогноз с мероприятиями', role: 'forecast', slot: 2, data: act },
      { id: 'need', name: `Требуемый темп ${fmt(MONTH.need)} т/сут`, role: 'potential', data: need },
    ];
    return (
      <ChartFrame2 mode={mode} setMode={setMode}>
        <TrendChart title="Отклонение от плана месяца нарастающим итогом, т" meta={`декабрь 2026 · план ${fmt(MONTH.plan)} т · 0 — выполнение плана`}
          series={s} refs={[{ y: 0, label: '' }]} today={done} unit="т" digits={0} height={220} />
      </ChartFrame2>
    );
  }
  s = [
    { id: 'fact', name: 'Факт', role: 'fact', slot: 1, data: days.map((x, i) => ({ x, y: i < done ? DEC_FACT[i] : null })) },
    { id: 'plan', name: 'План', role: 'plan', data: days.map((x) => ({ x, y: P })) },
    { id: 'base', name: 'Прогноз базовый', role: 'forecast', slot: 1, data: days.map((x, i) => ({ x, y: i < done - 1 ? null : i === done - 1 ? DEC_FACT[i] : MONTH.forecastDay })) },
    { id: 'act', name: 'Прогноз с мероприятиями', role: 'forecast', slot: 2, data: days.map((x, i) => ({ x, y: i < done - 1 ? null : i === done - 1 ? DEC_FACT[i] : waDay(i) })) },
    { id: 'need', name: 'Требуемая среднесуточная', role: 'potential', data: days.map((x, i) => ({ x, y: i < done ? null : MONTH.need })) },
  ];
  return (
    <ChartFrame2 mode={mode} setMode={setMode}>
      <TrendChart title="Добыча нефти по суткам, т/сут" meta="декабрь 2026 · с 10.12 — прогноз" series={s} today={done} unit="т/сут" digits={0} height={220} />
    </ChartFrame2>
  );
}
function ChartFrame2({ mode, setMode, children }) {
  return (
    <section class="card">
      <div class="bd pv-rel">
        <div class="pv-chart-switch"><Tabs items={[['cum', 'Нарастающим итогом'], ['day', 'По суткам']]} value={mode} onChange={setMode} /></div>
        {children}
      </div>
    </section>
  );
}

function Scenarios() {
  const rows = [
    { id: 'base', name: 'Базовый', day: `${fmt(MONTH.forecastDay)}`, dayNote: `10–31.12`, fc: MONTH.forecast },
    { id: 'act', name: 'С мероприятиями', day: `${fmt(MONTH.forecastDay)} → ${fmt(WA.day)}`, dayNote: `с ${WA.from}`, fc: WA.forecast },
  ];
  return (
    <section class="card">
      <div class="hd"><div class="grow"><h3>Выполнение плана месяца</h3><div class="sub pv-sub">требуемая среднесуточная на {MONTH.left} сут — {fmt(MONTH.need)} т/сут</div></div></div>
      <div class="bd">
        <div class="pv-bullets">
          <div class="pv-bl"><span class="pv-bl__lab">Прогноз базовый, т/сут</span><Bullet value={MONTH.forecastDay} min={2400} max={2560} target={MONTH.need} level="dev" unit="т/сут" refText={`требуется ${fmt(MONTH.need)} · ${fmtSigned(MONTH.forecastDay - MONTH.need, 0)}`} /></div>
          <div class="pv-bl"><span class="pv-bl__lab">С мероприятиями, т/сут</span><Bullet value={WA.day} min={2400} max={2560} target={MONTH.need} level="attn" unit="т/сут" refText={`требуется ${fmt(MONTH.need)} · ${fmtSigned(WA.day - MONTH.need, 0)}`} /></div>
        </div>
        <table class="tbl pv-sc">
          <thead><tr><th>Сценарий</th><th class="r">Среднесуточная, т/сут</th><th class="r">Прогноз месяца, т</th><th class="r">К плану, т</th><th class="r">%</th><th class="r">млн ₸</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const g = r.fc - MONTH.plan;
              return (
                <tr><td><b>{r.name}</b></td><td class="r num">{r.day} <span class="xs mu">{r.dayNote}</span></td><td class="r num">{fmt(r.fc)}</td>
                  <td class="r num pv-over">{fmtSigned(g)}</td><td class="r num">{fmtSigned((g / MONTH.plan) * 100, 1)}</td><td class="r num">{fmtSigned(mln(g), 1)}</td></tr>
              );
            })}
          </tbody>
        </table>
        <h4 class="pv-h4">Мероприятия сценария</h4>
        <ul class="pv-acts">
          {WA.add.map(([l, v, u], i) => <li><a href={'#' + ACT_LINK[i]}>{l}</a><span class="num">+{fmt(v, 1)} <span class="mu">{u}</span></span></li>)}
        </ul>
        <p class="xs mu pv-sign">Расчёт · потенциал − ожидаемые потери + запуски и ГТМ по графику · 10.12</p>
        <a class="abai-button abai-button--small" href="#/planning?view=month">Прогноз и риски месяца ›</a>
      </div>
    </section>
  );
}

function Factors() {
  const gap = MONTH.factToDate - MONTH.planToDate;
  const steps = [...MONTH_FACTORS.map((f) => ({ ...f, kind: 'step' })), { id: '_t', label: `Факт − план с начала месяца: ${fmt(MONTH.factToDate)} − ${fmt(MONTH.planToDate)}`, short: 'Итог 01–09.12', value: gap, kind: 'total' }];
  return (
    <section class="card">
      <div class="bd">
        <DeltaWaterfall title={`Отклонение месяца от плана по факторам, т · 01–${REPORT_DAY}`} meta="расчёт методом цепных подстановок · 10.12" steps={steps} digits={0} height={200} />
        <Spr><p class="xs mu pv-note">Факторы: база (падение по группам скважин), ГТМ, ввод из бурения, КЭ (простои и ремонты против норматива), режим. Демонстрационные данные.</p></Spr>
      </div>
    </section>
  );
}

export function ProdMonth() {
  return (
    <>
      <Chart />
      <div class="pv-grid2">
        <Scenarios />
        <Factors />
      </div>
    </>
  );
}
