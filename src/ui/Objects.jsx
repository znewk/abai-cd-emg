// Объекты актива: карта с выбором и фокусом, карточка скважины, карточка участка (блока), карточки наземных объектов
import { useState, useEffect } from 'preact/hooks';
import { Card, Kpi, Badge, Btn, Link, Empty, Tabs, fmtNum, fmtWhen, fmtTime } from './kit.jsx';
import { Icon } from './icons.jsx';
import { Field3D, wellStatuses, STATUS_LABEL, wellNow } from './Field3D.jsx';
import { STATUS_COLOR } from '../three/scene.js';
import { LineChart } from './chart.jsx';
import { ROLES } from '../data/catalog.js';
import { st, role, mutate } from '../state.js';
import { route, go } from '../router.js';
import { GEO, WELL, NODE, FIELD, P4, fieldStats, NEW_WELL, BLOCKS, BLOCK, inBlock } from '../data/field.js';
import { heroDaily, heroAfter } from '../data/story.js';
import { WORKS, workState, signalsFor, takeSignal } from '../data/works.js';
import { WellTable } from './Asset.jsx';
import { CellsExplorer, MONTHS, PRES, COMP } from './forms_r4.jsx';
import { p4State } from './chain.js';
import { WellRepair } from './Repairs.jsx';
import { ObjTabs, WellRegime, WellDesign, WellHistory, WellAround, WellDocs, BlockEnergy, BlockMeasures, BlockDocs } from './ObjTabs.jsx';

import { Table, TableHead, TableBody, TableRow, TableCell } from '@mui/material';
// ---------- Подробности скважины (демонстрационные, детерминированные по номеру) ----------
function rng(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; }
const d2 = (n) => String(n).padStart(2, '0');
const dstr = (d) => `${d2(d.getDate())}.${d2(d.getMonth() + 1)}.${d.getFullYear()}`;

