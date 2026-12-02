// Вкладки карточек объекта: скважина (режим, конструкция, ремонты, окружение, документы) и участок
// (энергетическое состояние, мероприятия, документы). Значения — демонстрационные, детерминированные по номеру.
import { useState } from 'preact/hooks';
import { Box, Stack, Typography, Chip, Tabs as MTabs, Tab, Table, TableHead, TableBody, TableRow, TableCell } from '@mui/material';
import { Card, Badge, Btn, fmtNum, fmtWhen } from './kit.jsx';
import { Icon } from './icons.jsx';
import { LineChart } from './chart.jsx';
import { Facts } from './forms.jsx';
import { STATUS_COLOR } from '../three/scene.js';
import { wellStatuses, STATUS_LABEL, wellNow } from './Field3D.jsx';
import { GEO, WELL, NODE, P4, BLOCKS, inBlock, pres } from '../data/field.js';
import { WORKS, workState } from '../data/works.js';
import { FileChip, DocDialog, allDocs, EngChip } from './stepkit.jsx';
import { StageBar } from './Work.jsx';
import { p4State } from './chain.js';
import { heroDaily, heroAfter } from '../data/story.js';

function rng(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; }
const d2 = (n) => String(n).padStart(2, '0');
const stOf = (ws, w) => ws[w.id] || (w.type === 'inj' ? 'inj' : w.type === 'drill' ? 'drill' : w.status);

export function ObjTabs({ items, value, onChange }) {
  return (
    <MTabs value={value} onChange={(e, v) => onChange(v)} variant="scrollable" sx={{ mb: 2, borderBottom: 1, borderColor: 'divider', '& .MuiTab-root': { textTransform: 'none', fontWeight: 600, fontSize: 14.5, minHeight: 46 } }}>
      {items.map(([k, l]) => <Tab value={k} label={l} />)}
    </MTabs>
  );
}

const H = ({ children }) => <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '.05em', mb: 1 }}>{children}</Typography>;
const Src = ({ children }) => <Typography component="span" sx={{ fontSize: 12, color: 'text.secondary' }}>{children}</Typography>;

