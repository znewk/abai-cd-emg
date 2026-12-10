// ЦД скважины: мониторинг работы ГНО (тренды, рабочая точка на характеристике насоса, прогноз МРП по аналогам),
// подбор ГНО (сравнение дизайнов), бурение онлайн (глубина-время, траектория, параметры).
// Основа: ABAI Подбор ГНО (ИИ ПГНО, ИИ-Д-07, работает для ЭМГ), ТР 2.0, ABAI Цифровое бурение (Nedra RTM). Значения — демонстрационные.
import { useState } from 'preact/hooks';
import { Box, Stack, Typography, TextField, InputAdornment, Table, TableHead, TableBody, TableRow, TableCell, Tabs as MTabs, Tab, Radio } from '@mui/material';
import { Mui } from './mui.jsx';
import { Card, Badge, Btn, fmtNum, AKpi, KStrip, FilterPill } from './kit.jsx';
import { Icon } from './icons.jsx';
import { LineChart } from './chart.jsx';
import { st, mutate, toast, role } from '../state.js';
import { Module, SideSection, openObj } from './Module.jsx';
import { go, route } from '../router.js';
import { GEO, WELL, NODE } from '../data/field.js';
import { wellStatuses, STATUS_LABEL, wellNow } from './Field3D.jsx';
import { STATUS_COLOR } from '../three/scene.js';
import { wellProfile } from './Objects.jsx';

const n1 = (v) => fmtNum(v, Math.abs(v) < 100 ? 1 : 0);
function rng(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; }
const stOf = (ws, w) => ws[w.id] || (w.type === 'inj' ? 'inj' : w.status);
// Риск отказа за 90 суток: наработка относительно МРП и отклонения (демонстрационная оценка по аналогам)
function risk(w, k, p) {
  if (w.type !== 'prod' || !p.equip) return 0;
  const ratio = p.equip.run / (p.mrp || 420);
  const base = 0.05 + 0.5 * Math.max(0, Math.min(1, (ratio - 0.5) / 1.4));
  return Math.min(0.92, base + (k === 'alarm' ? 0.4 : k === 'warn' ? 0.12 : 0));
}

// Характеристика ЭЦН: напор H(Q) и КПД; рабочая точка — пересечение с характеристикой скважины
const PUMPS = [
  { id: 'cur', n: 'ЭЦН5-50-1300', q0: 50, h0: 1300, note: 'установлен · 418 сут', mrp: [300, 360, 450], eff: 0.48, cost: 0, kw: 32 },
  { id: 'rec', n: 'ЭЦН5-60-1200', q0: 60, h0: 1200, note: 'рекомендован ПГНО', mrp: [330, 410, 520], eff: 0.55, cost: 6.5, kw: 32, rec: true },
  { id: 'big', n: 'ЭЦН5-80-1200', q0: 80, h0: 1200, note: 'с запасом подачи', mrp: [250, 320, 400], eff: 0.44, cost: 7.2, kw: 45 },
];
const Hq = (p, q, wear = 1) => p.h0 * 1.25 * wear * (1 - (q / (p.q0 * 1.7)) ** 2);
const Hwell = (q) => 520 + 0.09 * q * q; // требуемый напор: подъём + потери
function opPoint(p, wear = 1) { let q = 1; for (let i = 0; i < 200; i++) { if (Hq(p, q, wear) <= Hwell(q)) break; q += 0.5; } return { q, h: Hwell(q) }; }