export function wellProfile(w, stt) {
  const r = rng(Number(w.num) * 97 + 13);
  const now = wellNow(w, stt);
  const hor = ['Ю-II', 'Ю-III', 'Т-I'][Math.floor(r() * 3)];
  const perfTop = Math.round(548 + r() * 22);
  const p = { hor, perf: `${perfTop}–${perfTop + 6 + Math.round(r() * 6)} м`, bottom: `${perfTop + 40} м`, spud: 1996 + Math.floor(r() * 26) };
  if (w.type === 'prod') {
    const esp = w.gno === 'УЭЦН';
    p.equip = esp
      ? { model: w.num === '2117' ? 'ЭЦН5-50-1300' : `ЭЦН5-${Math.round(w.qL / 10) * 10 || 30}-1200`, drive: 'ПЭД 32 кВт', depth: `${Math.round(440 + r() * 80)} м`, run: w.num === '2117' ? 418 : Math.round(60 + r() * 600) }
      : { model: `НВ1Б-${[32, 38, 44][Math.floor(r() * 3)]}`, drive: 'СК ПШГН 6-2,5', depth: `${Math.round(420 + r() * 90)} м`, run: Math.round(80 + r() * 700) };
    p.mrp = Math.round(330 + r() * 160);
    const hero = w.num === '2117';
    p.tele = [
      esp ? { l: 'Ток двигателя', v: hero && stt === 'alarm' ? '24,7' : fmtNum(28 + r() * 5, 1), u: 'А', d: hero && stt === 'alarm' ? 'норма 31,5 А' : 'в норме', tone: hero && stt === 'alarm' ? 'bad' : '' }
        : { l: 'Загрузка привода', v: String(Math.round(55 + r() * 30)), u: '%', d: 'в норме' },
      { l: 'Динамический уровень', v: hero && stt === 'alarm' ? '410' : String(Math.round(300 + r() * 120)), u: 'м', d: hero && stt === 'alarm' ? 'было 360 м' : '' , tone: hero && stt === 'alarm' ? 'bad' : '' },
      { l: 'Давление буферное', v: fmtNum(1.1 + r() * 0.8, 1), u: 'МПа' },
      ...(w.pressure ? [{ l: 'Давление на приёме', v: hero && stt === 'alarm' ? '3,1' : fmtNum(3.4 + r() * 1.2, 1), u: 'МПа' }] : []),
    ];
    p.meas = { qL: now.qL, qO: now.qO, wc: w.wc, at: `сегодня 0${Math.floor(r() * 3) + 6}:${d2(Math.floor(r() * 60))}`, src: 'АГЗУ, автоматически' };
    const ev = [];
    const y0 = new Date(2026, 11, 1).getTime();
    const ago = (days) => dstr(new Date(y0 - days * 86400000));
    if (hero) { ev.push({ t: ago(418), e: 'Текущий ремонт: смена УЭЦН', d: 'ЭЦН5-50-1300, бригада ТРС-3' }); ev.push({ t: ago(980), e: 'ГРП', d: 'прирост 2,1 т/сут' }); }
    else {
      ev.push({ t: ago(p.equip.run), e: 'Текущий ремонт: смена ГНО', d: p.equip.model });
      if (r() > 0.5) ev.push({ t: ago(p.equip.run + 300 + Math.round(r() * 400)), e: r() > 0.5 ? 'ГРП' : 'Обработка призабойной зоны', d: `прирост ${fmtNum(0.8 + r() * 2, 1)} т/сут` });
    }
    ev.push({ t: `${p.spud}`, e: 'Ввод в эксплуатацию', d: `горизонт ${hor}` });
    p.events = ev;
    // 12 месяцев: нефть и жидкость
    p.hist = Array.from({ length: 12 }, (_, i) => {
      const k = 1 + (11 - i) * 0.006 + (r() - 0.5) * 0.04;
      return { x: MONTHS[i], qO: +(w.qO * k).toFixed(1), qL: Math.round(w.qL * (1 + (r() - 0.5) * 0.04)) };
    });
  }
  if (w.type === 'inj') {
    p.equip = { model: 'Пакер ПРО-ЯМО', drive: 'ВРП ' + (NODE[w.vrp]?.name || ''), depth: `${perfTop - 15} м`, run: Math.round(200 + r() * 900) };
    p.tele = [{ l: 'Приёмистость', v: String(w.qInj), u: 'м³/сут' }, { l: 'Давление закачки', v: fmtNum(9 + r() * 3, 1), u: 'МПа' }, { l: 'Расходомер', v: w.flowmeter ? 'есть' : 'нет' }];
    p.events = [{ t: `${p.spud}`, e: 'Ввод под закачку', d: `горизонт ${hor}` }];
  }
  return p;
}

// Сигнал и работа по объекту
function objWork(s, objId) {
  const sig = signalsFor(s).find((g) => g.obj === objId);
  const wid = Object.keys(WORKS).find((k) => WORKS[k].obj === objId || Object.values(WORKS[k].orders).some((o) => o.obj === objId));
  const ws = wid && workState(s, wid);
  const run = Object.values(s.runs).find((r) => !r.chain && r.obj === objId && r.status === 'active');
  return { sig, wid: ws && ws.exists ? wid : null, ws, run };
}

export function WorkAction({ objId, s, compact }) {
  const { sig, wid, ws, run } = objWork(s, objId);
  if (wid) {
    return (
      <div class={`workbar ${compact ? 'stack' : ''}`}>
        <Icon n="flow" s={18} c="var(--accent)" />
        <div class="grow"><b>{WORKS[wid].title}</b><div class="xs mu">{ws.finished ? 'завершена' : `стадия: ${ws.stages[ws.cur].title.toLowerCase()}`}</div></div>
        <Btn kind="primary" size="sm" href={`#/work/${wid}`}>Открыть работу</Btn>
      </div>
    );
  }
  if (run) return <div class="workbar"><Icon n="flow" s={18} c="var(--accent)" /><div class="grow"><b>{run.title}</b></div><Btn size="sm" href={`#/run/${run.id}`}>Открыть</Btn></div>;
  if (sig && sig.starts) {
    return (
      <div class={`workbar alert ${compact ? 'stack' : ''}`}>
        <Icon n="warn" s={18} c="var(--bad)" />
        <div class="grow"><b>{sig.title}</b>{!compact && <div class="xs mu">{sig.sub}</div>}</div>
        {role.value === 'cio' ? <Btn kind="primary" size="sm" onClick={() => { mutate((x) => takeSignal(x, sig.id)); go(`/work/${sig.starts}`); }}>Взять в работу</Btn> : <Badge tone="warn">передан ЦИО</Badge>}
      </div>
    );
  }
  return null;
}