// ---------- Скважина: режим и замеры ----------
export function WellRegime({ w, k, p, s }) {
  const r = rng(Number(w.num) * 31 + 7);
  const hero = w.num === '2117';
  const now = wellNow(w, k);
  if (w.type === 'inj') {
    const plan = w.qInj || 140;
    const months = p.hist || Array.from({ length: 12 }, (_, i) => ({ x: ['12.25', '01.26', '02.26', '03.26', '04.26', '05.26', '06.26', '07.26', '08.26', '09.26', '10.26', '11.26'][i], v: k === 'inj' || w.status === 'work' ? Math.round(plan * (0.95 + r() * 0.1)) : i > 7 ? 0 : Math.round(150 * (0.95 + r() * 0.1)) }));
    return (
      <div class="grid g2" style={{ alignItems: 'start' }}>
        <Card title="Режим закачки" sub="ABAI УЗ 2.0 · ВРП · расходомер">
          <Table size="small" className="tbl">
            <TableHead><TableRow><TableCell>Параметр</TableCell><TableCell className="r">План</TableCell><TableCell className="r">Факт</TableCell><TableCell>Источник</TableCell></TableRow></TableHead>
            <TableBody>
              <TableRow><TableCell>Приёмистость, м³/сут</TableCell><TableCell className="r">{plan}</TableCell><TableCell className="r b">{k === 'inj' || w.status === 'work' ? w.qInj || 140 : 0}</TableCell><TableCell><Src>{w.flowmeter ? 'расходомер' : 'расчёт по ВРП'}</Src></TableCell></TableRow>
              <TableRow><TableCell>Давление закачки, МПа</TableCell><TableCell className="r">12,0</TableCell><TableCell className="r b">{p.tele[1].v}</TableCell><TableCell><Src>телемеханика ВРП</Src></TableCell></TableRow>
              <TableRow><TableCell>Распределительный пункт</TableCell><TableCell className="r" colSpan={2}>{NODE[w.vrp]?.name}</TableCell><TableCell><Src>ABAI БД 2.0</Src></TableCell></TableRow>
            </TableBody>
          </Table>
        </Card>
        <Card title="Закачка за 12 месяцев, м³/сут"><LineChart h={210} w={620} series={[{ name: 'Закачка', color: '#1f5fd1', data: months.map((m) => ({ x: m.x, y: m.v })), area: true }]} xTicks={6} legend={false} yMin={0} /></Card>
      </div>
    );
  }
  if (w.type !== 'prod') return null;
  const reg = { qL: hero ? 52 : Math.round(w.qL * 1.04), qO: hero ? 6.2 : +(w.qO * 1.03).toFixed(1), wc: w.wc, h: hero ? 360 : Math.round(Number(p.tele[1].v) * 0.97), pz: 4.2 };
  const dyn = Number(p.tele[1].v);
  const rows = [
    ['Дебит жидкости, м³/сут', reg.qL, now.qL, 'АГЗУ'],
    ['Дебит нефти, т/сут', reg.qO, now.qO, 'АГЗУ · расчёт'],
    ['Обводнённость, %', reg.wc, w.wc, 'АГЗУ · влагомер'],
    ['Динамический уровень, м', reg.h, dyn, w.isu ? 'ИСУ' : 'эхолот'],
    ['Забойное давление, МПа', reg.pz, +(reg.pz - (dyn - reg.h) * 0.008).toFixed(1), 'расчёт'],
  ];
  const meas = Array.from({ length: 8 }, (_, i) => {
    const t = new Date(2026, 11, 1, 7 - i * 3, Math.floor(r() * 60));
    const alarm = hero && k === 'alarm' && i < 2;
    const qL = alarm ? 31 + i * 2 : Math.round(now.qL * (0.97 + r() * 0.06) || reg.qL);
    return { t, qL, qO: +(qL * (1 - w.wc / 100) * 0.86).toFixed(1), wc: w.wc + Math.round((r() - 0.5) * 2), dur: 60, alarm };
  });
  const series = hero ? (workState(s, 'C2').acts?.b10?.done ? heroAfter() : heroDaily()) : null;
  return (
    <>
      <div class="grid g2" style={{ alignItems: 'start', marginBottom: 18 }}>
        <Card title="Технологический режим и факт" sub="ABAI Технологический режим 2.0 · замеры ABAI ЦД добычи">
          <Table size="small" className="tbl">
            <TableHead><TableRow><TableCell>Параметр</TableCell><TableCell className="r">Режим</TableCell><TableCell className="r">Факт</TableCell><TableCell className="r">Отклонение</TableCell><TableCell>Источник</TableCell></TableRow></TableHead>
            <TableBody>{rows.map(([l, a, b, src]) => {
              const dv = a ? ((b - a) / a) * 100 : 0;
              const bad = Math.abs(dv) > 10;
              return <TableRow><TableCell>{l}</TableCell><TableCell className="r">{fmtNum(a, String(a).includes('.') ? 1 : 0)}</TableCell><TableCell className="r b" style={{ color: bad ? '#c9363c' : undefined }}>{fmtNum(b, String(b).includes('.') ? 1 : 0)}</TableCell><TableCell className="r" style={{ color: bad ? '#c9363c' : '#6a7990' }}>{dv > 0 ? '+' : ''}{fmtNum(dv, 1)}%</TableCell><TableCell><Src>{src}</Src></TableCell></TableRow>;
            })}</TableBody>
          </Table>
        </Card>
        <Card title="Замеры АГЗУ" sub={`${NODE[w.agzu]?.name || 'АГЗУ'} · автоматически, по графику переключений`}>
          <Table size="small" className="tbl">
            <TableHead><TableRow><TableCell>Время</TableCell><TableCell className="r">Жидкость, м³/сут</TableCell><TableCell className="r">Нефть, т/сут</TableCell><TableCell className="r">Обводн., %</TableCell><TableCell className="r">Замер, мин</TableCell></TableRow></TableHead>
            <TableBody>{meas.map((m) => <TableRow><TableCell className="num">{d2(m.t.getDate())}.{d2(m.t.getMonth() + 1)} {d2(m.t.getHours())}:{d2(m.t.getMinutes())}</TableCell><TableCell className="r b" style={{ color: m.alarm ? '#c9363c' : undefined }}>{m.qL}</TableCell><TableCell className="r">{fmtNum(m.qO, 1)}</TableCell><TableCell className="r">{m.wc}</TableCell><TableCell className="r">{m.dur}</TableCell></TableRow>)}</TableBody>
          </Table>
        </Card>
      </div>
      {series ? (
        <Card title="Добыча нефти за 30 суток, т/сут" sub="Суточные данные ЦД добычи · режим — пунктир">
          <LineChart h={230} w={1300} unit="т/сут" series={[{ name: 'Факт', color: '#1f5fd1', data: series.map((x) => ({ x: x.x, y: x.y || null })), area: true }, { name: 'Режим', color: '#128458', dash: true, data: series.map((x) => ({ x: x.x, y: x.plan })) }]} xFmt={(x) => `${d2(x.getDate())}.${d2(x.getMonth() + 1)}`} xTicks={10} yMin={0} />
        </Card>
      ) : (
        <Card title="Добыча за 12 месяцев" sub="Среднесуточные значения по месяцам">
          <LineChart h={230} w={1300} series={[{ name: 'Нефть, т/сут', color: '#1f5fd1', data: p.hist.map((x) => ({ x: x.x, y: x.qO })), area: true }, { name: 'Жидкость, м³/сут', color: '#94a1b4', dash: true, data: p.hist.map((x) => ({ x: x.x, y: x.qL })) }]} xTicks={12} yMin={0} />
        </Card>
      )}
    </>
  );
}

