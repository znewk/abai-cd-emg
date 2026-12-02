// Карта актива: режим (обзор, добыча, пласт и ППД, наземная инфраструктура, скважина в разрезе)
// одновременно переключает вид 3D-модели, показатели, боковую панель и таблицу объектов.
import { useState, useEffect } from 'preact/hooks';
import { Box, Paper, Tabs, Tab, Typography, Stack, Button, Chip, Autocomplete, TextField } from '@mui/material';
import { Mui } from './mui.jsx';
import { Card, Btn, Badge, fmtNum } from './kit.jsx';
import { Icon } from './icons.jsx';
import { Field3D, wellStatuses, STATUS_LABEL, wellNow } from './Field3D.jsx';
import { STATUS_COLOR } from '../three/scene.js';
import { st, role, mutate } from '../state.js';
import { route, go } from '../router.js';
import { GEO, WELL, NODE, FIELD, P4, BLOCKS, BLOCK, pres } from '../data/field.js';
import { signalsFor, takeSignal } from '../data/works.js';
import { WellsGrid, BlocksGrid, NodesGrid, blockStats } from './Registry.jsx';
import { ObjCard, WorkAction, wellProfile } from './Objects.jsx';
import { p4State } from './chain.js';

const MODES = [
  { k: 'overview', l: 'Обзор', ic: 'map' },
  { k: 'prod', l: 'Добыча', ic: 'prod', twin: 'prod' },
  { k: 'plast', l: 'Пласт и ППД', ic: 'plast', twin: 'plast' },
  { k: 'infra', l: 'Наземная инфраструктура', ic: 'infra', twin: 'infra' },
  { k: 'well', l: 'Скважина в разрезе', ic: 'well', twin: 'well' },
];
const H = 600;
const stOf = (ws, w) => ws[w.id] || (w.type === 'inj' ? 'inj' : w.type === 'drill' ? 'drill' : w.status);
const sum = (a, f) => a.reduce((x, w) => x + f(w), 0);

// ---------- Сводные показатели по текущему состоянию ----------
export function calc(s) {
  const ws = wellStatuses(s);
  const p4 = p4State(s);
  const prods = GEO.wells.filter((w) => w.type === 'prod');
  const inj = GEO.wells.filter((w) => w.type === 'inj');
  const k = (w) => stOf(ws, w);
  const on = prods.filter((w) => ['work', 'warn', 'alarm'].includes(k(w)));
  const qO = sum(on, (w) => wellNow(w, k(w)).qO);
  const qL = sum(on, (w) => wellNow(w, k(w)).qL);
  const injOn = inj.filter((w) => k(w) === 'inj');
  const cnt = (st0) => prods.filter((w) => k(w) === st0).length;
  return {
    ws, p4, prods, inj, on, qO, qL,
    wc: sum(on, (w) => w.wc * wellNow(w, k(w)).qL) / qL,
    alarm: cnt('alarm'), warn: cnt('warn'), repair: cnt('repair'), stop: cnt('stop'),
    idleQ: sum(prods.filter((w) => ['repair', 'stop'].includes(k(w))), (w) => w.qO),
    injOn: injOn.length, qInj: sum(injOn, (w) => w.qInj || 0), meters: inj.filter((w) => w.flowmeter).length,
    P: sum(GEO.wells, (w) => pres(w.x, w.z, p4.k)) / GEO.wells.length,
  };
}

