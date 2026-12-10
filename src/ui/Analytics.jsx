// Аналитика актива: «Потери и потенциал» и «Возможности и рекомендации»
import { useState, useEffect } from 'preact/hooks';
import { Box, Stack, Typography, Paper, TextField, InputAdornment, Chip, Button, Radio, Table, TableHead, TableBody, TableRow, TableCell, Tooltip } from '@mui/material';
import { Mui } from './mui.jsx';
import { Card, Badge, Btn, Tabs, fmtNum, AKpi, KStrip, FilterPill } from './kit.jsx';
import { Donut } from './chart.jsx';
import { Icon } from './icons.jsx';
import { st, mutate, toast, role } from '../state.js';
import { route, go } from '../router.js';
import { FIELD, BLOCKS, BLOCK } from '../data/field.js';
import { takeSignal, WORKS } from '../data/works.js';
import { lossModel, lossTrend, opportunities, CATS, CAT, PRICE, setPrice, money, fmtM } from './analytics.js';
import { EngChip } from './stepkit.jsx';

const n1 = (v) => fmtNum(v, Math.abs(v) < 100 ? 1 : 0);
const ENGK = { tkrs: 'tkrs', uz: 'uz', opt: 'opt', pdim: 'pdim', ai: 'ai', infra: 'ext', calc: 'bd', gtm: 'uz' };

// ---------- Общие элементы ----------
export function Kpis({ items }) {
  return <KStrip n={items.length}>{items.map((m) => <AKpi v={m.v} u={m.u} l={m.l} ft={m.f} tone={m.tone} bar={m.bar} chip={m.chip} onClick={m.on} />)}</KStrip>;
}

function PriceBar({ per, setPer }) {
  return (
    <div class="fbar" style={{ marginBottom: 0 }}>
      <FilterPill icon="map" label="Месторождение" value="Восточный Молдабек" />
      <FilterPill icon="layers" label="НГДУ" value="Кайнармунайгаз" />
      <FilterPill icon="clock" label="Период" value={per} items={[['day', 'сутки'], ['month', 'месяц']]} onChange={setPer} />
      <FilterPill icon="prod" label="Цена реализации" value={PRICE.value} items={[[85000, '85 000 ₸/т'], [99000, '99 000 ₸/т'], [110000, '110 000 ₸/т'], [125000, '125 000 ₸/т']]} onChange={setPrice} />
    </div>
  );
}

