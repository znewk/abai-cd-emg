// ЦД наземной инфраструктуры: технологическая схема сбора и ППД с загрузкой узлов, сценарии «что если»
// с гидравлическим пересчётом, риск трубопроводов (PIPE), энергоэффективность насосов.
// Основа: ЦД наземной инфраструктуры (Nedra InfraPlan, расчёт), ПДИМ (Digital Twin Pipe), процессы Д5, Д6, Р4.6. Значения — демонстрационные.
import { useState } from 'preact/hooks';
import { Box, Stack, Typography, Switch, Table, TableHead, TableBody, TableRow, TableCell } from '@mui/material';
import { Mui } from './mui.jsx';
import { Card, Badge, Btn, fmtNum, AKpi, KStrip, FilterPill } from './kit.jsx';
import { Icon } from './icons.jsx';
import { st, mutate, toast, role } from '../state.js';
import { go } from '../router.js';
import { GEO } from '../data/field.js';
import { wellStatuses, wellNow } from './Field3D.jsx';
import { PRICE, money, fmtM } from './analytics.js';

const n1 = (v) => fmtNum(v, Math.abs(v) < 100 ? 1 : 0);
const loadCol = (l) => (l > 0.9 ? 'var(--abai-ui-danger)' : l > 0.75 ? 'var(--abai-ui-warning)' : 'var(--abai-ui-success)');

const ACTS = [
  { id: 'wash', l: 'Горячая промывка коллектора АГЗУ-7 — ДНС-1', d: 'снятие отложений АСПО', dq: 6.4, kwh: 0, cost: 2.8 },
  { id: 'move', l: 'Перевести 6 скважин с АГЗУ-7 на АГЗУ-8', d: 'обход узкого места', dq: 3.1, kwh: 0, cost: 1.2 },
  { id: 'well', l: 'Подключить скв. 4521 после бурения', d: 'новая горизонтальная, ожидаемо 35 т/сут', dq: 35, kwh: 0, cost: 0 },
  { id: 'pump', l: 'Вывести насос Н-2 ДНС-1 в ремонт', d: 'плановое ТО, работают Н-1 и Н-3', dq: 0, kwh: -900, cost: 0.6 },
  { id: 'ppd', l: 'Новые режимы закачки блока 3', d: 'по сценарию ППД: +128 м³/сут через ВРП-3', dq: 0, kwh: 300, cost: 0 },
];

function model(s, on) {
  const ws = wellStatuses(s);
  const prods = GEO.wells.filter((w) => w.type === 'prod');
  const inj = GEO.wells.filter((w) => w.type === 'inj');
  const ag = GEO.agzu.map((a) => {
    const wl = prods.filter((w) => w.agzu === a.id);
    const q = wl.reduce((x, w) => x + wellNow(w, ws[w.id] || w.status).qL, 0);
    return { id: a.id, n: a.name, wells: wl.length, q, cap: 1300, p: 1.15 + (q / 1300) * 0.35 };
  });
  const a7 = ag.find((x) => x.id === 'agzu7'), a8 = ag.find((x) => x.id === 'agzu8');
  a7.p += 0.4; a7.issue = 'противодавление +0,4 МПа · АСПО в коллекторе';
  if (on.wash) { a7.p -= 0.4; a7.issue = null; }
  if (on.move) { a7.q -= 190; a8.q += 190; a7.p -= 0.22; a8.p += 0.18; a7.wells -= 6; a8.wells += 6; if (!on.wash) a7.issue = 'противодавление +0,18 МПа'; }
  ag.forEach((x) => { x.load = x.q / x.cap; });
  const qDns = ag.reduce((x, a) => x + a.q, 0) + (on.well ? 120 : 0);
  const dnsCap = on.pump ? 11400 : 12500;
  const dns = { id: 'dns1', n: 'ДНС-1', q: qDns, cap: dnsCap, load: qDns / dnsCap, p: 0.9 };
  const vrp = GEO.vrp.map((v) => { const wl = inj.filter((w) => w.vrp === v.id); const q = wl.reduce((x, w) => x + (w.qInj || 0), 0) + (on.ppd && v.id === 'vrp3' ? 128 : 0); return { id: v.id, n: v.name, wells: wl.length, q, cap: 2400, load: q / 2400, p: 11.2 + q / 2400 }; });
  const qKns = vrp.reduce((x, v) => x + v.q, 0);
  const kns = { id: 'kns1', n: 'КНС-1', q: qKns, cap: 9700, load: qKns / 9700, p: 12.6 };
  const dq = ACTS.reduce((x, a) => x + (on[a.id] ? a.dq : 0), 0) - (on.move && on.wash ? 3.1 : 0);
  const kwh = 41800 + ACTS.reduce((x, a) => x + (on[a.id] ? a.kwh : 0), 0) + (on.well ? 380 : 0);
  return { ag, dns, vrp, kns, dq, kwh, ure: kwh / (2460 + dq), prods: prods.length, inj: inj.length };
}

