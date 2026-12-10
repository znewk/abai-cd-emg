// ЦД пласта: карта давления с историей, слой перспектив бурения (ЦРНС), конструктор сценариев закачки (УЗ 2.0 + Optimize).
// Модель отклика — демонстрационная, откалибрована на варианты расчёта Optimize сценария Р4.
import { useState, useEffect, useRef } from 'preact/hooks';
import { Box, Stack, Typography, Slider, Switch, Table, TableHead, TableBody, TableRow, TableCell, Button } from '@mui/material';
import { Mui } from './mui.jsx';
import { Card, Badge, Btn, fmtNum, AKpi, KStrip, FilterPill } from './kit.jsx';
import { Icon } from './icons.jsx';
import { LineChart } from './chart.jsx';
import { st, mutate, toast, role, themeMode } from '../state.js';
import { go, route } from '../router.js';
import { Module, SideSection, openObj, setScope, scopeBlock } from './Module.jsx';
import { GEO, WELL, P4, BLOCKS, BLOCK, inBlock, pres, FIELD } from '../data/field.js';
import { takeSignal, workState } from '../data/works.js';
import { p4State } from './chain.js';
import { wellStatuses, STATUS_LABEL } from './Field3D.jsx';
import { STATUS_COLOR } from '../three/scene.js';
import { MONTHS, PRES, COMP } from './forms_r4.jsx';
import { PRICE, money, fmtM } from './analytics.js';

const n1 = (v) => fmtNum(v, Math.abs(v) < 100 ? 1 : 0);
const X0 = -80, X1 = 80, Z0 = -52, Z1 = 52, MW = 800, MH = 520;
const mx = (x) => ((x - X0) / (X1 - X0)) * MW;
const mz = (z) => ((z - Z0) / (Z1 - Z0)) * MH;
const PAL = ['#313695', '#4575b4', '#74add1', '#abd9e9', '#e0f3f8', '#fee090', '#fdae61', '#f46d43', '#d73027'];
const STOPS = PAL.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
const colP = (p) => { const t = Math.min(0.999, Math.max(0, (p - 8) / 4.5)) * (STOPS.length - 1); const j = Math.floor(t), f = t - j; return STOPS[j].map((c, i) => Math.round(c + (STOPS[j + 1][i] - c) * f)); };
const C = P4.cells;
const Q0 = { c1: 118, c2: 164, c3: 0 };
const REC = { c1: 175, c2: 95, c3: 140 };
const LIM = 470; // запас КНС-1 на ВРП блока 3, м³/сут

// ---------- Модель отклика блока 3 на закачку ----------
function respond(q) {
  const d1 = q.c1 <= 175 ? (4.1 * (q.c1 - 118)) / 57 : 4.1 + ((q.c1 - 175) / 55) * 0.5;
  const d2 = q.c2 >= 95 ? (1.6 * (164 - q.c2)) / 69 : 1.6 - (95 - q.c2) * 0.045;
  const d3 = (2.9 * Math.min(q.c3, 140)) / 140 + Math.max(0, q.c3 - 140) * 0.004;
  const w1 = q.c1 <= 175 ? (-40 * (q.c1 - 118)) / 57 : -40 + (q.c1 - 175) * 1.6;
  const w2 = (-230 * (164 - q.c2)) / 69;
  const w3 = (-60 * Math.min(q.c3, 140)) / 140;
  const sum = q.c1 + q.c2 + q.c3;
  const comp = 84 + (sum - 282) * 0.133;
  const dpm = (comp - 95) * 0.012; // МПа в месяц
  const P12 = 8.9 + dpm * 12;
  const dQo = d1 + d2 + d3, dQw = w1 + w2 + w3;
  const viol = [];
  if (comp < 100) viol.push('компенсация < 1,0');
  if ((P12 - 8.9) / 8.9 > 0.1) viol.push('рост давления > 10%');
  if (sum > LIM) viol.push(`закачка > запаса КНС-1 (${LIM} м³/сут)`);
  return { dQo, dQw, comp, dpm, P12, sum, viol, oil12: dQo * 30.4 * 12 * 0.75 };
}

