// «Мероприятия и эффект» (уровень 2, без сайдбара): В исполнении · Проверка эффекта · Журнал решений · Программы.
// Своей карточки у мероприятия нет: строка ведёт в карточку отклонения (/dev/<id>) или объекта.
import './Rep.css';
import { st, role } from '../../state.js';
import { go, href, route } from '../../router.js';
import { Module } from '../Module.jsx';
import { Tabs, fmtWhen, Spr } from '../kit.jsx';
import { fmt, fmtSigned } from '../viz.jsx';
import { devList, Due, StageText } from '../dev/devkit.jsx';
import { DATA_AT, BLK3, QUEUE_SUM, DEV } from '../../data/asset.js';
import { WORKS, workState } from '../../data/works.js';
import { roleOf } from '../../data/catalog.js';
import { T0 } from '../../engine/exec.js';
import { HIST_SIG, MTYPE, FUNNEL, E1342, dstr } from './MeasModel.jsx';
import { EffectView } from './MeasEffect.jsx';
import { ProgView } from './MeasProg.jsx';

const VIEWS = [['exec', 'В исполнении'], ['effect', 'Проверка эффекта'], ['log', 'Журнал решений'], ['prog', 'Программы']];

// Решение и ожидаемый эффект по отклонениям в исполнении
const EXEC_INFO = {
  'd-rupt': { what: 'замена участка выкидной линии ГЗУ-12, перезапуск 3 скв.', who: 'НГДУ «Кайнармунайгаз»', eff: (d) => `восстановление ${fmt(d.rate, 1)} т/сут`, type: 'Восстановление после аварии' },
  'd-queue': { what: 'очередь ремонтов по ожидаемым потерям', who: 'Подрядчики А, Б · бригады ПРС', eff: () => `потери до начала ремонта −${fmt(QUEUE_SUM.saving, 1)} т`, type: 'Ремонты' },
  'd-blk3': { what: 'ремонт водовода к 4530, ОПЗ 4521, перераспределение закачки из блока 2', who: 'Департаменты ЭМГ, НГДУ', eff: () => `+${BLK3.effect.p50} т/сут через ${BLK3.effect.after} (${BLK3.effect.lo}–${BLK3.effect.hi})`, type: 'ППД' },
  'd-2117': { what: 'замена УЭЦН по дизайну ПГНО', who: 'Подрядчик ТКРС · ПРС', eff: (d) => `восстановление ${fmt(d.rate, 1)} т/сут`, type: 'Восстановление после ПРС' },
  'd-gzu7': { what: 'промывка коллектора ГЗУ-7 → СП-2', who: 'НГДУ «Кайнармунайгаз»', eff: (d) => `−${fmt(d.rate, 1)} т/сут потерь`, type: 'Режим и сбор' },
  'd-pzp': { what: 'промывки и ОПЗ по кандидатам', who: 'Департаменты ЭМГ, подрядчик ТКРС', eff: (d) => `+${fmt(d.rate, 1)} т/сут`, type: 'ГТМ' },
  'd-gno': { what: 'режимы ГНО по расчёту ПГНО', who: 'ЦИО ЭМГ, НГДУ', eff: (d) => `+${fmt(d.rate, 1)} т/сут`, type: 'Режим' },
  'd-f12': { what: 'ревизия ВЛ-6 кВ, замена изоляторов, АВР на ТП', who: 'Служба энергетики ЭМГ', eff: () => 'отключений фидера 12: 0 за 30 сут', type: 'Энергетика' },
};
const EXECUTOR = { prs: 'Подрядчик ТКРС · ПРС', regime: 'НГДУ «Кайнармунайгаз»', gtm: 'Подрядчик ТКРС · КРС', ppd: 'НГДУ · цех ППД', energy: 'Служба энергетики ЭМГ' };