function PumpChart({ pumps, sel, wear }) {
  const W = 620, H = 260, pl = 48, pb = 34, pt = 14, pr = 12;
  const qmax = 120, hmax = 1800;
  const X = (q) => pl + (q / qmax) * (W - pl - pr), Y = (h) => pt + (1 - h / hmax) * (H - pt - pb);
  const curve = (f) => Array.from({ length: 61 }, (_, i) => i * 2).map((q, i) => `${i ? 'L' : 'M'}${X(q)},${Y(Math.max(0, f(q)))}`).join('');
  const cols = { cur: 'var(--abai-ui-text-2)', rec: 'var(--abai-ui-success)', big: 'var(--abai-ui-purple)' };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
      {[0, 400, 800, 1200, 1600].map((h) => <g><line x1={pl} x2={W - pr} y1={Y(h)} y2={Y(h)} stroke="var(--line2)" /><text x={pl - 6} y={Y(h) + 4} font-size="10.5" fill="var(--mu)" text-anchor="end">{h}</text></g>)}
      {[0, 20, 40, 60, 80, 100, 120].map((q) => <text x={X(q)} y={H - 16} font-size="10.5" fill="var(--mu)" text-anchor="middle">{q}</text>)}
      <text x={(W + pl) / 2} y={H - 2} font-size="10.5" fill="var(--mu)" text-anchor="middle">подача, м³/сут</text>
      <text x={pl + 4} y={pt + 10} font-size="10.5" fill="var(--mu)">напор, м</text>
      <path d={curve(Hwell)} fill="none" stroke="var(--abai-ui-warning)" stroke-width="2" stroke-dasharray="6 4" />
      {pumps.map((p) => {
        const on = sel === p.id || p.id === 'cur';
        const op = opPoint(p, p.id === 'cur' ? wear : 1);
        return (
          <g opacity={on ? 1 : 0.35}>
            <rect x={X(p.q0 * 0.75)} y={pt} width={X(p.q0 * 1.25) - X(p.q0 * 0.75)} height={H - pt - pb} fill={cols[p.id]} opacity=".07" />
            <path d={curve((q) => Hq(p, q, p.id === 'cur' ? wear : 1))} fill="none" stroke={cols[p.id]} stroke-width="2.4" />
            <circle cx={X(op.q)} cy={Y(op.h)} r="6" fill={cols[p.id]} stroke="var(--card)" stroke-width="2" />
            <text x={X(op.q) + 9} y={Y(op.h) - 8} font-size="11" font-weight="700" fill={cols[p.id]}>{p.id === 'cur' && wear < 1 ? 'факт' : p.n.split('-')[1]} · {Math.round(op.q)}</text>
          </g>
        );
      })}
      {wear < 1 && (() => { const op = opPoint(PUMPS[0], 1); return <g><circle cx={X(op.q)} cy={Y(op.h)} r="5" fill="none" stroke="var(--abai-ui-text-2)" stroke-width="2" stroke-dasharray="2 2" /><text x={X(op.q) + 8} y={Y(op.h) + 16} font-size="10.5" fill="var(--mu)">при вводе · {Math.round(op.q)}</text></g>; })()}
    </svg>
  );
}

function Mrp({ p10, p50, p90, run }) {
  const W = 620, H = 84, max = 700, X = (v) => 10 + (v / max) * (W - 20);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
      <line x1={X(0)} x2={X(max)} y1={30} y2={30} stroke="var(--line2)" stroke-width="8" stroke-linecap="round" />
      <line x1={X(p10)} x2={X(p90)} y1={30} y2={30} stroke="var(--abai-ui-success)" stroke-width="8" stroke-linecap="round" opacity=".6" />
      <line x1={X(p50)} x2={X(p50)} y1={18} y2={42} stroke="var(--abai-ui-success)" stroke-width="3" />
      <text x={X(p10)} y={60} font-size="11" fill="var(--mu)" text-anchor="middle">P10 · {p10}</text>
      <text x={X(p50)} y={13} font-size="11.5" font-weight="700" fill="var(--abai-ui-success)" text-anchor="middle">P50 · {p50} сут</text>
      <text x={X(p90)} y={60} font-size="11" fill="var(--mu)" text-anchor="middle">P90 · {p90}</text>
      {run != null && <><line x1={X(run)} x2={X(run)} y1={16} y2={44} stroke="var(--abai-ui-danger)" stroke-width="2.5" stroke-dasharray="3 2" /><text x={X(run)} y={78} font-size="11" font-weight="700" fill="var(--abai-ui-danger)" text-anchor="middle">наработка {run} сут</text></>}
    </svg>
  );
}

