// Единый источник чисел актива (пилот: В. Молдабек). Все значения — демонстрационные.
// Тождество баланса (экспертиза 06a, спецификация 07):
//   План  = Потенциал_план − Норматив потерь          2 521 = 2 648 − 127
//   Факт  = Потенциал_факт − Потери_факт              2 460 = 2 638 − 178
//   Факт − План = (Потенциал_факт − Потенциал_план) − (Потери_факт − Норматив) = −10 − 51 = −61
// Отчётные сутки — 09.12.2026, данные на 10.12.2026 08:38. Каждая добывающая скважина получает состояние,
// потенциал и потери так, что суммы по фонду сходятся с балансом. Проверка сходимости — при загрузке модуля.
import { GEO, WELL, BLOCKS, inBlock, NODE, P4 } from './field.js';

export const PRICE_T = 99000; // ₸/т — оценка нетбэка (параметр ИИ-карты)
export const mln = (t) => (t * PRICE_T) / 1e6; // т → млн ₸
export const REPORT_DAY = '09.12';
export const TODAY = '10.12';
export const DATA_AT = '08:38';
export const KMG_THRESHOLD = 12.6; // т/сут — порог видимости отклонения на уровне КМГ (0,5 % добычи)
export const DZO_THRESHOLD = 5; // т/сут — порог эскалации в департаменты ЭМГ

// ---------- Баланс суток ----------
export const BAL = {
  potPlan: 2648, normLoss: 127, plan: 2521,
  potFact: 2638, loss: 178, fact: 2460,
  sales: 2431, // товарная (сдача на ЦППН «Кенбай»)
  liquid: 9828, wcMass: 76, wcVol: 72,
  inj: { fact: 9750, plan: 10100 }, compCur: 97, compAcc: 102,
};
BAL.gap = BAL.fact - BAL.plan; // −61
BAL.potDelta = BAL.potFact - BAL.potPlan; // −10
BAL.overNorm = BAL.loss - BAL.normLoss; // +51
BAL.eff = (BAL.fact / BAL.potFact) * 100; // эффективность добычи 93,3 %
BAL.salesDiff = ((BAL.sales - BAL.fact) / BAL.fact) * 100; // −1,2 %

// Фактор «потенциал» (−10 т/сут к плану)
export const POT_FACTORS = [
  { id: 'blk3', label: 'Блок 3, Ю-II: падение пластового давления', value: -12, dev: 'd-blk3', note: 'нефть блока 131 → 115 т/сут за 90 сут при плановом падении −3 %' },
  { id: 'grp', label: 'ГТМ: 2 ГРП перенесены на январь', value: -9, dev: 'd-grp', note: 'флот ГРП с 08.01' },
  { id: 'base', label: 'База: прочие скважины выше плана', value: 6, note: 'медленнее планового падения' },
  { id: 'vns', label: 'Ввод скважины из бурения досрочно', value: 5, note: 'скв. 4588 введена 28.11 вместо 15.12' },
];

// Группы потерь и нормативы плана (т за сутки)
export const LOSS_GROUPS = [
  { id: 'rep', label: 'Ремонты и ожидание ремонта', norm: 40, owner: 'ЦИО · ремонты' },
  { id: 'krs', label: 'КРС и ГТМ по программе', norm: 30, owner: 'Департаменты ЭМГ', planned: true },
  { id: 'gdis', label: 'Исследования (ГДИС)', norm: 10, owner: 'НГДУ', planned: true },
  { id: 'energy', label: 'Электроснабжение', norm: 5, owner: 'Служба энергетики' },
  { id: 'avar', label: 'Аварийные остановы и порывы', norm: 18, owner: 'НГДУ' },
  { id: 'vnr', label: 'Вывод на режим после ремонта', norm: 12, owner: 'НГДУ' },
  { id: 'regime', label: 'Режим и сбор', norm: 12, owner: 'ЦИО · добыча' },
  { id: 'low', label: 'Прочие ниже порога реагирования', norm: 0, owner: '—' },
];
export const GROUP = Object.fromEntries(LOSS_GROUPS.map((g) => [g.id, g]));

// Категории потерь (код уровня 2). t — потери за сутки 09.12, т.
export const LOSS_CATS = [
  { id: 'prs', group: 'rep', label: 'ПРС: бригада на скважине', t: 47.6, n: 7, state: 'repair' },
  { id: 'wait', group: 'rep', label: 'Ожидание ремонта', t: 14.8, n: 4, state: 'stop' },
  { id: 'krs', group: 'krs', label: 'КРС и ГТМ по программе', t: 17.5, n: 7, state: 'repair' },
  { id: 'gdis', group: 'gdis', label: 'ГДИС (КВУ)', t: 7.0, n: 2, state: 'stop' },
  { id: 'energy', group: 'energy', label: 'Отключение ВЛ-6 кВ, фидер 12', t: 14.3, n: 7, state: 'work' },
  { id: 'avar', group: 'avar', label: 'Аварийные остановы по защитам', t: 14.0, n: 4, state: 'stop' },
  { id: 'rupt', group: 'avar', label: 'Порыв выкидной линии, ГЗУ-12', t: 9.6, n: 3, state: 'stop' },
  { id: 'vnr', group: 'vnr', label: 'Вывод на режим после ремонта', t: 9.0, n: 6, state: 'work' },
  { id: 'gno', group: 'regime', label: 'Режим ГНО: износ, вне рабочей зоны', t: 18.6, n: 15, state: 'warn' },
  { id: 'pzp', group: 'regime', label: 'Режим ПЗП: АСПО, соли, мехпримеси', t: 13.5, n: 12, state: 'warn' },
  { id: 'sbor', group: 'regime', label: 'Противодавление: коллектор ГЗУ-7 → СП-2', t: 6.4, n: 0, state: 'work' },
  { id: 'low', group: 'low', label: 'Прочие ниже порога реагирования', t: 5.7, n: 40, state: 'work' },
];
export const CAT = Object.fromEntries(LOSS_CATS.map((c) => [c.id, c]));
for (const g of LOSS_GROUPS) {
  g.t = +LOSS_CATS.filter((c) => c.group === g.id).reduce((a, c) => a + c.t, 0).toFixed(1);
  g.over = +(g.t - g.norm).toFixed(1);
}

