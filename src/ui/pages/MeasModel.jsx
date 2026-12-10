// Модель экрана «Мероприятия и эффект»: подписи исторических решений (HIST, детерминированно),
// базовая кривая и факт скв. 1342, программы ГТМ / ТКРС / ППД. Новые демо-факты — с комментарием «В asset.js:».
import { HIST, FUNNEL, WELLS, WS, DEV, BLK3, QUEUE_SUM } from '../../data/asset.js';
import { WELL } from '../../data/field.js';

// ---------- Типы мероприятий и сроки проверки эффекта (06a §3.3) ----------
export const MTYPE = {
  regime: { label: 'Режим', check: 'режим: 3–7 сут', days: 7 },
  prs: { label: 'Восстановление после ПРС', check: 'ПРС: запуск и ВНР', days: 3, restore: true },
  gtm: { label: 'ГТМ', check: 'ГТМ: 1 мес, затем 3, 6, 12 мес', days: 30 },
  ppd: { label: 'ППД', check: 'ППД: 30, 90, 180 сут', days: 30 },
  energy: { label: 'Энергетика', check: 'энергетика: 30 сут без отключений', days: 30 },
};
const KIND = {
  'ПРС по потерям': { type: 'prs', who: 'ЦИО ЭМГ', what: () => 'ПРС вне очереди: приоритет по ожидаемым потерям', basis: () => 'расчёт потерь ЦД добычи · очередь по потерям' },
  'режим ГНО': { type: 'regime', who: 'ЦИО ЭМГ', what: (k) => ['частота ЧРП 50 → 52 Гц', 'число качаний 5 → 6 мин⁻¹', 'частота ЧРП 48 → 51 Гц', 'длина хода 2,5 → 3,0 м'][k % 4], basis: (d) => `ПГНО · режим ГНО · расчёт ${d}` },
  ОПЗ: { type: 'gtm', who: 'Департаменты ЭМГ', what: () => 'ОПЗ кислотным составом', basis: () => 'расчёт по снижению коэффициента продуктивности' },
  'промывка ГЗУ': { type: 'regime', who: 'НГДУ «Кайнармунайгаз»', what: () => 'промывка выкидной линии горячей нефтью', basis: () => 'Расчёт нефтесбора · демонстрационный' },
  ППД: { type: 'ppd', who: 'Департаменты ЭМГ', what: () => 'перераспределение закачки по ячейке: +30 м³/сут', basis: (d) => `Optimize на ГДМ · расчёт ${d}` },
  энергетика: { type: 'energy', who: 'Служба энергетики ЭМГ', what: () => 'ревизия ВЛ-6 кВ, замена изоляторов', basis: () => 'анализ отключений фидера за 30 сут' },
  замер: { type: 'regime', who: 'НГДУ «Кайнармунайгаз»', what: () => 'повторный замер ГЗУ и корректировка режима', basis: () => 'расхождение ИСУ и ГЗУ' },
};
const REJECT = {
  'ПРС по потерям': 'причина не подтверждена: скважина в периодическом фонде', 'режим ГНО': 'ограничение по температуре ПЭД; принята плановая замена',
  ОПЗ: 'затраты выше эффекта за 12 мес; перенесено в программу ГТМ 2027', 'промывка ГЗУ': 'объединено с промывкой коллектора ГЗУ-7',
  ППД: 'нет свободной бригады КРС до января', энергетика: 'затраты выше эффекта за 12 мес', замер: 'расхождение устранено калибровкой ГЗУ',
};