function Metrics({ items }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${items.length}, minmax(0,1fr))`, borderTop: '1px solid', borderColor: 'divider' }}>
      {items.map((m, i) => (
        <Box onClick={m.on} title={m.on ? 'Показать в таблице' : undefined}
          sx={{ px: 2.5, py: 1.5, minWidth: 0, borderLeft: i ? '1px solid #e1e7f0' : 0, cursor: m.on ? 'pointer' : 'default', bgcolor: m.active ? '#eef4ff' : 'transparent', boxShadow: m.active ? 'inset 0 -2px 0 #1f5fd1' : 'none', '&:hover': m.on ? { bgcolor: m.active ? '#eef4ff' : '#f7f9fd' } : {} }}>
          <Typography noWrap sx={{ fontSize: 12.5, color: 'text.secondary' }}>{m.l}</Typography>
          <Box className="num" sx={{ fontSize: 22, fontWeight: 680, letterSpacing: '-.02em', lineHeight: 1.35, color: m.tone === 'bad' ? 'error.main' : m.tone === 'warn' ? 'warning.main' : m.tone === 'ok' ? 'success.main' : 'text.primary' }}>
            {m.v}{m.u && <Box component="small" sx={{ fontSize: 13, color: 'text.secondary', fontWeight: 500, ml: 0.5 }}>{m.u}</Box>}
          </Box>
          <Typography noWrap sx={{ fontSize: 12.5, color: 'text.secondary' }}>{m.f}</Typography>
        </Box>
      ))}
    </Box>
  );
}

// Секция боковой панели
function Sect({ title, right, children, grow }) {
  return (
    <Paper variant="outlined" sx={{ borderRadius: '12px', overflow: 'hidden', flexShrink: 0, ...(grow ? { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } : {}) }}>
      <Stack direction="row" alignItems="center" sx={{ px: 2, pt: 1.5, pb: 1 }}>
        <Typography sx={{ fontSize: 14.5, fontWeight: 650, flex: 1 }}>{title}</Typography>{right}
      </Stack>
      <Box sx={grow ? { overflow: 'auto', flex: 1, minHeight: 0 } : undefined}>{children}</Box>
    </Paper>
  );
}

const Row = ({ on, active, dot, ic, icColor, t, s: sub, right, onClick }) => (
  <div class={`li click ${active ? 'on' : ''}`} style={{ display: 'flex', alignItems: 'center', padding: '8px 16px', gap: 10, borderTop: '1px solid #eef2f7', background: active ? '#eef4ff' : undefined }} onClick={onClick}>
    {dot && <span class="dot" style={{ background: dot, width: 10, height: 10, flexShrink: 0 }} />}
    {ic && <span class="ticon" style={{ width: 28, height: 28, color: icColor || '#1f5fd1' }}><Icon n={ic} s={14} /></span>}
    <div class="grow" style={{ minWidth: 0 }}><div class="t" style={{ fontSize: 13.5 }}>{t}</div>{sub && <div class="s" style={{ fontSize: 12.5 }}>{sub}</div>}</div>
    {right}
  </div>
);

// Сигналы двойника: взять в работу или открыть работу
function Signals({ s, twin, onSelect }) {
  const list = signalsFor(s).filter((g) => !twin || g.twin === twin);
  if (!list.length) return null;
  const open = (g) => {
    if (g.wid) return go(`/work/${g.wid}`);
    if (g.run) return go(`/run/${g.run.id}`);
    if (WELL[g.obj] || NODE[g.obj] || BLOCK[g.obj]) return onSelect(g.obj);
  };
  return (
    <Sect title="Сигналы" right={<Chip size="small" label={list.filter((g) => !g.inWork).length + ' новых'} sx={{ height: 20, fontSize: 11.5 }} />}>
      {list.map((g) => (
        <Box sx={{ px: 2, py: 1.1, borderTop: '1px solid #eef2f7', display: 'flex', gap: 1.25, alignItems: 'flex-start' }}>
          <Box sx={{ mt: '5px', width: 8, height: 8, borderRadius: '50%', flexShrink: 0, bgcolor: g.sev === 'high' ? 'error.main' : g.sev === 'mid' ? 'warning.main' : 'primary.main' }} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontSize: 13.5, fontWeight: 600, cursor: 'pointer', '&:hover': { color: 'primary.main' } }} onClick={() => open(g)}>{g.title}</Typography>
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>{g.src}</Typography>
          </Box>
          {g.inWork ? <Button size="small" onClick={() => open(g)}>Открыть</Button>
            : g.starts && role.value === 'cio' ? <Button size="small" variant="contained" disableElevation onClick={() => { mutate((x) => takeSignal(x, g.id)); go(`/work/${g.starts}`); }}>Взять в работу</Button>
            : <Button size="small" onClick={() => open(g)}>Показать</Button>}
        </Box>
      ))}
    </Sect>
  );
}

const ATT = ['alarm', 'warn', 'repair'];
function Attention({ c, sel, onSelect, onFilter, kinds = ATT, title = 'Требуют внимания' }) {
  const list = c.prods.filter((w) => kinds.includes(stOf(c.ws, w)));
  list.sort((a, b) => kinds.indexOf(stOf(c.ws, a)) - kinds.indexOf(stOf(c.ws, b)) || wellNow(b, stOf(c.ws, b)).qO - wellNow(a, stOf(c.ws, a)).qO);
  return (
    <Sect grow title={`${title} · ${list.length}`} right={<Button size="small" onClick={() => onFilter(kinds.length === 1 ? kinds[0] : 'att')}>В таблице</Button>}>
      <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ px: 2, pb: 1 }}>
        {kinds.map((k) => <Chip size="small" variant="outlined" onClick={() => onFilter(k)} label={`${STATUS_LABEL[k]} · ${list.filter((w) => stOf(c.ws, w) === k).length}`}
          icon={<Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: STATUS_COLOR[k], ml: '8px !important' }} />} sx={{ fontSize: 12 }} />)}
      </Stack>
      {list.slice(0, 40).map((w) => {
        const k = stOf(c.ws, w);
        return <Row active={sel === w.id} dot={STATUS_COLOR[k]} t={`скв. ${w.num}`} s={`${STATUS_LABEL[k]} · ${w.gno}`} onClick={() => onSelect(w.id)}
          right={<span class="num xs" style={{ color: '#3f4f68', whiteSpace: 'nowrap' }}>{fmtNum(wellNow(w, k).qO, 1)} т/сут</span>} />;
      })}
    </Sect>
  );
}

// ---------- Боковые панели режимов ----------
function PanelOverview({ s, c, sel, onSelect, onFilter }) {
  return <><Signals s={s} onSelect={onSelect} /><Attention c={c} sel={sel} onSelect={onSelect} onFilter={onFilter} /></>;
}

function PanelProd({ s, c, sel, onSelect, onFilter }) {
  const rows = BLOCKS.map((b) => ({ b, ...blockStats(s, b, c.ws) }));
  const max = Math.max(...rows.map((r) => r.qO));
  return (
    <>
      <Signals s={s} twin="prod" onSelect={onSelect} />
      <Sect title="Добыча нефти по участкам">
        <Box sx={{ px: 2, pb: 1.5 }}>
          {rows.map((r) => (
            <Box sx={{ py: 0.6, cursor: 'pointer', '&:hover .lb': { color: 'primary.main' } }} onClick={() => onSelect(r.b.id)}>
              <Stack direction="row" sx={{ fontSize: 13 }}><Box className="lb" sx={{ flex: 1, fontWeight: sel === r.b.id ? 700 : 550 }}>{r.b.name}</Box><span class="num">{fmtNum(r.qO, 1)} т/сут</span></Stack>
              <Box sx={{ height: 6, borderRadius: 9, bgcolor: '#eef2f7', mt: 0.4 }}><Box sx={{ height: 6, borderRadius: 9, width: `${(r.qO / max) * 100}%`, bgcolor: r.alert ? 'warning.main' : 'primary.main' }} /></Box>
            </Box>
          ))}
        </Box>
      </Sect>
      <Attention c={c} sel={sel} onSelect={onSelect} onFilter={onFilter} kinds={['alarm', 'warn']} title="Отклонения" />
    </>
  );
}

function PanelPlast({ s, c, sel, onSelect, cell, setCell }) {
  const p4 = c.p4;
  return (
    <>
      <Signals s={s} twin="plast" onSelect={onSelect} />
      <Sect title="Пластовое давление, МПа">
        <Box sx={{ px: 2, pb: 1.5 }}>
          <Box sx={{ height: 10, borderRadius: 9, background: 'linear-gradient(90deg,#2c4fd6,#21a8c9,#4cc36b,#e8c33a,#e3612b)' }} />
          <Stack direction="row" justifyContent="space-between" sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5 }}><span>8,0</span><span>9,0</span><span>10,0</span><span>11,0</span><span>12,5</span></Stack>
          <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5 }}>Изобары через 0,5 МПа · кровля продуктивного пласта</Typography>
        </Box>
      </Sect>
      <Sect title="Участки">
        {BLOCKS.map((b) => {
          const r = blockStats(s, b, c.ws);
          return <Row active={sel === b.id} ic="plast" icColor={r.alert ? '#e7a01b' : '#1f5fd1'} t={b.name} s={r.state} onClick={() => onSelect(b.id)}
            right={<Box sx={{ textAlign: 'right', whiteSpace: 'nowrap', fontSize: 12.5 }}><Box className="num" sx={{ fontWeight: 650, color: r.alert ? 'error.main' : 'text.primary' }}>{fmtNum(r.P, 1)} МПа</Box><Box sx={{ color: r.comp < 90 ? 'error.main' : 'text.secondary' }}>компенсация {r.comp}%</Box></Box>} />;
        })}
      </Sect>
      <Sect title="Ячейки заводнения · блок 3" right={<Button size="small" href="#/object/blk3">Участок</Button>}>
        {P4.cells.map((x) => {
          const w = WELL[x.inj];
          const comp = p4.k >= 1 ? Math.round(95 + (x.to / 40)) : x.comp;
          return <Row active={cell === x.id} ic="target" icColor={comp < 90 || comp > 120 ? '#c9363c' : '#128458'} t={`Нагн. скв. ${w.num}`} s={p4.launched ? x.measure : x.problem} onClick={() => setCell(cell === x.id ? null : x.id)}
            right={<span class="num xs" style={{ whiteSpace: 'nowrap', color: comp < 90 || comp > 120 ? '#c9363c' : '#3f4f68', fontWeight: 600 }}>{comp}%</span>} />;
        })}
      </Sect>
    </>
  );
}

function PanelInfra({ s, c, sel, onSelect }) {
  const groups = [
    ['Подготовка и закачка', [
      { id: 'dns1', t: 'ДНС-1', s: `жидкость ${fmtNum(c.qL)} м³/сут`, ic: 'infra' },
      { id: 'kns1', t: 'КНС-1', s: `закачка ${fmtNum(c.qInj)} м³/сут`, ic: 'infra' },
    ]],
    ['Замерные установки', GEO.agzu.map((a) => {
      const wl = c.prods.filter((w) => w.agzu === a.id);
      const att = wl.filter((w) => ['alarm', 'warn'].includes(stOf(c.ws, w))).length;
      return { id: a.id, t: a.name, s: `скважин ${wl.length} · ${fmtNum(sum(wl, (w) => wellNow(w, stOf(c.ws, w)).qL))} м³/сут`, ic: 'pump', att };
    })],
    ['Водораспределительные пункты', GEO.vrp.map((v) => {
      const wl = c.inj.filter((w) => w.vrp === v.id);
      return { id: v.id, t: v.name, s: `нагнетательных ${wl.length} · ${fmtNum(sum(wl, (w) => w.qInj || 0))} м³/сут`, ic: 'pipe' };
    })],
  ];
  return (
    <>
      <Signals s={s} twin="infra" onSelect={onSelect} />
      <Sect grow title="Объекты">
        {groups.map(([g, items]) => (
          <>
            <Typography sx={{ px: 2, pt: 1, pb: 0.5, fontSize: 11.5, fontWeight: 650, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '.05em' }}>{g}</Typography>
            {items.map((x) => <Row active={sel === x.id} ic={x.ic} t={x.t} s={x.s} onClick={() => onSelect(x.id)} right={x.att ? <Badge tone="warn">{x.att}</Badge> : null} />)}
          </>
        ))}
      </Sect>
    </>
  );
}

function PanelWell({ s, c, focus, setFocus }) {
  const w = WELL[focus] || WELL.w2117;
  const k = stOf(c.ws, w);
  const p = w.type === 'drill' ? null : wellProfile(w, k);
  const now = wellNow(w, k);
  const opts = Object.values(WELL).sort((a, b) => Number(a.num) - Number(b.num));
  const F = ({ l, v }) => <Stack direction="row" sx={{ fontSize: 13, py: 0.45, borderTop: '1px solid #f0f3f8' }}><Box sx={{ flex: 1, color: 'text.secondary' }}>{l}</Box><Box sx={{ fontWeight: 600, textAlign: 'right' }}>{v}</Box></Stack>;
  return (
    <>
      <Paper variant="outlined" sx={{ borderRadius: '12px', p: 2, flexShrink: 0 }}>
        <Autocomplete size="small" options={opts} value={w} disableClearable onChange={(e, v) => v && setFocus(v.id)}
          getOptionLabel={(o) => `скв. ${o.num}`} isOptionEqualToValue={(a, b) => a.id === b.id}
          renderOption={(props, o) => <li {...props} key={o.id}><span class="dot" style={{ background: STATUS_COLOR[stOf(c.ws, o)], marginRight: 8 }} />скв. {o.num}<span style={{ marginLeft: 'auto', color: '#6a7990', fontSize: 12 }}>{o.type === 'prod' ? o.gno : o.type === 'inj' ? 'нагнет.' : 'бурение'}</span></li>}
          renderInput={(pp) => <TextField {...pp} label="Скважина" placeholder="Номер скважины" />} />
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1.5 }}>
          <span class="dot" style={{ background: STATUS_COLOR[k], width: 10, height: 10 }} />
          <b style={{ fontSize: 14 }}>{STATUS_LABEL[k]}</b>
          <Box sx={{ flex: 1 }} />
          <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>{w.type === 'prod' ? `добывающая · ${w.gno}` : w.type === 'inj' ? 'нагнетательная' : 'горизонтальная'}</Typography>
        </Stack>
        <Box sx={{ mt: 1.25 }}><WorkAction objId={w.id} s={s} compact /></Box>
      </Paper>
      <Sect grow title="Конструкция и режим" right={<Button size="small" href={`#/object/${w.id}`}>Карточка</Button>}>
        <Box sx={{ px: 2, pb: 1.5 }}>
          {w.type === 'prod' && <><F l="Дебит нефти" v={`${fmtNum(now.qO, 1)} т/сут`} /><F l="Дебит жидкости" v={`${now.qL} м³/сут`} /><F l="Обводнённость" v={`${w.wc}%`} /></>}
          {w.type === 'inj' && <F l="Приёмистость" v={`${w.qInj} м³/сут`} />}
          {w.type === 'drill' && <><F l="Работы" v="бурение горизонтального участка" /><F l="Длина горизонтального участка" v="проект 520 м" /></>}
          {p && <><F l="Горизонт" v={p.hor} /><F l="Интервал перфорации" v={p.perf} /><F l="Забой" v={p.bottom} /><F l="Год ввода" v={p.spud} /></>}
          {p?.equip && <><F l="Оборудование" v={p.equip.model} /><F l="Привод" v={p.equip.drive} /><F l="Глубина спуска" v={p.equip.depth} /><F l="Наработка" v={`${p.equip.run} сут`} /></>}
          {p?.tele && p.tele.map((x) => <F l={x.l} v={<span style={{ color: x.tone === 'bad' ? '#c9363c' : undefined }}>{x.v}{x.u ? ` ${x.u}` : ''}</span>} />)}
        </Box>
      </Sect>
    </>
  );
}