function Scheme({ M, sel, onSel }) {
  const W = 1000, H = 520;
  const cols = 2, agX = (i) => 40 + (i % cols) * 150, agY = (i) => 30 + Math.floor(i / cols) * 58;
  const dns = { x: 520, y: 200 }, upn = { x: 860, y: 200 }, kns = { x: 520, y: 430 };
  const vrpPos = (i) => ({ x: 720 + (i % 2) * 140, y: 380 + Math.floor(i / 2) * 70 });
  const Node = ({ id, x, y, w = 120, h = 44, title, sub, load, issue }) => (
    <g style={{ cursor: 'pointer' }} onClick={() => onSel(id)}>
      <rect x={x} y={y} width={w} height={h} rx="8" fill="var(--card)" stroke={sel === id ? 'var(--accent)' : issue ? 'var(--abai-ui-danger)' : 'var(--line3)'} stroke-width={sel === id || issue ? 2.2 : 1.2} />
      <rect x={x} y={y + h - 5} width={w * Math.min(1, load)} height="5" rx="2" fill={loadCol(load)} />
      <text x={x + 10} y={y + 18} font-size="12.5" font-weight="700" fill="var(--ink)">{title}</text>
      <text x={x + 10} y={y + 33} font-size="10.5" fill="var(--mu)">{sub}</text>
      {issue && <circle cx={x + w - 10} cy={y + 10} r="5" fill="var(--abai-ui-danger)" />}
    </g>
  );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
      <text x={40} y={16} font-size="11" font-weight="700" fill="var(--mu)" letter-spacing="1">СБОР · АГЗУ → ДНС-1 → УПН</text>
      {M.ag.map((a, i) => { const x = agX(i) + 120, y = agY(i) + 22; return <path d={`M${x},${y} C${x + 120},${y} ${dns.x - 120},${dns.y + 30} ${dns.x},${dns.y + 30}`} fill="none" stroke={a.issue ? 'var(--abai-ui-danger)' : 'var(--line3)'} stroke-width={1 + a.q / 400} opacity={a.issue ? 0.95 : 0.7} />; })}
      <path d={`M${dns.x + 150},${dns.y + 30} L${upn.x},${upn.y + 30}`} stroke="var(--abai-ui-primary)" stroke-width="6" />
      <text x={(dns.x + 150 + upn.x) / 2} y={dns.y + 22} text-anchor="middle" font-size="11" fill="var(--mu)">{fmtNum(M.dns.q)} м³/сут</text>
      {M.ag.map((a, i) => <Node id={a.id} x={agX(i)} y={agY(i)} title={a.n} sub={`${a.wells} скв · ${fmtNum(a.p, 2)} МПа`} load={a.load} issue={a.issue} />)}
      <Node id="dns1" x={dns.x} y={dns.y} w={150} h={60} title="ДНС-1" sub={`загрузка ${Math.round(M.dns.load * 100)}% · ${fmtNum(M.dns.q)} м³`} load={M.dns.load} issue={M.dns.load > 0.95 ? 'перегрузка' : null} />
      <Node id="upn" x={upn.x} y={upn.y} w={120} h={60} title="На УПН" sub="сдача нефти" load={0.6} />
      <text x={520} y={340} font-size="11" font-weight="700" fill="var(--mu)" letter-spacing="1">ППД · КНС-1 → ВРП → НАГНЕТАТЕЛЬНЫЕ</text>
      {M.vrp.map((v, i) => { const p = vrpPos(i); return <path d={`M${kns.x + 150},${kns.y + 25} L${p.x},${p.y + 22}`} stroke="var(--abai-ui-teal)" stroke-width={1 + v.q / 600} opacity=".8" fill="none" />; })}
      <Node id="kns1" x={kns.x} y={kns.y} w={150} h={52} title="КНС-1" sub={`загрузка ${Math.round(M.kns.load * 100)}% · ${fmtNum(M.kns.q)} м³`} load={M.kns.load} />
      {M.vrp.map((v, i) => { const p = vrpPos(i); return <Node id={v.id} x={p.x} y={p.y} w={128} title={v.n} sub={`${v.wells} нагн · ${fmtNum(v.q)} м³`} load={v.load} />; })}
    </svg>
  );
}

