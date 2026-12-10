// «Планирование» (/planning): Месяц · БП 2027 · Программа ГТМ · Профиль 5 лет (06a §3.4, спецификация 07 §6).
// Прогнозы — расчёт по кривым падения и графикам работ, не ИИ.
import './Prod.css';
import { route, go } from '../../router.js';
import { st, mutate, role, toast } from '../../state.js';
import { Module } from '../Module.jsx';
import { Tabs, Spr } from '../kit.jsx';
import { MONTH, AHEAD, PLAN27, PROFILE5, INFRA, BAL, DATA_AT, mln } from '../../data/asset.js';
import { TrendChart, Bullet, fmt, fmtSigned } from '../viz.jsx';
import { openAction } from '../dev/ActionDrawer.jsx';
import { StackCols } from './ProdViz.jsx';
import { PlanBP, PlanGtm, oppState } from './PlanOpps.jsx';

const VIEWS = [['month', 'Месяц'], ['bp', 'БП 2027'], ['gtm', 'Программа ГТМ'], ['profile', 'Профиль 5 лет']];
const CRUMB = { month: 'Декабрь 2026', bp: 'Бизнес-план 2027', gtm: 'Программа ГТМ 2027', profile: 'Профиль 2027–2031' };
const total5 = (r) => r.base + r.gtm + r.vns + r.mun;

function metricsOf(view) {
  if (view === 'bp') {
    return [
      { label: 'Цель КМГ на 2027', value: fmt(PLAN27.target), unit: 'т/сут' },
      { label: 'Уровень от потенциала', value: fmt(PLAN27.avg.level), unit: 'т/сут · среднее' },
      { label: 'Разрыв до цели', value: fmtSigned(PLAN27.gap, 1), unit: 'т/сут', tone: 'warn' },
    ];
  }
  if (view === 'gtm') {
    const o = oppState();
    const n = (k) => o.filter((x) => x.status === k).length;
    return [{ label: 'Кандидаты', value: n('cand') }, { label: 'На оценке', value: n('eval') }, { label: 'В программе', value: n('prog') }];
  }
  if (view === 'profile') {
    return [
      { label: 'Мощность ЦППН по жидкости', value: fmt(INFRA.cppnCap.liquid), unit: 'м³/сут' },
      { label: 'Жидкость сейчас', value: fmt(BAL.liquid), unit: 'м³/сут' },
    ];
  }
  return [
    { label: 'План месяца', value: fmt(MONTH.plan), unit: 'т' },
    { label: 'Прогноз на 31.12', value: fmt(MONTH.forecast), unit: `т · ${fmtSigned(MONTH.gap)}`, tone: 'warn' },
    { label: `Требуется на ${MONTH.left} сут`, value: fmt(MONTH.need), unit: 'т/сут' },
  ];
}

