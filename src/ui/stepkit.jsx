// Разбор шага работы: что сделала система до пользователя (модуль, анализ, результат, документ),
// исходные и выходные документы, вложения и комментарий, что произойдёт после; хронология и файлы процесса.
// Состав шагов, системы и документы — из BPMN ЭМГ TO-BE; значения расчётов — демонстрационные.
import { useState, useRef } from 'preact/hooks';
import { Box, Chip, Stack, Typography, Button, TextField, LinearProgress, Dialog, DialogTitle, DialogContent, DialogActions, Tabs as MTabs, Tab, Table, TableHead, TableBody, TableRow, TableCell } from '@mui/material';
import { Icon } from './icons.jsx';
import { Avatar, AiBadge, fmtWhen, fmtNum, Spr } from './kit.jsx';
import { Facts } from './forms.jsx';
import { OptRun, CellTable, Map3D, IsoLegend } from './forms_r4.jsx';
import { aiOut } from './aiout.jsx';
import { aiOf, ROLES } from '../data/catalog.js';
import { nodeByCode, nodeOf } from '../engine/exec.js';
import { WORKS } from '../data/works.js';
import { WELL, P4 } from '../data/field.js';
import { st, mutate, role } from '../state.js';
import { titleFor } from './forms.jsx';

const W = (id) => WELL[id];
const C = P4.cells;
const KRS = C.find((c) => c.krs);
const KRSN = W(KRS.inj).num;
const LINKS = C.reduce((a, c) => a + c.prods.length, 0);

// ---------- Модули, которые выполняют шаги ----------
const ENG = {
  uz: { t: 'ABAI УЗ 2.0', c: 'var(--accent)', bg: 'var(--accent-soft)' },
  opt: { t: 'Optimize · оптимизация закачки', c: 'var(--abai-ui-teal)', bg: 'var(--teal-soft)' },
  ai: { t: 'ИИ', c: 'var(--ai)', bg: 'var(--ai-soft)' },
  bd: { t: 'ABAI БД 2.0', c: 'var(--ink2)', bg: 'var(--line2)' },
  plast: { t: 'ЦД пласта', c: 'var(--accent)', bg: 'var(--accent-soft)' },
  pdim: { t: 'ABAI ЦД добычи', c: 'var(--ok)', bg: 'var(--ok-soft)' },
  tkrs: { t: 'ABAI Цифровой мониторинг ТКРС', c: 'var(--warn)', bg: 'var(--warn-soft)' },
  ext: { t: '', c: 'var(--ink2)', bg: 'var(--bg)' },
};
export const EngChip = ({ k, t }) => {
  const e = ENG[k] || ENG.ext;
  return <Chip size="small" label={t || e.t} icon={k === 'ai' ? <Icon n="ai" s={13} /> : undefined} sx={{ height: 22, fontSize: 12, fontWeight: 600, bgcolor: e.bg, color: e.c, '& svg': { color: e.c } }} />;
};

// ---------- Что делает система на служебных шагах ----------
export const SYS_INFO = {
  'Р4/4.1': {
    eng: [['bd'], ['uz']],
    did: 'Собраны исходные данные за 12 месяцев: замеры дебита АГЗУ, закачка по ВРП, замеры пластового давления и ГДИС по 49 скважинам блока. Рассчитаны пластовые давления по скважинам и построены карты изобар.',
    facts: [{ l: 'Скважин в расчёте', v: '49' }, { l: 'Период', v: '12', u: 'мес' }, { l: 'Пластовое давление', v: '8,9', u: 'МПа', d: 'начальное 12,2', tone: 'bad' }],
  },
  'Р4/4.2': {
    eng: [['uz'], ['ai', 'ИИ · ячейки заводнения и межскважинные связи']],
    did: 'Построены ячейки заводнения блока 3 по истории закачки и добычи за 36 месяцев. Межскважинные связи оценены по корреляции закачки и отклика добывающих скважин. Элементы заводнения ранжированы по недокомпенсации отбора и потенциалу прироста добычи.',
    facts: [{ l: 'Ячеек заводнения', v: String(C.length), d: 'одна в простое' }, { l: 'Значимых связей', v: String(LINKS), d: 'нагнетательная → добывающая' }, { l: 'Приоритет 1', v: `нагн. ${W(C[0].inj).num}`, d: `компенсация ${C[0].comp}%`, tone: 'bad' }],
  },
  'Р4/4.3': {
    eng: [['uz'], ['opt'], ['ai', 'ИИ · оптимизация закачки']],
    did: 'Оптимизационный расчёт на гидродинамической модели блока 3: перебор режимов закачки трёх нагнетательных скважин безградиентным алгоритмом. Цель — накопленная нефть за 12 месяцев при снижении попутной воды; ограничения — компенсация текущая ≥ 1,0, рост пластового давления ≤ 10%, закачка в пределах запаса КНС-1.',
    facts: [{ l: 'Рассчитано вариантов', v: '1 000' }, { l: 'Удовлетворяют ограничениям', v: '214' }, { l: 'Рекомендованный вариант', v: '+2 850', u: 'т', d: 'Δ нефть за 12 мес · компенсация 101%', tone: 'ok' }],
  },
  'Р4/4.6': {
    eng: [['uz'], ['pdim']],
    did: 'Проверена пропускная способность системы закачки при согласованных режимах: загрузка КНС-1, давление в водоводах ВРП-3, предельная приёмистость нагнетательных скважин.',
    facts: [{ l: 'КНС-1, загрузка', v: '86', u: '%', d: 'было 78% · запас есть', tone: 'ok' }, { l: 'Водовод ВРП-3', v: 'в норме', tone: 'ok' }, { l: 'Ограничения', v: 'не выявлены', tone: 'ok' }],
  },
  'Р4/4.8': {
    eng: [['uz']],
    did: 'Мониторинг реакции 13 реагирующих добывающих скважин в течение 30 суток после запуска новых режимов: дебиты по замерам АГЗУ, обводнённость, динамические уровни.',
    facts: [{ l: 'Отреагировали', v: '11', u: 'из 13', tone: 'ok' }, { l: 'Начало реакции', v: '14', u: 'сут' }, { l: 'Обводнённость скв. ' + W(C[1].prods[0].id).num, v: '91', u: '%', d: 'было 97%', tone: 'ok' }],
  },
  'Р4/4.9': {
    eng: [['uz']],
    did: 'Фактический эффект рассчитан сравнением с базовым прогнозом без мероприятий на той же модели.',
    facts: [{ l: 'Δ нефть, факт', v: '+7,9', u: 'т/сут', d: 'план +8,6', tone: 'ok' }, { l: 'Δ попутная вода', v: '−290', u: 'м³/сут', tone: 'ok' }, { l: 'Компенсация отбора', v: '102', u: '%', d: 'было 84%', tone: 'ok' }],
  },
  'Б3/3.7.2': {
    eng: [['tkrs'], ['ext', 'АПК ДЭЛ-140']],
    did: 'Бригадо-часы учтены автоматически по данным датчиков подъёмного агрегата: вес на крюке, давление, обороты ротора.',
    facts: [{ l: 'Продолжительность', v: '61,5', u: 'ч', d: 'план 64 ч', tone: 'ok' }, { l: 'Простои', v: '0', u: 'ч', tone: 'ok' }],
  },
  'Б3/3.9.2': {
    eng: [['tkrs'], ['ai', 'ИИ · распознавание операций и простоев']],
    did: 'Операции распознаны по параметрам агрегата и сопоставлены с планом работ. Отклонений по продолжительности и последовательности операций не выявлено.',
    facts: [{ l: 'Распознано операций', v: '6', u: 'из 6', tone: 'ok' }, { l: 'Отклонение от нормы', v: '−2,5', u: 'ч', tone: 'ok' }, { l: 'Простои', v: 'не выявлены', tone: 'ok' }],
  },
  'Б3/3.14': {
    eng: [['bd'], ['tkrs']],
    did: 'Паспорт скважины обновлён по акту выполненных работ: дата ремонта, вид работ, новый пакер и глубина установки.',
    facts: [{ l: 'Скважина', v: KRSN }, { l: 'Ремонт', v: 'замена пакера' }],
  },
};

