// НГДУ / ЦДНГ — «Промысел на сегодня» (смена 08:00–20:00): 06a §3.2, 06b §4.3, 07 §5.
import { useState } from 'preact/hooks';
import { st, toast } from '../../state.js';
import { href } from '../../router.js';
import { WELLS, QUEUE, QUEUE_SUM, CREWS, CREW_FREE, DQ, FUND, CAT, TODAY } from '../../data/asset.js';
import { inboxFor } from '../../data/works.js';
import { openDevs, devAct } from '../dev/devkit.jsx';
import { openAction } from '../dev/ActionDrawer.jsx';
import { fmt } from '../viz.jsx';
import { SumPage, StatusItem, Block, AllLink, DevLink, WellLink, doInbox, sumMark, sumGet } from './SumKit.jsx';

// В asset.js: ожидаемый запуск после аварийных остановов (по коду защиты) и время подтверждения кода
const AVAR_PLAN = {
  'защита по перегрузу ПЭД': ['выезд: замер изоляции ПЭД', '11:00'],
  'срыв подачи': ['перезапуск с ИСУ после накопления', '09:30'],
  'защита по недогрузу': ['перезапуск с ИСУ', '09:00'],
  'обрыв полированного штока': ['заявка ПРС, по очереди ремонтов', 'по очереди'],
};
// В asset.js: наряды-допуски на 10.12 (черновики ЭНД по суточному заданию)
const PERMITS = [
  { id: 'p1', kind: 'Огневые работы', obj: 'Выкидная линия ГЗУ-12: замена участка', time: '08:30–16:00' },
  { id: 'p2', kind: 'Работы в электроустановках', obj: 'Скв. 2263: замер сопротивления изоляции УЭЦН', time: '09:00–11:00' },
  { id: 'p3', kind: 'Газоопасные работы', obj: 'ГЗУ-7: подготовка коллектора к промывке', time: '13:00–17:00' },
  { id: 'p4', kind: 'Работы на высоте', obj: 'Скв. 1374: демонтаж подъёмника ПРС-3', time: '14:00–16:00' },
];
// В asset.js: дебит после приёма скв. 1374 из ремонта (из AHEAD: +6,8 т/сут)
const W1374_RATE = 6.8;
const STEP_TITLE = { ksv: ['Требования к наземной инфраструктуре: участок «Юго-Восток»', '12.12'], w1305: ['Повторный замер скв. 1305 на ГЗУ: ИСУ работает, ГЗУ нет подачи 9 сут', '12:00'] };

const W = (cat) => WELLS.filter((x) => x.cat === cat);
const sum = (ws, k = 'rate') => ws.reduce((a, x) => a + (x[k] || 0), 0);

// Суточное задание: отклонения на стадии «Исполнение» с владельцем НГДУ, повторные замеры, поручения
function dailyTasks(s) {
  const out = [];
  for (const d of openDevs(s).filter((x) => /^НГДУ/.test(x.owner) && x.stage === 'exec')) {
    out.push({ key: 'dev:' + d.id, dev: d.id, label: d.id === 'd-rupt' ? 'Заменить участок выкидной линии ГЗУ-12, запустить 3 скв.' : d.obj, text: d.id === 'd-rupt' ? <>Заменить участок выкидной линии ГЗУ-12, запустить 3 скв. · <DevLink id={d.id}>отклонение →</DevLink></> : <><DevLink id={d.id} /> · {d.sub}</>, from: 'ЦИО ЭМГ', due: d.due });
  }
  const inbox = inboxFor(s, 'ngdu');
  for (const it of inbox) {
    const run = it.runId && s.runs[it.runId];
    const m = (run && STEP_TITLE[run.obj]) || null;
    out.push({ key: 'in:' + it.key, it, text: m ? m[0] : `${it.title} · ${it.work}`, from: it.kind === 'act' ? 'ЦИО ЭМГ' : 'по регламенту', due: m ? m[1] : 'сегодня', well: run?.obj === 'w1305' ? '1305' : null });
  }
  for (const x of WELLS.filter((w) => w.measAge >= 11 || sumGet('ngdu:add:' + w.num, s)).filter((w) => w.num !== '1305')) {
    out.push({ key: 'meas:' + x.num, well: x.num, label: `Повторный замер скв. ${x.num}`, text: <>Повторный замер скв. <WellLink num={x.num} /> на {x.gzu?.replace('agzu', 'ГЗУ-')}: без замера {x.measAge} сут</>, from: sumGet('ngdu:add:' + x.num, s) ? 'ЦДНГ' : 'контроль замеров', due: '14:00' });
  }
  for (const x of W('avar')) {
    out.push({ key: 'code:' + x.num, well: x.num, label: `Подтвердить код останова скв. ${x.num}: ${x.note}`, text: <>Подтвердить код останова скв. <WellLink num={x.num} />: {x.note}</>, from: 'ЦИТС', due: '10:00' });
  }
  // выполненные поручения регламента исчезают из входящих — показываем по журналу смены
  for (const [k, v] of Object.entries(s.sum || {})) {
    if (k.startsWith('ngdu:done:') && !out.some((o) => 'ngdu:done:' + o.key === k)) out.push({ key: k.slice(10), text: v.title, from: v.from, due: v.due, gone: true });
  }
  return out.map((o) => ({ ...o, label: o.label || (typeof o.text === 'string' ? o.text : o.key), done: sumGet('ngdu:done:' + o.key, s) }));
}

