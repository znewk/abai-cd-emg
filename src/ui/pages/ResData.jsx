// «Пласт и ППД»: производные данные экрана. Источник — asset.js (BLK3, BLOCK_STATE, BAL, FUND, OPPS) и field.js (GEO, P4, pres).
// Новые демо-факты помечены комментарием «В asset.js:» — их нужно перенести в asset.js при интеграции.
import { GEO, WELL, P4, BLOCKS, BLOCK, inBlock, pres } from '../../data/field.js';
import { BAL, BLK3, BLK3_WELLS, BLOCK_STATE, FUND, OPPS } from '../../data/asset.js';

const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const rnd = (s) => hash(s) / 4294967296;
const byNum = (a, b) => Number(a.num) - Number(b.num);
// Распределить целое total пропорционально весам (сумма сходится точно)
function share(total, weights) {
  const sw = weights.reduce((a, b) => a + b, 0) || 1;
  const raw = weights.map((w) => (total * w) / sw);
  const out = raw.map(Math.floor);
  let rest = total - out.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0) { out[i]++; rest--; } });
  return out;
}

// ---------- Объекты разработки ----------
export const OBJECTS = ['Ю-II', 'М-I'];
export const P_TARGET = Object.fromEntries(OBJECTS.map((o) => [o, Object.values(BLOCK_STATE).find((s) => s.obj === o).pT]));
export const BLOCK_OBJ = Object.fromEntries(BLOCKS.map((b) => [b.id, BLOCK_STATE[b.id].obj]));

// ---------- Поле пластового давления ----------
// pres() из field.js, откалиброванное на блочные значения BLOCK_STATE.p (весовая поправка по эллипсам блоков)
const prodIn = (b) => GEO.wells.filter((w) => w.type === 'prod' && inBlock(b, w.x, w.z));
const CAL = BLOCKS.map((b) => { const ws = prodIn(b); return { b, d: BLOCK_STATE[b.id].p - ws.reduce((a, w) => a + pres(w.x, w.z), 0) / ws.length }; });
const D0 = CAL.reduce((a, c) => a + c.d, 0) / CAL.length;
const wOf = (b, x, z) => Math.exp(-1.4 * (((x - b.x) / b.rx) ** 2 + ((z - b.z) / b.rz) ** 2));
export function pField(x, z) {
  let s = 0.04 * D0, sw = 0.04;
  for (const c of CAL) { const w = wOf(c.b, x, z); s += w * c.d; sw += w; }
  return pres(x, z) + s / sw;
}
// Целевое давление в точке: по выбранному объекту или по ближайшим блокам
export function pTargetAt(x, z, obj) {
  if (obj && P_TARGET[obj]) return P_TARGET[obj];
  let s = 0, sw = 0;
  for (const b of BLOCKS) { const w = wOf(b, x, z) + 1e-6; s += w * BLOCK_STATE[b.id].pT; sw += w; }
  return s / sw;
}

// Замеры: 27 датчиков давления (ИСУ) + КВУ блока 3 с датой (BLK3.pMeas)
const sensors = GEO.wells.filter((w) => w.type === 'prod' && w.pressure && w.num !== '2117').sort(byNum).slice(0, FUND.pressure);
const kvuWells = BLK3_WELLS.map((id) => WELL[id]).filter((w) => w && !w.pressure)
  .sort((a, b) => Math.hypot(a.x - P4.block.x, a.z - P4.block.z) - Math.hypot(b.x - P4.block.x, b.z - P4.block.z)).slice(0, BLK3.pMeas.length);
export const MEAS = [
  ...sensors.map((w) => ({ id: w.id, num: w.num, x: w.x, z: w.z, p: +(pField(w.x, w.z) + (rnd(w.num + 'p') - 0.5) * 0.3).toFixed(1), kind: 'sensor', when: '10.12 08:00' })),
  ...kvuWells.map((w, i) => ({ id: w.id, num: w.num, x: w.x, z: w.z, p: BLK3.pMeas[i][1], kind: 'kvu', when: BLK3.pMeas[i][0].replace('КВУ ', '') })),
];
export const measIn = (b) => MEAS.filter((m) => inBlock(b, m.x, m.z));