// Подготовлено системой вне шагов регламента (сигнал, автоматическая передача)
const PRE = {
  sig: { t: 'Сигнал: падение пластового давления в блоке 3', eng: [['uz'], ['plast']], did: 'Ежемесячный расчёт энергетического состояния: пластовое давление в блоке 3 снижается 11 месяцев подряд, компенсация отбора закачкой 84% — ниже норматива. Сигнал направлен в ЦИО.', facts: [{ l: 'Компенсация отбора', v: '84', u: '%', d: 'норматив ≥ 100%', tone: 'bad' }, { l: 'Снижение давления', v: '−1,7', u: 'МПа', d: 'за 12 месяцев', tone: 'bad' }] },
  krsAuto: { t: `Заявка на КРС нагн. скв. ${KRSN} сформирована`, eng: [['tkrs']], did: `После согласования перечня ремонт нагн. скв. ${KRSN} автоматически передан в процесс ремонта скважин: причина — негерметичность пакера, приоритет — мероприятие ППД.` },
  krsSlots: { t: 'Окна бригад КРС подобраны', eng: [['tkrs'], ['ai', 'ИИ · оптимизация графика бригад']], did: 'Окна подобраны с учётом загрузки бригад, переездов и приоритета ППД: ранний запуск скважины сокращает потери закачки.', facts: [{ l: 'Рекомендовано', v: 'КРС-4', d: 'через 2 сут · переезд 9 км', tone: 'ok' }, { l: 'Альтернатива', v: 'КРС-2', d: 'через 5 сут · потери закачки +420 м³' }] },
  orderIn: { t: 'План-заказ получен из СЭД', eng: [['tkrs'], ['ext', 'СЭД']], did: 'План-заказ ЭМГ утверждён в СЭД и поступил в систему подрядчика. Данные скважины — конструкция, история ремонтов, последний замер — подставлены из ABAI БД 2.0.' },
  live: { t: 'Ход работ поступает онлайн', eng: [['ext', 'АПК ДЭЛ-140'], ['tkrs']], did: 'Параметры агрегата передаются в ABAI Цифровой мониторинг ТКРС; суточные сводки формируются автоматически, операции отмечаются по факту.' },
  avr: { t: 'Акт выполненных работ подписан', eng: [['ext', 'АВР+'], ['tkrs']], did: 'Акт сформирован по факту операций из системы и подписан подрядчиком в АВР+.' },
};

