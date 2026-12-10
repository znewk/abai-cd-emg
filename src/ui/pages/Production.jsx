// «Добыча» (/prod): режимы Сутки · Месяц · Потери · Фонд (06a §3.3, 06b §5.4, спецификация 07 §2, §6).
// Сайдбар — только фильтры (СП → ГЗУ, состояние скважин) со счётчиками фасетов; режим — в адресе (?view=).
import './Prod.css';
import { route } from '../../router.js';
import { Module, SideSection } from '../Module.jsx';
import { Tabs } from '../kit.jsx';
import { WELLS, BAL, MONTH, FUND, DATA_AT, REPORT_DAY, mln } from '../../data/asset.js';
import { fmt, fmtSigned } from '../viz.jsx';
import { STATE_FACETS, SPS, prodFilter, prodGo, gzuName } from './ProdCommon.jsx';
import { ProdDay } from './ProdDay.jsx';
import { ProdMonth } from './ProdMonth.jsx';
import { ProdLoss, lossAside } from './ProdLoss.jsx';
import { ProdFund, fundAside, kifFund } from './ProdFund.jsx';

const VIEWS = [['day', 'Сутки'], ['month', 'Месяц'], ['loss', 'Потери'], ['fund', 'Фонд']];
const VIEW_CRUMB = { day: `Сутки ${REPORT_DAY}`, month: 'Декабрь 2026', loss: `Потери за ${REPORT_DAY}`, fund: 'Фонд скважин' };

function metricsOf(view) {
  if (view === 'month') {
    return [
      { label: 'План месяца', value: fmt(MONTH.plan), unit: 'т' },
      { label: `Факт 01–${REPORT_DAY}`, value: fmt(MONTH.factToDate), unit: `т · ${fmtSigned(MONTH.factToDate - MONTH.planToDate)} к плану`, tone: 'warn' },
      { label: 'Прогноз на 31.12', value: fmt(MONTH.forecast), unit: `т · ${fmtSigned(MONTH.gap)}`, tone: 'warn', hint: 'Расчёт: потенциал − ожидаемые потери + запуски и ГТМ по графику' },
    ];
  }
  if (view === 'loss') {
    return [
      { label: `Потери за ${REPORT_DAY}`, value: fmt(BAL.loss), unit: 'т' },
      { label: 'Норматив плана', value: fmt(BAL.normLoss), unit: 'т' },
      { label: 'Сверх норматива', value: fmtSigned(BAL.overNorm), unit: `т · ${fmt(mln(BAL.overNorm), 1)} млн ₸`, tone: 'warn' },
    ];
  }
  if (view === 'fund') {
    const k = kifFund();
    return [
      { label: 'Эксплуатационный фонд', value: fmt(FUND.prod), unit: 'скв.' },
      { label: 'КИФ', value: fmt(k.kif, 2), unit: `· ${k.active} из ${FUND.prod}`, hint: 'Действующий фонд (в работе + простой) / эксплуатационный' },
      { label: 'КЭ по журналу ИСУ', value: fmt(FUND.ke, 2), hint: `Отработанное время / календарное по действующему фонду; телеметрия ИСУ на ${FUND.isu} из ${FUND.prod} скв.` },
    ];
  }
  return [
    { label: 'Жидкость', value: fmt(BAL.liquid), unit: 'м³/сут' },
    { label: 'Обводнённость', value: `${fmt(BAL.wcMass)} % масс.`, unit: `· ${fmt(BAL.wcVol)} % об.`, hint: 'Массовая — по нефти и воде в тоннах; объёмная — по м³' },
    { label: 'Закачка факт / план', value: fmt(BAL.inj.fact), unit: `/ ${fmt(BAL.inj.plan)} м³/сут`, hint: `Компенсация текущая ${BAL.compCur} %, накопленная ${BAL.compAcc} %` },
  ];
}

function Sidebar(view) {
  const f = prodFilter();
  const inState = WELLS.filter(f.inState);
  const inPlace = WELLS.filter(f.inPlace);
  const sp = SPS.find((s) => s.id === f.sp);
  return [
    <SideSection title="Объекты сбора" subtitle="СП → ГЗУ" collapsible={false}
      items={[
        { id: '', label: 'Все СП', meta: `${inState.length} скв.`, active: !f.sp && !f.gzu, onClick: () => prodGo({ sp: null, gzu: null }) },
        ...SPS.map((s) => ({ id: s.id, label: `${s.name} · ${s.gzu.length} ГЗУ`, meta: inState.filter((x) => x.sp === s.id).length, active: f.sp === s.id && !f.gzu, onClick: () => prodGo({ sp: s.id, gzu: null }) })),
      ]} />,
    sp && (
      <SideSection title={`ГЗУ ${sp.name}`} count={sp.gzu.length}
        items={[...sp.gzu].sort((a, b) => +a.id.slice(4) - +b.id.slice(4)).map((g) => ({ id: g.id, label: gzuName(g.id), meta: inState.filter((x) => x.gzu === g.id).length, active: f.gzu === g.id, onClick: () => prodGo({ sp: sp.id, gzu: f.gzu === g.id ? null : g.id }) }))} />
    ),
    view !== 'fund' && <SideSection title="Состояние скважин" collapsible={false}
      items={[
        { id: '', label: 'Все', meta: inPlace.length, active: !f.state, onClick: () => prodGo({ st: null }) },
        ...STATE_FACETS.map((s) => ({ id: s.id, label: s.label, meta: inPlace.filter(s.test).length, active: f.state === s.id, onClick: () => prodGo({ st: f.state === s.id ? null : s.id }) })),
      ]} />,
  ];
}

export function ProductionPage() {
  const q = route.value.query;
  const view = VIEWS.some((v) => v[0] === q.view) ? q.view : 'day';
  const f = prodFilter();
  const aside = view === 'loss' ? lossAside(f) : view === 'fund' ? fundAside(f) : null;
  return (
    <Module title="Добыча" subtitle={`В. Молдабек · сутки ${REPORT_DAY}`} icon="prod"
      sections={view === 'month' ? null : Sidebar(view)}
      crumbs={[['Добыча', '/prod'], [VIEW_CRUMB[view]]]}
      badge={{ label: `Данные на ${DATA_AT}`, tone: 'neutral' }}
      metrics={metricsOf(view)}
      toolbarExtra={<Tabs items={VIEWS} value={view} onChange={(v) => prodGo({ view: v === 'day' ? null : v, cat: null, g: null, fs: null })} />}
      aside={aside && <div class="pv-scope">{aside}</div>}>
      <div class="pv-scope">
        {view === 'day' && <ProdDay f={f} />}
        {view === 'month' && <ProdMonth />}
        {view === 'loss' && <ProdLoss f={f} />}
        {view === 'fund' && <ProdFund f={f} />}
      </div>
    </Module>
  );
}