// ---------- Каскад потенциала ----------
function Waterfall({ m, sel, onSel, per }) {
  const [hov, setHov] = useState(null);
  const W = 900, H = 300, pl = 50, pr = 16, pt = 22, pb = 64;
  const bars = [{ k: 'tech', l: 'Технологический потенциал', v: m.tech, base: 0, c: '#9fb6e6' }];
  let cur = m.tech;
  for (const c of CATS) { const v = m.byCat[c.k]; if (!v) continue; bars.push({ k: c.k, l: c.l, v: -v, base: cur - v, c: c.c }); cur -= v; }
  bars.push({ k: 'fact', l: 'Факт', v: m.fact, base: 0, c: 'var(--accent)' });
  const lo = Math.floor((m.fact - 60) / 50) * 50, hi = m.tech + 20;
  const Y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const bw = (W - pl - pr) / bars.length;
  const k = per === 'month' ? 30 : 1;
  return (
    <Box sx={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
        {[0, 1, 2, 3, 4].map((i) => { const v = lo + ((hi - lo) * i) / 4; return <g><line x1={pl} x2={W - pr} y1={Y(v)} y2={Y(v)} stroke="var(--line2)" /><text x={pl - 6} y={Y(v) + 4} font-size="11" fill="var(--mu)" text-anchor="end">{fmtNum(v)}</text></g>; })}
        {[['План', m.plan, 'var(--ok)'], ['Эконом. целесообразный', m.econ, 'var(--ai)']].map(([l, v, c]) => (
          <g><line x1={pl} x2={W - pr} y1={Y(v)} y2={Y(v)} stroke={c} stroke-dasharray="5 4" /><text x={W - pr - 4} y={Y(v) - 5} font-size="11" fill={c} text-anchor="end" font-weight="600">{l} · {fmtNum(v)}</text></g>
        ))}
        {bars.map((b, i) => {
          const top = b.v > 0 ? b.v : b.base - b.v;
          const bot = b.v > 0 ? lo : b.base;
          const x = pl + i * bw + bw * 0.16, w = bw * 0.68;
          const on = sel === b.k, dim = sel && !on && b.v < 0;
          return (
            <g style={{ cursor: b.v < 0 ? 'pointer' : 'default' }} onClick={() => b.v < 0 && onSel(on ? null : b.k)} onMouseEnter={() => setHov(i)} onMouseLeave={() => setHov(null)}>
              <rect x={x} y={Y(top)} width={w} height={Math.max(2, Y(bot) - Y(top))} rx="3" fill={b.c} opacity={dim ? 0.35 : 1} stroke={on ? 'var(--ink)' : 'none'} stroke-width="2" />
              <text x={x + w / 2} y={Y(top) - 5} font-size="12" text-anchor="middle" font-weight="650" fill={b.v < 0 ? 'var(--bad)' : 'var(--ink)'}>{b.v < 0 ? '−' + n1(-b.v) : fmtNum(b.v)}</text>
              {i < bars.length - 1 && <line x1={x + w} x2={x + bw} y1={Y(b.v > 0 ? b.v : b.base)} y2={Y(b.v > 0 ? b.v : b.base)} stroke="var(--line3)" stroke-dasharray="2 2" />}
              <foreignObject x={pl + i * bw} y={H - pb + 6} width={bw} height={pb - 6}><div style={{ fontSize: 10.5, lineHeight: 1.2, textAlign: 'center', color: on ? 'var(--ink)' : 'var(--mu)', fontWeight: on ? 700 : 500, padding: '0 2px' }}>{b.l}</div></foreignObject>
            </g>
          );
        })}
      </svg>
      {hov != null && bars[hov].v < 0 && (
        <Box sx={{ position: 'absolute', top: 8, left: `${((pl + hov * bw + bw) / W) * 100}%`, bgcolor: 'var(--tip)', color: 'var(--ink)', border: '1px solid var(--line3)', boxShadow: 'var(--abai-ui-shadow-popover)', px: 1.25, py: 0.75, borderRadius: '8px', fontSize: 12.5, pointerEvents: 'none', maxWidth: 240, zIndex: 2 }}>
          <b>{bars[hov].l}</b><br />{n1(-bars[hov].v * k)} т · {fmtM(money(-bars[hov].v, k))} ₸<br /><span style={{ opacity: 0.7 }}>{CAT[bars[hov].k].src}</span>
        </Box>
      )}
    </Box>
  );
}

// ---------- Динамика потерь (накопленная площадь) ----------
function StackTrend({ days, sel }) {
  const [hov, setHov] = useState(null);
  const W = 900, H = 220, pl = 40, pr = 10, pt = 10, pb = 26;
  const cats = CATS.filter((c) => days.some((d) => d.v[c.k] > 0));
  const tot = days.map((d) => cats.reduce((a, c) => a + d.v[c.k], 0));
  const hi = Math.max(...tot) * 1.1;
  const X = (i) => pl + (i / (days.length - 1)) * (W - pl - pr);
  const Y = (v) => pt + (1 - v / hi) * (H - pt - pb);
  let acc = days.map(() => 0);
  const paths = cats.map((c) => {
    const lo = acc.slice();
    acc = acc.map((a, i) => a + days[i].v[c.k]);
    const up = acc.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
    const dn = lo.map((v, i) => `L${X(i).toFixed(1)},${Y(v).toFixed(1)}`).reverse().join('');
    return { c, d: up + dn + 'Z' };
  });
  return (
    <Box sx={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }} onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const i = Math.round(((((e.clientX - r.left) / r.width) * W - pl) / (W - pl - pr)) * (days.length - 1)); setHov(i >= 0 && i < days.length ? i : null); }} onMouseLeave={() => setHov(null)}>
        {[0, 1, 2, 3].map((i) => { const v = (hi * i) / 3; return <g><line x1={pl} x2={W - pr} y1={Y(v)} y2={Y(v)} stroke="var(--line2)" /><text x={pl - 6} y={Y(v) + 4} font-size="11" fill="var(--mu)" text-anchor="end">{fmtNum(v)}</text></g>; })}
        {paths.map((p) => <path d={p.d} fill={p.c.c} opacity={sel && sel !== p.c.k ? 0.18 : 0.85} />)}
        {days.map((d, i) => i % 5 === 0 || i === days.length - 1 ? <text x={X(i)} y={H - 8} font-size="11" fill="var(--mu)" text-anchor="middle">{d.x}</text> : null)}
        {hov != null && <line x1={X(hov)} x2={X(hov)} y1={pt} y2={H - pb} stroke="var(--ink)" stroke-dasharray="3 3" />}
      </svg>
      {hov != null && (
        <Box sx={{ position: 'absolute', top: 6, left: `min(${(X(hov) / W) * 100}% + 12px, calc(100% - 230px))`, bgcolor: 'var(--tip)', color: 'var(--ink)', border: '1px solid var(--line3)', boxShadow: 'var(--abai-ui-shadow-popover)', px: 1.25, py: 0.75, borderRadius: '8px', fontSize: 12, pointerEvents: 'none', width: 220, zIndex: 2 }}>
          <b>{days[hov].x} · {fmtNum(tot[hov])} т/сут</b>
          {cats.slice().reverse().map((c) => <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><i style={{ width: 8, height: 8, borderRadius: 2, background: c.c }} /><span style={{ flex: 1, opacity: 0.85 }}>{c.l}</span>{n1(days[hov].v[c.k])}</div>)}
        </Box>
      )}
    </Box>
  );
}

