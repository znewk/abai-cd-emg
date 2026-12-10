// Демонстрационная модель месторождения Восточный Молдабек (пилот ЦД ЭМГ).
// Число скважин — из ИИ-карты KMG Digital (ИСУ 371 из 372 добывающих, 61 нагнетательная, 27 датчиков давления,
// расходомеры на 45 из 61 нагнетательной). Расположение, замеры и состояния — демонстрационные.

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const FIELD = {
  name: 'Восточный Молдабек',
  short: 'В. Молдабек',
  ngdu: 'НГДУ «Кайнармунайгаз»',
  dzo: 'АО «Эмбамунайгаз»',
  // габариты блока сцены (условные единицы)
  W: 168, D: 112, H: 46,
  reservoirTop: -27, reservoirBot: -35,
};

// Кровля продуктивного пласта: пологая антиклиналь
export function resTop(x, z) {
  const r = (x / 78) ** 2 + (z / 50) ** 2;
  return FIELD.reservoirTop + 4.2 * (1 - Math.min(r, 1.6)) + 0.8 * Math.sin(x * 0.07) * Math.cos(z * 0.09);
}
export function resBot(x, z) {
  return resTop(x, z) - 6.5 - 0.8 * Math.cos(x * 0.05 + z * 0.04);
}
// Нефтенасыщенность: выше в своде, ниже у нагнетательных рядов
export function soil(x, z) {
  const r = (x / 78) ** 2 + (z / 50) ** 2;
  return Math.max(0.08, Math.min(0.92, 0.85 - 0.55 * r + 0.08 * Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.13)));
}

const R = rng(20261201);
const inField = (x, z) => (x / 74) ** 2 + (z / 46) ** 2 < 1;