const PIPES = [
  ['Коллектор АГЗУ-7 — ДНС-1', '1,8 км · 2011', 38, 2.1, 'высокий', 'АСПО, утонение стенки'],
  ['Водовод КНС-1 — ВРП-3', '2,4 км · 2008', 31, 3.4, 'высокий', 'коррозия, 2 порыва за год'],
  ['Нефтепровод ДНС-1 — УПН', '14,2 км · 2015', 17, 8.7, 'средний', 'в норме'],
  ['Коллектор АГЗУ-13 — ДНС-1', '2,1 км · 2013', 22, 6.2, 'средний', 'рост давления на 0,1 МПа'],
  ['Водовод КНС-1 — ВРП-1', '3,0 км · 2017', 12, 11.5, 'низкий', 'в норме'],
];
const PUMPS_E = [['ДНС-1 · Н-1', 'ЦНС 300-180', 71, 4.6, 4.4], ['ДНС-1 · Н-2', 'ЦНС 300-180', 62, 5.3, 4.4], ['ДНС-1 · Н-3', 'ЦНС 300-180', 70, 4.5, 4.4], ['КНС-1 · Н-1', 'ЦНС 180-1422', 68, 7.9, 7.6], ['КНС-1 · Н-2', 'ЦНС 180-1422', 66, 8.2, 7.6]];