function markDone(x) {
  openAction({
    title: 'Отметить выполнение', sub: x.label, submit: 'Отметить выполнение',
    fields: [{ id: 'note', label: 'Комментарий или фотофиксация', type: 'textarea', hint: 'Необязательно' }],
    onSubmit: (v) => {
      if (x.it) doInbox(x.it);
      if (x.dev) devAct(x.dev, { stage: 'effect', sub: 'выполнено НГДУ · проверка запуска' }, `НГДУ: выполнение отмечено${v.note ? ' · ' + v.note : ''}`);
      sumMark('ngdu:done:' + x.key, { title: x.label, from: x.from, due: x.due, note: v.note });
      toast({ role: 'ngdu', title: 'Выполнение отмечено', text: x.label, ms: 5000 });
    },
  });
}

// Остановленные скважины: группы с одним корневым событием свёрнуты в строку
function stopped(s) {
  const rows = [
    { key: 'queue', title: `Ожидание ремонта · ${QUEUE.length} скв.`, cause: 'бригада (4), установка ГНО (1)', since: `заявки с ${QUEUE.reduce((a, x) => (x.reqT < a.reqT ? x : a)).req}`, rate: QUEUE_SUM.rate, launch: 'по очереди ремонтов: ПРС-3 сегодня 14:00', dev: 'd-queue',
      wells: QUEUE.map((x) => ({ num: x.num, rate: x.rate, since: `заявка ${x.req}`, cause: x.blocked || x.cause })) },
    { key: 'rupt', title: `Порыв выкидной линии, ГЗУ-12 · ${W('rupt').length} скв.`, cause: 'коррозия, разлив локализован', since: '09.12 06:12', rate: sum(W('rupt')), launch: 'сегодня 16:00, после замены участка', dev: 'd-rupt',
      wells: W('rupt').map((x) => ({ num: x.num, rate: x.rate, since: x.since })) },
    ...W('avar').map((x) => ({ key: 'avar:' + x.num, num: x.num, title: <>скв. <WellLink num={x.num} /></>, cause: x.note, since: x.since, rate: x.rate, launch: `${AVAR_PLAN[x.note][0]} · ${AVAR_PLAN[x.note][1]}`, start: true, started: sumGet('ngdu:start:' + x.num, s) })),
    { key: 'gdis', title: `ГДИС (КВУ) · ${W('gdis').length} скв.`, cause: 'исследование по графику', since: '08.12', rate: sum(W('gdis')), launch: 'по окончании КВУ 12.12', wells: W('gdis').map((x) => ({ num: x.num, rate: x.rate })) },
    { key: 'per', title: `Периодическая эксплуатация · ${W('periodic').length} скв.`, cause: 'накопление по графику откачки', since: '—', rate: 0, launch: 'по графику откачки', wells: W('periodic').map((x) => ({ num: x.num, rate: 0 })) },
    { key: 'unp', title: `Нерентабельные · ${W('unprof').length} скв.`, cause: 'обводнённость выше 98 %', since: '—', rate: 0, launch: 'решение Департаментов: перевод под закачку или РИР', wells: W('unprof').map((x) => ({ num: x.num, rate: 0, cause: x.note })) },
  ];
  return rows;
}

