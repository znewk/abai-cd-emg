// Модель аналитики актива: каскад потенциала, потери по источникам и объектам, возможности с вариантами.
// Классификатор потерь — RACI «Добыча» ЭМГ (ВСП, отказы, остановы, простои, темп падения); TO-BE Д2.3, Д3.11–3.13.
// Все значения — демонстрационные, детерминированные по фонду прототипа.
import { signal } from '@preact/signals';
import { calc } from './FieldMap.jsx';
import { p4State } from './chain.js';
import { GEO, WELL, P4, BLOCKS, inBlock, NODE } from '../data/field.js';
import { workState, signalsFor } from '../data/works.js';

const KEY = 'emg-cd-price';
export const PRICE = signal(Number(localStorage.getItem(KEY)) || 99000); // ₸/т — параметр (оценка нетбэка из ИИ-карты)
export const setPrice = (v) => { PRICE.value = v; localStorage.setItem(KEY, String(v)); };
export const PLAN = 2521;

export const CATS = [
  { k: 'repair', l: 'Ремонт и ожидание бригады', c: '#5b6ee8', src: 'ABAI Цифровой мониторинг ТКРС', d: 'скважины в ремонте и в очереди на бригаду' },
  { k: 'stop', l: 'Простой фонда', c: 'var(--mu2)', src: 'ABAI ЦД добычи · классификация фонда', d: 'остановленные скважины без ремонта' },
  { k: 'regime', l: 'Отклонение от техрежима', c: '#e7a01b', src: 'ABAI Технологический режим 2.0', d: 'факт ниже режима в пределах допуска' },
  { k: 'gno', l: 'Снижение подачи ГНО', c: '#e5484d', src: 'ABAI ЦД добычи · ABAI Подбор ГНО', d: 'падение подачи насоса, риск отказа' },
  { k: 'ppd', l: 'Недокомпенсация закачки', c: '#0f7a8a', src: 'ABAI УЗ 2.0', d: 'темп падения из-за снижения пластового давления' },
  { k: 'infra', l: 'Ограничения нефтесбора', c: '#b8741a', src: 'ЦД наземной инфраструктуры · ИМА', d: 'противодавление на узле, узкое место коллектора' },
  { k: 'opt', l: 'Резерв оптимизации режима', c: 'var(--ai)', src: 'ABAI ЦД добычи · ТК на режим (на тесте)', d: 'скважины-кандидаты на увеличение отбора' },
];
export const CAT = Object.fromEntries(CATS.map((c) => [c.k, c]));

const r1 = (x) => Math.round(x * 10) / 10;
const stOf = (ws, w) => ws[w.id] || (w.type === 'inj' ? 'inj' : w.status);
const blockOf = (w) => BLOCKS.find((b) => inBlock(b, w.x, w.z));

