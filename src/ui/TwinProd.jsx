// ЦД добычи: план-факт с раскрытием ЭМГ → НГДУ → ДНС → АГЗУ → скважина, факторный анализ отклонения,
// оперативный прогноз на конец суток по двухчасовой сводке, классификация фонда.
// Основа: ABAI ЦД добычи (Nedra Digital Twin), процессы Д2.2–2.3, Д3.11. Значения — демонстрационные.
import { useState } from 'preact/hooks';
import { Box, Stack, Typography, Table, TableHead, TableBody, TableRow, TableCell } from '@mui/material';
import { Mui } from './mui.jsx';
import { Card, Badge, Btn, fmtNum, AKpi, KStrip, FilterPill } from './kit.jsx';
import { Icon } from './icons.jsx';
import { LineChart } from './chart.jsx';
import { st } from '../state.js';
import { go } from '../router.js';
import { GEO, NODE } from '../data/field.js';
import { wellStatuses, STATUS_LABEL, wellNow } from './Field3D.jsx';
import { STATUS_COLOR } from '../three/scene.js';
import { PRICE, money, fmtM, PLAN } from './analytics.js';

const n1 = (v) => fmtNum(v, Math.abs(v) < 100 ? 1 : 0);
const stOf = (ws, w) => ws[w.id] || w.status;
function rng(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; }

// План и факт по скважине; факторы отклонения
function wellPF(w, k) {
  const now = wellNow(w, k);
  const r = rng(Number(w.num) * 7 + 3);
  let plan = w.qO, fact = now.qO, f = {};
  if (w.num === '2117') { plan = 6.2; f.gno = plan - fact; }
  else if (k === 'warn') { plan = w.qO / 0.88; f.reg = plan - fact; }
  else if (k === 'repair') { plan = w.qO * 0.35; fact = 0; f.rep = plan; }
  else if (k === 'stop') { plan = 0; fact = 0; }
  else { const d = (r() - 0.55) * 0.08 * w.qO; fact = w.qO; plan = w.qO - d; if (d < 0) f.wc = -d; else f.plus = d; }
  return { plan, fact, f };
}
const FACT = [['reg', 'Отклонение от режима', 'var(--abai-ui-warning)'], ['gno', 'Снижение подачи ГНО', 'var(--abai-ui-danger)'], ['rep', 'Ремонты сверх графика', '#5b6ee8'], ['wc', 'Рост обводнённости', 'var(--abai-ui-teal)'], ['meas', 'Замер и учёт', 'var(--abai-ui-text-2)'], ['plus', 'Сверх плана', 'var(--abai-ui-success)']];

function build(s) {
  const ws = wellStatuses(s);
  const prods = GEO.wells.filter((w) => w.type === 'prod');
  const rows = prods.map((w) => { const k = stOf(ws, w); return { w, k, ...wellPF(w, k) }; });
  const tp = rows.reduce((a, r) => a + r.plan, 0);
  const sc = PLAN / tp; // план сводится к плану актива
  rows.forEach((r) => { r.plan *= sc; if (r.f.plus) r.f.plus *= 1; });
  const agg = (rs) => {
    const o = { plan: 0, fact: 0, f: {}, n: rs.length, on: 0, dev: 0 };
    for (const r of rs) { o.plan += r.plan; o.fact += r.fact; if (['work', 'warn', 'alarm'].includes(r.k)) o.on++; if (['warn', 'alarm'].includes(r.k)) o.dev++; for (const [k, v] of Object.entries(r.f)) o.f[k] = (o.f[k] || 0) + v; }
    const gap = o.plan - o.fact - Object.entries(o.f).reduce((a, [k, v]) => a + (k === 'plus' ? -v : v), 0);
    o.f.meas = (o.f.meas || 0) + gap;
    return o;
  };
  const agzu = GEO.agzu.map((a) => { const rs = rows.filter((r) => r.w.agzu === a.id); return { id: a.id, l: a.name, lvl: 3, rows: rs, ...agg(rs) }; });
  const dns = { id: 'dns1', l: 'ДНС-1', lvl: 2, kids: agzu, ...agg(rows) };
  const ngdu = { id: 'ngdu', l: 'НГДУ «Кайнармунайгаз» · В. Молдабек', lvl: 1, kids: [dns], ...agg(rows) };
  const emg = { id: 'emg', l: 'АО «Эмбамунайгаз»', lvl: 0, kids: [ngdu], ...agg(rows) };
  return { rows, emg, all: [emg, ngdu, dns, ...agzu] };
}

