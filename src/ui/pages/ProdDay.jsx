// «Добыча · Сутки»: баланс потенциал → потери → оперативная → товарная; связь с планом; тренд 30 сут; таблица по ГЗУ.
import { useState } from 'preact/hooks';
import { BAL, LOSS_GROUPS, POT_FACTORS, DAYS30, WELLS, CAT, STATE_LABEL, REPORT_DAY, mln, devOfWell } from '../../data/asset.js';
import { TrendChart, fmt, fmtSigned, withUnit } from '../viz.jsx';
import { Spr } from '../kit.jsx';
import { HBridge, DeltaWaterfall } from './ProdViz.jsx';
import { SPS, gzuName, prodGo, devsOfWells, EmptyFiltered } from './ProdCommon.jsx';

const SHORT = { rep: 'Ремонты', krs: 'КРС и ГТМ', gdis: 'ГДИС', energy: 'Электро­снабжение', avar: 'Аварии и порывы', vnr: 'ВНР', regime: 'Режим и сбор', low: 'Ниже порога' };
const POT_SHORT = { blk3: 'Блок 3', grp: '2 ГРП', base: 'База прочая', vns: 'Ввод из бурения' };
const money = (t) => `${fmt(mln(t), 1)} млн ₸`;
const wellsOfGroup = (gid) => WELLS.filter((x) => CAT[x.cat]?.group === gid);

// Шаги связи с планом: фактор потенциала и потери сверх норматива по группам (тождество 07 §2)
export function gapSteps() {
  const over = LOSS_GROUPS.filter((g) => Math.abs(g.over) > 0.05).sort((a, b) => b.over - a.over);
  return [
    ...POT_FACTORS.map((p) => ({ id: p.id, label: p.label, short: POT_SHORT[p.id], value: p.value, kind: 'step', hint: p.note, money: false })),
    { id: '_pot', label: `Потенциал к плану: ${fmt(BAL.potFact)} − ${fmt(BAL.potPlan)}`, short: 'Потенциал', value: BAL.potDelta, kind: 'sub', money: false },
    ...over.map((g) => ({ id: g.id, label: `${g.label}: ${fmt(g.t, 1)} т при нормативе ${fmt(g.norm)}`, short: SHORT[g.id], value: -g.over, kind: 'step', hint: g.over > 0 ? `сверх норматива · ${g.owner}` : 'ниже норматива' })),
    { id: '_over', label: `Потери сверх норматива: ${fmt(BAL.loss)} − ${fmt(BAL.normLoss)}`, short: 'Сверх норматива', value: -BAL.overNorm, kind: 'sub' },
    { id: '_gap', label: `Недобор к суточному плану за ${REPORT_DAY}`, short: 'Недобор к плану', value: BAL.gap, kind: 'total' },
  ];
}

