// Модель экрана «Ремонты и бригады»: расстановка очереди по бригадам, график бригад, НПВ, качество ремонтов.
// Числа очереди — из asset.js (QUEUE, CREW_FREE, queueOrder, queueLoss, QUEUE_SUM, CREWS). Новые демо-факты
// объявлены ниже с комментарием «В asset.js:» — их нужно перенести в единый источник.
import { QUEUE, CREW_FREE, queueOrder, queueLoss, QUEUE_SUM, CREWS, WELLS, mln } from '../../data/asset.js';

// ---------- Время: t — сутки от 10.12 08:00 (как CREW_FREE) ----------
const BASE = new Date(2026, 11, 10, 8, 0).getTime();
export const NOW_T = 38 / 1440; // 10.12 08:38
export const H0 = -8 / 24; // начало горизонта графика: 10.12 00:00
export const H1 = 8 - 8 / 24; // конец горизонта: 18.12 00:00 (сутки 10.12–17.12)
const p2 = (n) => String(n).padStart(2, '0');
export function tLabel(t, short) {
  const d = new Date(BASE + Math.round((t * 1440) / 10) * 10 * 60000);
  const hm = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  if (d.getDate() === 10 && d.getMonth() === 11 && !short) return `сегодня ${hm}`;
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)} ${hm}`;
}
export const dayStart = (k) => H0 + k; // полночь k-х суток горизонта
export const dayLabel = (k) => { const d = new Date(BASE + (H0 + k) * 86400000); return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}`; };

// ---------- Демо-факты ремонтов ----------
// В asset.js: подрядчик, от имени которого работает роль contractor
export const MY_ORG = 'Подрядчик А';
// В asset.js: норма времени ремонта скважин очереди, сут (ПРС, по УНВ)
export const REP_DUR = { 2263: 1.5, 1405: 1.0, 1088: 1.5, 1187: 1.0, 1219: 0.75 };
// В asset.js: переезд и монтаж подъёмника перед ремонтом, сут (3 ч)
export const MOVE_D = 0.125;
// В asset.js: окончание текущих работ бригад ПРС, не входящих в CREW_FREE (сут от 10.12 08:00)
export const CREW_END = { 'ПРС-2': 2.5, 'ПРС-4': 3.0, 'ПРС-7': 2.25 };
// В asset.js: поставка УЭЦН для скв. 1088 и бригада после поставки
export const W1088 = { crew: 'ПРС-2', t: 2.5, l: '12.12 20:00', delivery: '12.12' };
// В asset.js: стоимость бригадо-часа, ₸ (для НПВ в претензионной работе)
export const CREW_RATE = { ПРС: 120000, КРС: 210000 };
// В asset.js: норматив НПВ — не более 8 % календарного времени бригады
export const NPV_NORM = 0.08;
export const NPV_HOURS = 216; // календарное время бригады за 01–09.12, ч

const QN = Object.fromEntries(QUEUE.map((q) => [q.num, q]));
const crew = (name) => CREWS.find((c) => c.name === name);
export const ORGS = [...new Set(CREWS.map((c) => c.contractor))];
export const orgOf = (name) => crew(name)?.contractor;

// Порядок очереди и расстановка по освобождению бригад (CREW_FREE)
export function assignment(mode) {
  const order = queueOrder(mode);
  return order.map((q, i) => ({ q, i, crew: CREW_FREE[i].crew, t: CREW_FREE[i].t, l: CREW_FREE[i].l, lossToStart: q.rate * CREW_FREE[i].t, org: crew(CREW_FREE[i].crew)?.contractor }));
}
export const SAVING = { t: QUEUE_SUM.saving, mln: mln(QUEUE_SUM.saving) };
export const curMode = (s) => (s.queueApplied ? 'loss' : 'date');
export { QUEUE, QUEUE_SUM, queueLoss, QN };

