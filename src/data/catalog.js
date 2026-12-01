// Справочники прототипа: роли (дорожки BPMN ЭМГ TO-BE), цифровые двойники, системы, ИИ.
import BPMN from './bpmn.json';
import AIDATA from './ai.json';

const AI = AIDATA.items;
export const AI_META = { drv: AIDATA.drv, pstage: AIDATA.pstage, verd: AIDATA.verd, source: AIDATA.source };
export { BPMN, AI };

// ---------- Роли: строго по дорожкам BPMN ЭМГ TO-BE ----------
export const ROLES = {
  cio: {
    id: 'cio', short: 'ЦИО', name: 'ЦИО ЭМГ', ini: 'ЦИ', color: '#1f5fd1',
    org: 'Центр интегрированных операций · АО «Эмбамунайгаз»',
    desc: 'Оперативное управление активом: мониторинг добычи и фонда, отклонения, сценарии на модели, решения в одном окне.',
  },
  dzo: {
    id: 'dzo', short: 'Департаменты', name: 'Департаменты ЭМГ', ini: 'ДП', color: '#0f8a6a',
    org: 'Производственные департаменты · АО «Эмбамунайгаз»',
    desc: 'Владельцы процессов: добыча, разработка, бурение и ремонт скважин, капитальное строительство. Экспертиза, утверждение, контрактование.',
  },
  ngdu: {
    id: 'ngdu', short: 'НГДУ', name: 'НГДУ «Кайнармунайгаз»', ini: 'НГ', color: '#b86b12',
    org: 'Нефтегазодобывающее управление · АО «Эмбамунайгаз»',
    desc: 'Промысел: первичные данные и замеры, исполнение мероприятий, вывод скважин на режим.',
  },
  kmg: {
    id: 'kmg', short: 'КМГ', name: 'КМГ', ini: 'КМ', color: '#0b2c5c',
    org: 'Корпоративный центр · АО НК «КазМунайГаз»',
    desc: 'Портфель ДЗО: целевые ориентиры, утверждение программ и модели данных, сводная картина по активам.',
  },
  kmgi: {
    id: 'kmgi', short: 'КМГИ', name: 'КМГИ', ini: 'КИ', color: '#6a4bc4',
    org: 'ТОО «КМГ Инжиниринг»',
    desc: 'Методология и сложные расчёты: экспертиза моделей, дизайнов оборудования и проектных решений.',
  },
  contractor: {
    id: 'contractor', short: 'Подрядчик', name: 'Подрядчик', ini: 'ПО', color: '#8a5a2b',
    org: 'Подрядные и сервисные организации',
    desc: 'Бурение, ремонт скважин, поставка и сервис оборудования: суточные сводки, планы работ, акты.',
  },
  pi: {
    id: 'pi', short: 'Проектный институт', name: 'Проектный институт', ini: 'ПИ', color: '#2b7a9e',
    org: 'Проектная организация',
    desc: 'Проектные документы, геолого-гидродинамические модели, технические проекты на бурение.',
  },
};
export const ROLE_ORDER = ['cio', 'dzo', 'ngdu', 'kmg', 'kmgi', 'contractor', 'pi'];
export const EXT = { id: 'ext', short: 'Внешние', name: 'Внешние органы и организации', color: '#7a8699' };
export const roleOf = (id) => ROLES[id] || EXT;

// ---------- Цифровые двойники (порядок: скважина → пласт → добыча → наземная инфраструктура) ----------
export const TWINS = {
  well: {
    id: 'well', name: 'ЦД скважины', icon: 'well', color: '#1f5fd1',
    tag: 'Бурение и ремонты — от заявки до акта',
    owner: 'Отдел строительства и ремонта скважин ЦИО',
    procs: ['Б1', 'Б2', 'Б3', 'Д4'],
    modules: ['drill', 'drillprog', 'tkrs', 'gno'],
  },
  plast: {
    id: 'plast', name: 'ЦД пласта', icon: 'plast', color: '#b8741a',
    tag: 'Где бурить, какие ГТМ, как закачивать',
    owner: 'Отдел оптимизации ЦИО',
    procs: ['Г1', 'Г1.1', 'Г2', 'Г3', 'Г3.1', 'Г3.2', 'Г3.3', 'Р1', 'Р2', 'Р3', 'Р4', 'Р5'],
    modules: ['crns', 'uz', 'gtm', 'grr'],
  },
  prod: {
    id: 'prod', name: 'ЦД добычи', icon: 'prod', color: '#0f8a6a',
    tag: 'Сверяет добычу с планом, находит недоборы',
    owner: 'Служба управления добычей ЦИО',
    procs: ['Д1', 'Д2', 'Д3', 'Д5'],
    modules: ['pdim', 'tr'],
  },
  infra: {
    id: 'infra', name: 'ЦД наземной инфраструктуры', icon: 'infra', color: '#6a4bc4',
    tag: 'Где сеть ограничивает добычу, какие трубопроводы требуют внимания',
    owner: 'Отдел технического состояния наземной инфраструктуры ЦИО',
    procs: ['КС1', 'КС2', 'КС3', 'Д6'],
    modules: ['infra', 'pipe'],
  },
};
export const TWIN_ORDER = ['well', 'plast', 'prod', 'infra'];
export const DATA_LAYER = {
  id: 'data', name: 'Единые данные', tag: 'Один путь данных: промысел → MES → КХД → ABAI',
  modules: ['bd', 'khd', 'vitrina'],
};