// ---------- Состояние блоков и ячеек ----------
// Цель компенсации: при Pпл ниже целевого — 110–120 % до восстановления давления, иначе 95–110 %
// В asset.js: коридор компенсации при давлении в норме 95–110 %
export const COMP_NORM = [95, 110];
export const compNorm = (p, pT) => (p < pT - 0.25 ? BLK3.compTarget : COMP_NORM);
const DEAD = 0.25; // МПа, мёртвая зона ΔP (04 §1.6)
export function pLevel(p, pT) { const d = p - pT; return d < -0.75 ? 'dev' : d < -DEAD ? 'attn' : d > 0.75 ? 'attn' : null; }
export function compLevel(c, p, pT) { const [lo, hi] = compNorm(p, pT); if (c >= lo && c <= hi) return null; return p < pT - DEAD ? 'dev' : 'attn'; }
const worst = (...l) => (l.includes('alarm') ? 'alarm' : l.includes('dev') ? 'dev' : l.includes('attn') ? 'attn' : null);

// Накопленная компенсация по ячейкам блока 3 — В asset.js: (по ячейкам в asset.js нет)
const CELL_ACC = { c1: 88, c2: 117, c3: 91 };
const BLOCK_NOTE = {
  blk2: 'Pпл выше целевого при компенсации 118 % · запас закачки для перераспределения в блок 3',
  blk3: `закачка ${BLK3.injNow} м³/сут против ${BLK3.injBefore} до снижения · нефть ${BLK3.oil90[0]} → ${BLK3.oil90[1]} т/сут за 90 сут`,
};
export const BLOCK_ROWS = BLOCKS.map((b) => {
  const s = BLOCK_STATE[b.id];
  const lvC = compLevel(s.compCur, s.p, s.pT), lvP = pLevel(s.p, s.pT);
  const m = measIn(b);
  return {
    id: b.id, kind: 'block', name: b.name, sub: b.sub, obj: s.obj, compCur: s.compCur, compAcc: s.compAcc, p: s.p, pT: s.pT,
    lvC, lvP, level: worst(lvC, lvP), dev: b.id === 'blk3' ? 'd-blk3' : null, donor: !!s.donor, note: BLOCK_NOTE[b.id] || null,
    sensors: m.filter((x) => x.kind === 'sensor').length, kvu: m.filter((x) => x.kind === 'kvu'),
    prods: prodIn(b).length,
  };
});
export const CELL_ROWS = P4.cells.map((c) => {
  const inj = WELL[c.inj];
  const pts = c.prods.map((p) => WELL[p.id]);
  const p = +(pts.reduce((a, w) => a + pField(w.x, w.z), 0) / pts.length).toFixed(1);
  const pT = P_TARGET['Ю-II'];
  const lvC = compLevel(c.comp, p, pT), lvP = pLevel(p, pT);
  return {
    id: c.id, kind: 'cell', blk: 'blk3', name: `Ячейка ${inj.num}`, sub: c.problem, obj: 'Ю-II', inj: inj.num, injId: c.inj,
    compCur: c.comp, compAcc: CELL_ACC[c.id], p, pT, lvC, lvP, level: worst(lvC, lvP) || (c.comp === 0 ? 'dev' : null),
    dev: 'd-blk3', prods: c.prods, measure: c.measure,
  };
});
export const ROW = Object.fromEntries([...BLOCK_ROWS, ...CELL_ROWS].map((r) => [r.id, r]));
export const LEVEL_RANK = { alarm: 0, dev: 1, attn: 2 };
export const rankOf = (r) => LEVEL_RANK[r.level] ?? 3;