// ---------- Карточка скважины ----------
export function WellPage({ id }) {
  const s = st.value;
  const [tab, setTab] = useState('ov');
  const w = WELL[id];
  if (!w) return <div class="page"><Empty>Скважина не найдена</Empty></div>;
  const ws = wellStatuses(s);
  const k = ws[w.id] || (w.type === 'inj' ? 'inj' : w.status);
  const p = wellProfile(w, k);
  const now = wellNow(w, k);
  const hero = w.num === '2117';
  const krs = P4.cells.find((c) => c.krs).inj === id;
  const cell = P4.cells.find((c) => c.inj === id || c.prods.some((x) => x.id === id));
  const c2 = workState(s, 'C2');
  const done = hero && c2.exists && c2.acts.b10?.done;
  const series = hero ? (done ? heroAfter() : heroDaily()) : null;
  let diag = null;
  if (hero && k === 'alarm') diag = { tone: 'bad', t: 'Отклонение добычи', d: 'Дебит жидкости 31 м³/сут — ниже интервала прогноза 50–55 м³/сут; ток УЭЦН снижается вместе с подачей, обводнённость без изменений. Признаки снижения подачи насоса.', src: 'ЦД добычи · выявлено автоматически 01.12, 05:55' };
  else if (hero && k === 'repair') diag = { tone: 'info', t: 'В ремонте', d: 'Смена УЭЦН на ЭЦН5-60-1200 по утверждённому дизайну.', src: 'ABAI Цифровой мониторинг ТКРС' };
  else if (krs) diag = { tone: k === 'inj' ? 'ok' : k === 'repair' ? 'info' : 'bad', t: k === 'inj' ? 'Под закачкой' : k === 'repair' ? 'Капитальный ремонт' : 'Простой', d: k === 'inj' ? 'Запущена после замены пакера, приёмистость 140 м³/сут.' : 'Негерметичность пакера. Скважина входит в мероприятия по ППД блока 3.', src: 'ЦД пласта · блок 3' };
  else if (k === 'warn') diag = { tone: 'warn', t: 'Отклонение режима', d: `Дебит ниже технологического режима на ${Math.round(8 + (Number(w.num) % 9))}%. Отклонение в пределах допуска, на контроле ЦИО.`, src: 'ЦД добычи' };
  else if (k === 'repair') diag = { tone: 'info', t: 'В ремонте', d: 'Скважина в ремонте по графику бригад.', src: 'ABAI Цифровой мониторинг ТКРС' };
  else if (k === 'stop') diag = { tone: 'muted', t: 'Простой', d: 'Скважина остановлена.', src: 'ЦД добычи' };
  return (
    <div class="page">
      <div class="ph">
        <span class="av" style={{ width: 52, height: 52, borderRadius: 14, background: STATUS_COLOR[k] }}><Icon n="pump" s={26} c="#fff" /></span>
        <div class="grow">
          <h1>скв. {w.num}</h1>
          <div class="lead">{FIELD.name} · {FIELD.ngdu} · {w.type === 'prod' ? `добывающая, ${w.gno}` : w.type === 'inj' ? 'нагнетательная' : 'горизонтальная, в бурении'}{p.hor ? ` · горизонт ${p.hor}` : ''}{cell ? ' · ' : ''}{cell && <a href="#/object/blk3">блок 3</a>}{w.type !== 'drill' && <>{' · '}<a href={`#/field?sel=${w.id}`}>на карте</a></>}</div>
        </div>
        <Badge tone={k === 'work' || k === 'inj' ? 'ok' : k === 'alarm' ? 'bad' : k === 'warn' ? 'warn' : 'info'}>{STATUS_LABEL[k]}</Badge>
      </div>
      <WorkAction objId={id} s={s} />
      {krs && !objWork(s, id).wid && workState(s, 'C1').exists && <div class="workbar"><Icon n="flow" s={18} c="var(--accent)" /><div class="grow"><b>{WORKS.C1.title}</b></div><Btn size="sm" href="#/work/C1">Открыть работу</Btn></div>}
      <div style={{ marginTop: 14 }} />
      <ObjTabs value={tab} onChange={setTab} items={w.type === 'drill' ? [['ov', 'Обзор'], ['near', 'Окружение'], ['docs', 'Документы']] : [['ov', 'Обзор'], ['reg', w.type === 'inj' ? 'Режим закачки' : 'Режим и замеры'], ['des', 'Конструкция и оборудование'], ['hist', 'Ремонты и исследования'], ['near', 'Окружение'], ['docs', 'Документы']]} />
      {tab === 'reg' && <WellRegime w={w} k={k} p={p} s={s} />}
      {tab === 'des' && <WellDesign w={w} p={p} />}
      {tab === 'hist' && <WellHistory w={w} p={p} />}
      {tab === 'near' && <WellAround w={w} s={s} />}
      {tab === 'docs' && <WellDocs w={w} p={p} s={s} />}
      {tab === 'ov' && <>
      <WellRepair id={w.id} />
      <div class="grid g2" style={{ marginBottom: 18 }}>
        <div class="col" style={{ gap: 14 }}>
          {diag && (
            <div class={`diag ${diag.tone}`}>
              <div class="h">{diag.t}</div>
              <p>{diag.d}</p>
              <div class="xs mu">{diag.src}</div>
            </div>
          )}
          {w.type === 'prod' && (
            <Card title="Режим и замер" sub={`последний замер ${p.meas.at} · ${p.meas.src}`}>
              <div class="facts">
                <div class={`fact ${hero && k === 'alarm' ? 'bad' : ''}`}><div class="l">Дебит нефти</div><div class="v num">{fmtNum(now.qO, 1)}<small> т/сут</small></div>{hero && <div class="d">режим 6,2 т/сут</div>}</div>
                <div class={`fact ${hero && k === 'alarm' ? 'bad' : ''}`}><div class="l">Дебит жидкости</div><div class="v num">{now.qL}<small> м³/сут</small></div>{hero && <div class="d">режим 52 м³/сут</div>}</div>
                <div class="fact"><div class="l">Обводнённость</div><div class="v num">{w.wc}<small> %</small></div></div>
              </div>
            </Card>
          )}
          {w.type !== 'drill' && (
            <Card title="Телеметрия" sub={w.isu || w.type === 'inj' ? 'ИСУ · обновлено 08:35' : 'телеметрия не подключена'}>
              <div class="facts">{p.tele.map((f) => <div class={`fact ${f.tone || ''}`}><div class="l">{f.l}</div><div class="v num">{f.v}{f.u && <small> {f.u}</small>}</div>{f.d && <div class="d">{f.d}</div>}</div>)}</div>
            </Card>
          )}
        </div>
        <Card pad0><div style={{ padding: 14 }}><Field3D mode="well" focus={w.id} height={470} /></div></Card>
      </div>
      {series ? (
        <Card title="Добыча нефти, т/сут" sub="Суточные данные ЦД добычи">
          <LineChart h={230} w={1300} unit="т/сут" series={[{ name: 'Факт', color: 'var(--accent)', data: series.map((x) => ({ x: x.x, y: x.y || null })), area: true }, { name: 'Режим', color: 'var(--ok)', dash: true, data: series.map((x) => ({ x: x.x, y: x.plan })) }]} xFmt={(x) => `${d2(x.getDate())}.${d2(x.getMonth() + 1)}`} xTicks={10} yMin={0} />
        </Card>
      ) : p.hist && (
        <Card title="Добыча за 12 месяцев" sub="Среднесуточные значения по месяцам">
          <LineChart h={230} w={1300} series={[{ name: 'Нефть, т/сут', color: 'var(--accent)', data: p.hist.map((x) => ({ x: x.x, y: x.qO })), area: true }, { name: 'Жидкость, м³/сут', color: 'var(--mu2)', dash: true, data: p.hist.map((x) => ({ x: x.x, y: x.qL })) }]} xTicks={12} yMin={0} />
        </Card>
      )}
      </>}
    </div>
  );
}