// ---------- Потери по участкам ----------
function ByBlock({ m, blk, setBlk, sel }) {
  const rows = [...BLOCKS.map((b) => ({ id: b.id, l: b.name })), { id: 'none', l: 'Вне блоков' }].map((b) => {
    const its = m.items.filter((i) => i.blk === b.id && (!sel || i.cat === sel));
    const seg = CATS.map((c) => ({ c, v: its.filter((i) => i.cat === c.k).reduce((a, i) => a + i.t, 0) })).filter((x) => x.v > 0);
    return { ...b, t: seg.reduce((a, x) => a + x.v, 0), seg };
  }).sort((a, b) => b.t - a.t);
  const max = Math.max(...rows.map((r) => r.t)) || 1;
  return (
    <Stack spacing={1}>
      {rows.map((r) => (
        <Box onClick={() => setBlk(blk === r.id ? null : r.id)} sx={{ cursor: 'pointer', p: 0.75, mx: -0.75, borderRadius: '8px', bgcolor: blk === r.id ? 'var(--accent-soft)' : 'transparent', '&:hover': { bgcolor: 'var(--hover)' } }}>
          <Stack direction="row" sx={{ fontSize: 13, mb: 0.5 }}><Box sx={{ flex: 1, fontWeight: 600 }}>{r.l}</Box><span class="num"><b>{n1(r.t)}</b> т/сут</span></Stack>
          <Box sx={{ display: 'flex', height: 9, borderRadius: 9, overflow: 'hidden', bgcolor: 'var(--line2)', width: `${(r.t / max) * 100}%`, minWidth: 4 }}>{r.seg.map((x) => <Box sx={{ flex: x.v, bgcolor: x.c.c }} />)}</Box>
        </Box>
      ))}
    </Stack>
  );
}

const OPP_OF = { repair: 'repair', stop: 'stop', regime: 'regime', gno: 'gno', ppd: 'ppd', infra: 'infra7', opt: 'opt' };