// ---------- Месяц: прогноз, требуемая, риски, что ускорить ----------
const effectOf = (t) => { const m = t.match(/\(([+−-])\s?([\d,]+)\s?т/); return m ? (m[1] === '+' ? 1 : -1) * parseFloat(m[2].replace(',', '.')) : null; };
const LEVER_LINK = ['/repairs?view=queue', '/dev/d-gzu7', '/dev/d-2117', '/well/1088'];

function PlanMonth() {
  const WA = MONTH.withActions;
  const items = AHEAD.flatMap((d) => d.items.map((t) => ({ d: d.d, t, e: effectOf(t) })));
  const risks = items.filter((x) => x.e != null && x.e < 0);
  const starts = items.filter((x) => !(x.e != null && x.e < 0));
  const short = MONTH.need - WA.day;
  return (
    <>
      <div class="pv-grid2">
        <section class="card">
          <div class="bd">
            <TrendChart title="Ожидаемая добыча на 7 суток, т/сут" meta="потенциал − ожидаемые потери + запуски по графику · расчёт 10.12" tableHead="Сутки"
              series={[
                { id: 'q', name: 'Ожидаемая добыча', role: 'forecast', slot: 1, data: AHEAD.map((d) => ({ x: d.d, y: d.q })) },
                { id: 'plan', name: 'План', role: 'plan', data: AHEAD.map((d) => ({ x: d.d, y: MONTH.planDay })) },
                { id: 'need', name: 'Требуемая среднесуточная', role: 'potential', data: AHEAD.map((d) => ({ x: d.d, y: MONTH.need })) },
              ]} unit="т/сут" digits={0} height={160} />
          </div>
        </section>
        <section class="card">
          <div class="hd"><div class="grow"><h3>Требуемая среднесуточная против прогноза</h3><div class="sub pv-sub">на {MONTH.left} сут, 10–31.12 · план месяца {fmt(MONTH.plan)} т</div></div></div>
          <div class="bd">
            <div class="pv-bullets">
              <div class="pv-bl"><span class="pv-bl__lab">Прогноз базовый</span><Bullet value={MONTH.forecastDay} min={2400} max={2560} target={MONTH.need} level="dev" unit="т/сут" refText={`требуется ${fmt(MONTH.need)} · ${fmtSigned(MONTH.forecastDay - MONTH.need)} т/сут`} /></div>
              <div class="pv-bl"><span class="pv-bl__lab">С мероприятиями</span><Bullet value={WA.day} min={2400} max={2560} target={MONTH.need} level="attn" unit="т/сут" refText={`с ${WA.from} · ${fmtSigned(WA.day - MONTH.need)} т/сут`} /></div>
            </div>
            <p class="pl-gap">Прогноз с мероприятиями — {fmt(WA.forecast)} т ({fmtSigned(WA.forecast - MONTH.plan)} т, {fmtSigned(mln(WA.forecast - MONTH.plan), 1)} млн ₸). Не закрыто: <b class="pv-over">{fmt(short)} т/сут</b> — нужны дополнительные решения по отклонениям.</p>
            <a class="abai-button abai-button--small" href="#/dev">Отклонения по ожидаемым потерям ›</a>
          </div>
        </section>
      </div>
      <div class="pv-grid2">
        <section class="card pad0">
          <div class="hd"><div class="grow"><h3>Что ускорить</h3><div class="sub pv-sub">мероприятия сценария и их влияние на добычу месяца</div></div></div>
          <div class="bd">
            <table class="tbl">
              <thead><tr><th>Мероприятие</th><th class="r">Эффект</th><th /></tr></thead>
              <tbody>{WA.add.map(([l, v, u], i) => <tr><td>{l}</td><td class="r num nowrap">+{fmt(v, 1)} <span class="xs mu">{u}</span></td><td class="nowrap"><a href={'#' + LEVER_LINK[i]}>Открыть ›</a></td></tr>)}</tbody>
            </table>
          </div>
        </section>
        <section class="card pad0">
          <div class="hd"><div class="grow"><h3>Риски и события на 7 суток</h3><div class="sub pv-sub">плановые отключения, ППР ЦППН, запуски из ремонта</div></div></div>
          <div class="bd">
            <table class="tbl pl-risk">
              <thead><tr><th>Дата</th><th>Событие</th><th class="r">Влияние</th></tr></thead>
              <tbody>
                {risks.map((x) => <tr><td>{x.d}</td><td><span class="pv-pending"><i class="st-mark st-mark--attn" /> Риск · {x.t.replace(/\s*\([^)]*\)\s*$/, '')}</span></td><td class="r num pv-over">{fmtSigned(x.e)} т</td></tr>)}
                {starts.map((x) => <tr><td>{x.d}</td><td>{x.t.replace(/\s*\([^)]*\)\s*$/, '')}</td><td class="r num">{x.e != null ? `${fmtSigned(x.e, 1)} т/сут` : <span class="mu">—</span>}</td></tr>)}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <Spr><p class="xs mu pv-note">Прогноз месяца: потенциал минус ожидаемые потери плюс запуски из ремонта и ГТМ по графику; прогноз 30/60/90 по предиктивной аналитике не показывается. Демонстрационные данные.</p></Spr>
    </>
  );
}

