// Модель скважины для экранов «Скважины» и «Карточка скважины 360».
// Состояние, потенциал (= техрежим по нефти), потери, факт, жидкость, обводнённость, возраст замера и пробы —
// из src/data/asset.js. Остальные ряды и параметры (техрежим по жидкости и уровню, ГНО, телеметрия, история
// ремонтов, осложнения, конструкция) генерируются детерминированно от номера скважины и согласованы с asset.js.
import { WELLS, WS, QUEUE, queueOrder, CREW_FREE, DEV, devOfWell, FUND, BAL, INFRA, DAYS30, EVENTS } from '../../data/asset.js';
import { GEO, WELL, NODE, BLOCKS, inBlock, P4 } from '../../data/field.js';
import { heroDaily } from '../../data/story.js';

// ---------- Сюжетные константы (перенести в asset.js) ----------
// В asset.js: скв. 2117 по 06a §5.3 — жидкость 25 → 15 м³/сут за 14 сут, Pприём 3,1 → 3,9 МПа, ток снижается;
// обводнённость 76 % масс. (в asset.js сейчас qL 32,5 и wc 86 — расходится со сценарием)
export const W2117 = {
  qLtr: 25, qL: 15, wc: 76, pIn: [3.1, 3.9], amp: [31.5, 24.7], days: 14, freq: 50, run: 418, size: 'ЭЦН5-30-1300',
  mrp: { p50: 360, p10: 300, p90: 450, n: 38, over: 24, date: '10.12' },
};
// В asset.js: нормы контроля фонда (сверить с НМД ЭМГ)
export const NORM = {
  measDays: 5, sampleDays: 30, qLtol: 0.1, wcTol: 3, ndTol: 50, pInTol: 0.3, loadPct: [70, 95], tMotMax: 100, rInsMin: 10,
  fillCoef: [0.7, 1.0], premature: 180, warranty: 90, prematureTarget: 15, injPmax: 14,
};
// В asset.js: склад и прокат ГНО на 10.12 (заполняется ниже, типоразмер скв. 1088 — по её техрежиму)
export const GNO_STOCK = [];
// В asset.js: удельный расход электроэнергии на подъём по типу ГНО, кВт·ч/т жидкости (средневзвешенно = INFRA.energy.kwhPerTLiquid)
export const ENERGY_BY_GNO = {};

