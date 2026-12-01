import { useState } from 'preact/hooks';
import { Card, Kpi, Badge, Btn, Avatar, Tabs, Link, Empty, AiBadge, fmtNum, fmtWhen, Spr, isSpr } from './kit.jsx';
import { Icon } from './icons.jsx';
import { Field3D, wellStatuses, STATUS_LABEL, wellNow } from './Field3D.jsx';
import { STATUS_COLOR } from '../three/scene.js';
import { LineChart } from './chart.jsx';
import { TWINS, DATA_LAYER, SYSTEMS, sysLabel, PROC, procName, procStats, AI, ROLES } from '../data/catalog.js';
import { st, role } from '../state.js';
import { nodeOf } from '../engine/exec.js';
import { GEO, WELL, FIELD, fieldStats, NEW_WELL } from '../data/field.js';
import { objOf, OBJ, heroDaily, heroAfter } from '../data/story.js';
import { RunList } from './Home.jsx';
import { p4State } from './chain.js';
import { go } from '../router.js';

const GIVES = {
  well: ['ЦИО ведёт мониторинг бурения и ремонтов круглосуточно и отвечает за ремонт скважин целиком', 'Бурение онлайн: параметры, риски осложнений и суточные сводки — автоматически', 'Ремонт от кандидата до акта в одной системе: график бригад, ход работ, акт выполненных работ', 'Подбор насосного оборудования по данным скважины и истории отказов'],
  plast: ['Постоянно действующая геолого-гидродинамическая модель — инструмент ключевых решений', 'Планирование от потенциала, а не от достигнутого', 'Единая мастер-модель для ЭМГ и КМГИ', 'Сценарии разработки, ГТМ и закачки с экономикой варианта'],
  prod: ['ЦИО — оперативное управление добычей в одном окне', 'Отклонения выявляются автоматически, с причиной и структурой потерь', 'Отчётность формируется из ЦД добычи без ручного сбора', 'Интегрированная модель актива: потенциал и ограничения'],
  infra: ['Концептуальное проектирование обустройства ведёт ЦИО', 'Целостная модель «пласт — скважина — трубопровод» в бизнес-плане', 'Паспорта и риски трубопроводов, программа надёжности', 'Где сеть ограничивает добычу'],
  data: ['Один путь данных: промысел (SCADA, АГЗУ, ИСУ) → MES → КХД → ABAI', 'Проверенные данные со статусом качества для всех двойников', 'Ручной перенос данных и сводки по почте уходят'],
};
const AI_PROC = { 'Г2.1': 'Г3.1', 'Г2.2': 'Г3.2', 'Г2.3': 'Г3.3' };

function twinKpis(id, s) {
  const f = fieldStats();
  const runs = Object.values(s.runs).filter((r) => r.status === 'active');
  const n = (p) => runs.filter((r) => r.proc === p).length;
  switch (id) {
    case 'well': return [{ label: 'Скважины в ремонте', value: f.repair, foot: `ремонтов в работе в системе: ${n('Б3')}` }, { label: 'Подбор ГНО в работе', value: n('Д4'), foot: 'ABAI Подбор ГНО' }, { label: 'Бурение онлайн', value: '1', unit: 'скв.', foot: 'скв. 4521 · горизонтальный ствол' }, { label: 'Техпроекты', value: n('Б1'), foot: 'скв. 4530 · проектный институт' }];
    case 'plast': return [{ label: 'Нагнетательные скважины', value: f.inj, foot: 'расходомеры — на 45 из 61' }, { label: 'ГГДМ В. Молдабек', value: 'Адаптация', foot: 'актуализация 2026' }, { label: 'Программа ГТМ 2027', value: 'Проект', foot: 'на согласовании' }, { label: 'ИИ работает для ЭМГ', value: 3, foot: 'ЦРНС, KMG AI SAP, ЭНД' }];
    case 'prod': return [{ label: 'Добыча нефти за сутки', value: fmtNum(f.qO), unit: 'т', foot: `жидкости ${fmtNum(f.qL)} м³` }, { label: 'Фонд в работе', value: f.work, unit: `из ${f.prod}`, foot: `в ремонте ${f.repair}, простой ${f.stop}` }, { label: 'Отклонения', value: f.warn, foot: 'выявлены автоматически' }, { label: 'Телеметрия ИСУ', value: 371, unit: 'из 372', foot: 'датчики давления — 27' }];
    case 'infra': return [{ label: 'АГЗУ', value: GEO.agzu.length, foot: 'замер дебита раз в 5 минут' }, { label: 'ДНС / КНС', value: '1 / 1', foot: 'ДНС-1, КНС-1' }, { label: 'Диагностика трубопроводов', value: n('Д6'), foot: 'коллектор АГЗУ-7 — ДНС-1' }, { label: 'Проекты обустройства', value: n('КС1'), foot: 'участок «Юго-Восток»' }];
    default: return [{ label: 'Телеметрия ИСУ', value: '99', unit: '%', foot: '371 из 372 добывающих' }, { label: 'Датчики давления', value: '7,3', unit: '%', foot: '27 скважин · главный пробел' }, { label: 'Расходомеры нагнетательных', value: '73,8', unit: '%', foot: '45 из 61' }, { label: 'Передача в ABAI', value: '3', unit: 'раза/сут', foot: 'сейчас · цель — онлайн через КХД' }];
  }
}