function StoppedTable({ rows }) {
  const [open, setOpen] = useState({});
  const start = (r) => openAction({
    title: `Отметить запуск скв. ${r.num}`, submit: 'Отметить запуск',
    fields: [{ id: 'how', label: 'Способ запуска', type: 'select', value: 'ИСУ', options: [['ИСУ', 'дистанционно с ИСУ'], ['выезд', 'выезд оператора']] }, { id: 'note', label: 'Комментарий', type: 'textarea' }],
    onSubmit: (v) => { sumMark('ngdu:start:' + r.num, { how: v.how }); toast({ role: 'ngdu', title: `Скв. ${r.num} запущена`, text: 'Код останова передан в ЦИТС', ms: 5000 }); },
  });
  return (
    <table class="tbl sum-tbl">
      <thead><tr><th>Скважины</th><th>Причина</th><th>Стоит с</th><th class="r" title="Темп потерь сейчас">Темп, т/сут</th><th>Ожидаемый запуск</th><th /></tr></thead>
      <tbody>
        {rows.map((r) => [
          <tr class={r.wells ? 'click' : ''} onClick={() => r.wells && setOpen({ ...open, [r.key]: !open[r.key] })}>
            <td class="nowrap"><b>{r.wells ? (open[r.key] ? '▾ ' : '▸ ') : ''}{r.title}</b></td>
            <td class="sum-ell">{r.cause}</td>
            <td class="nowrap mu">{r.since || '—'}</td>
            <td class="r num">{r.started ? '0,0' : fmt(r.rate, 1)}</td>
            <td class="sum-ell">{r.started ? `запущена ${fmtT(r.started.t)}` : r.launch}</td>
            <td class="r nowrap" onClick={(e) => e.stopPropagation()}>
              {r.dev && <DevLink id={r.dev}>→</DevLink>}
              {r.start && !r.started && <button type="button" class="abai-button abai-button--neutral abai-button--small" onClick={() => start(r)}>Отметить запуск</button>}
            </td>
          </tr>,
          ...(r.wells && open[r.key] ? r.wells.map((w) => (
            <tr class="sum-sub">
              <td>скв. <WellLink num={w.num} /></td><td class="sum-ell mu">{w.cause || ''}</td><td class="mu">{w.since || ''}</td><td class="r num">{fmt(w.rate, 1)}</td><td /><td />
            </tr>
          )) : []),
        ])}
      </tbody>
    </table>
  );
}
const fmtT = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

function Changes() {
  const sinceShift = W('avar').filter((x) => x.since >= '09.12 20:00');
  const earlier = W('avar').filter((x) => x.since < '09.12 20:00');
  const items = [
    { t: '09.12 20:50', x: <>Фидер 12: запущены 6 скв.; скв. <WellLink num="2263" /> не запустилась (снижение сопротивления изоляции УЭЦН) → очередь ремонтов</>, dev: 'd-f12' },
    ...sinceShift.map((x) => ({ t: x.since, x: <>Скв. <WellLink num={x.num} /> остановлена: {x.note} · код ожидает подтверждения ЦДНГ</> })),
    { t: '10.12 05:40', x: <>Скв. <WellLink num="1342" />: 21 сут после оптимизации УЭЦН — эффект к проверке</>, dev: 'd-1342' },
    { t: '10.12 06:00', x: <>Новое отклонение: фидер 12 — 4-е отключение за 30 сут</>, dev: 'd-f12' },
  ];
  return (
    <>
      <ul class="sum-feed">
        {items.map((c) => <li><span class="sum-feed__t num">{c.t}</span><span class="sum-feed__x">{c.x}{c.dev && <> <DevLink id={c.dev}>→</DevLink></>}</span></li>)}
      </ul>
      <div class="sum-note" style={{ marginTop: 6 }}>Ранее за сутки 09.12: порыв выкидной линии ГЗУ-12 в 06:12 (3 скв.); аварийные остановы {earlier.map((x) => `скв. ${x.num} в ${x.since.slice(6)}`).join(', ')}; завершён ПРС на 2 скв., вывод на режим {CAT.vnr.n} скв.</div>
    </>
  );
}

