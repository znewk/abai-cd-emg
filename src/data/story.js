// Сюжет прототипа: объекты, экземпляры процессов на момент входа, связи процессов в сквозной цепочке.
// Шаги и их порядок — из BPMN ЭМГ TO-BE; объекты, номера и замеры — демонстрационные.
import { WELL, FIELD, NEW_WELL, P4 } from './field.js';
import { procName, isTask } from './catalog.js';
import { graph, setRules, T0, stepDuration, nodeByCode } from '../engine/exec.js';
import { seedSignals } from './works.js';

// ---------- Объекты ----------
export const OBJ = {
  ima: { id: 'ima', kind: 'model', name: 'ИМА В. Молдабек', sub: 'Интегрированная модель актива · версия 2027', twin: 'prod' },
  gtm2027: { id: 'gtm2027', kind: 'program', name: 'Программа ГТМ 2027', sub: 'Годовая программа геолого-технических мероприятий ЭМГ', twin: 'plast' },
  nmd: { id: 'nmd', kind: 'doc', name: 'Методика анализа эффективности ГТМ', sub: 'Нормативно-методический документ КМГ · актуализация', twin: 'plast' },
  ggdm: { id: 'ggdm', kind: 'model', name: 'ГГДМ В. Молдабек', sub: 'Геолого-гидродинамическая модель · актуализация 2026', twin: 'plast' },
  pipe7: { id: 'pipe7', kind: 'pipe', name: 'Коллектор АГЗУ-7 — ДНС-1', sub: 'Нефтесборный трубопровод · диагностика 2026', twin: 'infra' },
  ksv: { id: 'ksv', kind: 'project', name: 'Обустройство участка «Юго-Восток»', sub: 'Концептуальное проектирование наземного обустройства', twin: 'infra' },
  w4530: { id: 'w4530', kind: 'well', name: 'скв. 4530', sub: 'Проектная наклонно-направленная скважина', twin: 'well' },
  blk3: { id: 'blk3', kind: 'block', name: 'Блок 3 · В. Молдабек', sub: 'Система поддержания пластового давления северо-западного участка', twin: 'plast' },
};
export function objOf(id) {
  if (OBJ[id]) return OBJ[id];
  const w = WELL[id];
  if (w) {
    return {
      id, kind: 'well', well: w, name: `скв. ${w.num}`, twin: 'well',
      sub: w.type === 'drill' ? 'Горизонтальная скважина · бурение' :
        w.type === 'inj' ? 'Нагнетательная скважина' : `Добывающая скважина · ${w.gno}`,
    };
  }
  return { id, kind: 'other', name: id };
}

// ---------- Названия экземпляров ----------
export function runTitle(run) {
  const o = objOf(run.obj);
  switch (run.proc) {
    case 'Р4': return `Оптимизация ППД · ${o.name}`;
    case 'Д2': return `Отклонение добычи · ${o.name}`;
    case 'Д4': return `Подбор ГНО · ${o.name}`;
    case 'Б3': return `${run.choices['Вид ремонта?'] === 'КРС' ? 'Капитальный' : 'Текущий'} ремонт · ${o.name}`;
    case 'Д1': return `Качество данных · ${o.name}`;
    case 'Б2': return `Бурение · ${o.name}`;
    case 'Б1': return `Технический проект · ${o.name}`;
    case 'Д6': return `Диагностика · ${o.name}`;
    default: return o.name;
  }
}

