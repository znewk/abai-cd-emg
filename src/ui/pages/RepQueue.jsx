// Очередь ремонтов (история 3): порядок по потерям против порядка по дате заявки, причина ожидания,
// исключение скважины без ГНО, «Применить очередь» с уведомлением подрядчиков. Для подрядчика — заявки с приоритетом номером.
import { st, mutate, role, toast } from '../../state.js';
import { go, href, route } from '../../router.js';
import { fmt, withUnit } from '../viz.jsx';
import { Tabs } from '../kit.jsx';
import { openAction } from '../dev/ActionDrawer.jsx';
import { devAct, devView } from '../dev/devkit.jsx';
import { QUEUE, QUEUE_SUM, QN, assignment, curMode, SAVING, W1088, MY_ORG, REP_DUR, orgOf } from './RepModel.jsx';

const WAIT_REASON = { бригада: 'Бригада', ГНО: 'ГНО: нет установки', МТР: 'МТР', площадка: 'Подготовка площадки', погода: 'Погода' };
const canDecide = (r) => r === 'cio' || r === 'dzo';
const fmtT = (v) => withUnit(fmt(v, 1), 'т');
const wellLink = (n) => <a class="rep-well" href={href('/well/' + n)} onClick={(e) => e.stopPropagation()}>{n}</a>;
const setOrder = (o) => go(`/repairs?view=queue&order=${o}`);

// Подтверждение изменения очереди: drawer → mutate → devAct → toast с отменой
export function applyQueue() {
  const asg = assignment('loss');
  const lines = asg.map((a) => `${a.crew} → скв. ${a.q.num} · ${a.l}`);
  const byOrg = {};
  for (const a of asg) (byOrg[a.org] = byOrg[a.org] || []).push(`${a.crew} → скв. ${a.q.num}`);
  openAction({
    title: 'Применить очередь по потерям',
    sub: `Порядок по ожидаемым потерям до начала ремонта: ${fmtT(QUEUE_SUM.byLoss)} против ${fmtT(QUEUE_SUM.byDate)} по дате заявки.`,
    fields: [
      { id: 'plan', label: 'Новая расстановка бригад', type: 'readonly', value: <div class="rep-ad-list">{lines.map((l) => <div>{l}</div>)}<div class="mu">скв. 1088 — после поставки УЭЦН {W1088.delivery}, {W1088.crew}</div></div> },
      { id: 'notify', label: 'Уведомление подрядчикам', type: 'readonly', value: <div class="rep-ad-list">{Object.entries(byOrg).map(([o, l]) => <div><b>{o}:</b> {l.join('; ')}</div>)}</div> },
      { id: 'comment', label: 'Комментарий', type: 'textarea', value: '' },
    ],
    submit: 'Применить очередь',
    onSubmit: (v) => {
      mutate((s) => { s.queueApplied = true; s.queueAppliedAt = s.clock; s.queueAppliedBy = role.value; });
      devAct('d-queue', { stage: 'exec', sub: 'очередь изменена · ПРС-3 → скв. 2263 сегодня 14:00' }, 'Очередь ремонтов изменена: по потерям' + (v.comment ? ` · ${v.comment}` : ''));
      toast({
        role: role.value, title: 'Очередь ремонтов изменена: по потерям',
        text: `ПРС-3 → скв. 2263 сегодня 14:00 · подрядчики уведомлены · потери до начала ремонта ${fmtT(QUEUE_SUM.byLoss)} вместо ${fmtT(QUEUE_SUM.byDate)}`,
        actionLabel: 'Отменить',
        action: () => {
          mutate((s) => { s.queueApplied = false; });
          devAct('d-queue', { stage: 'decision', sub: 'изменить очередь ремонтов' }, 'Изменение очереди отменено');
          toast({ role: role.value, title: 'Изменение очереди отменено', text: 'Действует порядок по дате заявки', ms: 5000 });
        },
      });
    },
  });
}