export const DIRS = { geo: 'Геология', dev: 'Разработка', well: 'Бурение и ВСР', prod: 'Добыча', cs: 'Капитальное строительство' };

// ---------- Системы ----------
// group: abai — продукт ABAI (заменяемый продукт Nedra — в скобках), data — единые данные,
// corp — корпоративные системы, field — промысловые системы, eng — инженерное ПО
export const SYSTEMS = {
  bd: { name: 'ABAI БД 2.0', group: 'data', desc: 'Единая база производственных данных: фонд, замеры, режимы, ремонты, паспорта скважин.' },
  khd: { name: 'КХД', group: 'data', desc: 'Корпоративное хранилище данных: интеграция MES, промысловых систем и ABAI.' },
  vitrina: { name: 'Витрина данных', group: 'data', desc: 'Проверенные данные со статусом качества для смежных процессов и отчётности.' },
  pdim: { name: 'ABAI ЦД добычи', nedra: 'Nedra Digital Twin', group: 'abai', twin: 'prod', desc: 'Мониторинг добычи и фонда, автоматическое выявление отклонений, структура потерь, сценарии.' },
  tr: { name: 'ABAI Технологический режим 2.0', group: 'abai', twin: 'prod', desc: 'Технологический режим работы скважин, прогноз дебита.' },
  gno: { name: 'ABAI Подбор ГНО', group: 'abai', twin: 'well', desc: 'Подбор глубинно-насосного оборудования и формирование дизайна под скважину.' },
  tkrs: { name: 'ABAI Цифровой мониторинг ТКРС', nedra: 'Nedra WWO', group: 'abai', twin: 'well', desc: 'Ремонт скважин от плана и графика бригад до акта: ход работ, бригадо-часы, отклонения.' },
  drill: { name: 'ABAI Цифровое бурение', nedra: 'Nedra RTM', group: 'abai', twin: 'well', desc: 'Бурение онлайн: параметры в реальном времени, риски осложнений, суточные сводки.' },
  drillprog: { name: 'ABAI Программа бурения', group: 'abai', twin: 'well', desc: 'Программа бурения, проектные решения и техпроекты на скважины.' },
  crns: { name: 'ABAI ЦРНС 2.0', nedra: 'Nedra NUMEX', group: 'abai', twin: 'plast', desc: 'Сценарии разработки, перспективные точки бурения, экономика вариантов.' },
  uz: { name: 'ABAI УЗ 2.0', nedra: 'Nedra Optimize', group: 'abai', twin: 'plast', desc: 'Управление заводнением: ячейки, межскважинные связи; оптимизация закачки на гидродинамической модели — перераспределение закачки, контроль по компенсации отбора, ввод из бездействия, перевод в ППД.' },
  gtm: { name: 'ABAI ПиАЭГТМ 2.0', group: 'abai', twin: 'plast', desc: 'Планирование и анализ эффективности ГТМ: кандидаты, программа, факт.' },
  grr: { name: 'ABAI Контур ГРР', group: 'abai', twin: 'plast', desc: 'Геологоразведочные работы: проекты, данные, интерпретация, отчёты.' },
  infra: { name: 'ABAI Наземная инфраструктура', nedra: 'Nedra INFRAPLAN', group: 'abai', twin: 'infra', desc: 'Концептуальное проектирование обустройства: кусты, сети, гидравлика, экономика.' },
  pipe: { name: 'ABAI Целостность трубопроводов', nedra: 'Nedra PIPE', group: 'abai', twin: 'infra', desc: 'Паспорта трубопроводов, риски, программа надёжности.' },
  llm: { name: 'ABAI LLM', group: 'abai', desc: 'Языковая модель ABAI: поиск по документам, черновики, проверка полноты.' },
  geoai: { name: 'KMG Geo AI', group: 'abai', desc: 'Поиск и анализ по геологическим фондам.' },
  sed: { name: 'СЭД', group: 'corp', desc: 'Система электронного документооборота (Documentolog).' },
  sap: { name: 'SAP ERP', group: 'corp', desc: 'Учёт, МТР, затраты.' },
  toro: { name: 'SAP ТОРО', group: 'corp', desc: 'Техническое обслуживание и ремонт оборудования.' },
  procu: { name: 'PROCU', group: 'corp', desc: 'Закупки и контрактование.' },
  isez: { name: 'ИСЭЗ «Самрук-Казына»', group: 'corp', desc: 'Электронные закупки Фонда.' },
  avr: { name: 'АВР+', group: 'corp', desc: 'Акты выполненных работ.' },
  end: { name: 'ЭНД', group: 'corp', desc: 'Электронный наряд-допуск.' },
  uto: { name: 'ИС УТО', group: 'corp', desc: 'Управление транспортом и спецтехникой.' },
  prim: { name: 'Primavera', group: 'corp', desc: 'Календарно-сетевое планирование.' },
  egsu: { name: 'ЕГСУ', group: 'corp', desc: 'Государственная отчётность недропользователя.' },
  gov: { name: 'Государственные порталы', group: 'corp', desc: 'eLicense, ЕГКН, государственные порталы.' },
  ckrr: { name: 'Цифровой ЦКРР', group: 'corp', desc: 'Рассмотрение проектных документов ЦКРР.' },
  sdmo: { name: 'СДМО', group: 'field', desc: 'Система дистанционного мониторинга объектов.' },
  im: { name: 'ИМ', group: 'field', desc: 'Информационный мониторинг промысла.' },
  del: { name: 'АПК ДЭЛ-140/150', group: 'field', desc: 'Регистрация параметров ремонта на агрегате.' },
  tumar: { name: 'TUMAR', group: 'field', desc: 'Видеоаналитика: распознавание операций и простоев.' },
  mob: { name: 'Мобильный обходчик', group: 'field', desc: 'Мобильный обход объектов.' },
  petrel: { name: 'Petrel', group: 'eng' }, tnav: { name: 'tNavigator', group: 'eng' }, eclipse: { name: 'Eclipse', group: 'eng' },
  intersect: { name: 'Intersect', group: 'eng' }, techlog: { name: 'Techlog', group: 'eng' }, kingdom: { name: 'Kingdom', group: 'eng' },
  hrs: { name: 'Hampson-Russell', group: 'eng' }, ip: { name: 'Interactive Petrophysics', group: 'eng' },
  landmark: { name: 'Landmark', group: 'eng' }, starsteer: { name: 'StarSteer', group: 'eng' }, pvt: { name: 'PVTSim', group: 'eng' },
  spark: { name: 'Spark', group: 'eng' }, ofm: { name: 'OFM', group: 'eng' }, unisim: { name: 'UniSim', group: 'eng' },
  hysys: { name: 'Aspen HYSYS', group: 'eng' }, pipesim: { name: 'PipeSim', group: 'eng' }, autocad: { name: 'AutoCAD', group: 'eng' },
  questor: { name: 'QUESTOR', group: 'eng' }, abc4: { name: 'ABC-4', group: 'eng' },
  other: { name: 'Прочие системы', group: 'corp' },
};
export const sysLabel = (id) => {
  const s = SYSTEMS[id];
  return s ? (s.nedra ? `${s.name} (${s.nedra})` : s.name) : id;
};

