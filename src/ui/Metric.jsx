// Интерактивные показатели рабочего стола: значение, отклонение, тренд с подсказкой, расшифровка с переходами
import { useState } from 'preact/hooks';
import { Box, Paper, Typography, Stack, Tooltip } from '@mui/material';
import { Icon } from './icons.jsx';
import { go } from '../router.js';
import { fmtNum } from './kit.jsx';
import { calc } from './FieldMap.jsx';
import { MONTHS, PRES, COMP } from './forms_r4.jsx';
import { p4State } from './chain.js';
import { workState } from '../data/works.js';
import { P4, WELL } from '../data/field.js';

const TONE = { bad: '#c9363c', warn: '#b0700a', ok: '#128458', '': '#1f5fd1' };

// Тренд: линия, заливка, линия плана/норматива, подсказка при наведении
function Trend({ data, color, refV: refLine, refLabel, fmt, h = 46 }) {
  const [hi, setHi] = useState(null);
  const W = 260;
  const vals = data.map((d) => d.v).concat(refLine != null ? [refLine] : []);
  const lo = Math.min(...vals), top = Math.max(...vals);
  const span = top - lo || 1;
  const X = (i) => (i / (data.length - 1)) * W;
  const Y = (v) => 4 + (1 - (v - lo) / span) * (h - 8);
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(d.v).toFixed(1)}`).join('');
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * (data.length - 1));
    setHi(Math.max(0, Math.min(data.length - 1, i)));
  };
  const p = hi != null ? data[hi] : null;
  return (
    <Box sx={{ position: 'relative', mt: 1 }} onMouseMove={move} onMouseLeave={() => setHi(null)} onClick={(e) => e.stopPropagation()}>
      <svg viewBox={`0 0 ${W} ${h}`} preserveAspectRatio="none" style={{ width: '100%', height: h, display: 'block', overflow: 'visible' }}>
        <path d={`${line}L${W},${h}L0,${h}Z`} fill={color} opacity=".08" />
        {refLine != null && <line x1="0" x2={W} y1={Y(refLine)} y2={Y(refLine)} stroke="#8a97ab" stroke-dasharray="4 4" stroke-width="1" vector-effect="non-scaling-stroke" />}
        <path d={line} fill="none" stroke={color} stroke-width="2" vector-effect="non-scaling-stroke" />
        {p && <line x1={X(hi)} x2={X(hi)} y1="0" y2={h} stroke="#c3cede" stroke-width="1" vector-effect="non-scaling-stroke" />}
      </svg>
      <Box sx={{ position: 'absolute', width: 8, height: 8, borderRadius: '50%', bgcolor: color, border: '2px solid #fff', boxShadow: '0 0 0 1px ' + color, left: `calc(${(100 * (p ? hi : data.length - 1)) / (data.length - 1)}% - 4px)`, top: Y((p || data[data.length - 1]).v) - 4, pointerEvents: 'none' }} />
      {p && (
        <Box sx={{ position: 'absolute', bottom: h + 6, left: `clamp(0px, calc(${(100 * hi) / (data.length - 1)}% - 60px), calc(100% - 130px))`, bgcolor: '#0e1c33', color: '#fff', px: 1, py: 0.5, borderRadius: '7px', fontSize: 12, whiteSpace: 'nowrap', pointerEvents: 'none', zIndex: 2 }}>
          {p.x} · <b>{fmt(p.v)}</b>{refLabel ? <span style={{ opacity: 0.7 }}> · {refLabel}</span> : null}
        </Box>
      )}
    </Box>
  );
}

// Сегментная полоса для структуры (например, отклонения по видам)
function Bars({ parts }) {
  const total = parts.reduce((a, p) => a + p.n, 0) || 1;
  return (
    <Box sx={{ mt: 1.25 }}>
      <Box sx={{ display: 'flex', height: 10, borderRadius: 9, overflow: 'hidden', gap: '2px' }}>
        {parts.map((p) => <Tooltip title={`${p.l}: ${p.n}`}><Box onClick={(e) => { e.stopPropagation(); go(p.to); }} sx={{ flex: p.n / total, bgcolor: p.c, cursor: 'pointer', '&:hover': { opacity: 0.8 } }} /></Tooltip>)}
      </Box>
    </Box>
  );
}

export function Metric({ m }) {
  const c = TONE[m.tone || ''];
  return (
    <Paper variant="outlined" onClick={() => m.to && go(m.to)}
      sx={{ p: 2, pb: 1.5, borderRadius: '12px', cursor: m.to ? 'pointer' : 'default', display: 'flex', flexDirection: 'column', minWidth: 0, transition: 'box-shadow .15s, border-color .15s', '&:hover': m.to ? { boxShadow: 3, borderColor: '#bcd0ef', '& .go': { color: 'primary.main' } } : {} }}>
      <Stack direction="row" alignItems="center" spacing={1}>
        <Typography sx={{ fontSize: 13, color: 'text.secondary', flex: 1 }} noWrap>{m.label}</Typography>
        {m.to && <Box className="go" sx={{ color: '#a3afc2', display: 'flex' }}><Icon n="arrow" s={15} /></Box>}
      </Stack>
      <Stack direction="row" alignItems="baseline" spacing={1.25} sx={{ mt: 0.5 }}>
        <Box className="num" sx={{ fontSize: 30, fontWeight: 680, letterSpacing: '-.02em', lineHeight: 1.15 }}>{m.value}{m.unit && <Box component="small" sx={{ fontSize: 15, color: 'text.secondary', fontWeight: 500, ml: 0.5 }}>{m.unit}</Box>}</Box>
        {m.delta && <Box sx={{ fontSize: 13, fontWeight: 650, color: TONE[m.delta.tone || ''], whiteSpace: 'nowrap' }}>{m.delta.t}</Box>}
      </Stack>
      {m.foot && <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 0.25 }} noWrap>{m.foot}</Typography>}
      {m.trend && <Trend data={m.trend} color={c} refV={m.ref} refLabel={m.refLabel} fmt={m.fmt || ((v) => fmtNum(v, 1))} />}
      {m.parts && <Bars parts={m.parts} />}
      {m.why && (
        <Box sx={{ mt: 1.25, pt: 1, borderTop: '1px solid #eef2f7', display: 'flex', flexDirection: 'column', gap: 0.4 }}>
          {m.why.map((x) => (
            <Stack direction="row" alignItems="center" spacing={0.75} onClick={(e) => { if (x.to) { e.stopPropagation(); go(x.to); } }}
              sx={{ fontSize: 12.5, cursor: x.to ? 'pointer' : 'default', borderRadius: '6px', mx: -0.75, px: 0.75, py: 0.25, '&:hover': x.to ? { bgcolor: '#f1f5fc', '& .t': { color: 'primary.main' } } : {} }}>
              {x.dot && <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: x.dot, flexShrink: 0 }} />}
              <Box className="t" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#3f4f68' }}>{x.t}</Box>
              {x.v && <Box className="num" sx={{ fontWeight: 650, color: x.tone ? TONE[x.tone] : 'text.primary', whiteSpace: 'nowrap' }}>{x.v}</Box>}
            </Stack>
          ))}
        </Box>
      )}
    </Paper>
  );
}

export function MetricRow({ items }) {
  return <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${items.length}, minmax(0,1fr))`, gap: 1.75, mb: 2.25 }}>{items.map((m) => <Metric m={m} />)}</Box>;
}