// Факторный анализ: водопад план → факторы → факт
function FactorWf({ o }) {
  const W = 620, H = 230, pl = 46, pb = 54, pt = 18;
  const items = FACT.map(([k, l, c]) => ({ k, l, c, v: k === 'plus' ? (o.f.plus || 0) : -(o.f[k] || 0) })).filter((x) => Math.abs(x.v) > 0.05);
  const bars = [{ l: 'План', v: o.plan, base: 0, c: '#8fa6d6' }];
  let cur = o.plan;
  for (const it of items) { bars.push({ l: it.l, v: it.v, base: it.v < 0 ? cur + it.v : cur, c: it.c, d: true }); cur += it.v; }
  bars.push({ l: 'Факт', v: o.fact, base: 0, c: 'var(--abai-ui-primary)' });
  const lo = Math.min(o.fact, o.plan) * 0.985, hi = Math.max(o.fact, o.plan, ...bars.map((b) => b.base + Math.abs(b.v))) * 1.005;
  const lo2 = Math.max(0, lo - (hi - lo) * 0.6);
  const Y = (v) => pt + (1 - (v - lo2) / (hi - lo2)) * (H - pt - pb);
  const bw = (W - pl - 10) / bars.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
      {[0, 1, 2, 3].map((i) => { const v = lo2 + ((hi - lo2) * i) / 3; return <g><line x1={pl} x2={W - 10} y1={Y(v)} y2={Y(v)} stroke="var(--line2)" /><text x={pl - 6} y={Y(v) + 4} font-size="10.5" fill="var(--mu)" text-anchor="end">{n1(v)}</text></g>; })}
      {bars.map((b, i) => {
        const top = b.d ? b.base + Math.abs(b.v) : b.v, bot = b.d ? b.base : lo2;
        const x = pl + i * bw + bw * 0.18, w = bw * 0.64;
        return (
          <g>
            <rect x={x} y={Y(top)} width={w} height={Math.max(2, Y(bot) - Y(top))} rx="3" fill={b.c} />
            <text x={x + w / 2} y={Y(top) - 4} font-size="11" text-anchor="middle" font-weight="650" fill={b.d ? (b.v < 0 ? 'var(--bad)' : 'var(--ok)') : 'var(--ink)'}>{b.d ? (b.v > 0 ? '+' : '−') + n1(Math.abs(b.v)) : n1(b.v)}</text>
            <foreignObject x={pl + i * bw} y={H - pb + 5} width={bw} height={pb - 5}><div style={{ fontSize: 10, lineHeight: 1.15, textAlign: 'center', color: 'var(--mu)' }}>{b.l}</div></foreignObject>
          </g>
        );
      })}
    </svg>
  );
}

