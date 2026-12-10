// Единые данные: полнота и своевременность по источникам, путь данных до ЦД, сверка источников, реестр проблем данных.
// Основа: процесс Д1 «Контроль данных» (1.7–1.8, 1.15–1.16), путь Промысел → DMZ → MES → КХД 2.0 → ЦД. Значения — демонстрационные.
import { useState } from 'preact/hooks';
import { Box, Stack, Typography, Table, TableHead, TableBody, TableRow, TableCell, Tooltip } from '@mui/material';
import { Mui } from './mui.jsx';
import { Card, Badge, Btn, fmtNum, AKpi, KStrip, FilterPill } from './kit.jsx';
import { Icon } from './icons.jsx';
import { go, route } from '../router.js';
import { st, mutate, toast, role } from '../state.js';
import { Module, SideSection, openObj } from './Module.jsx';

function rng(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; }
const SLOTS = ['00', '02', '04', '06', '08', '10', '12', '14', '16', '18', '20', '22'];
const SRC = [
  { id: 'agzu', n: 'Замеры АГЗУ', sys: 'ТМ АГЗУ → ABAI БД 2.0', obj: '431 скв', every: '5 мин', base: 0.995 },
  { id: 'isu', n: 'Телеметрия ИСУ / СДМО', sys: 'СДМО → DMZ → MES', obj: '371 скв', every: '15 мин', base: 0.985, gap: [3] },
  { id: 'vrp', n: 'Закачка ВРП', sys: 'ТМ ВРП → MES', obj: '45 расходомеров', every: '1 ч', base: 0.93, gap: [5, 6] },
  { id: 'scada', n: 'SCADA ДНС / КНС', sys: 'WinCC, DeltaV → DMZ', obj: '2 объекта', every: '1 мин', base: 0.998 },
  { id: 'im', n: 'Двухчасовая сводка', sys: 'Интеллектуальное месторождение', obj: 'НГДУ', every: '2 ч', base: 1 },
  { id: 'toro', n: 'Ремонты · SAP ТОРО', sys: 'SAP ТОРО → КХД', obj: 'ТРС/КРС', every: 'сутки', base: 0.97, late: true },
  { id: 'wwo', n: 'Сводки ТКРС', sys: 'ABAI ТКРС (WWO)', obj: '8 бригад', every: 'онлайн', base: 0.99 },
  { id: 'gdis', n: 'ГДИС и замеры давления', sys: 'ABAI БД 2.0', obj: '27 скв', every: 'по графику', base: 0.9 },
];
const FLOW = [
  { n: 'Промысел', d: 'датчики, АГЗУ, SCADA', st: 'ok', t: '08:38' },
  { n: 'DMZ', d: 'демилитаризованная зона', st: 'ok', t: '08:38' },
  { n: 'MES ЭМГ', d: 'производственные данные', st: 'warn', t: '08:20', e: 'ВРП: 2 пропуска обмена' },
  { n: 'КХД 2.0', d: 'проверенный факт, витрины', st: 'ok', t: '08:30' },
  { n: 'ЦД актива · ABAI', d: 'расчёты, модели, сигналы', st: 'ok', t: '08:31' },
];
const ISSUES = [
  ['high', 'скв. 1305', 'Нет достоверного замера 3 суток', 'АГЗУ и телеметрия расходятся на 34%', 'НГДУ «Кайнармунайгаз»', 'в работе', '/object/w1305'],
  ['mid', 'ВРП-2', 'Пропуски передачи закачки 10:00–14:00', 'обрыв канала связи ТМ', 'Служба АСУ ТП', 'новая', null],
  ['mid', 'АГЗУ-11', 'Влагомер вне поверки', 'обводнённость по пробе', 'НГДУ · метрология', 'в работе', null],
  ['low', 'SAP ТОРО', 'Ремонты поступают с задержкой сутки', 'ручной ввод в SAP', 'Департамент ДНГ', 'на контроле', null],
  ['low', 'скв. 2117', 'Расчётный дебит по ИСУ ниже замера на 6%', 'калибровка виртуального расходомера', 'ЦИО', 'закрыта', '/object/w2117'],
];

