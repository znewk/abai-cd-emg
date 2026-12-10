// Логика отклонений для экранов «Отклонения», «Карточка отклонения», «Задачи» (исполнитель DEV).
// Кто действует на стадии, какие кнопки у роли, формы действий (openAction), связь с работами C1/C2,
// предметные данные кейсов: гипотезы, варианты решения, сроки проверки эффекта.
import { st, mutate, role, toast, setRole } from '../../state.js';
import { go } from '../../router.js';
import { DEV, DEVS, BLK3, BLK3_WELLS, QUEUE, QUEUE_SUM, CREW_FREE, INFRA, OPPS, WS, CAT, mln, STAGE, DQ } from '../../data/asset.js';
import { devView, devAct, openDevs, byExpected } from '../dev/devkit.jsx';
import { openAction } from '../dev/ActionDrawer.jsx';
import { WORKS, workState, runAct, takeSignal } from '../../data/works.js';
import { formFor } from '../forms.jsx';
import { linkOfAct } from '../Work.jsx';
import { ROLES } from '../../data/catalog.js';
import { fmt } from '../viz.jsx';
import { NODE, WELL } from '../../data/field.js';

export const ROLE_NAME = (r) => ROLES[r]?.name || r;
// Термины 06a §2.13 для названий объектов из прежней модели процессов
export const term = (x) => String(x || '').replace(/АГЗУ/g, 'ГЗУ').replace(/ДНС-1/g, 'СП-2').replace(/мехфонд/g, 'механизированный фонд');
const ORGS = ['ЦИО ЭМГ', 'Департаменты ЭМГ', 'Служба энергетики ЭМГ', 'НГДУ «Кайнармунайгаз»'];
export const ownerRole = (owner = '') => (/ЦИО/.test(owner) ? 'cio' : /НГДУ|ЦДНГ/.test(owner) ? 'ngdu' : /Департамент|энергетик/i.test(owner) ? 'dzo' : 'cio');
const orgRole = (name) => ownerRole(name);

// ---------- Работы C1/C2: выполнение шага регламента из карточки отклонения ----------
function specArgs(run, node, s, vals) {
  const f0 = formFor({ run, node, s, v: vals || {} });
  const v = vals || f0.init || {};
  const f = vals ? f0 : formFor({ run, node, s, v });
  const a = (f.actions || [])[0] || {};
  return { decision: a.decision ? a.decision(v) : undefined, choices: a.choices ? a.choices(v) : undefined, data: a.data ? a.data(v) : undefined, dur: a.dur };
}
// Запустить работу по сигналу (если ещё не начата) и выполнить поручение aid
export function workStep(d, aid, vals) {
  const me = role.value;
  mutate((s) => {
    const ws = workState(s, d.work);
    if (!ws.exists) takeSignal(s, d.signal);
    runAct(s, d.work, aid, { role: me, firstVals: vals, specOf: specArgs });
  });
  const ws = workState(st.value, d.work);
  return ws;
}

// ---------- Задания исполнения (по решениям, не связанным с работами C1/C2) ----------
const SEED_TASKS = {
  'd-rupt': [{ id: 't1', title: 'Замена участка выкидной линии ГЗУ-12 (120 м), запуск 3 скв.', role: 'ngdu', who: 'НГДУ «Кайнармунайгаз»', due: 'сегодня 16:00', from: 'НГДУ «Кайнармунайгаз»', done: false }],
};
export const tasksOf = (v) => v.data.tasks || SEED_TASKS[v.id] || [];
export const openTasks = (v) => tasksOf(v).filter((t) => !t.done);

// ---------- Кто действует сейчас ----------
export function actorsOf(v) {
  if (!v || v.stage === 'closed' || v.outcome === 'merged' || v.outcome === 'noaction' || v.outcome === 'postponed') return [];
  const out = new Set(openTasks(v).map((t) => t.role));
  if (v.ws?.exists) {
    for (const a of v.ws.ready) out.add(a.role);
    if (v.work === 'C2' && v.stage === 'decision' && !v.data.choice) out.add('cio');
    return [...out];
  }
  if (v.data.approval?.status === 'pending') { out.add('dzo'); return [...out]; }
  if (v.stage !== 'exec' || !out.size) out.add(ownerRole(v.owner));
  return [...out];
}
export const canAct = (v, me = role.value) => me !== 'kmg' && me !== 'contractor' && actorsOf(v).includes(me);

// Текст вместо кнопки (права, 06b §6.2)
export function waitText(v, me = role.value) {
  if (v.stage === 'closed') return null;
  if (v.outcome === 'postponed') return v.sub ? `Отложено: ${v.sub.replace(/^отложено\s*/, '')}` : 'Отложено';
  if (me === 'kmg') return `Только чтение · решение принимает ${v.owner}`;
  if (v.data.approval?.status === 'pending' && !v.ws?.exists) return `На согласовании · Департаменты ЭМГ · до ${v.data.approval.due}`;
  const acts = actorsOf(v);
  if (v.ws?.exists && acts.length) return `Ожидает: ${acts.map(ROLE_NAME).join(', ')}`;
  if (v.stage === 'exec' && openTasks(v).length) return `Выполняет ${openTasks(v)[0].who} · до ${openTasks(v)[0].due}`;
  return `Решение принимает ${v.owner}`;
}

// ---------- Отмена последнего действия (тост 10 с) ----------
function withUndo(id, patch, logText, toastTitle, toastText) {
  const prev = JSON.stringify((st.value.devs || {})[id] || null);
  devAct(id, patch, logText);
  toast({ role: role.value, title: toastTitle, text: toastText, actionLabel: 'Отменить', ms: 10000,
    action: () => mutate((s) => { s.devs = s.devs || {}; const p = JSON.parse(prev); if (p) s.devs[id] = p; else delete s.devs[id]; }) });
}