// Для каждого поручения: что система сделала до него и что сделает после
const FLOW = {
  C1: {
    a1: { before: ['pre:sig', 'Р4:4.1'], after: { t: 'Система выявит и ранжирует ячейки заводнения и подберёт мероприятия на модели', eng: [['uz'], ['opt'], ['ai']], next: 'ЦИО ЭМГ · формирование перечня' } },
    a2: { before: ['Р4:4.2', 'Р4:4.3'], after: { t: 'Перечень уйдёт на согласование в Департаменты ЭМГ', next: 'Департаменты ЭМГ · согласование' } },
    a3: { before: ['Р4:4.2', 'Р4:4.3'], basis: true, after: { t: `Система проверит пропускную способность инфраструктуры, ремонт нагн. скв. ${KRSN} попадёт в график КРС`, eng: [['uz'], ['pdim'], ['tkrs']], next: 'Департаменты ЭМГ · график КРС' } },
    a4: { before: ['pre:krsAuto', 'pre:krsSlots'], after: { t: 'Заявка поступит подрядчику; план-заказ — на подпись в СЭД', eng: [['tkrs'], ['ext', 'СЭД']], next: 'Подрядная организация · приём заявки' } },
    a5: { before: ['pre:orderIn'], after: { t: 'План работ и назначение бригады увидят ЭМГ и ЦИО', next: 'Подрядная организация · выполнение КРС' } },
    a6: { before: ['pre:live'], after: { t: 'Система учтёт бригадо-часы по данным агрегата', eng: [['tkrs']], next: 'ЦИО ЭМГ · контроль хода КРС' } },
    a7: { before: ['Б3:3.7.2'], after: { t: 'Система распознает операции и сверит с планом работ', eng: [['tkrs'], ['ai']], next: 'Подрядная организация · акт выполненных работ' } },
    a8: { before: ['Б3:3.9.2'], after: { t: 'Акт поступит в ЭМГ для приёмки скважины', eng: [['ext', 'АВР+']], next: 'Департаменты ЭМГ · приёмка скважины' } },
    a9: { before: ['pre:avr'], after: { t: 'Система обновит паспорт скважины; ЦИО получит задачу на запуск режимов закачки', eng: [['bd']], next: 'ЦИО ЭМГ · запуск режимов' } },
    a10: { before: ['Р4:4.6', 'Б3:3.14'], after: { t: 'Система 30 суток отслеживает реакцию добывающих скважин и оценит фактический эффект', eng: [['uz']], next: 'Департаменты ЭМГ · анализ эффекта' } },
    a11: { before: ['Р4:4.8', 'Р4:4.9'], after: { t: 'Выводы передаются для актуализации геолого-гидродинамической модели', next: 'Работа будет завершена' } },
  },
};
export const flowOf = (wid, aid) => FLOW[wid]?.[aid] || null;
// Документы поручений: что формирует система при завершении и что загружает исполнитель
const DOCS = {
  C1: {
    a1: { auto: ['Карты изобар, расчетные пластовые давления по скважинам'], up: [{ n: 'Заключение по энергетическому состоянию блока', req: false }] },
    a2: { auto: ['Перечень мероприятий по ППД'] },
    a3: { auto: ['Перечень мероприятий по ППД (согласован)', 'Лист согласования'], up: [{ n: 'Протокол совещания / замечания', req: false }] },
    a4: { auto: ['Оперативный график КРС', 'План-заказ на КРС'] },
    a5: { auto: ['График движения подъёмных агрегатов'], up: [{ n: 'План работ на КРС (подписанный)', req: true }] },
    a6: { auto: ['Суточные сводки КРС'], up: [{ n: 'Акт опрессовки', req: true }] },
    a7: { auto: ['Фактические данные с бригад КРС'] },
    a8: { auto: ['АВР, технический акт об окончании работ'] },
    a9: { auto: ['Паспорт скважины (обновлён)'], up: [{ n: 'Акт сдачи скважины в эксплуатацию (подписанный)', req: true }] },
    a10: { auto: ['Режимы закачки по блоку 3', 'Наряды-допуски на изменение режимов'] },
    a11: { auto: ['Анализ работы системы ППД · блок 3'] },
  },
};
// Шаги BPMN, документы которых переименованы для пользователя
const STEP_DOCS = { 'Р4/4.5': ['Перечень мероприятий по ППД (согласован)', 'Лист согласования'], 'Б3/3.3': ['План-заказ на КРС'], 'Б3/3.6.2': ['Суточные сводки КРС'], 'Б3/3.13': ['Акт сдачи скважины в эксплуатацию'], 'Б3/3.14': ['Паспорт скважины (обновлён)'], 'Р4/4.7': ['Режимы закачки по блоку 3', 'Наряды-допуски на изменение режимов'], 'Р4/4.10': ['Анализ работы системы ППД · блок 3'] };
export const stepDocsOut = (proc, code, n) => STEP_DOCS[`${proc}/${code}`] || n?.docsOut || [];

export function docSpec(wid, aid) {
  const d = DOCS[wid]?.[aid];
  if (d) return { auto: d.auto || [], up: d.up || [] };
  const steps = (WORKS[wid].acts[aid].do || []).map((x) => { const [p, c] = x.split(':'); return { p, c, n: nodeByCode(p, c) }; });
  return { auto: [...new Set(steps.flatMap((x) => stepDocsOut(x.p, x.c, x.n)))], up: [] };
}
export function missingDocs(s, wid, aid) {
  const files = (s.files || []).filter((x) => x.wid === wid && x.aid === aid);
  return docSpec(wid, aid).up.filter((u) => u.req && !files.some((f) => f.slot === u.n));
}