// ---------- Нагнетательный фонд (61): в работе 53 · простой 5 · бездействие 3 ----------
const INJ = GEO.wells.filter((w) => w.type === 'inj').sort(byNum);
const blockOf = (w) => BLOCKS.find((b) => inBlock(b, w.x, w.z)) || null;
const nearestBlock = (w) => BLOCKS.map((b) => ({ b, d: ((w.x - b.x) / b.rx) ** 2 + ((w.z - b.z) / b.rz) ** 2 })).sort((a, b) => a.d - b.d)[0].b;
// Нагнетательные блока 3 по объекту Ю-II: три ячейки P4 + 197; 123 и 145 в контуре блока закачивают в М-I.
// В asset.js: состав нагнетательных блока 3 (Ю-II) и закачка 197 = BLK3.injNow − Σ ячеек P4
const B3_INJ = INJ.filter((w) => inBlock(BLOCK.blk3, w.x, w.z));
const B3_CELLS = BLK3.inj.map((c) => c.id);
const B3_EXTRA = B3_INJ.filter((w) => !B3_CELLS.includes(w.id)).sort((a, b) => Math.abs(a.qInj - (BLK3.injNow - BLK3.inj.reduce((s, c) => s + c.from, 0))) - Math.abs(b.qInj - (BLK3.injNow - BLK3.inj.reduce((s, c) => s + c.from, 0))))[0];
const OTHER_OBJ = new Set(B3_INJ.filter((w) => !B3_CELLS.includes(w.id) && w !== B3_EXTRA).map((w) => w.id));
export const objOfInj = (w) => (OTHER_OBJ.has(w.id) ? 'М-I' : BLOCK_OBJ[(blockOf(w) || nearestBlock(w)).id]);
export const B3_KOLM = B3_EXTRA; // кольматация ПЗП по графику Холла

// Остановленные и бездействующие — В asset.js: причины и даты остановки нагнетательных
const fieldStops = INJ.filter((w) => w.status === 'stop' && !B3_CELLS.includes(w.id));
const STOP_TXT = [
  ['порыв водовода ВРП → скважина', '07.12'], ['ожидание ОПЗ: приёмистость ниже 40 м³/сут', '28.11'],
  ['КРС: ремонт эксплуатационной колонны', '02.12'], ['порыв водовода КНС-2 → ВРП-2', '09.12'],
];
const IDLE_TXT = ['с 03.2026: ячейка обводнена, ожидает решения о переводе', 'с 11.2025: нет приёмистости, кандидат в ликвидацию', 'с 06.2026: водовод демонтирован'];
const c2244 = BLK3.inj.find((c) => c.from === 0) || BLK3.inj[2];
const stopW = [WELL[c2244.id], ...fieldStops.slice(0, FUND.injStop - 1)];
const idleCand = [...fieldStops.slice(FUND.injStop - 1)];
for (const w of INJ.filter((x) => x.status !== 'stop' && !B3_INJ.includes(x) && !x.story).sort((a, b) => a.qInj - b.qInj)) { if (idleCand.length >= FUND.injIdle) break; idleCand.push(w); }
const idleW = idleCand.slice(0, FUND.injIdle);
const STATE = {};
stopW.forEach((w, i) => { STATE[w.id] = { st: 'stop', why: i === 0 ? 'КРС: негерметичность пакера' : STOP_TXT[i - 1][0], since: i === 0 ? '19.11' : STOP_TXT[i - 1][1] }; });
idleW.forEach((w, i) => { STATE[w.id] = { st: 'idle', why: 'бездействие ' + IDLE_TXT[i], since: IDLE_TXT[i].slice(2, 9) }; });

// Расходомеры: 45 из 61; лишние отметки field.js снимаются с несюжетных скважин
const flow = new Set(INJ.filter((w) => w.flowmeter).map((w) => w.id));
for (const w of INJ.filter((x) => x.flowmeter && !x.story).sort((a, b) => hash(a.num + 'fm') - hash(b.num + 'fm'))) { if (flow.size <= FUND.injFlowmeter) break; flow.delete(w.id); }

