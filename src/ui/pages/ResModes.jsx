// «Пласт и ППД»: режимы Нагнетательный фонд, Диагностика (уровень 4), Сценарии закачки, Кандидаты в бурение.
import { useState } from 'preact/hooks';
import { go, href } from '../../router.js';
import { st } from '../../state.js';
import { BLK3 } from '../../data/asset.js';
import { AssetMap } from '../AssetMap.jsx';
import { Card, Btn } from '../kit.jsx';
import { Bullet, TrendChart, fmt, fmtSigned, catColor } from '../viz.jsx';
import { INJ_ROWS, INJ_ROW, INJ_COUNT, KNS_ROWS, HALL, hallSlope, DISP, KOLM, SC_WELLS, OPT_VARS, SC_START, scenCalc, LINE_RESERVE, B3_OIL_FACT, B3_BASE_DROP, CRNS, B3_KOLM } from './ResData.jsx';
import { usePressureLayer, DPLegend } from './ResMap.jsx';
import { Mark, WellA, DevLine, Row, Preview, ModelSig, Stepper, XYChart, LoadBar, addVariant, hasVariant, devVariants, u, NB } from './ResKit.jsx';
import { resNav } from './Reservoir.jsx';

const ST_WORD = { work: 'В работе', stop: 'Простой', idle: 'Бездействие' };

