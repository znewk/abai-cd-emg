// Общие элементы отклонений: состояние (стадия, подстатус, журнал), таблица очереди, стадии, стрелка тренда.
import './devkit.css';
// Один компонент списка — и на Сводке (с ограничением строк), и в «Отклонениях» (уровень 2).
import { st, mutate, role } from '../../state.js';
import { go } from '../../router.js';
import { DEVS, DEV, STAGES, STAGE } from '../../data/asset.js';
import { workState } from '../../data/works.js';
import { fmt } from '../viz.jsx';

// Стадии работ C1 (ППД блока 3) и C2 (скв. 2117) → стадии отклонения
const WORK_STAGE = {
  C1: ['cause', 'decision', 'decision', 'exec', 'effect'], // Анализ · Варианты · Согласование · Исполнение · Эффект
  C2: ['cause', 'decision', 'exec', 'exec', 'effect'], // Причина · Подбор ГНО · Ремонт · Вывод на режим · Эффект
};
const WORK_SUB = { C1: [null, 'выбор варианта', 'на согласовании · Департаменты ЭМГ', null, null], C2: [null, 'подбор ГНО', 'ремонт', 'вывод на режим', null] };

// Текущее представление отклонения с учётом действий пользователя (s.devs) и связанной работы
export function devView(s, d) {
  if (typeof d === 'string') d = DEV[d];
  if (!d) return null;
  const o = (s.devs || {})[d.id] || {};
  let stage = o.stage || d.stage;
  let sub = o.sub !== undefined ? o.sub : d.sub;
  let ws = null;
  if (d.work) {
    ws = workState(s, d.work);
    if (ws.exists) {
      stage = ws.finished ? 'closed' : WORK_STAGE[d.work][ws.cur];
      const r = ws.ready[0];
      sub = ws.finished ? 'эффект подтверждён' : WORK_SUB[d.work][ws.cur] || (r ? r.title.toLowerCase() : sub);
    }
  }
  return {
    ...d, stage, sub, ws,
    outcome: o.outcome !== undefined ? o.outcome : d.outcome,
    owner: o.owner || d.owner, due: o.due || d.due, overdue: o.overdue !== undefined ? o.overdue : d.overdue,
    agenda: !!o.agenda, log: o.log || [], data: o.data || {},
  };
}
export const devList = (s = st.value) => DEVS.map((d) => devView(s, d));
export const openDevs = (s = st.value) => devList(s).filter((d) => d.stage !== 'closed');
// Сортировка очереди — по ожидаемым потерям до устранения, а не по текущему темпу
export const byExpected = (a, b) => (b.exp || 0) - (a.exp || 0) || (b.rate || 0) - (a.rate || 0);

// Действие по отклонению: изменяет стадию/подстатус и пишет строку в журнал решений
export function devAct(id, patch, text) {
  mutate((s) => {
    s.devs = s.devs || {};
    const o = (s.devs[id] = s.devs[id] || {});
    const { data, ...rest } = patch || {};
    Object.assign(o, rest);
    if (data) o.data = { ...(o.data || {}), ...data };
    if (text) (o.log = o.log || []).push({ t: s.clock, role: role.value, text });
  });
}

// ---------- Мелкие элементы ----------
export const stageLabel = (id) => STAGE[id]?.label || id;
const OUTCOME = { postponed: 'Отложено', merged: 'Объединено', noaction: 'Не требует действий' };

// Стадия + подстатус текстом; стадии не окрашиваются (06b §3.3)
export function StageText({ d, short }) {
  const lbl = d.outcome ? OUTCOME[d.outcome] : stageLabel(d.stage);
  return (
    <span class="dk-stage">
      <b>{lbl}</b>{!short && d.sub && <span class="mu"> · {d.sub}</span>}
    </span>
  );
}

// Степпер стадий: пройденные — заполненные, текущая — кольцо, будущие — пустые
export function StageSteps({ stage, outcome }) {
  const cur = STAGE[stage]?.i ?? 0;
  return (
    <ol class="dk-steps" aria-label="Стадии отклонения">
      {STAGES.filter((x) => x.id !== 'closed').map((x, i) => (
        <li class={`dk-step ${i < cur || stage === 'closed' ? 'is-done' : ''} ${i === cur && stage !== 'closed' ? 'is-cur' : ''}`}>
          <i />{x.label}
        </li>
      ))}
      {outcome && <li class="dk-step is-out">{OUTCOME[outcome]}</li>}
    </ol>
  );
}