// Сырое имя хранилища из BPMN → id систем (одна подпись может содержать несколько систем)
const SYS_RX = [
  [/^ИИ|^ML|Макроэкономическая|Расч[её]тный модуль/i, null], // ИИ — по матрице ИИ, не как система
  [/ABAI БД|^ABAI БД$/i, 'bd'],
  [/ПДиМ|ПДИМ|ПДиД|Цифровой Двойник\s*$|двойник добычи|Green Data/i, 'pdim'],
  [/ТР 2\.0/i, 'tr'],
  [/Подбор ГНО/i, 'gno'],
  [/ТКРС|WWO/i, 'tkrs'],
  [/Цифровое бурение|RTM/i, 'drill'],
  [/Программа бурения/i, 'drillprog'],
  [/ЦРНС/i, 'crns'],
  [/УЗ 2\.0/i, 'uz'],
  [/П[иА]+[ЭА]+ГТМ|ПиЭАГТМ/i, 'gtm'],
  [/Контур ГРР|Специализированное хранилище СРР|Геопоиск/i, 'grr'],
  [/Наземная инфраструктура|наземной инфр|INFRAPLAN/i, 'infra'],
  [/ABAI LLM/i, 'llm'],
  [/KMG Geo AI/i, 'geoai'],
  [/KMG AI SAP/i, null],
  [/КХД/i, 'khd'],
  [/Витрина/i, 'vitrina'],
  [/Documentolog|СЭД/i, 'sed'],
  [/SAP ТОРО/i, 'toro'],
  [/SAP/i, 'sap'],
  [/Procu|PROCU|Портал закупа/i, 'procu'],
  [/Самрук/i, 'isez'],
  [/AVR|АВР|ABP/i, 'avr'],
  [/ЭНД/i, 'end'],
  [/УТО/i, 'uto'],
  [/Primavera/i, 'prim'],
  [/ЕГСУ/i, 'egsu'],
  [/eLicense|ЕГКН|Гос\.портал|Интерактивная карта|лицензирование/i, 'gov'],
  [/ЦКРР/i, 'ckrr'],
  [/СДМО/i, 'sdmo'],
  [/^ИМ$/i, 'im'],
  [/ДЭЛ/i, 'del'],
  [/TUMAR|Tumar/i, 'tumar'],
  [/Мобильный обходчик|Solo Box/i, 'mob'],
  [/Petrel/i, 'petrel'], [/TNav|tNavigator/i, 'tnav'], [/Eclipse/i, 'eclipse'], [/Intersect/i, 'intersect'],
  [/Techlog/i, 'techlog'], [/Kingdom|kingdom/i, 'kingdom'], [/Hampson/i, 'hrs'], [/Interactive ?Petrophysics/i, 'ip'],
  [/Landmark|COMPASS|WellPlan/i, 'landmark'], [/StarSteer/i, 'starsteer'], [/PVT/i, 'pvt'], [/Spark/i, 'spark'],
  [/OFM/i, 'ofm'], [/UniSim/i, 'unisim'], [/Hysys/i, 'hysys'], [/Pipesim/i, 'pipesim'], [/AutoCAD/i, 'autocad'],
  [/QUESTOR/i, 'questor'], [/ABC-4/i, 'abc4'],
];
const sysCache = new Map();
export function normSys(raw) {
  if (sysCache.has(raw)) return sysCache.get(raw);
  const ids = [];
  const parts = /^ИИ|^ML/.test(raw) ? [raw] : raw.replace(/\([^)]*\)/g, ' ').split(/,|\s\/\s|\/(?=[A-Za-zА-Яа-я])/);
  for (const p0 of parts) {
    const p = p0.trim();
    if (!p) continue;
    // «ABAI ЦРНС 2.0 + УЗ 2.0» — две системы
    const sub = /ЦРНС 2\.0 \+ УЗ/.test(p) ? ['ЦРНС', 'УЗ 2.0'] : [p];
    for (const s of sub) {
      const hit = SYS_RX.find(([rx]) => rx.test(s));
      const id = hit ? hit[1] : 'other';
      if (id && !ids.includes(id)) ids.push(id);
    }
  }
  sysCache.set(raw, ids);
  return ids;
}