export function ProdTwin() {
  const s = st.value;
  PRICE.value;
  const B = build(s);
  const [open, setOpen] = useState({ emg: true, ngdu: true, dns1: true });
  const [sel, setSel] = useState('emg');
  const [cls, setCls] = useState(null);
  const node = B.all.find((x) => x.id === sel) || B.emg;
  const dev = node.fact - node.plan;
  // двухчасовая сводка за сутки и прогноз на конец суток (сейчас 08:40)
  const hrs = ['00', '02', '04', '06', '08', '10', '12', '14', '16', '18', '20', '22'];
  const r = rng(sel.length * 13 + 5);
  const known = 5;
  const rate = node.fact / 12;
  const day = hrs.map((h, i) => ({ x: h + ':00', y: i < known ? +(rate * (0.97 + r() * 0.06)).toFixed(1) : null, p: node.plan / 12 }));
  const fcv = day.map((d, i) => ({ x: d.x, y: i >= known - 1 ? +(rate * (i === known - 1 ? 1 : 0.995)).toFixed(1) : null }));
  const endFc = day.slice(0, known).reduce((a, d) => a + d.y, 0) + rate * 0.995 * (12 - known);
  // классификация фонда
  const CL = [
    ['ok', 'Работают по режиму', B.rows.filter((x) => x.k === 'work'), 'var(--abai-ui-success)', 'контроль по сводке'],
    ['warn', 'Ниже режима', B.rows.filter((x) => x.k === 'warn'), 'var(--abai-ui-warning)', 'суточное задание НГДУ'],
    ['alarm', 'Отклонение добычи', B.rows.filter((x) => x.k === 'alarm'), 'var(--abai-ui-danger)', 'сигнал ЦИО, анализ причины'],
    ['wc', 'Рост обводнённости', B.rows.filter((x) => x.f.wc > 0.3), 'var(--abai-ui-teal)', 'проверка ППД ячейки'],
    ['rep', 'В ремонте', B.rows.filter((x) => x.k === 'repair'), '#5b6ee8', 'контроль ТКРС'],
    ['stop', 'Простой', B.rows.filter((x) => x.k === 'stop'), 'var(--abai-ui-text-2)', 'решение по выводу'],
  ];
  const clsRows = cls ? CL.find((c) => c[0] === cls)[2].slice().sort((a, b) => (b.plan - b.fact) - (a.plan - a.fact)).slice(0, 12) : [];
  const Row = ({ o, depth }) => {
    const d = o.fact - o.plan, pct = (d / o.plan) * 100;
    const has = o.kids || o.rows;
    return (
      <>
        <TableRow className={`click ${sel === o.id ? 'sel' : ''}`} onClick={() => setSel(o.id)}>
          <TableCell sx={{ pl: 1.5 + depth * 2.25 }}>
            <Stack direction="row" spacing={0.75} alignItems="center">
              {has ? <Box onClick={(e) => { e.stopPropagation(); setOpen({ ...open, [o.id]: !open[o.id] }); }} sx={{ display: 'flex', color: 'var(--mu)', cursor: 'pointer' }}><Icon n={open[o.id] ? 'chevd' : 'chev'} s={14} /></Box> : <Box sx={{ width: 14 }} />}
              <span class={o.lvl < 3 ? 'b' : ''}>{o.l}</span>
            </Stack>
          </TableCell>
          <TableCell className="r num">{n1(o.plan)}</TableCell>
          <TableCell className="r num b">{n1(o.fact)}</TableCell>
          <TableCell className="r num" style={{ color: d < 0 ? 'var(--bad)' : 'var(--ok)' }}>{d > 0 ? '+' : ''}{n1(d)}</TableCell>
          <TableCell sx={{ width: 140 }}>
            <Stack direction="row" alignItems="center" spacing={0.75}><Box sx={{ flex: 1, height: 6, bgcolor: 'var(--line2)', borderRadius: 9, position: 'relative' }}><Box sx={{ position: 'absolute', left: d < 0 ? `${50 - Math.min(50, Math.abs(pct) * 5)}%` : '50%', width: `${Math.min(50, Math.abs(pct) * 5)}%`, top: 0, bottom: 0, bgcolor: d < 0 ? 'var(--bad)' : 'var(--ok)', borderRadius: 9 }} /></Box><span class="num xs" style={{ width: 44, textAlign: 'right' }}>{fmtNum(pct, 1)}%</span></Stack>
          </TableCell>
          <TableCell className="r num" sx={{ whiteSpace: 'nowrap' }}>{o.on} / {o.n}</TableCell>
          <TableCell className="r num" style={{ color: o.dev ? 'var(--warn)' : undefined }}>{o.dev || '—'}</TableCell>
        </TableRow>
        {has && open[o.id] && (o.kids || []).map((k) => <Row o={k} depth={depth + 1} />)}
        {o.rows && open[o.id] && o.rows.slice().sort((a, b) => (a.fact - a.plan) - (b.fact - b.plan)).slice(0, 8).map((x) => (
          <TableRow className="click" onClick={() => go('/object/' + x.w.id)}>
            <TableCell sx={{ pl: 1.5 + (depth + 1) * 2.25 }}><Stack direction="row" spacing={0.75} alignItems="center"><Box sx={{ width: 14 }} /><span class="dot" style={{ background: STATUS_COLOR[x.k] }} /><span>скв. {x.w.num}</span><span class="xs mu">{x.w.gno}</span></Stack></TableCell>
            <TableCell className="r num">{n1(x.plan)}</TableCell><TableCell className="r num">{n1(x.fact)}</TableCell>
            <TableCell className="r num" style={{ color: x.fact - x.plan < 0 ? 'var(--bad)' : 'var(--ok)' }}>{n1(x.fact - x.plan)}</TableCell>
            <TableCell sx={{ fontSize: 12, color: 'text.secondary' }}>{STATUS_LABEL[x.k]}</TableCell><TableCell /><TableCell />
          </TableRow>
        ))}
      </>
    );
  };
  const rr = rng(77); const days30 = Array.from({ length: 30 }, (_, i) => { const d = new Date(2026, 11, 1 - 29 + i); return { x: `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`, f: i === 29 ? B.emg.fact : 2486 + (rr() - 0.5) * 34 - (i > 19 ? 6 : 0) }; });
  return (
    <Mui>
      <div class="page">
        <div class="ph"><div class="grow"><h1>ЦД добычи</h1><div class="lead">План-факт по иерархии объектов, причины отклонений, прогноз на конец суток и классификация фонда · ABAI ЦД добычи (Digital Twin) · Д2.2–2.3</div></div></div>
        <div class="fbar">
          <FilterPill icon="map" label="Месторождение" value="Восточный Молдабек" />
          <FilterPill icon="clock" label="Сутки" value="01.12.2026 · 08:40" />
          <FilterPill icon="prod" label="Показатель" value="нефть, т" />
          <FilterPill icon="data" label="Источник" value="АГЗУ + ИСУ, сводка 2 ч" />
        </div>
        <KStrip n={5}>
          <AKpi v={n1(B.emg.fact)} u="т/сут" l="Факт добычи нефти" bar={B.emg.fact / B.emg.plan} chip={{ t: `${fmtNum((B.emg.fact / B.emg.plan) * 100, 1)}% плана`, tone: 'bad' }} />
          <AKpi v={n1(B.emg.plan)} u="т/сут" l="План суток" chip={{ t: 'бизнес-план' }} />
          <AKpi v={n1(B.emg.fact - B.emg.plan)} u="т" l="Отклонение от плана" tone="bad" chip={{ t: `${fmtM(money(B.emg.plan - B.emg.fact))} ₸`, tone: 'bad' }} />
          <AKpi v={n1(endFc * (B.emg.fact / node.fact || 1))} u="т" l="Прогноз на конец суток" chip={{ t: 'по сводке 08:00', tone: 'warn' }} bar={0.36} />
          <AKpi v={`${B.emg.on}`} u={`из ${B.emg.n}`} l="Фонд в работе" chip={{ t: `отклонений ${B.emg.dev}`, tone: 'warn' }} bar={B.emg.on / B.emg.n} />
        </KStrip>
        <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1.35fr) minmax(0,1fr)', alignItems: 'start', marginBottom: 16 }}>
          <Card title="План-факт по объектам, т/сут" sub="Раскройте уровень · выберите строку — справа причины и прогноз" pad0>
            <Table size="small" className="tbl">
              <TableHead><TableRow><TableCell sx={{ pl: 2 }}>Объект</TableCell><TableCell className="r">План</TableCell><TableCell className="r">Факт</TableCell><TableCell className="r">Откл., т</TableCell><TableCell>Откл., %</TableCell><TableCell className="r">В работе</TableCell><TableCell className="r">Отклонения</TableCell></TableRow></TableHead>
              <TableBody><Row o={B.emg} depth={0} /></TableBody>
            </Table>
          </Card>
          <div class="col" style={{ gap: 16 }}>
            <Card title={`Факторный анализ · ${node.l}`} sub={`отклонение ${dev > 0 ? '+' : ''}${n1(dev)} т/сут · ${fmtM(money(Math.abs(dev)))} ₸ · факторный анализ (Digital Twin, на тесте)`}>
              <FactorWf o={node} />
            </Card>
            <Card title={`Сутки по сводке · ${node.l}`} sub={`2-часовая сводка ИМ · прогноз на конец суток ${n1(endFc)} т при плане ${n1(node.plan)}`}>
              <LineChart h={170} w={620} series={[{ name: 'Факт, т за 2 ч', color: 'var(--abai-ui-primary)', data: day.map((d) => ({ x: d.x, y: d.y })), dots: true }, { name: 'Прогноз', color: 'var(--abai-ui-warning)', dash: true, data: fcv }, { name: 'План', color: 'var(--abai-ui-success)', dash: true, data: day.map((d) => ({ x: d.x, y: d.p })) }]} xTicks={6} />
            </Card>
          </div>
        </div>
        <Card title="Классификация фонда" sub="Ежедневный список скважин, требующих внимания, с причиной и действием · функция Digital Twin (на тесте)" style={{ marginBottom: 16 }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0,1fr))', gap: 1.25 }}>
            {CL.map(([k, l, rs, c, act]) => (
              <Box onClick={() => setCls(cls === k ? null : k)} sx={{ p: 1.5, borderRadius: '8px', border: '1px solid', borderColor: cls === k ? c : 'var(--line)', bgcolor: cls === k ? 'var(--hover)' : 'var(--surface)', cursor: 'pointer', '&:hover': { borderColor: c } }}>
                <Stack direction="row" alignItems="center" spacing={0.75}><Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: c }} /><Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>{l}</Typography></Stack>
                <Typography className="num" sx={{ fontSize: 24, fontWeight: 700 }}>{rs.length}</Typography>
                <Typography sx={{ fontSize: 11.5, color: 'var(--mu2)' }}>→ {act}</Typography>
              </Box>
            ))}
          </Box>
          {cls && (
            <Table size="small" className="tbl" style={{ marginTop: 12 }}>
              <TableHead><TableRow><TableCell>Скважина</TableCell><TableCell>АГЗУ</TableCell><TableCell className="r">План</TableCell><TableCell className="r">Факт</TableCell><TableCell className="r">Откл.</TableCell><TableCell>Действие</TableCell></TableRow></TableHead>
              <TableBody>{clsRows.map((x) => (
                <TableRow className="click" onClick={() => go('/object/' + x.w.id)}>
                  <TableCell className="b">скв. {x.w.num} <span class="xs mu">{x.w.gno}</span></TableCell><TableCell>{NODE[x.w.agzu]?.name}</TableCell>
                  <TableCell className="r num">{n1(x.plan)}</TableCell><TableCell className="r num">{n1(x.fact)}</TableCell><TableCell className="r num" style={{ color: x.fact < x.plan ? 'var(--bad)' : undefined }}>{n1(x.fact - x.plan)}</TableCell>
                  <TableCell>{CL.find((c) => c[0] === cls)[4]}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          )}
        </Card>
        <Card title="Добыча нефти за 30 суток, т/сут" sub="Факт против плана · последние сутки — оперативная оценка">
          <LineChart h={210} w={1300} series={[{ name: 'Факт', color: 'var(--abai-ui-primary)', data: days30.map((d) => ({ x: d.x, y: Math.round(d.f) })), area: true }, { name: 'План', color: 'var(--abai-ui-success)', dash: true, data: days30.map((d) => ({ x: d.x, y: PLAN })) }]} xTicks={10} />
        </Card>
        <p class="xs mu" style={{ marginTop: 14 }}>План, факт, факторы и сводка — демонстрационные. В системе план приходит из бизнес-плана, факт — из замеров АГЗУ и телеметрии (Д1), факторный анализ — функция Digital Twin, на стенде.</p>
      </div>
    </Mui>
  );
}
