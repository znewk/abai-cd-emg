// Прикладная модель системы: сигналы → работы → поручения.
// Регламент (BPMN ЭМГ TO-BE) исполняется движком «под капотом»: поручение пользователя закрывает один
// или несколько последовательных шагов регламента; сервисные шаги выполняет система.
import { graph, nodeOf, nodeByCode, startRun, complete, T0 } from '../engine/exec.js';
import { WELL, P4 } from './field.js';
import { procName } from './catalog.js';

const KRS = P4.cells.find((c) => c.krs);
const KRSN = WELL[KRS.inj].num;

// ---------- Сигналы: что система заметила на активе ----------
export const SIGNALS0 = [
  { id: 'g1', starts: 'C1', sev: 'high', twin: 'plast', obj: 'blk3', ago: 95,
    title: 'Блок 3: падение пластового давления',
    sub: 'Компенсация отбора закачкой 84% · пластовое давление 8,9 МПа, снижение 11 месяцев подряд', src: 'ЦД пласта · ABAI УЗ 2.0' },
  { id: 'g2', starts: 'C2', sev: 'high', twin: 'prod', obj: 'w2117', ago: 160,
    title: 'скв. 2117: снижение добычи',
    sub: 'Дебит жидкости 31 м³/сут (−40%), ток УЭЦН 24,7 А — ниже интервала прогноза', src: 'ЦД добычи' },
  { id: 'g3', proc: 'Д1', sev: 'mid', twin: 'prod', obj: 'w1305', ago: 210,
    title: 'скв. 1305: нет достоверного замера 3 суток', sub: 'Несоответствие данных АГЗУ и телеметрии', src: 'Контроль качества данных' },
  { id: 'g4', proc: 'Д6', sev: 'mid', twin: 'infra', obj: 'pipe7', ago: 720,
    title: 'Коллектор АГЗУ-7 — ДНС-1: срок диагностики', sub: 'Диагностика выполнена, результаты на приёмке', src: 'ЦД наземной инфраструктуры' },
  { id: 'g5', proc: 'Б2', sev: 'low', twin: 'well', obj: 'w4612', ago: 25,
    title: 'скв. 4612: бурение горизонтального участка', sub: 'Параметры в норме, сопровождение 24/7', src: 'ЦД скважины · ABAI Цифровое бурение' },
];