// Закачка факт: ячейки P4 — BLK3.inj.from; 197 — остаток до BLK3.injNow; остальные — BAL.inj.fact − блок 3 пропорционально qInj
const work = INJ.filter((w) => !STATE[w.id]);
const FACT = {};
for (const c of BLK3.inj) FACT[c.id] = c.from;
FACT[B3_EXTRA.id] = BLK3.injNow - BLK3.inj.reduce((a, c) => a + c.from, 0);
const workRest = work.filter((w) => FACT[w.id] == null);
share(BAL.inj.fact - BLK3.injNow, workRest.map((w) => w.qInj)).forEach((v, i) => { FACT[workRest[i].id] = v; });
// План: блок 3 — BLK3.injBefore (560); остановленные — по проекту; прочие — около факта, сумма BAL.inj.plan
// В asset.js: план закачки по скважинам блока 3 (2205 150, 2231 130, 2244 140, 197 140)
const PLAN = {};
const B3_PLAN = { [BLK3.inj[0].id]: 150, [BLK3.inj[1].id]: 130, [c2244.id]: 140 };
PLAN[B3_EXTRA.id] = BLK3.injBefore - Object.values(B3_PLAN).reduce((a, b) => a + b, 0);
Object.assign(PLAN, B3_PLAN);
for (const w of stopW) if (PLAN[w.id] == null) PLAN[w.id] = Math.round(w.qInj * 1.1 / 5) * 5;
for (const w of idleW) PLAN[w.id] = 0;
const planRest = INJ.filter((w) => PLAN[w.id] == null);
share(BAL.inj.plan - Object.values(PLAN).reduce((a, b) => a + b, 0), planRest.map((w) => FACT[w.id] * (1 + (rnd(w.num + 'pl') - 0.45) * 0.12))).forEach((v, i) => { PLAN[planRest[i].id] = v; });

// Давление закачки на устье, МПа (демо): 197 — рост 9,4 → 12,6 с сентября (кольматация)
// В asset.js: давление закачки по скважинам; 197: 9,4 → 12,6 МПа, приёмистость 150 → 113 м³/сут
export const KOLM = { qWas: 150, pWas: 9.4, pNow: 12.6, since: '01.09', slope: 1.8 };
const PWH = {};
for (const w of work) PWH[w.id] = +(10.4 + (rnd(w.num + 'pw') - 0.5) * 2.2).toFixed(1);
PWH[B3_EXTRA.id] = KOLM.pNow;

export const INJ_ROWS = INJ.map((w) => {
  const s = STATE[w.id] || { st: 'work' };
  const b = blockOf(w);
  const vrp = GEO.vrp.find((v) => v.id === w.vrp);
  return {
    id: w.id, num: w.num, w, st: s.st, why: s.why || null, since: s.since || null,
    blk: b?.id || null, blkName: (b || nearestBlock(w)).name, obj: objOfInj(w), vrp: vrp?.name, kns: vrp?.kns,
    plan: PLAN[w.id], fact: s.st === 'work' ? FACT[w.id] : 0, src: flow.has(w.id) ? 'расходомер' : 'расчёт по КНС',
    pwh: s.st === 'work' ? PWH[w.id] : null, b3: B3_CELLS.includes(w.id) || w === B3_EXTRA,
    cell: P4.cells.find((c) => c.inj === w.id)?.id || null, kolm: w === B3_EXTRA,
  };
});
export const INJ_ROW = Object.fromEntries(INJ_ROWS.map((r) => [r.id, r]));
export const INJ_COUNT = { all: INJ_ROWS.length, work: INJ_ROWS.filter((r) => r.st === 'work').length, stop: INJ_ROWS.filter((r) => r.st === 'stop').length, idle: INJ_ROWS.filter((r) => r.st === 'idle').length, flow: flow.size };