// Даты: «DD.MM» от 10.11.2026 (день 0) до 17.12
const D0 = new Date(2026, 10, 10).getTime();
const p2 = (n) => String(n).padStart(2, '0');
export const dstr = (day) => { const d = new Date(D0 + day * 86400000); return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}`; };
export const TODAY_DAY = 30; // 10.12
const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

const POOL = WELLS.filter((x) => ['none', 'gno', 'pzp', 'vnr'].includes(x.cat) && !['1342', '2117', '1305'].includes(x.num)).map((x) => x.num);
const INJ = Object.values(WELL).filter((w) => w.type === 'inj').map((w) => w.num);
const FEEDERS = ['Фидер 3', 'Фидер 7', 'Фидер 5', 'Фидер 9'];

// В asset.js: подписи исторических решений за 30 сут (объект, решение, основание, подразделение, даты) —
// генерируются детерминированно из HIST; ожидаемый эффект подтверждённых — коэффициент к факту по хешу.
export const HIST_SIG = HIST.map((h, i) => {
  const K = KIND[h.kind];
  const T = MTYPE[K.type];
  // Даты: подтверждённые — проверка в окне 15.11–07.12; к проверке — 12–16.12; исполненные позже — решение 25.11–01.12;
  // в исполнении — решение 04–08.12; без решения — дата рассмотрения 16–29.11
  let check, decided;
  if (h.confirmed) { check = 5 + i * 2; decided = check - T.days - (K.type === 'prs' ? 1 : 0); }
  else if (h.awaiting) { check = [32, 32, 33, 34, 36][i - 12] ?? 33; decided = check - T.days - (K.type === 'prs' ? 1 : 0); }
  else if (h.executed) { decided = 15 + (i - 17) * 2; check = Math.max(31, decided + T.days + 2); }
  else if (h.decided) { decided = 24 + (i - 21); check = decided + T.days + 5; }
  else { decided = 6 + i % 20; check = null; }
  let obj, to;
  if (K.type === 'ppd') { const n = INJ[(i * 7 + 3) % INJ.length]; obj = `ячейка нагн. скв. ${n}`; to = '/reservoir'; }
  else if (h.kind === 'энергетика') { obj = FEEDERS[i % FEEDERS.length]; to = '/infra'; }
  else if (h.kind === 'промывка ГЗУ') { obj = `ГЗУ-${3 + ((i * 11) % 38)}`; to = '/infra'; }
  else { const n = POOL[(i * 53 + 7) % POOL.length]; obj = `скв. ${n}`; to = '/well/' + n; }
  const ratio = 0.62 + ((hash('e' + i) % 1000) / 1000) * 0.6; // факт / ожидаемый
  const exp = h.confirmed ? +(h.eff / ratio).toFixed(1) : +(0.8 + ((hash('x' + i) % 100) / 100) * 1.8).toFixed(1);
  const rejected = !h.decided && i >= 26 && i < 30;
  return {
    ...h, i, obj, to, type: K.type, who: K.who, what: K.what(i), basis: K.basis(dstr(decided - 2)),
    decidedDay: decided, decidedAt: dstr(decided), checkDay: check, checkAt: check == null ? '—' : dstr(check), exp, rejected, rejectText: rejected ? REJECT[h.kind] : null,
  };
});
export const HIST_BY_ID = Object.fromEntries(HIST_SIG.map((h) => [h.id, h]));
export { FUNNEL };

// ---------- Скв. 1342: базовая кривая (падение по истории) и факт ----------
// Решение 18.11 (смена УЭЦН по ПГНО), ремонт 18.11, проверка за 21 сут 19.11–09.12: средний прирост к базе +1,7 т/сут.
export const E1342 = (() => {
  const eff = DEV['d-1342'].effect; // expected 2.0, fact 1.7, days 21
  const F = WS.w1342 ? WS.w1342.fact : 4.3;
  const baseEnd = F - eff.fact;
  const Dk = 0.0009; // падение базы ~2,7 % в месяц (экспонента по истории 01.08–17.11)
  const start = new Date(2026, 9, 20).getTime(); // 20.10
  const n = 51; // 20.10 … 09.12
  const iDec = 29; // 18.11
  const base = (i) => baseEnd * Math.exp(Dk * (n - 1 - i));
  let seed = 1342;
  const R = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const raw = [];
  for (let k = 1; k <= eff.days; k++) raw.push(eff.expected * (1 - Math.exp(-k / 2.2)) * 0.95 + (R() - 0.5) * 0.35);
  raw[raw.length - 1] = eff.fact;
  const head = raw.slice(0, -1), need = eff.fact * eff.days - eff.fact;
  const shift = (need - head.reduce((a, b) => a + b, 0)) / head.length;
  const delta = [...head.map((v) => v + shift), eff.fact];
  const rows = [];
  for (let i = 0; i < n; i++) {
    const x = start + i * 86400000;
    const b = base(i);
    const fact = i < iDec ? b + (R() - 0.5) * 0.3 : i === iDec ? null : b + delta[i - iDec - 1];
    rows.push({ x, base: +b.toFixed(2), fact: fact == null ? null : +fact.toFixed(2), exp: i > iDec ? +(b + eff.expected).toFixed(2) : null });
  }
  const meanDelta = delta.reduce((a, b) => a + b, 0) / delta.length;
  return { rows, iDec, eff, meanDelta, pct: (eff.fact / eff.expected) * 100, model: eff.model };
})();

// Успешность: ≥ 100 % — в норме; 75–100 % — на контроле; < 75 % — ниже ожидаемого
export const successLevel = (p) => (p >= 100 ? null : p >= 75 ? 'attn' : 'dev');
export const successWord = (p) => (p >= 100 ? 'не ниже ожидаемого' : p >= 75 ? 'на контроле' : 'ниже ожидаемого');

// ---------- Программы 2026: план на 09.12 и факт ----------
// В asset.js: программы года по видам (операций, доп. добыча тыс. т, затраты млн ₸; план на 09.12 и факт)
export const GTM_KINDS = [
  { kind: 'ГРП', ops: [14, 12], add: [21.0, 18.6], cost: [868, 744], note: '2 ГРП перенесены на январь: флот ГРП' },
  { kind: 'ОПЗ', ops: [40, 37], add: [9.6, 7.9], cost: [148, 137] },
  { kind: 'РИР', ops: [18, 17], add: [4.4, 2.9], cost: [126, 119] },
  { kind: 'Приобщение и перевод на другой горизонт', ops: [10, 9], add: [5.2, 4.4], cost: [95, 86] },
  { kind: 'Оптимизация ГНО', ops: [60, 58], add: [8.8, 8.9], cost: [312, 301] },
  { kind: 'ВПП и ПНП', ops: [8, 8], add: [3.1, 2.2], cost: [64, 64] },
  { kind: 'ЗБС', ops: [4, 3], add: [3.6, 3.2], cost: [420, 318] },
  { kind: 'ВНС', ops: [6, 6], add: [12.5, 13.6], cost: [2340, 2295], note: 'скв. 4588 введена 28.11 досрочно' },
];
// Успешность — дополнительная добыча на операцию (факт) к плановой на операцию, %
for (const g of GTM_KINDS) g.succ = Math.round(((g.add[1] / g.ops[1]) / (g.add[0] / g.ops[0])) * 100);
const sum = (k, j) => +GTM_KINDS.reduce((a, g) => a + g[k][j], 0).toFixed(1);
export const PROGRAMS = [
  { id: 'gtm', name: 'Программа ГТМ 2026', ops: [sum('ops', 0), sum('ops', 1)], add: [sum('add', 0), sum('add', 1)], cost: [sum('cost', 0), sum('cost', 1)], to: '/planning?view=gtm' },
  // В asset.js: переходящий эффект ГТМ 2025 в добыче 2026, тыс. т
  { id: 'carry', name: 'Переходящий эффект ГТМ 2025', carry: true, ops: null, add: [31.0, 29.4], cost: null },
  // В asset.js: программа ТКРС 2026 (ПРС — восстановление, не дополнительная добыча)
  { id: 'tkrs', name: 'Программа ТКРС: ПРС', ops: [612, 574], add: null, addNote: 'восстановление добычи, в эффект не входит', cost: [1840, 1712] },
  { id: 'krs', name: 'Программа ТКРС: КРС (без ГТМ)', ops: [96, 88], add: null, addNote: 'восстановление добычи, в эффект не входит', cost: [1150, 1062] },
  // В asset.js: программа ППД 2026 (ОПЗ нагнетательных, ремонт водоводов, перевод под закачку); эффект — по ячейкам против базового падения ячейки
  { id: 'ppd', name: 'Программа ППД', ops: [46, 41], add: [6.2, 4.9], cost: [212, 188], to: '/reservoir' },
];
export const BLK3_EFFECT = BLK3.effect;
export const QUEUE_SAVING = QUEUE_SUM.saving;
