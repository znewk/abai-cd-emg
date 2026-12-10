// «Качество данных» (/data): замеры ГЗУ, пробы на обводнённость, расхождение оперативной и товарной добычи, телеметрия.
// Сюда ведёт индикатор шапки «Данные на 08:38 · 2 замечания». Действие — повторные замеры в суточное задание НГДУ.
import './Prod.css';
import { route, go } from '../../router.js';
import { st, mutate, role, toast } from '../../state.js';
import { Module, SideSection } from '../Module.jsx';
import { Spr } from '../kit.jsx';
import { WELLS, DQ, BAL, FUND, DATA_AT, REPORT_DAY, STATE_LABEL, devOfWell } from '../../data/asset.js';
import { NODE } from '../../data/field.js';
import { BarRank, Bullet, fmt, fmtSigned } from '../viz.jsx';
import { openAction } from '../dev/ActionDrawer.jsx';

const gzuN = (id) => NODE[id]?.name || '—';
const spN = (id) => NODE[id]?.name || '—';
const noMeas = () => WELLS.filter((x) => x.measAge > 5).sort((a, b) => b.measAge - a.measAge || a.num.localeCompare(b.num));
const oldSample = () => WELLS.filter((x) => x.sampleAge > 30).sort((a, b) => b.sampleAge - a.sampleAge);
const lastDate = (age) => { const d = new Date(2026, 11, 10 - age); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`; };
const SHIFTS = [['10.12 08:00–20:00', 'Смена 10.12, 08:00–20:00'], ['10.12 20:00–08:00', 'Смена 10.12, 20:00–08:00'], ['11.12 08:00–20:00', 'Смена 11.12, 08:00–20:00']];

// Расхождение оперативной и товарной по ГЗУ: распределение −29 т пропорционально факту ГЗУ с поправкой на возраст замера
function accByGzu() {
  const g = {};
  for (const x of WELLS) { if (!x.gzu) continue; const r = (g[x.gzu] = g[x.gzu] || { id: x.gzu, fact: 0, age: 0, n: 0 }); r.fact += x.fact; r.age = Math.max(r.age, x.measAge); r.n++; }
  const list = Object.values(g).filter((r) => r.fact > 0);
  const w = list.map((r) => r.fact * (1 + 0.25 * Math.max(0, r.age - 3)));
  const sw = w.reduce((a, b) => a + b, 0), diff = BAL.sales - BAL.fact;
  list.forEach((r, i) => { r.diff = (diff * w[i]) / sw; r.pct = (r.diff / r.fact) * 100; });
  return list;
}

function planTask(kind, list) {
  const meas = kind === 'meas';
  openAction({
    title: meas ? 'Включить повторные замеры в суточное задание НГДУ' : 'Включить отбор проб в суточное задание НГДУ',
    sub: meas ? `${list.length} скв. без замера ГЗУ более 5 сут, в т. ч. скв. 1305 — ${DQ.w1305.measAge} сут (${DQ.w1305.note.toLowerCase()})` : `${list.length} скв.: проба на обводнённость старше 30 сут`,
    fields: [
      { id: 'shift', label: 'Смена', type: 'select', value: SHIFTS[0][0], options: SHIFTS },
      { id: 'who', label: 'Исполнитель', type: 'select', value: 'НГДУ «Кайнармунайгаз» · операторы ГЗУ', options: [['НГДУ «Кайнармунайгаз» · операторы ГЗУ', 'НГДУ «Кайнармунайгаз» · операторы ГЗУ'], ['НГДУ «Кайнармунайгаз» · лаборатория', 'НГДУ «Кайнармунайгаз» · лаборатория']] },
      { id: 'note', label: 'Указание', type: 'textarea', value: meas ? 'Скв. 1305: проверить подачу на ГЗУ, сверить с телеметрией ИСУ' : '' },
    ],
    submit: 'Включить в задание',
    onSubmit: (v) => {
      mutate((s) => { s.dq = s.dq || {}; s.dq[kind] = { shift: v.shift, who: v.who, ids: list.map((x) => x.id), by: role.value }; });
      toast({ role: role.value, title: meas ? 'Повторные замеры включены в суточное задание' : 'Отбор проб включён в суточное задание', text: `${list.length} скв. · ${v.shift} · ${v.who}`, actionLabel: 'Отменить', action: () => mutate((s) => { delete s.dq[kind]; }) });
    },
  });
}
const cancelTask = (kind) => { mutate((s) => { if (s.dq) delete s.dq[kind]; }); toast({ role: role.value, title: 'Исключено из суточного задания', text: kind === 'meas' ? 'Повторные замеры ГЗУ' : 'Отбор проб' }); };

function TaskState({ kind, list }) {
  const t = (st.value.dq || {})[kind];
  const can = role.value === 'cio' || role.value === 'ngdu';
  if (t) return <span class="row" style={{ gap: 8 }}><span class="abai-tag abai-tag--success">В задании · {t.shift}</span>{can && <button type="button" class="abai-button abai-button--small abai-button--text" onClick={() => cancelTask(kind)}>Отменить</button>}</span>;
  return can ? <button type="button" class="abai-button abai-button--small abai-button--primary" onClick={() => planTask(kind, list)}>{kind === 'meas' ? 'Включить повторные замеры в суточное задание НГДУ' : 'Включить отбор проб в задание'}</button> : null;
}

function Remarks() {
  const n = noMeas();
  return (
    <section class="card">
      <div class="hd"><div class="grow"><h3>Замечания · {DQ.remarks}</h3><div class="sub pv-sub">проверка на {DATA_AT} 10.12</div></div></div>
      <div class="bd dq-rem">
        <div class="dq-rem__it">
          <i class="st-mark st-mark--nodata" />
          <div class="grow"><b>скв. 1305 · нет достоверного замера {DQ.w1305.measAge} сут</b><div class="xs mu">{DQ.w1305.note} · дебит не оценён и не входит в сумму по ГЗУ</div></div>
          <a class="abai-button abai-button--small" href="#/dev/d-1305">Отклонение ›</a>
          <a class="abai-button abai-button--small abai-button--text" href="#/well/1305">Скважина ›</a>
        </div>
        <div class="dq-rem__it">
          <i class="st-mark st-mark--attn" />
          <div class="grow"><b>{n.length} скв. без замера ГЗУ более 5 сут</b><div class="xs mu">дебит переносится по времени работы; погрешность растёт с возрастом замера</div></div>
          <TaskState kind="meas" list={n} />
        </div>
      </div>
    </section>
  );
}

function MeasTable() {
  const list = noMeas();
  const t = (st.value.dq || {}).meas;
  return (
    <section class="card pad0">
      <div class="hd"><div class="grow"><h3>Без замера ГЗУ более 5 сут · {list.length} скв.</h3><div class="sub pv-sub">по возрасту замера · последний дебит — по замеру ГЗУ и времени работы</div></div></div>
      <div class="bd">
        <table class="tbl">
          <thead><tr><th>Скважина</th><th>ГЗУ · СП</th><th>Состояние</th><th class="r">Замер, сут</th><th>Последний замер</th><th class="r">Нефть, т/сут</th><th>Отклонение</th><th>Задание</th></tr></thead>
          <tbody>
            {list.map((x) => {
              const is1305 = x.num === '1305';
              return (
                <tr>
                  <td><a href={`#/well/${x.num}`}><b>{x.num}</b></a></td>
                  <td>{gzuN(x.gzu)} · {spN(x.sp)}</td>
                  <td>{x.st === 'alarm' ? 'ниже техрежима' : STATE_LABEL[x.st]}</td>
                  <td class="r num">{x.measAge}</td>
                  <td class="num">{lastDate(x.measAge)}</td>
                  <td class="r num">{is1305 ? <span class="pv-pending"><i class="st-mark st-mark--nodata" /> не оценено</span> : fmt(x.fact, 1)}</td>
                  <td class="xs">{is1305 ? <>{DQ.w1305.note} · <a href="#/dev/d-1305">отклонение ›</a></> : (() => { const d = devOfWell(x.id); return d ? <a href={`#/dev/${d.id}`}>{d.obj} ›</a> : <span class="mu">—</span>; })()}</td>
                  <td class="xs">{t && t.ids.includes(x.id) ? <span>{t.shift}</span> : <span class="mu">—</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SampleTable() {
  const list = oldSample();
  const byGzu = {};
  for (const x of list) (byGzu[x.gzu] = byGzu[x.gzu] || []).push(x);
  const rows = Object.entries(byGzu).sort((a, b) => b[1].length - a[1].length);
  return (
    <section class="card pad0">
      <div class="hd"><div class="grow"><h3>Проба на обводнённость старше 30 сут · {list.length} скв.</h3><div class="sub pv-sub">ошибка 5 п. п. обводнённости при 75 % меняет нефть скважины на ±20 %</div></div><TaskState kind="sample" list={list} /></div>
      <div class="bd">
        <table class="tbl">
          <thead><tr><th>ГЗУ</th><th class="r">Скв.</th><th>Скважины · возраст пробы, сут</th></tr></thead>
          <tbody>
            {rows.map(([g, ws]) => (
              <tr><td class="nowrap">{gzuN(g)}</td><td class="r num">{ws.length}</td>
                <td class="xs">{ws.map((x, i) => <>{i > 0 && ', '}<a href={`#/well/${x.num}`}>{x.num}</a> <span class="mu">{x.sampleAge}</span></>)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Accounting() {
  const list = accByGzu();
  const diff = BAL.sales - BAL.fact;
  return (
    <section class="card">
      <div class="hd"><div class="grow"><h3>Расхождение оперативной и товарной добычи за {REPORT_DAY}</h3><div class="sub pv-sub">оперативная {fmt(BAL.fact)} т (сумма по скважинам) → товарная {fmt(BAL.sales)} т (СИКН, ЦППН «Кенбай») · качество учёта, не потеря нефти</div></div></div>
      <div class="bd">
        <div class="pv-bl" style={{ marginBottom: 12 }}><span class="pv-bl__lab">Расхождение, % (допуск 2 %)</span><Bullet value={Math.abs(BAL.salesDiff)} min={0} max={3} norm={[0, 2]} unit="%" digits={1} refText={`${fmtSigned(diff)} т · ${fmt(BAL.salesDiff, 1)} % · в допуске`} /></div>
        <BarRank title="Расхождение по ГЗУ, т" meta="распределение по факту ГЗУ с поправкой на возраст замера · расчёт 10.12" limit={10} unit="т" digits={1} labelW={90}
          rows={list.map((r) => ({ id: r.id, label: gzuN(r.id), level: Math.abs(r.pct) > 2 ? 'dev' : null, value: Math.abs(r.diff), extra: `${fmt(r.pct, 1)} %`, sub: [['Факт ГЗУ', `${fmt(r.fact, 1)} т`], ['Расхождение', `${fmt(r.diff, 1)} т`], ['Замер, сут (макс.)', String(r.age)], ['Скважин', String(r.n)]] }))}
          extraHead="% к факту" restLabel={(n, v) => `Ещё ${n} ГЗУ · ${fmt(v, 1)} т`} />
        <Spr><p class="xs mu pv-note">Расхождение распределяется на скважины коэффициентом; порог отклонения по скважине выше погрешности учёта. Допуск 2 % — сверить с регламентом ЭМГ. Демонстрационные данные.</p></Spr>
      </div>
    </section>
  );
}

const TOPICS = [['meas', 'Замеры ГЗУ'], ['sample', 'Пробы на обводнённость'], ['acc', 'Учёт добычи']];

export function DataQualityPage() {
  const t = route.value.query.t || 'all';
  const show = (k) => t === 'all' || t === k;
  const counts = { meas: DQ.noMeas5, sample: DQ.oldSample30, acc: `${fmt(BAL.salesDiff, 1)} %` };
  return (
    <Module title="Качество данных" subtitle={`данные на ${DATA_AT} · ${DQ.remarks} замечания`} icon="data"
      sections={[<SideSection title="Темы" collapsible={false}
        items={[{ id: 'all', label: 'Все', active: t === 'all', onClick: () => go('/data') }, ...TOPICS.map(([k, l]) => ({ id: k, label: l, meta: counts[k], active: t === k, onClick: () => go('/data?t=' + k) }))]} />]}
      crumbs={[['Актив'], ['Качество данных']]}
      badge={{ label: `Данные на ${DATA_AT}`, tone: 'neutral' }}
      metrics={[
        { label: 'Телеметрия ИСУ', value: `${DQ.isu[0]} из ${DQ.isu[1]}`, unit: 'доб. скв.' },
        { label: 'Расходомеры нагнетательных', value: `${DQ.flowmeters[0]} из ${DQ.flowmeters[1]}`, unit: 'скв.', hint: 'Остальные — расчёт по КНС' },
        { label: 'Датчики давления', value: fmt(FUND.pressure), unit: `скв. · ${fmt((FUND.pressure / FUND.prod) * 100, 1)} %` },
      ]}>
      <div class="pv-scope">
        {show('meas') && <Remarks />}
        {show('meas') && <MeasTable />}
        {(show('sample') || show('acc')) && (
          <div class={t === 'all' ? 'pv-grid2' : 'pv-scope'}>
            {show('acc') && <Accounting />}
            {show('sample') && <SampleTable />}
          </div>
        )}
      </div>
    </Module>
  );
}