// ---------- График бригад ----------
// Вид сегмента: work — бригада на скважине; plan — следующая заявка; cond — план при условии; pause — технологическая пауза;
// move — переезд; npv — непроизводительное время.
const KRS_W = WELLS.filter((x) => x.cat === 'krs').map((x) => x.num);
const OPS = { УЭЦН: 'замена УЭЦН', ШГН: 'замена насоса ШГН' };
// В asset.js: начало текущих ремонтов ПРС (сут от 10.12 08:00, до горизонта графика) и НПВ на текущих работах
const PRS_START = { 'ПРС-1': -1.6, 'ПРС-2': -0.9, 'ПРС-3': -1.2, 'ПРС-4': -1.1, 'ПРС-5': -0.7, 'ПРС-6': -0.4, 'ПРС-7': -0.8 };
const PRS_NPV = { 'ПРС-5': { t0: -8 / 24, t1: -2 / 24, code: 'ПД-02', note: 'ожидание спецтехники подрядчика, 6 ч' }, 'ПРС-4': { t0: -7 / 24, t1: -1 / 24, code: 'ПД-01', note: 'ремонт подъёмника, 6 ч' } };

export function ganttRows(s) {
  const mode = curMode(s);
  const asg = assignment(mode);
  const byCrew = Object.fromEntries(asg.map((a) => [a.crew, a]));
  const rows = [];
  for (const c of CREWS.filter((x) => x.kind === 'ПРС')) {
    const segs = [];
    const free = CREW_FREE.find((f) => f.crew === c.name)?.t ?? CREW_END[c.name];
    const w = WELLS.find((x) => x.num === c.well);
    segs.push({ type: 'work', t0: PRS_START[c.name], t1: free, well: c.well, label: `скв. ${c.well}`, op: `ПРС: ${OPS[w?.gno] || 'ремонт ГНО'}`, rate: w?.pot });
    if (PRS_NPV[c.name]) segs.push({ type: 'npv', ...PRS_NPV[c.name], well: c.well, label: 'НПВ' });
    const a = byCrew[c.name];
    if (a) {
      segs.push({ type: 'move', t0: free, t1: free + MOVE_D, label: 'переезд', well: a.q.num });
      segs.push({ type: 'plan', t0: free + MOVE_D, t1: free + MOVE_D + REP_DUR[a.q.num], well: a.q.num, label: `скв. ${a.q.num}`, op: `ПРС: ${a.q.cause}`, rate: a.q.rate, prio: a.i + 1, design: a.q.design });
    }
    if (c.name === W1088.crew) {
      const q = QN['1088'];
      segs.push({ type: 'move', t0: W1088.t, t1: W1088.t + MOVE_D, label: 'переезд', well: '1088' });
      segs.push({ type: 'cond', t0: W1088.t + MOVE_D, t1: W1088.t + MOVE_D + REP_DUR['1088'], well: '1088', label: 'скв. 1088', op: `ПРС: ${q.cause.split(';')[0]}`, cond: `после поставки УЭЦН ${W1088.delivery}`, rate: q.rate, design: q.design });
    }
    rows.push({ crew: c.name, kind: 'ПРС', org: c.contractor, well: c.well, until: tLabel(free), segs });
  }
  // КРС: технологические паузы — ОЗЦ после РИР (24–48 ч) и ожидание флота ГРП
  const K = KRS_W;
  rows.push({ crew: 'КРС-1', kind: 'КРС', org: crew('КРС-1').contractor, well: K[1], until: tLabel(1.5), segs: [
    { type: 'work', t0: -1.8, t1: 1.5, well: K[1], label: `скв. ${K[1]}`, op: 'КРС: ловильные работы' },
    { type: 'npv', t0: -6 / 24, t1: 0, well: K[1], label: 'НПВ', code: 'ЗК-02', note: 'ожидание наряда-допуска, 6 ч' },
    { type: 'move', t0: 1.5, t1: 1.5 + 4 / 24, label: 'переезд', well: K[6] },
    { type: 'plan', t0: 1.5 + 4 / 24, t1: 4.5, well: K[6], label: `скв. ${K[6]}`, op: 'КРС: ремонт эксплуатационной колонны' },
  ] });
  rows.push({ crew: 'КРС-2', kind: 'КРС', org: crew('КРС-2').contractor, well: '1416', until: tLabel(1 / 3), segs: [
    { type: 'work', t0: -2, t1: 1 / 3, well: '1416', label: 'скв. 1416', op: 'КРС: ремонтно-изоляционные работы (РИР)' },
    { type: 'pause', t0: 1 / 3, t1: 1 / 3 + 1.5, well: '1416', label: 'ОЗЦ 36 ч', op: 'ожидание затвердевания цемента после РИР (норма 24–48 ч)' },
    { type: 'plan', t0: 1 / 3 + 1.5, t1: 3.0, well: '1416', label: 'скв. 1416', op: 'КРС: опрессовка, освоение' },
  ] });
  rows.push({ crew: 'КРС-3', kind: 'КРС', org: crew('КРС-3').contractor, well: K[2], until: tLabel(7 / 6), segs: [
    { type: 'work', t0: -1, t1: 7 / 6, well: K[2], label: `скв. ${K[2]}`, op: 'ГТМ: обработка призабойной зоны (ОПЗ)' },
    { type: 'move', t0: 7 / 6, t1: 4 / 3, label: 'переезд', well: K[5] },
    { type: 'plan', t0: 4 / 3, t1: 5.0, well: K[5], label: `скв. ${K[5]}`, op: 'ГТМ: перевод на другой горизонт' },
  ] });
  rows.push({ crew: 'КРС-4', kind: 'КРС', org: crew('КРС-4').contractor, well: null, until: 'резерв', segs: [
    { type: 'pause', t0: H0, t1: 26 / 24, well: K[3], label: `ОЗЦ · скв. ${K[3]}`, op: 'ожидание затвердевания цемента после РИР (норма 24–48 ч); бригада в резерве' },
    { type: 'plan', t0: 26 / 24, t1: 2.25, well: K[3], label: `скв. ${K[3]}`, op: 'КРС: освоение после РИР' },
    { type: 'move', t0: 6.0 - 4 / 24, t1: 6.0, label: 'переезд', well: '2244' },
    { type: 'cond', t0: 6.0, t1: 7.75, well: '2244', label: 'нагн. 2244', op: 'КРС: ОПЗ нагнетательной скважины (блок 3)', cond: 'если мероприятия блока 3 согласованы' },
  ] });
  rows.push({ crew: 'Флот ГРП', kind: 'КРС', org: 'сторонний флот', well: K[4], until: 'с 08.01', ext: true, segs: [
    { type: 'pause', t0: H0, t1: H1, well: K[4], label: `ожидание флота ГРП · скв. ${K[4]} подготовлена`, op: 'ожидание флота ГРП: флот занят на другом месторождении, прибытие 08.01' },
  ] });
  return rows;
}