export function LossesPage() {
  const s = st.value;
  PRICE.value;
  const m = lossModel(s);
  const [per, setPer] = useState('day');
  const [sel, setSel] = useState(route.value.query.cat || null);
  const [blk, setBlk] = useState(null);
  const [all, setAll] = useState(false);
  const k = per === 'month' ? 30 : 1;
  const list = m.items.filter((i) => (!sel || i.cat === sel) && (!blk || i.blk === blk));
  const sum = list.reduce((a, i) => a + i.t, 0);
  let acc = 0;
  const opps = opportunities(s, m);
  const inWork = opps.filter((o) => o.status !== 'предложено' && o.status !== 'выполнено').reduce((a, o) => a + o.effect, 0);
  return (
    <Mui>
      <div class="page">
        <div class="ph">
          <div class="grow"><h1>Потери и потенциал</h1><div class="lead">Где актив недобирает нефть, сколько это стоит и почему · ABAI ЦД добычи, структура потерь (Д2.3), потенциал и ограничения (Д3.11–3.12)</div></div>
        </div>
        <div style={{ marginBottom: 16 }}><PriceBar per={per} setPer={setPer} /></div>
        <Kpis items={[
          { l: 'Факт добычи', v: fmtNum(m.fact * k), u: per === 'month' ? 'т/мес' : 'т/сут', f: `${fmtM(money(m.fact, k))} ₸ выручки`, bar: m.fact / m.tech, chip: { t: `${fmtNum((m.fact / m.tech) * 100, 1)}%` } },
          { l: 'Технологический потенциал', v: fmtNum(m.tech * k), u: per === 'month' ? 'т/мес' : 'т/сут', f: `план ${fmtNum(m.plan * k)}`, chip: { t: `план −${fmtNum(((m.tech - m.plan) / m.tech) * 100, 1)}%`, tone: 'bad' }, bar: m.plan / m.tech, },
          { l: 'Потери к потенциалу', v: n1(m.total * k), u: per === 'month' ? 'т/мес' : 'т/сут', f: `${fmtM(money(m.total, k))} ₸ выручки`, tone: 'bad', chip: { t: `${fmtNum((m.total / m.tech) * 100, 1)}%`, tone: 'bad' }, bar: m.total / m.tech },
          { l: 'Можно вернуть по рекомендациям', v: n1(opps.reduce((a, o) => a + Math.max(0, o.effect), 0) * k), u: per === 'month' ? 'т/мес' : 'т/сут', f: `${fmtM(money(opps.reduce((a, o) => a + Math.max(0, o.effect), 0), k))} ₸ · в работе ${n1(inWork * k)} т`, tone: 'ok', on: () => go('/actions'), chip: { t: `${Math.round((opps.reduce((a, o) => a + Math.max(0, o.effect), 0) / m.total) * 100)}% потерь`, tone: 'ok' }, bar: opps.reduce((a, o) => a + Math.max(0, o.effect), 0) / m.total },
        ]} />
        <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1.5fr) minmax(0,1fr)', marginBottom: 18, alignItems: 'start' }}>
          <Card title="Каскад: от потенциала к факту, т/сут" sub="Нажмите на источник потерь — отфильтруются участки и скважины" right={sel && <Btn size="sm" kind="ghost" onClick={() => setSel(null)}>Все источники</Btn>}>
            <Waterfall m={m} sel={sel} onSel={setSel} per={per} />
          </Card>
          <Card title="Источники потерь" sub={`всего ${n1(m.total * k)} т · ${fmtM(money(m.total, k))} ₸ ${per === 'month' ? 'в месяц' : 'в сутки'}`} pad0>
            <Stack direction="row" spacing={2} alignItems="center" sx={{ px: 2.5, pt: 1, pb: 0.5 }}>
              <Donut parts={CATS.map((c) => ({ k: c.k, l: c.l, v: m.byCat[c.k], c: c.c }))} size={132} thick={18} label={n1(m.total * k)} sub={per === 'month' ? 'т/мес' : 'т/сут'} sel={sel} onPick={(x) => setSel(sel === x ? null : x)} />
              <Box sx={{ fontSize: 12.5, color: 'text.secondary' }}>Структура потерь по источникам: ВСП, отказы, остановы, простои, темп падения. Нажмите сегмент или строку.</Box>
            </Stack>
            <div style={{ padding: '6px 0' }}>
              {CATS.map((c) => {
                const v = m.byCat[c.k];
                return (
                  <Box onClick={() => setSel(sel === c.k ? null : c.k)} sx={{ px: 2.5, py: 1, cursor: 'pointer', bgcolor: sel === c.k ? 'var(--accent-soft)' : 'transparent', '&:hover': { bgcolor: 'var(--hover)' }, opacity: v ? 1 : 0.5 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: c.c, flexShrink: 0 }} />
                      <Typography sx={{ fontSize: 13.5, fontWeight: 600, flex: 1 }}>{c.l}</Typography>
                      <Typography className="num" sx={{ fontSize: 13.5, fontWeight: 650 }}>{n1(v * k)} т</Typography>
                      <Typography className="num" sx={{ fontSize: 12.5, color: 'text.secondary', width: 86, textAlign: 'right' }}>{fmtM(money(v, k))} ₸</Typography>
                    </Stack>
                    <Typography sx={{ fontSize: 12, color: 'text.secondary', pl: 2.25 }}>{c.d} · {c.src}</Typography>
                  </Box>
                );
              })}
            </div>
          </Card>
        </div>
        <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1.5fr) minmax(0,1fr)', marginBottom: 18, alignItems: 'start' }}>
          <Card title="Динамика потерь за 30 суток, т/сут" sub="Наведите — разбивка по источникам на дату · растут ремонты и недокомпенсация">
            <StackTrend days={lossTrend(m)} sel={sel} />
          </Card>
          <Card title="Где теряем: участки" sub={sel ? `источник: ${CAT[sel].l.toLowerCase()}` : 'все источники · нажмите участок для фильтра'}>
            <ByBlock m={m} blk={blk} setBlk={setBlk} sel={sel} />
          </Card>
        </div>
        <Card title={`Скважины с потерями · ${list.length}`} sub={`${n1(sum * k)} т · ${fmtM(money(sum, k))} ₸ · отсортировано по потерям (Парето)${blk ? ` · ${BLOCK[blk]?.name || 'вне блоков'}` : ''}`} pad0
          right={<Stack direction="row" spacing={1}>{(sel || blk) && <Btn size="sm" kind="ghost" onClick={() => { setSel(null); setBlk(null); }}>Сбросить фильтры</Btn>}<Btn size="sm" href={`#/field?mode=prod&f=att`}>На карте</Btn></Stack>}>
          <Table size="small" className="tbl">
            <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Скважина</TableCell><TableCell>Источник</TableCell><TableCell className="r">Потери, т/{per === 'month' ? 'мес' : 'сут'}</TableCell><TableCell className="r">Выручка, ₸</TableCell><TableCell className="r">Накопл., %</TableCell><TableCell>Причина</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>{(all ? list : list.slice(0, 15)).map((i) => {
              acc += i.t;
              const c = CAT[i.cat];
              return (
                <TableRow className="click" onClick={() => go('/object/' + i.id)}>
                  <TableCell sx={{ pl: 2.5 }} className="b">скв. {i.w.num}<div class="xs mu">{BLOCK[i.blk]?.name || 'вне блоков'} · {i.w.gno}</div></TableCell>
                  <TableCell><Stack direction="row" spacing={0.75} alignItems="center"><Box sx={{ width: 9, height: 9, borderRadius: '2px', bgcolor: c.c }} /><span class="small">{c.l}</span></Stack>{i.sub && <div class="xs mu" style={{ paddingLeft: 15 }}>{i.sub}</div>}</TableCell>
                  <TableCell className="r num b">{n1(i.t * k)}</TableCell>
                  <TableCell className="r num">{fmtM(money(i.t, k))}</TableCell>
                  <TableCell className="r num mu">{Math.round((acc / sum) * 100)}</TableCell>
                  <TableCell sx={{ fontSize: 12.5, maxWidth: 320 }}>{i.cause}</TableCell>
                  <TableCell className="r"><Button size="small" onClick={(e) => { e.stopPropagation(); go(`/actions?o=${OPP_OF[i.cat]}`); }}>Решение</Button></TableCell>
                </TableRow>
              );
            })}</TableBody>
          </Table>
          {list.length > 15 && <Box sx={{ p: 1.5, textAlign: 'center' }}><Button size="small" onClick={() => setAll(!all)}>{all ? 'Свернуть' : `Показать все ${list.length}`}</Button></Box>}
        </Card>
        <Card title="Достоверность данных" sub="Расчёт потерь опирается на замеры; статус качества — по процессу Д1" style={{ marginTop: 18 }}>
          <div class="facts">
            <div class="fact ok"><div class="l">Достоверный замер за сутки</div><div class="v">431<small> из 433</small></div><div class="d">АГЗУ, автоматически</div></div>
            <div class="fact warn"><div class="l">Без достоверного замера</div><div class="v">2<small> скв.</small></div><div class="d">скв. 1305 — 3 суток, качество данных</div></div>
            <div class="fact"><div class="l">Телеметрия ИСУ</div><div class="v">371<small> из 372</small></div><div class="d">добывающие скважины</div></div>
            <div class="fact"><div class="l">Неопределённость учёта</div><div class="v">±1,2<small> %</small></div><div class="d">±{fmtNum(m.fact * 0.012)} т/сут к факту</div></div>
          </div>
          <p class="xs mu" style={{ marginTop: 10 }}>Значения потерь, потенциала и выручки — демонстрационные. Выручка = потери × цена реализации (параметр).</p>
        </Card>
      </div>
    </Mui>
  );
}

