// Ремонты и бригады: диспетчерская доска, очередь по потерям, НПВ, перестановка с эффектом.
// Основа: ABAI Цифровой мониторинг ТКРС (Nedra WWO) — график бригад, НПВ, «потери добычи за период»; TO-BE Б3.2, Б3.9, Б3.17.
import { useState } from 'preact/hooks';
import { Box, Stack, Typography, Paper, Table, TableHead, TableBody, TableRow, TableCell, LinearProgress, Button, Chip } from '@mui/material';
import { Mui } from './mui.jsx';
import { Card, Badge, Btn, Tabs, fmtNum } from './kit.jsx';
import { Icon } from './icons.jsx';
import { st, mutate, toast, role } from '../state.js';
import { go } from '../router.js';
import { BLOCK } from '../data/field.js';
import { Kpis } from './Analytics.jsx';
import { repairModel, money, fmtM, PRICE } from './analytics.js';

const n1 = (v) => fmtNum(v, Math.abs(v) < 100 ? 1 : 0);
const DAYS = 10;

function Gantt({ M, sel, onSel }) {
  const W = 1180, rowH = 40, pl = 120, top = 30;
  const X = (d) => pl + ((d + 2) / (DAYS + 2)) * (W - pl - 10);
  const H = top + M.B.length * rowH + 8;
  const d0 = new Date(2026, 11, 1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
      {Array.from({ length: DAYS + 3 }, (_, i) => i - 2).map((d) => {
        const dt = new Date(d0.getTime() + d * 86400000);
        return <g><line x1={X(d)} x2={X(d)} y1={top - 6} y2={H - 4} stroke={d === 0 ? 'var(--accent)' : 'var(--line2)'} stroke-width={d === 0 ? 2 : 1} /><text x={X(d) + 4} y={18} font-size="11" fill={d === 0 ? 'var(--accent)' : 'var(--mu)'} font-weight={d === 0 ? 700 : 400}>{d === 0 ? 'сегодня' : `${String(dt.getDate()).padStart(2, '0')}.${String(dt.getMonth() + 1).padStart(2, '0')}`}</text></g>;
      })}
      {M.B.map((b, i) => {
        const y = top + i * rowH;
        const js = M.jobs.filter((j) => j.b === b.id);
        return (
          <g>
            <line x1={0} x2={W} y1={y + rowH} y2={y + rowH} stroke="var(--line2)" />
            <text x={8} y={y + 20} font-size="13" font-weight="700" fill="var(--ink)">{b.n}</text>
            <text x={8} y={y + 36} font-size="11" fill="var(--mu)">{b.org}</text>
            {js.map((j) => {
              const x1 = Math.max(X(-2), X(j.start)), x2 = Math.min(X(DAYS), X(j.start + j.dur));
              if (x2 <= x1) return null;
              const on = sel === j.w.id;
              const fill = j.ppd ? 'var(--abai-ui-teal)' : j.hero ? 'var(--abai-ui-danger)' : j.plan ? 'var(--line3)' : '#5b6ee8';
              const pr = j.done / j.norm;
              return (
                <g style={{ cursor: 'pointer' }} onClick={() => onSel(j.w.id)}>
                  <rect x={x1} y={y + 8} width={x2 - x1} height={rowH - 16} rx="6" fill={fill} opacity={j.plan ? 0.9 : 1} stroke={on ? 'var(--ink)' : 'none'} stroke-width="2" stroke-dasharray={j.plan ? '0' : '0'} />
                  {!j.plan && <rect x={x1} y={y + rowH - 12} width={(x2 - x1) * Math.min(1, pr)} height={4} rx="2" fill="#fff" opacity=".85" />}
                  {j.npv > 0 && <rect x={x2 - Math.min(x2 - x1, (j.npv / 24 / (DAYS + 2)) * (W - pl - 10))} y={y + 8} width={Math.min(x2 - x1, (j.npv / 24 / (DAYS + 2)) * (W - pl - 10))} height={rowH - 16} rx="4" fill="url(#hatch)" />}
                  <text x={x1 + 7} y={y + 27} font-size="12" font-weight="650" fill={j.plan ? 'var(--plan-ink)' : '#fff'}>{x2 - x1 > 46 ? `скв. ${j.w.num}` : ''}{x2 - x1 > 150 ? ` · ${j.kind}${j.it ? ' · −' + n1(j.it.t) + ' т/сут' : ''}` : ''}</text>
                </g>
              );
            })}
          </g>
        );
      })}
      <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--abai-ui-danger)" opacity=".55" /><line x1="0" y1="0" x2="0" y2="6" stroke="#fff" stroke-width="2" /></pattern></defs>
    </svg>
  );
}

