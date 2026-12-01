// Этапы сквозного сценария «Отклонение → решение → эффект» (цепочка C1)
import { nodeOf } from '../engine/exec.js';

const has = (r, c) => r && r.hist.some((h) => h.code === c);
const at = (r, c) => r && r.tokens.some((k) => nodeOf(r.proc, k.n)?.code === c && !k.join);

export function chainStages(s) {
  const runs = Object.values(s.runs).filter((r) => r.chain === 'C1');
  const d2 = runs.find((r) => r.proc === 'Д2');
  const d4 = runs.find((r) => r.proc === 'Д4');
  const b3 = runs.find((r) => r.proc === 'Б3');
  const st = [
    { key: 'detect', title: 'Отклонение выявлено', who: 'Система · ЦД добычи', role: null, done: has(d2, '2.2'), run: d2 },
    { key: 'cause', title: 'Причина определена', who: 'ЦИО ЭМГ', role: 'cio', done: has(d2, '2.4.3'), cur: at(d2, '2.4.3'), run: d2 },
    { key: 'gno', title: 'Оборудование подобрано и утверждено', who: 'Департаменты ЭМГ · Подрядчик · КМГИ', role: 'dzo', done: has(d4, '4.5.5'), cur: !!d4 && !has(d4, '4.5.5'), run: d4 },
    { key: 'repair', title: 'Ремонт скважины выполнен', who: 'Департаменты ЭМГ · ЦИО', role: 'dzo', done: has(b3, '3.13'), cur: !!b3 && !has(b3, '3.13') || (!!d4 && has(d4, '4.5.5') && !b3), run: b3 },
    { key: 'regime', title: 'Скважина выведена на режим', who: 'НГДУ «Кайнармунайгаз»', role: 'ngdu', done: has(d4, '4.9'), cur: at(d4, '4.9'), run: d4 },
    { key: 'effect', title: 'Эффект подтверждён', who: 'ЦИО ЭМГ · Департаменты ЭМГ', role: 'cio', done: has(d2, '2.11'), cur: false, run: d2 },
  ];
  const doneN = st.filter((x) => x.done).length;
  return { stages: st, runs, d2, d4, b3, done: doneN, total: st.length, finished: doneN === st.length };
}

// Текущие задачи цепочки
export function chainTasks(s) {
  const res = [];
  for (const r of Object.values(s.runs)) {
    if (r.chain !== 'C1' || r.status !== 'active') continue;
    for (const k of r.tokens) {
      if (k.join) continue;
      const n = nodeOf(r.proc, k.n);
      if (n && n.kind === 'task') res.push({ run: r, node: n, tok: k });
    }
  }
  return res;
}