// ---------- Процессы ----------
export const PROC = Object.fromEntries(BPMN.map((p) => [p.code, p]));
export const PROC_LIST = BPMN;
export const twinOfProc = (code) => TWIN_ORDER.find((t) => TWINS[t].procs.includes(code)) || null;

// Короткие понятные названия для интерфейса (полное — из BPMN)
export const PROC_SHORT = {
  'Д1': 'Качество производственных данных',
  'Д2': 'Мониторинг добычи и отклонения',
  'Д3': 'Потенциал и интегрированная модель актива',
  'Д4': 'Подбор погружного оборудования',
  'Д5': 'Энергоэффективность',
  'Д6': 'Надёжность трубопроводов',
  'Б1': 'Подготовка скважины к бурению',
  'Б2': 'Строительство и ввод скважины',
  'Б3': 'Ремонт скважин',
  'Р1': 'Выбор системы разработки',
  'Р2': 'Программа ГТМ',
  'Р3': 'Среднесрочный профиль добычи',
  'Р4': 'Оптимизация системы ППД',
  'Р5': 'Геолого-гидродинамическая модель',
  'Г1': 'Получение контракта на недропользование',
  'Г1.1': 'Геологическая оценка актива',
  'Г2': 'Программа ГРР по контракту',
  'Г3': 'Доразведка месторождений',
  'Г3.1': 'Полевые сейсморазведочные работы',
  'Г3.2': 'Обработка сейсмических данных',
  'Г3.3': 'Интерпретация сейсмических данных',
  'КС1': 'Концептуальное проектирование обустройства',
  'КС2': 'Предпроектная подготовка',
  'КС3': 'Среднесрочная программа бурения и КС',
};
export const procName = (code) => PROC_SHORT[code] || PROC[code]?.title || code;