// ---------- Бурение онлайн ----------
function Drilling() {
  const r = rng(4612);
  const days = Array.from({ length: 22 }, (_, i) => i);
  const plan = days.map((d) => Math.min(1840, d < 8 ? d * 110 : 880 + (d - 8) * 72));
  const factN = 15;
  const fact = days.map((d, i) => (i <= factN ? Math.round(plan[i] * (i > 9 ? 0.96 : 1.01) - (i > 12 ? 30 : 0)) : null));
  const R0 = 252;
  const traj = Array.from({ length: 30 }, (_, i) => { const md = i * 62; if (md < 300) return { x: 0, y: md }; const a = Math.min(Math.PI / 2, (md - 300) / R0); const arc = (Math.PI / 2) * R0; return md - 300 < arc ? { x: R0 * (1 - Math.cos(a)), y: 300 + R0 * Math.sin(a) } : { x: R0 + (md - 300 - arc), y: 300 + R0 }; });
  const W = 620, H = 220, pl = 46, pb = 30, pt = 12;
  const X = (v) => pl + (v / 1300) * (W - pl - 12), Y = (v) => pt + (v / 600) * (H - pt - pb);
  const pt2 = traj.map((t, i) => `${i ? 'L' : 'M'}${X(t.x)},${Y(t.y)}`).join('');
  const factT = traj.slice(0, 19).map((t, i) => `${i ? 'L' : 'M'}${X(t.x)},${Y(t.y + (i > 12 ? (i - 12) * 0.8 : 0))}`).join('');
  const prm = [['Глубина забоя', '1 146', 'м', 'проект 1 840 м'], ['Мех. скорость', fmtNum(14 + r() * 3, 1), 'м/ч', 'план 15'], ['Нагрузка на долото', fmtNum(6 + r() * 2, 1), 'т', 'норма 5–9'], ['Обороты ротора', String(Math.round(60 + r() * 20)), 'об/мин', ''], ['Давление на стояке', fmtNum(11 + r() * 2, 1), 'МПа', ''], ['Расход раствора', fmtNum(24 + r() * 3, 1), 'л/с', '']];
  return (
    <>
      <div class="grid g2" style={{ marginBottom: 16 }}>
        <Card title="Глубина — время" sub="План по программе бурения против факта суточных сводок">
          <LineChart h={220} w={620} series={[{ name: 'Факт', color: 'var(--abai-ui-primary)', data: days.map((d, i) => ({ x: d, y: fact[i] })), area: true, dots: true }, { name: 'План', color: 'var(--abai-ui-success)', dash: true, data: days.map((d, i) => ({ x: d, y: plan[i] })) }]} xFmt={(x) => `${x} сут`} xTicks={8} yMin={0} />
        </Card>
        <Card title="Траектория: вертикальная проекция" sub="Проект против факта по инклинометрии · горизонтальный участок">
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
            {[0, 200, 400, 600].map((v) => <g><line x1={pl} x2={W - 12} y1={Y(v)} y2={Y(v)} stroke="var(--line2)" /><text x={pl - 6} y={Y(v) + 4} font-size="10.5" fill="var(--mu)" text-anchor="end">{v}</text></g>)}
            <rect x={pl} y={Y(540)} width={W - pl - 12} height={Y(575) - Y(540)} fill="#e3612b" opacity=".18" />
            <text x={W - 16} y={Y(540) - 4} font-size="10.5" fill="#e3612b" text-anchor="end">продуктивный пласт</text>
            <path d={pt2} fill="none" stroke="var(--abai-ui-success)" stroke-width="2" stroke-dasharray="6 4" />
            <path d={factT} fill="none" stroke="var(--abai-ui-primary)" stroke-width="3" />
            <text x={pl + 4} y={H - 4} font-size="10.5" fill="var(--mu)">смещение, м → · глубина по вертикали, м ↓</text>
          </svg>
        </Card>
      </div>
      <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1.4fr) minmax(0,1fr)' }}>
        <Card title="Параметры бурения в реальном времени" sub="Датчики буровой установки · обновлено 08:39">
          <div class="facts" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>{prm.map(([l, v, u, d]) => <div class="fact"><div class="l">{l}</div><div class="v">{v}<small> {u}</small></div>{d && <div class="d">{d}</div>}</div>)}</div>
        </Card>
        <Card title="Предупреждения" sub="Раннее выявление осложнений — функция RTM, на стенде много ложных тревог" pad0>
          {[['warn', '08:12', 'Рост момента на роторе +18% за 30 мин', 'возможна посадка — проверить промывку'], ['info', '06:40', 'Отставание от графика 3,2 сут', 'НПВ: ожидание долота 14 ч (подрядчик)'], ['ok', 'вчера', 'Вход в продуктивный пласт по ГИС', 'кровля на 542 м по вертикали']].map(([t, h, a, b]) => (
            <Box sx={{ px: 2.5, py: 1.25, borderTop: '1px solid var(--line2)' }}><Stack direction="row" spacing={1} alignItems="center"><Badge tone={t}>{h}</Badge><Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{a}</Typography></Stack><Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 0.25 }}>{b}</Typography></Box>
          ))}
        </Card>
      </div>
    </>
  );
}