// ---------- Возможности и рекомендации ----------
function Scatter({ opps, sel, onSel }) {
  const W = 620, H = 300, pl = 46, pr = 16, pt = 16, pb = 36;
  const xs = [0, 1, 2, 3, 5, 10, 30, 60, 120];
  const lx = (d) => Math.log10(1 + d) / Math.log10(121);
  const X = (d) => pl + lx(d) * (W - pl - pr);
  const hi = Math.max(...opps.map((o) => o.effect)) * 1.2;
  const Y = (v) => pt + (1 - Math.max(0, v) / hi) * (H - pt - pb);
  const R = (cost) => 8 + Math.min(22, Math.sqrt(cost) * 1.6);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
      <rect x={pl} y={pt} width={X(7) - pl} height={Y(hi / 2) - pt} fill="var(--ok-soft)" opacity=".55" />
      <text x={pl + 6} y={pt + 14} font-size="11" fill="var(--ok-ink)" font-weight="600">быстро и много</text>
      {[0, 0.25, 0.5, 0.75, 1].map((f) => <g><line x1={pl} x2={W - pr} y1={Y(hi * f)} y2={Y(hi * f)} stroke="var(--line2)" /><text x={pl - 6} y={Y(hi * f) + 4} font-size="11" fill="var(--mu)" text-anchor="end">{fmtNum(hi * f, 1)}</text></g>)}
      {xs.map((d) => <text x={X(d)} y={H - 16} font-size="11" fill="var(--mu)" text-anchor="middle">{d}</text>)}
      <text x={(W + pl) / 2} y={H - 2} font-size="11" fill="var(--mu)" text-anchor="middle">срок до эффекта, сут</text>
      <text x={pl + 4} y={H - pb - 6} font-size="11" fill="var(--mu)">т/сут ↑</text>
      {opps.filter((o) => o.effect > 0).map((o) => (
        <g style={{ cursor: 'pointer' }} onClick={() => onSel(o.id)}>
          <circle cx={X(o.days)} cy={Y(o.effect)} r={R(o.cost)} fill={CAT[o.cat].c} opacity={sel && sel !== o.id ? 0.3 : 0.8} stroke={sel === o.id ? 'var(--ink)' : '#fff'} stroke-width="2" />
          <text x={X(o.days)} y={Y(o.effect) + 4} font-size="10.5" text-anchor="middle" fill="#fff" font-weight="700">{n1(o.effect)}</text>
        </g>
      ))}
    </svg>
  );
}