// ---------- ИИ: привязка к шагам по матрице «ИИ × процессы» ----------
const AI_PROC = { 'Г2.1': 'Г3.1', 'Г2.2': 'Г3.2', 'Г2.3': 'Г3.3' }; // нумерация ИИ-карты → файлы BPMN
export const AI_STATUS = {
  'Работает для ЭМГ': { key: 'prod', label: 'Работает для ЭМГ', tone: 'ok' },
  'Тест, внедрение или условно': { key: 'test', label: 'Тест / внедрение', tone: 'info' },
  'Не настроено для ЭМГ': { key: 'cfg', label: 'Не настроено для ЭМГ', tone: 'warn' },
  'Статус не подтверждён': { key: 'unk', label: 'Статус не подтверждён', tone: 'muted' },
  'Не внедрено в ЭМГ': { key: 'plan', label: 'Целевое, не внедрено', tone: 'muted' },
};
export const AI_BY_STEP = {};
for (const a of AI) {
  a.st = AI_STATUS[a.status] || { key: 'unk', label: a.status, tone: 'muted' };
  for (const [pc, sc] of a.refs) {
    const k = `${AI_PROC[pc] || pc}/${sc}`;
    (AI_BY_STEP[k] = AI_BY_STEP[k] || []).push(a);
  }
}
export const aiOf = (proc, code) => AI_BY_STEP[`${proc}/${code}`] || [];
export const AI_BY_CODE = Object.fromEntries(AI.map((a) => [a.code, a]));
// Описание действия ИИ на конкретном шаге (из ИИ-карты)
export const aiStep = (a, proc, code) => (a.stepInfo || []).find((x) => (AI_PROC[x.p] || x.p) === proc && x.num === code);
export const AI_OWNER = { k: 'KMG Digital', n: 'Nedra', v: 'Вендор' };
export const aiProcCode = (pc) => AI_PROC[pc] || pc;

// ---------- Производные по шагам ----------
export const isTask = (n) => n.kind === 'task';
export function stepSystems(n) {
  const ids = [];
  for (const raw of n.sys || []) for (const id of normSys(raw)) if (!ids.includes(id)) ids.push(id);
  return ids;
}
export const isAuto = (n) => n.type === 'serviceTask';

// Сводка по процессу: шаги, в ИС, автоматически, ИИ, роли
export function procStats(p) {
  const t = p.nodes.filter(isTask);
  const inIS = t.filter((n) => stepSystems(n).length > 0).length;
  const auto = t.filter(isAuto).length;
  const ai = new Set(t.flatMap((n) => aiOf(p.code, n.code).map((a) => a.code))).size;
  const roles = [...new Set(t.map((n) => n.role).filter((r) => r && r !== 'ext'))];
  return { steps: t.length, inIS, auto, ai, roles };
}

// Модули, которыми пользуется роль, — из систем на её шагах BPMN
export function modulesOfRole(role) {
  const cnt = {};
  for (const p of BPMN) for (const n of p.nodes) {
    if (!isTask(n) || n.role !== role) continue;
    for (const id of stepSystems(n)) {
      const s = SYSTEMS[id];
      if (s && (s.group === 'abai' || s.group === 'data')) cnt[id] = (cnt[id] || 0) + 1;
    }
  }
  return Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, n }));
}
export function procsOfRole(role) {
  return BPMN.filter((p) => p.nodes.some((n) => isTask(n) && n.role === role)).map((p) => p.code);
}