const VIEW = { well: 'well', plast: 'plast', prod: 'prod', infra: 'infra', data: 'overview' };

export function TwinPage({ id }) {
  const s = st.value;
  const T = id === 'data' ? { ...DATA_LAYER, icon: 'data', color: '#128458', owner: 'Служба данных ЦИО · КМГИ', procs: ['Д1'] } : TWINS[id];
  const [focus, setFocus] = useState(id === 'well' ? 'w4521' : 'w2117');
  const [view, setView] = useState(id === 'plast' ? 'blk' : VIEW[id]);
  const [layer, setLayer] = useState(id === 'plast' ? 'pres' : 'sat');
  const [cellsOn, setCellsOn] = useState(id === 'plast');
  const withWells = id === 'well' || id === 'prod';
  const pickWell = (wid) => {
    if (!WELL[wid]) { if (!wid.startsWith('cell:')) go(wid === 'blk3' ? '/object/blk3' : '/field?sel=' + wid); return; }
    setFocus(wid); setView('well');
    const m = document.querySelector('.main'); if (m) m.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const procs = (T.procs || []).filter((c) => PROC[c]);
  const ai = AI.filter((a) => a.refs.some(([p]) => procs.includes(AI_PROC[p] || p)));
  const runs = Object.values(s.runs).filter((r) => procs.includes(r.proc) && r.status === 'active');
  return (
    <div class="page">
      <div class="ph">
        <span class="av" style={{ width: 52, height: 52, borderRadius: 14, background: T.color }}><Icon n={T.icon} s={26} c="#fff" /></span>
        <div class="grow"><h1>{T.name}</h1><div class="lead">{T.tag}. Владелец — {T.owner}.</div></div>
      </div>
      <div class="twinhero" style={{ marginBottom: 18 }}>
        <Card pad0>
          <div style={{ padding: 14 }}>
            <Field3D mode={view} focus={focus} height={500} onPick={withWells ? pickWell : undefined} layer={layer} presK={p4State(s).k} cells={cellsOn}>
              {id === 'well' && <div class="tabs">
                <button class={view === 'well' && focus === 'w4521' ? 'on' : ''} onClick={() => { setFocus('w4521'); setView('well'); }}>Бурение · скв. 4521</button>
                <button class={view === 'well' && focus === 'w2117' ? 'on' : ''} onClick={() => { setFocus('w2117'); setView('well'); }}>Ремонт · скв. 2117</button>
                {view === 'well' && !['w4521', 'w2117'].includes(focus) && <button class="on">скв. {WELL[focus]?.num}</button>}
              </div>}
              {id === 'prod' && <div class="tabs">
                <button class={view === 'prod' ? 'on' : ''} onClick={() => setView('prod')}>Весь фонд</button>
                {view === 'well' && <button class="on">скв. {WELL[focus]?.num}</button>}
              </div>}
              {id === 'plast' && <>
                <div class="tabs"><button class={view === 'blk' ? 'on' : ''} onClick={() => setView('blk')}>Блок 3</button><button class={view === 'plast' ? 'on' : ''} onClick={() => setView('plast')}>Весь пласт</button></div>
                <div class="tabs"><button class={layer === 'pres' ? 'on' : ''} onClick={() => setLayer('pres')}>Изобары</button><button class={layer === 'sat' ? 'on' : ''} onClick={() => setLayer('sat')}>Нефтенасыщенность</button></div>
                <div class="tabs"><button class={cellsOn ? 'on' : ''} onClick={() => setCellsOn(!cellsOn)}>Ячейки заводнения</button></div>
              </>}
              {withWells && view === 'well' && <a class="btn sm" href={`#/object/${focus}`} style={{ background: 'rgba(255,255,255,.92)' }}>Карточка скв. {WELL[focus]?.num}</a>}
            </Field3D>
          </div>
        </Card>
        <div class="col" style={{ gap: 14 }}>
          <div class="grid g2" style={{ gap: 12 }}>{twinKpis(id, s).map((k) => <Kpi {...k} />)}</div>
          <Spr><Card title="Что даёт двойник">
            <div class="col" style={{ gap: 9 }}>
              {GIVES[id].map((g) => <div class="row" style={{ alignItems: 'flex-start' }}><Icon n="check" s={18} c="#128458" w={2.2} /><span style={{ fontSize: 14.5 }}>{g}</span></div>)}
            </div>
          </Card></Spr>
        </div>
      </div>
      {withWells && (
        <Card title="Фонд скважин" sub="Выберите скважину — модель покажет её в разрезе; «Карточка» открывает паспорт скважины" pad0 style={{ marginBottom: 18 }}>
          <WellTable onPick={pickWell} selected={view === 'well' ? focus : null} initial={id === 'well' ? 'att' : 'prod'} />
        </Card>
      )}
      <div class={`grid ${isSpr() ? 'g12' : ''}`} style={{ marginBottom: 18 }}>
        <Card title="Модули" sub="Продукты ABAI; заменяемый продукт Nedra — в скобках">
          <div class="col" style={{ gap: 10 }}>
            {T.modules.map((m) => {
              const sy = SYSTEMS[m];
              return (
                <div class="tile">
                  <span class="ic" style={{ background: '#e9f0fd', color: '#1f5fd1' }}><Icon n={sy.group === 'data' ? 'data' : 'layers'} /></span>
                  <div class="grow"><b>{sysLabel(m)}</b><span>{sy.desc}</span></div>
                </div>
              );
            })}
          </div>
        </Card>
        {isSpr() && <Card title="Процессы двойника" sub="Целевые процессы ЭМГ TO-BE: шаги, доля шагов в системах, автоматизация, ИИ" pad0>
          <table class="tbl" style={{ marginTop: 10 }}>
            <thead><tr><th>Процесс</th><th class="r">Шагов</th><th class="r">В системах</th><th class="r">Авто</th><th class="r">ИИ</th><th>Участники</th></tr></thead>
            <tbody>
              {procs.map((c) => {
                const x = procStats(PROC[c]);
                return (
                  <tr class="click" onClick={() => go('/process/' + encodeURIComponent(c))}>
                    <td><span class="bdg info" style={{ marginRight: 8 }}>{c}</span>{procName(c)}</td>
                    <td class="r num">{x.steps}</td>
                    <td class="r num">{Math.round((x.inIS / x.steps) * 100)}%</td>
                    <td class="r num">{x.auto}</td>
                    <td class="r num">{x.ai || '—'}</td>
                    <td><div class="row" style={{ gap: 3 }}>{x.roles.map((r) => <Avatar role={r} s={22} />)}</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>}
      </div>
      <div class={`grid ${isSpr() ? 'g2' : ''}`}>
        {isSpr() && <Card title="ИИ в процессах двойника" sub="Статусы для ЭМГ — по матрице ИИ × процессы KMG Digital" pad0>
          <div class="list" style={{ marginTop: 8 }}>
            {ai.length === 0 && <Empty>ИИ-элементов в процессах нет</Empty>}
            {ai.map((a) => (
              <a class="li" href={`#/ai/${encodeURIComponent(a.code)}`}><span class="ticon" style={{ background: '#f0ebfc', color: '#6544c7' }}><Icon n="ai" /></span><div class="grow"><div class="t">{a.name}</div><div class="s">{a.does || a.steps}</div></div><AiBadge a={a} /></a>
            ))}
          </div>
        </Card>}
        <Card title="Процессы в работе" pad0><RunList runs={runs} /></Card>
      </div>
    </div>
  );
}

export function FieldPage() {
  const [mode, setMode] = useState('overview');
  const f = fieldStats();
  const s = st.value;
  const ws = wellStatuses(s);
  const attention = GEO.wells.filter((w) => w.type === 'prod' && ['alarm', 'warn', 'repair'].includes(ws[w.id] || w.status));
  attention.sort((a, b) => (a.num === '2117' ? -1 : b.num === '2117' ? 1 : 0));
  return (
    <div class="page">
      <div class="ph"><div class="grow"><h1>Карта актива · {FIELD.name}</h1><div class="lead">Пласт, скважины, сеть сбора и наземные объекты в одной модели. Цвет скважины — состояние по данным ЦД добычи.</div></div>
        <Tabs value={mode} onChange={setMode} items={[['overview', 'Обзор'], ['prod', 'Добыча'], ['well', 'Скважина'], ['plast', 'Пласт'], ['infra', 'Наземная инфраструктура']]} />
      </div>
      <div class="grid" style={{ gridTemplateColumns: '1fr 360px' }}>
        <Card pad0><div style={{ padding: 14 }}><Field3D mode={mode} focus="w2117" height={640} /></div></Card>
        <div class="col" style={{ gap: 14 }}>
          <div class="grid g2" style={{ gap: 12 }}>
            <Kpi label="Добывающих" value={f.prod} foot={`в работе ${f.work}`} />
            <Kpi label="Нагнетательных" value={f.inj} foot="расходомеры — 45" />
            <Kpi label="Нефть, т/сут" value={fmtNum(f.qO)} foot="демонстрационные замеры" />
            <Kpi label="АГЗУ" value={GEO.agzu.length} foot="ДНС-1 · КНС-1" />
          </div>
          <Card title="Требуют внимания" pad0>
            <div class="list" style={{ maxHeight: 330, overflow: 'auto', marginTop: 8 }}>
              {attention.slice(0, 20).map((w) => {
                const k = ws[w.id] || w.status;
                return (
                  <a class="li" href={`#/object/${w.id}`} style={{ padding: '9px 16px' }}>
                    <span class="dot" style={{ background: STATUS_COLOR[k], width: 10, height: 10 }} />
                    <div class="grow"><div class="t" style={{ fontSize: 14 }}>скв. {w.num}</div><div class="s">{STATUS_LABEL[k]} · {w.gno} · {fmtNum(wellNow(w, k).qO, 1)} т/сут</div></div>
                    <Icon n="chev" s={15} c="#94a1b4" />
                  </a>
                );
              })}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

// Фонд скважин: фильтры, поиск, страницы. onPick — выбор строки (показать в 3D), кнопка «Карточка» — паспорт скважины
export function WellTable({ ids = null, onPick, selected, pageSize = 25, initial = 'att' }) {
  const s = st.value;
  const ws = wellStatuses(s);
  const [flt, setFlt] = useState(initial);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const stOf = (w) => ws[w.id] || (w.type === 'inj' ? 'inj' : w.status);
  const pool = [...GEO.wells, NEW_WELL].filter((w) => !ids || ids.has(w.id));
  const cnt = {
    att: pool.filter((w) => ['alarm', 'warn', 'repair', 'drill'].includes(stOf(w))).length,
    prod: pool.filter((w) => w.type === 'prod').length,
    inj: pool.filter((w) => w.type === 'inj').length,
    all: pool.length,
  };
  const order = { alarm: 0, drill: 1, repair: 2, warn: 3, stop: 4, work: 5, inj: 6 };
  let list = pool.filter((w) => flt === 'all' || (flt === 'att' ? ['alarm', 'warn', 'repair', 'drill'].includes(stOf(w)) : flt === 'inj' ? w.type === 'inj' : w.type === 'prod'));
  if (q.trim()) list = pool.filter((w) => w.num.includes(q.trim()));
  list.sort((a, b) => (order[stOf(a)] - order[stOf(b)]) || a.num.localeCompare(b.num, 'ru', { numeric: true }));
  const pages = Math.max(1, Math.ceil(list.length / pageSize));
  const pg = Math.min(page, pages - 1);
  const runsOf = (id) => Object.values(s.runs).filter((x) => x.obj === id && x.status === 'active');
  return (
    <div>
      <div class="row wrap" style={{ gap: 10, padding: '12px 20px' }}>
        <Tabs value={flt} onChange={(v) => { setFlt(v); setPage(0); setQ(''); }} items={[['att', `Требуют внимания · ${cnt.att}`], ['prod', `Добывающие · ${cnt.prod}`], ['inj', `Нагнетательные · ${cnt.inj}`], ['all', `Все · ${cnt.all}`]]} />
        <div class="search" style={{ width: 220, display: 'flex' }}><Icon n="search" s={16} /><input placeholder="Номер скважины" value={q} onInput={(e) => { setQ(e.currentTarget.value.replace(/\D/g, '')); setPage(0); }} /></div>
        <span class="small mu sp">{list.length} {list.length % 10 === 1 && list.length % 100 !== 11 ? 'скважина' : 'скважин'}</span>
      </div>
      <table class="tbl">
        <thead><tr><th>Скважина</th><th>Состояние</th><th>Способ</th><th class="r">Нефть, т/сут</th><th class="r">Жидкость, м³/сут</th><th class="r">Обводн., %</th><th>Телеметрия</th><th>В работе</th><th /></tr></thead>
        <tbody>
          {list.slice(pg * pageSize, pg * pageSize + pageSize).map((w) => {
            const k = stOf(w);
            return (
              <tr class="click" style={{ background: selected === w.id ? '#eef4ff' : '' }} onClick={() => (onPick ? onPick(w.id) : go('/object/' + w.id))}>
                <td class="b">скв. {w.num}</td>
                <td><span class="row gap6"><span class="dot" style={{ background: STATUS_COLOR[k] }} />{STATUS_LABEL[k]}</span></td>
                <td>{w.type === 'prod' ? w.gno : w.type === 'inj' ? 'нагнетательная' : 'горизонтальная'}</td>
                <td class="r num">{w.type === 'prod' ? fmtNum(wellNow(w, k).qO, 1) : '—'}</td>
                <td class="r num">{w.type === 'prod' ? wellNow(w, k).qL : w.type === 'inj' ? w.qInj : '—'}</td>
                <td class="r num">{w.type === 'prod' ? w.wc : '—'}</td>
                <td class="small">{w.type === 'prod' ? (w.isu ? 'ИСУ' : '—') + (w.pressure ? ' · давление' : '') : w.type === 'inj' ? (w.flowmeter ? 'расходомер' : '—') : 'онлайн'}</td>
                <td>{runsOf(w.id).map((x) => <span class="bdg info" style={{ marginRight: 4 }}>{isSpr() ? x.proc : procName(x.proc)}</span>)}</td>
                <td class="r"><a class="btn ghost sm" href={`#/object/${w.id}`} onClick={(e) => e.stopPropagation()}>Карточка</a></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {pages > 1 && (
        <div class="row" style={{ padding: '10px 20px', gap: 8 }}>
          <button class="btn sm" disabled={pg === 0} onClick={() => setPage(pg - 1)}>Назад</button>
          <span class="small mu">страница {pg + 1} из {pages}</span>
          <button class="btn sm" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>Далее</button>
        </div>
      )}
    </div>
  );
}

export function ObjectsPage() {
  const s = st.value;
  const r = role.value;
  let ids;
  if (r === 'contractor') {
    ids = new Set(Object.values(s.runs).filter((x) => x.hist.some((h) => h.role === 'contractor') || x.tokens.some((k) => nodeOf(x.proc, k.n)?.role === 'contractor')).map((x) => x.obj));
  }
  const others = Object.values(OBJ).filter((o) => !ids || ids.has(o.id));
  const runsOf = (id) => Object.values(s.runs).filter((x) => x.obj === id && x.status === 'active');
  return (
    <div class="page">
      <div class="ph"><div class="grow"><h1>{r === 'contractor' ? 'Мои объекты' : 'Объекты актива'}</h1><div class="lead">{r === 'contractor' ? 'Скважины и объекты, по которым у подрядной организации есть работы.' : `Скважины месторождения ${FIELD.name}, модели, программы и объекты инфраструктуры.`}</div></div>
      </div>
      <div class="grid g21">
        <Card title="Скважины" pad0>
          <WellTable ids={ids} initial={r === 'contractor' ? 'all' : 'att'} />
        </Card>
        <Card title="Модели, программы и объекты" pad0>
          <div class="list" style={{ marginTop: 8 }}>
            {others.map((o) => (
              <div class="li click" onClick={() => { if (o.kind === 'block') { go('/object/blk3'); return; } const rr = runsOf(o.id)[0]; if (rr) go('/run/' + rr.id); }}>
                <span class="ticon"><Icon n={o.kind === 'model' ? 'plast' : o.kind === 'pipe' ? 'pipe' : o.kind === 'project' ? 'infra' : 'doc'} /></span>
                <div class="grow"><div class="t">{o.name}</div><div class="s">{o.sub}</div></div>
                {runsOf(o.id).map((x) => <span class="bdg info">{isSpr() ? x.proc : procName(x.proc)}</span>)}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

export function ObjectPage({ id }) {
  const s = st.value;
  const w = WELL[id];
  if (!w) return <div class="page"><Empty>Скважина не найдена</Empty></div>;
  const ws = wellStatuses(s);
  const k = ws[w.id] || (w.type === 'inj' ? 'inj' : w.status);
  const runs = Object.values(s.runs).filter((x) => x.obj === id);
  const isHero = w.num === '2117';
  const done = isHero && runs.some((x) => x.proc === 'Д2' && x.hist.some((h) => h.code === '2.11'));
  const series = isHero ? (done ? heroAfter() : heroDaily()) : null;
  return (
    <div class="page">
      <div class="ph">
        <span class="av" style={{ width: 52, height: 52, borderRadius: 14, background: STATUS_COLOR[k] }}><Icon n="pump" s={26} c="#fff" /></span>
        <div class="grow">
          <h1>скв. {w.num}</h1>
          <div class="lead">{FIELD.name} · {FIELD.ngdu} · {w.type === 'prod' ? `добывающая, ${w.gno}` : w.type === 'inj' ? 'нагнетательная' : 'горизонтальная, в бурении'}</div>
        </div>
        <Badge tone={k === 'work' ? 'ok' : k === 'alarm' ? 'bad' : k === 'warn' ? 'warn' : 'info'}>{STATUS_LABEL[k]}</Badge>
      </div>
      <div class="grid g2" style={{ marginBottom: 18 }}>
        <div class="col" style={{ gap: 14 }}>
          <div class="grid g2" style={{ gap: 12 }}>
            {w.type === 'prod' && <>
              <Kpi label="Дебит нефти" value={isHero && !done ? '3,8' : fmtNum(w.qO, 1)} unit="т/сут" foot={isHero && !done ? 'режим 6,2 т/сут' : ''} tone={isHero && !done ? 'bad' : ''} />
              <Kpi label="Дебит жидкости" value={isHero && !done ? 31 : w.qL} unit="м³/сут" />
              <Kpi label="Обводнённость" value={w.wc} unit="%" />
              <Kpi label="Телеметрия" value={w.isu ? 'ИСУ' : 'нет'} foot={w.pressure ? 'датчик давления есть' : 'без датчика давления'} />
            </>}
            {w.type === 'inj' && <><Kpi label="Приёмистость" value={w.qInj} unit="м³/сут" /><Kpi label="Расходомер" value={w.flowmeter ? 'есть' : 'нет'} /></>}
            {w.type === 'drill' && <><Kpi label="Профиль" value="ГС" foot="горизонтальный участок в пласте" /><Kpi label="Сопровождение" value="24/7" foot="ЦИО · ABAI Цифровое бурение" /></>}
          </div>
          <Card title="Процессы по скважине" pad0><RunList runs={runs} /></Card>
        </div>
        <Card pad0><div style={{ padding: 14 }}><Field3D mode="well" focus={w.id} height={480} /></div></Card>
      </div>
      {series && (
        <Card title="Добыча нефти, т/сут" sub="Суточные данные ЦД добычи">
          <LineChart h={220} w={1300} series={[{ name: 'Факт', color: '#1f5fd1', data: series.map((p) => ({ x: p.x, y: p.y || null })), area: true }, { name: 'Режим', color: '#128458', dash: true, data: series.map((p) => ({ x: p.x, y: p.plan })) }]} xFmt={(x) => `${String(x.getDate()).padStart(2, '0')}.${String(x.getMonth() + 1).padStart(2, '0')}`} xTicks={10} yMin={0} />
        </Card>
      )}
    </div>
  );
}