// Что система делает после действия пользователя (показывается в окне выполнения)
const RUNS = {
  C1: {
    a1: [
      { t: 'Сохранение результатов анализа', d: 'карты изобар и расчётные давления по 49 скважинам', doc: 'Карты изобар, расчетные пластовые давления по скважинам' },
      { t: 'Построение ячеек заводнения', eng: [['uz']], d: '3 ячейки по истории закачки и добычи за 36 месяцев' },
      { t: 'Оценка межскважинных связей', eng: [['ai', 'ИИ']], d: '13 значимых связей · сильнейшая 0,55: нагн. 2231 → скв. 194' },
      { t: 'Ранжирование элементов заводнения', eng: [['uz']], d: 'приоритет 1 — ячейка нагн. 2205 (компенсация 72%)', doc: 'Ранжированный реестр проблемных / перспективных ЭЗ' },
      { t: 'Оптимизационный расчёт на ГДМ блока 3', eng: [['opt']], d: 'рассчитано 1 000 вариантов · 214 удовлетворяют ограничениям', long: true },
      { t: 'Подбор мероприятий и расчёт эффекта', eng: [['opt']], d: 'рекомендован вариант: Δ нефть +2 850 т за 12 мес, компенсация 101%', tone: 'ok', doc: 'Предложения по оптимизации ППД' },
    ],
    a2: [
      { t: 'Формирование перечня мероприятий', d: '3 мероприятия · Δ нефть +8,6 т/сут · Δ вода −330 м³/сут', doc: 'Перечень мероприятий по ППД' },
      { t: 'Направление на согласование', d: 'Департаменты ЭМГ · срок рассмотрения 1 сутки' },
    ],
    a3: [
      { t: 'Регистрация согласования', d: 'лист согласования подписан ЭЦП', doc: 'Лист согласования' },
      { t: 'Проверка пропускной способности инфраструктуры', eng: [['uz'], ['pdim']], d: 'КНС-1 загрузка 78% → 86% · водовод ВРП-3 в норме · ограничений нет', tone: 'ok', long: true, doc: 'Результат проверки инфраструктуры' },
      { t: `Формирование заявки на КРС нагн. скв. ${KRSN}`, eng: [['tkrs']], d: 'причина — негерметичность пакера · приоритет ППД' },
      { t: 'Подбор окон бригад КРС', eng: [['ai', 'ИИ · оптимизация графика бригад']], d: 'рекомендовано: КРС-4 через 2 сут' },
    ],
    a4: [
      { t: 'Включение в оперативный график КРС', eng: [['tkrs']], d: 'бригада КРС-4 · начало через 2 сут', doc: 'Оперативный график КРС' },
      { t: 'Формирование план-заказа', eng: [['tkrs']], d: 'замена пакера · норма 64 ч', doc: 'План-заказ на КРС' },
      { t: 'Подписание план-заказа', eng: [['ext', 'СЭД']], d: 'маршрут согласования запущен' },
      { t: 'Отправка заявки подрядчику', d: 'заявка поступила в кабинет подрядной организации' },
    ],
    a5: [
      { t: 'Назначение бригады и агрегата', eng: [['tkrs'], ['ext', 'ИС УТО']], d: 'КРС-4 · агрегат А-60 № 3', doc: 'График движения подъёмных агрегатов' },
      { t: 'Регистрация плана работ', d: '6 операций · норма 64 ч' },
      { t: 'Уведомление ЭМГ и ЦИО', d: 'статус заявки: запланирована' },
    ],
    a6: [
      { t: 'Приём суточных сводок с агрегата', eng: [['ext', 'АПК ДЭЛ-140'], ['tkrs']], d: '3 сводки · 6 операций', doc: 'Суточные сводки КРС' },
      { t: 'Учёт бригадо-часов', eng: [['tkrs']], d: '61,5 ч при норме 64 ч', tone: 'ok' },
      { t: 'Передача на контроль ЦИО', d: 'диспетчерский контроль хода КРС' },
    ],
    a7: [
      { t: 'Распознавание операций и простоев', eng: [['tkrs'], ['ai', 'ИИ']], d: 'распознано 6 из 6 операций · простоев нет', tone: 'ok', long: true },
      { t: 'Сверка с планом работ', d: 'отклонений по продолжительности и последовательности нет', tone: 'ok' },
      { t: 'Запрос акта выполненных работ', d: 'подрядной организации' },
    ],
    a8: [
      { t: 'Регистрация акта', eng: [['ext', 'АВР+']], d: 'акт сформирован по факту операций', doc: 'АВР, технический акт об окончании работ' },
      { t: 'Передача в ЭМГ на приёмку', d: 'Департаменты ЭМГ' },
    ],
    a9: [
      { t: 'Регистрация приёмки скважины', d: 'опрессовка — герметично · приёмистость при освоении 146 м³/сут' },
      { t: 'Обновление паспорта скважины', eng: [['bd']], d: 'новый пакер, дата и вид ремонта', doc: 'Паспорт скважины (обновлён)' },
      { t: 'Списание затрат и оплата подрядчику', eng: [['ext', 'АВР+'], ['ext', 'СЭД']], d: 'передано в бухгалтерию' },
      { t: 'Задача ЦИО: запуск режимов закачки', d: 'ЦИО ЭМГ' },
    ],
    a10: [
      { t: 'Выдача нарядов-допусков', eng: [['ext', 'ЭНД'], ['ai', 'ИИ · заполнение наряда-допуска']], d: '3 наряда на изменение режимов', doc: 'Наряды-допуски на изменение режимов' },
      { t: 'Передача режимов на ВРП', eng: [['ext', 'телемеханика']], d: '2205: 175 · 2231: 95 · 2244: 140 м³/сут' },
      { t: 'Запуск мониторинга реакции добывающих скважин', eng: [['uz']], d: '13 скважин · 30 суток', long: true },
      { t: 'Прошло 30 суток: оценка фактического эффекта', eng: [['uz']], d: 'Δ нефть +7,9 т/сут · компенсация 102% · давление 9,6 МПа', tone: 'ok', long: true, doc: 'Оценка эффектов от мероприятий ППД' },
    ],
    a11: [
      { t: 'Регистрация анализа', d: 'анализ подписан ЭЦП', doc: 'Анализ работы системы ППД · блок 3' },
      { t: 'Передача в актуализацию ГГДМ', eng: [['uz']], d: 'блок 3 включён в план адаптации модели' },
      { t: 'Работа завершена', tone: 'ok', d: 'эффект зафиксирован в ЦД пласта' },
    ],
  },
};
const SIGNS = { C1: { a3: ['Перечень мероприятий по ППД (согласован)', 'Лист согласования'], a8: ['АВР, технический акт об окончании работ'], a9: ['Акт сдачи скважины в эксплуатацию'], a10: ['Наряды-допуски на изменение режимов'], a11: ['Анализ работы системы ППД · блок 3'] } };
export function runOfAct(wid, aid) {
  if (RUNS[wid]?.[aid]) return RUNS[wid][aid];
  const sp = docSpec(wid, aid);
  const a = WORKS[wid].acts[aid];
  const nx = Object.values(WORKS[wid].acts)[Object.keys(WORKS[wid].acts).indexOf(aid) + 1];
  return [
    { t: 'Сохранение результата шага', d: a.title },
    ...(sp.auto.length ? [{ t: 'Формирование документов', d: sp.auto.join(', '), doc: sp.auto[0] }] : []),
    { t: 'Передача следующему участнику', d: nx ? `${ROLES[nx.role]?.name} · ${nx.title}` : 'работа завершена' },
  ];
}
export function signOfAct(wid, aid) {
  if (SIGNS[wid]) return SIGNS[wid][aid] || null;
  const a = WORKS[wid].acts[aid];
  return a.approval ? (docSpec(wid, aid).auto.slice(0, 2).length ? docSpec(wid, aid).auto.slice(0, 2) : [a.title]) : null;
}


const runOf = (runs, proc) => runs.find((r) => r.proc === proc);
const histOf = (runs, proc, code) => runOf(runs, proc)?.hist.find((h) => h.code === code);

// ---------- Документ ----------
const fileExt = (name) => (/реестр|перечень|график|данные|бригадо/i.test(name) ? 'xlsx' : /карт/i.test(name) ? 'zip' : 'pdf');
const EXT_C = { xlsx: 'var(--ok)', pdf: 'var(--bad)', zip: 'var(--ai)', docx: 'var(--accent)', png: 'var(--warn)' };
export function FileChip({ name, ext, onClick, state, auto, by }) {
  const e = ext || fileExt(name);
  return (
    <Box onClick={onClick} sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, px: 1.25, py: 0.75, border: '1px solid var(--line)', borderRadius: '9px', bgcolor: 'var(--card)', cursor: onClick ? 'pointer' : 'default', maxWidth: '100%', '&:hover': onClick ? { borderColor: 'var(--line3)', bgcolor: 'var(--hover)' } : {} }}>
      <Box sx={{ fontSize: 10, fontWeight: 800, color: '#fff', bgcolor: EXT_C[e] || 'var(--mu)', borderRadius: '4px', px: 0.6, py: 0.2, textTransform: 'uppercase', flexShrink: 0 }}>{e}</Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 13, fontWeight: 550, lineHeight: 1.3 }}>{name}</Typography>
        {(auto || by || state) && <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.2 }}>
          {auto && <Icon n="gear" s={11} c="var(--mu)" />}
          <Typography sx={{ fontSize: 11.5, color: 'text.secondary', lineHeight: 1.2 }}>{[auto ? 'сформирован системой' : null, by, state].filter(Boolean).join(' · ')}</Typography>
        </Stack>}
      </Box>
    </Box>
  );
}