// Сравнение порядков: время освобождения бригад и потери до начала ремонта
function OrderColumn({ mode, active, onPick }) {
  const asg = assignment(mode);
  const total = mode === 'loss' ? QUEUE_SUM.byLoss : QUEUE_SUM.byDate;
  const max = Math.max(...assignment('date').map((a) => a.lossToStart), ...assignment('loss').map((a) => a.lossToStart));
  return (
    <div class={`rep-ord ${active ? 'is-on' : ''}`} onClick={onPick} role="button" tabIndex={0}>
      <div class="rep-ord__head"><b>{mode === 'loss' ? 'По потерям' : 'По дате заявки'}</b><span class="mu">{mode === 'loss' ? 'темп потерь по убыванию' : 'от ранней заявки'}</span></div>
      <table class="rep-ord__t">
        <thead><tr><th>Бригада свободна</th><th>Скважина</th><th class="r">Темп, т/сут</th><th class="r">Потери до начала, т</th></tr></thead>
        <tbody>
          {asg.map((a) => (
            <tr>
              <td class="nowrap">{a.crew} · {a.l}</td>
              <td>{wellLink(a.q.num)}</td>
              <td class="r num">{fmt(a.q.rate, 1)}</td>
              <td class="r num"><span class="rep-minibar"><i style={{ width: `${(a.lossToStart / max) * 100}%` }} /></span>{fmt(a.lossToStart, 1)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr><td colSpan={3}>Итого потери до начала ремонта</td><td class="r num"><b>{fmtT(total)}</b></td></tr></tfoot>
      </table>
    </div>
  );
}

export function QueueView({ org }) {
  const s = st.value;
  const r = role.value;
  const applied = !!s.queueApplied;
  const q = route.value.query;
  const mode = q.order === 'date' || q.order === 'loss' ? q.order : curMode(s);
  const asg = assignment(mode);
  const byNum = Object.fromEntries(asg.map((a) => [a.q.num, a]));
  const rows = [...asg.map((a) => a.q), ...QUEUE.filter((x) => x.blocked)];
  const shown = org ? rows.filter((x) => (x.blocked ? orgOf(W1088.crew) : byNum[x.num]?.org) === org) : rows;
  const dq = devView(s, 'd-queue');
  return (
    <>
      {applied && (
        <div class="abai-alert abai-alert--primary rep-status">
          <span class="abai-alert__icon">i</span>
          <div class="grow">
            <p class="abai-alert__title">Очередь изменена: по потерям · подрядчики уведомлены</p>
            <div class="abai-alert__description">ПРС-3 → скв. 2263 сегодня 14:00 · ПРС-5 → скв. 1405 11.12 08:00 · ПРС-1 → скв. 1187 11.12 20:00 · ПРС-6 → скв. 1219 12.12 08:00. Отклонение «<a href={href('/dev/d-queue')}>{dq.obj}</a>» — стадия «Исполнение».</div>
          </div>
        </div>
      )}
      <section class="card rep-card">
        <header class="rep-card__hd">
          <div class="grow">
            <h3>Ожидают ремонта · {QUEUE.length} скв.</h3>
            <div class="rep-card__sub">Действует порядок: {applied ? 'по потерям' : 'по дате заявки'} · показан: {mode === 'loss' ? 'по потерям' : 'по дате заявки'} · отклонение <a href={href('/dev/d-queue')}>{dq.obj}</a></div>
          </div>
          <Tabs items={[['date', 'По дате заявки'], ['loss', 'По потерям']]} value={mode} onChange={setOrder} />
          {!applied && canDecide(r) && <button type="button" class="abai-button abai-button--primary" disabled={mode !== 'loss'} title={mode !== 'loss' ? 'Доступно для порядка по потерям' : undefined} onClick={applyQueue}>Применить очередь</button>}
          {!applied && !canDecide(r) && <span class="rep-ro">Решение принимает ЦИО ЭМГ</span>}
        </header>
        {shown.length === 0 ? (
          <div class="abai-empty-state">По выбранным условиям ничего нет<button type="button" class="abai-button abai-button--text abai-button--small" onClick={() => go('/repairs?view=queue')}>Сбросить фильтры</button></div>
        ) : (
          <div class="rep-tbl-wrap">
            <table class="tbl rep-q">
              <thead>
                <tr>
                  <th class="r">№</th><th>Скважина</th><th>ГНО</th><th>Причина ремонта</th><th>Причина ожидания</th>
                  <th class="r">Темп потерь, т/сут</th><th>Ждёт</th><th class="r">Накоплено, т</th><th>Заявка</th><th>Бригада · начало</th><th class="r">Потери до начала, т</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((x) => {
                  const a = byNum[x.num];
                  return (
                    <tr class={`click ${x.blocked ? 'rep-q--blocked' : ''}`} onClick={() => go('/well/' + x.num)}>
                      <td class="r num">{a ? a.i + 1 : '—'}</td>
                      <td class="b">{wellLink(x.num)}</td>
                      <td>{x.gno}</td>
                      <td class="rep-q__cause">{x.cause.split(';')[0]}{x.design && <div class="rep-model">{x.design}</div>}</td>
                      <td><span class="abai-tag abai-tag--outline">{WAIT_REASON[x.reason] || x.reason}</span></td>
                      <td class="r num">{fmt(x.rate, 1)}</td>
                      <td class="nowrap">{x.waitL}</td>
                      <td class="r num">{fmt(x.rate * x.waitD, 1)}</td>
                      <td class="nowrap">{x.req}</td>
                      <td class="nowrap">{a ? <>{a.crew} · {a.l}</> : <span class="rep-excl">исключена из расстановки: {x.blocked}<div class="mu xs">план: {W1088.crew}, {W1088.l} после поставки</div></span>}</td>
                      <td class="r num">{a ? fmt(a.lossToStart, 1) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
              {!org && (
                <tfoot>
                  <tr><td /><td colSpan={6}>Итого</td><td class="r num"><b>{fmt(QUEUE_SUM.accum, 1)}</b></td><td colSpan={2} /><td class="r num"><b>{fmt(mode === 'loss' ? QUEUE_SUM.byLoss : QUEUE_SUM.byDate, 1)}</b></td></tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </section>
      <section class="card rep-card">
        <header class="rep-card__hd">
          <div class="grow">
            <h3>Порядок очереди и потери до начала ремонта</h3>
            <div class="rep-card__sub">Бригады ПРС освобождаются: сегодня 14:00, 11.12 08:00, 11.12 20:00, 12.12 08:00 · скв. 1088 в расстановку не входит</div>
          </div>
        </header>
        <div class="rep-ord-grid">
          <OrderColumn mode="date" active={mode === 'date'} onPick={() => setOrder('date')} />
          <OrderColumn mode="loss" active={mode === 'loss'} onPick={() => setOrder('loss')} />
        </div>
        <div class="rep-saving">
          <b>Перестановка сокращает потери на {fmtT(SAVING.t)} (≈ {fmt(SAVING.mln, 1)} млн ₸)</b>
          <span class="mu">{fmtT(QUEUE_SUM.byDate)} по дате заявки против {fmtT(QUEUE_SUM.byLoss)} по потерям · скв. 1088 ждёт установку, бригаду туда не направляют до поставки {W1088.delivery}</span>
        </div>
      </section>
    </>
  );
}

// ---------- Подрядчик: заявки своих бригад, приоритет номером, без тонн и ₸ ----------
const REQ_STATUS = { new: 'Новая', accepted: 'Принята', proposed: 'Предложен срок' };
export function ContractorRequests() {
  const s = st.value;
  const mode = curMode(s);
  const asg = assignment(mode).filter((a) => a.org === MY_ORG);
  const reqs = [...asg.map((a) => ({ num: a.q.num, prio: a.i + 1, crew: a.crew, start: a.l, work: a.q.cause.split(';')[0], gno: a.q.gno, dur: REP_DUR[a.q.num] })),
    { num: '1088', prio: null, crew: W1088.crew, start: `${W1088.l}, после поставки УЭЦН`, work: QN['1088'].cause.split(';')[0], gno: 'УЭЦН', dur: REP_DUR['1088'], cond: true }];
  const state = s.repReq || {};
  const accept = (x) => {
    mutate((z) => { z.repReq = z.repReq || {}; z.repReq[x.num] = { st: 'accepted', t: z.clock }; });
    toast({ role: role.value, title: `Заявка принята: скв. ${x.num}`, text: `${x.crew} · начало ${x.start}`, ms: 6000 });
  };
  const propose = (x) => openAction({
    title: `Предложить срок · скв. ${x.num}`,
    sub: `Приоритет ${x.prio ?? '—'} · ${x.crew} · плановое начало ${x.start}`,
    fields: [
      { id: 'date', label: 'Предлагаемое начало', type: 'text', value: '', required: true, hint: 'дата и время, например 11.12 14:00' },
      { id: 'why', label: 'Причина', type: 'select', value: 'crew', options: [['crew', 'Бригада занята на текущем ремонте'], ['tech', 'Нет спецтехники'], ['road', 'Подъездные пути'], ['other', 'Другое']] },
      { id: 'comment', label: 'Комментарий', type: 'textarea', value: '' },
    ],
    submit: 'Направить заказчику',
    onSubmit: (v) => {
      mutate((z) => { z.repReq = z.repReq || {}; z.repReq[x.num] = { st: 'proposed', date: v.date, t: z.clock }; });
      toast({ role: role.value, title: `Предложен срок: скв. ${x.num} · ${v.date}`, text: 'Направлено ЦИО ЭМГ на согласование', ms: 6000 });
    },
  });
  return (
    <section class="card rep-card">
      <header class="rep-card__hd">
        <div class="grow">
          <h3>Заявки заказчика · {MY_ORG}</h3>
          <div class="rep-card__sub">Порядок заявок задаёт заказчик{s.queueApplied ? ' · очередь изменена 10.12 08:38' : ''}</div>
        </div>
      </header>
      <div class="rep-tbl-wrap">
        <table class="tbl rep-q">
          <thead><tr><th class="r">Приоритет</th><th>Скважина</th><th>ГНО</th><th>Работа</th><th>Бригада</th><th>Начать</th><th class="r">Норма, ч</th><th>Статус</th><th /></tr></thead>
          <tbody>
            {reqs.map((x) => {
              const o = state[x.num] || { st: 'new' };
              return (
                <tr>
                  <td class="r num"><b>{x.prio ?? '—'}</b></td>
                  <td>{wellLink(x.num)}</td>
                  <td>{x.gno}</td>
                  <td>{x.work}</td>
                  <td>{x.crew}</td>
                  <td class="nowrap">{x.start}</td>
                  <td class="r num">{fmt(x.dur * 24, 0)}</td>
                  <td>{REQ_STATUS[o.st]}{o.st === 'proposed' && <span class="mu"> · {o.date}</span>}</td>
                  <td class="nowrap r">
                    {o.st === 'new' && <><button type="button" class="abai-button abai-button--primary abai-button--small" onClick={() => accept(x)}>Принять заявку</button> <button type="button" class="abai-button abai-button--small" onClick={() => propose(x)}>Предложить срок</button></>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