// Стрелка тренда вместо спарклайна (06b §4.1)
const ARROW = { up: '↑', down: '↓', flat: '→' };
export const TrendArrow = ({ d }) => <span class="dk-trend" title={d.trendNote}>{ARROW[d.trend] || '→'}</span>;

export const Due = ({ d }) => (d.overdue
  ? <span class="dk-overdue">просрочено {d.overdue}</span>
  : <span>{d.due}</span>);

// Числа: темп (т/сут), ожидаемые потери (т), деньги (млн ₸). Для отклонений по данным — «не оценено».
export const rateText = (d) => (d.rate == null ? 'не оценено' : fmt(d.rate, 1));
export const expText = (d) => (d.kind === 'data' ? '—' : fmt(d.exp, 0));
export const moneyText = (d) => (d.money == null ? '—' : fmt(d.money, 1));

// ---------- Таблица очереди отклонений ----------
// cols: набор колонок; по умолчанию — полный (уровень 2). На Сводке — короче.
const ALL_COLS = ['obj', 'cause', 'rate', 'exp', 'money', 'trend', 'dur', 'stage', 'owner', 'due'];
export function DevTable({ rows, limit, cols = ALL_COLS, selected, onSelect, checked, onCheck, onOpen, empty, footer }) {
  const list = limit ? rows.slice(0, limit) : rows;
  const has = (c) => cols.includes(c);
  const open = (d) => (onSelect ? onSelect(d.id) : onOpen ? onOpen(d.id) : go(`/dev/${d.id}`));
  if (!rows.length) return <div class="dk-empty">{empty || 'Отклонений, требующих решения, нет. Проверка правил на 08:38.'}</div>;
  return (
    <div class="dk-table-wrap">
      <table class="tbl dk-table">
        <thead>
          <tr>
            {onCheck && <th class="dk-chk" />}
            {has('obj') && <th>Объект</th>}
            {has('cause') && <th>Причина</th>}
            {has('rate') && <th class="r" title="Темп потерь сейчас">Темп, т/сут</th>}
            {has('exp') && <th class="r" title="Ожидаемые потери до устранения">Ожид. потери, т</th>}
            {has('money') && <th class="r">млн ₸</th>}
            {has('trend') && <th title="Тренд за 7 сут">Тренд</th>}
            {has('dur') && <th>Длится</th>}
            {has('stage') && <th>Стадия</th>}
            {has('owner') && <th>Владелец</th>}
            {has('due') && <th>Срок</th>}
          </tr>
        </thead>
        <tbody>
          {list.map((d) => (
            <tr class={`click ${selected === d.id ? 'sel' : ''}`} onClick={() => open(d)}>
              {onCheck && <td class="dk-chk" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={!!checked?.[d.id]} onChange={(e) => onCheck(d.id, e.target.checked)} aria-label={`Отметить: ${d.obj}`} /></td>}
              {has('obj') && <td class="dk-obj"><a href={`#/dev/${d.id}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); go(`/dev/${d.id}`); }}>{d.obj}</a>{d.escalated && <span class="dk-esc" title={`Эскалировано: ${d.escalated}`}> ↑</span>}{d.ooc && <span class="dk-tag">ООС</span>}</td>}
              {has('cause') && <td class="dk-cause">{d.cause}</td>}
              {has('rate') && <td class="r num">{rateText(d)}{d.rateNote && <div class="xs mu">{d.rateNote}</div>}</td>}
              {has('exp') && <td class="r num">{expText(d)}</td>}
              {has('money') && <td class="r num">{moneyText(d)}</td>}
              {has('trend') && <td><TrendArrow d={d} /></td>}
              {has('dur') && <td class="nowrap">{d.dur}</td>}
              {has('stage') && <td><StageText d={d} /></td>}
              {has('owner') && <td>{d.owner}</td>}
              {has('due') && <td class="nowrap"><Due d={d} /></td>}
            </tr>
          ))}
        </tbody>
      </table>
      {footer}
    </div>
  );
}