// ---------- НПВ за 01–09.12 ----------
// В asset.js: классификатор кодов НПВ и часы по бригадам за 01–09.12 (рапорты ТКРС, подтверждение ЦИТС)
export const NPV_CODES = [
  { code: 'ПД-01', label: 'Ремонт оборудования бригады', side: 'подрядчик' },
  { code: 'ПД-02', label: 'Ожидание спецтехники подрядчика', side: 'подрядчик' },
  { code: 'ПД-03', label: 'Повторные операции, нарушение технологии', side: 'подрядчик' },
  { code: 'ЗК-01', label: 'Ожидание ГНО и МТР', side: 'заказчик' },
  { code: 'ЗК-02', label: 'Ожидание решения, наряда-допуска', side: 'заказчик' },
  { code: 'ЗК-03', label: 'Неготовность площадки и подъездных путей', side: 'заказчик' },
];
export const NPV_CODE = Object.fromEntries(NPV_CODES.map((c) => [c.code, c]));
// В asset.js: часы по бригадам: [код, ч, дата]; переезды и резерв (без заявки), ч
const NPV_RAW = {
  'ПРС-1': { codes: [['ПД-01', 4, '03.12'], ['ЗК-01', 6, '06.12']], move: 14, idle: 0 },
  'ПРС-2': { codes: [['ПД-02', 3, '02.12'], ['ЗК-02', 4, '07.12']], move: 12, idle: 0 },
  'ПРС-3': { codes: [['ЗК-01', 5, '05.12']], move: 15, idle: 0 },
  'ПРС-4': { codes: [['ПД-01', 9, '02.12'], ['ПД-02', 8, '04.12'], ['ПД-03', 6, '08.12'], ['ЗК-02', 3, '06.12']], move: 13, idle: 0 },
  'ПРС-5': { codes: [['ПД-02', 6, '09.12'], ['ЗК-03', 4, '03.12']], move: 16, idle: 0 },
  'ПРС-6': { codes: [['ЗК-01', 8, '04.12'], ['ЗК-03', 3, '07.12']], move: 11, idle: 0 },
  'ПРС-7': { codes: [['ПД-03', 4, '05.12'], ['ЗК-02', 2, '08.12']], move: 12, idle: 0 },
  'КРС-1': { codes: [['ЗК-02', 10, '09.12'], ['ПД-01', 5, '03.12']], move: 10, idle: 0 },
  'КРС-2': { codes: [['ПД-01', 3, '05.12'], ['ЗК-01', 7, '02.12']], move: 8, idle: 0 },
  'КРС-3': { codes: [['ЗК-03', 6, '06.12']], move: 9, idle: 0 },
  'КРС-4': { codes: [['ЗК-02', 8, '04.12'], ['ПД-02', 4, '01.12']], move: 6, idle: 72 },
};
export const NPV = CREWS.map((c) => {
  const r = NPV_RAW[c.name];
  const recs = r.codes.map(([code, h, d], k) => ({ id: `${c.id}-${k}`, crew: c.name, kind: c.kind, org: c.contractor, code, h, d, side: NPV_CODE[code].side }));
  const npvC = recs.filter((x) => x.side === 'подрядчик').reduce((a, x) => a + x.h, 0);
  const npvZ = recs.filter((x) => x.side === 'заказчик').reduce((a, x) => a + x.h, 0);
  const prod = NPV_HOURS - npvC - npvZ - r.move - r.idle;
  const npv = npvC + npvZ;
  return { crew: c.name, kind: c.kind, org: c.contractor, recs, npvC, npvZ, npv, move: r.move, idle: r.idle, prod, share: npv / NPV_HOURS, over: npv / NPV_HOURS > NPV_NORM, rate: CREW_RATE[c.kind] };
});