// ---------- Потери ----------
export function lossModel(s) {
  const c = calc(s);
  const p4 = p4State(s);
  const ws = c.ws;
  const items = [];
  const add = (w, cat, t, cause, sub) => { if (t > 0.05) items.push({ w, id: w.id, cat, t: r1(t), cause, sub, blk: blockOf(w)?.id || 'none', node: w.agzu }); };
  for (const w of c.prods) {
    const k = stOf(ws, w);
    if (w.num === '2117') {
      if (k === 'alarm') add(w, 'gno', 2.5, 'снижение подачи УЭЦН: ток 24,7 А, дебит 31 м³/сут ниже интервала прогноза');
      if (k === 'repair') add(w, 'repair', 6.3, 'смена УЭЦН по утверждённому дизайну', 'в ремонте');
      continue;
    }
    const n = Number(w.num);
    if (k === 'repair') add(w, 'repair', w.qO, n % 7 < 4 ? 'ожидание бригады ТРС по графику' : 'текущий ремонт: смена ГНО', n % 7 < 4 ? 'ожидание бригады' : 'в ремонте');
    else if (k === 'stop') {
      // потенциал простаивающей скважины — ниже последнего режима (оценка после вывода из бездействия)
      const unp = w.wc >= 90 || n % 4 === 0;
      add(w, 'stop', w.qO * 0.32, unp ? `обводнённость ${w.wc}%, дебит ниже порога рентабельности` : n % 3 ? 'остановлена: ожидание решения по выводу из бездействия' : 'остановлена по ограничению отбора', unp ? 'нерентабельна' : 'потенциал');
    }
    else if (k === 'warn') add(w, 'regime', w.qO * 0.12, `дебит ниже техрежима на ${8 + (n % 9)}%`);
  }
  // Недокомпенсация закачки — реагирующие скважины ячеек блока 3
  const left = p4.k >= 1 ? 0 : p4.launched ? 0.5 : 1;
  for (const cell of P4.cells) {
    const sk = cell.prods.reduce((a, p) => a + p.k, 0);
    for (const p of cell.prods) add(WELL[p.id], 'ppd', cell.dQo * (p.k / sk) * left, `${cell.title.toLowerCase()}: ${cell.problem.toLowerCase()}`);
  }
  // Ограничение нефтесбора: коллектор АГЗУ-7 — ДНС-1 (противодавление)
  const infraDone = s.applied?.infra7;
  const a7 = c.prods.filter((w) => w.agzu === 'agzu7' && stOf(ws, w) === 'work');
  const a7q = a7.reduce((a, w) => a + w.qO, 0);
  if (!infraDone) for (const w of a7) add(w, 'infra', (6.4 * w.qO) / a7q, 'противодавление в коллекторе АГЗУ-7 — ДНС-1: линейное давление выше расчётного на 0,4 МПа');
  // Резерв оптимизации: высокодебитные скважины с недогрузкой насоса
  const optDone = s.applied?.opt;
  if (!optDone) c.prods.filter((w) => stOf(ws, w) === 'work' && w.num !== '2117').sort((a, b) => b.qL - a.qL).slice(0, 12)
    .forEach((w, i) => add(w, 'opt', w.qO * (0.09 - i * 0.003), 'заполнение насоса ниже 70%: возможен рост отбора при смене режима'));
  const byCat = Object.fromEntries(CATS.map((x) => [x.k, r1(items.filter((i) => i.cat === x.k).reduce((a, i) => a + i.t, 0))]));
  const total = r1(Object.values(byCat).reduce((a, b) => a + b, 0));
  const fact = Math.round(c.qO);
  const tech = Math.round(fact + total);
  const unprof = r1(items.filter((i) => i.sub === 'нерентабельна').reduce((a, i) => a + i.t, 0));
  const econ = Math.round(tech - unprof);
  items.sort((a, b) => b.t - a.t);
  return { c, items, byCat, total, fact, tech, econ, plan: PLAN, unprof, wait: items.filter((i) => i.sub === 'ожидание бригады') };
}

// Динамика потерь за 30 суток по источникам (последние сутки — текущие значения)
function rng(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; }
export function lossTrend(m) {
  const r = rng(11);
  const days = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(2026, 11, 1 - i);
    const x = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
    const v = {};
    for (const cat of CATS) {
      const now = m.byCat[cat.k];
      const drift = cat.k === 'repair' ? 1 - i * 0.008 : cat.k === 'ppd' ? 1 - i * 0.004 : 1;
      v[cat.k] = i === 0 ? now : cat.k === 'gno' ? (i > 1 ? 0 : now * 0.6) : Math.max(0, now * drift * (0.9 + r() * 0.2));
    }
    days.push({ x, v });
  }
  return days;
}