// ---------- Скважина: конструкция (схема) и оборудование ----------
function Schematic({ w, p }) {
  const bottom = parseInt(p.bottom, 10) || 600;
  const [pt, pb] = (p.perf.match(/\d+/g) || [560, 570]).map(Number);
  const pump = parseInt(p.equip?.depth, 10) || 450;
  const Y = (m) => 20 + (m / bottom) * 400;
  const prod = w.type === 'prod';
  return (
    <svg viewBox="0 0 330 450" style={{ width: '100%', maxWidth: 320, display: 'block', margin: '0 auto' }}>
      <rect x="0" y="12" width="330" height="8" fill="#c9b48a" />
      <rect x="70" y={Y(0)} width="80" height={Y(50) - Y(0)} fill="none" stroke="#6a7990" stroke-width="3" />
      <text x="156" y={Y(30)} font-size="10" fill="#6a7990">кондуктор 245 мм · 50 м</text>
      <line x1="86" y1={Y(0)} x2="86" y2={Y(bottom)} stroke="#3f4f68" stroke-width="3" />
      <line x1="134" y1={Y(0)} x2="134" y2={Y(bottom)} stroke="#3f4f68" stroke-width="3" />
      <text x="146" y={Y(bottom * 0.6)} font-size="10" fill="#3f4f68">э/к 146 мм</text>
      <line x1="110" y1={Y(0)} x2="110" y2={Y(prod ? pump : pt - 15)} stroke="#1f5fd1" stroke-width="5" />
      <text x="146" y={Y(prod ? pump * 0.3 : 150)} font-size="10" fill="#1f5fd1">НКТ 73 мм</text>
      {prod ? <><rect x="101" y={Y(pump) - 2} width="18" height="26" rx="3" fill="#1f5fd1" /><text x="146" y={Y(pump) + 14} font-size="10" fill="#1f5fd1">{p.equip.model} · {pump} м</text></>
        : <><rect x="92" y={Y(pt - 15) - 4} width="36" height="8" fill="#e7a01b" /><text x="146" y={Y(pt - 15) + 3} font-size="10" fill="#b0700a">пакер · {pt - 15} м</text></>}
      <rect x="88" y={Y(pt)} width="44" height={Math.max(6, Y(pb) - Y(pt))} fill="#e3612b" opacity=".35" />
      {[0, 1, 2, 3].map((i) => <><line x1="78" y1={Y(pt) + 2 + i * 3} x2="88" y2={Y(pt) + 2 + i * 3} stroke="#e3612b" stroke-width="2" /><line x1="132" y1={Y(pt) + 2 + i * 3} x2="142" y2={Y(pt) + 2 + i * 3} stroke="#e3612b" stroke-width="2" /></>)}
      <text x="146" y={Y(pt) + 8} font-size="10" fill="#c9363c">перфорация {p.perf}</text>
      <line x1="80" y1={Y(bottom)} x2="140" y2={Y(bottom)} stroke="#3f4f68" stroke-width="3" />
      <text x="146" y={Y(bottom) + 4} font-size="10" fill="#3f4f68">забой {bottom} м</text>
    </svg>
  );
}