const STATUS_TONE = { 'предложено': 'line', 'принято': 'info', 'в работе': 'info', 'выполнено': 'ok' };
function OppCard({ o, open, onOpen, s }) {
  const [v, setV] = useState(o.variants.find((x) => x.rec)?.id || o.variants[0].id);
  const vr = o.variants.find((x) => x.id === v);
  const c = CAT[o.cat];
  const apply = () => {
    if (o.act.kind === 'work') {
      if (o.ws?.exists) { go(`/work/${o.act.wid}`); return; }
      if (role.value !== 'cio') { toast({ role: role.value, title: 'Решение запускает ЦИО', text: 'Рекомендация передана в ЦИО ЭМГ', ms: 6000 }); return; }
      mutate((x) => takeSignal(x, o.act.sig));
      go(`/work/${o.act.wid}`);
      return;
    }
    mutate((x) => { x.applied = { ...(x.applied || {}), [o.id]: { v, t: x.clock, role: role.value } }; });
    toast({ role: role.value, title: 'Мероприятие принято', text: `${o.title}: ${vr.l.toLowerCase()} · ожидаемый эффект +${n1(vr.effect)} т/сут`, ms: 8000 });
  };
  return (
    <Paper variant="outlined" id={'opp-' + o.id} sx={{ borderRadius: '12px', overflow: 'hidden', borderColor: open ? '#9fb6e6' : undefined, boxShadow: open ? '0 0 0 3px rgba(31,95,209,.08)' : 'none', scrollMarginTop: 16 }}>
      <Stack direction="row" spacing={2} alignItems="center" sx={{ p: 2, cursor: 'pointer' }} onClick={onOpen}>
        <Box sx={{ width: 6, alignSelf: 'stretch', borderRadius: 9, bgcolor: c.c }} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
            <Typography sx={{ fontSize: 15, fontWeight: 650 }}>{o.title}</Typography>
            <Badge tone={STATUS_TONE[o.status]}>{o.status}</Badge>
            {o.tag && <Badge tone="line">{o.tag}</Badge>}
          </Stack>
          <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 0.25 }}>{c.l} · {o.src.map((x) => x[1]).join(' · ')}</Typography>
        </Box>
        <Box sx={{ textAlign: 'right', minWidth: 120 }}><Typography className="num" sx={{ fontSize: 20, fontWeight: 700, color: o.effect > 0 ? 'success.main' : 'text.secondary' }}>{o.effect > 0 ? `+${n1(o.effect)}` : '—'}<small style={{ fontSize: 12, color: 'var(--mu)', fontWeight: 500 }}> т/сут</small></Typography><Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{o.effect > 0 ? `${fmtM(o.money)} ₸ в месяц` : ''}</Typography></Box>
        <Box sx={{ textAlign: 'right', minWidth: 90 }}><Typography sx={{ fontSize: 13, fontWeight: 600 }}>{o.days ? `${o.days} сут` : '—'}</Typography><Typography sx={{ fontSize: 12, color: 'text.secondary' }}>до эффекта</Typography></Box>
        <Icon n={open ? 'chevd' : 'chev'} s={18} c="var(--mu2)" />
      </Stack>
      {open && (
        <Box sx={{ px: 2.5, pb: 2.25, pt: 0.5, borderTop: '1px solid var(--line2)' }}>
          <Typography sx={{ fontSize: 14, color: 'var(--ink2)', mt: 1.5 }}>{o.why}</Typography>
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 1.25 }}>
            {o.src.map(([k, t]) => <EngChip k={ENGK[k] || 'ext'} t={t} />)}
          </Stack>
          <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 1 }}><Icon n="info" s={12} /> {o.model}</Typography>
          {o.items && o.items.length > 0 && (
            <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ mt: 1.25 }}>
              {o.items.map((i) => <Chip size="small" variant="outlined" label={`скв. ${i.w.num} · ${n1(i.t)} т/сут`} onClick={() => go('/object/' + i.id)} />)}
            </Stack>
          )}
          <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '.05em', mt: 2, mb: 0.75 }}>Варианты</Typography>
          <Table size="small" className="tbl">
            <TableHead><TableRow><TableCell style={{ width: 34 }} /><TableCell>Вариант</TableCell><TableCell className="r">Эффект, т/сут</TableCell><TableCell className="r">₸ в месяц</TableCell><TableCell className="r">Затраты, млн ₸</TableCell><TableCell className="r">Срок, сут</TableCell><TableCell>Риск</TableCell></TableRow></TableHead>
            <TableBody>{o.variants.map((x) => (
              <TableRow className={`click ${x.id === v ? 'sel' : ''}`} onClick={() => setV(x.id)}>
                <TableCell><Radio size="small" checked={x.id === v} sx={{ p: 0.25 }} /></TableCell>
                <TableCell>{x.l}{x.rec && <div style={{ marginTop: 4 }}><Badge tone="ok">рекомендовано</Badge></div>}</TableCell>
                <TableCell className="r num b" style={{ color: x.effect > 0 ? 'var(--ok)' : x.effect < 0 ? 'var(--bad)' : undefined }}>{x.effect > 0 ? '+' : ''}{n1(x.effect)}</TableCell>
                <TableCell className="r num">{x.effect > 0 ? fmtM(money(x.effect, 30)) : '—'}</TableCell>
                <TableCell className="r num">{x.cost ? fmtNum(x.cost, x.cost < 10 ? 1 : 0) : '—'}</TableCell>
                <TableCell className="r num">{x.days || '—'}</TableCell>
                <TableCell sx={{ fontSize: 12.5 }}>{x.risk}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mt: 1.5 }}>
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>Выполнимость:</Typography>
            {o.feas.map(([l, d, ok]) => <Chip size="small" label={`${l}: ${d}`} sx={{ bgcolor: ok ? 'var(--ok-soft)' : 'var(--warn-soft)', color: ok ? 'var(--ok-ink)' : 'var(--warn-ink)', fontWeight: 600 }} />)}
          </Stack>
          {vr.cost > 0 && vr.effect > 0 && <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 1 }}>Окупаемость затрат: {fmtNum(vr.cost / money(vr.effect, 1), 0)} сут при цене {fmtNum(PRICE.value)} ₸/т</Typography>}
          <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
            {o.status === 'выполнено' ? <Badge tone="ok">эффект подтверждён</Badge>
              : o.status === 'в работе' ? <Btn kind="primary" icon="arrow" href={`#/work/${o.act.wid}`}>Открыть работу</Btn>
              : o.status === 'принято' ? <Badge tone="info">принято · вариант «{o.variants.find((x) => x.id === s.applied[o.id].v)?.l}»</Badge>
              : <Btn kind="primary" icon="check" onClick={apply} disabled={vr.effect <= 0}>{o.act.kind === 'work' ? 'Запустить работу' : 'Принять вариант'}</Btn>}
            {o.cat !== 'repair' && <Btn href={`#/losses?cat=${o.cat}`}>Потери по источнику</Btn>}
          </Stack>
        </Box>
      )}
    </Paper>
  );
}