// ---------- Предметные данные кейсов ----------
// Гипотезы причины: за / против / оценка. Для 2117 — четыре гипотезы 06a §2.9.
export const HYP = {
  'd-blk3': [
    { id: 'h1', h: 'Недокомпенсация закачки: нагн. скв. 2244 в простое (негерметичность пакера), недозакачка в ячейке 2205', pro: `компенсация текущая ${BLK3.compCur} %, накопленная ${BLK3.compAcc} % при цели ${BLK3.compTarget[0]}–${BLK3.compTarget[1]} %; Pпл ${fmt(BLK3.pRes, 1)} МПа против цели ${fmt(BLK3.pTarget, 1)}; закачка ${BLK3.injNow} м³/сут против ${BLK3.injBefore} до снижения`, con: '—', est: 'подтверждается' },
    { id: 'h2', h: 'Прорыв воды по пропластку в ячейке 2231', pro: 'перекомпенсация ячейки 2231 (138 %), обводнённость одной добывающей 97 %', con: 'обводнённость блока стабильна; жидкость падает вместе с нефтью', est: 'локально, не объясняет падение блока' },
    { id: 'h3', h: 'Ухудшение ПЗП добывающих скважин', pro: '—', con: `падение равномерное по ${BLK3.prods} скв., около ${fmt(BLK3.perWell, 1)} т/сут на скважину`, est: 'исключена' },
    { id: 'h4', h: 'Износ или неоптимальный режим ГНО', pro: '—', con: 'ток и подача насосов в рабочей зоне; Pприём снижается вместе с Pпл', est: 'исключена' },
  ],
  'd-2117': [
    { id: 'h1', h: 'Износ рабочих органов УЭЦН', pro: 'подача −40 % за 14 сут, ток снижается; наработка 418 сут при МРП аналогов P50 360', con: '—', est: 'наиболее вероятна' },
    { id: 'h2', h: 'Негерметичность НКТ', pro: 'подача падает при растущем Pприём (3,1 → 3,9 МПа); на старом фонде встречается часто', con: 'ток снижается умеренно', est: 'проверить опрессовкой без подъёма' },
    { id: 'h3', h: 'Засорение приёма (мехпримеси, соли)', pro: 'снижение подачи', con: 'при засорении ток растёт, здесь снижается', est: 'маловероятна' },
    { id: 'h4', h: 'Газ на приёме насоса', pro: '—', con: 'Pприём растёт — газосодержание на приёме снижается', est: 'маловероятна' },
  ],
  'd-gno': [
    { id: 'h1', h: 'Работа насосов вне рабочей зоны', pro: 'ПГНО: 8 скв. левее рабочей зоны по подаче', con: '—', est: 'подтверждается' },
    { id: 'h2', h: 'Износ ГНО', pro: '4 скв.: снижение подачи при стабильном Pприём', con: '—', est: 'вероятна' },
    { id: 'h3', h: 'Неоптимальная частота ЧРП', pro: '2 скв.: частота ниже расчётной', con: '—', est: 'вероятна' },
  ],
  'd-f12': [
    { id: 'h1', h: 'Износ изоляторов ВЛ-6 кВ, фидер 12', pro: '4 отключения за 30 сут, 23 за 365 сут; отключения в сырую погоду', con: '—', est: 'вероятна' },
    { id: 'h2', h: 'Нет АВР на ТП фидера 12', pro: 'простой до перезапуска 6,5 ч', con: 'не объясняет частоту отключений', est: 'усиливает последствия' },
  ],
  'd-1305': [
    { id: 'h1', h: 'Нет подачи на замерную линию ГЗУ (отказ переключателя)', pro: 'ИСУ: насос работает, ток в норме', con: '—', est: 'вероятна' },
    { id: 'h2', h: 'Скважина фактически не подаёт продукцию', pro: 'ГЗУ: нет подачи 9 сут', con: 'ток и загрузка ПЭД в норме', est: 'маловероятна' },
  ],
};
export const DROP_HYP = { 'd-2117': 'Падение притока исключено: Pприём растёт (при падении притока Pприём снижался бы).' };
export const hypsOf = (v) => HYP[v.id] || [{ id: 'h1', h: v.cause, pro: 'по правилу срабатывания', con: '—', est: 'вероятна' }];