// КНС: производительность насосов и давление нагнетания — В asset.js: (в asset.js нет)
export const KNS_SPEC = { kns1: { cap: 6000, p: 13.0 }, kns2: { cap: 4200, p: 12.6 }, kns3: { cap: 4200, p: 12.8 } };
export const KNS_ROWS = GEO.knsAll.map((k) => {
  const rs = INJ_ROWS.filter((r) => r.kns === k.id);
  const plan = rs.reduce((a, r) => a + r.plan, 0), fact = rs.reduce((a, r) => a + r.fact, 0);
  return { id: k.id, name: k.name, vrp: GEO.vrp.filter((v) => v.kns === k.id).map((v) => v.name), n: rs.length, work: rs.filter((r) => r.st === 'work').length, plan, fact, cap: KNS_SPEC[k.id].cap, p: KNS_SPEC[k.id].p, flow: rs.filter((r) => r.src === 'расходомер').length };
});
// Водовод КНС-1 → ВРП-3 (блок 3): запас пропускной способности сверх текущей закачки — В asset.js:
export const LINE_RESERVE = 170;

// ---------- Диагностика: график Холла и характеристика вытеснения блока 3 ----------
const MONTHS26 = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const DAYS = 30.4;
// Помесячные q и p нагнетательных блока 3 (работающих): 197 — кольматация с сентября; 2205, 2231 — стабильно
function injHist(r) {
  const out = [];
  let W = 0, Hs = 0;
  for (let i = 0; i < 12; i++) {
    let q, p;
    if (r.kolm) {
      const k = Math.max(0, i - 7) / 4; // сен…дек
      q = KOLM.qWas + (FACT[r.id] - KOLM.qWas) * k; p = KOLM.pWas + (KOLM.pNow - KOLM.pWas) * k;
    } else {
      q = FACT[r.id] * (1 + (rnd(r.num + 'q' + i) - 0.5) * 0.06); p = PWH[r.id] * (1 + (rnd(r.num + 'h' + i) - 0.5) * 0.03);
    }
    W += (q * DAYS) / 1000; Hs += p * DAYS;
    out.push({ m: MONTHS26[i], q, p, W, H: Hs });
  }
  return out;
}
export const HALL = INJ_ROWS.filter((r) => r.b3 && r.st === 'work').map((r) => ({ id: r.id, num: r.num, kolm: r.kolm, pts: injHist(r) }));
// Наклон Холла (МПа·сут/м³): до сентября и в декабре
export const hallSlope = (h, a, b) => (h.pts[b].H - h.pts[a - 1].H) / ((h.pts[b].W - h.pts[a - 1].W) * 1000);