export const money = (t, days = 1) => (t * days * PRICE.value) / 1e6; // млн ₸
export const fmtM = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1).replace('.', ',')} млрд` : v >= 10 ? `${Math.round(v)} млн` : `${v.toFixed(1).replace('.', ',')} млн`);

// ---------- Возможности и рекомендации ----------
// src: системы и модели; status: работает / на тесте / не настроено / расчёт
export function opportunities(s, m = lossModel(s)) {
  const c1 = workState(s, 'C1'), c2 = workState(s, 'C2');
  const sig = signalsFor(s);
  const wait = m.wait.slice(0, 5);
  const waitT = r1(wait.reduce((a, i) => a + i.t, 0));
  const stopPot = m.items.filter((i) => i.cat === 'stop' && i.sub === 'потенциал').slice(0, 5);
  const stopT = r1(stopPot.reduce((a, i) => a + i.t, 0));
  const reg = m.items.filter((i) => i.cat === 'regime');
  const regT = r1(reg.reduce((a, i) => a + i.t, 0) * 0.75);
  const out = [
    {
      id: 'repair', cat: 'repair', title: `Сократить очередь на ремонт: ${wait.length} скважин ждут бригаду`, effect: r1(waitT * 0.6),
      why: `Потери из-за ожидания бригады — ${fmtNumS(waitT)} т/сут. Очередь отсортирована по потерям: первой идёт скв. ${wait[0]?.w.num}.`,
      src: [['tkrs', 'ABAI Цифровой мониторинг ТКРС'], ['calc', 'приоритет по потерям — расчёт ЦД']], model: 'Оптимизация графика бригад (ИИ-Б-11) — не внедрено; приоритет считается по потерям',
      feas: [['Бригада', 'КРС-2 освобождается через 1 сут', true], ['Оборудование', 'ГНО на складе', true]], days: 3, cost: 4.2, costL: 'перестановка бригады, доп. переезд',
      variants: [
        { id: 'v1', l: 'Переставить ТРС-1 на скважины очереди по убыванию потерь', effect: r1(waitT * 0.6), cost: 1.1, days: 3, risk: 'низкий', rec: true },
        { id: 'v2', l: 'Привлечь дополнительную бригаду ТРС на 2 недели', effect: r1(waitT * 0.9), cost: 18.5, days: 5, risk: 'средний: мобилизация' },
        { id: 'v3', l: 'Оставить текущий график', effect: 0, cost: 0, days: 0, risk: '—' },
      ],
      act: { kind: 'apply' }, items: wait,
    },
    {
      id: 'ppd', cat: 'ppd', title: 'Оптимизировать систему ППД блока 3', effect: c1.finished ? 0 : 8.6,
      why: 'Пластовое давление в блоке 3 падает 11 месяцев, компенсация отбора 84%. Расчёт на модели блока: перераспределение закачки, контроль компенсации и ввод нагн. скв. 2244 из бездействия.',
      src: [['uz', 'ABAI УЗ 2.0'], ['opt', 'Optimize']], model: 'УЗ 2.0 (ИИ-Р-04) — для ЭМГ не настроено; NUMEX Optimize (ИИ-Р-05) — внедрено, требует адаптации',
      feas: [['Бригада КРС', 'окно КРС-4 через 2 сут', true], ['КНС-1', 'загрузка 78% → 86%', true]], days: 30, cost: 9.8, costL: 'КРС нагн. скв. 2244 (64 ч)',
      variants: [
        { id: 'e417', l: 'Перераспределение + контроль компенсации + ввод из бездействия', effect: 8.6, cost: 9.8, days: 30, risk: 'низкий', rec: true },
        { id: 'e388', l: 'Перераспределение без ввода скв. 2244', effect: 5.4, cost: 0.3, days: 20, risk: 'компенсация останется < 1,0' },
        { id: 'e256', l: 'Увеличение закачки без снижения в зоне прорыва', effect: 3.9, cost: 0.3, days: 20, risk: 'рост обводнённости скв. 194' },
      ],
      act: { kind: 'work', wid: 'C1', sig: 'g1' }, ws: c1,
    },
    {
      id: 'gno', cat: 'gno', title: 'Заменить УЭЦН на скв. 2117 до отказа', effect: c2.finished ? 0 : 2.3,
      why: 'Подача насоса падает: ток 24,7 А при норме 31,5, дебит жидкости 31 м³/сут ниже интервала прогноза 50–55. Наработка 418 сут при МРП по аналогам 410.',
      src: [['pdim', 'ABAI ЦД добычи'], ['ai', 'ИИ ПГНО (ИИ-Д-07) · работает для ЭМГ']], model: 'ПГНО: МРП нового дизайна 410 сут (P10–P90: 330–520), причина отказа — износ рабочих органов (38 аналогов)',
      feas: [['Бригада ТРС', 'ТРС-3 через 1 сут', true], ['УЭЦН', 'ЭЦН5-60-1200 на складе подрядчика', true]], days: 4, cost: 6.5, costL: 'ТРС + УЭЦН',
      variants: [
        { id: 'a', l: 'Замена на ЭЦН5-60-1200 по расчётному дизайну', effect: 2.3, cost: 6.5, days: 4, risk: 'низкий', rec: true },
        { id: 'b', l: 'Снизить частоту и работать до отказа', effect: -0.6, cost: 0, days: 0, risk: 'высокий: отказ в течение 2–4 недель' },
      ],
      act: { kind: 'work', wid: 'C2', sig: 'g2' }, ws: c2,
    },
    {
      id: 'regime', cat: 'regime', title: `Вернуть на режим ${reg.length} скважин с отклонением`, effect: regT,
      why: 'Факт ниже техрежима на 8–16%. По прогнозу техрежима направление — «повысить»; причины уточняет НГДУ при обходе.',
      src: [['pdim', 'ABAI ЦД добычи'], ['ai', 'ТР 2.0 (ИИ-Д-02) · на тесте']], model: 'Технологический режим: прогноз на 30 дней с диапазоном, направление «сохранить / снизить / повысить»',
      feas: [['НГДУ', 'обход в рамках суточного задания', true]], days: 2, cost: 0.4, costL: 'режимные мероприятия',
      variants: [
        { id: 'a', l: 'Суточное задание НГДУ: проверка и восстановление режима', effect: regT, cost: 0.4, days: 2, risk: 'низкий', rec: true },
        { id: 'b', l: 'Только скважины с отклонением > 12%', effect: r1(regT * 0.55), cost: 0.2, days: 1, risk: 'низкий' },
      ],
      act: { kind: 'apply' }, items: reg.slice(0, 6),
    },
    {
      id: 'infra7', cat: 'infra', title: 'Снять ограничение коллектора АГЗУ-7 — ДНС-1', effect: s.applied?.infra7 ? 0 : 6.4,
      why: 'Линейное давление на АГЗУ-7 выше расчётного на 0,4 МПа: по гидравлическому расчёту — отложения АСПО в коллекторе. Противодавление ограничивает отбор 26 скважин.',
      src: [['infra', 'ЦД наземной инфраструктуры'], ['calc', 'ИМА · гидравлический расчёт (на тесте)']], model: 'Расчёт по модели нефтесбора (InfraPlan / Digital Twin) — расчёт, не ИИ',
      feas: [['Агрегат АДП', 'свободен', true], ['ДНС-1', 'приём жидкости с запасом 12%', true]], days: 2, cost: 2.8, costL: 'промывка коллектора',
      variants: [
        { id: 'a', l: 'Горячая промывка коллектора (АДП)', effect: 6.4, cost: 2.8, days: 2, risk: 'низкий · повторить через 4–6 мес', rec: true },
        { id: 'b', l: 'Перевод 6 скважин на АГЗУ-8', effect: 3.1, cost: 1.2, days: 3, risk: 'загрузка АГЗУ-8 до 94%' },
        { id: 'c', l: 'Замена участка коллектора 1,8 км', effect: 6.9, cost: 410, days: 120, risk: 'CAPEX, проект' },
      ],
      act: { kind: 'apply' },
    },
    {
      id: 'opt', cat: 'opt', title: 'Увеличить отбор на 12 скважинах с недогрузкой насоса', effect: s.applied?.opt ? 0 : r1(m.byCat.opt * 0.8),
      why: 'Заполнение насоса ниже 70% при запасе по динамическому уровню. Смена режима (частота, длина хода) даёт рост отбора без ремонта.',
      src: [['pdim', 'ABAI ЦД добычи · ТК на режим'], ['ai', 'ТР 2.0 · на тесте']], model: 'Функция «ТК на режим и заглубление» Nedra Digital Twin — на стенде, для ЭМГ не внедрена',
      feas: [['СУ/ЧРП', 'на 9 из 12 скважин — дистанционно', true], ['ДНС-1', 'запас по приёму', true]], days: 1, cost: 0.2, costL: 'режимные изменения',
      variants: [
        { id: 'a', l: 'Изменить частоту на 9 скважинах с ЧРП дистанционно', effect: r1(m.byCat.opt * 0.6), cost: 0.1, days: 1, risk: 'низкий', rec: true },
        { id: 'b', l: 'Все 12 скважин, 3 — со сменой длины хода', effect: r1(m.byCat.opt * 0.8), cost: 0.2, days: 3, risk: 'низкий' },
      ],
      act: { kind: 'apply' },
    },
    {
      id: 'stop', cat: 'stop', title: `Вывести из бездействия ${stopPot.length} скважин с потенциалом`, effect: r1(stopT * 0.7),
      why: 'Простаивающие скважины с обводнённостью ниже 92% и запасом по пластовому давлению. Остальные простаивающие — нерентабельны при текущей цене.',
      src: [['pdim', 'ABAI ЦД добычи · классификация фонда'], ['calc', 'экономика скважины — расчёт ЦД']], model: 'Классификация фонда Nedra Digital Twin — на стенде; рентабельность — расчёт по цене реализации',
      feas: [['Бригада ПРС', 'по графику через 6–10 сут', false], ['ГНО', 'на 3 из 5 скважин', false]], days: 12, cost: 21, costL: 'ПРС + ГНО',
      variants: [
        { id: 'a', l: 'Поэтапный вывод: 3 скважины с ГНО в наличии', effect: r1(stopT * 0.45), cost: 12, days: 8, risk: 'средний', rec: true },
        { id: 'b', l: 'Все 5 скважин после поставки ГНО', effect: r1(stopT * 0.7), cost: 21, days: 25, risk: 'срок поставки' },
      ],
      act: { kind: 'apply' }, items: stopPot,
    },
    {
      id: 'grp', cat: 'regime', title: 'Кандидаты на ГРП: 3 скважины класса «рекомендуется»', effect: 7.5, tag: 'ГТМ',
      why: 'Подбор ГТМ ранжирует скважины по аналогам из 1 056 ГРП. Рейтинг — место в списке, а не вероятность успеха.',
      src: [['gtm', 'ABAI ПиАЭГТМ 2.0'], ['ai', 'Подбор ГТМ (ИИ-Д-05) · работает']], model: 'Классы «рекомендуется / на рассмотрение / не рекомендуется»; только ГРП',
      feas: [['Флот ГРП', 'в программе ГТМ 2027', false]], days: 60, cost: 96, costL: '3 ГРП',
      variants: [
        { id: 'a', l: 'Включить 3 скважины в программу ГТМ 2027', effect: 7.5, cost: 96, days: 60, risk: 'средний', rec: true },
        { id: 'b', l: 'Пилот на одной скважине с наибольшим рейтингом', effect: 2.8, cost: 32, days: 45, risk: 'низкий' },
      ],
      act: { kind: 'apply' },
    },
  ];
  for (const o of out) {
    o.money = money(Math.max(0, o.effect), 30);
    o.status = o.act.kind === 'work' ? (o.ws?.exists ? (o.ws.finished ? 'выполнено' : 'в работе') : 'предложено') : s.applied?.[o.id] ? 'принято' : 'предложено';
    o.sig = o.act.sig && sig.find((g) => g.id === o.act.sig);
  }
  return out.sort((a, b) => (a.status === 'выполнено') - (b.status === 'выполнено') || b.money - a.money);
}
const fmtNumS = (v) => String(v).replace('.', ',');
export { stOf, blockOf, NODE, GEO };

// ---------- Ремонты и бригады (ABAI Цифровой мониторинг ТКРС / Nedra WWO) ----------
// Бригады, текущие ремонты, очередь по потерям. Операции и нормы — по УНВ, демонстрационные.
const OPS_TRS = [['Глушение', 6], ['Подъём ГНО', 10], ['Ревизия, замена оборудования', 8], ['Спуск ГНО', 10], ['Освоение, вывод на режим', 8]];
const OPS_KRS = [['Глушение', 6], ['Подъём НКТ с пакером', 10], ['Шаблонирование колонны', 12], ['Спуск НКТ с пакером', 12], ['Опрессовка', 8], ['Освоение под закачку', 16]];
export function repairModel(s) {
  const m = lossModel(s);
  const rep = m.items.filter((i) => i.cat === 'repair' && i.w.num !== '1405' && i.w.num !== '2117');
  const inRep0 = rep.filter((i) => i.sub === 'в ремонте');
  const inRep = inRep0.slice(0, 6);
  const queue = [...rep.filter((i) => i.sub !== 'в ремонте'), ...inRep0.slice(6).map((i) => ({ ...i, sub: 'ожидание бригады' }))];
  const p4 = p4State(s);
  const c2 = workState(s, 'C2');
  const moved = s.applied?.repair;
  // Бригады: ТРС-1..4, КРС-2, КРС-4
  const B = [
    { id: 'trs1', n: 'ТРС-1', kind: 'ТРС', org: 'Подрядчик А' },
    { id: 'trs2', n: 'ТРС-2', kind: 'ТРС', org: 'Подрядчик А' },
    { id: 'trs3', n: 'ТРС-3', kind: 'ТРС', org: 'Подрядчик Б' },
    { id: 'trs4', n: 'ТРС-4', kind: 'ТРС', org: 'Подрядчик Б' },
    { id: 'trs5', n: 'ТРС-5', kind: 'ТРС', org: 'Подрядчик Б' },
    { id: 'trs6', n: 'ТРС-6', kind: 'ТРС', org: 'Подрядчик А' },
    { id: 'krs2', n: 'КРС-2', kind: 'КРС', org: 'Подрядчик В' },
    { id: 'krs4', n: 'КРС-4', kind: 'КРС', org: 'Подрядчик В' },
  ];
  const r = rng(41);
  const jobs = [];
  const now = 0; // сутки от текущего момента
  // текущие ремонты — по бригадам ТРС; остальные «в ремонте» без бригады — ожидают подъёмник
  inRep.forEach((it, i) => {
    const b = B[i];
    const ops = OPS_TRS;
    const norm = ops.reduce((a, o) => a + o[1], 0);
    const done = Math.round(norm * (0.2 + r() * 0.6));
    const npv = r() < 0.35 ? Math.round(2 + r() * 6) : 0;
    jobs.push({ b: b.id, w: it.w, it, start: -(done + npv) / 24, dur: (norm + npv) / 24, norm, done, npv, ops, kind: 'ТРС', cur: true });
  });
  // скв. 2117 — ТРС-3 после решения по C2
  if (c2.exists && !c2.acts.b10?.done && c2.acts.b6?.done) jobs.push({ b: 'trs3', w: WELL.w2117, start: 0.2, dur: 1.9, norm: 42, done: c2.acts.b7?.done ? 42 : 14, npv: 0, ops: OPS_TRS, kind: 'ТРС', cur: true, hero: true });
  // КРС нагн. 2244 — по стадиям C1
  const krsW = WELL[P4.cells.find((c) => c.krs).inj];
  if (p4.krs === 'repair') jobs.push({ b: 'krs4', w: krsW, start: -0.6, dur: 64 / 24, norm: 64, done: 24, npv: 0, ops: OPS_KRS, kind: 'КРС', cur: true, ppd: true });
  else if (p4.krs === 'stop' && workState(s, 'C1').acts?.a3?.done) jobs.push({ b: 'krs4', w: krsW, start: 2, dur: 64 / 24, norm: 64, done: 0, npv: 0, ops: OPS_KRS, kind: 'КРС', plan: true, ppd: true });
  jobs.push({ b: 'krs2', w: WELL[Object.keys(WELL).find((k) => WELL[k].num === '1405')] || krsW, start: -1.4, dur: 3.1, norm: 74, done: 34, npv: 4, ops: OPS_KRS, kind: 'КРС', cur: true });
  // очередь: план по графику (без оптимизации — по дате заявки), с перестановкой — по потерям
  const q = [...queue].sort((a, b) => (moved ? b.t - a.t : Number(a.w.num) % 13 - Number(b.w.num) % 13));
  const free = B.slice(0, 6).map((b) => ({ b: b.id, at: Math.max(0, ...jobs.filter((j) => j.b === b.id).map((j) => j.start + j.dur)) }));
  q.forEach((it) => {
    free.sort((a, b) => a.at - b.at);
    const f = free[0];
    const start = f.at + 0.25;
    jobs.push({ b: f.b, w: it.w, it, start, dur: 1.8, norm: 42, done: 0, npv: 0, ops: OPS_TRS, kind: 'ТРС', plan: true, wait: start });
    f.at = start + 1.8;
  });
  const waitLoss = q.reduce((a, it) => { const j = jobs.find((x) => x.it === it); return a + it.t * (j ? j.start + j.dur : 0); }, 0);
  // НПВ по бригадам за месяц (WWO: баланс времени)
  const bal = B.map((b, i) => ({ ...b, prod: 78 - i * 3 - Math.round(r() * 6), npvC: 6 + Math.round(r() * 8), npvZ: 4 + Math.round(r() * 7) }));
  bal.forEach((x) => { x.move = 100 - x.prod - x.npvC - x.npvZ; });
  return { m, B, jobs, queue: q, inRep, waitLoss: r1(waitLoss), bal, moved };
}