export function InfraTwin() {
  const s = st.value;
  PRICE.value;
  const [on, setOn] = useState({});
  const [sel, setSel] = useState('agzu7');
  const M = model(s, on), M0 = model(s, {});
  const node = [...M.ag, M.dns, M.kns, ...M.vrp].find((x) => x.id === sel);
  const node0 = [...M0.ag, M0.dns, M0.kns, ...M0.vrp].find((x) => x.id === sel);
  const narrow = [...M.ag, M.dns, M.kns].filter((x) => x.issue || x.load > 0.9).length;
  return (
    <Mui>
      <div class="page">
        <div class="ph"><div class="grow"><h1>ЦД наземной инфраструктуры</h1><div class="lead">Схема сбора и поддержания давления, узкие места, сценарии «что если» с гидравлическим расчётом, риск трубопроводов и энергоэффективность · InfraPlan, Digital Twin Pipe · Д5, Д6, Р4.6</div></div></div>
        <div class="fbar">
          <FilterPill icon="map" label="Месторождение" value="Восточный Молдабек" />
          <FilterPill icon="infra" label="Система" value="сбор + ППД" />
          <FilterPill icon="clock" label="Расчёт" value="гидравлика · 08:30" />
        </div>
        <KStrip n={5}>
          <AKpi v={`${Math.round(M.dns.load * 100)}%`} l="Загрузка ДНС-1" tone={M.dns.load > 0.9 ? 'bad' : ''} bar={M.dns.load} barColor={loadCol(M.dns.load)} chip={{ t: `${fmtNum(M.dns.q)} м³/сут` }} />
          <AKpi v={`${Math.round(M.kns.load * 100)}%`} l="Загрузка КНС-1" bar={M.kns.load} barColor={loadCol(M.kns.load)} chip={{ t: `${fmtNum(M.kns.q)} м³/сут` }} />
          <AKpi v={narrow} u="узла" l="Узкие места" tone={narrow ? 'bad' : 'ok'} chip={{ t: narrow ? 'АГЗУ-7 — ДНС-1' : 'нет', tone: narrow ? 'bad' : 'ok' }} onClick={() => setSel('agzu7')} />
          <AKpi v="2" u="участка" l="Высокий риск трубопроводов" tone="warn" chip={{ t: 'PIPE · на стенде', tone: 'warn' }} />
          <AKpi v={fmtNum(M.ure, 1)} u="кВт·ч/т" l="Удельный расход энергии" chip={{ t: `норма 16,5`, tone: M.ure < 16.5 ? 'ok' : 'bad' }} bar={M.ure / 20} />
        </KStrip>
        <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1.55fr) minmax(0,1fr)', alignItems: 'start', marginBottom: 16 }}>
          <Card title="Технологическая схема" sub="Толщина линии — расход · полоса под узлом — загрузка · красное — узкое место · нажмите узел">
            <Scheme M={M} sel={sel} onSel={setSel} />
            <Stack direction="row" spacing={2} sx={{ fontSize: 12, color: 'text.secondary', mt: 1 }}>{[['var(--abai-ui-success)', 'загрузка < 75%'], ['var(--abai-ui-warning)', '75–90%'], ['var(--abai-ui-danger)', '> 90% или ограничение']].map(([c, l]) => <Stack direction="row" spacing={0.75} alignItems="center"><Box sx={{ width: 14, height: 5, borderRadius: 2, bgcolor: c }} /><span>{l}</span></Stack>)}</Stack>
          </Card>
          <div class="col" style={{ gap: 16 }}>
            <Card title="Что если" sub="Отметьте мероприятия — схема и показатели пересчитаются (гидравлический расчёт, InfraPlan)">
              <Stack spacing={1}>
                {ACTS.map((a) => (
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ p: 1, borderRadius: '8px', border: '1px solid', borderColor: on[a.id] ? 'var(--accent)' : 'var(--line)', bgcolor: on[a.id] ? 'var(--accent-soft)' : 'transparent', cursor: 'pointer' }} onClick={() => setOn({ ...on, [a.id]: !on[a.id] })}>
                    <Switch size="small" checked={!!on[a.id]} />
                    <Box sx={{ flex: 1 }}><Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{a.l}</Typography><Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{a.d}</Typography></Box>
                    {a.dq > 0 && <Typography className="num" sx={{ fontSize: 13, fontWeight: 700, color: 'success.main' }}>+{n1(a.dq)} т</Typography>}
                  </Stack>
                ))}
              </Stack>
              <div class="facts" style={{ gridTemplateColumns: '1fr 1fr', marginTop: 12 }}>
                <div class={`fact ${M.dq > 0 ? 'ok' : ''}`}><div class="l">Δ добыча нефти</div><div class="v">+{n1(M.dq)}<small> т/сут</small></div><div class="d">{fmtM(money(M.dq, 30))} ₸ в месяц</div></div>
                <div class={`fact ${M.dns.load > 0.95 ? 'bad' : ''}`}><div class="l">Загрузка ДНС-1</div><div class="v">{Math.round(M.dns.load * 100)}<small> %</small></div><div class="d">было {Math.round(M0.dns.load * 100)}%</div></div>
              </div>
              {M.dns.load > 0.95 && <div class="warnline" style={{ marginTop: 10 }}><Icon n="warn" s={15} />ДНС-1 перегружена: при ремонте насоса и подключении новой скважины нужен перенос ТО</div>}
              {Object.values(on).some(Boolean) && <Btn kind="primary" size="sm" icon="check" style={{ marginTop: 12 }} onClick={() => { mutate((x) => { x.applied = { ...(x.applied || {}), ...(on.wash ? { infra7: { v: 'a', t: x.clock } } : {}) }; }); toast({ role: role.value, title: 'Сценарий сохранён', text: `Δ добыча +${n1(M.dq)} т/сут · мероприятия переданы в план`, ms: 6000 }); }}>Принять сценарий</Btn>}
            </Card>
            {node && (
              <Card title={node.n} sub={sel.startsWith('agzu') ? 'автоматизированная замерная установка' : sel === 'dns1' ? 'дожимная насосная станция' : sel === 'kns1' ? 'кустовая насосная станция' : 'водораспределительный пункт'}>
                <div class="facts" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <div class="fact"><div class="l">Расход</div><div class="v">{fmtNum(node.q)}<small> м³/сут</small></div>{node0 && node0.q !== node.q && <div class="d">было {fmtNum(node0.q)}</div>}</div>
                  <div class={`fact ${node.load > 0.9 ? 'bad' : ''}`}><div class="l">Загрузка</div><div class="v">{Math.round(node.load * 100)}<small> %</small></div></div>
                  <div class={`fact ${node.issue ? 'bad' : ''}`}><div class="l">Давление</div><div class="v">{fmtNum(node.p, 2)}<small> МПа</small></div>{node0 && Math.abs(node0.p - node.p) > 0.01 && <div class="d">было {fmtNum(node0.p, 2)}</div>}</div>
                  {node.wells != null && <div class="fact"><div class="l">Подключено</div><div class="v">{node.wells}<small> скв</small></div></div>}
                </div>
                {node.issue && <div class="warnline" style={{ marginTop: 10 }}><Icon n="warn" s={15} />{node.issue}</div>}
                {sel.startsWith('agzu') && <Btn size="sm" style={{ marginTop: 12 }} href={`#/field?mode=infra&sel=${sel}`}>На карте актива</Btn>}
              </Card>
            )}
          </div>
        </div>
        <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr)' }}>
          <Card title="Риск трубопроводов" sub="Digital Twin Pipe: утонение стенки, остаточный ресурс, категория риска · на стенде, результаты требуют проверки на истории ЭМГ" pad0>
            <Table size="small" className="tbl">
              <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Участок</TableCell><TableCell className="r">Утонение, %</TableCell><TableCell className="r">Ресурс, лет</TableCell><TableCell>Риск</TableCell><TableCell>Состояние</TableCell></TableRow></TableHead>
              <TableBody>{PIPES.map(([l, d, th, res, rk, c]) => (
                <TableRow><TableCell sx={{ pl: 2.5 }} className="b">{l}<div class="xs mu">{d}</div></TableCell>
                  <TableCell className="r"><Stack direction="row" spacing={1} alignItems="center" justifyContent="flex-end"><Box sx={{ width: 60, height: 6, bgcolor: 'var(--line2)', borderRadius: 9 }}><Box sx={{ height: 6, width: `${th * 2}%`, bgcolor: th > 30 ? 'var(--bad)' : th > 20 ? 'var(--warn)' : 'var(--ok)', borderRadius: 9 }} /></Box><span class="num">{th}</span></Stack></TableCell>
                  <TableCell className="r num b">{fmtNum(res, 1)}</TableCell>
                  <TableCell><Badge tone={rk === 'высокий' ? 'bad' : rk === 'средний' ? 'warn' : 'ok'}>{rk}</Badge></TableCell>
                  <TableCell sx={{ fontSize: 12.5 }}>{c}</TableCell></TableRow>
              ))}</TableBody>
            </Table>
          </Card>
          <Card title="Энергоэффективность насосов" sub="УРЭ — удельный расход энергии, кВт·ч/м³ · СДМО, АСКУЭ · Д5" pad0>
            <Table size="small" className="tbl">
              <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Насос</TableCell><TableCell className="r">КПД, %</TableCell><TableCell className="r">УРЭ</TableCell><TableCell className="r">Норма</TableCell></TableRow></TableHead>
              <TableBody>{PUMPS_E.map(([n, m, eff, u, nm]) => (
                <TableRow><TableCell sx={{ pl: 2.5 }} className="b">{n}<div class="xs mu">{m}</div></TableCell><TableCell className="r num" style={{ color: eff < 65 ? 'var(--bad)' : undefined }}>{eff}</TableCell><TableCell className="r num b" style={{ color: u > nm * 1.1 ? 'var(--bad)' : undefined }}>{fmtNum(u, 1)}</TableCell><TableCell className="r num">{fmtNum(nm, 1)}</TableCell></TableRow>
              ))}</TableBody>
            </Table>
            <Typography sx={{ p: 2, fontSize: 12.5, color: 'text.secondary' }}>ДНС-1 · Н-2: КПД 62%, УРЭ выше нормы на 20% — износ рабочего колеса, кандидат на ремонт.</Typography>
          </Card>
        </div>
        <p class="xs mu" style={{ marginTop: 14 }}>Схема, давления, загрузки и эффекты — демонстрационные. В системе расчёт выполняет модель наземной инфраструктуры (InfraPlan) — это расчёт, не ИИ; ИИ-решений для наземной инфраструктуры в ИИ-карте пока нет.</p>
      </div>
    </Mui>
  );
}