const KNS = [{ l: 'КНС-1, загрузка', v: '86', u: '%', d: 'было 78% · запас есть', tone: 'ok' }, { l: 'Водовод ВРП-3', v: 'в норме', tone: 'ok' }, { l: 'Ограничения', v: 'не выявлены', tone: 'ok' }];
const OPS = [['Глушение скважины', 6, 5.5], ['Подъём НКТ с пакером', 10, 10.5], ['Шаблонирование и ревизия колонны', 12, 11], ['Спуск НКТ с новым пакером', 12, 12.5], ['Опрессовка', 8, 7], ['Освоение под закачку', 16, 15]];
// Содержимое документа для просмотра
function docBody(name) {
  if (/изобар/i.test(name)) return <><Map3D k={0} cells={false} h={340} /><IsoLegend /></>;
  if (/реестр.*ЭЗ|элемент/i.test(name)) return (
    <Table size="small" className="tbl"><TableHead><TableRow><TableCell>Ранг</TableCell><TableCell>Элемент заводнения</TableCell><TableCell>Проблема</TableCell><TableCell className="r">Компенсация</TableCell><TableCell className="r">Потенциал, т/сут</TableCell></TableRow></TableHead>
      <TableBody>{[...C].sort((a, b) => b.dQo - a.dQo).map((c, i) => <TableRow><TableCell>{i + 1}</TableCell><TableCell><b>{c.title}</b></TableCell><TableCell>{c.problem}</TableCell><TableCell className="r">{c.comp ? c.comp + '%' : '—'}</TableCell><TableCell className="r">+{fmtNum(c.dQo, 1)}</TableCell></TableRow>)}</TableBody></Table>
  );
  if (/Предложения по оптимизации/i.test(name)) return <OptRun value="e417" readOnly />;
  if (/Перечень мероприятий/i.test(name)) return <CellTable />;
  if (/инфраструктур/i.test(name)) return <Facts items={KNS} />;
  if (/график КРС/i.test(name)) return <Facts items={[{ l: 'Скважина', v: KRSN, d: 'нагнетательная · блок 3' }, { l: 'Бригада', v: 'КРС-4' }, { l: 'Начало', v: 'через 2 сут' }, { l: 'Приоритет', v: 'высокий', d: 'мероприятие ППД' }]} />;
  if (/план-заказ/i.test(name)) return <Facts items={[{ l: 'Скважина', v: KRSN }, { l: 'Вид работ', v: 'Замена пакера' }, { l: 'Бригада', v: 'КРС-4' }, { l: 'Норма', v: '64', u: 'ч' }]} />;
  if (/План работ|ход[еу] работ|суточная/i.test(name)) return (
    <Table size="small" className="tbl"><TableHead><TableRow><TableCell>Операция</TableCell><TableCell className="r">Норма, ч</TableCell><TableCell className="r">Факт, ч</TableCell></TableRow></TableHead>
      <TableBody>{OPS.map(([o, n, f]) => <TableRow><TableCell>{o}</TableCell><TableCell className="r">{n}</TableCell><TableCell className="r">{/План работ/i.test(name) ? '—' : f}</TableCell></TableRow>)}</TableBody></Table>
  );
  if (/АВР|акт/i.test(name)) return <Facts items={[{ l: 'Скважина', v: KRSN }, { l: 'Работы', v: 'Замена пакера' }, { l: 'Продолжительность', v: '61,5', u: 'ч' }, { l: 'Опрессовка', v: 'герметично', tone: 'ok' }]} />;
  if (/эффект|мониторинг/i.test(name)) return <Facts items={SYS_INFO['Р4/4.9'].facts} />;
  return null;
}

export function DocDialog({ doc, onClose }) {
  if (!doc) return null;
  const body = doc.user ? null : docBody(doc.name);
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ pb: 1 }}>
        <Stack direction="row" spacing={1.5} alignItems="center"><FileChip name={doc.file || doc.name} ext={doc.ext} /></Stack>
        <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 1 }}>{doc.step} · {doc.author} · {doc.t ? fmtWhen(doc.t, st.value.clock) : ''}{doc.src ? ` · ${doc.src}` : ''}</Typography>
      </DialogTitle>
      <DialogContent dividers>
        {body || <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>{doc.user ? `Файл загружен пользователем${doc.size ? ` · ${doc.size}` : ''}. Просмотр — во внешнем приложении.` : 'Документ сформирован в системе-источнике и доступен по ссылке.'}</Typography>}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Закрыть</Button><Button variant="outlined" onClick={onClose}>Скачать</Button></DialogActions>
    </Dialog>
  );
}