// ---------- Месяц и год ----------
export const DEC_FACT = [2502, 2495, 2511, 2489, 2476, 2493, 2480, 2477, 2460]; // 01–09.12, т/сут
export const MONTH = { days: 31, done: 9, plan: 78151, planDay: 2521 };
MONTH.factToDate = DEC_FACT.reduce((a, b) => a + b, 0); // 22 383
MONTH.planToDate = MONTH.planDay * MONTH.done; // 22 689
MONTH.left = MONTH.days - MONTH.done; // 22
MONTH.forecastDay = 2500; // расчёт: потенциал − ожидаемые потери + запуски и ГТМ по графику
MONTH.forecast = MONTH.factToDate + MONTH.forecastDay * MONTH.left; // 77 383
MONTH.gap = MONTH.forecast - MONTH.plan; // −768
MONTH.need = (MONTH.plan - MONTH.factToDate) / MONTH.left; // 2 535 т/сут
// Сценарий «с мероприятиями»: очередь ремонтов по потерям, промывка коллектора ГЗУ-7, режим 2117 — с 11–13.12
MONTH.withActions = { day: 2518, from: '13.12', add: [['Очередь ремонтов по потерям', 10.3, 'т разово'], ['Промывка коллектора ГЗУ-7', 6.4, 'т/сут с 13.12'], ['Скв. 2117: частота ЧРП 50 → 53 Гц', 1.0, 'т/сут с 11.12'], ['Скв. 1088: установка 12.12, запуск 14.12', 4.2, 'т/сут с 14.12']] };
MONTH.withActions.forecast = MONTH.factToDate + 2500 * 2 + MONTH.withActions.day * (MONTH.left - 2);
export const YEAR = { plan: 931200 };
YEAR.planToDate = YEAR.plan - MONTH.plan + MONTH.planToDate;
YEAR.factToDate = 868905;
YEAR.forecast = YEAR.factToDate + MONTH.forecastDay * MONTH.left;
YEAR.gap = YEAR.forecast - YEAR.plan;