function Balance() {
  const groups = [...LOSS_GROUPS].sort((a, b) => b.t - a.t);
  const rows = [
    { id: '_pot', kind: 'total', label: 'Потенциал фактический', value: BAL.potFact, cols: ['', ''],
      tip: [['Потенциал плановый', withUnit(fmt(BAL.potPlan), 'т')], ['К плану', withUnit(fmtSigned(BAL.potDelta), 'т')]], delta: 'Техрежим с поправкой на текущее падение' },
    ...groups.map((g) => ({
      id: g.id, kind: 'loss', label: g.label, value: g.t, cols: [fmt(g.norm), <span class={g.over > 0 ? 'pv-over' : 'mu'}>{fmtSigned(g.over, 1)}</span>],
      tip: [['Потери', withUnit(fmt(g.t, 1), 'т')], ['Норматив плана', withUnit(fmt(g.norm), 'т')], ['Сверх норматива', withUnit(fmtSigned(g.over, 1), 'т')], ...(g.over > 0 ? [['В деньгах (сверх)', money(g.over)]] : []), ['Скважин', String(wellsOfGroup(g.id).length)], ['Владелец', g.owner]],
      delta: 'Открыть разбор потерь группы',
    })),
    { id: '_fact', kind: 'total', label: 'Оперативная добыча', value: BAL.fact, cols: ['', ''],
      tip: [['План', withUnit(fmt(BAL.plan), 'т')], ['К плану', withUnit(fmtSigned(BAL.gap), 'т')], ['В деньгах', money(-BAL.gap)], ['Эффективность (факт / потенциал)', `${fmt(BAL.eff, 1)} %`]] },
    { id: '_acc', kind: 'acc', label: 'Расхождение с товарной · качество учёта', value: BAL.fact - BAL.sales, cols: ['', <span class="mu">{fmt(BAL.salesDiff, 1)} %</span>],
      tip: [['Расхождение', withUnit(fmt(BAL.sales - BAL.fact), 'т')], ['Доля', `${fmt(BAL.salesDiff, 1)} %`]], delta: 'Не потеря нефти: погрешность замеров ГЗУ и проб, распределяется на скважины коэффициентом' },
    { id: '_sales', kind: 'total', label: 'Товарная · сдача на ЦППН «Кенбай»', value: BAL.sales, cols: ['', ''], tip: [['Замер СИКН', withUnit(fmt(BAL.sales), 'т')]] },
  ];
  const table = { head: ['Строка баланса', 'т', 'Норматив, т', 'Сверх, т'], rows: rows.map((r) => [r.label, (r.kind === 'loss' || r.kind === 'acc' ? '−' : '') + fmt(r.value, r.kind === 'total' ? 0 : 1), r.kind === 'loss' ? fmt(LOSS_GROUPS.find((g) => g.id === r.id).norm) : '', r.kind === 'loss' ? fmtSigned(LOSS_GROUPS.find((g) => g.id === r.id).over, 1) : ''] ) };
  return (
    <section class="card">
      <div class="bd">
        <HBridge title={`Баланс добычи нефти за ${REPORT_DAY}, т`} meta={`месторождение · потери ${fmt(BAL.loss)} т разложены по группам полностью · расхождение с товарной ${fmt(BAL.salesDiff, 1)} % — качество учёта, не потеря`}
          rows={rows} colsHead={['Норматив', 'Сверх']} planRef={{ value: BAL.plan, label: `План ${fmt(BAL.plan)}` }} max={2700}
          onSelect={(id) => prodGo({ view: 'loss', g: id })} table={table} />
        <Spr><p class="xs mu pv-note">Потенциал — дебит нефти по утверждённому техрежиму (утверждается к 4-му числу) с поправкой на текущее падение; считается по действующему фонду. Товарная — замер СИКН на ЦППН «Кенбай». Демонстрационные данные.</p></Spr>
      </div>
    </section>
  );
}

function PlanLink() {
  return (
    <section class="card">
      <div class="bd">
        <DeltaWaterfall title={`Недобор к суточному плану, т за сутки ${REPORT_DAY}`} meta={`план ${fmt(BAL.plan)} = ${fmt(BAL.potPlan)} − ${fmt(BAL.normLoss)} · факт ${fmt(BAL.fact)} = ${fmt(BAL.potFact)} − ${fmt(BAL.loss)}`}
          steps={gapSteps()} money={money} height={170} />
      </div>
    </section>
  );
}

function Trend() {
  const d = DAYS30;
  const drop = ((d[d.length - 1].pot - d[0].pot) / d[0].pot) * 100;
  const series = [
    { id: 'pot', name: 'Потенциал', color: 'var(--abai-ui-text-2)', data: d.map((p) => ({ x: p.x, y: p.pot })) },
    { id: 'plan', name: 'План', role: 'plan', data: d.map((p) => ({ x: p.x, y: p.plan })) },
    { id: 'fact', name: 'Факт', role: 'fact', slot: 1, data: d.map((p) => ({ x: p.x, y: p.fact })) },
  ];
  return (
    <section class="card">
      <div class="bd">
        <TrendChart title="Потенциал, план, факт · 30 сут, т/сут" meta={`${d[0].label}–${d[d.length - 1].label} · падение потенциала ${fmtSigned(drop, 1)} % за 30 сут · заливка — недобор к плану`}
          series={series} gap unit="т/сут" digits={0} height={170} />
      </div>
    </section>
  );
}