// ---------- Правила сквозных цепочек ----------
// C1 (основной показ): Р4 «Оптимизация системы ППД» → Б3 КРС нагнетательной скважины → Р4 сопровождение и эффект
// C2: Д2 «Отклонение добычи» → Д4 подбор ГНО → Б3 ТРС → Д2 эффект
const KRS_WELL = P4.cells.find((c) => c.krs).inj;
setRules({
  title: runTitle,
  links: [
    // Р4 4.5 согласован → Б3 (вход «Р4. Шаг 4.5. Рассмотрение и согласование перечня мероприятий по ППД»)
    { when: { chain: 'C1', proc: 'Р4', done: ['4.5'] }, start: { proc: 'Б3', obj: KRS_WELL, at: ['3.2.2'], choices: { 'Вид ремонта?': 'КРС', 'Отклонения выявлены?': 'Нет' } } },
    // Б3: скважина принята из ремонта → Р4 4.7 «Сопровождение реализации мероприятий» становится доступным ЦИО
    { when: { chain: 'C1', proc: 'Б3', done: ['3.13'] }, unwait: { proc: 'Р4', code: '4.7' } },
    // Д2: отклонение не устраняется режимом → «Инициирование внешних процессов Д4 и/или ТОиР/ПРС»
    {
      when: { chain: 'C2', proc: 'Д2', throw: /Инициирование внешних процессов/ },
      start: { proc: 'Д4', choices: { 'Требуется новый подбор?': 'ДА', 'Тип ГНО': 'УЭЦН / УЭВН', 'Решение утверждено?': 'ДА', 'Параметры соответствуют расчетным?': 'ДА' } },
    },
    // Д4: дизайн ГНО утверждён → Б3 (вход «Д4. Шаги 4.4.2 / 4.5.5. Утверждение дизайна»)
    { when: { chain: 'C2', proc: 'Д4', done: ['4.5.5', '4.4.2'] }, start: { proc: 'Б3', at: ['3.2.1'], choices: { 'Вид ремонта?': 'ТРС', 'Отклонения выявлены?': 'Нет' } } },
    // Б3: скважина сдана в эксплуатацию → Д4 4.8 выполнен в рамках ремонта
    { when: { chain: 'C2', proc: 'Б3', done: ['3.13'] }, release: { proc: 'Д4', code: '4.8', note: 'Работы выполнены бригадой ТРС, ГНО спущено' } },
    // Д4: оборудование выведено на режим → Д2 2.11 «Контроль исполнения мероприятий и анализ эффективности»
    { when: { chain: 'C2', proc: 'Д4', end: /Оборудование работает/ }, inject: { proc: 'Д2', code: '2.11' } },
  ],
  waits: {
    'C2:Д4/4.8': { proc: 'Б3', label: 'Выполняется ремонт скважины' },
    'C1:Р4/4.7': { proc: 'Б3', label: `Ожидает ремонта нагн. скв. ${WELL[KRS_WELL].num}` },
  },
  dur: { 'C1:Р4/4.8': 30 * 24 * 3600000, 'C1:Р4/4.9': 2 * 3600000 },
});

export const HERO_CHAIN = 'C1';
export const CHAINS = {
  C1: {
    id: 'C1', main: 'Р4', obj: 'blk3', title: 'Оптимизация системы ППД · блок 3',
    lead: 'Пластовое давление в блоке снижается. ЦИО проанализировал энергетическое состояние, ABAI УЗ 2.0 ранжировал ячейки заводнения и подобрал мероприятия, департаменты согласовали, система проверила инфраструктуру, подрядчик отремонтировал нагнетательную скважину, ЦИО запустил новые режимы закачки и подтвердил эффект.',
  },
  C2: {
    id: 'C2', main: 'Д2', obj: 'w2117', title: 'Отклонение добычи на скв. 2117',
    lead: 'Система выявила снижение дебита. ЦИО определил причину, департаменты подобрали и утвердили оборудование, бригада выполнила ремонт, ЦИО подтвердил эффект — в одной системе, без писем и звонков.',
  },
};

// ---------- Экземпляры на момент входа ----------
function ancestors(proc, codes) {
  const g = graph(proc);
  const targets = codes.map((c) => g.byCode[c].id);
  const res = new Set();
  const q = [...targets];
  const seen = new Set(q);
  while (q.length) {
    const x = q.shift();
    for (const f of g.inn[x]) {
      if (seen.has(f.from)) continue;
      seen.add(f.from); q.push(f.from);
      const n = g.by[f.from];
      if (isTask(n)) res.add(n.code);
    }
  }
  return [...res].sort((a, b) => cmpCode(a, b));
}
const cmpCode = (a, b) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? -1) - (y[i] ?? -1); if (d) return d; }
  return 0;
};

const SEEDS = [
  // Подбор ГНО на скв. 1088 (установки нет на складе): экспертиза дизайна у подрядчика и КМГИ
  { proc: 'Д4', obj: 'w1088', done: ['4.1', '4.2', '4.3', '4.5.1'], at: ['4.5.2', '4.5.3'], ago: 260,
    choices: { 'Тип ГНО': 'УЭЦН / УЭВН' } },
  // Текущий ремонт на скв. 1374 (ПРС-3): ЦИО контролирует ход работ
  { proc: 'Б3', obj: 'w1374', done: ['3.2.1', '3.4.1', '3.5.1', '3.6.1', '3.7.1'], at: ['3.8.1'], ago: 35,
    choices: { 'Вид ремонта?': 'ТРС' } },
  // Капитальный ремонт на скв. 1416: подрядчик разрабатывает план работ
  { proc: 'Б3', obj: 'w1416', done: ['3.2.2', '3.3', '3.4.2'], at: ['3.5.2'], ago: 190,
    choices: { 'Вид ремонта?': 'КРС' } },
  // Качество данных на скв. 1305: НГДУ уточняет замер
  { proc: 'Д1', obj: 'w1305', done: ['1.6', '1.7', '1.8', '1.9'], at: ['1.10'], ago: 75,
    choices: { 'Причина ошибки': 'Ошибка в первичных данных' } },
  // Бурение горизонтальной скв. 4612: сопровождение 24/7 и геонавигация
  { proc: 'Б2', obj: 'w4612', done: ['2.1', '2.2', '2.3', '2.4'], at: ['2.5', '2.6'], ago: 20 },
  // Технический проект на скв. 4530: проектный институт
  { proc: 'Б1', obj: 'w4530', done: ['1.1', '1.2'], at: ['1.3.1'], ago: 1500 },
  // Программа ГТМ 2027: согласование проекта программы департаментами
  { proc: 'Р2', obj: 'gtm2027', done: ['2.1', '2.2', '2.3', '2.4', '2.5', '2.6'], at: ['2.7'], ago: 900 },
  // Методика анализа эффективности ГТМ: утверждение в КМГ
  { proc: 'Р2', obj: 'nmd', done: ['2.15', '2.16.1', '2.17', '2.18.1', '2.18.2', '2.18.3', '2.19'], at: ['2.20'], ago: 2900 },
  // ИМА: методологическая экспертиза КМГИ
  { proc: 'Д3', obj: 'ima', done: ['3.1', '3.2', '3.3', '3.4', '3.5', '3.6'], at: ['3.7'], ago: 1300 },
  // ГГДМ: адаптация модели проектным институтом
  { proc: 'Р5', obj: 'ggdm', at: ['5.23'], ago: 4300 },
  // Трубопровод: приёмка результатов диагностики
  { proc: 'Д6', obj: 'pipe7', done: ['6.1', '6.2', '6.3', '6.4', '6.5'], at: ['6.6'], ago: 600 },
  // Концептуальное проектирование: требования НГДУ к наземной инфраструктуре
  { proc: 'КС1', obj: 'ksv', done: ['1.1', '1.2'], at: ['1.3.1'], ago: 2000 },
];