// ======================= Нагнетательный фонд =======================
export function InjView({ q }) {
  const sel = INJ_ROW[q.sel] ? q.sel : B3_KOLM.id;
  const rows = INJ_ROWS.filter((r) => (!q.st || r.st === q.st) && (!q.kns || r.kns === q.kns)).sort((a, b) => (a.fact - a.plan) - (b.fact - b.plan));
  const work = INJ_ROWS.filter((r) => r.st === 'work');
  const ratio = work.map((r) => r.fact / r.pwh).sort((a, b) => a - b);
  const kMed = ratio[Math.floor(ratio.length / 2)];
  const stopped = INJ_ROWS.filter((r) => r.st !== 'work').sort((a, b) => (a.st === 'stop' ? 0 : 1) - (b.st === 'stop' ? 0 : 1) || b.plan - a.plan);
  return (
    <>
      <Card title="Закачка по КНС, м³/сут" sub={`источник значения: расходомеры на ${INJ_COUNT.flow} из ${INJ_COUNT.all} нагнетательных, остальные — расчёт по КНС`} pad0>
        <div class="rk-tw">
          <table class="tbl rk-tbl">
            <thead><tr><th>КНС</th><th>ВРП</th><th class="r">Нагнетательных в работе</th><th class="r">План</th><th class="r">Факт</th><th class="rk-bcol">Факт к плану, %</th><th>Загрузка насосов</th><th class="r">Давление нагнетания, МПа</th><th class="r">С расходомером</th></tr></thead>
            <tbody>{KNS_ROWS.map((k) => {
              const pct = (k.fact / k.plan) * 100, lv = pct < 95 ? 'dev' : null;
              return (
                <tr class={`click ${q.kns === k.id ? 'sel' : ''}`} onClick={() => resNav({ kns: q.kns === k.id ? null : k.id })}>
                  <td><b>{k.name}</b></td><td>{k.vrp.join(', ')}</td><td class="r num">{k.work} из {k.n}</td><td class="r num">{fmt(k.plan)}</td><td class="r num">{fmt(k.fact)}</td>
                  <td class="rk-bcol"><Bullet compact value={pct} min={70} max={110} norm={[95, 105]} target={100} level={lv} unit="%" refText="допуск ±5 %" /></td>
                  <td><LoadBar v={k.fact / k.cap} /></td><td class="r num">{fmt(k.p, 1)}</td><td class="r num">{k.flow} из {k.n}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      </Card>
      <div class="rk-grid2">
        <XYChart title="Приёмистость против давления закачки" meta={`${INJ_COUNT.work} скв. в работе · сутки 09.12`} height={260}
          xTitle="давление на устье, МПа" yTitle="приёмистость, м³/сут" xFmt={(v) => fmt(v, 1)} xDom={[7, 14]} yDom={[0, 360]}
          series={[{ id: 'w', name: 'Нагнетательные в работе', color: 'var(--abai-viz-context)', kind: 'dots', r: 3.5,
            pts: work.map((r) => ({ x: r.pwh, y: r.fact, id: r.id, title: `нагн. скв. ${r.num}`, sel: r.id === sel, level: r.kolm ? 'dev' : null,
              tip: [['Приёмистость', u(r.fact, 'м³/сут')], ['Давление закачки', u(r.pwh, 'МПа', 1)], ['План', u(r.plan, 'м³/сут')], ['Блок', `${r.blkName} · ${r.obj}`], ...(r.kolm ? [['Холл', `наклон ×${fmt(KOLM.slope, 1)} с ${KOLM.since}`]] : [])] })) }]}
          refs={[{ x1: 7, y1: 7 * kMed, x2: 14, y2: 14 * kMed, label: 'медиана' }]}
          onPick={(p) => resNav({ sel: p.id })}
          table={{ head: ['Скважина', 'Давление, МПа', 'Приёмистость, м³/сут', 'м³/сут на МПа'], rows: work.map((r) => [r.num, fmt(r.pwh, 1), fmt(r.fact), fmt(r.fact / r.pwh, 1)]) }} />
        <Card title={`Остановленные нагнетательные · ${stopped.length}`} sub={`простой ${INJ_COUNT.stop} · бездействие ${INJ_COUNT.idle}`} pad0>
          <table class="tbl rk-tbl">
            <thead><tr><th>Скважина</th><th>Состояние и причина</th><th class="r">План, м³/сут</th></tr></thead>
            <tbody>{stopped.map((r) => (
              <tr class={`click ${sel === r.id ? 'sel' : ''}`} onClick={() => resNav({ sel: r.id })}>
                <td><WellA num={r.num} /><div class="xs mu">{r.blkName} · {r.obj}</div></td>
                <td><b>{ST_WORD[r.st]}</b>{r.st === 'stop' && r.since ? ` с ${r.since}` : ''}<div class="xs mu">{r.why}</div></td>
                <td class="r num">{r.plan ? fmt(r.plan) : '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </Card>
      </div>
      <Card title={`Нагнетательные скважины · ${rows.length}`} sub="сортировка: наибольшее отставание от плана — сверху" pad0>
        {rows.length ? (
          <div class="rk-tw rk-tw--scroll">
            <table class="tbl rk-tbl">
              <thead><tr><th>Скважина</th><th>Блок · объект</th><th>КНС · ВРП</th><th>Состояние</th><th class="r">План, м³/сут</th><th class="r">Факт, м³/сут</th><th class="r">Факт − план</th><th>Источник значения</th><th class="r">Pзак, МПа</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr class={`click ${sel === r.id ? 'sel' : ''}`} onClick={() => resNav({ sel: r.id })}>
                  <td><WellA num={r.num} />{r.kolm && <Mark level="dev" word={false} />}</td>
                  <td>{r.blkName} · {r.obj}</td><td>{GEO_KNS(r.kns)} · {r.vrp}</td>
                  <td>{r.st === 'work' ? 'в работе' : <span title={r.why}>{ST_WORD[r.st].toLowerCase()}: {r.why.replace(/^бездействие /, '')}</span>}</td>
                  <td class="r num">{fmt(r.plan)}</td><td class="r num">{r.st === 'work' ? fmt(r.fact) : '0'}</td>
                  <td class="r num">{fmtSigned(r.fact - r.plan)}</td><td class="xs">{r.src}</td><td class="r num">{r.pwh != null ? fmt(r.pwh, 1) : '—'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <div class="abai-empty-state">По выбранным условиям ничего нет<button type="button" class="abai-button abai-button--small" onClick={() => resNav({ st: null, kns: null })}>Сбросить фильтры</button></div>}
      </Card>
    </>
  );
}
const GEO_KNS = (id) => KNS_ROWS.find((k) => k.id === id)?.name || '—';

export function InjPreview({ id }) {
  const r = INJ_ROW[id];
  if (!r) return null;
  const pct = r.plan ? (r.fact / r.plan) * 100 : null;
  return (
    <Preview title={`Нагн. скв. ${r.num}`} tag={r.kolm ? <Mark level="dev" word="Отклонение" /> : r.st !== 'work' ? <span class="abai-tag abai-tag--outline">{ST_WORD[r.st]}</span> : null}
      sub={`${r.blkName} · объект ${r.obj} · ${GEO_KNS(r.kns)} → ${r.vrp}`}
      actions={<>
        <Btn kind="primary" size="sm" href={href('/well/' + r.num)}>Карточка скважины</Btn>
        {r.kolm && <Btn size="sm" onClick={() => resNav({ view: 'diag', sel: null })}>График Холла</Btn>}
        {r.b3 && <Btn size="sm" onClick={() => resNav({ view: 'scen', sel: null })}>Сценарии закачки</Btn>}
      </>}>
      {r.st !== 'work' && <Row l="Причина">{r.why}{r.since && r.st === 'stop' ? ` · с ${r.since}` : ''}</Row>}
      <Row l="Закачка, факт к плану">{pct != null ? <Bullet value={pct} min={0} max={130} norm={[95, 105]} target={100} level={pct < 95 ? 'dev' : null} unit="%" refText={`${fmt(r.fact)} из ${fmt(r.plan)} м³/сут`} /> : 'план не задан (бездействие)'}</Row>
      <Row l="Источник значения">{r.src}</Row>
      {r.pwh != null && <Row l="Давление на устье">{u(r.pwh, 'МПа', 1)}</Row>}
      {r.kolm && <p class="rk-note">Приёмистость {KOLM.qWas} → {r.fact} м³/сут при росте давления закачки {fmt(KOLM.pWas, 1)} → {fmt(KOLM.pNow, 1)} МПа с {KOLM.since}; наклон Холла ×{fmt(KOLM.slope, 1)}: кольматация ПЗП, нужна ОПЗ до увеличения закачки.</p>}
      {r.cell && <Row l="Ячейка">{INJ_CELL_TXT[r.cell]}</Row>}
      {r.b3 && <DevLine id="d-blk3" />}
    </Preview>
  );
}
const INJ_CELL_TXT = { c1: 'недокомпенсация отбора, компенсация 72 %', c2: 'перекомпенсация, прорыв воды к добывающей', c3: 'простой, компенсация ячейки 0 %' };

// ======================= Диагностика (уровень 4) =======================
export function DiagView() {
  const k = HALL.find((h) => h.kolm);
  const s0 = hallSlope(k, 1, 7), s1 = hallSlope(k, 11, 11);
  const aug = k.pts[7];
  const tail = k.pts[11];
  const extH = aug.H + ((tail.W - aug.W) * 1000) * s0;
  const ser = HALL.map((h) => ({
    id: h.id, name: `нагн. скв. ${h.num}`, color: h.kolm ? catColor(1) : 'var(--abai-viz-context)', width: h.kolm ? 2 : 1.5, markers: h.kolm,
    endLabel: h.kolm ? `${h.num} · ×${fmt(s1 / s0, 1)}` : h.num,
    pts: h.pts.map((p) => ({ x: p.W, y: p.H, title: `скв. ${h.num} · ${p.m} 2026`, tip: [['Накопленная закачка', u(p.W, 'тыс. м³', 1)], ['Σ p·Δt', u(p.H, 'МПа·сут')], ['Приёмистость', u(p.q, 'м³/сут')], ['Давление на устье', u(p.p, 'МПа', 1)]] })),
  }));
  const dp = DISP.pts;
  const trend = (x) => DISP.a + DISP.b * Math.log(x);
  return (
    <>
      <Card title="Блок 3 · Ю-II · диагностика нагнетательных и вытеснения" sub="уровень анализа · расчёт по суточной закачке, давлению на устье и замерам ГЗУ · 10.12">
        <XYChart title="График Холла: Σ p·Δt против накопленной закачки" meta="с 01.01.2026 · помесячно" height={280}
          xTitle="накопленная закачка, тыс. м³" yTitle="Σ p·Δt, МПа·сут" xFmt={(v) => fmt(v, 0)} series={ser}
          refs={[{ x1: aug.W, y1: aug.H, x2: tail.W, y2: extH, label: 'наклон до 01.09' }]}
          vlines={[{ x: aug.W, label: `01.09 · скв. ${k.num}` }]} />
        <table class="tbl rk-tbl" style={{ marginTop: 10 }}>
          <thead><tr><th>Скважина</th><th class="r">Наклон янв–авг</th><th class="r">Наклон дек</th><th class="r">Изменение</th><th>Вывод</th></tr></thead>
          <tbody>{HALL.map((h) => { const a = hallSlope(h, 1, 7), b = hallSlope(h, 11, 11), ch = b / a; return (
            <tr><td><WellA num={h.num} /></td><td class="r num">{fmt(a * 1000, 0)}</td><td class="r num">{fmt(b * 1000, 0)}</td><td class="r num">×{fmt(ch, 1)}</td>
              <td>{ch > 1.3 ? <><Mark level="dev" word={false} /> рост сопротивления: кольматация ПЗП → ОПЗ</> : 'стабильно'}</td></tr>
          ); })}</tbody>
        </table>
        <div class="xs mu" style={{ marginTop: 4 }}>Наклон — Σ p·Δt на 1 000 м³ закачки, МПа·сут.</div>
      </Card>
      <Card title="Характеристика вытеснения блока 3" sub="метод Сазонова: Qн = a + b·ln Qж · тренд по 2025 году">
        <XYChart title="Накопленная нефть против накопленной жидкости" meta="01.2025–12.2026 · помесячно" height={240} xLog xTicks={[2.1, 2.2, 2.3, 2.4, 2.5]}
          xTitle="накопленная жидкость, млн м³ (лог. шкала)" yTitle="накопленная нефть, тыс. т" xFmt={(v) => fmt(v, 1)}
          series={[
            { id: 'h', name: '01.2025–08.2026', color: 'var(--abai-viz-context)', kind: 'dots', r: 3, pts: dp.filter((p) => !p.recent).map((p) => ({ x: p.Ql, y: p.Qo, title: p.label, tip: [['Qж накопл.', u(p.Ql, 'млн м³', 3)], ['Qн накопл.', u(p.Qo, 'тыс. т', 1)]] })) },
            { id: 'r', name: '09–12.2026', color: catColor(1), kind: 'dots', pts: dp.filter((p) => p.recent).map((p) => ({ x: p.Ql, y: p.Qo, title: p.label, tip: [['Qж накопл.', u(p.Ql, 'млн м³', 3)], ['Qн накопл.', u(p.Qo, 'тыс. т', 1)], ['От тренда', `${fmtSigned(((p.Qo - trend(p.Ql)) / p.Qo) * 100, 2)} %`]] })) },
          ]}
          refs={[{ x1: dp[0].Ql, y1: trend(dp[0].Ql), x2: dp[dp.length - 1].Ql, y2: trend(dp[dp.length - 1].Ql), label: 'тренд' }]} />
        <p class="rk-note">Точки сентября–декабря на линии тренда (отклонение не более {fmt(DISP.dev, 1)} %): обводнение не ускорилось, снижение добычи блока связано с падением пластового давления.</p>
      </Card>
      <DevLine id="d-blk3" />
    </>
  );
}

// ======================= Сценарии закачки =======================
const CUSTOM0 = { ...SC_START, q4: 150 }; // оптимум + ОПЗ нагн. скв. с кольматацией (по графику Холла)
const sameQ = (a, b) => SC_WELLS.every((w) => a[w.key] === b[w.key]);
function varTitle(q, c) {
  const p = [];
  if (c.krs) p.push(`КРС ${SC_WELLS[2].num}`);
  if (c.opz) p.push(`ОПЗ ${SC_WELLS[3].num}`);
  if (q.q1 !== SC_WELLS[0].now || q.q2 !== SC_WELLS[1].now) p.push('перераспределение');
  const t = p.join(', ');
  return t ? t[0].toUpperCase() + t.slice(1) : 'Без изменений';
}
const whatOf = (q) => SC_WELLS.filter((w) => q[w.key] !== w.now).map((w) => `${w.num}: ${w.now} → ${q[w.key]}`).join('; ');

export function ScenView() {
  const [cq, setCq] = useState(CUSTOM0);
  const [sel, setSel] = useState('opt2');
  st.value; // перерисовка после добавления варианта
  const rows = [...OPT_VARS.map((v) => ({ ...v, c: scenCalc(v.q) })), { id: 'custom', title: 'Свой вариант', q: cq, c: scenCalc(cq), custom: true }];
  const cur = rows.find((r) => r.id === sel) || rows[1];
  const cc = scenCalc(cq);
  const dupOpt = OPT_VARS.find((v) => sameQ(v.q, cq));
  const vid = `res-${SC_WELLS.map((w) => cq[w.key]).join('-')}`;
  const added = hasVariant('d-blk3', vid);
  const mine = devVariants('d-blk3').filter((x) => String(x.id).startsWith('res-'));
  const add = () => {
    const title = `${varTitle(cq, cc)} · закачка ${fmt(cc.Q)} м³/сут`;
    addVariant('d-blk3', {
      id: vid, title, effect: +cc.eff.toFixed(1), effectRange: [+cc.lo.toFixed(1), +cc.hi.toFixed(1)], lo: +cc.lo.toFixed(1), hi: +cc.hi.toFixed(1),
      cost: +cc.cost.toFixed(1), days: cc.days, risk: cc.issues.length ? cc.issues.join('; ') : 'прорыв воды по пропластку в ячейке 2231 · контроль компенсации',
      by: 'Модель отклика ячеек блока 3 (по вариантам Optimize) · расчёт 10.12', feasible: cc.feasible,
      feas: cc.krs ? 'бригада КРС-4 (резерв)' + (cc.opz ? ' · ОПЗ силами КРС' : '') : 'режимные наряды НГДУ',
      what: `${whatOf(cq)} м³/сут; компенсация ${fmt(cc.comp)} %`, from: 'Пласт и ППД · сценарии закачки', approval: true, who: 'Департаменты ЭМГ',
    });
  };
  // Прогноз нефти блока 3: факт сен–дек 2026, затем 2027
  const M = ['сен', 'окт', 'ноя', 'дек', 'янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const base = (i) => (i < 3 ? null : B3_OIL_FACT[3] - B3_BASE_DROP * (i - 3));
  const ramp = (i) => Math.min(1, Math.max(0, (i - 3) / 3));
  const x = M.map((m, i) => `${m} ${i < 4 ? '2026' : '2027'}`);
  const series = [
    { id: 'f', name: 'Факт', role: 'fact', color: 'var(--abai-ui-text-1)', data: x.map((xx, i) => ({ x: xx, y: i < 4 ? B3_OIL_FACT[i] : null })) },
    { id: 'b', name: 'Текущий режим', role: 'potential', data: x.map((xx, i) => ({ x: xx, y: base(i) })) },
    { id: 'v', name: cur.custom ? 'Свой вариант' : `Вариант ${cur.n}`, role: 'forecast', slot: 1, data: x.map((xx, i) => ({ x: xx, y: i < 3 ? null : base(i) + cur.c.eff * ramp(i) })), band: x.map((xx, i) => (i < 3 ? null : [base(i) + cur.c.lo * ramp(i), base(i) + cur.c.hi * ramp(i)])) },
  ];
  return (
    <>
      <Card title="Блок 3 · Ю-II: варианты закачки" sub={`сейчас: закачка ${fmt(BLK3.injNow)} м³/сут против ${fmt(BLK3.injBefore)} до снижения · компенсация ${BLK3.compCur} % при цели ${BLK3.compTarget[0]}–${BLK3.compTarget[1]} % · Pпл ${fmt(BLK3.pRes, 1)} при целевом ${fmt(BLK3.pTarget, 1)} МПа`} pad0>
        <div class="rk-tw">
          <table class="tbl rk-tbl rk-vt">
            <thead><tr><th>Вариант</th><th class="r">Закачка, м³/сут</th><th class="rk-bcol">Компенсация, %</th><th class="r">Эффект через {BLK3.effect.after}, т/сут</th><th class="r">Pпл через 12 мес, МПа</th><th class="r">Затраты, млн ₸</th><th class="r">Срок, сут</th><th>Ограничения и риск</th><th>Отклонение</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr class={`click ${sel === r.id ? 'sel' : ''}`} onClick={() => setSel(r.id)}>
                <td><b>{r.custom ? 'Свой вариант' : `${r.n}. ${r.title}`}</b>{r.rec && <span class="abai-tag abai-tag--outline rk-opt">оптимум</span>}
                  <div class="xs mu">{r.custom ? `${varTitle(r.q, r.c)} · модель отклика ячеек` : r.by}</div></td>
                <td class="r num">{fmt(BLK3.injNow)} → <b>{fmt(r.c.Q)}</b></td>
                <td class="rk-bcol"><Bullet compact value={r.c.comp} min={60} max={140} norm={BLK3.compTarget} target={(BLK3.compTarget[0] + BLK3.compTarget[1]) / 2} level={r.c.comp < BLK3.compTarget[0] - 0.5 || r.c.comp > BLK3.compTarget[1] + 0.5 ? 'dev' : null} unit="%" refText={`цель ${BLK3.compTarget[0]}–${BLK3.compTarget[1]} %`} /></td>
                <td class="r num"><b>{fmtSigned(r.c.eff, 1)}</b><div class="xs mu">{fmt(r.c.lo, 1)}–{fmt(r.c.hi, 1)}</div></td>
                <td class="r num">{fmt(r.c.p12, 1)}</td>
                <td class="r num">{fmt(r.c.cost, 1)}</td>
                <td class="r num">{r.c.days}</td>
                <td class="xs">{r.c.issues.length ? <span class="rk-warn"><Mark level="dev" word={false} />{r.c.issues.join('; ')}</span> : r.c.notes.join('; ') || '—'}</td>
                <td onClick={(e) => e.stopPropagation()}>{r.custom
                  ? (added ? <span class="xs">добавлен · <a class="rk-link" href={href('/dev/d-blk3')}>открыть</a></span>
                    : dupOpt ? <span class="xs mu">совпадает с вариантом {dupOpt.n}</span>
                      : <Btn kind="primary" size="sm" disabled={!cc.feasible} onClick={add} title={cc.feasible ? '' : 'Нарушены ограничения'}>Добавить вариант в отклонение</Btn>)
                  : <span class="xs mu">в отклонении · расчёт 09.12</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
      <div class="rk-grid2 rk-grid2--wide">
        <Card title="Свой вариант: закачка по нагнетательным, м³/сут" sub={`запас водовода КНС-1 → ВРП-3: ${LINE_RESERVE} м³/сут сверх текущей закачки`}>
          <div class="rk-cons">
            {SC_WELLS.map((w) => (
              <div class="rk-cons__r">
                <div><WellA num={w.num}>нагн. скв. {w.num}</WellA><div class="xs mu">{w.note} · сейчас {w.now} · оптимум {w.opt}</div></div>
                <Stepper value={cq[w.key]} onChange={(v) => { setCq({ ...cq, [w.key]: v }); setSel('custom'); }} step={5} max={300} label={`Закачка нагн. скв. ${w.num}`} />
              </div>
            ))}
          </div>
          <div class="rk-cons__sum">
            <span>Закачка <b class="num">{fmt(cc.Q)}</b>{NB}м³/сут</span><span>компенсация <b class="num">{fmt(cc.comp)}</b>{NB}%</span><span>эффект <b class="num">{fmtSigned(cc.eff, 1)}</b>{NB}т/сут ({fmt(cc.lo, 1)}–{fmt(cc.hi, 1)})</span>
          </div>
          {cc.issues.length > 0 && <div class="rk-warn" style={{ marginTop: 6 }}><Mark level="dev" word="Нарушены ограничения:" /> {cc.issues.join('; ')}</div>}
          <div class="row" style={{ gap: 8, marginTop: 10 }}>
            <Btn size="sm" onClick={() => { setCq({ ...SC_START }); setSel('custom'); }}>Взять оптимум</Btn>
            <Btn size="sm" onClick={() => { setCq(Object.fromEntries(SC_WELLS.map((w) => [w.key, w.now]))); setSel('custom'); }}>Текущий режим</Btn>
          </div>
          <ModelSig>Модель отклика ячеек блока 3 · аппроксимация трёх вариантов Optimize · расчёт 10.12</ModelSig>
        </Card>
        <TrendChart title={`Добыча нефти блока 3, т/сут · ${cur.custom ? 'свой вариант' : 'вариант ' + cur.n}`} meta={cur.custom ? 'модель отклика ячеек · 10.12' : cur.by} series={series} today={3} unit="т/сут" digits={1} height={220} tableHead="Месяц" />
      </div>
      <Card title="Проверка эффекта и отклонение">
        <Row l="Ожидаемый эффект оптимума">{fmtSigned(BLK3.effect.p50, 0)} т/сут через {BLK3.effect.after} (диапазон {BLK3.effect.lo}–{BLK3.effect.hi})</Row>
        <Row l="Проверка эффекта">через {BLK3.effect.checks.join(', ')} сут по ячейке против базового падения</Row>
        {mine.length > 0 && <Row l="Добавлено с этого экрана">{mine.map((m) => m.title).join('; ')}</Row>}
        <ModelSig>{BLK3.effect.model}</ModelSig>
        <DevLine id="d-blk3" />
      </Card>
    </>
  );
}

// ======================= Кандидаты в бурение (ЦРНС 2.0) =======================
export function DrillView({ sel, obj }) {
  const s = sel || 'crns1';
  const under = usePressureLayer({ obj: 'all', showMeas: false, points: CRNS.pts, selPoint: s, onPoint: (id) => resNav({ sel: id }) });
  const t = CRNS.total;
  return (
    <>
      <Card title="Точки бурения на карте Pпл" sub={`${CRNS.pts.filter((p) => p.pick).length} точки отобраны из ${CRNS.pts.length} · прирост P50 ${fmt(t.p50)} т/сут (${t.lo}–${t.hi}) · ${t.when}`}>
        <AssetMap under={under} show={{ inj: true }} height={400} title="Кандидаты в бурение ЦРНС" />
        <DPLegend meas={false} extra={<><span><i class="rm-k rm-k--pick" />отобранная точка</span><span><i class="rm-k rm-k--cand" />рассмотренная точка</span></>} />
      </Card>
      <Card title="Точки ЦРНС" pad0 right={<Btn size="sm" href={href('/planning?view=gtm')}>Программа ГТМ и бурения →</Btn>}>
        <table class="tbl rk-tbl">
          <thead><tr><th>Точка</th><th>Блок · объект</th><th class="r">Pпл, МПа</th><th class="r">Рейтинг ЦРНС</th><th class="r">Прирост P50, т/сут</th><th class="r">Диапазон</th><th>Статус</th></tr></thead>
          <tbody>{CRNS.pts.map((p) => (
            <tr class={`click ${s === p.id ? 'sel' : ''}`} onClick={() => resNav({ sel: p.id })}>
              <td><b>Точка {p.n}</b></td><td>{p.blk} · {p.obj}</td><td class="r num">{fmt(p.P, 1)}</td><td class="r num">{fmt(p.r, 2)}</td>
              <td class="r num">{p.pick ? <b>{fmt(p.p50, 1)}</b> : fmt(p.p50, 1)}</td><td class="r num">{p.pick ? `${fmt(p.lo, 1)}–${fmt(p.hi, 1)}` : '—'}</td>
              <td>{p.pick ? `Оценка · программа бурения ${t.when}` : <span class="mu">ниже порога отбора</span>}</td>
            </tr>
          ))}</tbody>
        </table>
        <div style={{ padding: '8px 14px' }}><ModelSig>{CRNS.src}</ModelSig></div>
      </Card>
    </>
  );
}
export function DrillPreview({ id }) {
  const p = CRNS.pts.find((x) => x.id === id) || CRNS.pts[0];
  return (
    <Preview title={`Точка ${p.n}`} tag={p.pick ? <span class="abai-tag abai-tag--outline">Оценка</span> : null} sub={`${p.blk} · объект ${p.obj}`}
      actions={<>
        <Btn kind="primary" size="sm" href={href('/planning?view=gtm')}>В программе ГТМ</Btn>
        <Btn size="sm" icon="map" onClick={() => go('/field')}>Показать в 3D</Btn>
      </>}>
      <Row l="Рейтинг ЦРНС">{fmt(p.r, 2)}</Row>
      <Row l="Pпл в точке">{u(p.P, 'МПа', 1)} <span class="mu">· расчёт ГДМ</span></Row>
      <Row l="Прирост P50">{u(p.p50, 'т/сут', 1)}{p.pick && <span class="mu"> · {fmt(p.lo, 1)}–{fmt(p.hi, 1)}</span>}</Row>
      <Row l="Статус">{p.pick ? `в оценке, программа бурения ${CRNS.when}` : 'ниже порога отбора'}</Row>
      <ModelSig>{CRNS.src}</ModelSig>
    </Preview>
  );
}