// Варианты решения. eff — т/сут; cost — млн ₸.
// В asset.js: затраты вариантов (млн ₸) — демонстрационные параметры, в asset.js их нет.
const COST = { blk3krs: 12.0, blk3redist: 0.8, f12rev: 46, f12avr: 18, gzuWash: 1.2, gzuScrape: 0.9, n2117hp: 0, n2117test: 0.2, n2117rep: 9.0 };
const P4C = BLK3.inj; // ячейки блока 3: 2205 (недозакачка), 2231 (перекомпенсация), 2244 (простой, КРС)
const cellDQ = P4C.reduce((a, c) => a + c.dQo, 0);
const shareOf = (ids) => P4C.filter((c) => ids.includes(c.cell)).reduce((a, c) => a + c.dQo, 0) / cellDQ;
const c2244 = P4C.find((c) => c.problem && /простое/.test(c.problem)) || P4C[2];
const c2205 = P4C[0], c2231 = P4C[1];
const effBlk = (ids) => +(BLK3.effect.p50 * shareOf(ids)).toFixed(1);
const qOpz = OPPS.find((o) => o.id === 'o-opz'), qPgno = OPPS.find((o) => o.id === 'o-pgno');
export const VARS = {
  'd-blk3': [
    { id: 'v1', title: `Ввод нагн. скв. ${c2244.num} после КРС`, what: `замена пакера; закачка ${c2244.from} → ${c2244.to} м³/сут`, eff: effBlk([c2244.cell]), cost: COST.blk3krs, term: 'КРС 3 сут · реакция 1–3 мес', risk: 'окно бригады КРС через 2 сут', by: 'Optimize на ГДМ · вариант 3 из 3 · расчёт 09.12', feas: 'бригада КРС-4 (резерв) · пакер на складе', who: 'Департаменты ЭМГ', due: '16.12', approval: true, cells: [c2244.cell], var: 'custom' },
    { id: 'v2', title: 'Перераспределение закачки', what: `${c2205.num}: ${c2205.from} → ${c2205.to} м³/сут; ${c2231.num}: ${c2231.from} → ${c2231.to} м³/сут`, eff: effBlk([c2205.cell, c2231.cell]), cost: COST.blk3redist, term: 'наряды 1 сут · реакция 1–3 мес', risk: 'прорыв воды по пропластку, контроль компенсации', by: 'Optimize на ГДМ · вариант 1 из 3 · расчёт 09.12', feas: 'режимные наряды НГДУ · запас КНС-1', who: 'НГДУ «Кайнармунайгаз»', due: '11.12', approval: true, cells: [c2205.cell, c2231.cell], var: 'e388' },
    { id: 'v3', title: 'Комплекс: КРС 2244 и перераспределение', what: `закачка ${BLK3.injNow} → ${BLK3.injAfter} м³/сут (115 %)`, eff: BLK3.effect.p50, effLo: BLK3.effect.lo, effHi: BLK3.effect.hi, cost: COST.blk3krs + COST.blk3redist, term: `эффект через ${BLK3.effect.after}`, risk: 'прорыв воды по пропластку в ячейке 2231', by: BLK3.effect.model, feas: 'бригада КРС-4 · режимные наряды НГДУ', who: 'Департаменты ЭМГ', due: '16.12', approval: true, rec: true, cells: P4C.map((c) => c.cell), var: 'e417' },
  ],
  'd-2117': [
    { id: 'v1', title: 'Поднять частоту ЧРП 50 → 53 Гц', what: 'дистанционно через ИСУ', eff: 1.0, cost: COST.n2117hp, term: 'сразу', risk: 'перегрев ПЭД — контроль Tдвиг', by: 'ПГНО · рабочая точка · расчёт 10.12', feas: 'ЦДНГ, без выезда', who: 'НГДУ «Кайнармунайгаз»', due: '10.12 14:00' },
    { id: 'v2', title: 'Опрессовка НКТ', what: 'проверка гипотезы «негерметичность НКТ» без подъёма насоса', eff: null, effText: 'диагностика', cost: COST.n2117test, term: '1 сут', risk: '—', by: 'регламент ЦДНГ', feas: 'выезд ЦДНГ, агрегат ЦА-320', who: 'НГДУ «Кайнармунайгаз»', due: '11.12' },
    { id: 'v3', title: 'Плановая замена УЭЦН', what: 'в очереди ПРС после скв. 2263, дизайн ПГНО: ремонт 3 сут (−18,6 т) против отказа: ожидание 3 + ремонт 3 сут (−37 т)', eff: 2.4, effText: 'восстановление 2,4', cost: COST.n2117rep, term: '3 сут ремонта', risk: 'ожидание бригады ПРС', by: 'ПГНО · медиана по 38 аналогам, МРП 300–450 сут · расчёт 10.12', feas: 'бригада ПРС-5 с 11.12 · УЭЦН на складе', who: 'Департаменты ЭМГ', due: '14.12' },
    { id: 'v4', title: 'Комплекс: 1 и 2 сегодня, 3 — в очередь ПРС', what: 'частота ЧРП и опрессовка сегодня; замена — после скв. 2263', eff: 1.0, effText: '+1,0 сразу, затем восстановление 2,4', cost: COST.n2117hp + COST.n2117test + COST.n2117rep, term: 'сразу · замена 3 сут', risk: 'перегрев ПЭД до замены', by: 'ПГНО · расчёт 10.12', feas: 'ЦДНГ сегодня · ПРС-5 с 11.12', who: 'НГДУ «Кайнармунайгаз»', due: '11.12', rec: true },
  ],
  'd-queue': [
    { id: 'v1', title: 'Изменить очередь ремонтов: по потерям', what: `скв. 1088 исключена до поставки установки 12.12`, eff: null, effText: `экономия ${fmt(QUEUE_SUM.saving, 1)} т`, saveT: QUEUE_SUM.saving, cost: 0, term: `с ${CREW_FREE[0].l}`, risk: '—', by: 'Расчёт очереди по ожидаемым потерям · 10.12', feas: `бригады ПРС: ${CREW_FREE.map((c) => c.crew).join(', ')}`, who: 'ЦИО ЭМГ', due: 'сегодня 12:00', rec: true },
    { id: 'v2', title: 'Оставить порядок по дате заявки', what: 'первой ремонтируется скв. 1219 (1,7 т/сут)', eff: null, effText: `потери ${fmt(QUEUE_SUM.byDate, 1)} т до начала ремонтов`, cost: 0, term: '—', risk: 'потери выше на ' + fmt(QUEUE_SUM.saving, 1) + ' т', by: 'Расчёт очереди по ожидаемым потерям · 10.12', feas: 'без изменений', who: 'ЦИО ЭМГ', due: 'сегодня 12:00' },
  ],
  'd-gzu7': [
    { id: 'v1', title: 'Промывка коллектора горячей нефтью', what: INFRA.gzu7.name, eff: CAT.sbor.t, cost: COST.gzuWash, term: '2 сут', risk: 'остановка ГЗУ-7 на 6 ч', by: 'Расчёт нефтесбора · расчёт 09.12', feas: 'агрегат АДПМ, бригада НГДУ', who: 'НГДУ «Кайнармунайгаз»', due: '13.12', rec: true },
    { id: 'v2', title: 'Скребкование коллектора', what: INFRA.gzu7.name, eff: +(CAT.sbor.t * 0.8).toFixed(1), cost: COST.gzuScrape, term: '2 сут', risk: 'нет камеры пуска на СП-2', by: 'Расчёт нефтесбора · расчёт 09.12', feas: 'требует монтажа камеры, 5 сут', who: 'НГДУ «Кайнармунайгаз»', due: '16.12' },
  ],
  'd-pzp': [
    { id: 'v1', title: `ОПЗ и промывки ${CAT.pzp.n} скв.`, what: 'по графику декабрь–январь', eff: qOpz.p50, effLo: qOpz.lo, effHi: qOpz.hi, cost: qOpz.cost, term: 'по графику КРС', risk: 'занятость бригад КРС', by: qOpz.src, feas: 'бригады КРС-1…3', who: 'Департаменты ЭМГ', due: '20.12', rec: true, approval: true },
    { id: 'v2', title: 'Промывки горячей нефтью 5 скв. с наибольшим падением', what: 'без кислотной обработки, силами НГДУ', eff: +(qOpz.p50 * 0.35).toFixed(1), cost: +(qOpz.cost * 0.1).toFixed(1), term: '5 сут', risk: 'эффект короче 3 мес', by: qOpz.src, feas: 'агрегат АДПМ, бригада НГДУ', who: 'НГДУ «Кайнармунайгаз»', due: '15.12' },
  ],
  'd-gno': [
    { id: 'v1', title: 'Оптимизация ГНО 6 скв. по дизайнам ПГНО', what: 'в очереди ПРС', eff: qPgno.p50, effLo: qPgno.lo, effHi: qPgno.hi, cost: qPgno.cost, term: qPgno.when, risk: 'очередь ПРС', by: qPgno.src, feas: 'установки на складе: 4 из 6', who: 'Департаменты ЭМГ', due: '24.12', rec: true, approval: true },
    { id: 'v2', title: 'Смена частоты ЧРП на 8 скв.', what: 'режимом, без ремонта', eff: 3.1, cost: 0, term: 'сразу', risk: 'контроль загрузки ПЭД', by: 'ПГНО · рабочие точки · расчёт 08.12', feas: 'ЦДНГ, дистанционно', who: 'НГДУ «Кайнармунайгаз»', due: '11.12' },
  ],
  'd-f12': [
    { id: 'v1', title: 'Ревизия ВЛ-6 кВ и замена изоляторов', what: 'программа надёжности фидера 12', eff: null, effText: 'до 41 т за 30 сут', cost: COST.f12rev, term: '45 сут', risk: 'плановые отключения при ревизии', by: 'Служба энергетики · журнал отключений', feas: 'подрядчик по ВЛ, январь', who: 'Служба энергетики ЭМГ', due: '25.01', approval: true, rec: true },
    { id: 'v2', title: 'АВР на ТП фидера 12', what: 'сокращает простой после отключения', eff: null, effText: 'простой 6,5 → 0,5 ч', cost: COST.f12avr, term: '20 сут', risk: '—', by: 'Служба энергетики · журнал отключений', feas: 'оборудование под заказ', who: 'Служба энергетики ЭМГ', due: '30.12', approval: true },
  ],
};
// Нормализация вариантов, добавленных экранами «Пласт и ППД» и «Инфраструктура» (devView(...).data.variants)
const num = (x) => (x == null || x === '' || Number.isNaN(+x) ? null : +x);
export function variantsOf(v) {
  const base = VARS[v.id] || [];
  const ext = (v.data.variants || []).map((x, i) => ({
    id: x.id || 'x' + i, title: x.title || x.name || x.label || `Вариант ${base.length + i + 1}`, what: x.what || x.desc || x.note || '',
    eff: num(x.eff ?? x.effect ?? x.dQo ?? x.dq), effText: x.effText, effLo: num(x.effLo ?? x.lo), effHi: num(x.effHi ?? x.hi),
    cost: num(x.cost ?? x.capex), term: x.term || (x.days ? `${x.days} сут` : x.when) || '—', risk: x.risk || '—',
    by: x.by || x.model || x.src || '—', feas: x.feas || x.crew || '—', who: x.who || x.executor || v.owner, due: x.due || v.due,
    rec: !!(x.rec || x.recommended || x.best), approval: !!x.approval, ext: true, from: x.from || x.source,
  }));
  return [...base, ...ext];
}
export const recVariant = (v) => { const vs = variantsOf(v); return vs.find((x) => x.rec) || vs[0]; };