// ---------- Качество ремонтов, 90 сут (11.09–09.12) ----------
// В asset.js: качество ремонтов по подрядчикам: ремонтов, повторных в гарантийный срок 30/90 сут, ВНР, МРП после ремонта
export const QUALITY = [
  { org: 'Подрядчик А', kind: 'ПРС', crews: 4, n: 186, rep30: 7, rep90: 15, vnr: 2.6, vnr3: 81, mrp: 412 },
  { org: 'Подрядчик Б', kind: 'ПРС', crews: 3, n: 132, rep30: 9, rep90: 18, vnr: 3.4, vnr3: 68, mrp: 356 },
  { org: 'Подрядчик В', kind: 'КРС', crews: 4, n: 41, rep30: 1, rep90: 3, vnr: 4.1, vnr3: 59, mrp: null },
];
// В asset.js: нормы качества — повторный ремонт за 30 сут ≤ 5 %, за 90 сут ≤ 10 %; ВНР ПРС ≤ 3 сут, КРС ≤ 5 сут; МРП месторождения 380 сут
export const Q_NORM = { rep30: 5, rep90: 10, vnr: { ПРС: 3, КРС: 5 }, mrp: 380 };
// Повторные ремонты в гарантийный срок за 30 сут: скважины — из фонда после ремонта (детерминированно)
const VNR_W = WELLS.filter((x) => x.cat === 'vnr' || x.cat === 'none').map((x) => x.num);
const REP_CAUSES = ['негерметичность НКТ', 'отказ насоса: износ плунжерной пары', 'обрыв штанг', 'снижение сопротивления изоляции', 'засорение приёма насоса', 'отворот штанг'];
// В asset.js: повторные ремонты за 10.11–09.12 (6 по подрядчикам А, Б, В)
export const REPEATS = [
  ['Подрядчик Б', 'ПРС-6', '14.11', '28.11', 0], ['Подрядчик Б', 'ПРС-5', '18.11', '05.12', 1], ['Подрядчик А', 'ПРС-2', '20.11', '07.12', 2],
  ['Подрядчик Б', 'ПРС-7', '22.11', '08.12', 3], ['Подрядчик А', 'ПРС-4', '25.11', '09.12', 4], ['Подрядчик В', 'КРС-3', '11.11', '03.12', 5],
].map(([org, crew0, d0, d1, k]) => {
  const days = (+d1.slice(0, 2) + (d1.slice(3) === '12' ? 30 : 0)) - (+d0.slice(0, 2) + (d0.slice(3) === '12' ? 30 : 0));
  return { org, crew: crew0, d0, d1, days, well: VNR_W[(k * 37 + 11) % VNR_W.length], cause: REP_CAUSES[k] };
});