// ---------- Профиль 5 лет ----------
function PlanProfile() {
  const cap = INFRA.cppnCap.liquid;
  const sent = st.value.profile5;
  const r = role.value;
  const data = PROFILE5.map((p) => ({ x: String(p.y), parts: { base: p.base, gtm: p.gtm, vns: p.vns, mun: p.mun }, delta: `итого ${fmt(total5(p))} т/сут · жидкость ${fmt(p.liquidK, 1)} тыс. м³/сут` }));
  const keys = [{ id: 'base', name: 'База', color: 'var(--abai-viz-context)' }, { id: 'gtm', name: 'ГТМ', slot: 1 }, { id: 'vns', name: 'ВНС', slot: 3 }, { id: 'mun', name: 'МУН', slot: 4 }];
  const table = { head: ['Год', 'База', 'ГТМ', 'ВНС', 'МУН', 'Итого, т/сут', 'Жидкость, тыс. м³/сут'], rows: PROFILE5.map((p) => [String(p.y), fmt(p.base), fmt(p.gtm), fmt(p.vns), fmt(p.mun), fmt(total5(p)), fmt(p.liquidK, 1)]) };
  const send = () => openAction({
    title: 'Направить профиль на согласование',
    sub: `Профиль добычи 2027–2031 · ${fmt(total5(PROFILE5[0]))} → ${fmt(total5(PROFILE5[4]))} т/сут · ограничение ЦППН с ${PROFILE5.find((p) => p.liquidK * 1000 > cap)?.y || '—'}`,
    fields: [{ id: 'to', label: 'Адресат', type: 'select', value: 'КМГ', options: [['КМГ', 'КМГ · Департамент разработки'], ['КМГИ', 'КМГИ · экспертиза']] }, { id: 'note', label: 'Комментарий', type: 'textarea', value: '' }],
    submit: 'Направить',
    onSubmit: (v) => { mutate((s) => { s.profile5 = { to: v.to, by: role.value }; }); toast({ role: role.value, title: 'Профиль направлен на согласование', text: `${v.to} · подписание в СЭД` }); },
  });
  return (
    <>
      <div class="pv-grid2">
        <section class="card">
          <div class="bd">
            <StackCols title="Профиль добычи нефти, т/сут" meta="2027–2031 · кривые падения (ДКА), программы ГТМ и ВНС · МУН — сценарий на модели · расчёт 10.12" data={data} keys={keys} unit="т/сут" xHead="Год" table={table} height={210} />
          </div>
        </section>
        <section class="card">
          <div class="hd"><div class="grow"><h3>Узкие места: жидкость против мощности ЦППН «Кенбай»</h3><div class="sub pv-sub">мощность приёма {fmt(cap)} м³/сут · рост обводнённости увеличивает жидкость при падении нефти</div></div></div>
          <div class="bd">
            <div class="pv-bullets">
              <div class="pv-bl"><span class="pv-bl__lab">2026 · факт</span><Bullet value={BAL.liquid} min={0} max={13000} target={cap} unit="м³/сут" refText={`загрузка ${fmt((BAL.liquid / cap) * 100)} %`} /></div>
              {PROFILE5.map((p) => {
                const v = p.liquidK * 1000, k = v / cap;
                const level = k > 1 ? 'dev' : k >= 0.95 ? 'attn' : null;
                return <div class="pv-bl"><span class="pv-bl__lab">{p.y}</span><Bullet value={v} min={0} max={13000} target={cap} level={level} unit="м³/сут" refText={`загрузка ${fmt(k * 100)} %${level === 'dev' ? ' · Отклонение: выше мощности' : level === 'attn' ? ' · На контроле' : ''}`} /></div>;
              })}
            </div>
            <p class="pl-gap">{(() => { const p = PROFILE5.find((x) => x.liquidK * 1000 > cap); return p ? `${p.y}: жидкость ${fmt(p.liquidK, 1)} тыс. м³/сут превышает мощность ЦППН ${fmt(cap / 1000, 1)} тыс. — нужны расширение подготовки или ограничение отборов воды.` : 'Ограничений по приёму жидкости нет.'; })()}</p>
            <div class="pl-foot">
              {(r === 'cio' || r === 'dzo') && (sent ? <span class="xs mu">Направлен на согласование: {sent.to} · подписание в СЭД</span> : <button type="button" class="abai-button abai-button--small abai-button--primary" onClick={send}>Направить профиль на согласование</button>)}
              <a class="abai-button abai-button--small abai-button--text" href="#/infra">Наземная инфраструктура ›</a>
            </div>
          </div>
        </section>
      </div>
      <Spr><p class="xs mu pv-note">Профиль — по ПДиМ 2.0: база по кривым падения, ГТМ и ВНС по программам, МУН — сценарий на модели. Закачка против мощности КНС и энергопотребление — в следующей версии расчёта. Демонстрационные данные.</p></Spr>
    </>
  );
}

export function PlanningPage() {
  const q = route.value.query;
  const view = VIEWS.some((v) => v[0] === q.view) ? q.view : 'month';
  return (
    <Module title="Планирование" icon="target" sections={null}
      crumbs={[['Планирование', '/planning'], [CRUMB[view]]]}
      badge={{ label: `Данные на ${DATA_AT}`, tone: 'neutral' }}
      metrics={metricsOf(view)}
      toolbarExtra={<Tabs items={VIEWS} value={view} onChange={(v) => go('/planning' + (v === 'month' ? '' : '?view=' + v))} />}>
      <div class="pv-scope">
        {view === 'month' && <PlanMonth />}
        {view === 'bp' && <PlanBP />}
        {view === 'gtm' && <PlanGtm />}
        {view === 'profile' && <PlanProfile />}
      </div>
    </Module>
  );
}
