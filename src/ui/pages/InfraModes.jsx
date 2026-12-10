// «Наземная инфраструктура»: режимы Трубопроводы, Энергетика, Расчёт нефтесбора.
import { useState } from 'preact/hooks';
import { href } from '../../router.js';
import { st } from '../../state.js';
import { INFRA } from '../../data/asset.js';
import { Card, Btn, Spr } from '../kit.jsx';
import { Bullet, TrendChart, fmt, fmtSigned } from '../viz.jsx';
import { PIPES, PIPE_TOTAL, FEEDERS, FEEDER_BY, F12_OUT, F7_AHEAD, KWH_INJ_NORM, FEEDERS_TOTAL, GZU7, NEIGHBOR, GZU_COST, WASH, SCRAPE, G7_TREND, moveCalc } from './InfraData.jsx';
import { Mark, WellA, DevA, DevLine, Row, Preview, ModelSig, Stepper, addVariant, hasVariant, devVariants, u } from './ResKit.jsx';
import { infNav } from './Infra.jsx';

const MODEL = 'Расчёт модели нефтесбора · демонстрационный';

// ---------- Трубопроводы ----------
export function PipesView() {
  const rows = [...PIPES].sort((a, b) => b.rate - a.rate);
  const max = Math.max(...rows.map((r) => r.rate)) * 1.15;
  const repl = PIPES.reduce((a, p) => a + p.repl, 0);
  return (
    <>
      <Card title="Порывы за 12 мес по участкам" sub={`${PIPE_TOTAL.n} порывов на ${fmt(PIPE_TOTAL.km)} км · в среднем ${fmt(PIPE_TOTAL.rate, 3)} на км · нефтесбор ${fmt(INFRA.oilLines)} линий, водоводы ${fmt(INFRA.waterLines)}`} pad0>
        <div class="rk-tw">
          <table class="tbl rk-tbl">
            <thead><tr><th>Участок</th><th>Назначение</th><th class="r">Порывов</th><th class="r">Длина, км</th><th class="rk-bcol">Порывов на км</th><th class="r">Замена, км</th><th>Срок замены</th><th>Состояние</th></tr></thead>
            <tbody>{rows.map((p) => (
              <tr>
                <td><b>{p.area}</b></td>
                <td>{p.water ? 'ППД' : 'нефтесбор'}</td>
                <td class="r num">{p.n}</td>
                <td class="r num">{fmt(p.km)}</td>
                <td class="rk-bcol"><Bullet compact value={p.rate} min={0} max={max} norm={[0, PIPE_TOTAL.rate * 1.5]} target={PIPE_TOTAL.rate} level={p.level} digits={3} refText={`${fmt(p.rate, 3)} на км · среднее ${fmt(PIPE_TOTAL.rate, 3)}`} /></td>
                <td class="r num">{p.repl ? fmt(p.repl, 1) : '—'}</td>
                <td class="xs">{p.when}</td>
                <td>{p.level ? <Mark level={p.level} word="частота выше средней в 1,5 раза" /> : ''}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div class="is-leg" style={{ padding: '8px 12px' }}>
          <span><i class="l" />серая зона — до 1,5 средней частоты, риска — среднее по месторождению</span>
          <span>План замены: {fmt(repl, 1)} км в 2027–2028</span>
        </div>
      </Card>
      <Spr>
        <Card title="Справка: прогноз PIPE">
          <p class="small mu">Прогноз остаточного ресурса трубопроводов (PIPE) по утонению стенки и истории порывов — функция на стенде; в планировании замены не используется, план замены — по фактической частоте порывов.</p>
        </Card>
      </Spr>
    </>
  );
}

// ---------- Энергетика ----------
export function EnergyView({ sel }) {
  const E = INFRA.energy;
  return (
    <>
      <Card title={`Фидеры 6 кВ · отключения`} sub={`показаны ${FEEDERS.length} из ${FEEDERS_TOTAL} фидеров с отключениями за год · отклонение — 3 и более отключений за 30 сут`} pad0>
        <div class="rk-tw">
          <table class="tbl rk-tbl">
            <thead><tr><th>Фидер</th><th class="r">Скважин</th><th class="r">Отключений за 30 сут</th><th class="r">за 365 сут</th><th class="r">Остановлено сейчас</th><th class="r">Потери за 30 сут, т</th><th>Плановые работы</th><th>Состояние</th></tr></thead>
            <tbody>{FEEDERS.map((f) => (
              <tr class={`click ${sel === f.id ? 'sel' : ''}`} onClick={() => infNav({ sel: f.id })}>
                <td><b>{f.name}</b></td>
                <td class="r num">{f.wells}</td>
                <td class="r num">{f.level ? <b>{f.out30}</b> : f.out30}</td>
                <td class="r num">{f.out365}</td>
                <td class="r num">{f.stopped != null ? f.stopped : '—'}</td>
                <td class="r num">{f.loss30 ? fmt(f.loss30) : '—'}</td>
                <td class="xs">{f.planned ? `отключение ${f.planned}` : '—'}</td>
                <td>{f.dev ? <span class="rk-mark"><Mark level="dev" word={false} /><DevA id={f.dev}>Отклонение</DevA></span> : ''}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
      <Card title="Удельный расход электроэнергии" sub="сутки 09.12 · норма — серая зона, риска — норма">
        <Row l="Добыча, кВт·ч на т жидкости">
          <Bullet value={E.kwhPerTLiquid} min={8} max={14} norm={[8, E.kwhNorm]} target={E.kwhNorm} level={E.kwhPerTLiquid > E.kwhNorm ? 'dev' : null} digits={1} refText={`${fmt(E.kwhPerTLiquid, 1)} при норме ${fmt(E.kwhNorm, 1)}`} />
          {E.kwhPerTLiquid > E.kwhNorm && <Mark level="dev" word={`выше нормы на ${fmt(((E.kwhPerTLiquid / E.kwhNorm) - 1) * 100)} %`} />}
        </Row>
        <Row l="Закачка, кВт·ч на м³">
          <Bullet value={E.kwhPerM3Inj} min={4} max={9} norm={[4, KWH_INJ_NORM]} target={KWH_INJ_NORM} level={E.kwhPerM3Inj > KWH_INJ_NORM ? 'dev' : null} digits={1} refText={`${fmt(E.kwhPerM3Inj, 1)} при норме ${fmt(KWH_INJ_NORM, 1)}`} />
        </Row>
      </Card>
    </>
  );
}

export function FeederPreview({ id }) {
  const f = FEEDER_BY[id] || FEEDER_BY.f12;
  return (
    <Preview title={f.name} tag={f.level ? <Mark level="dev" word="Отклонение" /> : null} sub={`фидер 6 кВ · ${f.wells} скв.`}>
      <Row l="Отключений">{f.out30} за 30 сут · {f.out365} за 365 сут</Row>
      {f.loss30 > 0 && <Row l="Потери нефти за 30 сут">{u(f.loss30, 'т')}</Row>}
      {f.stopped != null && <Row l="Скважин остановлено сейчас">{f.stopped}</Row>}
      {f.id === 'f12' && (
        <Row l="Отключения за 30 сут">
          <div class="xs">{F12_OUT.map(([d, t]) => <div class="num">{d} · {t}</div>)}</div>
        </Row>
      )}
      {f.planned && <Row l="Плановое отключение">{f.planned}{F7_AHEAD && f.id === 'f7' ? <div class="xs mu">{F7_AHEAD.t}</div> : null}</Row>}
      {f.dev && <DevLine id={f.dev} />}
    </Preview>
  );
}

// ---------- Расчёт нефтесбора: ГЗУ-7 → СП-2 ----------
export function CalcView() {
  const [n, setN] = useState(5);
  const [sel, setSel] = useState('wash');
  st.value; // перерисовка после добавления варианта
  const mc = moveCalc(n);
  const vid = 'inf-move-' + n;
  const added = hasVariant('d-gzu7', vid);
  const mine = devVariants('d-gzu7').filter((x) => String(x.id).startsWith('inf-'));
  const rows = [
    { id: 'wash', title: 'Промывка горячей нефтью', p: WASH.p, eff: WASH.eff, cost: GZU_COST.wash, days: 2, risk: 'остановка ГЗУ-7 на время промывки', inDev: true },
    { id: 'scrape', title: 'Скребкование коллектора', p: SCRAPE.p, eff: SCRAPE.eff, cost: GZU_COST.scrape, days: 2, risk: 'отложения удаляются не полностью', inDev: true },
    { id: 'move', title: `Перевод ${n} скв. на ${NEIGHBOR.name}`, p: mc.p7, p2: mc.p4, eff: mc.eff, cost: mc.cost, days: mc.days, risk: mc.issues.length ? mc.issues.join('; ') : `противодавление на ${NEIGHBOR.name} растёт до ${fmt(mc.p4, 2)} МПа · отложения в коллекторе ГЗУ-7 остаются`, move: true },
  ];
  const add = () => addVariant('d-gzu7', {
    id: vid, title: `Перевод ${n} скв. с ГЗУ-7 на ${NEIGHBOR.name}`, effect: +mc.eff.toFixed(1), effectRange: [+(mc.eff * 0.7).toFixed(1), +Math.min(GZU7.rate, mc.eff * 1.2).toFixed(1)],
    lo: +(mc.eff * 0.7).toFixed(1), hi: +Math.min(GZU7.rate, mc.eff * 1.2).toFixed(1), cost: +mc.cost.toFixed(2), days: mc.days,
    risk: rows[2].risk, by: `${MODEL} · расчёт 10.12`, feasible: mc.feasible, feas: 'бригада НГДУ, переобвязка отводов',
    what: `скважины ${mc.wells.map((x) => x.num).join(', ')}; давление ГЗУ-7 ${fmt(mc.p7, 2)}, ${NEIGHBOR.name} ${fmt(mc.p4, 2)} МПа`,
    from: 'Наземная инфраструктура · расчёт нефтесбора', who: 'НГДУ «Кайнармунайгаз»',
  });
  const series = [{ id: 'p', name: 'Давление в коллекторе ГЗУ-7', role: 'fact', data: G7_TREND }];
  return (
    <>
      <div class="rk-grid2 rk-grid2--wide">
        <TrendChart title="Давление в коллекторе ГЗУ-7, МПа" meta="21 сут · норма не выше 1,0" series={series} norm={{ lo: 0, hi: GZU7.norm, label: 'норма' }} limits={{ dev: [null, GZU7.norm] }} unit="МПа" digits={2} height={200} />
        <Card title="ГЗУ-7 → СП-2">
          <Row l="Давление">{u(GZU7.pNow, 'МПа', 1)} <span class="mu">· {fmt(GZU7.pWas, 1)} три недели назад · норма не выше {fmt(GZU7.norm, 1)}</span></Row>
          <Row l="Скважин на ГЗУ">{GZU7.n}</Row>
          <Row l="Потери темпа">{u(GZU7.rate, 'т/сут', 1)}</Row>
          <Row l="Соседняя ГЗУ">{NEIGHBOR.name} · {NEIGHBOR.n} скв. · {fmt(NEIGHBOR.p, 2)} МПа</Row>
          <DevLine id="d-gzu7" />
        </Card>
      </div>
      <Card title="Варианты устранения противодавления" sub="эффект — восстановление темпа добычи нефти ГЗУ-7" pad0>
        <div class="rk-tw">
          <table class="tbl rk-tbl rk-vt">
            <thead><tr><th>Вариант</th><th class="r">Давление ГЗУ-7 после, МПа</th><th class="r">Эффект, т/сут</th><th class="r">Затраты, млн ₸</th><th class="r">Срок, сут</th><th>Ограничения и риск</th><th>Отклонение</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr class={`click ${sel === r.id ? 'sel' : ''}`} onClick={() => setSel(r.id)}>
                <td><b>{r.title}</b>{r.move && <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 4 }}><Stepper value={n} onChange={setN} step={1} min={1} max={GZU7.n} unit="скв." label="Число переводимых скважин" /></div>}</td>
                <td class="r num">{fmt(r.p, 2)}{r.p2 != null && <div class="xs mu">{NEIGHBOR.name}: {fmt(r.p2, 2)}</div>}</td>
                <td class="r num"><b>{fmtSigned(r.eff, 1)}</b></td>
                <td class="r num">{fmt(r.cost, 1)}</td>
                <td class="r num">{r.days}</td>
                <td class="xs">{r.move && mc.issues.length ? <span class="rk-warn"><Mark level="dev" word={false} />{r.risk}</span> : r.risk}</td>
                <td onClick={(e) => e.stopPropagation()}>{r.inDev ? <span class="xs mu">в отклонении · расчёт 09.12</span>
                  : added ? <span class="xs">добавлен · <a class="rk-link" href={href('/dev/d-gzu7')}>открыть</a></span>
                    : <Btn kind="primary" size="sm" disabled={!mc.feasible} onClick={add}>Добавить вариант в отклонение</Btn>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        {sel === 'move' && (
          <div style={{ padding: '8px 12px' }} class="xs">Переводимые скважины: {mc.wells.map((x, i) => <>{i > 0 && ', '}<WellA num={x.num} /></>)} · {fmt(mc.qm)} м³/сут жидкости · свободно отводов на {NEIGHBOR.name}: {mc.free}</div>
        )}
        {mine.length > 0 && <div style={{ padding: '0 12px 8px' }} class="xs">Добавлено с этого экрана: {mine.map((m) => m.title).join('; ')}</div>}
        <div style={{ padding: '0 12px 10px' }}><ModelSig>{MODEL}</ModelSig></div>
      </Card>
    </>
  );
}
