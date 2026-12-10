// ЦИО ЭМГ — «Оперативная сводка»: повестка селекторного совещания (06a §3.1–3.2, 06b §4.1, 07 §5).
import { useRef, useState } from 'preact/hooks';
import { st } from '../../state.js';
import { go, href } from '../../router.js';
import { BAL, MONTH, HSE, HSE_ZERO, CHANGES, AHEAD, DEV_GROUPS, BLK3, QUEUE, QUEUE_SUM, INFRA, DQ, FUND, mln, REPORT_DAY, DATA_AT } from '../../data/asset.js';
import { ChartFrame, VizTip, useWidth, niceTicks, fmt, fmtSigned, withUnit, Legend } from '../viz.jsx';
import { openDevs, byExpected, DevTable } from '../dev/devkit.jsx';
import { Tabs } from '../kit.jsx';
import { SumPage, StatusItem, Block, AllLink, DevLink, ProdScale, GapWaterfall, Funnel, NB } from './SumKit.jsx';

const GKEY = 'emg-group';
const QCOLS = ['obj', 'cause', 'rate', 'exp', 'money', 'stage', 'owner', 'due'];

// Контекст группы инженеров ЦИО (06a §3.2): одна строка фактов под очередью
function GroupContext({ g }) {
  const f12 = INFRA.feeders.find((x) => x.id === 'f12'), f7 = INFRA.feeders.find((x) => x.id === 'f7');
  const C = {
    prod: <>Ниже техрежима {FUND.belowRegime} скв. · без замера ГЗУ более 5 сут {DQ.noMeas5} скв. · <a class="sum-link" href={href('/wells')}>Механизированный фонд →</a></>,
    dev: <>Блок 3 (Ю-II): компенсация текущая {BLK3.compCur} % при цели {BLK3.compTarget[0]}–{BLK3.compTarget[1]} % · Pпл {fmt(BLK3.pRes, 1)} МПа при целевом {fmt(BLK3.pTarget, 1)} · закачка {fmt(BAL.inj.fact)} из {fmt(BAL.inj.plan)} м³ · <a class="sum-link" href={href('/reservoir')}>Пласт и ППД →</a></>,
    rep: <>Ожидают ремонта {QUEUE.length} скв., темп потерь {fmt(QUEUE_SUM.rate, 1)} т/сут · ближайшая бригада: ПРС-3 сегодня 14:00 · очередь по потерям вместо очереди по дате: −{fmt(QUEUE_SUM.saving, 1)} т · <a class="sum-link" href={href('/repairs?view=queue')}>Очередь ремонтов →</a></>,
    infra: <>ГЗУ-7 → СП-2: {fmt(INFRA.gzu7.p[1], 1)} МПа при норме не выше {fmt(INFRA.gzu7.norm, 1)} · фидер 12: {f12.out30} отключения за 30 сут, {f12.out365} за 12 мес · фидер 7: плановое отключение {f7.planned} · <a class="sum-link" href={href('/infra')}>Инфраструктура →</a></>,
    data: <>Без замера ГЗУ более 5 сут {DQ.noMeas5} скв. · проба старше 30 сут {DQ.oldSample30} · расходомеры на {DQ.flowmeters[0]} из {DQ.flowmeters[1]} нагнетательных · <a class="sum-link" href={href('/data')}>Качество данных →</a></>,
  };
  return C[g] ? <div class="sum-ctx">{C[g]}</div> : null;
}