// Сроки проверки эффекта по типу мероприятия (06a §4, 07 §6)
export const EFF_TYPE = {
  'd-blk3': ['ППД', 'проверка 30, 90 и 180 сут', 30],
  'd-2117': ['режим и ПРС', 'режим — 3–7 сут; замена — запуск и ВНР', 7],
  'd-queue': ['ПРС', 'запуск и ВНР', 5],
  'd-gno': ['режим', '3–7 сут', 7],
  'd-pzp': ['ГТМ', '3, 6 и 12 мес', 90],
  'd-gzu7': ['режим', '3–7 сут', 7],
  'd-f12': ['программа надёжности', 'отключения за 30 сут', 30],
  'd-rupt': ['ремонт линии', 'запуск 3 скв.', 1],
  'd-1305': ['замер', 'сверка замера ГЗУ с ИСУ', 1],
  'd-1342': ['ГТМ: оптимизация ГНО', '21 сут, затем 3, 6 и 12 мес', 21],
  'd-grp': ['ГТМ', '3, 6 и 12 мес', 90],
};
const addDays = (dd, n) => { const [d, m] = dd.split('.').map(Number); const t = new Date(2026, m - 1, d + n); return `${String(t.getDate()).padStart(2, '0')}.${String(t.getMonth() + 1).padStart(2, '0')}`; };
export const checkDate = (v) => addDays('10.12', (EFF_TYPE[v.id] || [, , 7])[2]);