function build() {
  // Кандидаты на сетке с шагом ~5.6 и сдвигом рядов
  const pts = [];
  const step = 5.2;
  let row = 0;
  for (let z = -48; z <= 48; z += step * 0.87, row++) {
    for (let x = -78; x <= 78; x += step) {
      const xx = x + (row % 2 ? step / 2 : 0) + (R() - 0.5) * 1.4;
      const zz = z + (R() - 0.5) * 1.4;
      if (inField(xx, zz)) pts.push({ x: xx, z: zz, row, col: Math.round((x + 78) / step) });
    }
  }
  pts.sort((a, b) => ((a.x / 74) ** 2 + (a.z / 46) ** 2) - ((b.x / 74) ** 2 + (b.z / 46) ** 2));
  const chosen = pts.slice(0, 433);
  // Нагнетательные — рядами (законтурное и внутриконтурное заводнение)
  chosen.forEach((p) => { p.score = ((p.row % 4 === 0) && (p.col % 3 === 0) ? 1 : 0) + ((p.x / 74) ** 2 + (p.z / 46) ** 2 > 0.82 ? 0.6 : 0) + R() * 0.3; });
  const byScore = [...chosen].sort((a, b) => b.score - a.score);
  const inj = new Set(byScore.slice(0, 61));

  const wells = [];
  let np = 0, ni = 0;
  chosen.sort((a, b) => a.x - b.x || a.z - b.z);
  chosen.forEach((p, i) => {
    const isInj = inj.has(p);
    const num = String(101 + i);
    const so = soil(p.x, p.z);
    const w = {
      id: 'w' + num, num, x: p.x, z: p.z, type: isInj ? 'inj' : 'prod',
      top: resTop(p.x, p.z), bot: resBot(p.x, p.z),
      isu: !isInj, pressure: false, flowmeter: false,
    };
    if (isInj) {
      ni++;
      w.qInj = Math.round(60 + R() * 140);
      w.status = R() < 0.05 ? 'stop' : 'work';
    } else {
      np++;
      w.gno = R() < 0.78 ? 'ШГН' : 'УЭЦН';
      w.qL = Math.round((w.gno === 'УЭЦН' ? 38 : 9) + R() * (w.gno === 'УЭЦН' ? 40 : 22));
      w.wc = Math.round(100 * Math.min(0.97, 0.98 - so * 0.42 + (R() - 0.5) * 0.08));
      w.qO = +(w.qL * (1 - w.wc / 100) * 0.87).toFixed(1);
      const r = R();
      w.status = r < 0.065 ? 'stop' : r < 0.09 ? 'repair' : 'work';
    }
    wells.push(w);
  });
  // ИСУ: 371 из 372 добывающих; датчики давления — 27; расходомеры — 45 из 61
  const prods = wells.filter((w) => w.type === 'prod');
  prods[R() * prods.length | 0].isu = false;
  const pr = [...prods].sort(() => R() - 0.5);
  pr.slice(0, 27).forEach((w) => { w.pressure = true; });
  const injs = wells.filter((w) => w.type === 'inj');
  [...injs].sort(() => R() - 0.5).slice(0, 45).forEach((w) => { w.flowmeter = true; });

  // Схема сбора по топоплану В. Молдабека: 41 ГЗУ (8–14 отводов), 3 СП, ЦППН «Кенбай» за границей съёмки.
  // ГЗУ — кластеризация добывающих скважин (k-средних, детерминированно); узлы и привязка — демонстрационные.
  const prodW = wells.filter((w) => w.type === 'prod').sort((a, b) => a.x - b.x || a.z - b.z);
  let cen = Array.from({ length: 41 }, (_, i) => { const w = prodW[Math.floor((i + 0.5) * prodW.length / 41)]; return { x: w.x, z: w.z }; });
  const nearest = (w, list) => { let bi = 0, bd = 1e9; list.forEach((c, i) => { const d = (c.x - w.x) ** 2 + (c.z - w.z) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi; };
  for (let it = 0; it < 12; it++) {
    const acc = cen.map(() => ({ x: 0, z: 0, n: 0 }));
    for (const w of prodW) { const i = nearest(w, cen); acc[i].x += w.x; acc[i].z += w.z; acc[i].n++; }
    cen = cen.map((c, i) => (acc[i].n ? { x: acc[i].x / acc[i].n, z: acc[i].z / acc[i].n } : c));
  }
  // Ёмкость ГЗУ — не больше 14 отводов: лишние скважины уходят на соседнюю ГЗУ
  const asg = new Map(prodW.map((w) => [w, nearest(w, cen)]));
  for (let pass = 0; pass < 6; pass++) {
    const cnt = cen.map(() => 0); asg.forEach((i) => cnt[i]++);
    for (const [w, i] of asg) {
      if (cnt[i] <= 14) continue;
      const alt = cen.map((c, j) => ({ j, d: (c.x - w.x) ** 2 + (c.z - w.z) ** 2 })).filter((o) => o.j !== i && cnt[o.j] < 13).sort((a, b) => a.d - b.d)[0];
      if (alt && alt.d < 220) { asg.set(w, alt.j); cnt[i]--; cnt[alt.j]++; }
    }
  }
  const sp = [
    { id: 'sp1', name: 'СП-1', kind: 'sp', x: -46, z: 4 },
    { id: 'sp2', name: 'СП-2', kind: 'sp', x: 4, z: -4 },
    { id: 'sp3', name: 'СП-3', kind: 'sp', x: 50, z: 6 },
  ];
  const order = cen.map((c, i) => ({ c, i })).sort((a, b) => Math.round(a.c.z / 18) - Math.round(b.c.z / 18) || a.c.x - b.c.x);
  // ГЗУ-7 — самая загруженная установка на СП-2 (сюжет: противодавление в коллекторе ГЗУ-7 → СП-2)
  {
    const cnt = cen.map(() => 0); asg.forEach((i) => cnt[i]++);
    const onSp2 = order.map((o, k) => ({ k, o })).filter(({ o }) => nearest(o.c, sp) === 1).sort((a, b) => cnt[b.o.i] - cnt[a.o.i]);
    const k7 = onSp2[0].k;
    [order[6], order[k7]] = [order[k7], order[6]];
  }
  const agzu = order.map((o, k) => ({ id: 'agzu' + (k + 1), name: 'ГЗУ-' + (k + 1), x: o.c.x, z: o.c.z, _i: o.i }));
  const byI = Object.fromEntries(agzu.map((a) => [a._i, a]));
  for (const [w, i] of asg) w.agzu = byI[i].id;
  agzu.forEach((a) => { delete a._i; });
  for (const a of agzu) a.sp = sp[nearest(a, sp)].id;
  const upn = { id: 'upn', name: 'ЦППН «Кенбай»', kind: 'cppn', x: 92, z: 5, ext: true };
  const knsAll = [
    { id: 'kns1', name: 'КНС-1', kind: 'kns', x: -26, z: 16 },
    { id: 'kns2', name: 'КНС-2', kind: 'kns', x: 18, z: -22 },
    { id: 'kns3', name: 'КНС-3', kind: 'kns', x: 40, z: 24 },
  ];
  // ВРП для нагнетательных
  const vrp = [
    { id: 'vrp1', name: 'ВРП-1', x: -44, z: -30 }, { id: 'vrp2', name: 'ВРП-2', x: 44, z: -30 },
    { id: 'vrp3', name: 'ВРП-3', x: -44, z: 32 }, { id: 'vrp4', name: 'ВРП-4', x: 44, z: 32 },
  ];
  for (const v of vrp) v.kns = knsAll[nearest(v, knsAll)].id;
  for (const w of wells) {
    if (w.type !== 'inj') continue;
    let best = null, bd = 1e9;
    for (const a of vrp) { const d = (a.x - w.x) ** 2 + (a.z - w.z) ** 2; if (d < bd) { bd = d; best = a; } }
    w.vrp = best.id;
  }
  // dns и kns оставлены как ссылки для совместимости сцены: центральный СП и КНС-1
  return { wells, agzu, sp, dns: sp[1], kns: knsAll[0], knsAll, upn, vrp, np, ni };
}

export const GEO = build();
export const WELL = Object.fromEntries(GEO.wells.map((w) => [w.id, w]));
export const NODE = Object.fromEntries([...GEO.agzu, ...GEO.sp, ...GEO.knsAll, GEO.upn, ...GEO.vrp].map((n) => [n.id, n]));

// Скважины сюжета: подбираем добывающие скважины с нужными свойствами и закрепляем номера
function pick(pred, prefer) {
  const c = GEO.wells.filter((w) => w.type === 'prod' && !w.story && pred(w));
  c.sort(prefer);
  return c[0];
}
function setNum(w, num, patch) {
  delete WELL[w.id];
  w.num = num; w.id = 'w' + num; w.story = true;
  Object.assign(w, patch);
  WELL[w.id] = w;
  return w;
}
// Герой сценария: УЭЦН недалеко от свода, на АГЗУ-7
const hero = pick((w) => Math.abs(w.x - 30) < 8 && Math.abs(w.z + 17) < 6, (a, b) => Math.abs(a.x - 30) + Math.abs(a.z + 17) - Math.abs(b.x - 30) - Math.abs(b.z + 17));
setNum(hero, '2117', { gno: 'УЭЦН', qL: 52, wc: 86, qO: 6.3, status: 'alarm', pressure: true });
// 1342 — проверка эффекта (оптимизация УЭЦН 18.11); 1088, 1405, 1187, 1219, 2263 — очередь ремонтов;
// 1374 — ПРС-3 на скважине; 1416 — КРС-2; 1305 — нет достоверного замера
setNum(pick((w) => w.x < -20 && w.z > 5, (a, b) => a.x - b.x), '1342', { gno: 'УЭЦН', qL: 41, wc: 88, qO: 4.3, status: 'work' });
setNum(pick((w) => w.x > 35 && w.z > 10, (a, b) => b.z - a.z), '1088', { gno: 'УЭЦН', qL: 30, wc: 84, qO: 4.2, status: 'stop' });
setNum(pick((w) => w.x < -30 && w.z < -15, (a, b) => a.z - b.z), '1405', { gno: 'ШГН', qL: 28, wc: 76, qO: 6.1, status: 'stop' });
setNum(pick((w) => w.x > 5 && w.x < 20 && w.z > 15, (a, b) => a.x - b.x), '1305', { gno: 'ШГН', qL: 18, wc: 83, qO: 2.6, status: 'work' });
setNum(pick((w) => w.x > 0 && w.x < 15 && w.z < -20, (a, b) => a.z - b.z), '1187', { gno: 'ШГН', qL: 16, wc: 80, qO: 2.8, status: 'stop' });
setNum(pick((w) => w.x > -15 && w.x < 0 && w.z > 20, (a, b) => b.z - a.z), '1219', { gno: 'ШГН', qL: 11, wc: 82, qO: 1.7, status: 'stop' });
setNum(pick((w) => w.x > 52 && Math.abs(w.z) < 12, (a, b) => b.x - a.x), '2263', { gno: 'УЭЦН', qL: 44, wc: 80, qO: 7.6, status: 'stop' });
setNum(pick((w) => w.x < -50 && Math.abs(w.z) < 10, (a, b) => a.x - b.x), '1374', { gno: 'ШГН', qL: 30, wc: 74, qO: 6.8, status: 'repair' });
setNum(pick((w) => w.x > 20 && w.x < 40 && w.z > 20, (a, b) => b.z - a.z), '1416', { gno: 'ШГН', qL: 12, wc: 79, qO: 2.2, status: 'repair' });
// Несколько скважин с отклонениями режима для картины мониторинга
let nWarn = 0;
for (const w of GEO.wells) {
  if (w.type === 'prod' && !w.story && w.status === 'work' && nWarn < 11 && (Number(w.num) * 7) % 31 === 3) { w.status = 'warn'; nWarn++; }
}
// Новая горизонтальная скважина в бурении (ЦД скважины)
export const NEW_WELL = { id: 'w4612', num: '4612', type: 'drill', x: 46, z: -18, top: resTop(46, -18), bot: resBot(46, -18), status: 'drill', horiz: { len: 26, az: -0.35 } };
WELL[NEW_WELL.id] = NEW_WELL;

export const HERO = WELL.w2117;

// ---------- Сценарий Р4 «Оптимизация системы ППД»: блок на северо-западе, три ячейки заводнения ----------
const BC = { x: -40, z: 20 };
const injC = GEO.wells.filter((w) => w.type === 'inj' && !w.story && Math.hypot(w.x - BC.x, w.z - BC.z) < 26)
  .sort((a, b) => Math.hypot(a.x - BC.x, a.z - BC.z) - Math.hypot(b.x - BC.x, b.z - BC.z));
const injPick = [];
for (const w of injC) if (injPick.length < 3 && injPick.every((o) => Math.hypot(o.x - w.x, o.z - w.z) > 9)) injPick.push(w);
function setInj(w, num, patch) {
  delete WELL[w.id];
  w.num = num; w.id = 'w' + num; w.story = true; w.flowmeter = true;
  Object.assign(w, patch);
  WELL[w.id] = w;
  return w;
}
const used = new Set();
function around(inj, n) {
  const c = GEO.wells.filter((w) => w.type === 'prod' && !w.story && !used.has(w.id))
    .sort((a, b) => Math.hypot(a.x - inj.x, a.z - inj.z) - Math.hypot(b.x - inj.x, b.z - inj.z)).slice(0, n);
  c.forEach((w) => used.add(w.id));
  return c;
}
// Межскважинные связи (доля влияния нагнетательной на добывающую) — демонстрационные, как результат ABAI УЗ 2.0
const K1 = [0.42, 0.31, 0.18, 0.12, 0.07], K2 = [0.55, 0.22, 0.15, 0.09], K3 = [0.36, 0.28, 0.2, 0.11];
const i1 = setInj(injPick[0], '2205', { qInj: 118, status: 'work' });
const i2 = setInj(injPick[1], '2231', { qInj: 164, status: 'work' });
const i3 = setInj(injPick[2], '2244', { qInj: 0, status: 'stop' });
const p1 = around(i1, 5), p2 = around(i2, 4), p3 = around(i3, 4);
// Обводнённость у скважин ячейки с прорывом воды
p2[0].wc = 97; p2[0].qO = +(p2[0].qL * 0.03 * 0.87).toFixed(1);
export const P4 = {
  block: { name: 'Блок 3 · северо-западный участок', x: BC.x, z: BC.z, r: 24 },
  cells: [
    { id: 'c1', inj: i1.id, title: `Ячейка нагн. скв. ${i1.num}`, problem: 'Недокомпенсация отбора, снижение пластового давления',
      comp: 72, measure: 'Перераспределение закачки: увеличить', from: 118, to: 175, dQo: 4.1, dQw: -40, prods: p1.map((w, k) => ({ id: w.id, k: K1[k] })) },
    { id: 'c2', inj: i2.id, title: `Ячейка нагн. скв. ${i2.num}`, problem: `Перекомпенсация, прорыв воды к скв. ${p2[0].num} (обводнённость 97%)`,
      comp: 138, measure: 'Перераспределение закачки: снизить', from: 164, to: 95, dQo: 1.6, dQw: -230, prods: p2.map((w, k) => ({ id: w.id, k: K2[k] })) },
    { id: 'c3', inj: i3.id, title: `Ячейка нагн. скв. ${i3.num}`, problem: 'Нагнетательная скважина в простое: негерметичность пакера',
      comp: 0, measure: 'Ввод из бездействия после капитального ремонта', from: 0, to: 140, dQo: 2.9, dQw: -60, krs: true, prods: p3.map((w, k) => ({ id: w.id, k: K3[k] })) },
  ],
};

// Блоки (участки) месторождения: центр и полуоси на плане; comp — компенсация отбора закачкой, % (демонстрационная)
export const BLOCKS = [
  { id: 'blk1', name: 'Блок 1', sub: 'западный участок', x: -48, z: -16, rx: 22, rz: 16, comp: 101 },
  { id: 'blk2', name: 'Блок 2', sub: 'центральный участок', x: -6, z: -26, rx: 22, rz: 15, comp: 98 },
  { id: 'blk3', name: 'Блок 3', sub: 'северо-западный участок', x: P4.block.x, z: P4.block.z, rx: 22, rz: 17, alert: true },
  { id: 'blk4', name: 'Блок 4', sub: 'северный участок', x: 6, z: 27, rx: 20, rz: 15, comp: 104 },
  { id: 'blk5', name: 'Блок 5', sub: 'восточный участок', x: 48, z: 2, rx: 22, rz: 24, comp: 97 },
];
export const BLOCK = Object.fromEntries(BLOCKS.map((b) => [b.id, b]));
export const inBlock = (b, x, z) => ((x - b.x) / b.rx) ** 2 + ((z - b.z) / b.rz) ** 2 <= 1;

// Пластовое давление, МПа: снижение в блоке 3; k — доля восстановления после мероприятий (0…1)
export function pres(x, z, k = 0) {
  const base = 12.2 - 1.1 * ((x / 78) ** 2 + (z / 50) ** 2) + 0.25 * Math.sin(x * 0.09) * Math.cos(z * 0.08);
  const d = Math.hypot(x - BC.x, z - BC.z);
  const drop = 3.0 * Math.exp(-(d * d) / (2 * 13 * 13));
  // у ячейки с прорывом — локальный купол давления
  const d2 = Math.hypot(x - i2.x, z - i2.z);
  const dome = 1.4 * Math.exp(-(d2 * d2) / (2 * 5 * 5));
  return base - drop * (1 - 0.75 * k) + dome * (1 - 0.8 * k);
}

export function fieldStats() {
  const p = GEO.wells.filter((w) => w.type === 'prod');
  const work = p.filter((w) => w.status === 'work' || w.status === 'warn' || w.status === 'alarm');
  return {
    prod: p.length, inj: GEO.wells.filter((w) => w.type === 'inj').length,
    work: work.length,
    repair: p.filter((w) => w.status === 'repair').length,
    stop: p.filter((w) => w.status === 'stop').length,
    warn: p.filter((w) => w.status === 'warn' || w.status === 'alarm').length,
    qO: Math.round(work.reduce((s, w) => s + w.qO, 0)),
    qL: Math.round(work.reduce((s, w) => s + w.qL, 0)),
  };
}
