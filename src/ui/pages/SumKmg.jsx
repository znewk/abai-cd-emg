// КМГ / Председатель Правления — «Добыча и потери ДЗО» (06a §3.2, 06b §4.4, 07 §5, §9). Только чтение.
import { st } from '../../state.js';
import { go, href } from '../../router.js';
import { BAL, MONTH, YEAR, QUEUE, QUEUE_SUM, INFRA, PLAN27, MODELS, KMG_THRESHOLD, mln, REPORT_DAY, DATA_AT } from '../../data/asset.js';
import { Bullet, fmt, fmtSigned } from '../viz.jsx';
import { openDevs, byExpected, DevTable } from '../dev/devkit.jsx';
import { SumPage, StatusItem, Block, AllLink, GapWaterfall, Funnel, NB } from './SumKit.jsx';

// В asset.js: МРП механизированного фонда ЭМГ и цель года
const MRP = { fact: 412, target: 430 };
const KMG_EXP = KMG_THRESHOLD * 30; // ожидаемые потери, т: порог 12,6 т/сут × 30 сут = 378 т

const pct = (a, b) => ((a - b) / b) * 100;

export function SumKmg() {
  const s = st.value;
  const big = openDevs(s).filter((d) => d.kind !== 'data' && ((d.rate || 0) >= KMG_THRESHOLD || (d.exp || 0) >= KMG_EXP)).sort(byExpected);
  const effPlan = (BAL.plan / BAL.potPlan) * 100;
  const lossPct = (BAL.loss / BAL.potFact) * 100;
  const waitDays = QUEUE.reduce((a, q) => a + q.waitD, 0);
  const mGap = MONTH.factToDate - MONTH.planToDate, yGap = YEAR.factToDate - YEAR.planToDate;
  return (
    <SumPage cls="sum-kmg" title="Добыча и потери ДЗО" sub={`декабрь 2026 · данные на ${DATA_AT}`} status={<StatusItem label="Режим" n="только чтение" />}>
      {/* 1. ДЗО: месяц и год */}
      <Block title="Выполнение плана добычи нефти" meta="т">
        <table class="tbl sum-tbl sum-dzo-t">
          <thead>
            <tr>
              <th>ДЗО</th>
              <th class="r">Месяц: факт / план к 09.12</th>
              <th>Прогноз месяца к плану {fmt(MONTH.plan)}</th>
              <th class="r">Год: факт / план к 09.12</th>
              <th class="r">Прогноз года к плану {fmt(YEAR.plan)}</th>
              <th class="r">Потери к потенциалу · {REPORT_DAY}</th>
              <th class="r">Недобор к суточному плану · {REPORT_DAY}</th>
            </tr>
          </thead>
          <tbody>
            <tr class="click" onClick={() => go('/prod')}>
              <td><b>АО «Эмбамунайгаз»</b><div class="mu xs">пилот: В. Молдабек</div></td>
              <td class="r num">{fmt(MONTH.factToDate)} / {fmt(MONTH.planToDate)}<div class="xs sum-neg">{fmtSigned(mGap)}{NB}т ({fmtSigned(pct(MONTH.factToDate, MONTH.planToDate), 1)} %)</div></td>
              <td style={{ minWidth: 240 }}>
                <Bullet value={(MONTH.forecast / MONTH.plan) * 100} min={95} max={101} target={100} unit="%" digits={1} level="dev" refText={`${fmt(MONTH.forecast)} т · ${fmtSigned(MONTH.gap)} т`} compact />
                <div class="xs mu">{fmt(MONTH.forecast)}{NB}т · <span class="sum-neg">{fmtSigned(MONTH.gap)}{NB}т, {fmtSigned(-mln(-MONTH.gap))}{NB}млн ₸</span> · требуется {fmt(MONTH.need)}{NB}т/сут</div>
              </td>
              <td class="r num">{fmt(YEAR.factToDate)} / {fmt(YEAR.planToDate)}<div class="xs sum-neg">{fmtSigned(yGap)}{NB}т ({fmtSigned(pct(YEAR.factToDate, YEAR.planToDate), 1)} %)</div></td>
              <td class="r num">{fmt(YEAR.forecast)}<div class="xs sum-neg">{fmtSigned(YEAR.gap)}{NB}т ({fmtSigned(pct(YEAR.forecast, YEAR.plan), 1)} %)</div></td>
              <td class="r num">{fmt(BAL.loss)}{NB}т<div class="xs mu">{fmt(lossPct, 1)} % потенциала {fmt(BAL.potFact)}</div></td>
              <td class="r num"><span class="sum-neg">{fmtSigned(BAL.gap)}{NB}т</span><div class="xs mu">{fmtSigned(-mln(-BAL.gap), 1)}{NB}млн ₸</div></td>
            </tr>
            <tr class="sum-off"><td colspan={7}>Остальные ДЗО КМГ — не подключены к цифровому двойнику</td></tr>
          </tbody>
        </table>
      </Block>

      {/* 2. Результат управления потерями */}
      <Block title="Результат управления потерями" meta="ЭМГ · 10.11–09.12">
        <Funnel compact />
      </Block>

      <div class="sum-row sum-row--k">
        {/* 3. Водопад факторов */}
        <Block>
          <GapWaterfall title="Факторы отклонения от суточного плана, т" meta={`сутки ${REPORT_DAY} · план ${fmt(BAL.plan)} → факт ${fmt(BAL.fact)}`} height={170} />
        </Block>
        {/* 4. Крупные отклонения */}
        <Block title="Крупные отклонения" meta={`темп от ${fmt(KMG_THRESHOLD, 1)} т/сут или ожидаемые потери от ${fmt(KMG_EXP)} т`} foot={<AllLink to="/dev" label="Все отклонения" />}>
          <div class="sum-q">
            <DevTable rows={big} limit={6} cols={['obj', 'rate', 'exp', 'money', 'stage', 'owner', 'due']} empty="Отклонений выше порога КМГ нет. Проверка правил на 08:38." />
          </div>
        </Block>
      </div>

      <div class="sum-row sum-row--2">
        {/* 5. Эффективность */}
        <Block title="Эффективность" meta={`сутки ${REPORT_DAY} и год`}>
          <div class="sum-eff">
            <span class="sum-eff__l">Эффективность добычи, факт / потенциал</span>
            <Bullet value={BAL.eff} min={85} max={100} target={effPlan} unit="%" digits={1} level="dev" refText={`плановая ${fmt(effPlan, 1)} % (план / потенциал плана)`} />
            <span class="sum-eff__l">Удельный расход электроэнергии, кВт·ч/т жидкости</span>
            <Bullet value={INFRA.energy.kwhPerTLiquid} min={9} max={13} norm={[9, INFRA.energy.kwhNorm]} unit="кВт·ч/т" digits={1} level="dev" refText={`норма до ${fmt(INFRA.energy.kwhNorm, 1)} · выше нормы`} />
            <span class="sum-eff__l">МРП механизированного фонда, сут</span>
            <Bullet value={MRP.fact} min={300} max={460} target={MRP.target} unit="сут" refText={`цель ${MRP.target} сут`} />
            <span class="sum-eff__l">Ожидание ремонта</span>
            <span class="sum-eff__v"><b class="num">{QUEUE.length} скв.</b> · {fmt(waitDays, 1)} скв·сут · темп потерь {fmt(QUEUE_SUM.rate, 1)} т/сут · <a class="sum-link" href={href('/dev/d-queue')}>очередь ремонтов →</a></span>
          </div>
        </Block>
        <Block title="План и модели">
          <ul class="sum-facts sum-lines">
            <li>
              <b>БП 2027 от потенциала:</b> среднесуточный уровень <b class="num">{fmt(PLAN27.avg.level)}{NB}т/сут</b> при ожидании КМГ {fmt(PLAN27.target)}{NB}т/сут · разрыв <b class="num sum-neg">{fmtSigned(PLAN27.gap)}{NB}т/сут</b> · база {fmt(PLAN27.avg.base)}, переходящие ГТМ +{fmt(PLAN27.avg.carry)}, программа ГТМ +{fmt(PLAN27.avg.gtm)}, ввод скважин +{fmt(PLAN27.avg.vns)}, нормативные потери −{fmt(PLAN27.avg.norm)} · расчёт по кривым падения · <a class="sum-link" href={href('/planning?view=bp')}>Планирование →</a>
            </li>
            <li><b>Модели:</b> {MODELS.line} · <a class="sum-link" href={href('/ai')}>ИИ в процессах →</a></li>
          </ul>
        </Block>
      </div>
    </SumPage>
  );
}