// ---------- Ряды за 30 суток (10.11–09.12) ----------
function rng(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
export const DAYS30 = (() => {
  const R = rng(1209);
  const out = [];
  for (let i = 0; i < 30; i++) {
    const d = new Date(2026, 10, 10 + i);
    const dec = d.getMonth() === 11;
    const pot = BAL.potFact + (29 - i) * 0.72 + (R() - 0.5) * 2; // естественное падение ~0,8 %/мес
    const plan = dec ? MONTH.planDay : 2540;
    const fact = dec ? DEC_FACT[d.getDate() - 1] : Math.round(2528 + (R() - 0.5) * 22 - (i > 14 && i < 18 ? 24 : 0));
    out.push({ x: d.getTime(), label: `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`, pot: i === 29 ? BAL.potFact : Math.round(pot), plan, fact });
  }
  return out;
})();

// ---------- Фонд и состояние каждой скважины ----------
const PRODS = GEO.wells.filter((w) => w.type === 'prod');
const INJS = GEO.wells.filter((w) => w.type === 'inj');
const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const used = new Set();
const take = (w) => { used.add(w.id); return w; };
const byId = (n) => take(WELL['w' + n]);
const pool = (pred = () => true) => PRODS.filter((w) => !used.has(w.id) && !w.story && pred(w)).sort((a, b) => hash(a.num) - hash(b.num));
const pickN = (n, pred) => pool(pred).slice(0, n).map(take);
const blockOf = (w) => BLOCKS.find((b) => inBlock(b, w.x, w.z));

// Фидеры 6 кВ: 14 фидеров по секторам; фидер 12 — восточный сектор, 25 скважин
const feederOrder = [...PRODS].sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
feederOrder.forEach((w, i) => { w.feeder = 1 + Math.floor((i * 14) / feederOrder.length); });
{
  const east = [...PRODS].sort((a, b) => Math.hypot(a.x - WELL.w2263.x, a.z - WELL.w2263.z) - Math.hypot(b.x - WELL.w2263.x, b.z - WELL.w2263.z));
  const f12 = new Set(east.slice(0, 25).map((w) => w.id));
  for (const w of PRODS) { if (f12.has(w.id)) w.feeder = 12; else if (w.feeder === 12) w.feeder = 11; }
}

const A = {}; // id → { cat, pot, loss, rate, frac, since, note }
const set = (w, cat, pot, loss, extra = {}) => { A[w.id] = { cat, pot, loss, rate: extra.rate ?? (CAT[cat]?.state === 'work' || CAT[cat]?.state === 'warn' ? loss : pot), ...extra }; };
// Распределить потери категории по скважинам пропорционально исходному дебиту: loss_i = pot_i · frac_i
function spread(ws, total, frac, cat, extra) {
  const fr = ws.map((w, i) => (typeof frac === 'function' ? frac(w, i) : frac));
  const raw = ws.map((w) => Math.max(0.8, w.qO));
  const k = total / raw.reduce((a, r, i) => a + r * fr[i], 0);
  ws.forEach((w, i) => { const pot = raw[i] * k; set(w, cat, pot, pot * fr[i], typeof extra === 'function' ? extra(w, i) : extra); });
}

// Сюжетные скважины
set(byId('2117'), 'gno', 6.2, 2.4, { note: 'подача −40 % за 14 сут, Pприём 3,1 → 3,9 МПа' });
// Противодавление в коллекторе ГЗУ-7 → СП-2: все скважины ГЗУ-7
{
  const g7 = pool((w) => w.agzu === 'agzu7').map(take);
  CAT.sbor.n = g7.length;
  spread(g7, 6.4, 0.08, 'sbor', { root: 'd-gzu7' });
}
// Ожидание ремонта (4 скв. в балансе; 2263 — в энергетике)
const WAIT = [['1405', 6.1], ['1088', 4.2], ['1187', 2.8], ['1219', 1.7]];
for (const [n, p] of WAIT) set(byId(n), 'wait', p, p);
// ПРС: 1374 (ПРС-3) + 6
spread([byId('1374'), ...pickN(6, (w) => w.qO > 4)], 47.6, 1, 'prs');
// КРС и ГТМ: 1416 + 6 малодебитных
spread([byId('1416'), ...pickN(6, (w) => w.qO < 4)], 17.5, 1, 'krs');
spread(pickN(2), 7.0, 1, 'gdis');
// Фидер 12: 7 скв. стояли 14:20–20:50 (6,5 ч), 2263 не запустилась (снижение сопротивления изоляции)
{
  const w2263 = byId('2263');
  const others = pickN(6, (w) => w.feeder === 12 && w.qO > 3);
  const fr = 6.5 / 24;
  const l2263 = 7.6 * fr + 7.6 * (3.17 / 24);
  set(w2263, 'energy', 7.6, l2263, { rate: 7.6, note: 'не запустилась после отключения фидера 12 · в очереди ПРС с 20:50' });
  spread(others, 14.3 - l2263, fr, 'energy', { rate: 0, note: 'перезапущена 20:50' });
}
// Аварийные остановы: стоят с разного времени 09.12
const AVAR_SINCE = [['02:10', 21.83], ['09:40', 14.33], ['15:30', 8.5], ['21:00', 3]];
spread(pickN(4), 14.0, (w, i) => AVAR_SINCE[i][1] / 24, 'avar', (w, i) => ({ since: '09.12 ' + AVAR_SINCE[i][0], note: ['защита по перегрузу ПЭД', 'срыв подачи', 'защита по недогрузу', 'обрыв полированного штока'][i] }));
// Порыв выкидной линии на ГЗУ-12: 3 скв. с 06:12
spread(pickN(3, (w) => w.agzu === 'agzu12'), 9.6, (24 - 6.2) / 24, 'rupt', { since: '09.12 06:12', root: 'ev-rupt12' });
spread(pickN(6), 9.0, 0.3, 'vnr');
spread(pickN(14, (w) => w.gno === 'УЭЦН' || w.qO > 3), 18.6 - 2.4, 0.25, 'gno');
spread(pickN(12), 13.5, 0.2, 'pzp');
spread(pickN(40), 5.7, 0.03, 'low');
// Не в потерях: периодическая эксплуатация и нерентабельные (обводнённость > 98 %)
for (const w of pickN(3, (w) => w.qO < 2.5)) set(w, 'periodic', 0, 0, { rate: 0 });
pool().sort((a, b) => b.wc - a.wc).slice(0, 3).map(take).forEach((w, i) => { w.wc = 98 + (i % 2); set(w, 'unprof', 0, 0, { rate: 0, note: `обводнённость ${w.wc} %, ниже порога рентабельности` }); });
// Остальные — в работе без потерь; потенциал — остаток баланса
{
  const rest = PRODS.filter((w) => !A[w.id]);
  const assigned = Object.values(A).reduce((a, x) => a + x.pot, 0);
  const left = BAL.potFact - assigned;
  const raw = rest.map((w) => Math.max(0.6, w.qO));
  const k = left / raw.reduce((a, b) => a + b, 0);
  rest.forEach((w, i) => set(w, 'none', raw[i] * k, 0, { rate: 0 }));
}

const STATE_OF = { prs: 'repair', krs: 'repair', wait: 'stop', gdis: 'stop', avar: 'stop', rupt: 'stop', periodic: 'stop', unprof: 'stop', gno: 'warn', pzp: 'warn' };
export const STATE_LABEL = { work: 'в работе', warn: 'ниже техрежима', alarm: 'ниже техрежима', repair: 'в ремонте', stop: 'простой' };
export const WELLS = PRODS.map((w) => {
  const a = A[w.id];
  const st = w.num === '2117' ? 'alarm' : a.cat === 'energy' && w.num === '2263' ? 'stop' : STATE_OF[a.cat] || 'work';
  w.status = st; // единое состояние для карты, 3D и реестров
  const fact = Math.max(0, a.pot - a.loss);
  const r = hash(w.num + 'm');
  const measAge = r % 5; // сут с последнего замера ГЗУ
  return {
    id: w.id, num: w.num, w, st, cat: a.cat, pot: a.pot, loss: a.loss, rate: a.rate, fact,
    since: a.since, note: a.note, root: a.root, feeder: w.feeder, gzu: w.agzu, sp: NODE[w.agzu]?.sp,
    blk: blockOf(w)?.id || null, gno: w.gno, wc: w.wc, measAge, sampleAge: (r >>> 4) % 28,
  };
});
export const WS = Object.fromEntries(WELLS.map((x) => [x.id, x]));
// Качество замеров: 23 скв. без замера ГЗУ > 5 сут (в т. ч. 1305 — 9 сут), 41 — проба старше 30 сут
{
  const ws = [...WELLS].filter((x) => x.st !== 'repair' && x.num !== '1305').sort((a, b) => hash(a.num + 'q') - hash(b.num + 'q'));
  ws.slice(0, 22).forEach((x, i) => { x.measAge = 6 + (i % 6); });
  WS.w1305.measAge = 9;
  ws.slice(10, 51).forEach((x, i) => { x.sampleAge = 31 + (i * 7) % 60; });
}
// Жидкость: масштаб к балансу 9 828 м³/сут
{
  const prodng = WELLS.filter((x) => x.fact > 0);
  const raw = prodng.map((x) => x.w.qL * (x.fact / Math.max(0.1, x.pot)));
  const k = BAL.liquid / raw.reduce((a, b) => a + b, 0);
  prodng.forEach((x, i) => { x.qL = raw[i] * k; });
  WELLS.filter((x) => !(x.fact > 0)).forEach((x) => { x.qL = 0; });
  // Скв. 2117 по сценарию 06a: жидкость 25 → 15 м³/сут, нефть 3,8 т/сут; разница — на остальные скважины
  const h = WS.w2117, d = h.qL - 15, rest = prodng.filter((x) => x !== h), rs = rest.reduce((a, x) => a + x.qL, 0);
  h.qL = 15; h.wc = h.w.wc = 73; rest.forEach((x) => { x.qL += (d * x.qL) / rs; });
}

export const FUND = (() => {
  const c = (f) => WELLS.filter(f).length;
  const f = {
    prod: WELLS.length, work: c((x) => ['work', 'warn', 'alarm'].includes(x.st)),
    repair: c((x) => x.st === 'repair'), prs: c((x) => x.cat === 'prs'), krs: c((x) => x.cat === 'krs'),
    stop: c((x) => x.st === 'stop'), wait: c((x) => x.cat === 'wait') + 1, avar: c((x) => x.cat === 'avar'), rupt: c((x) => x.cat === 'rupt'),
    gdis: c((x) => x.cat === 'gdis'), periodic: c((x) => x.cat === 'periodic'), unprof: c((x) => x.cat === 'unprof'),
    belowRegime: c((x) => x.st === 'warn' || x.st === 'alarm'),
    inj: INJS.length, injWork: 53, injStop: 5, injIdle: 3, injFlowmeter: 45, // расходомеры — 45 из 61 (ИИ-карта)
    isu: PRODS.filter((w) => w.isu).length, pressure: 27, // датчики давления — 27 (ИИ-карта)
    idleRegistry: 19, // бездействующий фонд по реестру (не в потерях, в возможностях)
  };
  f.kif = (f.work + f.stop) / f.prod; // КИФ = действующий (в работе + простой) / эксплуатационный
  f.ke = 0.94; // по журналу ИСУ: отработанное / календарное
  return f;
})();

// ---------- Реестр 1: события потерь за 09.12 ----------
export const EVENTS = (() => {
  const ev = [];
  const W = (cat) => WELLS.filter((x) => x.cat === cat);
  const one = (x, extra) => ev.push({ id: 'ev-' + x.num, cat: x.cat, wells: [x.id], title: `скв. ${x.num}`, loss: x.loss, rate: x.rate, ...extra });
  W('prs').forEach((x, i) => one(x, { status: 'Устранение', since: `${String(6 - (i % 5)).padStart(2, '0')}.12`, cause: 'текущий ремонт, бригада ' + (x.num === '1374' ? 'ПРС-3' : 'ПРС-' + [1, 2, 4, 5, 6, 7][i - (i > WELLS.filter((y) => y.cat === 'prs').findIndex((y) => y.num === '1374') ? 1 : 0)] ), code: 'подтверждён ЦИТС' }));
  W('wait').forEach((x) => one(x, { status: 'Открыто', cause: '', code: 'подтверждён ЦИТС', dev: 'd-queue' }));
  W('krs').forEach((x, i) => one(x, { status: 'Устранение', cause: ['КРС: РИР', 'КРС: ловильные работы', 'ГТМ: ОПЗ', 'ОЗЦ после РИР', 'ожидание флота ГРП', 'ГТМ: перевод на другой горизонт', 'КРС: ремонт колонны'][i], code: 'по программе', planned: true }));
  W('gdis').forEach((x) => one(x, { status: 'Устранение', cause: 'исследование: КВУ', code: 'по графику', planned: true }));
  ev.push({ id: 'ev-f12', cat: 'energy', root: true, wells: W('energy').map((x) => x.id), title: 'ВЛ-6 кВ, фидер 12 · 7 скв.', loss: W('energy').reduce((a, x) => a + x.loss, 0), rate: 7.6, status: 'Закрыто', since: '09.12 14:20', until: '20:50', cause: 'отключение фидера 12: 6 скв. перезапущены, скв. 2263 не запустилась (снижение сопротивления изоляции УЭЦН)', code: 'подтверждён ЦИТС', dev: 'd-f12', repeat: 4 });
  W('avar').forEach((x) => one(x, { status: 'Открыто', cause: x.note, code: 'ожидает подтверждения ЦДНГ' }));
  ev.push({ id: 'ev-rupt12', cat: 'rupt', root: true, wells: W('rupt').map((x) => x.id), title: 'Порыв выкидной линии, ГЗУ-12 · 3 скв.', loss: W('rupt').reduce((a, x) => a + x.loss, 0), rate: W('rupt').reduce((a, x) => a + x.rate, 0), status: 'Устранение', since: '09.12 06:12', cause: 'коррозия выкидной линии; разлив 0,8 м³, локализован 07:05', code: 'подтверждён ЦИТС', dev: 'd-rupt', ooc: true });
  W('vnr').forEach((x) => one(x, { status: 'Устранение', cause: 'вывод на режим после ПРС', code: 'по графику' }));
  ev.push({ id: 'ev-gno', cat: 'gno', root: true, wells: W('gno').map((x) => x.id), title: 'Режим ГНО · 15 скв.', loss: CAT.gno.t, rate: CAT.gno.t, status: 'Открыто', cause: 'износ, работа вне рабочей зоны, неоптимальная частота', code: 'по телеметрии ИСУ', dev: 'd-gno' });
  ev.push({ id: 'ev-pzp', cat: 'pzp', root: true, wells: W('pzp').map((x) => x.id), title: 'Режим ПЗП · 12 скв.', loss: CAT.pzp.t, rate: CAT.pzp.t, status: 'Открыто', cause: 'снижение продуктивности: АСПО, соли, мехпримеси', code: 'по замерам ГЗУ', dev: 'd-pzp' });
  ev.push({ id: 'ev-sbor', cat: 'sbor', root: true, wells: W('sbor').map((x) => x.id), title: `Коллектор ГЗУ-7 → СП-2 · ${CAT.sbor.n} скв.`, loss: CAT.sbor.t, rate: CAT.sbor.t, status: 'Открыто', cause: 'противодавление 1,6 МПа при норме не выше 1,0', code: 'по давлению на ГЗУ', dev: 'd-gzu7' });
  ev.push({ id: 'ev-low', cat: 'low', root: true, wells: W('low').map((x) => x.id), title: 'Прочие ниже порога · 40 скв.', loss: CAT.low.t, rate: CAT.low.t, status: 'Открыто', cause: 'отклонения меньше погрешности учёта по скважине', code: 'ниже порога' });
  return ev;
})();

// ---------- Очередь ремонтов ----------
export const QUEUE = [
  { num: '2263', rate: 7.6, gno: 'УЭЦН', reason: 'бригада', waitD: 0.46, waitL: '11 ч', req: '09.12', reqT: 9.87, cause: 'незапуск после отключения фидера 12: снижение сопротивления изоляции', design: 'ПГНО · дизайн УЭЦН · расчёт 10.12' },
  { num: '1405', rate: 6.1, gno: 'ШГН', reason: 'бригада', waitD: 3, waitL: '3 сут', req: '07.12', reqT: 7, cause: 'обрыв штанг' },
  { num: '1088', rate: 4.2, gno: 'УЭЦН', reason: 'ГНО', waitD: 5, waitL: '5 сут', req: '05.12', reqT: 5, cause: 'отказ УЭЦН; установки нет на складе, поставка 12.12', blocked: 'ожидает установку: поставка 12.12', design: 'ПГНО · дизайн УЭЦН · экспертиза КМГИ' },
  { num: '1187', rate: 2.8, gno: 'ШГН', reason: 'бригада', waitD: 2, waitL: '2 сут', req: '08.12', reqT: 8, cause: 'утечка в НКТ' },
  { num: '1219', rate: 1.7, gno: 'ШГН', reason: 'бригада', waitD: 6, waitL: '6 сут', req: '04.12', reqT: 4, cause: 'заклинивание плунжера' },
];
const QUEUE_NOTE = Object.fromEntries(QUEUE.map((q) => [q.num, `ожидание ремонта: ${q.reason === 'ГНО' ? 'нет установки' : 'нет свободной бригады'} · ${q.cause}`]));
for (const e of EVENTS) if (e.cat === 'wait') e.cause = QUEUE_NOTE[WELL[e.wells[0]].num];
// Освобождение бригад ПРС: сегодня 14:00 (ПРС-3 на скв. 1374), +1,0, +1,5, +2,0 сут
export const CREW_FREE = [{ crew: 'ПРС-3', t: 0.25, l: 'сегодня 14:00' }, { crew: 'ПРС-5', t: 1.0, l: '11.12 08:00' }, { crew: 'ПРС-1', t: 1.5, l: '11.12 20:00' }, { crew: 'ПРС-6', t: 2.0, l: '12.12 08:00' }];
export function queueOrder(mode) {
  const ready = QUEUE.filter((q) => !q.blocked);
  return [...ready].sort(mode === 'loss' ? (a, b) => b.rate - a.rate : (a, b) => a.reqT - b.reqT);
}
// Потери до начала ремонта при данном порядке, т
export const queueLoss = (order) => order.reduce((a, q, i) => a + q.rate * CREW_FREE[i].t, 0);
export const QUEUE_SUM = {
  rate: QUEUE.reduce((a, q) => a + q.rate, 0), // 22,4 т/сут
  accum: QUEUE.reduce((a, q) => a + q.rate * q.waitD, 0), // ≈ 58 т
  byDate: queueLoss(queueOrder('date')), // 25,9 т
  byLoss: queueLoss(queueOrder('loss')), // 15,6 т
};
QUEUE_SUM.saving = QUEUE_SUM.byDate - QUEUE_SUM.byLoss;

export const CREWS = [
  ...[1, 2, 3, 4, 5, 6, 7].map((i) => ({ id: 'prs' + i, name: 'ПРС-' + i, kind: 'ПРС', well: WELLS.filter((x) => x.cat === 'prs')[i === 3 ? 0 : i < 3 ? i : i - 1]?.num, contractor: i <= 4 ? 'Подрядчик А' : 'Подрядчик Б' })),
  { id: 'krs1', name: 'КРС-1', kind: 'КРС', well: WELLS.filter((x) => x.cat === 'krs')[1]?.num, contractor: 'Подрядчик В' },
  { id: 'krs2', name: 'КРС-2', kind: 'КРС', well: '1416', contractor: 'Подрядчик В' },
  { id: 'krs3', name: 'КРС-3', kind: 'КРС', well: WELLS.filter((x) => x.cat === 'krs')[2]?.num, contractor: 'Подрядчик В' },
  { id: 'krs4', name: 'КРС-4', kind: 'КРС', well: null, reserve: 'нагн. скв. 2244 (блок 3)', contractor: 'Подрядчик В' },
];
CREWS.find((c) => c.name === 'ПРС-3').well = '1374';
CREWS.find((c) => c.name === 'ПРС-3').until = 'сегодня 14:00';

// ---------- Блок 3 и пласт ----------
// Реагирующие добывающие блока 3 (объект Ю-II): 19 ближайших к очагу снижения давления
export const BLK3_WELLS = [...WELLS].sort((a, b) => Math.hypot(a.w.x - P4.block.x, a.w.z - P4.block.z) - Math.hypot(b.w.x - P4.block.x, b.w.z - P4.block.z)).slice(0, 19).map((x) => x.id);
export const BLK3 = (() => {
  const prods = BLK3_WELLS;
  return {
    object: 'Ю-II', prods: prods.length, oil90: [131, 115], planDrop: 3, toPlan: -12, perWell: 12 / prods.length,
    compCur: 84, compAcc: 96, compTarget: [110, 120], pRes: 8.9, pMeas: [['КВУ 14.10', 9.1], ['КВУ 22.10', 8.7]], pTarget: 10.4, pInit: 12.2,
    injNow: 395, injBefore: 560, injAfter: 540, quarter: 540, months: 11,
    // нагнетательные блока — по ячейкам сценария P4
    inj: P4.cells.map((c) => ({ id: c.inj, num: WELL[c.inj].num, cell: c.id, problem: c.problem, from: c.from, to: c.to, dQo: c.dQo })),
    effect: { p50: 6, lo: 3, hi: 9, after: '3 мес', checks: [30, 90, 180], model: 'Optimize на ГДМ · вариант 2 из 3 · расчёт 09.12' },
  };
})();
export const BLOCK_STATE = {
  blk1: { obj: 'Ю-II', compCur: 101, compAcc: 103, p: 10.9, pT: 10.4 },
  blk2: { obj: 'Ю-II', compCur: 118, compAcc: 109, p: 11.2, pT: 10.4, donor: true },
  blk3: { obj: 'Ю-II', compCur: 84, compAcc: 96, p: 8.9, pT: 10.4, alert: true },
  blk4: { obj: 'М-I', compCur: 104, compAcc: 101, p: 10.6, pT: 10.2 },
  blk5: { obj: 'М-I', compCur: 97, compAcc: 99, p: 10.1, pT: 10.2 },
};

// ---------- Инфраструктура и энергетика ----------
export const INFRA = {
  gzu: GEO.agzu.length, sp: GEO.sp.length, kns: GEO.knsAll.length, cppn: 'ЦППН «Кенбай»', waterWells: 6,
  oilLines: 649, waterLines: 142,
  gzu7: { name: 'ГЗУ-7 → СП-2', p: [1.0, 1.6], norm: 1.0, weeks: 3, wells: CAT.sbor.n, rate: 6.4, fix: 'промывка горячей нефтью или скребкование, 2 сут', model: 'Расчёт нефтесбора · демонстрационный' },
  ruptures12m: [
    { area: 'Выкидные линии ГЗУ-10…14', n: 11, km: 38 }, { area: 'Выкидные линии ГЗУ-1…9', n: 6, km: 52 },
    { area: 'Выкидные линии ГЗУ-15…41', n: 9, km: 96 }, { area: 'Коллекторы ГЗУ → СП', n: 3, km: 44 },
    { area: 'Водоводы КНС-1', n: 7, km: 31 }, { area: 'Водоводы КНС-2, КНС-3', n: 4, km: 40 },
  ],
  feeders: [
    { id: 'f12', name: 'Фидер 12', wells: 25, out30: 4, out365: 23, loss30: 41 },
    { id: 'f7', name: 'Фидер 7', wells: 31, out30: 1, out365: 9, loss30: 6, planned: '12.12 09:00–13:00, ППР' },
    { id: 'f3', name: 'Фидер 3', wells: 28, out30: 1, out365: 7, loss30: 4 },
    { id: 'f9', name: 'Фидер 9', wells: 27, out30: 0, out365: 5, loss30: 0 },
    { id: 'f5', name: 'Фидер 5', wells: 26, out30: 0, out365: 4, loss30: 0 },
  ],
  energy: { kwhPerTLiquid: 11.8, kwhNorm: 11.0, kwhPerM3Inj: 6.4 },
  cppnCap: { liquid: 12000, now: BAL.liquid },
};

for (const f of INFRA.feeders) f.wells = WELLS.filter((x) => x.feeder === Number(f.id.slice(1))).length;

// ---------- Качество данных ----------
export const DQ = {
  noMeas5: WELLS.filter((x) => x.measAge > 5).length, // 23
  oldSample30: WELLS.filter((x) => x.sampleAge > 30).length, // 41
  flowmeters: [FUND.injFlowmeter, FUND.inj],
  w1305: { measAge: 9, note: 'ИСУ: работает · ГЗУ: нет подачи' },
  remarks: 2, // индикатор в шапке
  isu: [FUND.isu, FUND.prod],
};

// ---------- Реестр 2: отклонения (кейсы) ----------
// stage: new | cause | decision | exec | effect | closed; outcome: postponed | merged | noaction
// rate — темп, т/сут; exp — ожидаемые потери до устранения, т (основа сортировки); kind: data — без ₸
export const STAGES = [
  { id: 'new', label: 'Новое' }, { id: 'cause', label: 'Причина' }, { id: 'decision', label: 'Решение' },
  { id: 'exec', label: 'Исполнение' }, { id: 'effect', label: 'Проверка эффекта' }, { id: 'closed', label: 'Закрыто' },
];
export const STAGE = Object.fromEntries(STAGES.map((s, i) => [s.id, { ...s, i }]));
export const DEVS = [
  { id: 'd-blk3', obj: `Блок 3 · Ю-II · ${BLK3.prods} доб.`, cause: 'Недокомпенсация закачки, падение пластового давления', group: 'dev', kind: 'pot',
    rate: 12, rateNote: 'к плану, фактор потенциала', exp: 12 * 90, dur: '11 мес', trend: 'up', trendNote: '−1,2 т/сут в неделю (131 → 115 за 90 сут)', stage: 'cause', sub: 'ожидает подтверждения', owner: 'ЦИО ЭМГ', due: '12.12', work: 'C1', signal: 'g1',
    rule: 'Компенсация ниже 90 % три месяца подряд при Pпл ниже целевого', wells: BLK3_WELLS },
  { id: 'd-pzp', obj: `Режим ПЗП · ${CAT.pzp.n} скв.`, cause: 'Снижение продуктивности: АСПО, соли, мехпримеси', group: 'prod', kind: 'loss',
    rate: CAT.pzp.t, exp: CAT.pzp.t * 14, dur: '3 нед', trend: 'up', trendNote: '+1,2 т/сут за 7 сут', stage: 'decision', sub: 'выбор варианта: промывки и ОПЗ', owner: 'ЦИО ЭМГ', due: '11.12', wells: WELLS.filter((x) => x.cat === 'pzp').map((x) => x.id) },
  { id: 'd-gno', obj: `Режим ГНО · ${CAT.gno.n - 1} скв.`, cause: 'Работа вне рабочей зоны, износ, неоптимальная частота', group: 'prod', kind: 'loss',
    rate: CAT.gno.t - 2.4, exp: (CAT.gno.t - 2.4) * 10, dur: '2 нед', trend: 'flat', trendNote: 'стабильно', stage: 'cause', sub: 'расчёт ПГНО по 14 скв. готов', owner: 'ЦИО ЭМГ', due: '11.12', wells: WELLS.filter((x) => x.cat === 'gno' && x.num !== '2117').map((x) => x.id) },
  { id: 'd-queue', obj: `Очередь ремонтов · ${QUEUE.length} скв.`, cause: 'Ожидание ремонта: бригада (4), установка ГНО (1)', group: 'rep', kind: 'loss',
    rate: QUEUE_SUM.rate, exp: QUEUE_SUM.byDate + 4.2 * 4, dur: '6 сут', trend: 'up', trendNote: '+7,6 т/сут с 20:50', stage: 'decision', sub: 'изменить очередь ремонтов', owner: 'ЦИО ЭМГ', due: 'сегодня 12:00', wells: QUEUE.map((q) => 'w' + q.num) },
  { id: 'd-f12', obj: 'ВЛ-6 кВ, фидер 12 · 25 скв.', cause: 'Повторные отключения: 4 за 30 сут', group: 'infra', kind: 'system',
    rate: 0, rateNote: 'сейчас 0; за 30 сут 41 т', exp: 41, dur: '30 сут', trend: 'up', trendNote: '4 отключения за 30 сут', stage: 'new', sub: 'создано по правилу повторяемости', owner: 'Служба энергетики ЭМГ', due: '11.12', escalated: 'Департаменты ЭМГ', wells: WELLS.filter((x) => x.feeder === 12).map((x) => x.id) },
  { id: 'd-gzu7', obj: `Коллектор ГЗУ-7 → СП-2 · ${CAT.sbor.n} скв.`, cause: 'Противодавление 1,6 МПа при норме не выше 1,0', group: 'infra', kind: 'loss',
    rate: CAT.sbor.t, exp: CAT.sbor.t * 5, dur: '3 нед', trend: 'up', trendNote: '+0,2 МПа за 7 сут', stage: 'decision', sub: 'выбор варианта', owner: 'ЦИО ЭМГ', due: '09.12 20:00', overdue: '12 ч', wells: WELLS.filter((x) => x.cat === 'sbor').map((x) => x.id) },
  { id: 'd-grp', obj: '2 ГРП · перенос на январь', cause: 'Флот ГРП занят на другом месторождении', group: 'dev', kind: 'pot',
    rate: 9, rateNote: 'к плану, фактор потенциала', exp: 9 * 22, dur: '9 сут', trend: 'flat', trendNote: 'стабильно', stage: 'decision', outcome: 'postponed', sub: 'отложено до 08.01: флот ГРП', owner: 'Департаменты ЭМГ', due: '08.01' },
  { id: 'd-rupt', obj: 'Порыв выкидной линии, ГЗУ-12 · 3 скв.', cause: 'Коррозия; разлив 0,8 м³, локализован', group: 'infra', kind: 'loss',
    rate: WELLS.filter((x) => x.cat === 'rupt').reduce((a, x) => a + x.rate, 0), exp: WELLS.filter((x) => x.cat === 'rupt').reduce((a, x) => a + x.rate, 0) * 0.33, dur: '26 ч', trend: 'flat', trendNote: 'стабильно', stage: 'exec', sub: 'выполняет НГДУ · до 10.12 16:00', owner: 'НГДУ «Кайнармунайгаз»', due: 'сегодня 16:00', ooc: true, wells: WELLS.filter((x) => x.cat === 'rupt').map((x) => x.id) },
  { id: 'd-2117', obj: 'скв. 2117 · УЭЦН', cause: 'Снижение подачи −40 % за 14 сут при росте Pприём', group: 'prod', kind: 'loss',
    rate: 2.4, exp: 2.4 * 7 + 18.6, dur: '14 сут', trend: 'up', trendNote: '+0,4 т/сут за 7 сут', stage: 'cause', sub: '4 гипотезы, нужна опрессовка НКТ', owner: 'ЦИО ЭМГ', due: '11.12', work: 'C2', signal: 'g2', wells: ['w2117'] },
  { id: 'd-1305', obj: 'скв. 1305 · нет достоверного замера', cause: 'ИСУ: работает · ГЗУ: нет подачи, 9 сут', group: 'data', kind: 'data',
    rate: null, exp: 0, dur: '9 сут', trend: 'flat', trendNote: '—', stage: 'new', sub: 'не назначено', owner: 'ЦИО ЭМГ', due: 'сегодня', wells: ['w1305'] },
  { id: 'd-1342', obj: 'скв. 1342 · оптимизация УЭЦН', cause: 'Смена УЭЦН на больший типоразмер по ПГНО (18.11)', group: 'prod', kind: 'effect',
    rate: 0, exp: 0, dur: '22 сут', trend: 'flat', trendNote: '—', stage: 'effect', sub: 'проверка 10.12 (21 сут)', owner: 'ЦИО ЭМГ', due: 'сегодня', wells: ['w1342'],
    effect: { expected: 2.0, fact: 1.7, days: 21, model: 'ПГНО · дизайн по 38 аналогам · расчёт 15.11' } },
];
for (const d of DEVS) d.money = d.kind === 'data' ? null : mln(d.exp);
export const DEV = Object.fromEntries(DEVS.map((d) => [d.id, d]));
export const DEV_GROUPS = [
  { id: 'all', label: 'Все' }, { id: 'prod', label: 'Добыча и мехфонд' }, { id: 'dev', label: 'Разработка' },
  { id: 'rep', label: 'Ремонты' }, { id: 'infra', label: 'Инфраструктура' }, { id: 'data', label: 'Качество данных' },
];
// Каждая скважина — не больше чем в одном открытом отклонении (кроме системных: фидер 12, блок 3 — контекст)
export const devOfWell = (id) => DEVS.find((d) => d.kind !== 'system' && d.kind !== 'pot' && (d.wells || []).includes(id)) || DEVS.find((d) => (d.wells || []).includes(id));

// Результат управления потерями за 30 сут (10.11–09.12): воронка считается по истории
export const HIST = (() => {
  const kinds = ['ПРС по потерям', 'режим ГНО', 'ОПЗ', 'промывка ГЗУ', 'ППД', 'энергетика', 'замер'];
  const out = [];
  const R = rng(3011);
  for (let i = 0; i < 34; i++) {
    const decided = i < 26, executed = i < 21, confirmed = i < 12;
    const eff = confirmed ? +(0.6 + R() * 1.9).toFixed(1) : 0;
    out.push({ id: 'h' + i, kind: kinds[i % kinds.length], decided, executed, confirmed, eff, awaiting: executed && !confirmed && i < 17 });
  }
  return out;
})();
export const FUNNEL = {
  found: HIST.length, decided: HIST.filter((h) => h.decided).length, executed: HIST.filter((h) => h.executed).length,
  confirmed: HIST.filter((h) => h.confirmed).length, eff: +HIST.reduce((a, h) => a + h.eff, 0).toFixed(1),
  awaiting: HIST.filter((h) => h.awaiting).length, nextCheck: '12.12',
};

// ---------- Реестр 3: возможности (прирост потенциала) ----------
// status: cand | eval | prog | done | eff
export const OPP_STATUS = { cand: 'Кандидат', eval: 'Оценка', prog: 'В программе', done: 'Выполнено', eff: 'Эффект' };
export const OPPS = [
  { id: 'o-grp1', kind: 'ГРП', obj: 'скв. 1452', p50: 4.5, lo: 3.2, hi: 6.1, cost: 62, status: 'prog', when: 'январь 2027', src: 'Подбор ГРП · расчёт 02.12', note: 'перенесён с декабря: флот ГРП' },
  { id: 'o-grp2', kind: 'ГРП', obj: 'скв. 1518', p50: 4.5, lo: 2.9, hi: 6.0, cost: 62, status: 'prog', when: 'январь 2027', src: 'Подбор ГРП · расчёт 02.12', note: 'перенесён с декабря: флот ГРП' },
  { id: 'o-opz', kind: 'ОПЗ и промывки', obj: `${CAT.pzp.n} скв. (ПЗП)`, p50: 9.8, lo: 6.5, hi: 12.1, cost: 36, status: 'eval', when: 'декабрь–январь', src: 'Расчёт по снижению коэффициента продуктивности', dev: 'd-pzp' },
  { id: 'o-pgno', kind: 'Оптимизация ГНО', obj: '6 скв.', p50: 7.2, lo: 5.0, hi: 8.8, cost: 54, status: 'eval', when: 'по очереди ПРС', src: 'ПГНО · 6 дизайнов · расчёт 08.12', dev: 'd-gno' },
  { id: 'o-idle', kind: 'Вывод из бездействия', obj: '4 скв.', p50: 5.1, lo: 2.8, hi: 6.9, cost: 48, status: 'cand', when: '1 кв. 2027', src: 'Анализ бездействующего фонда · специалист' },
  { id: 'o-inj', kind: 'Перевод под закачку', obj: 'скв. 1291 (обводнённость 99 %)', p50: 1.8, lo: 0.9, hi: 2.6, cost: 21, status: 'cand', when: '1 кв. 2027', src: 'Анализ ячеек блока 3 · специалист', note: 'из 3 нерентабельных; ещё 2 — РИР или ликвидация' },
  { id: 'o-grp3', kind: 'ГРП', obj: 'скв. 1166', p50: 3.9, lo: 2.4, hi: 5.2, cost: 60, status: 'cand', when: '2027', src: 'Подбор ГРП · расчёт 02.12' },
  { id: 'o-grp4', kind: 'ГРП', obj: 'скв. 1233', p50: 3.4, lo: 2.0, hi: 4.8, cost: 60, status: 'cand', when: '2027', src: 'Подбор ГРП · расчёт 02.12' },
  { id: 'o-drill', kind: 'Бурение', obj: '3 точки (ЦРНС)', p50: 24, lo: 15, hi: 31, cost: 2100, status: 'eval', when: 'июнь–сентябрь 2027', src: 'ЦРНС 2.0 · 3 из 11 точек · расчёт 25.11' },
  { id: 'o-4612', kind: 'Ввод из бурения', obj: 'скв. 4612 (горизонтальная)', p50: 8, lo: 5, hi: 11, cost: 0, status: 'prog', when: 'январь 2027', src: 'Программа бурения' },
];
for (const o of OPPS) o.tPerT = o.cost > 0 ? (o.cost * 1e6) / (o.p50 * 365) : null; // ₸ на т годовой добычи

// ---------- Планирование: БП 2027 от потенциала ----------
export const PLAN27 = (() => {
  const months = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const rows = months.map((m, i) => {
    const base = BAL.potFact * Math.pow(1 - 0.0085, i + 1);
    const carry = 52 - i * 2.3; // переходящий эффект ГТМ 2026
    const gtm = Math.min(118, 9 + i * 10); // программа ГТМ 2027 (накопительно)
    const vns = 8 + (i >= 5 ? Math.min(24, (i - 4) * 8) : 0); // 4612 с января, ЦРНС с июня
    const pot = base + carry + gtm + vns;
    const norm = pot * 0.048;
    return { m, base, carry, gtm, vns, pot, norm, level: pot - norm };
  });
  const avg = (k) => rows.reduce((a, r) => a + r[k], 0) / rows.length;
  const target = 2520; // уровень добычи, ожидаемый КМГ (демо)
  return { rows, avg: Object.fromEntries(['base', 'carry', 'gtm', 'vns', 'pot', 'norm', 'level'].map((k) => [k, avg(k)])), target, gap: avg('level') - target, method: 'Расчёт по кривым падения (ДКА) и программе ГТМ · не ИИ' };
})();
export const PROFILE5 = [
  { y: 2027, base: 2410, gtm: 64, vns: 20, mun: 0, liquidK: 10.4 }, // = PLAN27.avg.level (2 494)
  { y: 2028, base: 2190, gtm: 118, vns: 52, mun: 0, liquidK: 10.9 },
  { y: 2029, base: 1985, gtm: 150, vns: 74, mun: 25, liquidK: 11.3 },
  { y: 2030, base: 1800, gtm: 168, vns: 88, mun: 60, liquidK: 11.7 },
  { y: 2031, base: 1635, gtm: 175, vns: 96, mun: 95, liquidK: 12.1 },
];

// ---------- Оперативка: ПБ и ООС, изменения за сутки, 7 суток вперёд ----------
export const HSE = [
  { t: '09.12 06:12', text: 'Порыв выкидной линии, ГЗУ-12: разлив 0,8 м³, локализован 07:05; рекультивация 11.12', level: 'dev', dev: 'd-rupt' },
];
export const HSE_ZERO = 'Несчастных случаев и пожаров нет';
export const CHANGES = [
  { t: '09.12 06:12', text: 'Порыв выкидной линии ГЗУ-12: остановлены 3 скв.', dev: 'd-rupt' },
  { t: '09.12 14:20', text: 'Отключение ВЛ-6 кВ, фидер 12: остановлены 7 скв.; 20:50 запущены 6, скв. 2263 не запустилась → очередь ПРС', dev: 'd-f12' },
  { t: '09.12', text: '4 аварийных останова по защитам (подтвердить код: ЦДНГ)', cat: 'avar' },
  { t: '09.12 18:00', text: 'Завершён ПРС на 2 скв.; вывод на режим 6 скв.', cat: 'vnr' },
  { t: '10.12 05:40', text: 'Скв. 1342: 21 сут после оптимизации — эффект к проверке', dev: 'd-1342' },
  { t: '10.12 06:00', text: 'Новое отклонение: фидер 12 — 4-е отключение за 30 сут', dev: 'd-f12' },
];
export const AHEAD = [
  { d: '10.12', items: ['ПРС-3: скв. 1374 из ремонта в 14:00 (+6,8 т/сут)', 'Ремонт выкидной линии ГЗУ-12 до 16:00 (+13 т/сут)'], q: 2478 },
  { d: '11.12', items: ['ПРС-5 свободна в 08:00 → следующая скважина очереди', 'ОПЗ: 2 скв. (ПЗП)'], q: 2492 },
  { d: '12.12', items: ['Фидер 7: плановое отключение 09:00–13:00, 31 скв. (−5 т)', 'Поставка УЭЦН для скв. 1088'], q: 2486 },
  { d: '13.12', items: ['Промывка коллектора ГЗУ-7 (план)'], q: 2503 },
  { d: '14.12', items: ['Скв. 1088 из ремонта (+4,2 т/сут)'], q: 2510 },
  { d: '15.12', items: ['ППР ЦППН «Кенбай»: ограничение приёма 6 ч (−9 т)'], q: 2499 },
  { d: '16.12', items: ['КРС-4: нагн. скв. 2244 (блок 3), если согласовано'], q: 2512 },
];

// ---------- Модели (одна формула подписи) ----------
export const MODELS = {
  work: ['ЦРНС 2.0', 'ПГНО', 'Подбор ГРП', 'ЭНД'], test: ['ТР 2.0'], notset: ['УЗ 2.0'], calc: ['Optimize', 'INFRAPLAN'],
  line: 'Работает для ЭМГ: ЦРНС 2.0, ПГНО, подбор ГРП, ЭНД · ТР 2.0 на тесте · УЗ 2.0 не настроен · Optimize и INFRAPLAN — расчёт на модели',
};

// ---------- Проверка сходимости (при загрузке) ----------
export const CHECK = (() => {
  const errs = [];
  const near = (a, b, eps, what) => { if (Math.abs(a - b) > eps) errs.push(`${what}: ${a.toFixed(2)} ≠ ${b}`); };
  near(BAL.potPlan - BAL.normLoss, BAL.plan, 0.01, 'план = потенциал_план − норматив');
  near(BAL.potFact - BAL.loss, BAL.fact, 0.01, 'факт = потенциал − потери');
  near(BAL.potDelta - BAL.overNorm, BAL.gap, 0.01, 'недобор = фактор потенциала − сверх норматива');
  near(POT_FACTORS.reduce((a, f) => a + f.value, 0), BAL.potDelta, 0.01, 'факторы потенциала');
  near(LOSS_GROUPS.reduce((a, g) => a + g.norm, 0), BAL.normLoss, 0.01, 'нормативы по группам');
  near(LOSS_CATS.reduce((a, c) => a + c.t, 0), BAL.loss, 0.05, 'потери по категориям');
  near(LOSS_GROUPS.reduce((a, g) => a + g.over, 0), BAL.overNorm, 0.05, 'сверх норматива по группам');
  near(WELLS.reduce((a, x) => a + x.pot, 0), BAL.potFact, 0.05, 'потенциал по скважинам');
  near(WELLS.reduce((a, x) => a + x.loss, 0), BAL.loss, 0.05, 'потери по скважинам');
  near(WELLS.reduce((a, x) => a + x.fact, 0), BAL.fact, 0.05, 'факт по скважинам');
  for (const c of LOSS_CATS) near(WELLS.filter((x) => x.cat === c.id).reduce((a, x) => a + x.loss, 0), c.t, 0.05, 'категория ' + c.id);
  near(FUND.work + FUND.repair + FUND.stop, FUND.prod, 0, 'фонд');
  near(FUND.work, 338, 0, 'в работе');
  near(FUND.repair, 14, 0, 'в ремонте');
  near(FUND.stop, 20, 0, 'простой');
  near(MONTH.factToDate, 22383, 0, 'факт месяца');
  near(MONTH.forecast, 77383, 0, 'прогноз месяца');
  near(QUEUE_SUM.rate, 22.4, 0.01, 'очередь, темп');
  near(QUEUE_SUM.byDate, 25.9, 0.06, 'очередь по дате');
  near(QUEUE_SUM.byLoss, 15.6, 0.06, 'очередь по потерям');
  near(DQ.noMeas5, 23, 0, 'без замера > 5 сут');
  near(DQ.oldSample30, 41, 0, 'проба > 30 сут');
  if (errs.length) console.error('[asset] баланс не сходится:\n' + errs.join('\n'));
  return errs;
})();