// Пройденные стадии (до 10.12): строка-итог. В asset.js: история кейсов до показа.
export const PAST = {
  'd-blk3': { new: 'Создано 08.12 06:00 по правилу компенсации · принято: ЦИО ЭМГ' },
  'd-pzp': { new: 'Создано 19.11 по замерам ГЗУ · принято: ЦИО ЭМГ', cause: 'Причина подтверждена 09.12 · ЦИО ЭМГ · снижение продуктивности: АСПО, соли, мехпримеси' },
  'd-gno': { new: 'Создано 26.11 по телеметрии ИСУ · принято: ЦИО ЭМГ' },
  'd-queue': { new: 'Создано 04.12 по заявке ПРС скв. 1219 · принято: ЦИО ЭМГ', cause: 'Причина подтверждена ЦИТС · нет свободной бригады (4 скв.), нет установки (скв. 1088)' },
  'd-gzu7': { new: 'Создано 19.11 по давлению на ГЗУ-7 · принято: ЦИО ЭМГ', cause: 'Причина подтверждена 08.12 · ЦИО ЭМГ · АСПО в коллекторе ГЗУ-7 → СП-2' },
  'd-grp': { new: 'Создано 01.12 по графику ГТМ', cause: 'Причина: флот ГРП занят на другом месторождении · Департаменты ЭМГ' },
  'd-rupt': { new: 'Создано 09.12 06:12 по ИСУ: остановлены 3 скв.', cause: 'Причина: коррозия выкидной линии · ЦДНГ · 09.12 07:05', decision: 'Решение: замена участка выкидной линии 120 м · НГДУ · 09.12 08:30' },
  'd-2117': { new: 'Создано 26.11 по телеметрии ИСУ · принято: ЦИО ЭМГ' },
  'd-1342': { new: 'Создано 12.11 по снижению дебита · принято: ЦИО ЭМГ', cause: 'Причина: насос работает левее рабочей зоны · ЦИО ЭМГ · 14.11', decision: 'Решение: смена УЭЦН на больший типоразмер по дизайну ПГНО · ЦИО ЭМГ · 15.11', exec: 'ПРС выполнен 18.11 · ПРС-2 · запуск 18.11 16:00' },
};
// Время на текущей стадии, ч (на 10.12 08:38). В asset.js: для режима «Сроки по стадиям».
export const STAGE_H = { 'd-blk3': 50.6, 'd-pzp': 23.6, 'd-gno': 17.4, 'd-queue': 21.2, 'd-f12': 2.6, 'd-gzu7': 36.6, 'd-rupt': 26.4, 'd-2117': 14.3, 'd-1305': 1.5, 'd-1342': 504, 'd-grp': 216 };
// Нормативы стадий, ч (06b §3.3): оперативный контур; ППД; системный кейс (программа надёжности)
export const NORM_H = {
  oper: { new: 2, cause: 24, decision: 24, decisionAgr: 72 },
  ppd: { new: 2, cause: 168, decision: 336, decisionAgr: 336 },
  system: { new: 24, cause: 72, decision: 168, decisionAgr: 168 },
};
export const normCat = (d) => (d.group === 'dev' ? 'ppd' : d.kind === 'system' ? 'system' : 'oper');

// ---------- Формы действий ----------
const ownerOpts = ORGS.map((o) => [o, o]);
function toastNext(title, text, nr) {
  const me = role.value;
  if (nr && nr !== me && me !== 'kmg') toast({ role: nr, title, text, actionLabel: `Открыть: ${ROLES[nr].short}`, ms: 12000, action: () => { setRole(nr); go('/tasks'); } });
  else toast({ role: me, title, text, ms: 7000 });
}