function GzuTable({ f }) {
  const [open, setOpen] = useState(f.gzu ? { [f.gzu]: true } : {});
  const ws = f.wells;
  if (!ws.length) return <section class="card"><div class="bd"><EmptyFiltered /></div></section>;
  const agg = (list) => ({ n: list.length, work: list.filter((x) => ['work', 'warn', 'alarm'].includes(x.st)).length, pot: list.reduce((a, x) => a + x.pot, 0), fact: list.reduce((a, x) => a + x.fact, 0), loss: list.reduce((a, x) => a + x.loss, 0), age: Math.max(0, ...list.map((x) => x.measAge)), old: list.filter((x) => x.measAge > 5).length });
  const sps = SPS.map((s) => {
    const gz = s.gzu.map((g) => { const list = ws.filter((x) => x.gzu === g.id); return { id: g.id, list, ...agg(list), devs: devsOfWells(list.map((x) => x.id)) }; }).filter((g) => g.n).sort((a, b) => b.loss - a.loss);
    return { ...s, gz, ...agg(ws.filter((x) => x.sp === s.id)) };
  }).filter((s) => s.gz.length);
  const nGzu = sps.reduce((a, s) => a + s.gz.length, 0);
  const AgeCell = ({ g }) => (g.age > 5
    ? <a href="#/data" class="pv-age" title={`без замера более 5 сут: ${g.old} скв.`}><i class="st-mark st-mark--attn" /> {g.age}</a>
    : <span class="mu">{g.age}</span>);
  return (
    <section class="card pad0">
      <div class="hd">
        <div class="grow"><h3>Добыча по ГЗУ за {REPORT_DAY}</h3><div class="sub pv-sub">{nGzu} ГЗУ · {sps.length} СП · {ws.length} скв.{f.active ? ' · с учётом фильтра' : ''} · отклонения — открытые по скважинам ГЗУ</div></div>
      </div>
      <div class="bd">
        <table class="tbl pv-gzu">
          <thead><tr><th>ГЗУ</th><th class="r">Скв. в работе / всего</th><th class="r">Потенциал, т/сут</th><th class="r">Факт, т/сут</th><th class="r">Потери, т</th><th>Отклонения</th><th class="r" title="Наибольший возраст замера среди скважин ГЗУ">Замер, сут (макс.)</th></tr></thead>
          <tbody>
            {sps.map((s) => (
              <>
                <tr class="pv-grp"><td>{s.name}</td><td class="r num">{s.work} / {s.n}</td><td class="r num">{fmt(s.pot, 0)}</td><td class="r num">{fmt(s.fact, 0)}</td><td class="r num">{fmt(s.loss, 1)}</td><td /><td /></tr>
                {s.gz.map((g) => (
                  <>
                    <tr class={`click ${open[g.id] ? 'sel' : ''}`} onClick={() => setOpen({ ...open, [g.id]: !open[g.id] })}>
                      <td class="pv-ind"><i class="pv-caret">{open[g.id] ? '▾' : '▸'}</i>{gzuName(g.id)}</td>
                      <td class="r num">{g.work} / {g.n}</td>
                      <td class="r num">{fmt(g.pot, 1)}</td>
                      <td class="r num">{fmt(g.fact, 1)}</td>
                      <td class="r num">{g.loss > 0.05 ? fmt(g.loss, 1) : '—'}</td>
                      <td onClick={(e) => e.stopPropagation()}>{g.devs.length ? <a href={`#/dev?gzu=${g.id}`} title={g.devs.map((d) => d.obj).join('\n')}>{g.devs.length === 1 ? g.devs[0].obj : `${g.devs.length} отклонения`} ›</a> : <span class="mu">—</span>}</td>
                      <td class="r num" onClick={(e) => e.stopPropagation()}><AgeCell g={g} /></td>
                    </tr>
                    {open[g.id] && [...g.list].sort((a, b) => b.loss - a.loss || b.pot - a.pot).map((x) => {
                      const d = devOfWell(x.id);
                      return (
                        <tr class="pv-wrow">
                          <td class="pv-ind2"><a href={`#/well/${x.num}`}>скв. {x.num}</a></td>
                          <td class="xs">{x.st === 'alarm' ? 'ниже техрежима' : STATE_LABEL[x.st]}</td>
                          <td class="r num">{fmt(x.pot, 1)}</td>
                          <td class="r num">{fmt(x.fact, 1)}</td>
                          <td class="r num">{x.loss > 0.05 ? fmt(x.loss, 1) : '—'}</td>
                          <td class="xs">{d ? <a href={`#/dev/${d.id}`}>{d.obj} ›</a> : <span class="mu">{x.cat !== 'none' && CAT[x.cat] ? CAT[x.cat].label : ''}</span>}</td>
                          <td class="r num">{x.measAge > 5 ? <span class="pv-age"><i class="st-mark st-mark--attn" /> {x.measAge}</span> : <span class="mu">{x.measAge}</span>}</td>
                        </tr>
                      );
                    })}
                  </>
                ))}
              </>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function ProdDay({ f }) {
  // При фильтре по СП, ГЗУ или состоянию первой идёт таблица по ГЗУ: баланс и тренд считаются по месторождению
  const table = <GzuTable key={f.gzu || ''} f={f} />;
  return (
    <>
      {f.active && table}
      <Balance />
      <PlanLink />
      <Trend />
      {!f.active && table}
    </>
  );
}
