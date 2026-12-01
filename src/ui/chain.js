// Этапы сквозных сценариев. C1 — основной показ (Р4 «Оптимизация системы ППД»), C2 — «Отклонение добычи» (Д2 → Д4 → Б3)
import { nodeOf } from '../engine/exec.js';

const has = (r, c) => !!r && r.hist.some((h) => h.code === c);
const at = (r, c) => !!r && r.tokens.some((k) => nodeOf(r.proc, k.n)?.code === c && !k.join);
const atWait = (r, c) => !!r && r.tokens.some((k) => nodeOf(r.proc, k.n)?.code === c && k.wait);

function stagesC1(runs) {
  const r4 = runs.find((r) => r.proc === 'Р4');
  const b3 = runs.find((r) => r.proc === 'Б3');
  return [
    { key: 'an', title: 'Энергетическое состояние проанализировано', who: 'ЦИО ЭМГ', role: 'cio', done: has(r4, '4.1'), cur: at(r4, '4.1') },
    { key: 'rank', title: 'Ячейки ранжированы, мероприятия подобраны', who: 'Система · ABAI УЗ 2.0', role: null, done: has(r4, '4.3'), cur: false },
    { key: 'list', title: 'Перечень мероприятий сформирован', who: 'ЦИО ЭМГ', role: 'cio', done: has(r4, '4.4'), cur: at(r4, '4.4') },
    { key: 'agree', title: 'Перечень согласован', who: 'Департаменты ЭМГ', role: 'dzo', done: has(r4, '4.5'), cur: at(r4, '4.5') },
    { key: 'krs', title: 'Нагнетательная скважина отремонтирована', who: 'Подрядчик · Департаменты ЭМГ · ЦИО', role: 'contractor', done: has(b3, '3.13'), cur: !!b3 && !has(b3, '3.13') },
    { key: 'run', title: 'Новые режимы закачки запущены', who: 'ЦИО ЭМГ', role: 'cio', done: has(r4, '4.7'), cur: at(r4, '4.7') && !atWait(r4, '4.7') },
    { key: 'eff', title: 'Эффект оценён', who: 'Система · Департаменты ЭМГ', role: 'dzo', done: has(r4, '4.10'), cur: has(r4, '4.7') && !has(r4, '4.10') },
  ];
}

function stagesC2(runs) {
  const d2 = runs.find((r) => r.proc === 'Д2');
  const d4 = runs.find((r) => r.proc === 'Д4');
  const b3 = runs.find((r) => r.proc === 'Б3');
  return [
    { key: 'detect', title: 'Отклонение выявлено', who: 'Система · ЦД добычи', role: null, done: has(d2, '2.2') },
    { key: 'cause', title: 'Причина определена', who: 'ЦИО ЭМГ', role: 'cio', done: has(d2, '2.4.3'), cur: at(d2, '2.4.3') },
    { key: 'gno', title: 'Оборудование подобрано и утверждено', who: 'Департаменты ЭМГ · Подрядчик · КМГИ', role: 'dzo', done: has(d4, '4.5.5'), cur: !!d4 && !has(d4, '4.5.5') },
    { key: 'repair', title: 'Ремонт скважины выполнен', who: 'Департаменты ЭМГ · ЦИО', role: 'dzo', done: has(b3, '3.13'), cur: (!!b3 && !has(b3, '3.13')) || (!!d4 && has(d4, '4.5.5') && !b3) },
    { key: 'regime', title: 'Скважина выведена на режим', who: 'НГДУ «Кайнармунайгаз»', role: 'ngdu', done: has(d4, '4.9'), cur: at(d4, '4.9') },
    { key: 'effect', title: 'Эффект подтверждён', who: 'ЦИО ЭМГ · Департаменты ЭМГ', role: 'cio', done: has(d2, '2.11'), cur: false },
  ];
}

export function chainStages(s, id = 'C1') {
  const runs = Object.values(s.runs).filter((r) => r.chain === id);
  const st = id === 'C1' ? stagesC1(runs) : stagesC2(runs);
  const doneN = st.filter((x) => x.done).length;
  return { stages: st, runs, done: doneN, total: st.length, finished: doneN === st.length };
}

// Текущие задачи цепочки
export function chainTasks(s, id = 'C1') {
  const res = [];
  for (const r of Object.values(s.runs)) {
    if (r.chain !== id || r.status !== 'active') continue;
    for (const k of r.tokens) {
      if (k.join || k.wait) continue;
      const n = nodeOf(r.proc, k.n);
      if (n && n.kind === 'task') res.push({ run: r, node: n, tok: k });
    }
  }
  return res;
}

// Состояние блока 3 по ходу Р4: доля восстановления давления (0…1) и состояние нагнетательной скв. в ремонте
export function p4State(s) {
  const runs = Object.values(s.runs).filter((r) => r.chain === 'C1');
  const r4 = runs.find((r) => r.proc === 'Р4');
  const b3 = runs.find((r) => r.proc === 'Б3');
  const k = has(r4, '4.9') ? 1 : has(r4, '4.7') ? 0.35 : 0;
  const krs = has(b3, '3.13') ? 'inj' : b3 ? 'repair' : 'stop';
  return { k, krs, launched: has(r4, '4.7'), ranked: has(r4, '4.2') };
}