// ---------- Сделано системой до пользователя ----------
function SysItem({ it, s, onDoc, collapsed }) {
  const [open, setOpen] = useState(!collapsed);
  return (
    <Box sx={{ border: '1px solid var(--line)', borderRadius: '11px', bgcolor: 'var(--surface)', overflow: 'hidden' }}>
      <Stack direction="row" spacing={1.25} alignItems="flex-start" sx={{ px: 1.75, py: 1.25, cursor: 'pointer' }} onClick={() => setOpen(!open)}>
        <Box sx={{ width: 28, height: 28, borderRadius: '8px', bgcolor: 'var(--line2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'var(--ink2)' }}><Icon n="gear" s={15} /></Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontSize: 14, fontWeight: 650 }}>{it.t}</Typography>
          <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mt: 0.5 }}>
            {it.eng.map(([k, t]) => <EngChip k={k} t={t} />)}
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{it.time ? `выполнено ${fmtWhen(it.time, s.clock)}` : 'выполнено системой'}</Typography>
          </Stack>
        </Box>
        <Icon n={open ? 'chevd' : 'chev'} s={16} c="var(--mu2)" />
      </Stack>
      {open && (
        <Box sx={{ px: 1.75, pb: 1.5, pl: '58px' }}>
          <Typography sx={{ fontSize: 13.5, color: 'var(--ink2)', mb: it.facts ? 1.25 : 0 }}>{it.did}</Typography>
          {it.facts && <Facts items={it.facts} />}
          {it.ai.map((x) => (
            <Box sx={{ mt: 1.25, p: 1.25, border: '1px solid var(--ai-line)', bgcolor: 'var(--ai-soft2)', borderRadius: '10px' }}>
              <Stack direction="row" spacing={1} alignItems="center"><Icon n="ai" s={15} c="var(--ai)" /><Typography sx={{ fontSize: 13.5, fontWeight: 650, color: 'var(--ai-ink)', flex: 1 }}>{x.out.head}</Typography><AiBadge a={x.a} /></Stack>
              <Box sx={{ mt: 1 }}><Facts items={x.out.facts} /></Box>
              {x.out.note && <Typography sx={{ fontSize: 13, mt: 1 }}>{x.out.note}</Typography>}
            </Box>
          ))}
          {it.docs.length > 0 && <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mt: 1.25 }}><Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Результат:</Typography>{it.docs.map((d) => <FileChip name={d} auto by={it.time ? fmtWhen(it.time, s.clock) : null} onClick={() => onDoc({ name: d, step: it.t, author: 'Система', t: it.time, src: it.eng.map(([k, t]) => t || ENG[k]?.t).filter(Boolean).join(', ') })} />)}</Stack>}
        </Box>
      )}
    </Box>
  );
}

function sysItems(wid, keys, s, runs) {
  return keys.map((key) => {
    if (key.startsWith('pre:')) {
      const p = PRE[key.slice(4)];
      const t = key === 'pre:sig' ? (s.signals || []).find((g) => g.starts === wid)?.at : null;
      return { ...p, time: t, ai: [], docs: [] };
    }
    const [proc, code] = key.split(':');
    const n = nodeByCode(proc, code);
    const info = SYS_INFO[`${proc}/${code}`] || {};
    const h = histOf(runs, proc, code);
    const ai = aiOf(proc, code).map((a) => ({ a, out: aiOut(wid, proc, code, a.code) })).filter((x) => x.out);
    return { t: n?.title || code, eng: info.eng || [['ext', 'Система']], did: info.did || '', facts: info.facts, time: h?.t, ai, docs: stepDocsOut(proc, code, n) };
  });
}

export function SysDone({ wid, aid, s, runs, title }) {
  const f = flowOf(wid, aid);
  const [doc, setDoc] = useState(null);
  if (!f || !f.before?.length) return null;
  const items = sysItems(wid, f.before, s, runs);
  return (
    <div class="fblock">
      <h4><Icon n="gear" s={15} />{title || (f.basis ? 'Сделано системой · подробности расчёта' : 'Сделано системой до вас')}</h4>
      <Stack spacing={1}>{items.map((it) => <SysItem it={it} s={s} onDoc={setDoc} collapsed={f.basis} />)}</Stack>
      <DocDialog doc={doc} onClose={() => setDoc(null)} />
    </div>
  );
}