// Характеристика вытеснения блока 3 (Сазонов: Qн = a + b·ln Qж), 24 мес. Жидкость падает с сентября, обводнённость стабильна.
// В asset.js: накопленная жидкость блока 3 на 01.2025 — 2,05 млн м³; коэффициент b — 512 тыс. т
const SAZ_B = 512, Q0 = 2.05; // тыс. т; млн м³
export const DISP = (() => {
  const out = [];
  let Qc = Q0;
  for (let i = 0; i < 24; i++) {
    const L = i < 20 ? 640 - i * 2 : [596, 575, 553, 532][i - 20]; // м³/сут
    Qc += (L * DAYS) / 1e6;
    const y = 2025 + Math.floor(i / 12);
    out.push({ i, label: `${MONTHS26[i % 12]} ${y}`, Ql: Qc, Qo: SAZ_B * Math.log(Qc) - SAZ_B * Math.log(Q0) + 1210 + (rnd('saz' + i) - 0.5) * 0.8, recent: i >= 20 });
  }
  // тренд по 2025 году (МНК)
  const fit = out.slice(0, 12);
  const xs = fit.map((p) => Math.log(p.Ql)), ys = fit.map((p) => p.Qo);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const b = xs.reduce((a, x, k) => a + (x - mx) * (ys[k] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const a = my - b * mx;
  const dev = Math.max(...out.filter((p) => p.recent).map((p) => Math.abs(p.Qo - (a + b * Math.log(p.Ql))) / p.Qo * 100));
  return { pts: out, a, b, dev };
})();

// ---------- Сценарии закачки блока 3 ----------
// Модель отклика ячеек (P4) откалибрована на варианты Optimize: эффект блока = BLK3.effect.p50 × Σ dQo ячеек / Σ dQo оптимума.
const C1 = BLK3.inj[0], C2 = BLK3.inj[1], C3 = c2244;
export const SC_WELLS = [
  { key: 'q1', id: C1.id, num: C1.num, now: C1.from, opt: C1.to, note: 'недокомпенсация ячейки' },
  { key: 'q2', id: C2.id, num: C2.num, now: C2.from, opt: C2.to, note: 'перекомпенсация ячейки, прорыв воды' },
  { key: 'q3', id: C3.id, num: C3.num, now: C3.from, opt: C3.to, note: 'простой: негерметичность пакера' },
  { key: 'q4', id: B3_EXTRA.id, num: B3_EXTRA.num, now: FACT[B3_EXTRA.id], opt: BLK3.injAfter - C1.to - C2.to - C3.to, note: 'кольматация ПЗП, график Холла' },
];
const d1 = (q) => (q <= C1.to ? (C1.dQo * (q - C1.from)) / (C1.to - C1.from) : C1.dQo + ((q - C1.to) / 55) * 0.5);
const d2 = (q) => (q >= C2.to ? (C2.dQo * (C2.from - q)) / (C2.from - C2.to) : C2.dQo - (C2.to - q) * 0.045);
const d3 = (q) => (C3.dQo * Math.min(q, C3.to)) / C3.to + Math.max(0, q - C3.to) * 0.004;
const d4 = (q, opt) => Math.max(0, q - opt) * 0.03;
const CELL_SUM = C1.dQo + C2.dQo + C3.dQo;
const W_PER_COMP = BLK3.injNow / BLK3.compCur; // м³/сут на 1 % компенсации
// Затраты (млн ₸) и сроки — как в карточке отклонения; ОПЗ 197 — В asset.js:
export const SC_COST = { krs: 12.0, redist: 0.8, opz: 4.5 };
export function scenCalc(q) {
  const opt4 = SC_WELLS[3].opt;
  const Q = q.q1 + q.q2 + q.q3 + q.q4;
  const comp = Q / W_PER_COMP;
  const eff = (BLK3.effect.p50 * (d1(q.q1) + d2(q.q2) + d3(q.q3) + d4(q.q4, opt4))) / CELL_SUM;
  const lo = eff * (BLK3.effect.lo / BLK3.effect.p50), hi = eff * (BLK3.effect.hi / BLK3.effect.p50);
  const p12 = Math.min(BLK3.pInit, BLK3.pRes + (comp - 100) * 0.0083 * 12);
  const krs = q.q3 > 0, opz = q.q4 > opt4, redist = q.q1 !== SC_WELLS[0].now || q.q2 !== SC_WELLS[1].now || q.q4 !== SC_WELLS[3].now;
  const cost = (krs ? SC_COST.krs : 0) + (opz ? SC_COST.opz : 0) + (redist ? SC_COST.redist : 0);
  const days = Math.max(redist ? 1 : 0, krs ? 3 : 0, opz ? 2 : 0);
  const issues = [];
  if (Q - BLK3.injNow > LINE_RESERVE) issues.push(`прирост закачки ${Math.round(Q - BLK3.injNow)} м³/сут выше запаса водовода КНС-1 → ВРП-3 (${LINE_RESERVE})`);
  if (comp > BLK3.compTarget[1] + 0.5) issues.push(`компенсация выше ${BLK3.compTarget[1]} %: риск прорыва воды`);
  const notes = [];
  if (comp < BLK3.compTarget[0] - 0.5) notes.push(`компенсация ниже цели ${BLK3.compTarget[0]}–${BLK3.compTarget[1]} %`);
  if (krs) notes.push(`КРС нагн. скв. ${C3.num}: замена пакера`);
  if (opz) notes.push(`ОПЗ нагн. скв. ${B3_EXTRA.num} до увеличения закачки`);
  return { Q, comp, eff, lo, hi, p12, cost, days, krs, opz, issues, notes, feasible: issues.length === 0 };
}
const qOf = (a) => Object.fromEntries(SC_WELLS.map((w, i) => [w.key, a[i]]));
// Три варианта Optimize (расчёт 09.12) — те же, что в карточке отклонения d-blk3
export const OPT_VARS = [
  { id: 'opt1', n: 1, title: 'Перераспределение закачки', q: qOf([C1.to, C2.to, C3.from, SC_WELLS[3].now]), by: 'Optimize на ГДМ · вариант 1 из 3 · расчёт 09.12' },
  { id: 'opt2', n: 2, title: `Комплекс: КРС ${C3.num} и перераспределение`, q: qOf(SC_WELLS.map((w) => w.opt)), by: BLK3.effect.model, rec: true },
  { id: 'opt3', n: 3, title: `Ввод нагн. скв. ${C3.num} после КРС`, q: qOf([C1.from, C2.from, C3.to, SC_WELLS[3].now]), by: 'Optimize на ГДМ · вариант 3 из 3 · расчёт 09.12' },
];
export const SC_START = OPT_VARS[1].q;

// Прогноз нефти блока 3, т/сут: факт сен–дек 2026, далее помесячно 2027
export const B3_OIL_FACT = [BLK3.oil90[0], 126, 120, BLK3.oil90[1]];
export const B3_BASE_DROP = 1.2; // т/сут в месяц при текущем режиме — В asset.js:

// ---------- Кандидаты в бурение: ЦРНС 2.0 ----------
const drillOpp = OPPS.find((o) => o.id === 'o-drill');
export const CRNS = (() => {
  const X0 = -78, Z0 = -50;
  const rating = (x, z) => {
    let dmin = 99;
    for (const w of GEO.wells) { const d = Math.hypot(w.x - x, w.z - z); if (d < dmin) dmin = d; }
    const inF = (x / 72) ** 2 + (z / 45) ** 2 < 1;
    return inF ? Math.max(0, Math.min(1, ((pField(x, z) - 9.5) / 2.5) * 0.6 + Math.min(1, (dmin - 2) / 6) * 0.5 - 0.1)) : 0;
  };
  const pts = [];
  for (let i = 0; i < 40; i++) for (let j = 0; j < 26; j++) { const x = X0 + (i + 0.5) * 4, z = Z0 + (j + 0.5) * 4; pts.push({ x, z, r: rating(x, z) }); }
  pts.sort((a, b) => b.r - a.r);
  const out = [];
  for (const p of pts) { if (out.length >= 11) break; if (out.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > 12)) out.push(p); }
  // Прирост по трём отобранным точкам: сумма = o-drill (P50 24, диапазон 15–31); остальные — ниже порога отбора
  // В asset.js: прирост по точкам ЦРНС (9,5 / 8,0 / 6,5 т/сут)
  const P50 = [9.5, 8.0, 6.5], LO = [6.0, 5.0, 4.0], HI = [12.3, 10.3, 8.4];
  return {
    src: drillOpp?.src, when: drillOpp?.when, status: drillOpp?.status, total: drillOpp,
    pts: out.map((p, i) => {
      const b = BLOCKS.find((bb) => inBlock(bb, p.x, p.z));
      return { ...p, id: 'crns' + (i + 1), n: i + 1, pick: i < 3, blk: b?.name || 'межблоковая зона', obj: b ? BLOCK_OBJ[b.id] : (p.z > 0 ? 'М-I' : 'Ю-II'), P: pField(p.x, p.z),
        p50: i < 3 ? P50[i] : +(4.6 - (i - 3) * 0.35).toFixed(1), lo: i < 3 ? LO[i] : null, hi: i < 3 ? HI[i] : null };
    }),
  };
})();