// ---------- Модуль «ЦД скважины» ----------
const RISKF = [['all', 'Весь фонд', () => true], ['hi', 'Высокий риск > 60%', (x) => x.r > 0.6], ['mid', 'Средний 35–60%', (x) => x.r > 0.35 && x.r <= 0.6], ['dev', 'С отклонением', (x) => x.k === 'alarm' || x.k === 'warn'], ['esp', 'УЭЦН', (x) => x.w.gno === 'УЭЦН'], ['shgn', 'ШГН', (x) => x.w.gno !== 'УЭЦН']];
export function WellTwin() {
  const s = st.value;
  const ws = wellStatuses(s);
  const [tab, setTab] = useState(route.value.query.tab || 'mon');
  const [id, setId] = useState(route.value.query.w || 'w2117');
  const [q, setQ] = useState('');
  const [rf, setRf] = useState('all');
  const [pump, setPump] = useState('rec');
  const prods = GEO.wells.filter((w) => w.type === 'prod');
  const list = prods.map((w) => { const k = stOf(ws, w); const p = wellProfile(w, k); return { w, k, p, r: risk(w, k, p) }; }).sort((a, b) => b.r - a.r);
  const F = RISKF.find((x) => x[0] === rf)[2];
  const flt0 = list.filter((x) => F(x) && (!q || x.w.num.includes(q.replace(/\D/g, ''))));
  const flt = flt0.slice(0, 30);
  const cur = list.find((x) => x.w.id === id) || list[0];
  const { w, k, p } = cur;
  const hero = w.num === '2117';
  const now = wellNow(w, k);
  const r = rng(Number(w.num) * 3 + 1);
  const esp = w.gno === 'УЭЦН';
  const hrs = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`);
  const cur0 = Number(String(p.tele?.[0]?.v || '30').replace(',', '.'));
  const series = (base, drift, noise) => hrs.map((h, i) => ({ x: h, y: +(base + (hero && k === 'alarm' ? drift * (i / 23) : 0) + (r() - 0.5) * noise).toFixed(1) }));
  const tok = series(hero && k === 'alarm' ? 31.2 : cur0, hero && k === 'alarm' ? -6.5 : 0, 0.8);
  const lvl = series(hero && k === 'alarm' ? 360 : Number(p.tele?.[1]?.v || 350), hero && k === 'alarm' ? 50 : 0, 6);
  const wear = hero && k === 'alarm' ? 0.44 : 0.97;
  const mrp = hero ? PUMPS[0].mrp : [Math.round((p.mrp || 420) * 0.8), p.mrp || 420, Math.round((p.mrp || 420) * 1.25)];
  const reasons = esp ? [['Износ рабочих органов', 0.45], ['Засорение мехпримесями', 0.25], ['Снижение изоляции ПЭД', 0.18], ['Прочее', 0.12]] : [['Обрыв штанг', 0.41], ['Износ плунжерной пары', 0.27], ['Утечки в НКТ', 0.19], ['Прочее', 0.13]];
  const reqs = s.gnoReq || {};
  const reqGno = () => {
    const P = PUMPS.find((x) => x.id === pump);
    mutate((x) => { x.gnoReq = { ...(x.gnoReq || {}), [w.id]: { pump: P.n, at: '01.12.2026 08:40' } }; });
    toast({ role: role.value, title: `Заявка на ГНО по скв. ${w.num} сформирована`, text: `${P.n} · направлена в отдел добычи НГДУ и на склад`, ms: 5000 });
  };
  const tone = (x) => (x.k === 'alarm' || x.r > 0.6 ? 'var(--abai-ui-danger)' : x.k === 'warn' || x.r > 0.35 ? 'var(--abai-ui-warning)' : 'var(--abai-ui-success)');
  const drill = tab === 'drill';

  const sections = drill ? [
    <SideSection title="скв. 4612 · бурение" subtitle="горизонтальная · проект 1 840 м" stats={[
      { label: 'Текущий забой', value: '1 146', unit: 'м' },
      { label: 'Выполнено', value: '62', unit: '%' },
      { label: 'Отставание', value: '−3,2', unit: 'сут', tone: 'warn' },
      { label: 'Откл. от траектории', value: '4,8', unit: 'м', tone: 'ok' },
    ]} />,
    <SideSection title="Передача данных" subtitle="WITSML · задержка 6 с" tabs items={[{ id: 'rig', label: 'Буровая установка', meta: 'онлайн', dot: 'var(--abai-ui-success)' }, { id: 'gis', label: 'ГИС в процессе бурения', meta: '06:40', dot: 'var(--abai-ui-success)' }, { id: 'mud', label: 'Станция ГТИ', meta: 'онлайн', dot: 'var(--abai-ui-success)' }]} collapsible={false} />,
    <SideSection title="Связанные объекты" tabs items={[{ id: 'p', label: 'ЦД пласта · перспективы бурения', icon: 'plast', onClick: () => go('/twin/plast?view=crns') }, { id: 'i', label: 'Подключение к АГЗУ-8', icon: 'infra', onClick: () => go('/twin/infra') }]} />,
  ] : [
    <SideSection title="Поиск" collapsible={false}>
      <div class="abai-input__control" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Icon n="search" s={13} /><input value={q} onInput={(e) => setQ(e.target.value)} placeholder="Номер скважины" style={{ flex: 1, background: 'transparent', border: 0, outline: 0, color: 'inherit', font: 'inherit' }} />{q && <span class="click mu" onClick={() => setQ('')}>×</span>}</div>
    </SideSection>,
    <SideSection title="Фильтр фонда" tabs items={RISKF.map(([k2, l, f]) => ({ id: k2, label: l, meta: list.filter(f).length, active: rf === k2 }))} onItem={setRf} />,
    <SideSection title="Фонд по риску отказа" subtitle="90 суток · по наработке и аналогам" count={flt0.length} tabs
      items={flt.map((x) => ({ id: x.w.id, label: `скв. ${x.w.num} · ${x.w.gno}`, meta: `${Math.round(x.r * 100)}%`, dot: tone(x), active: x.w.id === w.id }))}
      onItem={setId}>
      {flt0.length === 0 && <div class="xs mu2">Скважин не найдено</div>}
      {flt0.length > 30 && <div class="xs mu2" style={{ padding: '4px 2px' }}>Показаны 30 из {flt0.length} · уточните фильтр или номер</div>}
    </SideSection>,
  ];
  const actions = [
    { id: 'mon', label: 'Мониторинг ГНО', icon: 'pump', active: tab === 'mon', onClick: () => setTab('mon') },
    { id: 'gno', label: 'Подбор ГНО', icon: 'target', active: tab === 'gno', badge: cur.r > 0.5 ? '!' : null, variant: cur.r > 0.5 ? 'warning' : undefined, onClick: () => setTab('gno') },
    { id: 'drill', label: 'Бурение · скв. 4612', icon: 'well', active: drill, onClick: () => setTab('drill') },
  ];
  const metrics = drill ? [
    { label: 'Мех. скорость', value: '15,2', unit: 'м/ч' },
    { label: 'НПВ', value: '14', unit: 'ч', tone: 'warn' },
    { label: 'Данные', value: 'онлайн', tone: 'ok' },
  ] : [
    { label: 'Дебит нефти', value: n1(now.qO), unit: 'т/сут', tone: k === 'alarm' ? 'bad' : '' },
    { label: p.tele?.[0]?.l || 'Ток', value: p.tele?.[0]?.v, unit: p.tele?.[0]?.u, tone: p.tele?.[0]?.tone },
    { label: 'Дин. уровень', value: p.tele?.[1]?.v, unit: 'м', tone: p.tele?.[1]?.tone },
    { label: 'Наработка', value: p.equip?.run, unit: `сут / МРП ${mrp[1]}` },
    { label: 'Риск 90 сут', value: `${Math.round(cur.r * 100)}%`, tone: cur.r > 0.6 ? 'bad' : cur.r > 0.35 ? 'warn' : 'ok' },
  ];
  const crumbs = [['ЭМГ', '/'], ['В. Молдабек', '/field'], ['ЦД скважины', null], [drill ? 'скв. 4612 · бурение' : `скв. ${w.num}`]];
  const badge = drill ? { label: 'Бурение онлайн', tone: 'info' } : { label: STATUS_LABEL[k], tone: k === 'alarm' ? 'bad' : k === 'warn' ? 'warn' : k === 'work' ? 'ok' : 'info' };

  return (
    <Mui>
      <Module title="ЦД скважины" subtitle="ГНО · риск отказа · бурение" icon="well" sections={sections}
        crumbs={crumbs} badge={badge} actions={actions} metrics={metrics}>
        {drill ? <Drilling /> : (
          <>
            <div class="row gap6 wrap" style={{ alignItems: 'center' }}>
              <span class="xs mu grow">{w.gno} · {p.equip?.model} · {NODE[w.agzu]?.name} · горизонт {p.hor}{reqs[w.id] && <> · <Badge tone="info">заявка на ГНО: {reqs[w.id].pump}</Badge></>}</span>
              <Btn size="sm" onClick={() => openObj(w.id)}>Сводка</Btn>
              <Btn size="sm" href={`#/field?mode=well&sel=${w.id}`} icon="map">На карте</Btn>
              <Btn size="sm" href={`#/object/${w.id}`}>Карточка скважины</Btn>
            </div>
            {tab === 'mon' ? (
              <>
                <div class="grid g2">
                  <Card title={esp ? 'Ток двигателя за сутки, А' : 'Загрузка привода за сутки, %'} sub="Телеметрия ИСУ · каждые 15 минут">
                    <LineChart h={170} w={620} series={[{ name: 'Факт', color: hero && k === 'alarm' ? 'var(--abai-ui-danger)' : 'var(--abai-ui-primary)', data: tok, area: true }]} xTicks={7} legend={false} />
                  </Card>
                  <Card title="Динамический уровень за сутки, м" sub="Расчёт по давлению на приёме / эхолот">
                    <LineChart h={170} w={620} series={[{ name: 'Факт', color: hero && k === 'alarm' ? 'var(--abai-ui-warning)' : 'var(--abai-ui-primary)', data: lvl, area: true }]} xTicks={7} legend={false} />
                  </Card>
                </div>
                <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1.2fr) minmax(0,1fr)' }}>
                  <Card title="Рабочая точка насоса" sub={hero && k === 'alarm' ? 'Характеристика просела: подача упала с 52 до 31 м³/сут — износ рабочих органов' : 'Характеристика насоса и требуемый напор скважины (пунктир)'}>
                    <PumpChart pumps={[PUMPS[0]]} sel="cur" wear={wear} />
                  </Card>
                  <Card title="Прогноз межремонтного периода" sub="ИИ ПГНО (ИИ-Д-07) · медиана по 38 аналогам · работает для ЭМГ">
                    <Mrp p10={mrp[0]} p50={mrp[1]} p90={mrp[2]} run={p.equip?.run} />
                    <div class="xs mu" style={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.05em', margin: '10px 0 6px' }}>Вероятная причина отказа</div>
                    <Stack spacing={0.75}>{reasons.map(([l, v]) => <Box><Stack direction="row" sx={{ fontSize: 12 }}><Box sx={{ flex: 1 }}>{l}</Box><b class="num">{Math.round(v * 100)}%</b></Stack><Box sx={{ height: 4, bgcolor: 'var(--line2)', borderRadius: 9, mt: 0.3 }}><Box sx={{ height: 4, borderRadius: 9, width: `${v * 100}%`, bgcolor: 'var(--accent)' }} /></Box></Box>)}</Stack>
                    {cur.r > 0.5 && <Btn kind="primary" size="sm" icon="target" style={{ marginTop: 12 }} onClick={() => setTab('gno')}>Подобрать замену ГНО</Btn>}
                  </Card>
                </div>
              </>
            ) : (
              <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1.2fr) minmax(0,1fr)' }}>
                <Card title="Сравнение дизайнов на характеристике" sub="Рабочая точка — пересечение с требуемым напором скважины">
                  <PumpChart pumps={PUMPS} sel={pump} wear={1} />
                </Card>
                <Card title="Варианты ГНО" sub="ABAI Подбор ГНО · МРП по аналогам (ИИ ПГНО)" pad0>
                  <Table size="small" className="tbl">
                    <TableHead><TableRow><TableCell style={{ width: 30 }} /><TableCell>Насос</TableCell><TableCell className="r">Подача</TableCell><TableCell className="r">КПД</TableCell><TableCell className="r">МРП P50</TableCell><TableCell className="r">Затраты, млн ₸</TableCell></TableRow></TableHead>
                    <TableBody>{PUMPS.map((x) => { const op = opPoint(x); return (
                      <TableRow className={`click ${pump === x.id ? 'sel' : ''}`} onClick={() => setPump(x.id)}>
                        <TableCell><Radio size="small" checked={pump === x.id} sx={{ p: 0.25 }} /></TableCell>
                        <TableCell><b>{x.n}</b><div class="xs mu">{x.note}</div>{x.rec && <Badge tone="ok">рекомендован</Badge>}</TableCell>
                        <TableCell className="r num">{Math.round(op.q)}</TableCell>
                        <TableCell className="r num">{Math.round(x.eff * 100)}%</TableCell>
                        <TableCell className="r num b">{x.mrp[1]}</TableCell>
                        <TableCell className="r num">{x.cost ? fmtNum(x.cost, 1) : '—'}</TableCell>
                      </TableRow>
                    ); })}</TableBody>
                  </Table>
                  <Box sx={{ p: 2 }}>
                    <div class="small" style={{ color: 'var(--ink2)' }}>{pump === 'rec' ? 'ЭЦН5-60 выходит в рабочую зону с запасом по подаче и даёт наибольший МРП по аналогам.' : pump === 'big' ? 'ЭЦН5-80 работает левее рабочей зоны: перегрев и меньший МРП.' : 'Текущий насос изношен: рабочая точка ушла из рабочей зоны.'}</div>
                    <div class="row gap6" style={{ marginTop: 12 }}>
                      {hero ? <Btn kind="primary" size="sm" icon="flow" href="#/work/C2">Работа по замене ГНО · скв. 2117</Btn>
                        : reqs[w.id] ? <Badge tone="info">Заявка сформирована · {reqs[w.id].pump}</Badge>
                        : <Btn kind="primary" size="sm" icon="doc" disabled={pump === 'cur'} onClick={reqGno}>Сформировать заявку на ГНО</Btn>}
                    </div>
                  </Box>
                </Card>
              </div>
            )}
          </>
        )}
        <p class="xs mu">Тренды, характеристики насосов, МРП и параметры бурения — демонстрационные. ИИ ПГНО (k-NN по аналогам) работает для ЭМГ; эффект модели в паспорте не указан.</p>
      </Module>
    </Mui>
  );
}