// ---------- Документы шага: исходные, результат, вложения, комментарий ----------
// Демонстрационные файлы для вложений: имя по смыслу документа
const DEMO_FILES = {
  'Заключение по энергетическому состоянию блока': 'Заключение_энергосостояние_блок3.docx',
  'Протокол совещания / замечания': 'Протокол_совещания_ППД_блок3.pdf',
  'План работ на КРС (подписанный)': `План_работ_КРС_нагн${KRSN}_подписан.pdf`,
  'Акт опрессовки': `Акт_опрессовки_нагн${KRSN}.pdf`,
  'Акт сдачи скважины в эксплуатацию (подписанный)': `Акт_сдачи_в_эксплуатацию_${KRSN}.pdf`,
};
const EXTRA = { contractor: ['Фотофиксация_работ.zip', 'Суточный_рапорт_бригады.pdf'], other: ['Пояснительная_записка.docx', 'Расчёт.xlsx', 'Служебная_записка.pdf'] };
function demoFile(slot, act, n) {
  const name = slot ? DEMO_FILES[slot] || `${slot.replace(/[^\wА-Яа-яЁё]+/g, '_').replace(/_+$/, '')}.pdf` : (role.value === 'contractor' ? EXTRA.contractor : EXTRA.other)[n % (role.value === 'contractor' ? 2 : 3)];
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 997;
  return { name, size: fmtSize(180000 + h * 2400) };
}
const fmtSize = (b) => (b > 1048576 ? `${fmtNum(b / 1048576, 1)} МБ` : `${Math.max(1, Math.round(b / 1024))} КБ`);
export function StepDocs({ wid, act, s, note, setNote }) {
  const [doc, setDoc] = useState(null);
  const inp = useRef(null);
  const [slot, setSlot] = useState(null);
  const sp = docSpec(wid, act.id);
  const steps = (WORKS[wid].acts[act.id].do || []).map((x) => { const [p, c] = x.split(':'); return nodeByCode(p, c); }).filter(Boolean);
  const ins = [...new Set(steps.flatMap((n) => n.docsIn || []))];
  const files = (s.files || []).filter((x) => x.wid === wid && x.aid === act.id);
  const produced = allDocs(s, wid).filter((d) => !d.user);
  // Вход: документы, сформированные раньше; если по BPMN входа нет — последние документы работы
  let input = produced.filter((d) => ins.includes(d.name));
  if (!input.length) input = produced.slice(-2);
  // Демонстрация: подходящий файл подставляется автоматически, с коротким индикатором загрузки
  const pick = (n) => {
    if (slot !== null) return;
    setSlot(n || '__extra');
    setTimeout(() => {
      const f = demoFile(n, act, files.length);
      mutate((x) => { x.files = [...(x.files || []), { wid, aid: act.id, slot: n, name: f.name, size: f.size, t: x.clock, role: role.value }]; });
      setSlot(null);
    }, 700);
  };
  const del = (f) => mutate((x) => { x.files = (x.files || []).filter((y) => !(y.wid === f.wid && y.aid === f.aid && y.name === f.name && y.t === f.t)); });
  const Col = ({ h, sub, children }) => (
    <div>
      <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '.05em' }}>{h}</Typography>
      <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 1 }}>{sub}</Typography>
      <Stack spacing={0.75} alignItems="flex-start">{children}</Stack>
    </div>
  );
  const extra = files.filter((f) => !f.slot || !sp.up.some((u) => u.n === f.slot));
  return (
    <div class="fblock">
      <h4><Icon n="doc" s={15} />Документы шага</h4>
      <div class="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr', gap: 18 }}>
        <Col h="Получено на вход" sub="документы предыдущих шагов работы">
          {input.length ? input.map((d) => <FileChip name={d.name} auto={d.auto} by={`${d.auto ? '' : d.author + ' · '}${fmtWhen(d.t, s.clock)}`} onClick={() => setDoc(d)} />)
            : <FileChip name="Исходные данные для анализа" auto by="ABAI БД 2.0 · замеры, закачка, ГДИС" onClick={() => setDoc({ name: 'Исходные данные для анализа', step: 'Данные', author: 'ABAI БД 2.0' })} />}
        </Col>
        <Col h="Сформирует система" sub="автоматически, после вашего действия">
          {sp.auto.length ? sp.auto.map((d) => <FileChip name={d} auto by="при завершении шага" />) : <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>—</Typography>}
        </Col>
        <Col h="Загружает исполнитель" sub={sp.up.some((u) => u.req) ? 'обязательные документы нужны для завершения' : 'при необходимости'}>
          {sp.up.map((u) => {
            const f = files.find((x) => x.slot === u.n);
            return f ? (
              <Stack direction="row" spacing={0.5} alignItems="center" sx={{ width: '100%', '& > :first-child': { flex: 1, minWidth: 0 } }}><FileChip name={f.name} ext={(f.name.split('.').pop() || 'pdf').toLowerCase().slice(0, 4)} by={`${u.n} · ${f.size}`} onClick={() => setDoc({ ...f, user: true, file: f.name, step: act.title, author: ROLES[f.role]?.name })} /><Button size="small" sx={{ minWidth: 0, px: 1, color: 'text.secondary' }} onClick={() => del(f)} title="Удалить">✕</Button></Stack>
            ) : (
              <Box sx={{ width: '100%', border: `1px dashed ${u.req ? 'var(--abai-ui-warning)' : 'var(--line3)'}`, borderRadius: '9px', px: 1.25, py: 1, bgcolor: u.req ? 'var(--warn-soft)' : 'transparent' }} className={u.req ? 'req-missing' : ''}>
                <Typography sx={{ fontSize: 13, fontWeight: 550 }}>{u.n}</Typography>
                {slot === u.n && <LinearProgress sx={{ mt: 0.75, height: 4, borderRadius: 9 }} />}
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }}>
                  <Button size="small" variant="outlined" startIcon={<Icon n="link" s={13} />} onClick={() => pick(u.n)} className="slot-btn" disabled={slot !== null}>{slot === u.n ? 'Загрузка…' : 'Загрузить'}</Button>
                  <Typography sx={{ fontSize: 12, color: u.req ? 'warning.dark' : 'text.secondary' }}>{u.req ? 'обязательно' : 'по желанию'}</Typography>
                </Stack>
              </Box>
            );
          })}
          {extra.map((f) => <Stack direction="row" spacing={0.5} alignItems="center" sx={{ width: '100%', '& > :first-child': { flex: 1, minWidth: 0 } }}><FileChip name={f.name} ext={(f.name.split('.').pop() || 'pdf').toLowerCase().slice(0, 4)} by={f.size} onClick={() => setDoc({ ...f, user: true, file: f.name, step: act.title, author: ROLES[f.role]?.name })} /><Button size="small" sx={{ minWidth: 0, px: 1, color: 'text.secondary' }} onClick={() => del(f)}>✕</Button></Stack>)}
          {slot === '__extra' && <LinearProgress sx={{ width: '100%', height: 4, borderRadius: 9 }} />}
          <Button size="small" startIcon={<Icon n="link" s={13} />} onClick={() => pick(null)} disabled={slot !== null}>{slot === '__extra' ? 'Загрузка…' : 'Прикрепить файл'}</Button>
        </Col>
      </div>
      <TextField size="small" fullWidth multiline minRows={2} label="Комментарий" placeholder="Комментарий увидят следующие участники работы" value={note} onChange={(e) => setNote(e.target.value)} sx={{ mt: 2 }} />
      <DocDialog doc={doc} onClose={() => setDoc(null)} />
    </div>
  );
}

// Что произойдёт после действия
export function AfterStep({ wid, aid }) {
  const f = flowOf(wid, aid);
  if (!f?.after) return null;
  const a = f.after;
  return (
    <div class="fblock" style={{ background: 'var(--surface)' }}>
      <h4><Icon n="arrow" s={15} />После вашего действия</h4>
      <Stack direction="row" spacing={1.25} alignItems="flex-start">
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontSize: 14 }}>{a.t}</Typography>
          {a.eng && <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ mt: 0.75 }}>{a.eng.map(([k, t]) => <EngChip k={k} t={t} />)}</Stack>}
        </Box>
        {a.next && <Chip size="small" variant="outlined" label={`Далее: ${a.next}`} sx={{ fontWeight: 600 }} />}
      </Stack>
    </div>
  );
}

// ---------- Документы и хронология работы ----------
export function allDocs(s, wid, proc) {
  const runs = Object.values(s.runs).filter((r) => r.chain === wid && (!proc || r.proc === proc));
  const out = [];
  for (const r of runs) for (const h of r.hist) {
    if (!h.code) continue;
    const n = nodeOf(r.proc, h.n);
    if (!n) continue;
    const info = SYS_INFO[`${r.proc}/${h.code}`];
    for (const d of stepDocsOut(r.proc, h.code, n)) out.push({ name: d, step: titleFor(r, n, s), t: h.t, author: h.auto ? 'Система' : ROLES[h.by || n.role]?.name || '—', auto: true, by: h.auto ? null : ROLES[h.by || n.role]?.name, src: info ? info.eng.map(([k, t]) => t || ENG[k]?.t).join(', ') : '' });
  }
  for (const f of s.files || []) if (f.wid === wid && (!proc || (WORKS[wid].acts[f.aid]?.do || []).some((x) => x.startsWith(proc + ':')))) out.push({ ...f, user: true, file: f.name, step: WORKS[wid].acts[f.aid]?.title, author: ROLES[f.role]?.name });
  return out.sort((a, b) => a.t - b.t);
}

