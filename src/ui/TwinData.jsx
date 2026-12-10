// Единые данные: полнота и своевременность по источникам, путь данных до ЦД, сверка источников, реестр проблем данных.
// Основа: процесс Д1 «Контроль данных» (1.7–1.8, 1.15–1.16), путь Промысел → DMZ → MES → КХД 2.0 → ЦД. Значения — демонстрационные.
import { useState } from 'preact/hooks';
import { Box, Stack, Typography, Table, TableHead, TableBody, TableRow, TableCell, Tooltip } from '@mui/material';
import { Mui } from './mui.jsx';
import { Card, Badge, Btn, fmtNum, AKpi, KStrip, FilterPill } from './kit.jsx';
import { Icon } from './icons.jsx';
import { go } from '../router.js';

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

export function DataTwin() {
  const [src, setSrc] = useState('vrp');
  const r = rng(31);
  const grid = SRC.map((s) => SLOTS.map((h, i) => (i > 4 ? null : (s.gap || []).includes(i + 3) && i + 3 <= 4 ? 0.62 : Math.min(1, s.base + (r() - 0.6) * 0.03))));
  // строки по фактическим слотам: прошедшие 00–08, остальные ещё не наступили; для ВРП пропуски вчера показываем в отдельной строке
  const cur = SRC.find((s) => s.id === src);
  const rr = rng(902); const scatter = Array.from({ length: 60 }, (_, i) => { const a = 10 + rr() * 90; const dev = i === 7 ? 0.34 : (rr() - 0.5) * 0.08; return { a, b: a * (1 + dev), bad: Math.abs(dev) > 0.1, n: i === 7 ? '1305' : null }; });
  const W = 420, H = 260, X = (v) => 36 + (v / 110) * (W - 46), Y = (v) => H - 26 - (v / 110) * (H - 40);
  return (
    <Mui>
      <div class="page">
        <div class="ph"><div class="grow"><h1>Единые данные</h1><div class="lead">Полнота, своевременность и достоверность данных для двойников · путь данных от промысла до ЦД · сверка источников · Д1 «Контроль данных»</div></div></div>
        <div class="fbar">
          <FilterPill icon="map" label="Месторождение" value="Восточный Молдабек" />
          <FilterPill icon="clock" label="Сутки" value="01.12.2026 · 08:40" />
          <FilterPill icon="data" label="Контур" value="Промысел → КХД 2.0 → ЦД" />
        </div>
        <KStrip n={5}>
          <AKpi v="99,2" u="%" l="Полнота данных за сутки" bar={0.992} chip={{ t: 'цель 99,5', tone: 'warn' }} />
          <AKpi v="96,4" u="%" l="Своевременность обменов" bar={0.964} chip={{ t: 'ВРП с задержкой', tone: 'warn' }} />
          <AKpi v="99,5" u="%" l="Достоверный замер · скважины" bar={0.995} chip={{ t: '2 без замера', tone: 'bad' }} onClick={() => go('/object/w1305')} />
          <AKpi v="371" u="из 372" l="Телеметрия ИСУ" bar={371 / 372} chip={{ t: 'давление · 27 скв' }} />
          <AKpi v={ISSUES.filter((x) => x[5] !== 'закрыта').length} u="проблемы" l="Открытые проблемы данных" tone="warn" chip={{ t: '1 высокая', tone: 'bad' }} />
        </KStrip>
        <Card title="Путь данных" sub="Состояние обменов на 08:40 · в системе — мониторинг интеграций и повтор при ошибке" style={{ marginBottom: 16 }}>
          <Stack direction="row" alignItems="stretch" spacing={0}>
            {FLOW.map((f, i) => (
              <>
                <Box sx={{ flex: 1, p: 1.5, borderRadius: '10px', border: '1px solid', borderColor: f.st === 'ok' ? 'var(--ok-line)' : 'var(--warn-line)', bgcolor: f.st === 'ok' ? 'var(--ok-soft)' : 'var(--warn-soft)' }}>
                  <Stack direction="row" spacing={0.75} alignItems="center"><Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: f.st === 'ok' ? 'var(--ok)' : 'var(--warn)' }} /><Typography sx={{ fontSize: 14, fontWeight: 700 }}>{f.n}</Typography></Stack>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{f.d}</Typography>
                  <Typography sx={{ fontSize: 12, mt: 0.5 }}>обмен {f.t}{f.e && <span style={{ color: 'var(--warn)', fontWeight: 600 }}> · {f.e}</span>}</Typography>
                </Box>
                {i < FLOW.length - 1 && <Box sx={{ display: 'flex', alignItems: 'center', px: 1, color: 'var(--mu)' }}><Icon n="arrow" s={18} /></Box>}
              </>
            ))}
          </Stack>
        </Card>
        <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1.5fr) minmax(0,1fr)', marginBottom: 16, alignItems: 'start' }}>
          <Card title="Полнота по источникам и времени" sub="Доля полученных значений в 2-часовом интервале · нажмите источник" pad0>
            <Table size="small" className="tbl">
              <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Источник</TableCell><TableCell>Частота</TableCell>{SLOTS.map((h) => <TableCell sx={{ px: 0.25, textAlign: 'center' }}>{h}</TableCell>)}</TableRow></TableHead>
              <TableBody>{SRC.map((s, si) => (
                <TableRow className={`click ${src === s.id ? 'sel' : ''}`} onClick={() => setSrc(s.id)}>
                  <TableCell sx={{ pl: 2.5 }} className="b">{s.n}<div class="xs mu">{s.obj}</div></TableCell>
                  <TableCell sx={{ fontSize: 12 }}>{s.every}</TableCell>
                  {grid[si].map((v, i) => (
                    <TableCell sx={{ px: 0.25, py: 0.75 }}>
                      <Tooltip title={v == null ? 'ещё не наступило' : `${SLOTS[i]}:00 · полнота ${fmtNum(v * 100, 1)}%`}>
                        <Box sx={{ height: 22, borderRadius: '4px', bgcolor: v == null ? 'var(--line2)' : v >= 0.98 ? 'var(--abai-ui-success)' : v >= 0.9 ? 'var(--abai-ui-warning)' : 'var(--abai-ui-danger)', opacity: v == null ? 0.5 : 0.85 }} />
                      </Tooltip>
                    </TableCell>
                  ))}
                </TableRow>
              ))}</TableBody>
            </Table>
          </Card>
          <Card title={cur.n} sub={cur.sys}>
            <div class="facts" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div class="fact"><div class="l">Объекты</div><div class="v" style={{ fontSize: 16 }}>{cur.obj}</div></div>
              <div class="fact"><div class="l">Частота</div><div class="v" style={{ fontSize: 16 }}>{cur.every}</div></div>
              <div class={`fact ${cur.base < 0.95 ? 'warn' : 'ok'}`}><div class="l">Полнота за сутки</div><div class="v">{fmtNum(cur.base * 100, 1)}<small> %</small></div></div>
              <div class={`fact ${cur.late ? 'warn' : 'ok'}`}><div class="l">Своевременность</div><div class="v" style={{ fontSize: 16 }}>{cur.late ? 'задержка 1 сут' : 'в срок'}</div></div>
            </div>
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 1.25 }}>{cur.id === 'vrp' ? 'Расходомеры есть на 45 из 61 нагнетательной скважины: для остальных закачка распределяется расчётом по ВРП. Пропуски 10:00–14:00 вчера — обрыв канала связи ВРП-2.' : cur.id === 'gdis' ? 'Замеры давления есть только у 27 скважин — это ограничивает точность расчёта давления и УЗ 2.0.' : 'Данные проходят контроль полноты и аномалий (Д1.7–1.8) и получают статус качества (Д1.15) до передачи в смежные процессы.'}</Typography>
          </Card>
        </div>
        <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.5fr)' }}>
          <Card title="Сверка источников: АГЗУ против телеметрии" sub="Дебит жидкости, м³/сут · вне коридора ±10% — красные">
            <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
              {[0, 50, 100].map((v) => <g><line x1={X(0)} x2={X(110)} y1={Y(v)} y2={Y(v)} stroke="var(--line2)" /><text x={30} y={Y(v) + 4} font-size="10.5" fill="var(--mu)" text-anchor="end">{v}</text><text x={X(v)} y={H - 10} font-size="10.5" fill="var(--mu)" text-anchor="middle">{v}</text></g>)}
              <path d={`M${X(0)},${Y(0)} L${X(100)},${Y(110)} L${X(110)},${Y(110)} L${X(110)},${Y(99)} Z`} fill="var(--ok)" opacity=".1" />
              <line x1={X(0)} y1={Y(0)} x2={X(110)} y2={Y(110)} stroke="var(--mu)" stroke-dasharray="4 3" />
              {scatter.map((p) => <g><circle cx={X(p.a)} cy={Y(p.b)} r={p.bad ? 5 : 3.5} fill={p.bad ? 'var(--abai-ui-danger)' : 'var(--abai-ui-primary)'} opacity=".85" />{p.n && <text x={X(p.a) + 8} y={Y(p.b) + 4} font-size="11" font-weight="700" fill="var(--abai-ui-danger)">скв. {p.n}</text>}</g>)}
              <text x={X(55)} y={H} font-size="10.5" fill="var(--mu)" text-anchor="middle">АГЗУ</text>
            </svg>
          </Card>
          <Card title="Проблемы данных" sub="Реестр с ответственными · статус качества — процесс Д1" pad0>
            <Table size="small" className="tbl">
              <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Объект</TableCell><TableCell>Проблема</TableCell><TableCell>Ответственный</TableCell><TableCell>Статус</TableCell></TableRow></TableHead>
              <TableBody>{ISSUES.map(([sev, o, t, d, who, stt, to]) => (
                <TableRow className={to ? 'click' : ''} onClick={() => to && go(to)}>
                  <TableCell sx={{ pl: 2.5 }}><Stack direction="row" spacing={0.75} alignItems="center"><Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: sev === 'high' ? 'var(--bad)' : sev === 'mid' ? 'var(--warn)' : 'var(--mu)' }} /><b>{o}</b></Stack></TableCell>
                  <TableCell>{t}<div class="xs mu">{d}</div></TableCell>
                  <TableCell sx={{ fontSize: 12.5 }}>{who}</TableCell>
                  <TableCell><Badge tone={stt === 'закрыта' ? 'ok' : stt === 'новая' ? 'bad' : 'info'}>{stt}</Badge></TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </Card>
        </div>
        <p class="xs mu" style={{ marginTop: 14 }}>Значения полноты, обменов и сверки — демонстрационные. ИИ контроля качества данных (ИИ-Б-01) — у вендора; виртуальный расходомер ABAI — в плане развития.</p>
      </div>
    </Mui>
  );
}