function ExecView() {
  const s = st.value;
  const devs = devList(s).filter((d) => d.stage === 'exec');
  const hist = HIST_SIG.filter((h) => h.decided && !h.executed);
  const rows = [
    ...devs.map((d) => {
      const I = EXEC_INFO[d.id] || { what: d.sub, who: d.owner, eff: (x) => `${fmt(x.rate, 1)} т/сут`, type: '—' };
      return { key: d.id, obj: d.obj, to: `/dev/${d.id}`, what: I.what, who: I.who, due: <Due d={d} />, eff: I.eff(d), type: I.type, stage: <StageText d={d} /> };
    }),
    ...hist.map((h) => ({ key: h.id, obj: h.obj, to: h.to, what: h.what, who: EXECUTOR[h.type], due: dstr(h.decidedDay + 7), eff: MTYPE[h.type].restore ? `восстановление ${fmt(h.exp, 1)} т/сут` : `${fmtSigned(h.exp, 1)} т/сут`, type: MTYPE[h.type].label, stage: <span>Исполнение · решение {h.decidedAt}</span> })),
  ];
  return (
    <section class="card rep-card">
      <header class="rep-card__hd">
        <div class="grow">
          <h3>Мероприятия в исполнении · {rows.length}</h3>
          <div class="rep-card__sub">по отклонениям и решениям за 30 сут · ожидаемый эффект ремонтов — восстановление добычи, не дополнительная добыча</div>
        </div>
      </header>
      {rows.length ? (
        <div class="rep-tbl-wrap">
          <table class="tbl meas-tbl">
            <thead><tr><th>Объект</th><th>Решение</th><th>Тип</th><th>Исполнитель</th><th>Срок</th><th class="r">Ожидаемый эффект</th><th>Статус</th></tr></thead>
            <tbody>
              {rows.map((x) => (
                <tr class="click" onClick={() => go(x.to)}>
                  <td class="b"><a class="rep-well" href={href(x.to)} onClick={(e) => e.stopPropagation()}>{x.obj}</a></td>
                  <td>{x.what}</td>
                  <td>{x.type}</td>
                  <td>{x.who}</td>
                  <td class="nowrap">{x.due}</td>
                  <td class="r num nowrap">{x.eff}</td>
                  <td>{x.stage}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div class="abai-empty-state">Мероприятий в исполнении нет · данные на {DATA_AT}</div>}
    </section>
  );
}

// ---------- Журнал решений ----------
const DEV_BASIS = {
  'd-1342': E1342.model, 'd-queue': 'расчёт очереди по ожидаемым потерям · 10.12', 'd-blk3': BLK3.effect.model,
  'd-2117': 'ПГНО · медиана по 38 аналогам, МРП 300–450 сут · расчёт 10.12', 'd-gno': 'ПГНО · режимы 14 скв. · расчёт 09.12',
  'd-gzu7': 'Расчёт нефтесбора · демонстрационный', 'd-pzp': 'расчёт по снижению коэффициента продуктивности',
};
const WORK_BASIS = { C1: BLK3.effect.model, C2: 'ПГНО · медиана по 38 аналогам, МРП 300–450 сут · расчёт 10.12' };
const WORK_DEV = { C1: 'd-blk3', C2: 'd-2117' };

function logRows(s) {
  const out = [];
  for (const d of devList(s)) {
    for (const e of d.log) {
      out.push({ t: e.t, when: fmtWhen(e.t, T0), who: roleOf(e.role).name, obj: d.obj, to: `/dev/${d.id}`, what: e.text, basis: DEV_BASIS[d.id] || '—', res: /отмен/i.test(e.text) ? 'Отменено' : 'Принято' });
    }
  }
  for (const wid of ['C1', 'C2']) {
    const ws = workState(s, wid);
    if (!ws.exists) continue;
    for (const [aid, a] of Object.entries(WORKS[wid].acts)) {
      const x = ws.acts[aid];
      if (!x.done || !x.t) continue;
      out.push({ t: x.t, when: fmtWhen(x.t, T0), who: roleOf(x.by || a.role).name, obj: DEV[WORK_DEV[wid]].obj, to: `/dev/${WORK_DEV[wid]}`, what: a.btn ? `${a.btn}: ${a.title.charAt(0).toLowerCase()}${a.title.slice(1)}` : a.title, basis: WORK_BASIS[wid], res: 'Принято' });
    }
  }
  for (const h of HIST_SIG) {
    if (!(h.decided || h.rejected) || h.decidedDay < 0) continue;
    const hh = 9 + ((h.i * 3) % 9), mm = (h.i * 17) % 60;
    const t = new Date(2026, 10, 10 + h.decidedDay, hh, mm).getTime();
    out.push({ t, when: `${h.decidedAt} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, who: h.who, obj: h.obj, to: h.to, what: h.what, basis: h.basis, res: h.rejected ? 'Отклонено' : 'Принято', note: h.rejectText });
  }
  // Решение по скв. 1342 (до проверки эффекта): основание — расчёт ПГНО
  out.push({ t: new Date(2026, 10, 18, 10, 20).getTime(), when: '18.11 10:20', who: 'ЦИО ЭМГ', obj: DEV['d-1342'].obj, to: '/dev/d-1342', what: 'смена УЭЦН на больший типоразмер; ожидаемый эффект +2,0 т/сут', basis: E1342.model, res: 'Принято' });
  return out.sort((a, b) => b.t - a.t);
}

function LogView() {
  const s = st.value;
  const q = route.value.query;
  const f = ['all', 'ok', 'no'].includes(q.f) ? q.f : 'all';
  const all = logRows(s);
  const rows = all.filter((x) => (f === 'all' ? true : f === 'ok' ? x.res === 'Принято' : x.res !== 'Принято'));
  return (
    <section class="card rep-card">
      <header class="rep-card__hd">
        <div class="grow">
          <h3>Журнал решений · 10.11–10.12</h3>
          <div class="rep-card__sub">{all.length} записей · кто, что, когда, на основании какого расчёта · для атрибуции эффекта</div>
        </div>
        <Tabs items={[['all', 'Все'], ['ok', 'Принято'], ['no', 'Отклонено и отменено']]} value={f} onChange={(v) => go(`/measures?view=log&f=${v}`)} />
      </header>
      {rows.length ? (
        <div class="rep-tbl-wrap">
          <table class="tbl meas-tbl">
            <thead><tr><th>Когда</th><th>Кто</th><th>Объект</th><th>Решение</th><th>Основание (расчёт)</th><th>Итог</th></tr></thead>
            <tbody>
              {rows.map((x) => (
                <tr class="click" onClick={() => go(x.to)}>
                  <td class="nowrap">{x.when}</td>
                  <td>{x.who}</td>
                  <td class="b"><a class="rep-well" href={href(x.to)} onClick={(e) => e.stopPropagation()}>{x.obj}</a></td>
                  <td>{x.what}</td>
                  <td><span class="meas-type">{x.basis}</span></td>
                  <td>{x.res}{x.note && <div class="meas-type">{x.note}</div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div class="abai-empty-state">По выбранным условиям ничего нет<button type="button" class="abai-button abai-button--text abai-button--small" onClick={() => go('/measures?view=log')}>Сбросить фильтры</button></div>
      )}
    </section>
  );
}

export function MeasuresPage() {
  const s = st.value;
  const r = role.value;
  if (r === 'contractor') {
    return <div class="abai-empty-state" style={{ minHeight: 240 }}>Нет доступа к этому разделу. Владелец: ЦИО ЭМГ<button type="button" class="abai-button abai-button--small" onClick={() => go('/')}>На главную</button></div>;
  }
  const q = route.value.query;
  const view = VIEWS.some(([k]) => k === q.view) ? q.view : 'exec';
  const execN = devList(s).filter((d) => d.stage === 'exec').length + HIST_SIG.filter((h) => h.decided && !h.executed).length;
  const closed1342 = devList(s).find((d) => d.id === 'd-1342')?.stage === 'closed';
  const metrics = [
    { label: 'В исполнении', value: execN },
    { label: 'К проверке эффекта', value: FUNNEL.awaiting + (closed1342 ? 0 : 1), unit: closed1342 ? '' : 'в т. ч. сегодня 1' },
    { label: 'Эффект подтверждён · 30 сут', value: FUNNEL.confirmed + (closed1342 ? 1 : 0), unit: 'мероприятий' },
  ];
  return (
    <Module title="Мероприятия и эффект" crumbs={[['Мероприятия и эффект']]} badge={{ label: `Данные на ${DATA_AT}`, tone: 'neutral', dot: false }}
      metrics={metrics} toolbarExtra={<Tabs items={VIEWS} value={view} onChange={(v) => go(`/measures?view=${v}`)} />}>
      {view === 'exec' && <ExecView />}
      {view === 'effect' && <EffectView />}
      {view === 'log' && <LogView />}
      {view === 'prog' && <ProgView />}
      <Spr><p class="rep-spr">Справка: мероприятия — решения по отклонениям и возможностям; эффект подтверждается к базовой кривой в срок по типу мероприятия. Данные демонстрационные.</p></Spr>
    </Module>
  );
}