const ST_TONE = { 'закрыта': 'ok', 'новая': 'bad', 'в работе': 'info', 'на контроле': 'warn' };
export function DataTwin() {
  const s = st.value;
  const qy = route.value.query;
  const [src, setSrc] = useState('vrp');
  const [view, setView] = useState(qy.view || 'src');
  const [iss, setIss] = useState(0);
  const r = rng(31);
  const grid = SRC.map((x) => SLOTS.map((h, i) => (i > 4 ? null : (x.gap || []).includes(i + 3) && i + 3 <= 4 ? 0.62 : Math.min(1, x.base + (r() - 0.6) * 0.03))));
  const cur = SRC.find((x) => x.id === src);
  const rr = rng(902); const scatter = Array.from({ length: 60 }, (_, i) => { const a = 10 + rr() * 90; const dev = i === 7 ? 0.34 : (rr() - 0.5) * 0.08; return { a, b: a * (1 + dev), bad: Math.abs(dev) > 0.1, n: i === 7 ? '1305' : null, dev }; });
  const W = 520, H = 300, X = (v) => 36 + (v / 110) * (W - 46), Y = (v) => H - 26 - (v / 110) * (H - 40);
  const ovr = s.dataIss || {};
  const stOf = (i) => ovr[i] || ISSUES[i][5];
  const open = ISSUES.filter((x, i) => stOf(i) !== 'закрыта').length;
  const setSt = (i, v) => { mutate((x) => { x.dataIss = { ...(x.dataIss || {}), [i]: v }; }); toast({ role: role.value, title: `${ISSUES[i][1]}: ${v}`, text: ISSUES[i][2], ms: 4000 }); };
  const retry = (n) => toast({ role: role.value, title: `Повтор обмена: ${n}`, text: 'Запрос отправлен в MES · результат появится в мониторинге интеграций', ms: 4000 });
  const sevCol = (sev) => (sev === 'high' ? 'var(--abai-ui-danger)' : sev === 'mid' ? 'var(--abai-ui-warning)' : 'var(--abai-ui-text-3)');

  const sections = [
    <SideSection title="Качество данных" subtitle="сутки 01.12.2026 · 08:40" stats={[
      { label: 'Полнота', value: '99,2', unit: '%', tone: 'warn', hint: 'цель 99,5' },
      { label: 'Своевременность', value: '96,4', unit: '%', tone: 'warn' },
      { label: 'Достоверный замер', value: '99,5', unit: '%', onClick: () => setView('check') },
      { label: 'Открытые проблемы', value: open, tone: open ? 'bad' : 'ok', onClick: () => setView('issues') },
    ]} />,
    <SideSection title="Источники" count={SRC.length} tabs
      items={SRC.map((x) => ({ id: x.id, label: x.n, meta: `${fmtNum(x.base * 100, 1)}%`, dot: x.base >= 0.98 ? 'var(--abai-ui-success)' : x.base >= 0.93 ? 'var(--abai-ui-warning)' : 'var(--abai-ui-danger)', active: view === 'src' && src === x.id }))}
      onItem={(id) => { setSrc(id); setView('src'); }} />,
    <SideSection title="Путь данных" subtitle="Промысел → КХД 2.0 → ЦД" tabs
      items={FLOW.map((f) => ({ id: f.n, label: f.n, meta: f.t, dot: f.st === 'ok' ? 'var(--abai-ui-success)' : 'var(--abai-ui-warning)', hint: f.e || f.d, onClick: () => { setView('src'); if (f.e) setSrc('vrp'); } }))} />,
  ];
  const actions = [
    { id: 'src', label: 'Источники', icon: 'data', active: view === 'src', onClick: () => setView('src') },
    { id: 'check', label: 'Сверка АГЗУ и ИСУ', icon: 'swap', active: view === 'check', badge: scatter.filter((x) => x.bad).length, onClick: () => setView('check') },
    { id: 'issues', label: 'Проблемы данных', icon: 'warn', variant: 'warning', active: view === 'issues', badge: open, onClick: () => setView('issues') },
  ];
  const metrics = [
    { label: 'Полнота', value: '99,2%', tone: 'warn' },
    { label: 'Телеметрия ИСУ', value: '371 / 372' },
    { label: 'Без замера', value: '2', unit: 'скв.', tone: 'bad' },
  ];
  const crumbs = [['ЭМГ', '/'], ['В. Молдабек', '/field'], ['Единые данные', null], [view === 'src' ? cur.n : view === 'check' ? 'Сверка' : 'Проблемы данных']];

  const srcCard = (
    <Card title={cur.n} sub={cur.sys}>
      <div class="facts" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div class="fact"><div class="l">Объекты</div><div class="v" style={{ fontSize: 14 }}>{cur.obj}</div></div>
        <div class="fact"><div class="l">Частота</div><div class="v" style={{ fontSize: 14 }}>{cur.every}</div></div>
        <div class={`fact ${cur.base < 0.95 ? 'warn' : 'ok'}`}><div class="l">Полнота за сутки</div><div class="v">{fmtNum(cur.base * 100, 1)}<small> %</small></div></div>
        <div class={`fact ${cur.late ? 'warn' : 'ok'}`}><div class="l">Своевременность</div><div class="v" style={{ fontSize: 14 }}>{cur.late ? 'задержка 1 сут' : 'в срок'}</div></div>
      </div>
      <div class="xs mu" style={{ marginTop: 10, lineHeight: 1.5 }}>{cur.id === 'vrp' ? 'Расходомеры есть на 45 из 61 нагнетательной скважины: для остальных закачка распределяется расчётом по ВРП. Пропуски 10:00–14:00 вчера — обрыв канала связи ВРП-2.' : cur.id === 'gdis' ? 'Замеры давления есть только у 27 скважин — это ограничивает точность расчёта давления и УЗ 2.0.' : 'Данные проходят контроль полноты и аномалий (Д1.7–1.8) и получают статус качества (Д1.15) до передачи в смежные процессы.'}</div>
      <div class="row gap6 wrap" style={{ marginTop: 10 }}>
        <Btn size="sm" icon="reset" onClick={() => retry(cur.n)}>Повторить обмен</Btn>
        {cur.id === 'vrp' && <Btn size="sm" onClick={() => { setIss(1); setView('issues'); }}>Проблема ВРП-2</Btn>}
      </div>
    </Card>
  );
  const issCard = (() => { const [sev, o, t, d, who, , to] = ISSUES[iss]; const v = stOf(iss); return (
    <Card title={o} sub={t}>
      <div class="facts" style={{ gridTemplateColumns: '1fr' }}>
        <div class="fact"><div class="l">Причина</div><div class="v" style={{ fontSize: 13 }}>{d}</div></div>
        <div class="fact"><div class="l">Ответственный</div><div class="v" style={{ fontSize: 13 }}>{who}</div></div>
        <div class="fact"><div class="l">Статус</div><div class="v" style={{ fontSize: 13 }}><Badge tone={ST_TONE[v]}>{v}</Badge></div></div>
      </div>
      <div class="row gap6 wrap" style={{ marginTop: 10 }}>
        {v === 'новая' && <Btn size="sm" kind="primary" onClick={() => setSt(iss, 'в работе')}>Взять в работу</Btn>}
        {v !== 'закрыта' && <Btn size="sm" kind="success" icon="check" onClick={() => setSt(iss, 'закрыта')}>Закрыть</Btn>}
        {v === 'закрыта' && <Btn size="sm" onClick={() => setSt(iss, 'в работе')}>Переоткрыть</Btn>}
        {to && <Btn size="sm" onClick={() => openObj(to.replace('/object/', ''))}>Объект</Btn>}
      </div>
    </Card>
  ); })();

  return (
    <Mui>
      <Module title="Единые данные" subtitle="контроль данных · Д1" icon="data" sections={sections}
        crumbs={crumbs} badge={{ label: 'Обмен 08:38', tone: 'ok' }} actions={actions} metrics={metrics}
        aside={view === 'src' ? srcCard : view === 'issues' ? issCard : null}>
        {view === 'src' && (
          <>
            <Card title="Путь данных" sub="Состояние обменов на 08:40 · мониторинг интеграций и повтор при ошибке">
              <div class="row" style={{ alignItems: 'stretch', gap: 0 }}>
                {FLOW.map((f, i) => (
                  <>
                    <div class="grow" style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid', borderColor: f.st === 'ok' ? 'var(--abai-ui-success-border)' : 'var(--abai-ui-warning-border)', background: f.st === 'ok' ? 'var(--abai-ui-success-soft)' : 'var(--abai-ui-warning-soft)', flexBasis: 0 }}>
                      <div class="row" style={{ gap: 6, alignItems: 'center' }}><span class="dot" style={{ background: f.st === 'ok' ? 'var(--ok)' : 'var(--warn)' }} /><b class="small">{f.n}</b></div>
                      <div class="xs mu">{f.d}</div>
                      <div class="xs" style={{ marginTop: 3 }}>обмен {f.t}{f.e && <span style={{ color: 'var(--warn)', fontWeight: 600 }}> · {f.e}</span>}</div>
                    </div>
                    {i < FLOW.length - 1 && <div style={{ display: 'flex', alignItems: 'center', padding: '0 6px', color: 'var(--mu2)' }}><Icon n="arrow" s={14} /></div>}
                  </>
                ))}
              </div>
            </Card>
            <Card title="Полнота по источникам и времени" sub="Доля полученных значений в 2-часовом интервале · нажмите источник" pad0>
              <Table size="small" className="tbl">
                <TableHead><TableRow><TableCell sx={{ pl: 2 }}>Источник</TableCell><TableCell>Частота</TableCell>{SLOTS.map((h) => <TableCell sx={{ px: 0.25, textAlign: 'center' }}>{h}</TableCell>)}</TableRow></TableHead>
                <TableBody>{SRC.map((x, si) => (
                  <TableRow className={`click ${src === x.id ? 'sel' : ''}`} onClick={() => setSrc(x.id)}>
                    <TableCell sx={{ pl: 2 }} className="b">{x.n}<div class="xs mu">{x.obj}</div></TableCell>
                    <TableCell sx={{ fontSize: 12 }}>{x.every}</TableCell>
                    {grid[si].map((v, i) => (
                      <TableCell sx={{ px: 0.25, py: 0.75 }}>
                        <Tooltip title={v == null ? 'ещё не наступило' : `${SLOTS[i]}:00 · полнота ${fmtNum(v * 100, 1)}%`}>
                          <Box sx={{ height: 16, borderRadius: '3px', bgcolor: v == null ? 'var(--line2)' : v >= 0.98 ? 'var(--abai-ui-success)' : v >= 0.9 ? 'var(--abai-ui-warning)' : 'var(--abai-ui-danger)', opacity: v == null ? 0.5 : 0.75 }} />
                        </Tooltip>
                      </TableCell>
                    ))}
                  </TableRow>
                ))}</TableBody>
              </Table>
            </Card>
          </>
        )}
        {view === 'check' && (
          <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr)', alignItems: 'start' }}>
            <Card title="Сверка источников: АГЗУ против телеметрии" sub="Дебит жидкости, м³/сут · вне коридора ±10% — красные · нажмите на точку">
              <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
                {[0, 50, 100].map((v) => <g><line x1={X(0)} x2={X(110)} y1={Y(v)} y2={Y(v)} stroke="var(--line2)" /><text x={30} y={Y(v) + 4} font-size="10" fill="var(--mu)" text-anchor="end">{v}</text><text x={X(v)} y={H - 10} font-size="10" fill="var(--mu)" text-anchor="middle">{v}</text></g>)}
                <path d={`M${X(0)},${Y(0)} L${X(100)},${Y(110)} L${X(110)},${Y(110)} L${X(110)},${Y(99)} Z`} fill="var(--ok)" opacity=".08" />
                <line x1={X(0)} y1={Y(0)} x2={X(110)} y2={Y(110)} stroke="var(--mu)" stroke-dasharray="4 3" />
                {scatter.map((p) => <g style={{ cursor: p.n ? 'pointer' : 'default' }} onClick={() => p.n && openObj('w' + p.n)}><circle cx={X(p.a)} cy={Y(p.b)} r={p.bad ? 4.5 : 3} fill={p.bad ? 'var(--abai-ui-danger)' : 'var(--abai-ui-primary)'} opacity=".85" />{p.n && <text x={X(p.a) + 8} y={Y(p.b) + 4} font-size="10.5" font-weight="700" fill="var(--abai-ui-danger)">скв. {p.n}</text>}</g>)}
                <text x={X(55)} y={H} font-size="10" fill="var(--mu)" text-anchor="middle">АГЗУ</text>
              </svg>
            </Card>
            <Card title="Вне коридора ±10%" sub="расхождение источников" pad0>
              <div class="list">
                <div class="li click" onClick={() => openObj('w1305')}><span class="dot" style={{ background: 'var(--bad)' }} /><div class="grow"><div class="t">скв. 1305</div><div class="s">АГЗУ и ИСУ расходятся на 34% · 3 суток без достоверного замера</div></div><Badge tone={ST_TONE[stOf(0)]}>{stOf(0)}</Badge></div>
              </div>
              <div class="xs mu" style={{ padding: '10px 14px' }}>Остальные {scatter.length - 1} скважин в коридоре. Сверка запускается после каждой 2-часовой сводки.</div>
            </Card>
          </div>
        )}
        {view === 'issues' && (
          <Card title="Проблемы данных" sub="Реестр с ответственными · статус качества — процесс Д1 · нажмите на строку" pad0>
            <Table size="small" className="tbl">
              <TableHead><TableRow><TableCell sx={{ pl: 2 }}>Объект</TableCell><TableCell>Проблема</TableCell><TableCell>Ответственный</TableCell><TableCell>Статус</TableCell></TableRow></TableHead>
              <TableBody>{ISSUES.map(([sev, o, t, d, who], i) => (
                <TableRow className={`click ${iss === i ? 'sel' : ''}`} onClick={() => setIss(i)}>
                  <TableCell sx={{ pl: 2 }}><Stack direction="row" spacing={0.75} alignItems="center"><span class="dot" style={{ background: sevCol(sev) }} /><b>{o}</b></Stack></TableCell>
                  <TableCell>{t}<div class="xs mu">{d}</div></TableCell>
                  <TableCell sx={{ fontSize: 12 }}>{who}</TableCell>
                  <TableCell><Badge tone={ST_TONE[stOf(i)]}>{stOf(i)}</Badge></TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </Card>
        )}
        <p class="xs mu">Значения полноты, обменов и сверки — демонстрационные. ИИ контроля качества данных (ИИ-Б-01) — у вендора; виртуальный расходомер ABAI — в плане развития.</p>
      </Module>
    </Mui>
  );
}