export function doAccept(v) {
  withUndo(v.id, { stage: 'cause', sub: `принято: ${v.owner}` }, `Принято: ${v.owner}`, 'Отклонение принято', `${v.obj} · стадия «Причина»`);
}
export function doAssign(v) {
  openAction({ title: 'Назначить владельца', sub: v.obj, submit: 'Назначить',
    fields: [{ id: 'owner', label: 'Владелец', type: 'select', value: v.owner, options: ownerOpts }, { id: 'due', label: 'Срок стадии', value: v.due, required: true }],
    onSubmit: (x) => { withUndo(v.id, { owner: x.owner, due: x.due, sub: `назначено: ${x.owner}` }, `Назначен владелец: ${x.owner}, срок ${x.due}`, 'Владелец назначен', `${x.owner} · срок ${x.due}`); } });
}
export function doMerge(v) {
  const others = openDevs().filter((d) => d.id !== v.id && d.kind !== 'data').sort(byExpected);
  openAction({ title: 'Объединить с другим отклонением', sub: `${v.obj} войдёт в выбранное отклонение; потери не задваиваются.`, submit: 'Объединить',
    fields: [{ id: 'to', label: 'Основное отклонение', type: 'select', value: others[0]?.id, options: others.map((d) => [d.id, d.obj]) }],
    onSubmit: (x) => { const t = DEV[x.to]; withUndo(v.id, { stage: 'closed', outcome: 'merged', sub: `объединено с: ${t.obj}` }, `Объединено с: ${t.obj}`, 'Отклонения объединены', `${v.obj} → ${t.obj}`); devAct(x.to, {}, `Присоединено: ${v.obj}`); } });
}
export function doNoAction(v) {
  openAction({ title: 'Закрыть отклонение без действий?', confirm: true, danger: true, submit: 'Закрыть',
    sub: `${v.obj}. Отклонение уйдёт из очереди; причина вернётся в настройку правила.`,
    fields: [{ id: 'why', label: 'Основание', type: 'select', value: 'Плановый режим по техрежиму', options: [['Плановый режим по техрежиму', 'Плановый режим по техрежиму'], ['Ошибка данных, не отклонение', 'Ошибка данных, не отклонение'], ['Устранено до разбора', 'Устранено до разбора']] }],
    onSubmit: (x) => { withUndo(v.id, { stage: 'closed', outcome: 'noaction', sub: `не требует действий: ${x.why.toLowerCase()}` }, `Закрыто: не требует действий (${x.why.toLowerCase()})`, 'Отклонение закрыто', 'не требует действий'); } });
}
export function doConfirmCause(v, other) {
  const hs = hypsOf(v).filter((h) => !/исключена|маловероятна/.test(h.est));
  const fields = other
    ? [{ id: 'cause', label: 'Причина', type: 'textarea', value: '', required: true }]
    : [{ id: 'cause', label: 'Причина', type: 'select', value: hs[0]?.h, options: hs.map((h) => [h.h, h.h]) }, { id: 'note', label: 'Комментарий', type: 'textarea', value: '' }];
  openAction({ title: other ? 'Указать другую причину' : 'Подтвердить причину', sub: v.obj, submit: 'Подтвердить причину', fields,
    onSubmit: (x) => {
      if (v.work && (!v.ws?.exists || v.ws.ready.some((a) => a.id === (v.work === 'C1' ? 'a1' : 'b1')))) {
        workStep(v, v.work === 'C1' ? 'a1' : 'b1', v.work === 'C2' ? { cause: 'esp', act: 'НЕТ' } : undefined);
        devAct(v.id, { data: { cause: x.cause } }, `Причина подтверждена: ${x.cause}${x.note ? ` · ${x.note}` : ''}`);
        toast({ role: role.value, title: 'Причина подтверждена', text: 'Стадия «Решение»: варианты рассчитаны', ms: 7000 });
        return;
      }
      withUndo(v.id, { stage: 'decision', sub: 'выбор варианта', data: { cause: x.cause } }, `Причина подтверждена: ${x.cause}`, 'Причина подтверждена', 'Стадия «Решение»');
    } });
}
export function doRequestData(v) {
  openAction({ title: 'Запросить данные', sub: v.obj, submit: 'Запросить',
    fields: [{ id: 'who', label: 'У кого', type: 'select', value: 'НГДУ «Кайнармунайгаз»', options: [['НГДУ «Кайнармунайгаз»', 'НГДУ «Кайнармунайгаз»'], ['Департаменты ЭМГ', 'Департаменты ЭМГ']] },
      { id: 'what', label: 'Что нужно', type: 'textarea', value: v.id === 'd-2117' ? 'Опрессовка НКТ, отбивка динамического уровня' : 'Повторный замер дебита на ГЗУ, проба на обводнённость', required: true },
      { id: 'due', label: 'Срок', value: '11.12 12:00', required: true }],
    onSubmit: (x) => {
      const r = orgRole(x.who);
      const t = { id: 't' + Date.now(), title: `Предоставить данные: ${x.what}`, role: r, who: x.who, due: x.due, from: ROLE_NAME(role.value), done: false, request: true };
      withUndo(v.id, { sub: `запрошены данные у ${x.who.replace(' «Кайнармунайгаз»', '')}`, data: { tasks: [...tasksOf(v), t] } }, `Запрошены данные у ${x.who}: ${x.what}, срок ${x.due}`, 'Запрос направлен', `${x.who} · до ${x.due}`);
    } });
}
const varOpts = (v) => variantsOf(v).map((x) => [x.id, `${x.title}${x.rec ? ' · рекомендован расчётом' : ''}`]);
const effLine = (x) => (x.eff != null ? `+${fmt(x.eff, 1)} т/сут${x.effLo != null ? ` (${fmt(x.effLo, 0)}–${fmt(x.effHi, 0)})` : ''}` : x.effText || 'не оценено');
export function doChoose(v, preset) {
  const vs = variantsOf(v);
  const r = vs.find((x) => x.id === preset) || recVariant(v);
  openAction({ title: 'Выбрать вариант и выдать задание', sub: v.obj, submit: 'Выдать задание',
    fields: [{ id: 'var', label: 'Вариант', type: 'select', value: r.id, options: varOpts(v) },
      { id: 'who', label: 'Исполнитель', type: 'select', value: r.who, options: ownerOpts },
      { id: 'due', label: 'Срок', value: r.due, required: true },
      { id: 'eff', label: 'Ожидаемый эффект', type: 'readonly', value: effLine(r) }],
    note: `Расчёт: ${r.by}`,
    onSubmit: (x) => {
      const c = vs.find((y) => y.id === x.var) || r;
      const t = { id: 't' + Date.now(), title: `${c.title}${c.what ? ': ' + c.what : ''}`, role: orgRole(x.who), who: x.who, due: x.due, from: ROLE_NAME(role.value), done: false, eff: c.eff };
      const inWork = v.ws?.exists;
      const patch = inWork ? { data: { choice: c.id, tasks: [...tasksOf(v), t], expected: c.eff } }
        : { stage: 'exec', sub: `выполняет ${x.who.replace(' «Кайнармунайгаз»', '')} · до ${x.due}`, due: x.due, data: { choice: c.id, tasks: [...tasksOf(v).filter((y) => y.done), t], expected: c.eff } };
      withUndo(v.id, patch, `Выбран вариант «${c.title}» · задание: ${x.who}, срок ${x.due} · расчёт: ${c.by}`, 'Задание выдано', `${x.who} · срок ${x.due}`);
      if (orgRole(x.who) !== role.value) toastNext(`Передано: ${x.who}`, t.title, orgRole(x.who));
    } });
}
export function doSendApproval(v) {
  const vs = variantsOf(v);
  const r = recVariant(v);
  openAction({ title: 'Направить на согласование', sub: v.obj, submit: 'Направить',
    fields: [{ id: 'var', label: 'Вариант', type: 'select', value: r.id, options: varOpts(v) },
      { id: 'to', label: 'Кому', type: 'readonly', value: 'Департаменты ЭМГ' },
      { id: 'due', label: 'Срок согласования', value: '13.12', required: true },
      { id: 'note', label: 'Комментарий', type: 'textarea', value: '' }],
    note: 'Подписание решения — в СЭД.',
    onSubmit: (x) => {
      const c = vs.find((y) => y.id === x.var) || r;
      if (v.work === 'C1' && v.ws?.exists) {
        workStep(v, 'a2', { sel: c.cells || ['c1', 'c2', 'c3'], var: c.var || 'e417' });
        devAct(v.id, { data: { choice: c.id, expected: c.eff, approval: { status: 'pending', due: x.due } } }, `Направлено на согласование: «${c.title}» · Департаменты ЭМГ, до ${x.due}${x.note ? ' · ' + x.note : ''}`);
      } else {
        withUndo(v.id, { sub: `на согласовании · Департаменты ЭМГ · до ${x.due}`, data: { choice: c.id, expected: c.eff, approval: { status: 'pending', due: x.due, by: role.value } } }, `Направлено на согласование: «${c.title}» · Департаменты ЭМГ, до ${x.due}`, 'Направлено на согласование', `Департаменты ЭМГ · до ${x.due}`);
      }
      toastNext('Передано: Департаменты ЭМГ', `Согласовать: ${v.obj} · ${c.title}`, 'dzo');
    } });
}
export function doApprove(v) {
  const c = variantsOf(v).find((x) => x.id === v.data.choice) || recVariant(v);
  if (v.work === 'C1' && v.ws?.exists) {
    workStep(v, 'a3');
    devAct(v.id, { data: { approval: { ...(v.data.approval || {}), status: 'approved' } } }, `Утверждено: «${c.title}» · подписание в СЭД`);
    toastNext('Решение утверждено', `${v.obj}: задания исполнения сформированы`, 'cio');
    return;
  }
  const t = { id: 't' + Date.now(), title: `${c.title}${c.what ? ': ' + c.what : ''}`, role: orgRole(c.who), who: c.who, due: c.due, from: 'Департаменты ЭМГ', done: false, eff: c.eff };
  withUndo(v.id, { stage: 'exec', sub: `выполняет ${c.who.replace(' «Кайнармунайгаз»', '')} · до ${c.due}`, due: c.due, data: { approval: { ...(v.data.approval || {}), status: 'approved' }, tasks: [...tasksOf(v), t] } }, `Утверждено: «${c.title}» · подписание в СЭД`, 'Решение утверждено', `Задание: ${c.who} · до ${c.due}`);
}
export function doReturn(v) {
  openAction({ title: 'Вернуть с замечанием', sub: v.obj, submit: 'Вернуть',
    fields: [{ id: 'note', label: 'Замечание', type: 'textarea', value: '', required: true }],
    onSubmit: (x) => {
      if (v.ws?.exists) { devAct(v.id, { data: { approval: { ...(v.data.approval || {}), status: 'returned', note: x.note } } }, `Возвращено с замечанием: ${x.note}`); toastNext('Возвращено с замечанием', x.note, 'cio'); return; }
      withUndo(v.id, { sub: 'возвращено с замечанием', data: { approval: { ...(v.data.approval || {}), status: 'returned', note: x.note } } }, `Возвращено с замечанием: ${x.note}`, 'Возвращено ЦИО ЭМГ', x.note);
    } });
}
export function doPostpone(v) {
  openAction({ title: 'Отложить до даты', sub: `${v.obj}. В дату отклонение вернётся в очередь.`, submit: 'Отложить',
    fields: [{ id: 'until', label: 'До', value: '20.12', required: true }, { id: 'why', label: 'Причина', type: 'select', value: 'нет свободной бригады', options: [['нет свободной бригады', 'нет свободной бригады'], ['нет оборудования', 'нет оборудования'], ['ожидание данных', 'ожидание данных'], ['погодные условия', 'погодные условия']] }],
    onSubmit: (x) => { withUndo(v.id, { outcome: 'postponed', sub: `отложено до ${x.until}: ${x.why}`, due: x.until }, `Отложено до ${x.until}: ${x.why}`, 'Отложено', `до ${x.until}: ${x.why}`); } });
}
export function doTaskDone(v, task) {
  const ts = tasksOf(v).map((t) => (t.id === task.id ? { ...t, done: true, doneAt: st.value.clock } : t));
  const left = ts.filter((t) => !t.done);
  const patch = { data: { tasks: ts } };
  if (task.request) patch.sub = 'данные получены · ожидает подтверждения';
  else if (!left.length && v.stage === 'exec' && !v.ws?.exists) { patch.stage = 'effect'; patch.sub = `проверка ${checkDate(v)} (${EFF_TYPE[v.id]?.[1] || 'по типу мероприятия'})`; patch.due = checkDate(v); }
  withUndo(v.id, patch, `Выполнено: ${task.title} · ${task.who}`, 'Выполнение отмечено', patch.stage === 'effect' ? `Стадия «Проверка эффекта» · ${checkDate(v)}` : task.title);
  if (task.from && orgRole(task.from) !== role.value) toastNext(`Выполнено · ${task.who}`, task.title, ownerRole(v.owner));
}
export function doReschedule(v) {
  const t0 = openTasks(v)[0];
  openAction({ title: 'Перенести срок', sub: v.obj, submit: 'Перенести',
    fields: [{ id: 'due', label: 'Новый срок', value: t0?.due || v.due, required: true }, { id: 'why', label: 'Причина', type: 'textarea', value: '', required: true }],
    onSubmit: (x) => { withUndo(v.id, { due: x.due, sub: t0 ? `выполняет ${t0.who.replace(' «Кайнармунайгаз»', '')} · до ${x.due}` : v.sub, data: { tasks: tasksOf(v).map((t) => (t.done ? t : { ...t, due: x.due })) } }, `Срок перенесён на ${x.due}: ${x.why}`, 'Срок перенесён', `до ${x.due}`); } });
}
export function expectedOf(v) {
  if (v.effect) return v.effect.expected;
  if (v.data.expected != null) return v.data.expected;
  const c = variantsOf(v).find((x) => x.id === v.data.choice);
  return c?.eff ?? null;
}
export function doConfirmEffect(v) {
  const exp = expectedOf(v);
  const fact0 = v.effect ? v.effect.fact : exp;
  openAction({ title: 'Подтвердить эффект', sub: v.obj, submit: 'Подтвердить эффект',
    fields: [{ id: 'exp', label: 'Ожидаемый эффект, т/сут', type: 'readonly', value: exp != null ? fmt(exp, 1) : 'не оценено' },
      { id: 'fact', label: 'Фактический эффект к базовой кривой, т/сут', type: 'number', value: fact0 != null ? String(fact0) : '', required: exp != null }],
    note: v.effect ? v.effect.model : null,
    onSubmit: (x) => {
      const f = num(String(x.fact).replace(',', '.'));
      const pct = exp && f != null ? Math.round((f / exp) * 100) : null;
      withUndo(v.id, { stage: 'closed', sub: pct != null ? `эффект подтверждён ${pct} %` : 'эффект подтверждён', data: { effFact: f, effPct: pct } }, `Эффект подтверждён: ${f != null ? '+' + fmt(f, 1) + ' т/сут' : ''}${pct != null ? ` (${pct} % ожидаемого)` : ''}`, 'Эффект подтверждён', pct != null ? `${pct} % ожидаемого · отклонение закрыто` : 'отклонение закрыто');
    } });
}
export function doExtend(v) {
  openAction({ title: 'Продлить проверку эффекта', sub: v.obj, submit: 'Продлить',
    fields: [{ id: 'until', label: 'До', value: addDays('10.12', 14), required: true }, { id: 'why', label: 'Причина', type: 'textarea', value: 'эффект не стабилизировался', required: true }],
    onSubmit: (x) => { withUndo(v.id, { sub: `проверка продлена до ${x.until}`, due: x.until }, `Проверка продлена до ${x.until}: ${x.why}`, 'Проверка продлена', `до ${x.until}`); } });
}
export function doRemeasure(v) {
  const w = WELL[(v.wells || [])[0]];
  const gzu = NODE[w?.agzu]?.name || 'ГЗУ';
  openAction({ title: 'Назначить повторный замер', sub: `${v.obj} · ${DQ.w1305.note}`, submit: 'Включить в суточное задание',
    fields: [{ id: 'who', label: 'Исполнитель', type: 'readonly', value: 'НГДУ «Кайнармунайгаз» · суточное задание ЦДНГ' },
      { id: 'what', label: 'Задание', type: 'textarea', value: `Повторный замер скв. ${w?.num} на ${gzu}; проверить переключатель потока и подачу на замерную линию`, required: true },
      { id: 'due', label: 'Срок', value: '10.12 20:00', required: true }],
    onSubmit: (x) => {
      const t = { id: 't' + Date.now(), title: x.what, role: 'ngdu', who: 'НГДУ «Кайнармунайгаз»', due: x.due, from: ROLE_NAME(role.value), done: false };
      withUndo(v.id, { stage: 'exec', sub: `повторный замер · НГДУ · до ${x.due}`, due: x.due, data: { tasks: [...tasksOf(v), t] } }, `Назначен повторный замер: НГДУ, до ${x.due}`, 'Замер включён в суточное задание', `НГДУ «Кайнармунайгаз» · до ${x.due}`);
      toastNext('Передано: НГДУ «Кайнармунайгаз»', t.title, 'ngdu');
    } });
}
export const openWorkAct = (v, a) => go(linkOfAct(v.work, a.id, role.value));