// ---------- Карточка участка: блок 3 ----------
const BLOCK_WELLS = new Set(P4.cells.flatMap((c) => [c.inj, ...c.prods.map((p) => p.id)]));

export function BlockPage() {
  const s = st.value;
  const [tab, setTab] = useState('ov');
  const p4 = p4State(s);
  const fin = p4.k >= 1;
  const prods = P4.cells.flatMap((c) => c.prods.map((p) => WELL[p.id]));
  const qO = prods.reduce((a, w) => a + w.qO, 0);
  const wc = Math.round(prods.reduce((a, w) => a + w.wc, 0) / prods.length);
  const months = [...MONTHS, ...(fin ? ['12.26', '01.27'] : [])];
  const pres = [...PRES, ...(fin ? [9.2, 9.6] : [])];
  const comp = [...COMP, ...(fin ? [99, 102] : [])];
  return (
    <div class="page">
      <div class="ph">
        <span class="av" style={{ width: 52, height: 52, borderRadius: 14, background: '#b8741a' }}><Icon n="plast" s={26} c="#fff" /></span>
        <div class="grow">
          <h1>{P4.block.name}</h1>
          <div class="lead">{FIELD.name} · участок системы поддержания пластового давления · ячеек заводнения {P4.cells.length} · добывающих {prods.length} · нагнетательных {P4.cells.length} · <a href="#/field?sel=blk3">на карте</a></div>
        </div>
      </div>
      <WorkAction objId="blk3" s={s} />
      <div class="grid g4" style={{ margin: '14px 0 18px' }}>
        <Kpi label="Пластовое давление" value={fin ? '9,6' : '8,9'} unit="МПа" foot={fin ? 'было 8,9 · рост' : 'начальное 12,2 · снижение 11 мес.'} tone={fin ? 'ok' : 'bad'} />
        <Kpi label="Компенсация отбора" value={fin ? '102' : '84'} unit="%" foot="норматив ≥ 100%" tone={fin ? 'ok' : 'bad'} />
        <Kpi label="Добыча нефти блока" value={fmtNum(qO + (fin ? 7.9 : 0), 1)} unit="т/сут" foot={fin ? '+7,9 т/сут после мероприятий' : `${prods.length} добывающих скважин`} />
        <Kpi label="Обводнённость средняя" value={wc} unit="%" foot="по добывающим скважинам блока" />
      </div>
      <ObjTabs value={tab} onChange={setTab} items={[['ov', 'Обзор'], ['en', 'Энергетическое состояние'], ['fund', `Фонд скважин · ${BLOCK_WELLS.size}`], ['meas', 'Мероприятия и работы'], ['docs', 'Документы']]} />
      {tab === 'en' && <BlockEnergy s={s} />}
      {tab === 'fund' && <Card pad0><WellTable ids={BLOCK_WELLS} initial="all" /></Card>}
      {tab === 'meas' && <BlockMeasures s={s} />}
      {tab === 'docs' && <BlockDocs s={s} />}
      {tab === 'ov' && <div class="grid g21" style={{ marginBottom: 18 }}>
        <Card title="Ячейки заводнения" sub="Выберите ячейку — модель покажет связи нагнетательной скважины с добывающими">
          <CellsExplorer k={p4.k} h={430} />
        </Card>
        <div class="col" style={{ gap: 18 }}>
          <Card title="Пластовое давление, МПа"><LineChart h={190} w={560} unit="МПа" series={[{ name: 'Среднее по блоку', color: fin ? 'var(--accent)' : 'var(--bad)', data: months.map((m, i) => ({ x: m, y: pres[i] })), area: true, dots: true }]} xTicks={6} legend={false} /></Card>
          <Card title="Компенсация отбора, %"><LineChart h={190} w={560} unit="%" series={[{ name: 'Факт', color: 'var(--accent)', data: months.map((m, i) => ({ x: m, y: comp[i] })), dots: true }, { name: 'Норматив', color: 'var(--ok)', dash: true, data: months.map((m) => ({ x: m, y: 100 })) }]} xTicks={6} digits={0} /></Card>
        </div>
      </div>}
    </div>
  );
}