// ---------- Работы со стадиями и поручениями ----------
// do: шаги регламента «процесс:шаг», которые закрывает поручение (первый определяет, когда оно доступно)
export const WORKS = {
  C1: {
    id: 'C1', kind: 'Оптимизация системы ППД', title: 'Оптимизация системы ППД · блок 3', obj: 'blk3', owner: 'cio', twin: 'plast',
    startAt: { proc: 'Р4', at: ['4.1'], choices: { 'Ограничения выявлены?': 'нет' } },
    stages: [
      { key: 'an', title: 'Анализ', acts: ['a1'] },
      { key: 'var', title: 'Варианты', acts: ['a2'] },
      { key: 'agr', title: 'Согласование', acts: ['a3'] },
      { key: 'exe', title: 'Исполнение', acts: ['a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10'] },
      { key: 'eff', title: 'Эффект', acts: ['a11'] },
    ],
    acts: {
      a1: { role: 'cio', title: 'Проанализировать энергетическое состояние блока 3', btn: 'Завершить анализ', do: ['Р4:4.1'] },
      a2: { role: 'cio', title: 'Выбрать вариант мероприятий и направить на согласование', btn: 'Направить на согласование', do: ['Р4:4.4'] },
      a3: { role: 'dzo', title: 'Согласовать мероприятия по ППД · блок 3', btn: 'Согласовать', do: ['Р4:4.5'], approval: true },
      a4: { role: 'dzo', title: `Включить нагн. скв. ${KRSN} в график КРС и выпустить заявку`, btn: 'Выпустить заявку', do: ['Б3:3.2.2', 'Б3:3.3'], order: 'krs' },
      a5: { role: 'contractor', title: `Принять заявку на КРС нагн. скв. ${KRSN}: бригада и план работ`, btn: 'Принять заявку', do: ['Б3:3.4.2', 'Б3:3.5.2'], order: 'krs' },
      a6: { role: 'contractor', title: `Отчитаться о выполнении КРС нагн. скв. ${KRSN}`, btn: 'Работы выполнены', do: ['Б3:3.6.2'], order: 'krs' },
      a7: { role: 'cio', title: `Подтвердить ход КРС нагн. скв. ${KRSN}`, btn: 'Подтвердить', do: ['Б3:3.8.2'], order: 'krs' },
      a8: { role: 'contractor', title: `Подписать акт выполненных работ · нагн. скв. ${KRSN}`, btn: 'Подписать акт', do: ['Б3:3.12.2'], order: 'krs' },
      a9: { role: 'dzo', title: `Принять нагн. скв. ${KRSN} из ремонта`, btn: 'Принять скважину', do: ['Б3:3.13', 'Б3:3.15', 'Б3:3.16'], order: 'krs', approval: true },
      a10: { role: 'cio', title: 'Запустить новые режимы закачки по блоку 3', btn: 'Утвердить режимы и выдать наряды', do: ['Р4:4.7', 'Б3:3.17'] },
      a11: { role: 'dzo', title: 'Утвердить анализ эффекта мероприятий ППД', btn: 'Утвердить анализ', do: ['Р4:4.10'], approval: true },
    },
    orders: {
      krs: { title: `Заявка на КРС · нагн. скв. ${KRSN}`, obj: KRS.inj, contractor: true,
        statuses: [['a4', 'Новая'], ['a5', 'Запланирована'], ['a6', 'Выполнена'], ['a8', 'Акт подписан'], ['a9', 'Принята']], first: 'Формируется' },
    },
  },
  C2: {
    id: 'C2', kind: 'Отклонение добычи', title: 'Отклонение добычи · скв. 2117', obj: 'w2117', owner: 'cio', twin: 'prod',
    startAt: { proc: 'Д2', choices: { 'Причина отклонения': ['2.4.3'], 'Возможно устранить режимными': 'НЕТ' } },
    stages: [
      { key: 'cause', title: 'Причина', acts: ['b1'] },
      { key: 'gno', title: 'Подбор оборудования', acts: ['b2', 'b3', 'b4', 'b5'] },
      { key: 'rep', title: 'Ремонт', acts: ['b6', 'b7', 'b8', 'b9'] },
      { key: 'reg', title: 'Вывод на режим', acts: ['b10'] },
      { key: 'eff', title: 'Эффект', acts: ['b11'] },
    ],
    acts: {
      b1: { role: 'cio', title: 'Определить причину снижения добычи скв. 2117', btn: 'Подтвердить причину', do: ['Д2:2.4.3'] },
      b2: { role: 'dzo', title: 'Зарегистрировать потребность в замене ГНО · скв. 2117', btn: 'Запустить подбор', do: ['Д4:4.1', 'Д4:4.2'] },
      b3: { role: 'contractor', title: 'Подтвердить дизайн и наличие УЭЦН · скв. 2117', btn: 'Подтвердить и направить ТКП', do: ['Д4:4.5.2'], order: 'gno' },
      b4: { role: 'kmgi', title: 'Экспертиза дизайна УЭЦН · скв. 2117', btn: 'Направить заключение', do: ['Д4:4.5.3'] },
      b5: { role: 'dzo', title: 'Утвердить дизайн УЭЦН и обеспечить оборудованием', btn: 'Утвердить', do: ['Д4:4.5.4', 'Д4:4.5.5', 'Д4:4.6', 'Д4:4.7'], approval: true },
      b6: { role: 'dzo', title: 'Назначить бригаду ТРС и план работ · скв. 2117', btn: 'Назначить', do: ['Б3:3.2.1', 'Б3:3.4.1', 'Б3:3.5.1'] },
      b7: { role: 'dzo', title: 'Ремонт скв. 2117 выполнен', btn: 'Работы выполнены', do: ['Б3:3.6.1'] },
      b8: { role: 'cio', title: 'Подтвердить ход ремонта скв. 2117', btn: 'Подтвердить', do: ['Б3:3.8.1'] },
      b9: { role: 'dzo', title: 'Сдать скв. 2117 в эксплуатацию', btn: 'Сдать в эксплуатацию', do: ['Б3:3.13', 'Б3:3.15', 'Б3:3.16'], approval: true },
      b10: { role: 'ngdu', title: 'Вывести скв. 2117 на режим', btn: 'Подтвердить вывод на режим', do: ['Д4:4.9'] },
      b11: { role: 'dzo', title: 'Утвердить анализ эффективности · скв. 2117', btn: 'Утвердить анализ', do: ['Д2:2.12', 'Б3:3.17'], approval: true },
    },
    orders: {
      gno: { title: 'Заявка на поставку УЭЦН · скв. 2117', obj: 'w2117', contractor: true,
        statuses: [['b3', 'ТКП направлено'], ['b5', 'Дизайн утверждён']], first: 'Новая' },
    },
  },
};
export const WORK_ORDER = ['C1', 'C2'];

// ---------- Состояние ----------
const chainRuns = (s, id) => Object.values(s.runs).filter((r) => r.chain === id);
const parse = (x) => { const [proc, code] = x.split(':'); return { proc, code }; };
function stepDone(runs, x) { const { proc, code } = parse(x); return runs.some((r) => r.proc === proc && r.hist.some((h) => h.code === code)); }
function stepTok(runs, x) {
  const { proc, code } = parse(x);
  for (const r of runs) {
    if (r.proc !== proc || r.status !== 'active') continue;
    const n = nodeByCode(proc, code);
    const k = n && r.tokens.find((t) => t.n === n.id && !t.join);
    if (k) return { r, k, n };
  }
  return null;
}

export function workExists(s, id) { return chainRuns(s, id).length > 0; }