export function seedState() {
  const st = { v: 5, clock: T0, seq: 0, runs: {}, notes: [], signals: seedSignals() };
  for (const s of SEEDS) {
    const g = graph(s.proc);
    const done = s.done || ancestors(s.proc, s.at);
    const id = 'r' + (++st.seq);
    const run = { id, proc: s.proc, obj: s.obj, chain: s.chain || null, choices: { ...(s.choices || {}) }, tokens: [], hist: [], status: 'active', data: {} };
    // Время: последний выполненный шаг — за s.ago минут до текущего момента
    let t = T0 - s.ago * 60000;
    const ts = [];
    for (let i = done.length - 1; i >= 0; i--) { ts.unshift(t); t -= stepDuration(g.byCode[done[i]]) + 15 * 60000; }
    run.started = t;
    done.forEach((c, i) => {
      const n = g.byCode[c];
      if (!n) return;
      run.hist.push({ n: n.id, code: c, role: n.role, t: ts[i], by: n.role, auto: n.type === 'serviceTask', seeded: true });
    });
    const tLast = ts.length ? ts[ts.length - 1] : T0 - s.ago * 60000;
    for (const c of s.at) {
      const n = nodeByCode(s.proc, c);
      run.tokens.push({ n: n.id, t: tLast });
    }
    run.title = runTitle(run);
    st.runs[id] = run;
  }
  // Уведомления о текущих задачах
  for (const run of Object.values(st.runs)) {
    for (const k of run.tokens) {
      const n = graph(run.proc).by[k.n];
      st.notes.push({ id: 'n' + (++st.seq), role: n.role, t: k.t, text: n.title, runId: run.id, nodeId: n.id, read: false });
    }
  }
  st.notes.sort((a, b) => b.t - a.t);
  return st;
}

// ---------- Временные ряды по скважинам ----------
function rng(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; }

// Скв. 2117: суточная добыча нефти за 30 суток (снижение подачи УЭЦН последние двое суток)
export function heroDaily() {
  const r = rng(2117);
  const days = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(2026, 11, 1 - i);
    let qO = 6.3 + (r() - 0.5) * 0.35;
    if (i === 1) qO = 5.1;
    if (i === 0) qO = 3.8;
    days.push({ x: d, y: +qO.toFixed(2), plan: 6.2 });
  }
  return days;
}
// Двухчасовые замеры за сутки: дебит жидкости и ток двигателя УЭЦН
export function heroTwoHour() {
  const r = rng(77);
  const pts = [];
  for (let i = 12; i >= 0; i--) {
    const t = new Date(2026, 11, 1, 8, 0).getTime() - i * 2 * 3600000;
    const k = i > 5 ? 0 : (6 - i) / 6;
    pts.push({ x: new Date(t), qL: +(52 - 21 * k + (r() - 0.5) * 1.6).toFixed(1), amp: +(31.5 - 6.8 * k + (r() - 0.5) * 0.6).toFixed(1) });
  }
  return pts;
}
// После ремонта: восстановление дебита
export function heroAfter() {
  const base = heroDaily();
  const r = rng(5);
  const after = [];
  for (let i = 1; i <= 6; i++) after.push({ x: new Date(2026, 11, 1 + i), y: i < 2 ? 0 : +(6.1 + (r() - 0.5) * 0.3).toFixed(2), plan: 6.2 });
  return [...base, ...after];
}

export { FIELD, NEW_WELL, cmpCode };
export const procTitle = procName;