function JobCard({ j, s, inWell }) {
  const opI = Math.min(j.ops.length - 1, Math.floor((j.done / j.norm) * j.ops.length));
  const left = Math.max(0, j.norm - j.done);
  const loss = j.it ? j.it.t : j.w.qO || 0;
  return (
    <Card title={`скв. ${j.w.num} · ${j.kind}`} sub={j.plan ? `в очереди · начало через ${fmtNum(Math.max(0, j.start), 1)} сут` : `в работе · бригада ${j.b.toUpperCase().replace('TRS', 'ТРС-').replace('KRS', 'КРС-')}`} right={!inWell && <Btn size="sm" href={`#/object/${j.w.id}`}>Карточка</Btn>}>
      {!j.plan && <>
        <Stack direction="row" justifyContent="space-between" sx={{ fontSize: 13, mb: 0.5 }}><span>Выполнено {j.done} из {j.norm} ч по норме</span><b>{Math.round((j.done / j.norm) * 100)}%</b></Stack>
        <LinearProgress variant="determinate" value={(j.done / j.norm) * 100} sx={{ height: 8, borderRadius: 9, mb: 1.5 }} />
      </>}
      <Stack spacing={0.5} sx={{ mb: 1.5 }}>
        {j.ops.map(([o, h], i) => (
          <Stack direction="row" spacing={1} alignItems="center" sx={{ fontSize: 13, color: j.plan || i > opI ? 'text.secondary' : 'text.primary' }}>
            <Box sx={{ width: 16, height: 16, borderRadius: '50%', flexShrink: 0, bgcolor: !j.plan && i < opI ? 'success.main' : !j.plan && i === opI ? 'primary.main' : 'var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{!j.plan && i < opI && <Icon n="check" s={10} c="#fff" w={3} />}</Box>
            <Box sx={{ flex: 1, fontWeight: !j.plan && i === opI ? 650 : 400 }}>{o}{!j.plan && i === opI ? ' — выполняется' : ''}</Box>
            <span class="num">{h} ч</span>
          </Stack>
        ))}
      </Stack>
      <div class="facts" style={{ gridTemplateColumns: inWell ? 'repeat(4,1fr)' : '1fr 1fr' }}>
        <div class="fact"><div class="l">До запуска</div><div class="v">{fmtNum((j.plan ? j.start + j.dur : left / 24) , 1)}<small> сут</small></div></div>
        <div class={`fact ${loss > 3 ? 'bad' : ''}`}><div class="l">Недобор за ремонт</div><div class="v">{n1(loss * (j.plan ? j.start + j.dur : j.dur))}<small> т</small></div><div class="d">{fmtM(money(loss * (j.plan ? j.start + j.dur : j.dur)))} ₸</div></div>
        {j.npv > 0 && <div class="fact warn"><div class="l">НПВ</div><div class="v">{j.npv}<small> ч</small></div><div class="d">ожидание техники · подрядчик</div></div>}
        <div class="fact"><div class="l">Источник данных</div><div class="v" style={{ fontSize: 14 }}>{j.plan ? 'график ТКРС' : 'АПК ДЭЛ-140, онлайн'}</div></div>
      </div>
      {j.hero && <Btn size="sm" href="#/work/C2" style={{ marginTop: 12 }}>Работа: отклонение добычи скв. 2117</Btn>}
      {j.ppd && <Btn size="sm" href="#/work/C1" style={{ marginTop: 12 }}>Работа: оптимизация ППД блока 3</Btn>}
    </Card>
  );
}

export function RepairsPage() {
  const s = st.value;
  PRICE.value;
  const M = repairModel(s);
  const [sel, setSel] = useState(null);
  const cur = M.jobs.find((j) => j.w.id === sel) || M.jobs.find((j) => j.cur);
  const qT = M.queue.reduce((a, i) => a + i.t, 0);
  const inT = M.inRep.reduce((a, i) => a + i.t, 0);
  const alt = !M.moved ? repairModel({ ...s, applied: { ...(s.applied || {}), repair: { v: 'v1' } } }) : null;
  const gain = alt ? M.waitLoss - alt.waitLoss : 0;
  const busy = M.B.filter((b) => M.jobs.some((j) => j.b === b.id && j.start <= 0 && j.start + j.dur > 0)).length;
  const avgNpv = Math.round(M.bal.reduce((a, b) => a + b.npvC + b.npvZ, 0) / M.bal.length);
  const apply = () => {
    mutate((x) => { x.applied = { ...(x.applied || {}), repair: { v: 'v1', t: x.clock, role: role.value } }; });
    toast({ role: role.value, title: 'График бригад пересчитан', text: `Очередь отсортирована по потерям · недобор за 10 сут −${n1(gain)} т (${fmtM(money(gain))} ₸)`, ms: 9000 });
  };
  return (
    <Mui>
      <div class="page">
        <div class="ph">
          <div class="grow"><h1>Ремонты и бригады</h1><div class="lead">Кто где работает, что ждёт ремонта и сколько стоит ожидание · ABAI Цифровой мониторинг ТКРС (Nedra WWO), данные АПК ДЭЛ-140/150 · Б3.2, Б3.9, Б3.17</div></div>
          <Btn href="#/losses?cat=repair" icon="prod">Потери от ремонтов</Btn>
        </div>
        <Kpis items={[
            ['Скважин в ремонте', M.inRep.length + M.jobs.filter((j) => (j.ppd || j.hero) && j.cur).length, `недобор ${n1(inT)} т/сут · ${fmtM(money(inT))} ₸`, ''],
            ['Ждут бригаду', M.queue.length, `недобор ${n1(qT)} т/сут · ${fmtM(money(qT))} ₸ в сутки`, 'bad'],
            ['Бригады в работе', `${busy} из ${M.B.length}`, 'остальные — переезд, ожидание', ''],
            ['НПВ за месяц, среднее', `${avgNpv}%`, 'подрядчика и заказчика · WWO', avgNpv > 15 ? 'bad' : ''],
        ].map(([l, v, f, tone]) => ({ l, v, f, tone, chip: tone === 'bad' ? { t: '▼', tone: 'bad' } : null }))} />
        {!M.moved ? (
          <Paper variant="outlined" sx={{ p: 2, mb: 2.25, borderRadius: '12px', borderColor: 'var(--ok-line)', bgcolor: 'var(--ok-soft)', display: 'flex', alignItems: 'center', gap: 2 }}>
            <Box sx={{ width: 36, height: 36, borderRadius: '10px', bgcolor: 'var(--ok)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="swap" s={18} c="#fff" /></Box>
            <Box sx={{ flex: 1 }}>
              <Typography sx={{ fontWeight: 650 }}>Рекомендация: поставить в очередь скважины по убыванию потерь</Typography>
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Сейчас очередь идёт по дате заявки. Если первыми ремонтировать скважины с наибольшим недобором, за 10 суток недобор сократится на <b>{n1(gain)} т</b> (<b>{fmtM(money(gain))} ₸</b>). Приоритет по потерям — расчёт ЦД; оптимизация графика бригад (ИИ-Б-11) для ЭМГ не внедрена.</Typography>
            </Box>
            <Btn kind="primary" icon="check" onClick={apply}>Пересчитать график</Btn>
          </Paper>
        ) : <Paper variant="outlined" sx={{ p: 1.5, mb: 2.25, borderRadius: '12px', bgcolor: 'var(--accent-soft)', fontSize: 13.5 }}>График пересчитан по потерям: очередь отсортирована по недобору, бригады назначены на освобождение.</Paper>}
        <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) 380px', alignItems: 'start', marginBottom: 18 }}>
          <Card title="График бригад на 10 суток" sub="Синие — в работе (полоса — выполнено по норме), голубые — план, штриховка — НПВ · нажмите на ремонт" pad0>
            <Box sx={{ p: 1.5 }}><Gantt M={M} sel={cur?.w.id} onSel={setSel} /></Box>
            <Stack direction="row" spacing={2} sx={{ px: 2.5, pb: 1.75, fontSize: 12, color: 'text.secondary' }} useFlexGap flexWrap="wrap">
              {[['#5b6ee8', 'ремонт в работе'], ['var(--line3)', 'по графику'], ['var(--abai-ui-teal)', 'КРС по ППД'], ['var(--abai-ui-danger)', 'скв. 2117'], ['var(--abai-ui-danger)', 'НПВ (штриховка)']].map(([c, l]) => <Stack direction="row" spacing={0.75} alignItems="center"><Box sx={{ width: 12, height: 10, borderRadius: '3px', bgcolor: c }} /><span>{l}</span></Stack>)}
            </Stack>
          </Card>
          {cur && <JobCard j={cur} s={s} />}
        </div>
        <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1.4fr) minmax(0,1fr)', alignItems: 'start' }}>
          <Card title={`Очередь на ремонт · ${M.queue.length}`} sub={M.moved ? 'по убыванию потерь' : 'по дате заявки'} pad0>
            <Table size="small" className="tbl">
              <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>№</TableCell><TableCell>Скважина</TableCell><TableCell className="r">Недобор, т/сут</TableCell><TableCell className="r">₸ в сутки</TableCell><TableCell>Бригада</TableCell><TableCell className="r">Начало через, сут</TableCell><TableCell className="r">Недобор до запуска, т</TableCell></TableRow></TableHead>
              <TableBody>{M.queue.map((it, i) => {
                const j = M.jobs.find((x) => x.it === it);
                return (
                  <TableRow className={`click ${cur?.w.id === it.id ? 'sel' : ''}`} onClick={() => setSel(it.id)}>
                    <TableCell sx={{ pl: 2.5 }}>{i + 1}</TableCell>
                    <TableCell className="b">скв. {it.w.num}<div class="xs mu">{BLOCK[it.blk]?.name || 'вне блоков'} · {it.w.gno}</div></TableCell>
                    <TableCell className="r num b">{n1(it.t)}</TableCell>
                    <TableCell className="r num">{fmtM(money(it.t))}</TableCell>
                    <TableCell>{j ? j.b.toUpperCase().replace('TRS', 'ТРС-') : '—'}</TableCell>
                    <TableCell className="r num">{j ? fmtNum(j.start, 1) : '—'}</TableCell>
                    <TableCell className="r num" style={{ color: 'var(--bad)' }}>{j ? n1(it.t * (j.start + j.dur)) : '—'}</TableCell>
                  </TableRow>
                );
              })}</TableBody>
            </Table>
          </Card>
          <Card title="Баланс времени бригад за месяц" sub="WWO: производительное время, НПВ подрядчика и заказчика, переезды">
            <Stack spacing={1.25}>
              {M.bal.map((b) => (
                <Box>
                  <Stack direction="row" sx={{ fontSize: 13, mb: 0.4 }}><b style={{ flex: 1 }}>{b.n}</b><span class="mu">{b.org} · НПВ {b.npvC + b.npvZ}%</span></Stack>
                  <Box sx={{ display: 'flex', height: 12, borderRadius: 9, overflow: 'hidden' }}>
                    <Box sx={{ flex: b.prod, bgcolor: 'var(--abai-ui-success)' }} title={`производительное ${b.prod}%`} />
                    <Box sx={{ flex: b.npvC, bgcolor: 'var(--abai-ui-danger)' }} title={`НПВ подрядчика ${b.npvC}%`} />
                    <Box sx={{ flex: b.npvZ, bgcolor: 'var(--abai-ui-warning)' }} title={`НПВ заказчика ${b.npvZ}%`} />
                    <Box sx={{ flex: b.move, bgcolor: 'var(--line3)' }} title={`переезды ${b.move}%`} />
                  </Box>
                </Box>
              ))}
              <Stack direction="row" spacing={1.5} sx={{ fontSize: 12, color: 'text.secondary', pt: 0.5 }} useFlexGap flexWrap="wrap">
                {[['var(--abai-ui-success)', 'производительное'], ['var(--abai-ui-danger)', 'НПВ подрядчика'], ['var(--abai-ui-warning)', 'НПВ заказчика'], ['var(--line3)', 'переезды']].map(([c, l]) => <Stack direction="row" spacing={0.5} alignItems="center"><Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: c }} /><span>{l}</span></Stack>)}
              </Stack>
              <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>НПВ заказчика — ожидание оборудования, решений и техники ЭМГ: зона ответственности ДЗО. Распознавание операций и простоев по датчикам (TUMAR, ИИ-Б-12) — статус не подтверждён.</Typography>
            </Stack>
          </Card>
        </div>
      </div>
    </Mui>
  );
}

// Ремонт в карточке скважины: бригада, операция, время до запуска, недобор
export function WellRepair({ id }) {
  const s = st.value;
  const M = repairModel(s);
  const j = M.jobs.find((x) => x.w.id === id);
  if (!j) return null;
  return <div style={{ marginBottom: 14 }}><JobCard j={j} s={s} inWell /></div>;
}