export function ActionsPage() {
  const s = st.value;
  PRICE.value;
  const opps = opportunities(s);
  const [open, setOpen] = useState(route.value.query.o || opps[0]?.id);
  useEffect(() => { if (route.value.query.o) setTimeout(() => document.getElementById('opp-' + route.value.query.o)?.scrollIntoView({ block: 'start' }), 300); }, []);
  const act = opps.filter((o) => o.status === 'предложено' && o.effect > 0);
  const work = opps.filter((o) => o.status === 'в работе' || o.status === 'принято');
  const sumE = act.reduce((a, o) => a + o.effect, 0);
  const pick = (id) => { setOpen(id); setTimeout(() => document.getElementById('opp-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); };
  return (
    <Mui>
      <div class="page">
        <div class="ph">
          <div class="grow"><h1>Возможности и рекомендации</h1><div class="lead">Что вернёт добычу быстрее и дешевле: мероприятия по источникам потерь с вариантами, эффектом и выполнимостью · сценарная оценка и приоритизация (Д2.6–2.7, Д3.13)</div></div>
          <Btn href="#/losses" icon="prod">Потери и потенциал</Btn>
        </div>
        <Kpis items={[
          { l: 'Предложено', v: act.length, u: 'мероприятий', f: 'ранжировано по выручке' },
          { l: 'Можно вернуть', v: n1(sumE), u: 'т/сут', f: `${fmtM(money(sumE, 30))} ₸ в месяц`, tone: 'ok' },
          { l: 'В работе и принято', v: work.length, u: '', f: `ожидаемый эффект +${n1(work.reduce((a, o) => a + o.effect, 0))} т/сут` },
          { l: 'Быстрые решения', v: act.filter((o) => o.days <= 7).length, u: `из ${act.length}`, f: 'эффект в течение недели' },
        ]} />
        <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.6fr)', alignItems: 'start' }}>
          <div class="col" style={{ gap: 18, position: 'sticky', top: 0 }}>
            <Card title="Эффект и срок" sub="Размер круга — затраты · нажмите, чтобы открыть">
              <Scatter opps={opps.filter((o) => o.status !== 'выполнено')} sel={open} onSel={pick} />
              <Stack direction="row" spacing={1.25} useFlexGap flexWrap="wrap" sx={{ mt: 1 }}>{CATS.map((c) => <Stack direction="row" spacing={0.5} alignItems="center"><Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: c.c }} /><Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{c.l}</Typography></Stack>)}</Stack>
            </Card>
            <Card title="Как формируются рекомендации">
              <Typography sx={{ fontSize: 13, color: 'var(--ink2)' }}>Источник потерь → мероприятие → варианты с эффектом, затратами и сроком → проверка выполнимости (бригада, оборудование, мощность узла) → решение человека. Прогнозы моделей подаются со статусом из ИИ-карты KMG Digital; подтверждённого эффекта моделей для ЭМГ пока нет.</Typography>
            </Card>
          </div>
          <Stack spacing={1.25}>{opps.map((o) => <OppCard key={o.id} o={o} s={s} open={open === o.id} onOpen={() => setOpen(open === o.id ? null : o.id)} />)}</Stack>
        </div>
      </div>
    </Mui>
  );
}