export function WellDesign({ w, p }) {
  const r = rng(Number(w.num) * 13 + 3);
  const prod = w.type === 'prod';
  const gno = prod ? [
    { t: p.events.find((e) => /смена/i.test(e.e))?.t || '—', m: p.equip.model, run: `${p.equip.run} сут · в работе`, why: '—' },
    { t: '—', m: w.gno === 'УЭЦН' ? `ЭЦН5-${[30, 40, 50][Math.floor(r() * 3)]}-1200` : 'НВ1Б-38', run: `${Math.round(300 + r() * 250)} сут`, why: ['износ рабочих органов', 'засорение механическими примесями', 'снижение изоляции ПЭД'][Math.floor(r() * 3)] },
  ] : [];
  return (
    <div class="grid" style={{ gridTemplateColumns: '360px minmax(0,1fr)', alignItems: 'start' }}>
      <Card title="Схема скважины" sub="по паспорту ABAI БД 2.0"><Schematic w={w} p={p} /></Card>
      <div class="col" style={{ gap: 18 }}>
        <Card title="Конструкция">
          <Facts items={[{ l: 'Горизонт', v: p.hor }, { l: 'Интервал перфорации', v: p.perf }, { l: 'Забой', v: p.bottom }, { l: 'Эксплуатационная колонна', v: '146', u: 'мм' }, { l: 'Год ввода', v: p.spud }]} />
        </Card>
        <Card title={prod ? 'Глубинно-насосное оборудование' : 'Подземное оборудование'}>
          <Facts items={prod ? [{ l: 'Насос', v: p.equip.model }, { l: 'Привод', v: p.equip.drive }, { l: 'Глубина спуска', v: p.equip.depth }, { l: 'Наработка', v: p.equip.run, u: 'сут', d: p.mrp ? `МРП по фонду ${p.mrp} сут` : '' }]
            : [{ l: 'Пакер', v: p.equip.model }, { l: 'Глубина установки', v: p.equip.depth }, { l: 'Распределительный пункт', v: p.equip.drive }]} />
          {prod && <>
            <Box sx={{ mt: 2 }}><H>История ГНО</H></Box>
            <Table size="small" className="tbl"><TableHead><TableRow><TableCell>Спуск</TableCell><TableCell>Оборудование</TableCell><TableCell>Наработка</TableCell><TableCell>Причина подъёма</TableCell></TableRow></TableHead>
              <TableBody>{gno.map((g) => <TableRow><TableCell>{g.t}</TableCell><TableCell className="b">{g.m}</TableCell><TableCell>{g.run}</TableCell><TableCell>{g.why}</TableCell></TableRow>)}</TableBody></Table>
          </>}
        </Card>
      </div>
    </div>
  );
}

// ---------- Скважина: ремонты, исследования, события ----------
export function WellHistory({ w, p }) {
  const r = rng(Number(w.num) * 7 + 1);
  const rows = [
    ...p.events.map((e) => ({ t: e.t, kind: /ремонт|смена/i.test(e.e) ? 'Ремонт' : /ГРП|обработ/i.test(e.e) ? 'ГТМ' : 'Ввод', e: e.e, d: e.d, src: /ремонт|смена/i.test(e.e) ? 'ABAI Цифровой мониторинг ТКРС' : /ГРП|обработ/i.test(e.e) ? 'ABAI ПиАЭГТМ 2.0' : 'ABAI БД 2.0' })),
    { t: `${d2(1 + Math.floor(r() * 27))}.0${1 + Math.floor(r() * 8)}.2026`, kind: 'Исследование', e: 'ГДИС: кривая восстановления давления', d: `пластовое давление ${fmtNum(pres(w.x, w.z, 0), 1)} МПа`, src: 'ABAI БД 2.0' },
    { t: `${d2(1 + Math.floor(r() * 27))}.10.2026`, kind: 'Исследование', e: 'Замер динамического уровня', d: 'эхолот', src: 'ABAI БД 2.0' },
  ];
  const tone = { Ремонт: 'info', ГТМ: 'ok', Исследование: 'muted', Ввод: 'line' };
  return (
    <Card title="Ремонты, мероприятия и исследования" pad0>
      <Table size="small" className="tbl">
        <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Дата</TableCell><TableCell>Тип</TableCell><TableCell>Событие</TableCell><TableCell>Результат</TableCell><TableCell>Источник</TableCell></TableRow></TableHead>
        <TableBody>{rows.map((x) => <TableRow><TableCell sx={{ pl: 2.5 }} className="num">{x.t}</TableCell><TableCell><Badge tone={tone[x.kind]}>{x.kind}</Badge></TableCell><TableCell className="b">{x.e}</TableCell><TableCell>{x.d}</TableCell><TableCell><Src>{x.src}</Src></TableCell></TableRow>)}</TableBody>
      </Table>
    </Card>
  );
}