// ---------- Страница ----------
export function FieldPage() {
  const s = st.value;
  const q = route.value.query;
  const [mode, setMode] = useState(MODES.some((m) => m.k === q.mode) ? q.mode : 'overview');
  const [sel, setSel] = useState(q.sel || null);
  const [focus, setFocus] = useState(q.sel && WELL[q.sel] ? q.sel : 'w2117');
  const [preset, setPreset] = useState(q.f || null);
  const [sub, setSub] = useState(q.f === 'inj' ? 'inj' : 'blocks');
  const [cell, setCell] = useState(null);
  useEffect(() => { if (q.sel) setSel(q.sel); }, [q.sel]);
  useEffect(() => { if (q.f) setTimeout(() => document.getElementById('fm-table')?.scrollIntoView({ block: 'start' }), 700); }, []);
  const c = calc(s);
  const p4 = c.p4;
  const top = () => { const m = document.querySelector('.main'); if (m) m.scrollTo({ top: 0, behavior: 'smooth' }); };
  const select = (id) => {
    if (!id) return;
    if (id.startsWith('cell:')) { setCell(id.slice(5)); return; }
    if (mode === 'well') { if (WELL[id]) setFocus(id); top(); return; }
    setSel(id);
    if (WELL[id]) setFocus(id);
    top();
  };
  const toTable = (p, subTab) => {
    setPreset(p);
    if (subTab) setSub(subTab);
    setTimeout(() => document.getElementById('fm-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };
  const switchMode = (m) => { setMode(m); setPreset(null); setCell(null); if (m === 'well' && sel && WELL[sel]) setFocus(sel); };
  const mt = (p, x) => ({ ...x, on: () => toTable(p, x.sub), active: preset === p });

  const metrics = {
    overview: [
      mt('prod', { l: 'Добывающий фонд', v: c.prods.length, f: `в работе ${c.on.length}` }),
      mt('inj', { l: 'Нагнетательный фонд', v: c.inj.length, f: `под закачкой ${c.injOn}` }),
      { l: 'Добыча нефти', v: fmtNum(c.qO), u: 'т/сут', f: `жидкость ${fmtNum(c.qL)} м³/сут` },
      { l: 'Закачка', v: fmtNum(c.qInj), u: 'м³/сут', f: `КНС-1 · ${GEO.vrp.length} ВРП` },
      mt('att', { l: 'Требуют внимания', v: c.alarm + c.warn + c.repair, tone: c.alarm ? 'bad' : 'warn', f: `отклонений ${c.alarm + c.warn} · в ремонте ${c.repair}` }),
    ],
    prod: [
      { l: 'Добыча нефти', v: fmtNum(c.qO), u: 'т/сут', f: `${c.on.length} скважин в работе` },
      { l: 'Добыча жидкости', v: fmtNum(c.qL), u: 'м³/сут', f: 'по замерам АГЗУ' },
      { l: 'Обводнённость', v: fmtNum(c.wc, 1), u: '%', f: 'средневзвешенная' },
      mt('alarm', { l: 'Отклонение добычи', v: c.alarm, tone: c.alarm ? 'bad' : 'ok', f: c.alarm ? 'ниже интервала прогноза' : 'нет' }),
      mt('warn', { l: 'Отклонение режима', v: c.warn, tone: 'warn', f: 'в пределах допуска' }),
      mt('stop', { l: 'Простой и ремонт', v: c.stop + c.repair, f: `потенциал ${fmtNum(c.idleQ, 1)} т/сут` }),
    ],
    plast: [
      { l: 'Пластовое давление', v: fmtNum(c.P, 1), u: 'МПа', f: 'среднее по месторождению' },
      mt('blocks', { l: 'Блок 3 · давление', v: p4.k >= 1 ? '9,6' : '8,9', u: 'МПа', tone: p4.k >= 1 ? 'ok' : 'bad', f: p4.k >= 1 ? 'восстанавливается' : 'снижение 11 месяцев', sub: 'blocks' }),
      mt('blocks2', { l: 'Блок 3 · компенсация', v: p4.k >= 1 ? 102 : 84, u: '%', tone: p4.k >= 1 ? 'ok' : 'bad', f: 'отбора закачкой', sub: 'blocks' }),
      { l: 'Закачка', v: fmtNum(c.qInj), u: 'м³/сут', f: `${c.injOn} из ${c.inj.length} скважин` },
      mt('inj', { l: 'Расходомеры', v: c.meters, f: `из ${c.inj.length} нагнетательных`, sub: 'inj' }),
    ],
    infra: [
      { l: 'ДНС-1 · приём жидкости', v: fmtNum(c.qL), u: 'м³/сут', f: 'на УПН' },
      { l: 'КНС-1 · закачка', v: fmtNum(c.qInj), u: 'м³/сут', f: `${GEO.vrp.length} ВРП` },
      mt('agzu', { l: 'АГЗУ', v: GEO.agzu.length, f: 'замер раз в 5 минут' }),
      { l: 'Трубопроводы', v: 1, tone: 'warn', f: 'коллектор АГЗУ-7 — ДНС-1: диагностика' },
    ],
  };
  const w = WELL[focus] || WELL.w2117;
  if (mode === 'well') {
    const k = stOf(c.ws, w);
    const now = wellNow(w, k);
    metrics.well = w.type === 'prod' ? [
      { l: 'Скважина', v: `скв. ${w.num}`, f: STATUS_LABEL[k] },
      { l: 'Дебит нефти', v: fmtNum(now.qO, 1), u: 'т/сут', tone: k === 'alarm' ? 'bad' : '', f: w.gno },
      { l: 'Дебит жидкости', v: now.qL, u: 'м³/сут', tone: k === 'alarm' ? 'bad' : '', f: `обводнённость ${w.wc}%` },
      { l: 'Пластовое давление', v: fmtNum(pres(w.x, w.z, p4.k), 1), u: 'МПа', f: 'в районе скважины' },
    ] : [
      { l: 'Скважина', v: `скв. ${w.num}`, f: STATUS_LABEL[k] },
      { l: w.type === 'inj' ? 'Приёмистость' : 'Работы', v: w.type === 'inj' ? w.qInj : 'бурение', u: w.type === 'inj' ? 'м³/сут' : '', f: w.type === 'inj' ? (w.flowmeter ? 'расходомер' : 'без расходомера') : 'горизонтальный участок' },
      { l: 'Пластовое давление', v: fmtNum(pres(w.x, w.z, p4.k), 1), u: 'МПа', f: 'в районе скважины' },
    ];
  }

  const d3 = mode === 'plast' && (sel === 'blk3' || cell) ? 'blk' : mode;
  const panelProps = { s, c, sel, onSelect: select, onFilter: (p) => toTable(p) };
  const showCard = sel && mode !== 'well';
  const table = {
    overview: ['Фонд скважин', <WellsGrid key={'o' + preset} onPick={select} selected={sel} initial={preset === 'prod' || preset === 'inj' ? 'all' : preset || 'att'} type={preset === 'prod' || preset === 'inj' ? preset : undefined} />],
    prod: ['Добывающий фонд', <WellsGrid key={'p' + preset} onPick={select} selected={sel} type="prod" initial={['alarm', 'warn', 'stop', 'repair', 'att'].includes(preset) ? preset : 'all'} />],
    plast: [null, null],
    infra: ['Наземные объекты', <NodesGrid onPick={select} selected={sel} />],
    well: ['Выбор скважины', <WellsGrid key="w" onPick={select} selected={focus} initial="all" />],
  }[mode];

  return (
    <Mui>
      <div class="page">
        <div class="ph">
          <div class="grow"><h1>Карта актива</h1><div class="lead">{FIELD.name} · {FIELD.ngdu} · {c.prods.length + c.inj.length} скважин, {GEO.agzu.length} АГЗУ, ДНС-1, КНС-1</div></div>
          <Btn href="#/objects" icon="list">Реестр объектов</Btn>
        </div>

        <Paper variant="outlined" sx={{ borderRadius: '12px', overflow: 'hidden', mb: 2 }}>
          <Tabs value={mode} onChange={(e, v) => switchMode(v)} variant="scrollable" sx={{ px: 1, minHeight: 50, '& .MuiTab-root': { minHeight: 50, fontSize: 14, fontWeight: 600, textTransform: 'none', gap: 0.5 } }}>
            {MODES.map((m) => <Tab value={m.k} iconPosition="start" icon={<Icon n={m.ic} s={17} />} label={m.l} />)}
          </Tabs>
          <Metrics items={metrics[mode]} />
        </Paper>

        <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) 390px', marginBottom: 16, alignItems: 'start' }}>
          <Paper variant="outlined" sx={{ borderRadius: '12px', p: 1.25 }}>
            <Field3D mode={d3} focus={focus} height={H} selected={d3 === 'well' || d3 === 'blk' ? null : sel} onPick={select}
              layer={mode === 'plast' ? 'pres' : 'sat'} presK={p4.k} cells={mode === 'plast' && (sel === 'blk3' || !!cell)} cellFocus={mode === 'plast' ? cell : null} />
          </Paper>
          <Box sx={{ height: H + 20, display: 'flex', flexDirection: 'column', gap: 1.5, overflow: 'auto', pr: 0.25 }}>
            {showCard && <Box sx={{ flexShrink: 0 }}><ObjCard id={sel} s={s} onClose={() => setSel(null)} onSection={() => { setFocus(sel); switchMode('well'); }} onSelect={select} /></Box>}
            {mode === 'overview' ? <PanelOverview {...panelProps} />
              : mode === 'prod' ? <PanelProd {...panelProps} />
              : mode === 'plast' ? <PanelPlast {...panelProps} cell={cell} setCell={setCell} />
              : mode === 'infra' ? <PanelInfra {...panelProps} />
              : <PanelWell s={s} c={c} focus={focus} setFocus={setFocus} />}
          </Box>
        </div>

        <Paper id="fm-table" variant="outlined" sx={{ borderRadius: '12px', overflow: 'hidden', scrollMarginTop: 16 }}>
          {mode === 'plast' ? (
            <>
              <Tabs value={sub} onChange={(e, v) => setSub(v)} sx={{ px: 1.5, borderBottom: 1, borderColor: 'divider', '& .MuiTab-root': { textTransform: 'none', fontWeight: 600, fontSize: 14 } }}>
                <Tab value="blocks" label={`Участки · ${BLOCKS.length}`} />
                <Tab value="inj" label={`Нагнетательный фонд · ${c.inj.length}`} />
              </Tabs>
              {sub === 'blocks' ? <BlocksGrid onPick={select} selected={sel} /> : <WellsGrid key="inj" onPick={select} selected={sel} type="inj" initial="all" />}
            </>
          ) : (
            <>
              <Stack direction="row" alignItems="center" sx={{ px: 2.5, pt: 2 }}>
                <Typography sx={{ fontSize: 16, fontWeight: 650, flex: 1 }}>{table[0]}</Typography>
                {mode === 'well' && <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Выберите скважину — модель покажет её в разрезе</Typography>}
              </Stack>
              {table[1]}
            </>
          )}
        </Paper>
      </div>
    </Mui>
  );
}
