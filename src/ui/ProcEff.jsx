// Эффективность процессов: сквозные циклы «сигнал → решение → исполнение → эффект», факт против норматива,
// узкие места и цена задержки. Основа: TO-BE Д2.11–2.12, Р2.15, Р4.9, Б3.17; WWO — НПВ, успешность ремонтов.
// Статистика за 12 месяцев — демонстрационная; текущие работы — по ходу сценариев прототипа.
import { useState } from 'preact/hooks';
import { Box, Stack, Typography, Paper, Table, TableHead, TableBody, TableRow, TableCell } from '@mui/material';
import { Mui } from './mui.jsx';
import { Card, Badge, Btn, Tabs, fmtNum } from './kit.jsx';
import { st } from '../state.js';
import { go } from '../router.js';
import { workState, WORKS } from '../data/works.js';
import { Kpis } from './Analytics.jsx';
import { money, fmtM, PRICE } from './analytics.js';

const n1 = (v) => fmtNum(v, Math.abs(v) < 100 ? 1 : 0);

// Циклы: этапы, норматив и факт (медиана за 12 мес), сутки; loss — недобор в сутки ожидания по типичному объекту
const CYCLES = [
  { id: 'dev', l: 'Отклонение добычи → вывод на режим', proc: 'Д2 → Д4 → Б3', n: 38, loss: 3.1, wid: 'C2',
    st: [['Выявление отклонения', 0.2, 0.3, 'ЦД добычи'], ['Определение причины', 0.5, 1.6, 'ЦИО'], ['Подбор ГНО и экспертиза', 2, 3.4, 'Д4 · КМГИ'], ['Ожидание бригады', 2, 5.8, 'Б3 · график ТКРС'], ['Ремонт', 2, 2.3, 'подрядчик'], ['Вывод на режим', 1, 1.4, 'НГДУ']] },
  { id: 'ppd', l: 'Падение давления → новые режимы закачки', proc: 'Р4 → Б3', n: 6, loss: 8.6, wid: 'C1',
    st: [['Анализ энергетического состояния', 2, 2.5, 'ЦИО · УЗ 2.0'], ['Подбор мероприятий', 1, 1.2, 'УЗ 2.0 + Optimize'], ['Согласование перечня', 2, 6.5, 'Департаменты ЭМГ'], ['КРС нагнетательной', 5, 9, 'Б3'], ['Запуск режимов', 1, 1.5, 'ЦИО']] },
  { id: 'gtm', l: 'Кандидат ГТМ → проведение → оценка эффекта', proc: 'Р2', n: 24, loss: 4.2,
    st: [['Подбор кандидатов', 5, 6, 'ПиАЭГТМ'], ['Экономика и согласование', 10, 21, 'Департаменты · КМГ'], ['Подготовка и проведение', 20, 26, 'подрядчик'], ['Оценка эффекта', 30, 45, 'ЦИО']] },
  { id: 'data', l: 'Нет достоверного замера → замер восстановлен', proc: 'Д1', n: 112, loss: 0.6,
    st: [['Выявление', 0.1, 0.1, 'ЦД добычи'], ['Уточнение НГДУ', 0.5, 1.8, 'НГДУ'], ['Исправление и подтверждение', 0.5, 0.9, 'НГДУ · ЦИО']] },
];