// ---------- Скважина: окружение ----------
export function WellAround({ w, s }) {
  const ws = wellStatuses(s);
  const blk = BLOCKS.find((b) => inBlock(b, w.x, w.z));
  const cell = P4.cells.find((c) => c.inj === w.id || c.prods.some((x) => x.id === w.id));
  const near = GEO.wells.filter((x) => x.id !== w.id).map((x) => ({ x, d: Math.hypot(x.x - w.x, x.z - w.z) * 25 })).sort((a, b) => a.d - b.d).slice(0, 8);
  return (
    <div class="grid g2" style={{ alignItems: 'start' }}>
      <Card title="Привязка">
        <Facts items={[
          { l: 'Участок', v: blk?.name || 'вне блоков', d: blk?.sub },
          { l: w.type === 'inj' ? 'ВРП' : 'АГЗУ', v: NODE[w.vrp || w.agzu]?.name || '—' },
          { l: 'Пластовое давление в районе', v: fmtNum(pres(w.x, w.z, p4State(s).k), 1), u: 'МПа', d: 'по карте изобар' },
        ]} />
        {cell && (
          <Box sx={{ mt: 2 }}>
            <H>Ячейка заводнения · {cell.title.toLowerCase()}</H>
            {cell.inj !== w.id && <Typography sx={{ fontSize: 13.5, mb: 1 }}>Влияние нагн. скв. {WELL[cell.inj].num} на скважину: доля <b>{String(cell.prods.find((x) => x.id === w.id).k).replace('.', ',')}</b> · ABAI УЗ 2.0</Typography>}
            {cell.inj === w.id && cell.prods.map((x) => <a class="linkrow" href={`#/object/${x.id}`}><span class="b" style={{ width: 80 }}>скв. {WELL[x.id].num}</span><span class="bar" style={{ width: 140 }}><i style={{ width: `${Math.round(x.k * 140)}px` }} /></span><span class="num xs">{String(x.k).replace('.', ',')}</span></a>)}
            <Box sx={{ mt: 1 }}><Btn size="sm" href="#/object/blk3">Карточка участка</Btn></Box>
          </Box>
        )}
      </Card>
      <Card title="Соседние скважины" pad0>
        <Table size="small" className="tbl">
          <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Скважина</TableCell><TableCell>Состояние</TableCell><TableCell className="r">Расстояние, м</TableCell><TableCell className="r">Нефть / закачка</TableCell></TableRow></TableHead>
          <TableBody>{near.map(({ x, d }) => { const kk = stOf(ws, x); return <TableRow className="click" onClick={() => (location.hash = `#/object/${x.id}`)}><TableCell sx={{ pl: 2.5 }} className="b">скв. {x.num}</TableCell><TableCell><span class="dot" style={{ background: STATUS_COLOR[kk], marginRight: 6 }} />{STATUS_LABEL[kk]}</TableCell><TableCell className="r">{Math.round(d)}</TableCell><TableCell className="r">{x.type === 'inj' ? `${x.qInj || 0} м³/сут` : `${fmtNum(wellNow(x, kk).qO, 1)} т/сут`}</TableCell></TableRow>; })}</TableBody>
        </Table>
      </Card>
    </div>
  );
}

// ---------- Документы объекта ----------
function DocList({ docs, s }) {
  const [doc, setDoc] = useState(null);
  return (
    <Card pad0>
      <Table size="small" className="tbl">
        <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Документ</TableCell><TableCell>Раздел</TableCell><TableCell>Источник</TableCell><TableCell>Дата</TableCell></TableRow></TableHead>
        <TableBody>{docs.map((d) => (
          <TableRow className="click" onClick={() => setDoc(d)}>
            <TableCell sx={{ pl: 2.5 }}><FileChip name={d.name} ext={d.ext} /></TableCell>
            <TableCell sx={{ fontSize: 13 }}>{d.step}</TableCell>
            <TableCell sx={{ fontSize: 13 }}>{d.src || d.author}</TableCell>
            <TableCell sx={{ fontSize: 13, whiteSpace: 'nowrap' }}>{typeof d.t === 'number' ? fmtWhen(d.t, s.clock) : d.date}</TableCell>
          </TableRow>
        ))}</TableBody>
      </Table>
      <DocDialog doc={doc} onClose={() => setDoc(null)} />
    </Card>
  );
}