export function actState(s, wid, aid) {
  const W = WORKS[wid], a = W.acts[aid];
  const runs = chainRuns(s, wid);
  const done = a.do.every((x) => stepDone(runs, x)) || stepDone(runs, a.do[a.do.length - 1]);
  if (done) {
    const { proc, code } = parse(a.do[0]);
    const r = runs.find((x) => x.proc === proc);
    const h = r && r.hist.find((y) => y.code === code);
    return { done: true, t: h?.t, by: h?.by };
  }
  const tk = stepTok(runs, a.do[0]);
  if (tk && !tk.k.wait) return { ready: true, since: tk.k.t, run: tk.r, node: tk.n };
  if (tk && tk.k.wait) return { waiting: tk.k.wait.label, run: tk.r, node: tk.n };
  return {};
}

export function workState(s, wid) {
  const W = WORKS[wid];
  if (!workExists(s, wid)) return { exists: false };
  const acts = Object.fromEntries(Object.keys(W.acts).map((k) => [k, actState(s, wid, k)]));
  const stages = W.stages.map((st) => ({ ...st, done: st.acts.every((a) => acts[a].done) }));
  const cur = stages.findIndex((x) => !x.done);
  stages.forEach((x, i) => { x.cur = i === cur; });
  const ready = Object.entries(acts).filter(([, v]) => v.ready).map(([k]) => ({ id: k, ...W.acts[k], ...acts[k] }));
  const waiting = Object.entries(acts).filter(([, v]) => v.waiting).map(([k]) => ({ id: k, ...W.acts[k], ...acts[k] }));
  const runs = chainRuns(s, wid);
  const started = Math.min(...runs.map((r) => r.started || r.hist[0]?.t || s.clock));
  return { exists: true, acts, stages, cur, finished: cur === -1, ready, waiting, runs, started };
}

export function orderStatus(s, wid, oid) {
  const W = WORKS[wid], O = W.orders[oid];
  const ws = workState(s, wid);
  if (!ws.exists) return null;
  let st = O.first;
  for (const [aid, label] of O.statuses) if (ws.acts[aid].done) st = label;
  const acts = Object.entries(W.acts).filter(([, a]) => a.order === oid).map(([k, a]) => ({ id: k, ...a, ...ws.acts[k] }));
  const visible = acts.some((a) => a.done || a.ready);
  return { status: st, acts, visible, done: O.statuses.length && ws.acts[O.statuses[O.statuses.length - 1][0]].done };
}

// ---------- Входящие: поручения роли ----------
export function inboxFor(s, role) {
  const items = [];
  for (const wid of WORK_ORDER) {
    const ws = workState(s, wid);
    if (!ws.exists) continue;
    for (const a of ws.ready) {
      if (a.role !== role) continue;
      items.push({ key: wid + a.id, kind: 'act', wid, aid: a.id, title: a.title, work: WORKS[wid].title, since: a.since, approval: !!a.approval, order: a.order });
    }
  }
  // Работы вне сквозных сценариев: каждый шаг роли — поручение
  for (const r of Object.values(s.runs)) {
    if (r.chain || r.status !== 'active') continue;
    for (const k of r.tokens) {
      if (k.join || k.wait) continue;
      const n = nodeOf(r.proc, k.n);
      if (!n || n.kind !== 'task' || n.role !== role) continue;
      items.push({ key: r.id + n.id, kind: 'step', runId: r.id, nodeId: n.id, title: n.title, work: r.title, since: k.t, approval: /согласов|утвержд|приемк|приёмк|рассмотр/i.test(n.title) });
    }
  }
  return items.sort((a, b) => a.since - b.since);
}

// ---------- Действия ----------
export function takeSignal(st, sid) {
  const g = st.signals.find((x) => x.id === sid);
  if (!g || g.taken) return null;
  g.taken = st.clock;
  if (g.starts) {
    const W = WORKS[g.starts];
    startRun(st, { proc: W.startAt.proc, obj: W.obj, chain: W.id, choices: W.startAt.choices, at: W.startAt.at || null, actor: 'cio' });
    return { wid: W.id };
  }
  return null;
}

// Выполнить поручение: закрыть шаги регламента по порядку. specOf(run, code) → спецификация формы шага.
export function runAct(st, wid, aid, { role, firstVals, specOf } = {}) {
  const a = WORKS[wid].acts[aid];
  a.do.forEach((x, i) => {
    const runs = chainRuns(st, wid);
    const tk = stepTok(runs, x);
    if (!tk || tk.k.wait) return;
    const sp = specOf ? specOf(tk.r, tk.n, st, i === 0 ? firstVals : null) : null;
    complete(st, tk.r.id, tk.n.id, { role, ...(sp || {}) });
  });
}

export function signalsFor(s) {
  return (s.signals || []).map((g) => {
    let run = null;
    if (g.proc) run = Object.values(s.runs).find((r) => !r.chain && r.proc === g.proc && r.obj === g.obj);
    const wid = g.starts && workExists(s, g.starts) ? g.starts : null;
    return { ...g, run, wid, inWork: !!(g.taken || run || wid) };
  });
}

export function seedSignals() {
  return SIGNALS0.map((g) => ({ ...g, at: T0 - g.ago * 60000, taken: null }));
}

export const workTitleOfRun = (r) => (r.chain ? WORKS[r.chain].title : r.title);
export { procName };