// ---------- Данные показателей ----------
function rng(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; }
const PLAN = 2521;

export function deskMetrics(s) {
  const c = calc(s);
  const p4 = p4State(s);
  const r = rng(77);
  // Добыча за 30 суток: вокруг 2 490 т, последние сутки — текущее значение
  const days = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(2026, 11, 1 - i);
    const v = i === 0 ? c.qO : 2486 + (r() - 0.5) * 34 + (i < 10 ? -6 : 0);
    days.push({ x: `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`, v: Math.round(v) });
  }
  const dPlan = ((c.qO - PLAN) / PLAN) * 100;
  const h = WELL.w2117;
  const hs = c.ws.w2117 || 'alarm';
  const heroLoss = hs === 'alarm' ? 6.3 - 3.8 : hs === 'repair' ? 6.3 : 0;
  const c1 = workState(s, 'C1');
  const krs = P4.cells.find((x) => x.krs);
  const done = p4.k >= 1;
  const mon = (arr, after) => [...MONTHS.map((x, i) => ({ x, v: arr[i] })), ...(done ? after : [])];

  const prod = {
    label: 'Добыча нефти · сутки', value: fmtNum(c.qO), unit: 'т', to: '/field?mode=prod',
    delta: { t: `${dPlan > 0 ? '+' : ''}${fmtNum(dPlan, 1)}% к плану`, tone: dPlan < 0 ? 'bad' : 'ok' },
    foot: `план ${fmtNum(PLAN)} т · жидкость ${fmtNum(c.qL)} м³`, tone: dPlan < -1 ? 'bad' : '',
    trend: days, ref: PLAN, refLabel: `план ${fmtNum(PLAN)}`, fmt: (v) => `${fmtNum(v)} т`,
    why: [
      heroLoss > 0 ? { dot: '#c9363c', t: `скв. ${h.num} · ${hs === 'repair' ? 'в ремонте' : 'отклонение добычи'}`, v: `−${fmtNum(heroLoss, 1)} т`, tone: 'bad', to: '/object/w2117' } : { dot: '#128458', t: `скв. ${h.num} · режим восстановлен`, v: '+2,3 т', tone: 'ok', to: '/object/w2117' },
      { dot: '#8a97ab', t: `Простой и ремонт · ${c.stop + c.repair} скв.`, v: `${fmtNum(c.idleQ)} т`, to: '/field?mode=prod&f=stop' },
    ],
  };
  const comp = {
    label: 'Компенсация отбора · блок 3', value: done ? 102 : 84, unit: '%', to: '/field?mode=plast&sel=blk3',
    delta: { t: done ? '+18 п.п. за 2 мес.' : '−13 п.п. за год', tone: done ? 'ok' : 'bad' }, tone: done ? 'ok' : 'bad',
    foot: 'норматив ≥ 100% · помесячно', trend: mon(COMP, [{ x: '12.26', v: 99 }, { x: '01.27', v: 102 }]), ref: 100, refLabel: 'норматив 100%', fmt: (v) => `${v}%`,
    why: done ? [{ dot: '#128458', t: 'Мероприятия ППД выполнены', v: '3 из 3', tone: 'ok', to: '/work/C1' }]
      : [
        { dot: '#c9363c', t: `Нагн. скв. ${WELL[krs.inj].num} в простое`, v: '0 м³', tone: 'bad', to: `/object/${krs.inj}` },
        c1.exists ? { dot: '#1f5fd1', t: `Оптимизация ППД · ${c1.stages[c1.cur].title.toLowerCase()}`, to: '/work/C1' } : { dot: '#e7a01b', t: 'Сигнал не взят в работу', to: '/field?mode=plast&sel=blk3' },
      ],
  };
  const pres = {
    label: 'Пластовое давление · блок 3', value: done ? '9,6' : '8,9', unit: 'МПа', to: '/object/blk3',
    delta: { t: done ? '+0,7 МПа' : '−1,7 МПа за год', tone: done ? 'ok' : 'bad' }, tone: done ? 'ok' : 'bad',
    foot: 'начальное 12,2 МПа · помесячно', trend: mon(PRES, [{ x: '12.26', v: 9.2 }, { x: '01.27', v: 9.6 }]), fmt: (v) => `${fmtNum(v, 1)} МПа`,
    why: [
      { dot: '#e7a01b', t: 'Темп снижения', v: done ? 'остановлен' : '0,15 МПа/мес', tone: done ? 'ok' : 'bad', to: '/field?mode=plast&sel=blk3' },
      { dot: '#8a97ab', t: 'Ячейки заводнения блока 3', v: `${P4.cells.length}`, to: '/field?mode=plast&f=inj' },
    ],
  };
  const att = c.alarm + c.warn;
  const dev = {
    label: 'Отклонения по фонду', value: att, unit: 'скв.', to: '/field?mode=prod&f=att', tone: c.alarm ? 'bad' : 'warn',
    delta: c.alarm ? { t: `${c.alarm} критичное`, tone: 'bad' } : null,
    foot: `выявлены автоматически · в ремонте ${c.repair}`,
    parts: [
      { l: 'Отклонение добычи', n: c.alarm, c: '#e5484d', to: '/field?mode=prod&f=alarm' },
      { l: 'Отклонение режима', n: c.warn, c: '#e7a01b', to: '/field?mode=prod&f=warn' },
      { l: 'В ремонте', n: c.repair, c: '#5b6ee8', to: '/field?mode=prod&f=repair' },
    ].filter((x) => x.n),
    why: [
      { dot: '#e5484d', t: 'Отклонение добычи', v: String(c.alarm), to: '/field?mode=prod&f=alarm' },
      { dot: '#e7a01b', t: 'Отклонение режима', v: String(c.warn), to: '/field?mode=prod&f=warn' },
      { dot: '#5b6ee8', t: 'В ремонте', v: String(c.repair), to: '/field?mode=prod&f=repair' },
    ],
  };
  // Потери нефти к плану по причинам (ЦД добычи · структура потерь)
  const lossT = Math.max(0, PLAN - c.qO);
  const warnL = Math.round(c.prods.filter((w) => (c.ws[w.id] || w.status) === 'warn').reduce((a, w) => a + w.qO, 0) * 0.12);
  const rest = Math.max(0, lossT - warnL - heroLoss);
  const repL = Math.round(rest * 0.62);
  const losses = days.map((d) => ({ x: d.x, v: Math.max(0, PLAN - d.v) }));
  const loss = {
    label: 'Потери нефти к плану · сутки', value: fmtNum(lossT), unit: 'т', to: '/field?mode=prod&f=att', tone: lossT > 50 ? 'bad' : 'warn',
    delta: { t: `${fmtNum((lossT / PLAN) * 100, 1)}% плана`, tone: 'bad' }, foot: 'структура потерь · ЦД добычи',
    trend: losses, fmt: (v) => `${fmtNum(v)} т`,
    why: [
      { dot: '#5b6ee8', t: `Ремонт скважин · ${c.repair} скв.`, v: `${fmtNum(repL)} т`, to: '/field?mode=prod&f=repair' },
      { dot: '#e7a01b', t: `Отклонения режима · ${c.warn} скв.`, v: `${fmtNum(warnL)} т`, to: '/field?mode=prod&f=warn' },
      { dot: '#8a97ab', t: `Простой · ${c.stop} скв.`, v: `${fmtNum(rest - repL)} т`, to: '/field?mode=prod&f=stop' },
      ...(heroLoss > 0 ? [{ dot: '#e5484d', t: `скв. ${h.num} · ${hs === 'repair' ? 'в ремонте' : 'отклонение добычи'}`, v: `${fmtNum(heroLoss, 1)} т`, to: '/object/w2117' }] : []),
    ],
  };
  // Компенсация отбора по месторождению; худший участок — в расшифровке
  const FC = [99, 99, 98, 98, 98, 97, 97, 97, 97, 96, 97, 97];
  const compF = {
    label: 'Компенсация отбора · месторождение', value: done ? 100 : 97, unit: '%', to: '/field?mode=plast', tone: done ? 'ok' : 'warn',
    delta: { t: done ? 'в нормативе' : 'ниже норматива', tone: done ? 'ok' : 'bad' }, foot: 'норматив ≥ 100% · помесячно',
    trend: [...MONTHS.map((x, i) => ({ x, v: FC[i] })), ...(done ? [{ x: '12.26', v: 99 }, { x: '01.27', v: 100 }] : [])], ref: 100, refLabel: 'норматив 100%', fmt: (v) => `${v}%`,
    why: done ? [{ dot: '#128458', t: 'Блок 3 · мероприятия ППД выполнены', v: '102%', tone: 'ok', to: '/object/blk3' }, { dot: '#8a97ab', t: 'Блоки 2 и 5 · на контроле', v: '97–98%', to: '/field?mode=plast&f=blocks' }]
      : [
        { dot: '#c9363c', t: 'Блок 3 · падение пластового давления', v: '84%', tone: 'bad', to: '/field?mode=plast&sel=blk3' },
        { dot: '#e7a01b', t: 'Блоки 2 и 5 · ниже норматива', v: '97–98%', to: '/field?mode=plast&f=blocks' },
        c1.exists ? { dot: '#1f5fd1', t: `Оптимизация ППД · ${c1.stages[c1.cur].title.toLowerCase()}`, to: '/work/C1' } : null,
      ].filter(Boolean),
  };
  const fund = {
    label: 'Фонд в работе', value: c.on.length, unit: `из ${c.prods.length}`, to: '/field?mode=prod', foot: `коэффициент эксплуатации ${fmtNum(c.on.length / c.prods.length, 2)}`,
    parts: [{ l: 'В работе', n: c.on.length, c: '#2e9d6c', to: '/field?mode=prod' }, { l: 'В ремонте', n: c.repair, c: '#5b6ee8', to: '/field?mode=prod&f=repair' }, { l: 'Простой', n: c.stop, c: '#a3afc2', to: '/field?mode=prod&f=stop' }],
    why: [{ dot: '#5b6ee8', t: 'В ремонте', v: String(c.repair), to: '/field?mode=prod&f=repair' }, { dot: '#a3afc2', t: 'Простой', v: String(c.stop), to: '/field?mode=prod&f=stop' }],
  };
  const meas = {
    label: 'Качество замеров · сутки', value: '99,7', unit: '%', to: '/field?mode=infra', tone: 'ok', foot: 'достоверных замеров АГЗУ',
    why: [{ dot: '#e7a01b', t: 'скв. 1305 · нет достоверного замера 3 сут', to: '/object/w1305' }, { dot: '#8a97ab', t: 'Телеметрия ИСУ', v: '371 из 372' }, { dot: '#8a97ab', t: 'Расходомеры на нагнетательных', v: '45 из 61' }],
  };
  return { prod, comp, pres, dev, loss, compF, fund, meas, c };
}