export function WellDocs({ w, p, s }) {
  const krs = P4.cells.find((c) => c.krs).inj === w.id;
  const proc = w.num === '2117' ? allDocs(s, 'C2') : krs ? allDocs(s, 'C1').filter((d) => /КРС|ремонт|АВР|акт|сдач|план/i.test(d.name + d.step)) : [];
  const base = [
    { name: `Паспорт скважины ${w.num}`, ext: 'pdf', step: 'Паспорт', src: 'ABAI БД 2.0', date: '01.12.2026' },
    { name: `Дело скважины ${w.num}`, ext: 'zip', step: 'Паспорт', src: 'ABAI БД 2.0', date: `${p.spud}` },
    { name: 'Результаты ГДИС', ext: 'pdf', step: 'Исследования', src: 'ABAI БД 2.0', date: '2026' },
    ...(w.type === 'prod' ? [{ name: `Дизайн ГНО · ${p.equip.model}`, ext: 'pdf', step: 'Оборудование', src: 'ABAI Подбор ГНО', date: p.events[0]?.t }] : []),
    ...(p.events.filter((e) => /ремонт|смена/i.test(e.e)).map((e) => ({ name: `Акт выполненных работ · ${e.e.toLowerCase()}`, ext: 'pdf', step: 'Ремонты', src: 'АВР+', date: e.t }))),
  ];
  return <DocList s={s} docs={[...proc.map((d) => ({ ...d, step: `Работа · ${d.step}` })), ...base]} />;
}