// ---------- Действия стадии для роли: главное + дополнительные ----------
// Возвращает { primary: [label, fn], more: [[label, fn]], task } или null (нет прав — показать waitText)
export function stageActions(v, me = role.value) {
  if (!canAct(v, me)) return null;
  const mine = openTasks(v).filter((t) => t.role === me);
  // Работа C1/C2: поручение роли на шаге работы
  if (v.ws?.exists) {
    const ready = v.ws.ready.filter((a) => a.role === me);
    if (v.work === 'C1' && ready.some((a) => a.id === 'a2')) return { primary: ['Направить на согласование', () => doSendApproval(v)], more: [['Отложить до…', () => doPostpone(v)]] };
    if (v.work === 'C1' && ready.some((a) => a.id === 'a3')) return { primary: ['Утвердить', () => doApprove(v)], more: [['Вернуть с замечанием', () => doReturn(v)]], approval: true };
    if (ready.some((a) => a.id === 'a1' || a.id === 'b1')) return { primary: ['Подтвердить причину', () => doConfirmCause(v)], more: [['Указать другую причину', () => doConfirmCause(v, true)], ['Запросить данные', () => doRequestData(v)]] };
    if (v.work === 'C2' && v.stage === 'decision' && !v.data.choice && me === 'cio') return { primary: ['Выбрать вариант и выдать задание', () => doChoose(v)], more: [] };
    if (mine.length) return { primary: ['Отметить выполнение', () => doTaskDone(v, mine[0])], more: [], task: mine[0] };
    if (ready.length) return { primary: [`${ready[0].btn || 'Открыть поручение'} →`, () => openWorkAct(v, ready[0])], more: [], act: ready[0] };
    return null;
  }
  if (mine.length && (v.stage === 'exec' || mine[0].request)) return { primary: ['Отметить выполнение', () => doTaskDone(v, mine[0])], more: v.stage === 'exec' && me === ownerRole(v.owner) ? [['Перенести срок…', () => doReschedule(v)]] : [], task: mine[0] };
  switch (v.stage) {
    case 'new':
      if (v.kind === 'data') return { primary: ['Назначить повторный замер', () => doRemeasure(v)], more: [['Назначить…', () => doAssign(v)], ['Закрыть: не требует действий', () => doNoAction(v)]] };
      return { primary: ['Принять', () => doAccept(v)], more: [['Назначить…', () => doAssign(v)], ['Объединить с…', () => doMerge(v)], ['Закрыть: не требует действий', () => doNoAction(v)]] };
    case 'cause':
      return { primary: ['Подтвердить причину', () => doConfirmCause(v)], more: [['Указать другую причину', () => doConfirmCause(v, true)], ['Запросить данные', () => doRequestData(v)]] };
    case 'decision': {
      if (v.data.approval?.status === 'pending') return me === 'dzo' ? { primary: ['Утвердить', () => doApprove(v)], more: [['Вернуть с замечанием', () => doReturn(v)]], approval: true } : null;
      if (v.id === 'd-queue') return { primary: ['Изменить очередь ремонтов →', () => go('/repairs?view=queue')], more: [['Отложить до…', () => doPostpone(v)]] };
      const rec = recVariant(v);
      if (rec?.approval) return { primary: ['Направить на согласование', () => doSendApproval(v)], more: [['Выбрать вариант и выдать задание', () => doChoose(v)], ['Отложить до…', () => doPostpone(v)]] };
      return { primary: ['Выбрать вариант и выдать задание', () => doChoose(v)], more: [['Направить на согласование', () => doSendApproval(v)], ['Отложить до…', () => doPostpone(v)]] };
    }
    case 'exec': return { primary: ['Отметить выполнение', () => doTaskDone(v, openTasks(v)[0] || { id: 'x', title: v.obj, who: v.owner })], more: [['Перенести срок…', () => doReschedule(v)]] };
    case 'effect': return { primary: ['Подтвердить эффект', () => doConfirmEffect(v)], more: [['Продлить проверку до…', () => doExtend(v)]] };
    default: return null;
  }
}

// Что сделать (для «Задач»): короткая формулировка шага роли
export function stepTitle(v, me = role.value) {
  const a = stageActions(v, me);
  if (!a) return null;
  if (a.task) return a.task.title;
  if (a.act) return a.act.title;
  const verb = a.primary[0].replace(/ →$/, '');
  return { 'Принять': 'Принять отклонение', 'Утвердить': `Утвердить решение: ${variantsOf(v).find((x) => x.id === v.data.choice)?.title || 'вариант'}` }[verb] || verb;
}

export { devView, DEVS, WS, mln, STAGE, QUEUE, BLK3_WELLS, WORKS };