export function SumNgdu() {
  const s = st.value;
  const tasks = dailyTasks(s);
  const doneN = tasks.filter((x) => x.done).length;
  const rows = stopped(s);
  const startedN = W('avar').filter((x) => sumGet('ngdu:start:' + x.num, s)).length;
  const stopN = FUND.stop - startedN;
  const stopRate = rows.reduce((a, r) => a + (r.started ? 0 : r.rate), 0);
  const meas = [...WELLS.filter((x) => x.measAge > 5)].sort((a, b) => (a.num === '1305' ? -1 : b.num === '1305' ? 1 : b.measAge - a.measAge));
  const crews = [...CREWS].map((c) => {
    const f = CREW_FREE.find((x) => x.crew === c.name);
    return { ...c, end: c.until || f?.l || null };
  }).sort((a, b) => (a.end ? 0 : 1) - (b.end ? 0 : 1));
  const acc1374 = sumGet('ngdu:accept:1374', s);
  const accept = () => openAction({
    title: 'Принять скважину 1374 из ремонта', sub: 'ПРС-3 · текущий ремонт · окончание сегодня 14:00', submit: 'Принять скважину',
    fields: [
      { id: 'exp', label: 'Ожидаемый дебит нефти после вывода на режим', type: 'readonly', value: `${fmt(W1374_RATE, 1)} т/сут` },
      { id: 'res', label: 'Результат приёмки', type: 'select', value: 'ok', options: [['ok', 'Принята'], ['rem', 'Принята с замечаниями'], ['no', 'Не принята: возврат бригаде']] },
      { id: 'note', label: 'Параметры запуска и замечания', type: 'textarea' },
    ],
    onSubmit: (v) => { sumMark('ngdu:accept:1374', { res: v.res, note: v.note }); toast({ role: 'ngdu', title: v.res === 'no' ? 'Скв. 1374 возвращена бригаде' : 'Скв. 1374 принята из ремонта', text: 'Вывод на режим: контроль 3–7 сут', ms: 5000 }); },
  });
  const status = (
    <>
      <StatusItem label="Задание: выполнено" n={`${doneN} из ${tasks.length}`} />
      <StatusItem label="Стоят" n={`${stopN} скв. · ${fmt(stopRate, 1)} т/сут`} title="Темп потерь остановленных скважин" />
      <StatusItem label="В ремонте" n={`${FUND.repair} скв.`} />
    </>
  );
  return (
    <SumPage cls="sum-ngdu" title="Промысел на сегодня" sub={`НГДУ «Кайнармунайгаз» · ${TODAY}, смена 08:00–20:00`} status={status}>
      <div class="sum-cols">
        <div class="sum-col">
        <Block title="Суточное задание" meta={`${TODAY} · ${tasks.length} заданий`}>
          <table class="tbl sum-tbl sum-tasks">
            <thead><tr><th style={{ width: 22 }} /><th>Задание</th><th>От кого</th><th>Срок</th><th /></tr></thead>
            <tbody>
              {tasks.map((x) => (
                <tr class={x.done ? 'is-done' : ''}>
                  <td><span class={`sum-chk ${x.done ? 'is-on' : ''}`} aria-label={x.done ? 'выполнено' : 'не выполнено'}>{x.done ? '✓' : ''}</span></td>
                  <td class="sum-task">{x.text}</td>
                  <td class="nowrap mu">{x.from}</td>
                  <td class="nowrap">{x.due}</td>
                  <td class="r nowrap">{x.done ? <span class="mu">выполнено {fmtT(x.done.t)}</span> : <button type="button" class="abai-button abai-button--primary abai-button--small" onClick={() => markDone(x)}>Отметить выполнение</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Block>
        <Block title="Остановленные скважины" meta={`${stopN} скв. · группы с одним корневым событием свёрнуты`} foot={<AllLink to="/wells?state=stop" label="Реестр скважин" />}>
          <StoppedTable rows={rows} />
        </Block>
        <Block title="Ремонты на участке и приём из ремонта" meta={`бригад на скважинах: ${CREWS.filter((c) => c.well).length} из ${CREWS.length} · вывод на режим: ${CAT.vnr.n} скв.`} foot={<AllLink to="/repairs" label="График бригад" />}>
          <table class="tbl sum-tbl">
            <thead><tr><th>Бригада</th><th>Скважина</th><th>Работы</th><th>Окончание</th><th /></tr></thead>
            <tbody>
              {crews.slice(0, 6).map((c) => (
                <tr>
                  <td class="nowrap"><b>{c.name}</b></td>
                  <td>{c.well ? <>скв. <WellLink num={c.well} /></> : <span class="mu">резерв: {c.reserve}</span>}</td>
                  <td class="mu">{c.kind === 'ПРС' ? 'текущий ремонт' : 'капитальный ремонт'}</td>
                  <td class="nowrap">{c.end || '—'}</td>
                  <td class="r nowrap">{c.well === '1374' && (acc1374 ? <span class="mu">{acc1374.res === 'no' ? 'возвращена бригаде' : 'принята'} {fmtT(acc1374.t)}</span> : <button type="button" class="abai-button abai-button--primary abai-button--small" onClick={accept}>Принять из ремонта</button>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Block>
        </div>
        <div class="sum-col">
        <Block title="Изменения за смену" meta="09.12 20:00 – 10.12 08:00">
          <Changes />
        </Block>
        <Block title="График замеров" meta={`без замера ГЗУ более 5 сут: ${DQ.noMeas5} скв. · проба старше 30 сут: ${DQ.oldSample30}`} foot={<AllLink to="/data" n={DQ.noMeas5} />}>
          <table class="tbl sum-tbl">
            <thead><tr><th>Скважина</th><th>ГЗУ</th><th class="r">Без замера, сут</th><th>Примечание</th><th /></tr></thead>
            <tbody>
              {meas.slice(0, 6).map((x) => {
                const inTask = x.num === '1305' || x.measAge >= 11 || sumGet('ngdu:add:' + x.num, s);
                return (
                  <tr>
                    <td><WellLink num={x.num} /></td>
                    <td class="mu">{x.gzu?.replace('agzu', 'ГЗУ-')}</td>
                    <td class="r num">{x.measAge}</td>
                    <td class="sum-ell mu">{x.num === '1305' ? DQ.w1305.note : x.st === 'stop' ? 'скважина в простое' : ''}</td>
                    <td class="r nowrap">{inTask ? <span class="mu">в задании</span> : <button type="button" class="abai-button abai-button--neutral abai-button--small" onClick={() => { sumMark('ngdu:add:' + x.num, {}); toast({ role: 'ngdu', title: `Повторный замер скв. ${x.num} добавлен в суточное задание`, ms: 4000 }); }}>В задание</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Block>
        <Block title="Наряды-допуски на сегодня" meta="ЭНД · черновики по суточному заданию · расчёт 10.12 06:00">
          <table class="tbl sum-tbl">
            <tbody>
              {PERMITS.map((p) => {
                const iss = sumGet('ngdu:permit:' + p.id, s);
                return (
                  <tr>
                    <td><b>{p.kind}</b><div class="mu xs">{p.obj}</div></td>
                    <td class="nowrap num">{p.time}</td>
                    <td class="r nowrap">{iss ? <span class="mu">выдан {fmtT(iss.t)}</span> : <button type="button" class="abai-button abai-button--neutral abai-button--small" onClick={() => { sumMark('ngdu:permit:' + p.id, {}); toast({ role: 'ngdu', title: 'Наряд-допуск выдан', text: `${p.kind}: ${p.obj}`, ms: 4000 }); }}>Выдать наряд</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Block>
        </div>
      </div>
    </SumPage>
  );
}