// «7 суток вперёд»: ожидаемая добыча по суткам против плана и требуемой среднесуточной + события
function Ahead() {
  const box = useRef(null), W = useWidth(box);
  const [hov, setHov] = useState(null);
  const need = MONTH.need, plan = MONTH.planDay;
  const vals = AHEAD.map((a) => a.q).concat([need, plan]);
  const yt = niceTicks(Math.min(...vals) - 15, Math.max(...vals) + 5, 3);
  const H = 92, pad = { t: 8, l: 40, r: 8 };
  const Y = (v) => pad.t + (1 - (v - yt.lo) / (yt.hi - yt.lo)) * (H - pad.t);
  const cw = W > 0 ? (W - pad.l - pad.r) / AHEAD.length : 0;
  const table = { head: ['Сутки', 'Ожидаемая добыча, т', 'К плану, т', 'События'], rows: AHEAD.map((a) => [a.d, fmt(a.q), fmtSigned(a.q - plan), a.items.join('; ')]) };
  return (
    <ChartFrame title="Ожидаемая добыча по суткам, т" meta={`план ${fmt(plan)} · требуется ${fmt(need)} т/сут`} table={table}
      legend={<Legend items={[{ id: 'q', name: 'Ожидаемая добыча (расчёт)', color: 'var(--abai-viz-context)', kind: 'bar' }, { id: 'p', name: `План ${fmt(plan)}`, color: 'var(--abai-ui-text-1)' }, { id: 'n', name: `Требуемая ${fmt(need)}`, color: 'var(--abai-ui-text-2)', kind: 'dash' }]} />}>
      <div ref={box} class="sum-ahead" style={{ position: 'relative' }}>
        {W > 0 && (
          <svg width={W} height={H + 4} onMouseLeave={() => setHov(null)}>
            <g class="viz-grid">{yt.ticks.map((v) => <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} />)}</g>
            {yt.ticks.map((v) => <text class="viz-tick" x={pad.l - 6} y={Y(v) + 3} text-anchor="end">{fmt(v)}</text>)}
            {AHEAD.map((a, i) => {
              const x = pad.l + i * cw + cw * 0.3, w = cw * 0.4;
              return (
                <g onMouseEnter={() => setHov(i)}>
                  <rect x={pad.l + i * cw} y={0} width={cw} height={H} fill="transparent" />
                  <rect x={x} y={Y(a.q)} width={w} height={H - Y(a.q)} rx="2" fill={hov === i ? 'var(--abai-ui-primary)' : 'var(--abai-viz-context)'} />
                  <text class="viz-label" x={x + w / 2} y={Y(a.q) - 4} text-anchor="middle">{fmt(a.q)}</text>
                </g>
              );
            })}
            <line x1={pad.l} x2={W - pad.r} y1={Y(plan)} y2={Y(plan)} stroke="var(--abai-ui-text-1)" stroke-width="1.5" />
            <line class="viz-plan" x1={pad.l} x2={W - pad.r} y1={Y(need)} y2={Y(need)} />
            <line x1={pad.l} x2={W - pad.r} y1={H} y2={H} stroke="var(--abai-viz-axis)" />
          </svg>
        )}
        {hov != null && W > 0 && <VizTip x={pad.l + hov * cw + cw / 2} y={4} w={W} title={AHEAD[hov].d}
          rows={[{ name: 'Ожидаемая добыча', value: withUnit(fmt(AHEAD[hov].q), 'т'), color: 'var(--abai-viz-context)' }, { name: 'План', value: withUnit(fmt(plan), 'т'), color: 'var(--abai-ui-text-1)' }, { name: 'Требуемая', value: withUnit(fmt(need), 'т'), color: 'var(--abai-ui-text-2)' }]}
          delta={`${fmtSigned(AHEAD[hov].q - need)} т к требуемой`} />}
        <div class="sum-ahead__days" style={{ paddingLeft: pad.l, paddingRight: pad.r }}>
          {AHEAD.map((a) => (
            <div class="sum-ahead__day">
              <b class="num">{a.d}</b>
              {a.items.map((x) => <span>{x}</span>)}
            </div>
          ))}
        </div>
      </div>
    </ChartFrame>
  );
}

