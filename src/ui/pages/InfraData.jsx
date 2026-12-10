// «Наземная инфраструктура»: производные данные. Технологическая ось: скважина → ГЗУ → СП → ЦППН «Кенбай»;
// вода: водозаборные скважины и подтоварная вода → КНС → ВРП → нагнетательные (06a §2.11).
// Источник: asset.js (INFRA, WELLS, BAL, FUND, CAT, AHEAD), field.js (GEO, NODE), закачка — ResData.jsx.
import { GEO, NODE } from '../../data/field.js';
import { BAL, WELLS, INFRA, CAT, FUND, AHEAD } from '../../data/asset.js';
import { INJ_ROWS, KNS_ROWS } from './ResData.jsx';

// ---------- Нефтесбор ----------
// В asset.js: давление на входе СП, коэффициент гидравлики ГЗУ, отводов на ГЗУ, производительность СП
export const P_SP = 0.5; // МПа
const C_GZU = 0.42; // МПа при 400 м³/сут, чистый коллектор
export const GZU_OUT = 14;
export const SP_CAP = { sp1: 5000, sp2: 6000, sp3: 3000 };
const pClean = (q) => P_SP + C_GZU * (q / 400) ** 1.75;
const EV = {
  agzu7: { level: 'dev', dev: 'd-gzu7', short: 'противодавление', text: `противодавление ${String(INFRA.gzu7.p[1]).replace('.', ',')} МПа при норме не выше ${INFRA.gzu7.norm.toFixed(1).replace('.', ',')} · ${INFRA.gzu7.wells} скв., ${String(INFRA.gzu7.rate).replace('.', ',')} т/сут` },
  agzu12: { level: 'alarm', dev: 'd-rupt', short: 'порыв', text: `порыв выкидной линии · ${WELLS.filter((x) => x.cat === 'rupt').length} скв. остановлены с 09.12 06:12` },
};
export const GZU = GEO.agzu.map((a) => {
  const ws = WELLS.filter((x) => x.gzu === a.id);
  const q = ws.reduce((s, x) => s + (x.qL || 0), 0);
  const p0 = pClean(q);
  return {
    id: a.id, kind: 'gzu', name: a.name, sp: a.sp, spName: NODE[a.sp].name, n: ws.length, out: GZU_OUT, q, oil: ws.reduce((s, x) => s + x.fact, 0),
    p: a.id === 'agzu7' ? INFRA.gzu7.p[1] : p0, p0, ev: EV[a.id] || null, wells: ws, x: a.x, z: a.z,
  };
}).sort((a, b) => Number(a.name.slice(4)) - Number(b.name.slice(4)));
export const GZU_BY = Object.fromEntries(GZU.map((g) => [g.id, g]));
export const SP = GEO.sp.map((s) => {
  const gs = GZU.filter((g) => g.sp === s.id);
  const q = gs.reduce((a, g) => a + g.q, 0);
  return { id: s.id, kind: 'sp', name: s.name, gzu: gs.length, n: gs.reduce((a, g) => a + g.n, 0), q, oil: gs.reduce((a, g) => a + g.oil, 0), cap: SP_CAP[s.id], load: q / SP_CAP[s.id], p: P_SP };
});
export const CPPN = {
  id: 'upn', kind: 'cppn', name: INFRA.cppn, q: INFRA.cppnCap.now, cap: INFRA.cppnCap.liquid, load: INFRA.cppnCap.now / INFRA.cppnCap.liquid,
  sales: BAL.sales, fact: BAL.fact, ppr: AHEAD.flatMap((d) => d.items.map((t) => ({ d: d.d, t }))).find((x) => /ЦППН/.test(x.t)),
};
CPPN.level = CPPN.load > 0.9 ? 'dev' : CPPN.load > 0.75 ? 'attn' : null;

// ---------- Вода и ППД ----------
export const WATER = { produced: Math.round(BAL.liquid * BAL.wcVol / 100), wells: INFRA.waterWells };
WATER.intake = BAL.inj.fact - WATER.produced;
export const KNS = KNS_ROWS.map((k) => ({ ...k, kind: 'kns', load: k.fact / k.cap }));
export const VRP = GEO.vrp.map((v) => {
  const rs = INJ_ROWS.filter((r) => r.w.vrp === v.id);
  return { id: v.id, kind: 'vrp', name: v.name, kns: v.kns, knsName: NODE[v.kns].name, n: rs.length, work: rs.filter((r) => r.st === 'work').length, plan: rs.reduce((a, r) => a + r.plan, 0), fact: rs.reduce((a, r) => a + r.fact, 0) };
});
export const INJ_SUM = { all: INJ_ROWS.length, work: INJ_ROWS.filter((r) => r.st === 'work').length, stop: INJ_ROWS.filter((r) => r.st === 'stop').length, idle: INJ_ROWS.filter((r) => r.st === 'idle').length };

export const NODE_BY = Object.fromEntries([...GZU, ...SP, CPPN, ...KNS, ...VRP].map((n) => [n.id, n]));
export const OUT_OF_NORM = GZU.filter((g) => g.ev);