function Bars({ c, sel }) {
  const W = 760, rowH = 34, pl = 230, pr = 120;
  const max = Math.max(...c.st.map((x) => Math.max(x[1], x[2])));
  const X = (v) => pl + (v / max) * (W - pl - pr);
  return (
    <svg viewBox={`0 0 ${W} ${c.st.length * rowH + 10}`} width="100%" style={{ display: 'block' }}>
      {c.st.map(([l, norm, fact, who], i) => {
        const y = i * rowH + 6, over = fact > norm * 1.3;
        return (
          <g>
            <text x={0} y={y + 13} font-size="12.5" fill="var(--ink)" font-weight="600">{l}</text>
            <text x={0} y={y + 26} font-size="10.5" fill="var(--mu)">{who}</text>
            <rect x={pl} y={y + 4} width={X(fact) - pl} height={18} rx="4" fill={over ? 'var(--abai-ui-danger)' : '#5b8be0'} opacity=".85" />
            <line x1={X(norm)} x2={X(norm)} y1={y} y2={y + 26} stroke="var(--ink)" stroke-width="2" />
            <text x={X(fact) + 6} y={y + 17} font-size="12" fill={over ? 'var(--bad)' : 'var(--ink2)'} font-weight="650">{n1(fact)} сут{over ? ` · ×${fmtNum(fact / norm, 1)}` : ''}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function ProcEffPage() {
  const s = st.value;
  PRICE.value;
  const [id, setId] = useState('dev');
  const rows = CYCLES.map((c) => {
    const norm = c.st.reduce((a, x) => a + x[1], 0), fact = c.st.reduce((a, x) => a + x[2], 0);
    const delay = fact - norm;
    const worst = [...c.st].sort((a, b) => b[2] - b[1] - (a[2] - a[1]))[0];
    return { ...c, norm, fact, delay, worst, cost: c.loss * delay * c.n };
  });
  const c = rows.find((x) => x.id === id);
  const tot = rows.reduce((a, r) => a + r.cost, 0);
  const cur = ['C1', 'C2'].map((w) => ({ w, ws: workState(s, w) })).filter((x) => x.ws.exists);
  return (
    <Mui>
      <div class="page">
        <div class="ph">
          <div class="grow"><h1>Эффективность процессов</h1><div class="lead">Сколько длится путь от сигнала до эффекта, где он застревает и во что обходится задержка · статистика за 12 месяцев · Д2.11–2.12, Р2.15, Р4.9, Б3.17</div></div>
        </div>
        <Kpis items={[
            ['Цена задержек за год', fmtM(money(tot)) + ' ₸', `${n1(tot)} т недобора сверх норматива`, 'bad'],
            ['Отклонение → вывод на режим', `${n1(rows[0].fact)} сут`, `норматив ${n1(rows[0].norm)} сут`, 'bad'],
            ['Главное узкое место', 'ожидание бригады', `+${n1(rows[0].st[3][2] - rows[0].st[3][1])} сут к нормативу`, ''],
            ['Согласования', `${n1(rows[1].st[2][2])} сут`, `норматив ${rows[1].st[2][1]} сут · ППД`, 'bad'],
        ].map(([l, v, f, tone]) => ({ l, v, f, tone, chip: tone === 'bad' ? { t: '▼', tone: 'bad' } : null }))} />
        <Card title="Сквозные циклы" pad0 style={{ marginBottom: 18 }}>
          <Table size="small" className="tbl">
            <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Цикл</TableCell><TableCell>Процессы</TableCell><TableCell className="r">Случаев за год</TableCell><TableCell className="r">Норматив, сут</TableCell><TableCell className="r">Факт, медиана</TableCell><TableCell>Узкое место</TableCell><TableCell className="r">Цена задержки, ₸ в год</TableCell></TableRow></TableHead>
            <TableBody>{rows.map((r) => (
              <TableRow className={`click ${r.id === id ? 'sel' : ''}`} onClick={() => setId(r.id)}>
                <TableCell sx={{ pl: 2.5 }} className="b">{r.l}</TableCell>
                <TableCell>{r.proc}</TableCell>
                <TableCell className="r num">{r.n}</TableCell>
                <TableCell className="r num">{n1(r.norm)}</TableCell>
                <TableCell className="r num b" style={{ color: r.fact > r.norm * 1.3 ? 'var(--bad)' : undefined }}>{n1(r.fact)}</TableCell>
                <TableCell sx={{ fontSize: 13 }}>{r.worst[0]} · +{n1(r.worst[2] - r.worst[1])} сут</TableCell>
                <TableCell className="r num b">{fmtM(money(r.cost))}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </Card>
        <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1.5fr) minmax(0,1fr)', alignItems: 'start' }}>
          <Card title={c.l} sub="Этапы: факт (медиана) против норматива — черта · красные — превышение более чем на 30%">
            <Bars c={c} />
            <Typography sx={{ fontSize: 13, color: 'var(--ink2)', mt: 1.5 }}>Каждые сутки сверх норматива — в среднем {n1(c.loss)} т недобора на случай ({fmtM(money(c.loss))} ₸). За год: {c.n} случаев × {n1(c.delay)} сут = <b>{n1(c.cost)} т · {fmtM(money(c.cost))} ₸</b>.</Typography>
          </Card>
          <div class="col" style={{ gap: 18 }}>
            <Card title="Что ускорит цикл">
              <Stack spacing={1.25}>
                {(c.id === 'dev' ? [
                  ['Приоритет ремонтов по потенциалу добычи', 'очередь ТКРС по недобору, а не по дате заявки', '/repairs'],
                  ['Причина отклонения — в карточке сигнала', 'ЦД добычи сопоставляет ток, уровень и подачу автоматически', null],
                  ['Экспертиза дизайна ГНО параллельно с заявкой', 'ПГНО даёт дизайн и МРП по аналогам сразу', null],
                ] : c.id === 'ppd' ? [
                  ['Согласование в системе, а не по почте', 'основание и расчёт — в одном окне, подпись ЭЦП', '/work/C1'],
                  ['КРС нагнетательных — в приоритет графика', 'потери закачки учитываются в очереди ТКРС', '/repairs'],
                ] : c.id === 'gtm' ? [
                  ['Экономика по нормативам автоматически', 'Р2.4 — расчёт по сценарию цен, без ручного ТЭО', null],
                  ['Оценка эффекта по факту автоматически', 'Р2.15 — план/факт из ЦД добычи', null],
                ] : [['Виртуальный замер между замерами АГЗУ', 'план развития ABAI · бэклог', null]]).map(([t, d, to]) => (
                  <Box onClick={() => to && go(to)} sx={{ p: 1.25, border: '1px solid var(--line)', borderRadius: '10px', cursor: to ? 'pointer' : 'default', '&:hover': to ? { bgcolor: 'var(--hover)' } : {} }}>
                    <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{t}</Typography>
                    <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>{d}</Typography>
                  </Box>
                ))}
              </Stack>
            </Card>
            {cur.length > 0 && (
              <Card title="Текущие работы" sub="длительность этапов по факту прототипа" pad0>
                {cur.map(({ w, ws }) => (
                  <Box onClick={() => go(`/work/${w}`)} sx={{ px: 2.5, py: 1.25, borderTop: '1px solid var(--line2)', cursor: 'pointer', '&:hover': { bgcolor: 'var(--hover)' } }}>
                    <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{WORKS[w].title}</Typography>
                    <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>{ws.finished ? 'завершена' : `этап: ${ws.stages[ws.cur].title.toLowerCase()}`} · идёт {fmtNum(Math.max(0, (s.clock - ws.started) / 86400000), 1)} сут</Typography>
                  </Box>
                ))}
              </Card>
            )}
          </div>
        </div>
        <p class="xs mu" style={{ marginTop: 14 }}>Нормативы и медианы — демонстрационные. В системе они рассчитываются по журналу работ (статусы шагов) и данным ТКРС.</p>
      </div>
    </Mui>
  );
}