export function SumCio() {
  const s = st.value;
  const [grp, setGrp0] = useState(localStorage.getItem(GKEY) || 'all');
  const setGrp = (g) => { setGrp0(g); localStorage.setItem(GKEY, g); };
  const [flt, setFlt] = useState(null);
  const open = openDevs(s);
  const inGrp = open.filter((d) => grp === 'all' || d.group === grp);
  const isDec = (d) => d.stage === 'decision' && !d.outcome, isNew = (d) => d.stage === 'new';
  const rows = inGrp.filter((d) => (flt === 'dec' ? isDec(d) : flt === 'over' ? !!d.overdue : flt === 'new' ? isNew(d) : true)).sort(byExpected);
  const tog = (k) => setFlt(flt === k ? null : k);
  const status = (
    <>
      <StatusItem label="Требуют решения" n={open.filter(isDec).length} on={flt === 'dec'} onClick={() => tog('dec')} title="Отклонения на стадии «Решение»: показать в очереди" />
      <StatusItem label="Просрочено" n={open.filter((d) => d.overdue).length} tone="alarm" on={flt === 'over'} onClick={() => tog('over')} title="Срок стадии истёк: показать в очереди" />
      <StatusItem label="Новые" n={open.filter(isNew).length} on={flt === 'new'} onClick={() => tog('new')} title="Отклонения на стадии «Новое»: показать в очереди" />
    </>
  );
  const gapT = BAL.gap, monthToDate = MONTH.factToDate - MONTH.planToDate;
  const hse = HSE[0];
  return (
    <SumPage cls="sum-cio" title="Оперативная сводка" sub={`ЭМГ · В. Молдабек · отчётные сутки ${REPORT_DAY} · данные на ${DATA_AT}`} status={status}>
      {/* 1. ПБ и ООС */}
      <div class="sum-hse">
        <span class="sum-hse__h">ПБ и ООС</span>
        <span class="mu">{HSE_ZERO}</span>
        {hse && <span class="sum-hse__ev"><i class="st-mark st-mark--dev" title="Отклонение" /> <span class="num">{hse.t}</span> {hse.text} {hse.dev && <DevLink id={hse.dev}>Отклонение →</DevLink>}</span>}
      </div>

      <div class="sum-row sum-row--a">
        {/* 2. Добыча */}
        <Block title={`Добыча нефти · сутки ${REPORT_DAY}`} meta="т">
          <ProdScale />
          <ul class="sum-facts">
            <li>Недобор к суточному плану <b class="num sum-neg">{fmtSigned(gapT)}{NB}т</b> за сутки {REPORT_DAY} · <b class="num">{fmtSigned(-mln(-gapT), 1)}{NB}млн ₸</b></li>
            <li>С начала месяца: факт <b class="num">{fmt(MONTH.factToDate)}</b> при плане {fmt(MONTH.planToDate)}{NB}т · отставание <b class="num sum-neg">{fmtSigned(monthToDate)}{NB}т</b></li>
            <li>Прогноз на конец месяца <b class="num">{fmt(MONTH.forecast)}</b> при плане {fmt(MONTH.plan)}{NB}т · <b class="num sum-neg">{fmtSigned(MONTH.gap)}{NB}т</b> ({fmtSigned((MONTH.gap / MONTH.plan) * 100, 1)} %, {fmtSigned(-mln(-MONTH.gap))}{NB}млн ₸)</li>
            <li>Для выполнения месяца требуется <b class="num">{fmt(MONTH.need)}{NB}т/сут</b> на {MONTH.left} сут</li>
            <li>Фонд добывающих {FUND.prod}: в работе <b class="num">{FUND.work}</b> · ремонт <b class="num">{FUND.repair}</b> · простой <b class="num">{FUND.stop}</b>, в т. ч. ожидание ремонта {FUND.wait} <a class="sum-link" href={href('/wells')}>→</a></li>
            <li>Сдача на ЦППН «Кенбай» <b class="num">{fmt(BAL.sales)}{NB}т</b> ({fmtSigned(BAL.salesDiff, 1)} % к оперативной) · закачка <b class="num">{fmt(BAL.inj.fact)}</b> при плане {fmt(BAL.inj.plan)}{NB}м³ ({fmtSigned(BAL.inj.fact - BAL.inj.plan)}{NB}м³)</li>
          </ul>
        </Block>
        {/* 3. Недобор к плану */}
        <Block>
          <GapWaterfall title={`Недобор к плану · сутки ${REPORT_DAY}, т`} meta={`план ${fmt(BAL.plan)} → факт ${fmt(BAL.fact)}`} height={176} />
        </Block>
      </div>

      <div class="sum-row sum-row--b">
        {/* 4. Отклонения */}
        <Block title="Отклонения" meta="по ожидаемым потерям до устранения"
          right={<Tabs items={DEV_GROUPS.map((g) => [g.id, g.label])} value={grp} onChange={setGrp} />}
          foot={<><AllLink to="/dev" n={open.length} />{flt && <button type="button" class="abai-button abai-button--text abai-button--small" onClick={() => setFlt(null)}>Сбросить фильтр</button>}</>}>
          <GroupContext g={grp} />
          <div class="sum-q">
            <DevTable rows={rows} limit={8} cols={QCOLS}
              empty={flt || grp !== 'all' ? <span>По выбранным условиям отклонений нет. <button type="button" class="abai-button abai-button--text abai-button--small" onClick={() => { setFlt(null); setGrp('all'); }}>Сбросить фильтры</button></span> : undefined} />
          </div>
        </Block>
        {/* 5. Изменения за сутки */}
        <Block title="Изменения за сутки" meta={`${REPORT_DAY} 06:00 – ${'10.12'} 08:00`}>
          <ul class="sum-feed">
            {CHANGES.map((c) => (
              <li>
                <span class="sum-feed__t num">{c.t}</span>
                <span class="sum-feed__x">{c.text}{' '}
                  {c.dev ? <DevLink id={c.dev}>→</DevLink> : <a class="sum-link" href={href(`/prod?view=loss&cat=${c.cat}`)}>→</a>}
                </span>
              </li>
            ))}
          </ul>
        </Block>
      </div>

      <div class="sum-row sum-row--c">
        {/* 6. 7 суток вперёд */}
        <Block title="7 суток вперёд" meta="запуски из ремонта, ГТМ, плановые отключения">
          <Ahead />
        </Block>
        {/* 7. Результат за месяц */}
        <Block title="Результат за месяц" meta="10.11–09.12 · отклонения и мероприятия">
          <Funnel />
        </Block>
      </div>
    </SumPage>
  );
}