// ---------- Карта ----------
function PMap({ month, layer, scen, sel, onSel, showLinks, blk, onBlk, show = 'all', top: topOut, pick }) {
  const cv = useRef(null);
  const s = st.value;
  const ws = wellStatuses(s);
  const [hov, setHov] = useState(null);
  // давление по месяцу истории: k от 1 (12 мес назад) к текущему; в прогнозе — по сценарию
  const p4 = p4State(s);
  const k = scen ? Math.max(0, Math.min(1, (scen.P12 - 8.9) / 0.95)) : month >= 11 ? p4.k : 1 - month / 11;
  const rating = (x, z) => {
    const p = pres(x, z, k);
    let dmin = 99;
    for (const w of GEO.wells) { const d = Math.hypot(w.x - x, w.z - z); if (d < dmin) dmin = d; }
    const inF = (x / 74) ** 2 + (z / 48) ** 2 < 1;
    return inF ? Math.max(0, Math.min(1, ((p - 9.5) / 2.5) * 0.6 + Math.min(1, (dmin - 2) / 6) * 0.5 - 0.1)) : 0;
  };
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const g = c.getContext('2d');
    const hi = layer !== 'crns', nx = hi ? 480 : 160, nz = hi ? 312 : 104, img = g.createImageData(nx, nz);
    const PG = hi ? new Float32Array(nx * nz) : null;
    if (hi) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) PG[j * nx + i] = pres(X0 + ((i + 0.5) / nx) * (X1 - X0), Z0 + ((j + 0.5) / nz) * (Z1 - Z0), k);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = X0 + ((i + 0.5) / nx) * (X1 - X0), z = Z0 + ((j + 0.5) / nz) * (Z1 - Z0);
      const inF = (x / 78) ** 2 + (z / 50) ** 2 < 1;
      let rgb, a = 255;
      if (layer === 'crns') {
        const r = rating(x, z);
        const base = themeMode.value === 'dark' ? [20, 30, 60] : [235, 240, 248];
        rgb = r > 0.05 ? [Math.round(base[0] + (30 - base[0]) * r), Math.round(base[1] + (190 - base[1]) * r), Math.round(base[2] + (120 - base[2]) * r)] : base;
        if (!inF) a = 0;
      } else {
        const p = PG[j * nx + i];
        rgb = colP(p);
        const lv = Math.floor(p * 2), r1 = i < nx - 1 ? Math.floor(PG[j * nx + i + 1] * 2) : lv, d1 = j < nz - 1 ? Math.floor(PG[(j + 1) * nx + i] * 2) : lv;
        if (lv !== r1 || lv !== d1) rgb = rgb.map((v) => v * 0.58); // изобары через 0,5 МПа
        a = inF ? 225 : 0;
      }
      const o = (j * nx + i) * 4; img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = a;
    }
    c.width = nx; c.height = nz; g.putImageData(img, 0, 0);
  }, [k, layer, themeMode.value]);
  const top = layer === 'crns' ? (() => { const pts = []; for (let i = 0; i < 40; i++) for (let j = 0; j < 26; j++) { const x = X0 + (i + 0.5) * 4, z = Z0 + (j + 0.5) * 4; pts.push({ x, z, r: rating(x, z) }); } pts.sort((a, b) => b.r - a.r); const out = []; for (const p of pts) { if (out.length >= 5) break; if (out.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > 16)) out.push(p); } return out; })() : [];
  return (
    <Box sx={{ position: 'relative', borderRadius: '6px', overflow: 'hidden', bgcolor: 'var(--abai-ui-bg-1)', border: '1px solid var(--line)', maxWidth: 'calc((100vh - 290px) * 800 / 520)', minWidth: 520, mx: 'auto' }}>
      <canvas ref={cv} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', imageRendering: 'auto' }} />
      <svg viewBox={`0 0 ${MW} ${MH}`} width="100%" style={{ display: 'block', position: 'relative' }}>
        <g stroke="rgba(255,255,255,.07)" stroke-width="1">{[1, 2, 3, 4, 5, 6, 7].map((i) => <line x1={i * 100} y1="0" x2={i * 100} y2={MH} />)}{[1, 2, 3, 4].map((i) => <line x1="0" y1={i * 104} x2={MW} y2={i * 104} />)}</g>
        <ellipse cx={mx(0)} cy={mz(0)} rx={(78 / (X1 - X0)) * MW} ry={(50 / (Z1 - Z0)) * MH} fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1" />
        <g transform={`translate(${MW - 26},26)`} fill="var(--abai-ui-text-2)" font-size="9" text-anchor="middle"><path d="M0,-14 L5,4 L0,0 L-5,4 z" fill="var(--abai-ui-text-2)" /><text y="15">С</text></g>
        {BLOCKS.map((b) => <g style={{ cursor: onBlk ? 'pointer' : 'default' }} onClick={() => onBlk && onBlk(blk === b.id ? null : b.id)}><ellipse cx={mx(b.x)} cy={mz(b.z)} rx={(b.rx / (X1 - X0)) * MW} ry={(b.rz / (Z1 - Z0)) * MH} fill={blk === b.id ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,0)'} stroke={blk === b.id ? '#fff' : b.alert ? 'var(--abai-ui-danger)' : 'rgba(20,24,32,.55)'} stroke-width={blk === b.id ? 1.6 : 1} stroke-dasharray={blk === b.id ? '' : '4 3'} /><text x={mx(b.x)} y={mz(b.z - b.rz) - 4} text-anchor="middle" font-size="9.5" font-weight="600" letter-spacing=".3" fill={b.alert ? '#ffd9d6' : 'rgba(20,24,32,.85)'} style={{ paintOrder: 'stroke', stroke: b.alert ? 'rgba(120,20,20,.6)' : 'rgba(255,255,255,.45)', strokeWidth: 2.5 }}>{b.name}</text></g>)}
        {showLinks && C.map((c) => c.prods.map((p) => { const a = WELL[c.inj], b = WELL[p.id]; return <line x1={mx(a.x)} y1={mz(a.z)} x2={mx(b.x)} y2={mz(b.z)} stroke="#fff" stroke-width={0.6 + p.k * 2.4} opacity=".7" stroke-linecap="round" />; }))}
        {GEO.wells.filter((w) => show === 'all' || (show === 'inj' ? w.type === 'inj' : w.type !== 'inj')).map((w) => {
          const kk = ws[w.id] || (w.type === 'inj' ? 'inj' : w.status);
          const on = sel === w.id;
          const big = C.some((c) => c.inj === w.id);
          return w.type === 'inj'
            ? <path d={`M${mx(w.x)},${mz(w.z) - (big ? 5 : 3.4)} l${big ? 4.5 : 3},${big ? 8 : 5.6} l-${big ? 9 : 6},0 z`} fill={kk === 'inj' ? 'var(--abai-ui-primary)' : kk === 'repair' ? '#5b6ee8' : 'var(--abai-ui-text-2)'} stroke={on ? '#fff' : 'rgba(10,14,22,.8)'} stroke-width={on ? 1.8 : 0.6} style={{ cursor: 'pointer' }} onClick={() => onSel(w.id)} onMouseEnter={() => setHov(w)} onMouseLeave={() => setHov(null)} />
            : <circle cx={mx(w.x)} cy={mz(w.z)} r={on ? 4.2 : 2} fill={kk === 'work' || kk === 'ok' ? '#1b1f27' : STATUS_COLOR[kk]} stroke={on ? '#fff' : 'rgba(255,255,255,.55)'} stroke-width={on ? 1.6 : 0.5} style={{ cursor: 'pointer' }} onClick={() => onSel(w.id)} onMouseEnter={() => setHov(w)} onMouseLeave={() => setHov(null)} />;
        })}
        {top.map((p, i) => <g style={{ cursor: 'pointer' }} onClick={() => pick && pick(i)}><circle cx={mx(p.x)} cy={mz(p.z)} r="7.5" fill="var(--abai-ui-success)" stroke="#fff" stroke-width="1.2" /><text x={mx(p.x)} y={mz(p.z) + 3} text-anchor="middle" font-size="8.5" font-weight="700" fill="#fff">{i + 1}</text><text x={mx(p.x) + 11} y={mz(p.z) + 3} font-size="9" font-weight="600" fill="#fff" style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,.55)', strokeWidth: 3 }}>{fmtNum(p.r, 2)}</text></g>)}
      </svg>
      {topOut && topOut(top)}
      {hov && (
        <Box sx={{ position: 'absolute', left: `calc(${(mx(hov.x) / MW) * 100}% + 12px)`, top: `calc(${(mz(hov.z) / MH) * 100}% - 10px)`, bgcolor: 'var(--tip)', color: 'var(--ink)', border: '1px solid var(--line3)', boxShadow: 'var(--abai-ui-shadow-popover)', px: 1.25, py: 0.75, borderRadius: '8px', fontSize: 12, pointerEvents: 'none', zIndex: 3, whiteSpace: 'nowrap' }}>
          <b>скв. {hov.num}</b> · {hov.type === 'inj' ? `нагнетательная · ${hov.qInj || 0} м³/сут` : `${hov.gno} · ${n1(hov.qO)} т/сут`}<br />Pпл ≈ {fmtNum(pres(hov.x, hov.z, k), 1)} МПа
        </Box>
      )}
    </Box>
  );
}

function Legend({ layer }) {
  return layer === 'crns'
    ? <Stack direction="row" spacing={1.5} alignItems="center" sx={{ fontSize: 12, color: 'text.secondary' }}><Box sx={{ width: 120, height: 8, borderRadius: 4, background: 'linear-gradient(90deg, var(--surface), #1ebe78)' }} /><span>рейтинг ячейки 0 → 1 · ЦРНС 2.0 (ИИ-Р-02, работает для ЭМГ) · кружки — лучшие точки</span></Stack>
    : <Stack direction="row" spacing={1.5} alignItems="center" sx={{ fontSize: 12, color: 'text.secondary' }} useFlexGap flexWrap="wrap"><Box sx={{ width: 120, height: 8, borderRadius: 4, background: `linear-gradient(90deg,${PAL.join(',')})` }} /><span>8 → 12,5 МПа · изобары через 0,5 МПа</span><span>● добывающие</span><span>▲ нагнетательные</span><span>— межскважинные связи (толщина — доля влияния)</span></Stack>;
}


// ---------- Рейтинг ЦРНС (тот же расчёт, что и в слое карты) ----------
function crnsTop(k) {
  const rating = (x, z) => {
    const p = pres(x, z, k);
    let dmin = 99;
    for (const w of GEO.wells) { const d = Math.hypot(w.x - x, w.z - z); if (d < dmin) dmin = d; }
    const inF = (x / 74) ** 2 + (z / 48) ** 2 < 1;
    return inF ? Math.max(0, Math.min(1, ((p - 9.5) / 2.5) * 0.6 + Math.min(1, (dmin - 2) / 6) * 0.5 - 0.1)) : 0;
  };
  const pts = [];
  for (let i = 0; i < 40; i++) for (let j = 0; j < 26; j++) { const x = X0 + (i + 0.5) * 4, z = Z0 + (j + 0.5) * 4; pts.push({ x, z, r: rating(x, z) }); }
  pts.sort((a, b) => b.r - a.r);
  const out = [];
  for (const p of pts) { if (out.length >= 5) break; if (out.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > 16)) out.push(p); }
  return out.map((p, i) => ({ ...p, id: 'crns' + (i + 1), n: i + 1, blk: BLOCKS.find((b) => inBlock(b, p.x, p.z)), P: pres(p.x, p.z, k) }));
}

// Состояние участка: давление, компенсация, тренд
function blockStat(b, p4) {
  const wl = GEO.wells.filter((x) => inBlock(b, x.x, x.z));
  const P = b.alert ? (p4.k >= 1 ? 9.6 : 8.9) : wl.reduce((a, x) => a + pres(x.x, x.z, 0), 0) / wl.length;
  const cp = b.alert ? (p4.k >= 1 ? 102 : 84) : b.comp;
  const tr = b.alert ? PRES : PRES.map((v, i) => P + (11 - i) * 0.01 * (cp < 100 ? 1 : -0.3));
  const st0 = b.alert && p4.k < 1 ? 'bad' : cp < 100 ? 'warn' : 'ok';
  return { b, wl, P, cp, tr, st: st0, inj: wl.filter((x) => x.type === 'inj').length, prod: wl.filter((x) => x.type === 'prod').length, label: st0 === 'bad' ? 'падение давления' : st0 === 'warn' ? 'ниже норматива' : 'в норме' };
}
const Spark = ({ tr, c, w = 110 }) => <svg width={w} height="26"><path d={tr.map((v, i) => `${i ? 'L' : 'M'}${(i / 11) * (w - 2) + 1},${24 - ((v - Math.min(...tr)) / (Math.max(...tr) - Math.min(...tr) || 1)) * 22}`).join('')} fill="none" stroke={c} stroke-width="1.8" /></svg>;

// ---------- Модуль «ЦД пласта» ----------
export function PlastTwin() {
  const s = st.value;
  PRICE.value;
  const qy = route.value.query;
  const p4 = p4State(s);
  const c1 = workState(s, 'C1');
  const [view, setView] = useState(qy.view || 'map');
  const [blk, setBlk0] = useState(qy.blk || scopeBlock() || null);
  const setBlk = (v) => { setBlk0(v); setScope(v || 'field'); };
  const [show, setShow] = useState('all');
  const [links, setLinks] = useState(true);
  const [month, setMonth] = useState(11);
  const [q, setQ] = useState(p4.k >= 1 ? { ...REC } : { ...Q0 });
  const [fc, setFc] = useState(false);
  const [sel, setSel] = useState(null);
  const [pt, setPt] = useState(0);
  const [play, setPlay] = useState(false);
  const saved = s.scen || [];
  const drill = s.drill || [];
  useEffect(() => { if (!play) return; const t = setInterval(() => setMonth((m) => { if (m >= 11) { setPlay(false); return 11; } return m + 1; }), 700); return () => clearInterval(t); }, [play]);
  const R = respond(q), B = respond(Q0), RC = respond(REC);
  const blkQo = 79.1;
  const FM = ['12.26', '01.27', '02.27', '03.27', '04.27', '05.27', '06.27', '07.27', '08.27', '09.27', '10.27', '11.27'];
  const fOil = (r) => FM.map((m, i) => ({ x: m, y: +(blkQo * (1 - 0.0085 * i) + r.dQo * Math.min(1, (i + 1) / 2.5)).toFixed(1) }));
  const fP = (r) => FM.map((m, i) => ({ x: m, y: +(8.9 + r.dpm * (i + 1)).toFixed(2) }));
  const ws = wellStatuses(s);
  const w = sel && WELL[sel];
  const cell = w && C.find((c) => c.inj === w.id || c.prods.some((p) => p.id === w.id));
  const setCell = (id, v) => setQ({ ...q, [id]: v });
  const stats = BLOCKS.map((b) => blockStat(b, p4));
  const bs = blk ? stats.find((x) => x.b.id === blk) : null;
  const devs = stats.filter((x) => x.st !== 'ok');
  const top = crnsTop(p4.k);
  const save = () => { const it = { id: Date.now(), n: saved.length + 1, q: { ...q }, r: { dQo: R.dQo, comp: R.comp, P12: R.P12, viol: R.viol.length } }; mutate((x) => { x.scen = [it, ...(x.scen || [])].slice(0, 8); }); toast({ role: role.value, title: `Сценарий ${it.n} сохранён`, text: `Δ нефть +${n1(R.dQo)} т/сут · компенсация ${Math.round(R.comp)}%`, ms: 5000 }); };
  const delScen = (id) => mutate((x) => { x.scen = (x.scen || []).filter((y) => y.id !== id); });
  const launch = () => { if (c1.exists) { go('/work/C1'); return; } mutate((x) => takeSignal(x, 'g1')); go('/work/C1'); };
  const toDrill = (p) => { if (drill.some((d) => d.id === p.id)) return; mutate((x) => { x.drill = [...(x.drill || []), { id: p.id, n: p.n, r: p.r, blk: p.blk?.name || 'вне блоков', P: p.P }]; }); toast({ role: role.value, title: `Точка ${p.n} включена в кандидаты на бурение`, text: `рейтинг ЦРНС ${fmtNum(p.r, 2)} · ${p.blk?.name || 'вне блоков'} · передаётся в программу бурения`, ms: 5000 }); };
  const wellsIn = (x) => GEO.wells.filter((y) => (!blk || inBlock(BLOCK[blk], y.x, y.z)) && (x === 'all' || (x === 'inj' ? y.type === 'inj' : y.type !== 'inj'))).length;
  const curP = bs ? bs.P : 11.5;

  const sections = [
    <SideSection title={bs ? bs.b.name : 'Месторождение'} subtitle={bs ? bs.b.sub : 'Ю-II, Ю-III, Т-I · ГГДМ на 01.12'} stats={[
      { label: 'Пластовое давление', value: fmtNum(curP, 1), unit: 'МПа', tone: bs ? bs.st : '' },
      { label: 'Компенсация', value: bs ? bs.cp : 97, unit: '%', tone: (bs ? bs.cp : 97) < 100 ? 'warn' : 'ok' },
      { label: 'Нагнетательных', value: bs ? bs.inj : GEO.wells.filter((x) => x.type === 'inj').length, hint: 'скважин на карте' },
      { label: 'Добывающих', value: bs ? bs.prod : GEO.wells.filter((x) => x.type !== 'inj').length },
    ]} />,
    <SideSection title="Участок" count={BLOCKS.length} tabs items={[{ id: null, label: 'Всё месторождение', meta: '97%', active: !blk }, ...stats.map((x) => ({ id: x.b.id, label: x.b.name, meta: `${x.cp}%`, tone: x.st === 'bad' ? 'danger' : x.st === 'warn' ? 'warning' : 'primary', dot: x.st === 'bad' ? 'var(--abai-ui-danger)' : x.st === 'warn' ? 'var(--abai-ui-warning)' : 'var(--abai-ui-success)', active: blk === x.b.id }))]} onItem={setBlk} />,
    <SideSection title="Слой карты" items={[
      { id: 'pres', label: 'Давление', active: view !== 'crns', onClick: () => setView(view === 'crns' ? 'map' : view) },
      { id: 'crns', label: 'Перспективы ЦРНС', tone: 'success', active: view === 'crns', onClick: () => setView('crns') },
      { id: 'links', label: 'Связи скважин', active: links, onClick: () => setLinks(!links) },
      { id: 'fc', label: 'Прогноз +12 мес', tone: 'warning', active: fc, onClick: () => setFc(!fc) },
    ]} />,
    <SideSection title="Фонд на карте" items={[['all', 'Все'], ['prod', 'Добывающие'], ['inj', 'Нагнетательные']].map(([k, l]) => ({ id: k, label: l, meta: wellsIn(k), active: show === k }))} onItem={setShow} />,
    <SideSection title="Сценарии закачки" count={saved.length} tabs
      items={saved.map((x) => ({ id: x.id, label: `Сценарий ${x.n || ''} · ${x.q.c1}/${x.q.c2}/${x.q.c3}`, meta: `+${n1(x.r.dQo)}`, tone: x.r.viol ? 'warning' : 'success', dot: x.r.viol ? 'var(--abai-ui-warning)' : 'var(--abai-ui-success)', onClick: () => { setQ({ ...x.q }); setView('scen'); } }))}
      action={{ label: 'Создать сценарий', onClick: () => { setView('scen'); setBlk('blk3'); } }}>
      {saved.length === 0 && <div class="xs mu2">Сценариев пока нет — подберите закачку в конструкторе.</div>}
    </SideSection>,
    <SideSection title="Работа по ППД блока 3" collapsible={false} action={{ label: c1.exists ? 'Открыть работу' : 'Запустить работу', icon: 'flow', badge: c1.exists ? null : 1, variant: c1.exists ? 'neutral' : 'primary', onClick: launch }}>
      <div class="xs mu">{c1.exists ? `${c1.stages[c1.cur].title} · ${c1.done ? 'завершена' : 'в работе'}` : 'Сигнал: компенсация 84%, давление 8,9 МПа — работа не начата'}</div>
    </SideSection>,
  ];

  const crumbs = [['ЭМГ', '/'], ['В. Молдабек', '/field'], ['ЦД пласта', blk ? '/twin/plast' : null], ...(bs ? [[bs.b.name]] : [])];
  const actions = [
    { id: 'map', label: 'Карта давления', icon: 'map', active: view === 'map', onClick: () => setView('map') },
    { id: 'crns', label: 'Перспективы бурения', icon: 'target', active: view === 'crns', badge: drill.length || null, onClick: () => setView('crns') },
    { id: 'scen', label: 'Сценарии закачки', icon: 'flow', active: view === 'scen', badge: saved.length || null, onClick: () => setView('scen') },
    { id: 'dev', label: 'Отклонения', icon: 'warn', variant: 'warning', active: view === 'dev', badge: devs.length, onClick: () => setView('dev') },
  ];

  const mapCard = (
    <Card title={view === 'crns' ? 'Перспективы бурения: рейтинг ячеек ЦРНС' : fc ? 'Карта давления · прогноз сценария через 12 месяцев' : `Карта давления на ${MONTHS[month]}`}
      sub={view === 'crns' ? 'Где бурить: давление, удалённость от фонда, результаты расчётов · нажмите на точку' : 'Нажмите на участок — выбор участка; на скважину — данные и связи'}
      right={<div class="row gap6">{blk && <Btn size="sm" onClick={() => setBlk(null)}>Сбросить участок</Btn>}</div>}>
      <PMap month={month} layer={view === 'crns' ? 'crns' : 'pres'} scen={fc ? R : null} sel={sel} onSel={setSel} showLinks={links && view !== 'crns'} blk={blk} onBlk={setBlk} show={show} pick={setPt} />
      {!fc && view !== 'crns' && (
        <Stack direction="row" spacing={2} alignItems="center" sx={{ mt: 1.5 }}>
          <Btn size="sm" icon={play ? 'reset' : 'play'} onClick={() => { if (month >= 11) setMonth(0); setPlay(!play); }}>{play ? 'Пауза' : 'История 12 мес'}</Btn>
          <Slider size="small" min={0} max={11} step={1} value={month} onChange={(e, v) => setMonth(v)} marks={MONTHS.map((m, i) => ({ value: i, label: i % 2 ? '' : m }))} sx={{ flex: 1 }} />
          <Box sx={{ minWidth: 120, textAlign: 'right' }}><div class="num b small">блок 3: {fmtNum(PRES[month], 1)} МПа</div><div class="xs mu">компенсация {COMP[month]}%</div></Box>
        </Stack>
      )}
      <Box sx={{ mt: 1.25 }}><Legend layer={view === 'crns' ? 'crns' : 'pres'} /></Box>
    </Card>
  );

  const wellCard = w && (
    <Card title={`скв. ${w.num}`} sub={w.type === 'inj' ? 'нагнетательная' : `добывающая · ${w.gno}`} right={<Btn size="sm" onClick={() => openObj(w.id)}>Подробнее</Btn>}>
      <div class="facts" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div class="fact"><div class="l">Состояние</div><div class="v" style={{ fontSize: 13 }}>{STATUS_LABEL[ws[w.id] || (w.type === 'inj' ? 'inj' : w.status)]}</div></div>
        <div class="fact"><div class="l">Pпл в районе</div><div class="v">{fmtNum(pres(w.x, w.z, p4.k), 1)}<small> МПа</small></div></div>
        <div class="fact"><div class="l">{w.type === 'inj' ? 'Приёмистость' : 'Дебит нефти'}</div><div class="v">{w.type === 'inj' ? w.qInj || 0 : n1(w.qO)}<small> {w.type === 'inj' ? 'м³/сут' : 'т/сут'}</small></div></div>
        <div class="fact"><div class="l">Участок</div><div class="v" style={{ fontSize: 13 }}>{BLOCKS.find((b) => inBlock(b, w.x, w.z))?.name || 'вне блоков'}</div></div>
      </div>
      {cell && <div class="xs mu" style={{ marginTop: 8 }}>{cell.inj === w.id ? `Влияет на ${cell.prods.length} добывающих · ${cell.problem.toLowerCase()}` : `В ячейке нагн. скв. ${WELL[cell.inj].num} · доля влияния ${String(cell.prods.find((p) => p.id === w.id).k).replace('.', ',')}`}</div>}
      {cell && <div class="row gap6" style={{ marginTop: 10 }}><Btn size="sm" kind="primary" onClick={() => { setBlk('blk3'); setView('scen'); }}>Сценарий закачки ячейки</Btn></div>}
    </Card>
  );

  const blockCard = (
    <Card title={bs ? `${bs.b.name} · ${bs.label}` : 'Участки месторождения'} sub={bs ? 'давление за 12 месяцев' : 'нажмите на участок'} pad0={!bs}>
      {bs ? (
        <>
          <Spark tr={bs.tr} c={bs.st === 'ok' ? 'var(--ok)' : bs.st === 'warn' ? 'var(--warn)' : 'var(--bad)'} w={280} />
          <div class="facts" style={{ gridTemplateColumns: '1fr 1fr', marginTop: 8 }}>
            <div class={`fact ${bs.st === 'bad' ? 'bad' : ''}`}><div class="l">Pпл</div><div class="v">{fmtNum(bs.P, 1)}<small> МПа</small></div></div>
            <div class={`fact ${bs.cp < 100 ? 'bad' : 'ok'}`}><div class="l">Компенсация</div><div class="v">{bs.cp}<small> %</small></div></div>
          </div>
          <div class="row gap6 wrap" style={{ marginTop: 10 }}>
            <Btn size="sm" onClick={() => openObj(bs.b.id)}>Карточка участка</Btn>
            <Btn size="sm" href={`#/twin/prod?blk=${bs.b.id}`}>План-факт добычи</Btn>
            {bs.b.alert && <Btn size="sm" kind="primary" onClick={() => setView('scen')}>Сценарий закачки</Btn>}
          </div>
        </>
      ) : (
        <div class="list">{stats.map((x) => (
          <div class="li click" onClick={() => setBlk(x.b.id)}>
            <span class="dot" style={{ background: x.st === 'bad' ? 'var(--bad)' : x.st === 'warn' ? 'var(--warn)' : 'var(--ok)' }} />
            <div class="grow"><div class="t">{x.b.name}</div><div class="s">{fmtNum(x.P, 1)} МПа · компенсация {x.cp}%</div></div>
            <Spark tr={x.tr} c={x.st === 'ok' ? 'var(--ok)' : x.st === 'warn' ? 'var(--warn)' : 'var(--bad)'} w={70} />
          </div>
        ))}</div>
      )}
    </Card>
  );

  const crnsCard = (
    <Card title="Лучшие точки ЦРНС" sub="ЦРНС 2.0 · работает для ЭМГ" pad0>
      <div class="list">{top.map((p, i) => {
        const inPlan = drill.some((d) => d.id === p.id);
        return (
          <div class={`li click ${pt === i ? 'on' : ''}`} onClick={() => setPt(i)}>
            <span class="av" style={{ width: 22, height: 22, borderRadius: 11, background: 'var(--ok)', fontSize: 11 }}>{p.n}</span>
            <div class="grow"><div class="t">рейтинг {fmtNum(p.r, 2)}</div><div class="s">{p.blk?.name || 'вне блоков'} · Pпл {fmtNum(p.P, 1)} МПа</div></div>
            {inPlan ? <Badge tone="ok">в программе</Badge> : <Btn size="sm" onClick={(e) => { e.stopPropagation(); toDrill(p); }}>В кандидаты</Btn>}
          </div>
        );
      })}</div>
    </Card>
  );

  const scenView = (
    <>
      <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.2fr)', alignItems: 'start' }}>
        <Card title="Конструктор сценария закачки · блок 3" sub="Меняйте закачку — прогноз пересчитывается на модели блока (Optimize)">
          <Stack spacing={1.75}>
            {C.map((c) => (
              <Box>
                <Stack direction="row" alignItems="baseline" spacing={1}><div class="b small grow">нагн. скв. {WELL[c.inj].num} {c.krs && <Badge tone="warn">нужен КРС</Badge>}</div><div class="num b">{q[c.id]} <small class="mu">м³/сут</small></div></Stack>
                <div class="xs mu">{c.problem} · сейчас {Q0[c.id]} · оптимум {REC[c.id]}</div>
                <Slider size="small" min={0} max={260} step={5} value={q[c.id]} onChange={(e, v) => setCell(c.id, v)} marks={[{ value: Q0[c.id] }, { value: REC[c.id] }]} />
              </Box>
            ))}
          </Stack>
          <div class="facts" style={{ gridTemplateColumns: '1fr 1fr', marginTop: 8 }}>
            <div class={`fact ${R.dQo > 0 ? 'ok' : 'bad'}`}><div class="l">Δ нефть</div><div class="v">{R.dQo >= 0 ? '+' : ''}{n1(R.dQo)}<small> т/сут</small></div><div class="d">{fmtM(money(R.oil12 / 365, 365))} ₸ за 12 мес</div></div>
            <div class={`fact ${R.dQw < 0 ? 'ok' : 'bad'}`}><div class="l">Δ попутная вода</div><div class="v">{Math.round(R.dQw)}<small> м³/сут</small></div></div>
            <div class={`fact ${R.comp >= 100 && R.comp <= 115 ? 'ok' : 'bad'}`}><div class="l">Компенсация отбора</div><div class="v">{Math.round(R.comp)}<small> %</small></div><div class="d">норматив ≥ 100</div></div>
            <div class={`fact ${R.P12 > 8.9 && (R.P12 - 8.9) / 8.9 <= 0.1 ? 'ok' : 'bad'}`}><div class="l">Давление через 12 мес</div><div class="v">{fmtNum(R.P12, 1)}<small> МПа</small></div><div class="d">{R.dpm >= 0 ? '+' : ''}{fmtNum(R.dpm, 2)} МПа/мес</div></div>
          </div>
          {R.viol.length > 0 ? <div class="warnline" style={{ marginTop: 10 }}><Icon n="warn" s={15} />Нарушены ограничения: {R.viol.join('; ')}</div> : <div class="small" style={{ marginTop: 10, color: 'var(--ok)', fontWeight: 600 }}>✓ Ограничения выполнены: компенсация ≥ 1,0, рост давления ≤ 10%, запас КНС-1</div>}
          <div class="row gap6 wrap" style={{ marginTop: 12 }}>
            <Btn size="sm" kind="primary" icon="target" onClick={() => setQ({ ...REC })}>Оптимум Optimize</Btn>
            <Btn size="sm" onClick={() => setQ({ ...Q0 })}>Текущий режим</Btn>
            <Btn size="sm" icon="check" onClick={save}>Сохранить сценарий</Btn>
            <Btn size="sm" kind="success" icon="flow" onClick={launch}>{c1.exists ? 'Открыть работу по ППД' : 'Запустить работу'}</Btn>
          </div>
        </Card>
        <div class="col" style={{ gap: 12 }}>
          <Card title="Прогноз добычи нефти блока 3, т/сут" sub="Ваш сценарий против текущего режима и оптимума Optimize">
            <LineChart h={190} w={620} series={[{ name: 'Ваш сценарий', color: R.viol.length ? 'var(--abai-ui-warning)' : 'var(--abai-ui-success)', data: fOil(R), area: true }, { name: 'Текущий режим', color: 'var(--abai-ui-text-2)', dash: true, data: fOil(B) }, { name: 'Оптимум', color: 'var(--abai-ui-primary)', dash: true, data: fOil(RC) }]} xTicks={6} />
          </Card>
          <Card title="Прогноз пластового давления блока 3, МПа" sub="Ограничение роста — 10% (9,8 МПа)">
            <LineChart h={190} w={620} series={[{ name: 'Ваш сценарий', color: R.viol.length ? 'var(--abai-ui-warning)' : 'var(--abai-ui-success)', data: fP(R) }, { name: 'Текущий режим', color: 'var(--abai-ui-text-2)', dash: true, data: fP(B) }, { name: 'Предел +10%', color: 'var(--abai-ui-danger)', dash: true, data: FM.map((m) => ({ x: m, y: 9.79 })) }]} xTicks={6} />
          </Card>
        </div>
      </div>
      <Card title="Сравнение сценариев" sub="нажмите на строку — сценарий загрузится в конструктор" pad0>
        {saved.length === 0 ? <div class="abai-empty-state">Сохранённых сценариев нет. Подберите закачку и нажмите «Сохранить сценарий».</div> : (
          <table class="tbl">
            <thead><tr><th>Сценарий</th><th>Закачка 2205 / 2231 / 2244, м³/сут</th><th class="r">Δ нефть, т/сут</th><th class="r">Компенсация</th><th class="r">P через 12 мес</th><th>Ограничения</th><th /></tr></thead>
            <tbody>
              <tr class="click" onClick={() => setQ({ ...REC })}><td class="b">Оптимум Optimize</td><td class="num">{REC.c1} / {REC.c2} / {REC.c3}</td><td class="r num b" style={{ color: 'var(--ok)' }}>+{n1(RC.dQo)}</td><td class="r num">{Math.round(RC.comp)}%</td><td class="r num">{fmtNum(RC.P12, 1)}</td><td><Badge tone="ok">выполнены</Badge></td><td /></tr>
              {saved.map((x) => (
                <tr class="click" onClick={() => setQ({ ...x.q })}>
                  <td class="b">Сценарий {x.n || ''}</td><td class="num">{x.q.c1} / {x.q.c2} / {x.q.c3}</td>
                  <td class="r num b" style={{ color: x.r.dQo > 0 ? 'var(--ok)' : 'var(--bad)' }}>{x.r.dQo >= 0 ? '+' : ''}{n1(x.r.dQo)}</td>
                  <td class="r num">{Math.round(x.r.comp)}%</td><td class="r num">{fmtNum(x.r.P12, 1)}</td>
                  <td>{x.r.viol ? <Badge tone="warn">нарушены</Badge> : <Badge tone="ok">выполнены</Badge>}</td>
                  <td class="r"><Btn size="sm" kind="ghost" onClick={(e) => { e.stopPropagation(); delScen(x.id); }}>Удалить</Btn></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );

  const devView = (
    <Card title="Энергетическое состояние участков" sub={`отклонений: ${devs.length} · норматив компенсации 100%`} pad0>
      <table class="tbl">
        <thead><tr><th>Участок</th><th class="r">Pпл, МПа</th><th class="r">Компенсация, %</th><th class="r">Нагнетательных</th><th>Тренд давления, 12 мес</th><th>Состояние</th><th>Действие</th></tr></thead>
        <tbody>{stats.map((x) => (
          <tr class={`click ${blk === x.b.id ? 'sel' : ''}`} onClick={() => setBlk(x.b.id)}>
            <td class="b">{x.b.name}<div class="xs mu">{x.b.sub}</div></td>
            <td class="r num b" style={{ color: x.st === 'bad' ? 'var(--bad)' : undefined }}>{fmtNum(x.P, 1)}</td>
            <td class="r num" style={{ color: x.cp < 100 ? 'var(--bad)' : 'var(--ok)' }}>{x.cp}</td>
            <td class="r num">{x.inj}</td>
            <td><Spark tr={x.tr} c={x.st === 'ok' ? 'var(--ok)' : x.st === 'warn' ? 'var(--warn)' : 'var(--bad)'} /></td>
            <td><Badge tone={x.st}>{x.label}</Badge></td>
            <td>{x.st === 'bad' ? <Btn size="sm" kind="primary" onClick={(e) => { e.stopPropagation(); launch(); }}>{c1.exists ? 'Открыть работу' : 'Взять в работу'}</Btn> : x.st === 'warn' ? <Btn size="sm" onClick={(e) => { e.stopPropagation(); toast({ role: role.value, title: `${x.b.name} поставлен на контроль`, text: 'Компенсация будет проверяться ежесуточно по сводке', ms: 4000 }); }}>На контроль</Btn> : <span class="xs mu">—</span>}</td>
          </tr>
        ))}</tbody>
      </table>
    </Card>
  );

  return (
    <Mui>
      <Module title="ЦД пласта" subtitle={`${FIELD.name} · ${FIELD.ngdu}`} icon="plast" sections={sections}
        crumbs={crumbs} badge={{ label: 'Онлайн · ГГДМ 08:00', tone: 'ok' }} actions={actions}
        aside={view === 'map' ? <>{blockCard}{wellCard}</> : view === 'crns' ? <>{crnsCard}{wellCard}</> : null}>
        {(view === 'map' || view === 'crns') && mapCard}
        {view === 'crns' && drill.length > 0 && (
          <Card title="Кандидаты в программу бурения" sub="переданы из ЦРНС" pad0>
            <table class="tbl"><thead><tr><th>Точка</th><th>Участок</th><th class="r">Рейтинг</th><th class="r">Pпл, МПа</th><th>Статус</th><th /></tr></thead>
              <tbody>{drill.map((d) => <tr><td class="b">Точка {d.n}</td><td>{d.blk}</td><td class="r num">{fmtNum(d.r, 2)}</td><td class="r num">{fmtNum(d.P, 1)}</td><td><Badge tone="info">на рассмотрении ДРМ</Badge></td><td class="r"><Btn size="sm" kind="ghost" onClick={() => mutate((x) => { x.drill = (x.drill || []).filter((y) => y.id !== d.id); })}>Исключить</Btn></td></tr>)}</tbody>
            </table>
          </Card>
        )}
        {view === 'scen' && scenView}
        {view === 'dev' && devView}
        <p class="xs mu">Модель отклика и давления — демонстрационная, откалибрована на варианты расчёта Optimize для блока 3. В системе расчёт идёт на гидродинамической модели (УЗ 2.0 + NUMEX Optimize); для ЭМГ УЗ 2.0 не настроен, Optimize внедрён и требует адаптации.</p>
      </Module>
    </Mui>
  );
}