// ---------- Сводка для рабочих столов: где теряем и что делать ----------
export function LossSummary({ s }) {
  PRICE.value;
  const m = lossModel(s);
  const opps = opportunities(s, m).filter((o) => o.status === 'предложено' && o.effect > 0).slice(0, 4);
  const cats = CATS.map((c) => ({ c, v: m.byCat[c.k] })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  return (
    <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.15fr)', marginBottom: 18, alignItems: 'stretch' }}>
      <Card title="Где теряем" sub={`к потенциалу ${fmtNum(m.tech)} т/сут · факт ${fmtNum(m.fact)}`} right={<Btn size="sm" kind="ghost" href="#/losses">Подробно →</Btn>}>
        <Stack direction="row" spacing={2.25} alignItems="center">
        <Donut parts={cats.map((x) => ({ k: x.c.k, l: x.c.l, v: x.v, c: x.c.c }))} size={140} thick={18} label={'−' + n1(m.total)} sub="т/сут" onPick={(k) => go(`/losses?cat=${k}`)} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ color: 'text.secondary', fontSize: 13, mb: 1 }}>{fmtM(money(m.total, 30))} ₸ недополученной выручки в месяц</Typography>
        <Stack spacing={0.5}>
          {cats.slice(0, 5).map((x) => (
            <Stack direction="row" spacing={1} alignItems="center" onClick={() => go(`/losses?cat=${x.c.k}`)} sx={{ fontSize: 13, cursor: 'pointer', borderRadius: '6px', px: 0.5, mx: -0.5, '&:hover': { bgcolor: 'var(--hover)' } }}>
              <Box sx={{ width: 9, height: 9, borderRadius: '2px', bgcolor: x.c.c }} /><Box sx={{ flex: 1 }}>{x.c.l}</Box><b class="num">{n1(x.v)} т</b><Box className="num" sx={{ width: 100, textAlign: 'right', color: 'text.secondary', whiteSpace: 'nowrap' }}>{fmtM(money(x.v, 30))}/мес</Box>
            </Stack>
          ))}
        </Stack>
        </Box>
        </Stack>
      </Card>
      <Card title="Что сделать в первую очередь" sub="рекомендации ЦД, ранжированы по выручке" pad0 right={<Btn size="sm" kind="ghost" href="#/actions">Все возможности →</Btn>}>
        <div style={{ paddingTop: 4 }}>
          {opps.map((o) => (
            <Stack direction="row" spacing={1.5} alignItems="center" onClick={() => go(`/actions?o=${o.id}`)} sx={{ px: 2.5, py: 1.25, borderTop: '1px solid var(--line2)', cursor: 'pointer', '&:hover': { bgcolor: 'var(--hover)' } }}>
              <Box sx={{ width: 5, alignSelf: 'stretch', borderRadius: 9, bgcolor: CAT[o.cat].c }} />
              <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontSize: 14, fontWeight: 600 }}>{o.title}</Typography><Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>{o.days} сут до эффекта · {o.src[0][1]}</Typography></Box>
              <Box sx={{ textAlign: 'right' }}><Typography className="num" sx={{ fontWeight: 700, color: 'success.main' }}>+{n1(o.effect)} т/сут</Typography><Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{fmtM(o.money)} ₸/мес</Typography></Box>
            </Stack>
          ))}
        </div>
      </Card>
    </div>
  );
}