// ---------- Карточка выбранного объекта на карте ----------
export function ObjCard({ id, s, onClose, onSection, onSelect }) {
  const ws = wellStatuses(s);
  const w = WELL[id];
  if (id === 'blk3') {
    const p4 = p4State(s);
    return (
      <Card title="Блок 3" sub="Северо-западный участок · система ППД" right={<Btn kind="ghost" size="sm" onClick={onClose}><Icon n="back" s={14} />Назад</Btn>}>
        <div class="facts" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div class={`fact ${p4.k >= 1 ? 'ok' : 'bad'}`}><div class="l">Пластовое давление</div><div class="v">{p4.k >= 1 ? '9,6' : '8,9'}<small> МПа</small></div></div>
          <div class={`fact ${p4.k >= 1 ? 'ok' : 'bad'}`}><div class="l">Компенсация</div><div class="v">{p4.k >= 1 ? '102' : '84'}<small> %</small></div></div>
        </div>
        <div style={{ marginTop: 12 }}><WorkAction objId="blk3" s={s} compact /></div>
        <div class="row wrap" style={{ gap: 8, marginTop: 12 }}><Btn kind="primary" size="sm" href="#/object/blk3">Карточка участка</Btn></div>
      </Card>
    );
  }
  if (w) {
    const k = ws[w.id] || (w.type === 'inj' ? 'inj' : w.status);
    const now = wellNow(w, k);
    const p = wellProfile(w, k);
    return (
      <Card title={`скв. ${w.num}`} sub={w.type === 'prod' ? `добывающая · ${w.gno}` : w.type === 'inj' ? 'нагнетательная' : 'горизонтальная · бурение'} right={<Btn kind="ghost" size="sm" onClick={onClose}><Icon n="back" s={14} />Назад</Btn>}>
        <div class="row" style={{ gap: 8, marginBottom: 10 }}><span class="dot" style={{ background: STATUS_COLOR[k], width: 10, height: 10 }} /><b class="small">{STATUS_LABEL[k]}</b></div>
        {w.type === 'prod' && <div class="facts" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div class="fact"><div class="l">Нефть</div><div class="v">{fmtNum(now.qO, 1)}<small> т/сут</small></div></div>
          <div class="fact"><div class="l">Жидкость</div><div class="v">{now.qL}<small> м³/сут</small></div></div>
          <div class="fact"><div class="l">Обводнённость</div><div class="v">{w.wc}<small> %</small></div></div>
          <div class="fact"><div class="l">Наработка ГНО</div><div class="v">{p.equip.run}<small> сут</small></div></div>
        </div>}
        {w.type === 'inj' && <div class="facts" style={{ gridTemplateColumns: '1fr 1fr' }}><div class="fact"><div class="l">Приёмистость</div><div class="v">{w.qInj}<small> м³/сут</small></div></div><div class="fact"><div class="l">Расходомер</div><div class="v">{w.flowmeter ? 'есть' : 'нет'}</div></div></div>}
        <div style={{ marginTop: 12 }}><WorkAction objId={id} s={s} compact /></div>
        <div class="row wrap" style={{ gap: 8, marginTop: 12 }}>
          <Btn kind="primary" size="sm" href={`#/object/${id}`}>Карточка скважины</Btn>
          {w.type !== 'drill' && <Btn size="sm" onClick={onSection}>Показать в разрезе</Btn>}
        </div>
      </Card>
    );
  }
  if (BLOCK[id]) {
    const b = BLOCK[id];
    const wl = GEO.wells.filter((x) => inBlock(b, x.x, x.z));
    const pr = wl.filter((x) => x.type === 'prod');
    const att = pr.filter((x) => ['alarm', 'warn', 'repair'].includes(ws[x.id] || x.status));
    return (
      <Card title={b.name} sub={b.sub} right={<Btn kind="ghost" size="sm" onClick={onClose}><Icon n="back" s={14} />Назад</Btn>}>
        <div class="facts" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div class="fact"><div class="l">Добывающих</div><div class="v">{pr.length}</div></div>
          <div class="fact"><div class="l">Нагнетательных</div><div class="v">{wl.filter((x) => x.type === 'inj').length}</div></div>
          <div class="fact"><div class="l">Нефть</div><div class="v">{fmtNum(pr.reduce((a, x) => a + wellNow(x, ws[x.id] || x.status).qO, 0), 1)}<small> т/сут</small></div></div>
          <div class="fact"><div class="l">Требуют внимания</div><div class="v">{att.length}</div></div>
        </div>
        {att.length > 0 && <div style={{ marginTop: 12 }}>{att.slice(0, 5).map((x) => { const kk = ws[x.id] || x.status; return <div class="linkrow" style={{ cursor: 'pointer' }} onClick={() => onSelect(x.id)}><span class="dot" style={{ background: STATUS_COLOR[kk] }} /><span class="b" style={{ width: 80 }}>скв. {x.num}</span><span class="xs mu">{STATUS_LABEL[kk]}</span></div>; })}</div>}
      </Card>
    );
  }
  const n = NODE[id];
  if (!n) return null;
  const wells = GEO.wells.filter((x) => x.agzu === id || x.vrp === id || (id === 'dns1' && x.type === 'prod') || (id === 'kns1' && x.type === 'inj'));
  const prods = wells.filter((x) => x.type === 'prod');
  const att = prods.filter((x) => ['alarm', 'warn', 'repair'].includes(ws[x.id] || x.status));
  const kind = id.startsWith('agzu') ? 'Автоматизированная групповая замерная установка' : id === 'dns1' ? 'Дожимная насосная станция' : id === 'kns1' ? 'Кустовая насосная станция' : id.startsWith('vrp') ? 'Водораспределительный пункт' : 'Объект';
  return (
    <Card title={n.name} sub={kind} right={<Btn kind="ghost" size="sm" onClick={onClose}><Icon n="back" s={14} />Назад</Btn>}>
      <div class="facts" style={{ gridTemplateColumns: '1fr 1fr' }}>
        {prods.length > 0 && <div class="fact"><div class="l">Подключено добывающих</div><div class="v">{prods.length}</div></div>}
        {prods.length > 0 && <div class="fact"><div class="l">Жидкость</div><div class="v">{fmtNum(prods.reduce((a, x) => a + wellNow(x, ws[x.id] || x.status).qL, 0))}<small> м³/сут</small></div></div>}
        {prods.length > 0 && <div class="fact"><div class="l">Нефть</div><div class="v">{fmtNum(prods.reduce((a, x) => a + wellNow(x, ws[x.id] || x.status).qO, 0), 1)}<small> т/сут</small></div></div>}
        {wells.some((x) => x.type === 'inj') && <div class="fact"><div class="l">Нагнетательных</div><div class="v">{wells.filter((x) => x.type === 'inj').length}</div></div>}
        {wells.some((x) => x.type === 'inj') && <div class="fact"><div class="l">Закачка</div><div class="v">{fmtNum(wells.filter((x) => x.type === 'inj').reduce((a, x) => a + (x.qInj || 0), 0))}<small> м³/сут</small></div></div>}
        {id.startsWith('agzu') && <div class="fact"><div class="l">Замер</div><div class="v" style={{ fontSize: 15 }}>раз в 5 мин</div></div>}
      </div>
      {att.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div class="xs mu b" style={{ textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 4 }}>Требуют внимания · {att.length}</div>
          {att.slice(0, 6).map((x) => { const kk = ws[x.id] || x.status; return <div class="linkrow" style={{ cursor: 'pointer' }} onClick={() => onSelect(x.id)}><span class="dot" style={{ background: STATUS_COLOR[kk] }} /><span class="b" style={{ width: 80 }}>скв. {x.num}</span><span class="xs mu">{STATUS_LABEL[kk]}</span></div>; })}
        </div>
      )}
    </Card>
  );
}