export function ProcessFiles({ s, wid, proc }) {
  const [doc, setDoc] = useState(null);
  const docs = allDocs(s, wid, proc);
  if (!docs.length) return <Typography sx={{ p: 2.5, fontSize: 14, color: 'text.secondary' }}>Документов пока нет</Typography>;
  return (
    <>
      <Table size="small" className="tbl">
        <TableHead><TableRow><TableCell>Документ</TableCell><TableCell>Шаг</TableCell><TableCell>Автор</TableCell><TableCell>Дата</TableCell></TableRow></TableHead>
        <TableBody>{[...docs].reverse().map((d) => (
          <TableRow className="click" onClick={() => setDoc(d)}>
            <TableCell sx={{ maxWidth: 340 }}><FileChip name={d.file || d.name} auto={d.auto} by={d.user ? (d.slot || 'загружен пользователем') : null} ext={d.user ? (d.name.split('.').pop() || 'pdf').toLowerCase().slice(0, 4) : undefined} /></TableCell>
            <TableCell sx={{ fontSize: 13 }}>{d.step}</TableCell>
            <TableCell sx={{ fontSize: 13, whiteSpace: 'nowrap' }}>{d.auto ? <Stack direction="row" spacing={0.5} alignItems="center" sx={{ width: '100%', '& > :first-child': { flex: 1, minWidth: 0 } }}><Icon n="gear" s={13} c="var(--mu)" /><span>Система</span></Stack> : d.author}{d.src && <div class="xs mu">{d.src}</div>}</TableCell>
            <TableCell sx={{ fontSize: 13, whiteSpace: 'nowrap' }}>{fmtWhen(d.t, s.clock)}</TableCell>
          </TableRow>
        ))}</TableBody>
      </Table>
      <DocDialog doc={doc} onClose={() => setDoc(null)} />
    </>
  );
}

export function Chronology({ s, wid, proc }) {
  const [doc, setDoc] = useState(null);
  const runs = Object.values(s.runs).filter((r) => r.chain === wid && (!proc || r.proc === proc));
  const ev = [];
  const sig = (s.signals || []).find((g) => g.starts === wid);
  if (sig && !proc) ev.push({ t: sig.at, sys: true, title: sig.title, sub: sig.src, eng: [] });
  for (const r of runs) for (const h of r.hist) {
    if (!h.code) continue;
    const n = nodeOf(r.proc, h.n);
    if (!n) continue;
    const info = SYS_INFO[`${r.proc}/${h.code}`];
    const act = Object.entries(WORKS[wid].acts).find(([, a]) => a.do[0] === `${r.proc}:${h.code}`);
    ev.push({ t: h.t, sys: !!h.auto, role: h.by || n.role, title: act ? act[1].title : titleFor(r, n, s), step: n.title, eng: info?.eng || [], docs: stepDocsOut(r.proc, h.code, n), note: act ? s.notes?.[`${wid}:${act[0]}`] : null, aid: act?.[0] });
  }
  for (const f of s.files || []) if (f.wid === wid && (!proc || (WORKS[wid].acts[f.aid]?.do || []).some((x) => x.startsWith(proc + ':')))) ev.push({ t: f.t + 1, role: f.role, title: f.slot ? `Загружен документ: ${f.slot}` : 'Прикреплён файл', file: f, eng: [] });
  ev.sort((a, b) => a.t - b.t);
  const day = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  let last = '';
  return (
    <Box sx={{ px: 2.5, py: 1.5 }}>
      {ev.map((e) => {
        const d = day(e.t);
        const head = d !== last ? (last = d) : null;
        return (
          <>
            {head && <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '.05em', mt: 1.5, mb: 0.5 }}>{head}</Typography>}
            <Stack direction="row" spacing={1.5} sx={{ py: 1, borderTop: '1px solid var(--line2)' }}>
              <Typography className="num" sx={{ fontSize: 12.5, color: 'text.secondary', width: 42, flexShrink: 0, pt: 0.5 }}>{new Date(e.t).toTimeString().slice(0, 5)}</Typography>
              {e.sys ? <Box sx={{ width: 26, height: 26, borderRadius: '8px', bgcolor: 'var(--line2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'var(--ink2)' }}><Icon n="gear" s={14} /></Box> : <Avatar role={e.role} s={26} />}
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{e.title}</Typography>
                <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mt: 0.25 }}>
                  <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>{e.sys ? 'Система' : ROLES[e.role]?.name}{e.sub ? ` · ${e.sub}` : ''}</Typography>
                  {e.eng.map(([k, t]) => <EngChip k={k} t={t} />)}
                </Stack>
                {e.note && <Typography sx={{ fontSize: 13, mt: 0.5, px: 1.25, py: 0.75, bgcolor: 'var(--hover)', borderRadius: '8px', color: 'var(--ink2)' }}>«{e.note}»</Typography>}
                {(e.docs?.length > 0 || e.file) && <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ mt: 0.75 }}>
                  {(e.docs || []).map((dn) => <FileChip name={dn} auto onClick={() => setDoc({ name: dn, step: e.title, author: e.sys ? 'Система' : ROLES[e.role]?.name, t: e.t })} />)}
                  {e.file && <FileChip name={e.file.name} ext={(e.file.name.split('.').pop() || 'pdf').toLowerCase().slice(0, 4)} by={[e.file.slot, e.file.size].filter(Boolean).join(' · ')} onClick={() => setDoc({ ...e.file, user: true, file: e.file.name, step: 'Вложение', author: ROLES[e.file.role]?.name })} />}
                </Stack>}
              </Box>
            </Stack>
          </>
        );
      })}
      <DocDialog doc={doc} onClose={() => setDoc(null)} />
    </Box>
  );
}

export function WorkRecord({ s, wid, proc }) {
  const [tab, setTab] = useState('chron');
  const n = allDocs(s, wid, proc).length;
  return (
    <section class="card" style={{ overflow: 'hidden' }}>
      <MTabs value={tab} onChange={(e, v) => setTab(v)} sx={{ px: 1.5 }}>
        <Tab value="chron" label="Хронология" />
        <Tab value="files" label={`Файлы процесса · ${n}`} />
      </MTabs>
      {tab === 'chron' ? <Chronology s={s} wid={wid} proc={proc} /> : <ProcessFiles s={s} wid={wid} proc={proc} />}
    </section>
  );
}