// ---------- Даты ----------
export const DAY = 86400000;
export const D0 = new Date(2026, 11, 10).getTime(); // 10.12.2026
const pad = (n) => String(n).padStart(2, '0');
export const dFull = (t) => { const d = new Date(t); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`; };
export const dShort = (t) => { const d = new Date(t); return d.getFullYear() === 2026 ? `${pad(d.getDate())}.${pad(d.getMonth() + 1)}` : dFull(t); };
const dm = (s) => { const [d, m] = s.split('.').map(Number); return new Date(2026, m - 1, d).getTime(); };

// ---------- Детерминированный генератор ----------
const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const rnd = (key) => { let a = hash(key) || 1; return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; };
const pick = (R, arr) => arr[Math.floor(R() * arr.length) % arr.length];
const r1 = (v) => Math.round(v * 10) / 10;

// ---------- Справочники ----------
export const STATE_WORD = { work: 'в работе', warn: 'ниже техрежима', alarm: 'ниже техрежима', repair: 'в ремонте', stop: 'простой' };
const STOP_WORD = {
  wait: 'ожидание ремонта', energy: 'ожидание ремонта', avar: 'аварийный останов', rupt: 'порыв выкидной линии', gdis: 'исследование (КВУ)',
  periodic: 'периодическая эксплуатация', unprof: 'нерентабельная, ждёт решения', prs: 'ПРС', krs: 'КРС и ГТМ',
};
// Уровень по ISA-101: цвет только у отклонений (ниже техрежима, внеплановый простой с потерями)
export const levelOf = (x) => (x.st === 'alarm' ? 'alarm' : x.st === 'warn' ? 'dev' : x.st === 'stop' && ['wait', 'energy', 'avar', 'rupt'].includes(x.cat) ? 'dev' : null);
export const stateText = (x) => (x.st === 'repair' || x.st === 'stop' ? `${STATE_WORD[x.st]} · ${STOP_WORD[x.cat] || ''}` : STATE_WORD[x.st]);

const FAIL = {
  УЭЦН: [
    ['Снижение сопротивления изоляции', ['Износ кабельной линии', 'Брак ремонта или монтажа', 'Перегрев ПЭД']],
    ['Износ рабочих органов', ['Мехпримеси', 'Выработка ресурса']],
    ['Засорение приёма насоса', ['Мехпримеси', 'Солеотложение']],
    ['Негерметичность НКТ', ['Коррозия', 'Брак ремонта или монтажа']],
    ['Срыв подачи', ['Газ', 'Нарушение режима эксплуатации']],
  ],
  ШГН: [
    ['Обрыв штанг', ['Коррозия', 'Нарушение режима эксплуатации', 'Брак ремонта или монтажа']],
    ['Утечка в НКТ', ['Коррозия', 'Выработка ресурса']],
    ['Заклинивание плунжера', ['Мехпримеси', 'Солеотложение']],
    ['Износ клапанов насоса', ['Мехпримеси', 'Выработка ресурса']],
    ['АСПО в НКТ', ['АСПО', 'Нарушение режима эксплуатации']],
  ],
};
const COMPL_ROOT = { aspo: 'АСПО', salt: 'Солеотложение', mech: 'Мехпримеси', gas: 'Газ', corr: 'Коррозия' };
// Сюжетные отказы (очередь ремонтов, 06a §5.3; asset.js QUEUE)
const STORY_FAIL = {
  2263: { d: '09.12', mode: 'Снижение сопротивления изоляции', root: 'Износ кабельной линии', note: 'незапуск после отключения фидера 12' },
  1405: { d: '07.12', mode: 'Обрыв штанг', root: 'Коррозия' },
  1088: { d: '05.12', mode: 'Износ рабочих органов', root: 'Мехпримеси' },
  1187: { d: '08.12', mode: 'Утечка в НКТ', root: 'Коррозия' },
  1219: { d: '04.12', mode: 'Заклинивание плунжера', root: 'Мехпримеси' },
};
const ESP_SIZES = [[25, 1400], [30, 1300], [45, 1300], [60, 1200], [80, 1200], [125, 1100]];
const ROD_SIZES = [[10, 'НВ1Б-32'], [18, 'НВ1Б-38'], [30, 'НВ1Б-44'], [999, 'НВ1Б-57']];
const PRS_CONTR = ['Подрядчик А', 'Подрядчик Б'];

// Коэффициент жидкости asset.js: x.qL = w.qL · (факт / потенциал) · K → техрежим по жидкости = w.qL · K
const KL = (() => { const x = WELLS.find((y) => y.cat === 'none' && y.fact > 0.5 && y.num !== '2117'); return x.qL / x.w.qL; })();

// ---------- Добывающая скважина ----------
function prodModel(x) {
  const num = x.num, R = rnd(num + 'wm'), esp = x.gno === 'УЭЦН', is17 = num === '2117';
  const running = ['work', 'warn', 'alarm'].includes(x.st);
  const qLtr = is17 ? W2117.qLtr : r1(Math.max(2, x.w.qL * KL));
  const qL = is17 ? W2117.qL : x.qL;
  const wc = is17 ? W2117.wc : x.wc;
  const blk = x.blk ? BLOCKS.find((b) => b.id === x.blk) : null;
  // ---- ГНО и техрежим ----
  let gno;
  if (esp) {
    const s = is17 ? [30, 1300] : ESP_SIZES.find(([q]) => q * 1.2 >= qLtr) || ESP_SIZES[ESP_SIZES.length - 1];
    const inom = is17 ? 38 : Math.round(24 + s[0] * 0.22 + R() * 6);
    const pInTr = is17 ? W2117.pIn[0] : r1(2.8 + R() * 1.6);
    let pIn = pInTr + (R() - 0.5) * 0.16, ampK = 0.78 + R() * 0.1;
    if (x.cat === 'gno') { pIn = pInTr + 0.35 + R() * 0.3; ampK = 0.6 + R() * 0.06; }
    if (x.cat === 'pzp') { pIn = pInTr - 0.4 - R() * 0.3; ampK = 0.72; }
    if (is17) { pIn = W2117.pIn[1]; }
    const amp = is17 ? W2117.amp[1] : r1(inom * ampK);
    gno = {
      kind: 'УЭЦН', size: is17 ? W2117.size : `ЭЦН5-${s[0]}-${s[1]}`, q0: s[0], h0: s[1], inom,
      freqTr: is17 ? 50 : pick(R, [45, 48, 50, 50, 50, 52]), pInTr, pIn: running ? r1(pIn) : null,
      amp: running ? amp : null, ampTr: is17 ? W2117.amp[0] : r1(inom * 0.8),
      tMot: running ? Math.round((is17 ? 86 : 72 + R() * 16)) : null,
      rIns: num === '2263' ? 0.8 : running ? Math.round(40 + R() * 600) : null,
      depth: 0, tms: true,
    };
    gno.freq = running ? gno.freqTr : null;
    gno.load = gno.amp != null ? Math.round((gno.amp / gno.inom) * 100) : null;
  } else {
    const sz = ROD_SIZES.find(([q]) => qLtr <= q)[1];
    const ndTr = Math.round(560 + R() * 380);
    let nd = ndTr + (R() - 0.5) * 30, fill = 0.76 + R() * 0.14, cls = 'Нормальная работа';
    if (x.cat === 'pzp') { nd = ndTr + 85 + R() * 70; fill = 0.46 + R() * 0.12; cls = 'Недостаточный приток'; }
    if (x.cat === 'gno') { nd = ndTr - 80 - R() * 50; fill = 0.62 + R() * 0.06; cls = 'Утечка в нагнетательной части'; }
    if (x.cat === 'none' && R() < 0.12) { cls = 'Влияние газа'; fill = 0.68 + R() * 0.06; }
    if (STORY_FAIL[num]) cls = { 'Обрыв штанг': 'Обрыв штанг', 'Утечка в НКТ': 'Утечка в нагнетательной части', 'Заклинивание плунжера': 'Заклинивание плунжера' }[STORY_FAIL[num].mode] || cls;
    gno = {
      kind: 'ШГН', size: sz, unit: pick(R, ['СК8-3,5-4000', 'СК6-2,1-2500', 'ПШГН 8-3-5500']), stroke: pick(R, [2.1, 2.5, 3.0, 3.0, 3.5]),
      nTr: pick(R, [4, 5, 5, 6, 6.5, 7]), ndTr, nd: running ? Math.round(nd) : null, fill: running ? +fill.toFixed(2) : null, fillLast: +fill.toFixed(2), cls,
      echo: dShort(D0 - (2 + Math.floor(R() * 20)) * DAY), pMax: Math.round(38 + R() * 30), pMin: Math.round(14 + R() * 8), depth: 0,
    };
    gno.n = running ? gno.nTr : null;
  }
  // ---- Конструкция ----
  const hz = blk ? (blk.id === 'blk4' || blk.id === 'blk5' ? 'М-I' : 'Ю-II') : pick(R, ['Ю-II', 'Ю-II', 'Ю-II', 'М-I', 'Ю-I']);
  const top0 = { 'Ю-II': 1185, 'Ю-I': 1228, 'М-I': 762 }[hz] + Math.round((R() - 0.5) * 50);
  const perf = [{ hz, top: top0, bot: top0 + Math.round(4 + R() * 6), date: dFull(new Date(1978 + Math.floor(R() * 18), Math.floor(R() * 12), 1 + Math.floor(R() * 27)).getTime()) }];
  if (R() < 0.3 && hz === 'Ю-II') { const t = top0 + 34 + Math.round(R() * 10); perf.push({ hz: 'Ю-I', top: t, bot: t + Math.round(3 + R() * 4), date: dFull(new Date(2003 + Math.floor(R() * 18), Math.floor(R() * 12), 3).getTime()), note: 'приобщение' }); }
  const bottom = perf[perf.length - 1].bot + Math.round(22 + R() * 20);
  if (esp) gno.depth = Math.round(perf[0].top - 90 - R() * 120);
  else gno.depth = Math.min(perf[0].top - 40, Math.round(gno.ndTr + 170 + R() * 120));
  const constr = {
    year: 1968 + Math.floor(R() * 28), bottom, hz,
    casings: [{ name: 'Направление', d: 426, to: 12 }, { name: 'Кондуктор', d: 324, to: Math.round(260 + R() * 80), cem: 'до устья' }, { name: 'Эксплуатационная колонна', d: pick(R, [146, 146, 168]), to: bottom + 4, cem: 'до устья' }],
    tubing: esp ? 'НКТ 73 мм' : 'НКТ 73 мм · штанги 19/22 мм',
    state: R() < 0.12 ? `нарушение колонны ${Math.round(perf[0].top * 0.6)}–${Math.round(perf[0].top * 0.6) + 4} м, изолировано ${2016 + Math.floor(R() * 8)}` : `герметична · опрессовка ${dShort(D0 - (60 + Math.floor(R() * 500)) * DAY)}`,
    perf,
  };
  // ---- Осложнения ----
  const cx = R() < 0.07 || x.cat === 'pzp' || x.cat === 'gno';
  const keys = ['aspo', 'salt', 'mech', 'gas', 'corr'];
  const has = new Set();
  if (x.cat === 'pzp') has.add(pick(R, ['aspo', 'salt', 'mech']));
  if (cx) has.add(pick(R, keys));
  if (R() < 0.25) has.add(pick(R, keys));
  if (is17) { has.clear(); has.add('mech'); has.add('salt'); has.add('gas'); }
  const over = new Set([...has].filter(() => R() < 0.45));
  if (is17) { over.clear(); over.add('mech'); }
  const compl = complications(R, has, over, esp, is17);
  // ---- История и наработка ----
  const mrp = is17 ? W2117.mrp : { p50: Math.round((esp ? 380 : 450) + R() * 110), n: Math.round(15 + R() * 45), date: '10.12' };
  if (!is17) { mrp.p10 = Math.round(mrp.p50 * (0.78 + R() * 0.06)); mrp.p90 = Math.round(mrp.p50 * (1.22 + R() * 0.1)); }
  const hist = history(x, R, esp, has, cx, gno);
  const lastInst = hist.find((e) => e.install);
  const run = running && lastInst ? Math.round((D0 - lastInst.t) / DAY) : null;
  // ---- Ряды 30 сут (10.11–09.12) ----
  const series = makeSeries(x, R, { qLtr, qL, gno, esp, running, is17 });
  return { kind: 'prod', x, num, id: x.id, st: x.st, cat: x.cat, level: levelOf(x), esp, gno, qLtr, qL, wc, wcTr: wc, oil: x.fact, oilTr: x.pot, blk, hz, constr, compl, mrp, hist, run, series, running };
}

function complications(R, has, over, esp, is17) {
  const nx = () => dShort(D0 + (3 + Math.floor(R() * 25)) * DAY);
  const last = () => dShort(D0 - (3 + Math.floor(R() * 25)) * DAY);
  const late = R() < 0.25;
  const row = (id, name, sign, value, norm, prog, per) => ({ id, name, sign, value, norm, prog, per, on: has.has(id), over: over.has(id) });
  const out = [
    row('aspo', 'АСПО', 'содержание парафина', has.has('aspo') ? `${Math.round(9 + R() * 8)} %` : `${Math.round(3 + R() * 3)} %`, 'отложения в НКТ по скребку', 'промывка горячей нефтью', '30 сут'),
    row('salt', 'Соли', 'индекс насыщения карбонатом кальция', has.has('salt') ? `+${(0.3 + R() * 0.6).toFixed(1).replace('.', ',')}` : `−${(0.2 + R() * 0.4).toFixed(1).replace('.', ',')}`, 'выпадение при индексе > 0', 'ингибитор солеотложения, дозирование', 'постоянно'),
    row('mech', 'Мехпримеси', 'КВЧ в продукции', is17 ? '160 мг/л' : has.has('mech') ? `${Math.round(over.has('mech') ? 120 + R() * 80 : 60 + R() * 35)} мг/л` : `${Math.round(15 + R() * 30)} мг/л`, 'норма ≤ 100 мг/л', esp ? 'фильтр на приёме насоса' : 'шламоуловитель, промывка забоя', 'при ремонте'),
    row('gas', 'Газ', 'газосодержание на приёме', is17 ? '12 %' : has.has('gas') ? `${Math.round(14 + R() * (over.has('gas') ? 18 : 9))} %` : `${Math.round(3 + R() * 6)} %`, 'допустимо ≤ 25 %', esp ? 'газосепаратор, погружение под уровень' : 'газовый якорь', 'при ремонте'),
    row('corr', 'Коррозия', 'скорость коррозии', has.has('corr') ? `${(0.08 + R() * 0.08).toFixed(2).replace('.', ',')} мм/год` : `${(0.02 + R() * 0.03).toFixed(2).replace('.', ',')} мм/год`, 'норма ≤ 0,10 мм/год', 'ингибитор коррозии, НКТ с покрытием', 'постоянно'),
  ];
  for (const r of out) {
    if (r.id === 'gas' && has.has('gas') && !over.has('gas')) r.over = false;
    if (r.id === 'corr' && r.on) r.over = parseFloat(r.value.replace(',', '.')) > 0.1;
    if (r.on && r.per !== 'при ремонте') { r.last = last(); r.next = nx(); r.late = late && r.id === 'aspo'; }
  }
  return out.map((r) => ({ ...r, active: r.on || r.over }));
}

function history(x, R, esp, has, cx, gno) {
  const num = x.num, ev = [];
  const meanInt = (cx ? 160 + R() * 100 : 330 + R() * 280);
  const modes = FAIL[esp ? 'УЭЦН' : 'ШГН'];
  const rootFor = (mode) => {
    const cand = mode[1];
    const fromCompl = cand.filter((c) => [...has].some((h) => COMPL_ROOT[h] === c));
    return fromCompl.length && R() < 0.75 ? pick(R, fromCompl) : pick(R, cand);
  };
  const modeFor = () => {
    const pref = modes.filter((m) => m[1].some((c) => [...has].some((h) => COMPL_ROOT[h] === c)));
    return pref.length && R() < 0.7 ? pick(R, pref) : pick(R, modes);
  };
  const contr = () => (R() < 0.55 ? PRS_CONTR[0] : PRS_CONTR[1]);
  const fail = (t, run, mode, root, contrPrev, note) => ({ t, kind: 'Отказ', title: mode, root, run, contrPrev, repeat: run != null && run < NORM.warranty, premature: run != null && run < NORM.premature, note });
  const prs = (t, dur, contractor, extra = {}) => ({ t, kind: 'ПРС', title: `Текущий ремонт: замена ${esp ? 'УЭЦН' : 'насоса и штанг'}`, dur, contractor, crew: `ПРС-${1 + Math.floor(R() * 7)}`, install: true, result: 'восстановление добычи · не эффект ГТМ', warranty: t + NORM.warranty * DAY, ...extra });
  // Текущая установка
  let instT, curContr = contr();
  const sf = STORY_FAIL[num];
  if (num === '2117') instT = D0 - W2117.run * DAY;
  else if (num === '1342') instT = dm('18.11');
  else if (sf || x.cat === 'prs') {
    const ft = sf ? dm(sf.d) : dm(`${pad(6 - (hash(num) % 3))}.12`);
    const run0 = Math.round(meanInt * (0.3 + R() * 0.9));
    instT = ft - run0 * DAY;
    const m = sf ? [sf.mode] : modeFor();
    ev.push(fail(ft, run0, m[0], sf ? sf.root : rootFor(m), null, sf?.note));
    if (x.cat === 'prs') { const c = WS[x.id]; ev.push({ t: ft + DAY, kind: 'ПРС', title: 'Текущий ремонт в работе', dur: null, contractor: curContr, crew: '', current: true, result: 'в работе' }); void c; }
    else ev.push({ t: D0, kind: 'Ожидание ремонта', title: QUEUE.find((q) => q.num === num)?.reason === 'ГНО' ? 'нет установки на складе' : 'нет свободной бригады', current: true });
  } else instT = D0 - Math.round(meanInt * (0.05 + R() * 1.1) + 3) * DAY;
  if (x.cat === 'krs') {
    const e = EVENTS.find((y) => y.wells[0] === x.id);
    ev.push({ t: D0 - (2 + Math.floor(R() * 5)) * DAY, kind: 'КРС', title: e?.cause || 'КРС по программе', contractor: 'Подрядчик В', crew: 'КРС', current: true, result: 'в работе' });
  }
  // Цикл текущей установки
  if (num === '1342') {
    const eff = DEV['d-1342'].effect;
    ev.push({ t: instT, kind: 'ГТМ', title: 'Оптимизация ГНО: смена УЭЦН на больший типоразмер (дизайн ПГНО)', dur: 3, contractor: 'Подрядчик А', crew: 'ПРС-2', install: true, gtm: true,
      effect: { exp: eff.expected, fact: eff.fact, days: eff.days, check: '10.12' }, model: eff.model, warranty: instT + NORM.warranty * DAY });
  } else ev.push(prs(instT, 2 + Math.floor(R() * 3), curContr));
  // Предыдущие циклы на 3 года назад
  let t = instT, c = curContr, guard = 0;
  const gtmAt = R() < 0.3 && num !== '1342' ? 1 + Math.floor(R() * 2) : -1;
  let k = 0;
  while (guard++ < 12) {
    const wait = 1 + Math.floor(R() * 4), dur = 2 + Math.floor(R() * 3);
    const failT = t - (wait + dur) * DAY;
    const prevContr = contr();
    const int = Math.round(meanInt * (0.35 + R() * 1.3) * (prevContr === 'Подрядчик Б' ? 0.82 : 1));
    const prevInst = failT - int * DAY;
    if (prevInst < D0 - 3 * 365 * DAY) break;
    k++;
    if (num === '1342' && k === 1) { ev.push(prs(prevInst, dur, prevContr)); t = prevInst; continue; } // оптимизация 18.11 — плановая замена, не отказ
    if (k === gtmAt) {
      // ГТМ вместо отказа: плановая остановка и мероприятие с эффектом
      const kind = pick(R, ['ОПЗ', 'ОПЗ', 'ГРП', 'Оптимизация ГНО']);
      const exp = { ОПЗ: 1.2, ГРП: 3.8, 'Оптимизация ГНО': 1.5 }[kind] * (0.8 + R() * 0.5);
      const fact = exp * (0.55 + R() * 0.6);
      const last = ev.pop(); // установка после ГТМ
      ev.push({ ...last, kind: 'ГТМ', title: { ОПЗ: 'ОПЗ: кислотная обработка призабойной зоны', ГРП: 'ГРП', 'Оптимизация ГНО': 'Оптимизация ГНО по дизайну ПГНО' }[kind], contractor: kind === 'Оптимизация ГНО' ? last.contractor : 'Подрядчик В', crew: kind === 'Оптимизация ГНО' ? last.crew : 'КРС', gtm: true,
        effect: { exp: r1(exp), fact: r1(fact), days: 90 }, result: null });
    } else ev.push(fail(failT, int, ...(() => { const m = modeFor(); return [m[0], rootFor(m)]; })(), prevContr));
    ev.push(prs(prevInst, dur, prevContr));
    t = prevInst; c = prevContr;
  }
  void c; void gno;
  // Ремонт в гарантийный срок — предыдущий подрядчик
  ev.sort((a, b) => b.t - a.t);
  for (let i = 0; i < ev.length; i++) if (ev[i].kind === 'Отказ') { const inst = ev.slice(i + 1).find((e) => e.install); if (inst) ev[i].contrPrev = inst.contractor; }
  return ev;
}

function makeSeries(x, R, { qLtr, qL, gno, esp, running, is17 }) {
  const n = DAYS30.length, days = DAYS30.map((d) => d.x);
  const hero = is17 ? heroDaily().map((d) => (d.y - 6.3) / 6.3) : null;
  const sf = STORY_FAIL[x.num];
  const stopI = (() => {
    if (running) return n;
    if (sf) return days.findIndex((t) => t >= dm(sf.d));
    if (x.cat === 'prs') return n - 4 - (hash(x.num) % 3);
    if (x.cat === 'krs') return n - 3 - (hash(x.num) % 4);
    if (x.cat === 'periodic') return -1;
    if (x.cat === 'unprof') return 0;
    return n - 1; // остановлена 09.12
  })();
  // Снижение: 2117 — 14 сут; режим ГНО и ПЗП — 8–19 сут до текущего замера
  const decl = is17 ? W2117.days : (x.cat === 'gno' || x.cat === 'pzp') && running ? 8 + Math.floor(R() * 12) : 0;
  const kEnd = running && qLtr > 0 ? qL / qLtr : 1;
  const prog = (i) => (decl ? Math.max(0, Math.min(1, (i - (n - 1 - decl)) / decl)) : running ? 1 : 0); // 0 → техрежим, 1 → сейчас
  const oilRatio = is17 ? null : running && qL > 0 ? x.fact / qL : x.pot / qLtr;
  const qLs = [], qOs = [], p1 = [], p2 = [];
  for (let i = 0; i < n; i++) {
    const last = i === n - 1;
    const noise = last ? 0 : is17 ? (i < n - 1 - decl ? hero[i] * 0.5 : (R() - 0.5) * 0.03) : (R() - 0.5) * 0.05;
    const pk = prog(i);
    const k = 1 + (kEnd - 1) * (decl ? pk : running ? 1 : 0);
    const on = x.cat === 'periodic' ? i % 3 === 0 : i < stopI || (x.cat === 'energy' && last);
    const dayK = x.cat === 'energy' && last ? 1 - (6.5 + 3.17) / 24 : 1;
    const qv = on ? Math.max(0, qLtr * k * (1 + noise) * dayK) : 0;
    qLs.push(r1(qv));
    qOs.push(+(on ? (is17 ? (x.pot + (3.8 - x.pot) * pk) * (1 + noise) : qv * oilRatio) : 0).toFixed(2));
    if (esp) {
      const pEnd = gno.pIn ?? gno.pInTr, aEnd = gno.amp ?? gno.ampTr;
      const kk = decl ? pk : 1;
      p1.push(on ? +(gno.ampTr + (aEnd - gno.ampTr) * kk + (last ? 0 : (R() - 0.5) * 0.6)).toFixed(1) : null);
      p2.push(on ? +(gno.pInTr + (pEnd - gno.pInTr) * kk + (last ? 0 : (R() - 0.5) * 0.06)).toFixed(2) : null);
    } else {
      const ndEnd = gno.nd ?? gno.ndTr, fEnd = gno.fill ?? gno.fillLast, kk = decl ? pk : 1;
      const f0 = decl ? 0.84 : fEnd;
      p1.push(on ? Math.round(gno.ndTr + (ndEnd - gno.ndTr) * kk + (last ? 0 : (R() - 0.5) * 14)) : null);
      p2.push(on ? +(f0 + (fEnd - f0) * kk + (last ? 0 : (R() - 0.5) * 0.03)).toFixed(2) : null);
    }
  }
  return { days, qL: qLs, qO: qOs, a: p1, b: p2, declFrom: decl ? n - 1 - decl : null };
}

// ---------- Нагнетательные: 61 = работа 53 + простой 5 + бездействие 3 (FUND) ----------
const STOP_REASON = ['порыв водовода', 'КРС: негерметичность пакера', 'ожидание ОПЗ', 'ремонт ВРП', 'КРС: ремонт колонны'];
function injModels() {
  const injs = GEO.wells.filter((w) => w.type === 'inj');
  const order = [...injs].sort((a, b) => hash(a.num + 'i') - hash(b.num + 'i'));
  const stop = new Set(['w2244']);
  for (const w of order) if (stop.size < FUND.injStop && !w.story && w.status === 'stop') stop.add(w.id);
  for (const w of order) if (stop.size < FUND.injStop && !w.story) stop.add(w.id);
  const idle = new Set(order.filter((w) => !w.story && !stop.has(w.id)).slice(-FUND.injIdle).map((w) => w.id));
  const work = injs.filter((w) => !stop.has(w.id) && !idle.has(w.id));
  const fixed = { w2205: [118, 140], w2231: [164, 164] };
  const free = work.filter((w) => !fixed[w.id]);
  const fixFact = Object.values(fixed).reduce((a, v) => a + v[0], 0), fixPlan = Object.values(fixed).reduce((a, v) => a + v[1], 0);
  const kF = (BAL.inj.fact - fixFact) / free.reduce((a, w) => a + w.qInj, 0);
  const stopPlan = { w2244: 140 };
  const out = {};
  injs.forEach((w) => {
    const R = rnd(w.num + 'inj');
    const st = stop.has(w.id) ? 'stop' : idle.has(w.id) ? 'idle' : 'work';
    const fact = st !== 'work' ? 0 : fixed[w.id] ? fixed[w.id][0] : w.qInj * kF;
    const cell = P4.cells.find((c) => c.inj === w.id);
    const blk = BLOCKS.find((b) => inBlock(b, w.x, w.z));
    out[w.id] = {
      kind: 'inj', w, id: w.id, num: w.num, st, fact, plan: 0, cell, blk, flowmeter: w.flowmeter,
      vrp: NODE[w.vrp], kns: NODE[NODE[w.vrp]?.kns], p: st === 'work' ? r1(9.6 + R() * 2.8) : null, pPlan: r1(10.2 + R() * 1.6),
      reason: st === 'stop' ? (w.id === 'w2244' ? 'КРС: негерметичность пакера' : STOP_REASON[hash(w.num) % STOP_REASON.length]) : st === 'idle' ? 'бездействие: нет приёмистости, кандидат на ОПЗ' : null,
      since: st === 'stop' ? dShort(D0 - (w.id === 'w2244' ? 21 : 2 + (hash(w.num) % 15)) * DAY) : st === 'idle' ? dFull(D0 - (200 + (hash(w.num) % 400)) * DAY) : null,
      dev: cell ? 'd-blk3' : null, hz: blk && (blk.id === 'blk4' || blk.id === 'blk5') ? 'М-I' : 'Ю-II', R,
    };
    const m = out[w.id];
    const top = (m.hz === 'М-I' ? 760 : 1180) + Math.round((R() - 0.5) * 50), bot = top + Math.round(6 + R() * 8);
    m.constr = {
      year: 1972 + Math.floor(R() * 24), bottom: bot + Math.round(20 + R() * 20), hz: m.hz, tubing: 'НКТ 73 мм с пакером',
      casings: [{ name: 'Направление', d: 426, to: 12 }, { name: 'Кондуктор', d: 324, to: Math.round(260 + R() * 80), cem: 'до устья' }, { name: 'Эксплуатационная колонна', d: 146, to: bot + 30, cem: 'до устья' }],
      state: w.id === 'w2244' ? 'негерметичность пакера, опрессовка 18.11 — не герметичен' : `герметична · опрессовка ${dShort(D0 - (60 + Math.floor(R() * 400)) * DAY)}`,
      perf: [{ hz: m.hz, top, bot, date: dFull(new Date(1980 + Math.floor(R() * 15), Math.floor(R() * 12), 5).getTime()) }],
    };
    m.hist = [];
    if (w.id === 'w2244') m.hist.push({ t: dm('19.11'), kind: 'Остановка', title: 'негерметичность пакера: межколонное давление', current: true });
    if (st === 'stop' && w.id !== 'w2244') m.hist.push({ t: D0 - (2 + (hash(w.num) % 15)) * DAY, kind: 'Остановка', title: m.reason, current: true });
    let t = D0 - Math.round(120 + R() * 300) * DAY;
    for (let k = 0; k < 3 && t > D0 - 3 * 365 * DAY; k++) {
      const kind = pick(R, ['ОПЗ', 'КРС', 'ПГИ']);
      m.hist.push({ t, kind: kind === 'ПГИ' ? 'Исследование' : kind === 'ОПЗ' ? 'ГТМ' : 'КРС', title: { ОПЗ: 'ОПЗ: кислотная обработка, восстановление приёмистости', КРС: 'КРС: замена пакера', ПГИ: 'ПГИ: профиль приёмистости по горизонтам' }[kind], contractor: kind === 'ПГИ' ? 'Геофизический подрядчик' : 'Подрядчик В', dur: kind === 'ПГИ' ? 1 : 3 + Math.floor(R() * 3) });
      t -= Math.round(250 + R() * 300) * DAY;
    }
    m.pgi = dShort(D0 - (90 + Math.floor(R() * 400)) * DAY);
  });
  // План закачки: 10 100 м³/сут по фонду; простаивающие — по прежнему режиму, бездействующие — без плана
  const stopP = [...stop].reduce((a, id) => a + (stopPlan[id] || WELL[id].qInj), 0);
  const kP = (BAL.inj.plan - fixPlan - stopP) / free.reduce((a, w) => a + out[w.id].fact, 0);
  for (const m of Object.values(out)) {
    m.plan = fixed[m.id] ? fixed[m.id][1] : m.st === 'work' ? m.fact * kP : m.st === 'stop' ? stopPlan[m.id] || m.w.qInj : 0;
    const R = m.R, n = DAYS30.length;
    const since = m.st === 'stop' ? n - 1 - Math.min(n - 1, m.id === 'w2244' ? 21 : 2 + (hash(m.num) % 15)) : m.st === 'idle' ? -1 : n;
    m.series = { days: DAYS30.map((d) => d.x), q: [], p: [] };
    for (let i = 0; i < n; i++) {
      const on = i < since || (m.st === 'work');
      const base = m.st === 'work' ? m.fact : m.plan;
      m.series.q.push(on ? Math.round(base * (1 + (R() - 0.5) * 0.06)) : 0);
      m.series.p.push(on ? +((m.p ?? m.pPlan) + (R() - 0.5) * 0.2).toFixed(1) : null);
    }
    delete m.R;
  }
  return out;
}

// ---------- Сборка фонда ----------
export const PROD = Object.fromEntries(WELLS.map((x) => [x.id, prodModel(x)]));
export const INJ = injModels();
export const PROD_LIST = Object.values(PROD);
export const INJ_LIST = Object.values(INJ);
export function wellModel(num) {
  const w = WELL['w' + num];
  if (!w) return null;
  return PROD[w.id] || INJ[w.id] || { kind: w.type, w, num };
}

// ---------- Очередь ремонтов ----------
export function queueInfo(num) {
  const q = QUEUE.find((y) => y.num === num);
  if (!q) return null;
  const byLoss = queueOrder('loss'), byDate = queueOrder('date');
  const iL = byLoss.findIndex((y) => y.num === num), iD = byDate.findIndex((y) => y.num === num);
  return { q, posLoss: iL >= 0 ? iL + 1 : null, posDate: iD >= 0 ? iD + 1 : null, n: byLoss.length, crew: iL >= 0 ? CREW_FREE[iL] : null };
}

// ---------- Механизированный фонд: статистика за 12 мес (10.12.2025–09.12.2026) ----------
export function mechStats(pred = () => true) {
  const from = D0 - 365 * DAY;
  const fails = [];
  const LIST = PROD_LIST.filter(pred);
  for (const m of LIST) for (const e of m.hist) if (e.kind === 'Отказ' && e.t >= from) fails.push({ ...e, m });
  const byWell = {};
  for (const f of fails) (byWell[f.m.id] = byWell[f.m.id] || []).push(f);
  const chrf = Object.entries(byWell).filter(([, v]) => v.length >= 2).map(([id, v]) => ({ m: PROD[id], n: v.length, last: v.sort((a, b) => b.t - a.t)[0], repeat: v.some((f) => f.repeat) })).sort((a, b) => b.n - a.n || b.last.t - a.last.t);
  const prem = fails.filter((f) => f.premature);
  const count = (arr, key) => { const o = {}; for (const f of arr) o[key(f)] = (o[key(f)] || 0) + 1; return o; };
  const modes = count(fails, (f) => f.title);
  const roots = count(fails, (f) => f.root);
  const modeRoots = {};
  for (const f of fails) { const o = (modeRoots[f.title] = modeRoots[f.title] || {}); o[f.root] = (o[f.root] || 0) + 1; }
  // МРП группы = суммарная наработка установок группы в окне 12 мес / число их отказов в окне
  const cyc = [];
  for (const m of LIST) {
    const h = m.hist;
    h.forEach((e, i) => {
      if (!e.install) return;
      const nx = h.slice(0, i).reverse().find((y) => y.kind === 'Отказ' || y.install);
      const end = nx ? nx.t : D0;
      const days = Math.max(0, (Math.min(end, D0) - Math.max(e.t, from)) / DAY);
      cyc.push({ m, contractor: e.contractor, size: m.gno.size, kind: m.gno.kind, days, fail: nx && nx.kind === 'Отказ' && nx.t >= from });
    });
  }
  const mrpOf = (arr) => { const f = arr.filter((c) => c.fail).length; return f ? arr.reduce((a, c) => a + c.days, 0) / f : null; };
  const byContr = PRS_CONTR.map((c) => { const a = cyc.filter((y) => y.contractor === c); return { c, mrp: mrpOf(a), n: a.filter((y) => y.fail).length, warranty: fails.filter((f) => f.contrPrev === c && f.repeat).length }; });
  const sizes = {};
  for (const y of cyc) (sizes[y.size] = sizes[y.size] || []).push(y);
  const bySize = Object.entries(sizes).map(([s, a]) => ({ s, kind: a[0].kind, mrp: mrpOf(a), n: a.filter((y) => y.fail).length, wells: new Set(a.map((y) => y.m.id)).size })).sort((a, b) => a.s.localeCompare(b.s));
  const mrpFund = fails.length ? Math.round((LIST.length * 365) / fails.length) : null;
  return { n: LIST.length, fails, chrf, prem, premShare: fails.length ? (prem.length / fails.length) * 100 : 0, modes, roots, modeRoots, byContr, bySize, mrpFund, from };
}
// В asset.js: МРП фонда, ЧРФ и доля преждевременных отказов за 12 мес (расчёт по истории ремонтов)
export const MECH = mechStats();

// Склад и прокат ГНО: скв. 1088 ждёт установку своего типоразмера (QUEUE.blocked)
{
  const need1088 = PROD.w1088.gno.size;
  const need2263 = PROD.w2263.gno.size;
  const esp = [...new Set(PROD_LIST.filter((m) => m.esp).map((m) => m.gno.size))].sort();
  const rods = [...new Set(PROD_LIST.filter((m) => !m.esp).map((m) => m.gno.size))].sort();
  for (const s of esp) {
    const R = rnd(s + 'stk');
    const row = { size: s, kind: 'УЭЦН', stock: 1 + Math.floor(R() * 3), rent: Math.floor(R() * 3), transit: 0, need: 0, note: '' };
    if (s === need1088) { row.stock = 0; row.rent = 0; row.transit = 1; row.need = 1; row.note = 'скв. 1088 · поставка 12.12'; row.blocked = true; }
    if (s === need2263 && s !== need1088) { row.need = 1; row.note = 'скв. 2263 · в очереди ПРС'; }
    GNO_STOCK.push(row);
  }
  for (const s of rods) {
    const R = rnd(s + 'stk');
    const q = ['1405', '1187', '1219'].filter((n) => PROD['w' + n].gno.size === s);
    GNO_STOCK.push({ size: s, kind: 'ШГН', stock: 3 + Math.floor(R() * 6), rent: 0, transit: Math.floor(R() * 2) * 4, need: q.length, note: q.length ? 'скв. ' + q.join(', ') : '' });
  }
}
// Удельный расход энергии: УЭЦН выше ШГН; средневзвешенно по жидкости = INFRA.energy.kwhPerTLiquid
{
  const liq = (k) => PROD_LIST.filter((m) => m.gno.kind === k).reduce((a, m) => a + m.qL, 0);
  const lE = liq('УЭЦН'), lS = liq('ШГН'), avg = INFRA.energy.kwhPerTLiquid;
  ENERGY_BY_GNO.ШГН = 9.6;
  ENERGY_BY_GNO.УЭЦН = r1((avg * (lE + lS) - ENERGY_BY_GNO.ШГН * lS) / lE);
  for (const m of PROD_LIST) {
    const R = rnd(m.num + 'kwh');
    m.kwh = m.qL > 0 ? r1(ENERGY_BY_GNO[m.gno.kind] * (0.75 + R() * 0.5) * (m.cat === 'gno' ? 1.25 : 1) * (m.num === '2117' ? 1.45 : 1)) : null;
  }
}

export { WS, WELLS, DEV, devOfWell, FUND, INFRA, QUEUE, NODE, BLOCKS };