// ---------- Участок: энергетическое состояние по ячейкам ----------
export function BlockEnergy({ s }) {
  const p4 = p4State(s);
  const fin = p4.k >= 1;
  // Отбор в пластовых условиях согласован с компенсацией: до мероприятий 84%, после — 102%
  const OFF0 = [164, 119, 53], COMP1 = [103, 99, 104];
  const rows = P4.cells.map((c, i) => {
    const inj = WELL[c.inj];
    const q = fin ? c.to : c.from;
    const comp = fin ? COMP1[i] : c.comp;
    const off = fin ? Math.round(c.to / (COMP1[i] / 100)) : OFF0[i];
    const P = c.prods.reduce((a, x) => a + pres(WELL[x.id].x, WELL[x.id].z, p4.k), 0) / c.prods.length;
    return { c, inj, off, q, comp, P };
  });
  const offT = rows.reduce((a, x) => a + x.off, 0), qT = rows.reduce((a, x) => a + x.q, 0);
  return (
    <>
      <Card title="Баланс отбора и закачки" sub="ABAI УЗ 2.0 · расчёт на дату" style={{ marginBottom: 18 }}>
        <Facts items={[
          { l: 'Отбор жидкости, пласт. усл.', v: fmtNum(offT), u: 'м³/сут' },
          { l: 'Закачка', v: fmtNum(qT), u: 'м³/сут' },
          { l: 'Компенсация текущая', v: fin ? '102' : '84', u: '%', d: 'норматив ≥ 100%', tone: fin ? 'ok' : 'bad' },
          { l: 'Компенсация накопленная', v: fin ? '92' : '91', u: '%' },
          { l: 'Пластовое давление', v: fin ? '9,6' : '8,9', u: 'МПа', d: 'начальное 12,2', tone: fin ? 'ok' : 'bad' },
        ]} />
      </Card>
      <Card title="Ячейки заводнения" pad0>
        <Table size="small" className="tbl">
          <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Ячейка</TableCell><TableCell className="r">Реагирующих</TableCell><TableCell className="r">Отбор, м³/сут</TableCell><TableCell className="r">Закачка, м³/сут</TableCell><TableCell className="r">Компенсация</TableCell><TableCell className="r">Pпл в зоне, МПа</TableCell><TableCell>Состояние</TableCell></TableRow></TableHead>
          <TableBody>{rows.map((x) => (
            <TableRow className="click" onClick={() => (location.hash = `#/object/${x.c.inj}`)}>
              <TableCell sx={{ pl: 2.5 }}><b>нагн. скв. {x.inj.num}</b><div class="xs mu">{x.c.problem}</div></TableCell>
              <TableCell className="r">{x.c.prods.length}</TableCell>
              <TableCell className="r">{x.off}</TableCell>
              <TableCell className="r b">{x.q}</TableCell>
              <TableCell className="r b" style={{ color: x.comp < 90 || x.comp > 120 ? '#c9363c' : '#128458' }}>{x.comp ? x.comp + '%' : '—'}</TableCell>
              <TableCell className="r">{fmtNum(x.P, 1)}</TableCell>
              <TableCell><Badge tone={fin ? 'ok' : x.comp < 90 || x.comp > 120 || !x.comp ? 'bad' : 'ok'}>{fin ? 'в норме' : !x.comp ? 'скважина в простое' : x.comp < 90 ? 'недокомпенсация' : 'перекомпенсация'}</Badge></TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      </Card>
    </>
  );
}

// ---------- Участок: мероприятия и работы ----------
export function BlockMeasures({ s }) {
  const ws = workState(s, 'C1');
  const p4 = p4State(s);
  const st = (c) => (p4.k >= 1 ? ['выполнено', 'ok'] : p4.launched ? ['выполняется', 'info'] : ws.exists && ws.acts.a3?.done ? ['согласовано', 'info'] : ws.exists && ws.acts.a2?.done ? ['на согласовании', 'warn'] : ['предложено системой', 'muted']);
  return (
    <>
      <Card title="Работа по участку" style={{ marginBottom: 18 }}>
        {ws.exists ? (
          <Stack direction="row" spacing={2} alignItems="center">
            <Box sx={{ flex: 1 }}><Typography sx={{ fontWeight: 650 }}>{WORKS.C1.title}</Typography><Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{ws.finished ? 'завершена' : `стадия: ${ws.stages[ws.cur].title.toLowerCase()}`} · открыта {fmtWhen(ws.started, s.clock)}</Typography></Box>
            <Box sx={{ width: 420 }}><StageBar stages={ws.stages} /></Box>
            <Btn kind="primary" size="sm" href="#/work/C1">Открыть</Btn>
          </Stack>
        ) : <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>Работа не открыта: сигнал о падении пластового давления ожидает решения ЦИО.</Typography>}
      </Card>
      <Card title="Мероприятия по ППД" sub="ABAI УЗ 2.0 · модуль Optimize" pad0>
        <Table size="small" className="tbl">
          <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Скважина</TableCell><TableCell>Мероприятие</TableCell><TableCell className="r">Закачка, м³/сут</TableCell><TableCell className="r">Δ нефть, т/сут</TableCell><TableCell>Статус</TableCell></TableRow></TableHead>
          <TableBody>{P4.cells.map((c) => { const [l, t] = st(c); return <TableRow><TableCell sx={{ pl: 2.5 }} className="b">нагн. скв. {WELL[c.inj].num}</TableCell><TableCell>{c.measure}</TableCell><TableCell className="r">{c.from} → <b>{c.to}</b></TableCell><TableCell className="r" style={{ color: '#128458' }}>+{fmtNum(c.dQo, 1)}</TableCell><TableCell><Badge tone={t}>{l}</Badge></TableCell></TableRow>; })}</TableBody>
        </Table>
      </Card>
    </>
  );
}

export function BlockDocs({ s }) {
  const proc = allDocs(s, 'C1');
  const base = [
    { name: 'Геолого-гидродинамическая модель · блок 3', ext: 'zip', step: 'Модели', src: 'ABAI УЗ 2.0 · tNavigator', date: 'адаптация 2026' },
    { name: 'Карта изобар на 01.11.2026', ext: 'png', step: 'Карты', src: 'ABAI УЗ 2.0', date: '01.11.2026' },
    { name: 'Анализ работы системы ППД · октябрь 2026', ext: 'pdf', step: 'Отчёты', src: 'ABAI УЗ 2.0', date: '05.11.2026' },
    { name: 'Технологическая схема разработки · В. Молдабек', ext: 'pdf', step: 'Проектные документы', src: 'Проектный институт', date: '2024' },
  ];
  return <DocList s={s} docs={[...proc.map((d) => ({ ...d, step: `Работа · ${d.step}` })), ...base]} />;
}