// ---------- Трубопроводы: порывы за 12 мес и план замены ----------
// В asset.js: план замены по участкам (км, срок)
const REPL = {
  'Выкидные линии ГЗУ-10…14': [9.5, 'II кв. 2027'], 'Выкидные линии ГЗУ-1…9': [4.0, 'III кв. 2027'], 'Выкидные линии ГЗУ-15…41': [6.0, '2027'],
  'Коллекторы ГЗУ → СП': [0, 'диагностика (толщинометрия) 2027'], 'Водоводы КНС-1': [5.2, 'II кв. 2027'], 'Водоводы КНС-2, КНС-3': [2.0, '2028'],
};
export const PIPES = INFRA.ruptures12m.map((r, i) => ({ id: 'p' + i, ...r, rate: r.n / r.km, repl: REPL[r.area]?.[0] ?? 0, when: REPL[r.area]?.[1] || '—', water: /Водовод/.test(r.area) }));
export const PIPE_TOTAL = { n: PIPES.reduce((a, p) => a + p.n, 0), km: PIPES.reduce((a, p) => a + p.km, 0) };
PIPE_TOTAL.rate = PIPE_TOTAL.n / PIPE_TOTAL.km;
for (const p of PIPES) p.level = p.rate >= PIPE_TOTAL.rate * 1.5 ? 'attn' : null;

// ---------- Энергетика ----------
// В asset.js: даты отключений фидера 12 за 30 сут; норма удельного расхода на закачку 6,6 кВт·ч/м³
export const F12_OUT = [['14.11', '03:40–09:10'], ['22.11', '18:05–23:30'], ['01.12', '11:15–15:00'], ['09.12', '14:20–20:50']];
export const KWH_INJ_NORM = 6.6;
export const FEEDERS = INFRA.feeders.map((f) => ({ ...f, dev: f.id === 'f12' ? 'd-f12' : null, level: f.out30 >= 3 ? 'dev' : null, stopped: f.id === 'f12' ? CAT.energy.n : null }));
export const FEEDER_BY = Object.fromEntries(FEEDERS.map((f) => [f.id, f]));
export const F7_AHEAD = AHEAD.flatMap((d) => d.items.map((t) => ({ d: d.d, t }))).find((x) => /Фидер 7/.test(x.t));
export const FEEDERS_TOTAL = 14; // фидеров 6 кВ на месторождении (asset.js: распределение скважин по 14 фидерам)

// ---------- Расчёт нефтесбора: ГЗУ-7 → СП-2 ----------
const G7 = GZU_BY.agzu7;
const nb = GZU.filter((g) => g.sp === G7.sp && g.id !== G7.id).sort((a, b) => Math.hypot(a.x - G7.x, a.z - G7.z) - Math.hypot(b.x - G7.x, b.z - G7.z))[0];
export const NEIGHBOR = nb;
const MOVE_ORDER = [...G7.wells].sort((a, b) => Math.hypot(a.w.x - nb.x, a.w.z - nb.z) - Math.hypot(b.w.x - nb.x, b.w.z - nb.z));
const LOSS_PER_MPA_WELL = INFRA.gzu7.rate / ((INFRA.gzu7.p[1] - G7.p0) * G7.n); // т/сут на 1 МПа на скважину
// Затраты вариантов — как в карточке отклонения d-gzu7 (промывка 1,2; скребкование 0,9 млн ₸); переобвязка — В asset.js: 0,35 млн ₸ на скважину
export const GZU_COST = { wash: 1.2, scrape: 0.9, movePerWell: 0.35 };
export const GZU7 = { ...G7, pNow: INFRA.gzu7.p[1], pWas: INFRA.gzu7.p[0], norm: INFRA.gzu7.norm, rate: INFRA.gzu7.rate, weeks: INFRA.gzu7.weeks };
export function moveCalc(n) {
  const mv = MOVE_ORDER.slice(0, n);
  const qm = mv.reduce((a, x) => a + x.qL, 0);
  const q7 = G7.q - qm, q4 = nb.q + qm;
  const p7 = P_SP + (GZU7.pNow - P_SP) * (q7 / G7.q) ** 1.75; // отложения остаются
  const p4 = P_SP + (nb.p - P_SP) * (q4 / nb.q) ** 1.75;
  const p7c = pClean(q7);
  const loss7 = LOSS_PER_MPA_WELL * Math.max(0, p7 - p7c) * (G7.n - n);
  const loss4 = LOSS_PER_MPA_WELL * Math.max(0, p4 - nb.p) * (nb.n + n);
  const eff = Math.max(0, GZU7.rate - loss7 - loss4);
  const free = GZU_OUT - nb.n;
  const issues = [];
  if (n > free) issues.push(`на ${nb.name} свободно отводов: ${free}`);
  if (p4 > GZU7.norm) issues.push(`противодавление на ${nb.name} ${p4.toFixed(2).replace('.', ',')} МПа выше нормы`);
  return { n, wells: mv, qm, p7, p4, eff, loss7, loss4, free, cost: n * GZU_COST.movePerWell, days: Math.ceil(1 + n * 0.5), issues, feasible: !issues.length };
}
// Промывка и скребкование: давление после мероприятия
export const WASH = { p: G7.p0, eff: CAT.sbor.t };
export const SCRAPE = { p: GZU7.pNow - 0.8 * (GZU7.pNow - G7.p0), eff: +(CAT.sbor.t * 0.8).toFixed(1) };
// Давление в коллекторе ГЗУ-7 за 21 сут (1,0 → 1,6 МПа; +0,2 за последние 7 сут)
export const G7_TREND = Array.from({ length: 21 }, (_, i) => {
  const d = new Date(2026, 10, 19 + i);
  return { x: d.getTime(), y: i === 20 ? GZU7.pNow : i === 0 ? GZU7.pWas : +(GZU7.pWas + (i / 20) * (GZU7.pNow - GZU7.pWas) + Math.sin(i * 1.7) * 0.02).toFixed(2) };
});
export const FUND_INFO = { prod: FUND.prod, work: FUND.work };
