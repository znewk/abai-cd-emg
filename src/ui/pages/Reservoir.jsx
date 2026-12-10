// «Пласт и ППД» (уровень 2): Ячейки · Нагнетательный фонд · Диагностика · Сценарии закачки · Кандидаты в бурение.
// Разработческая ось: объект разработки → блок → ячейка (06a §2.10–2.11). Числа — asset.js (BLK3, BLOCK_STATE, BAL, FUND) и ResData.jsx.
import { route, go } from '../../router.js';
import { BAL, BLK3, DATA_AT } from '../../data/asset.js';
import { WELL, BLOCK } from '../../data/field.js';
import { Module, SideSection } from '../Module.jsx';
import { AssetMap } from '../AssetMap.jsx';
import { Tabs, Spr, Card, Btn } from '../kit.jsx';
import { Bullet, fmt } from '../viz.jsx';
import { BLOCK_ROWS, CELL_ROWS, ROW, OBJECTS, rankOf, compNorm, INJ_ROW, INJ_ROWS, INJ_COUNT, KNS_ROWS, MEAS } from './ResData.jsx';
import { usePressureLayer, DPLegend } from './ResMap.jsx';
import { Mark, WellA, DevA, DevLine, Row, Preview, u } from './ResKit.jsx';
import { InjView, InjPreview, DiagView, ScenView, DrillView, DrillPreview } from './ResModes.jsx';

const VIEWS = [['cells', 'Ячейки'], ['inj', 'Нагнетательный фонд'], ['diag', 'Диагностика'], ['scen', 'Сценарии закачки'], ['drill', 'Кандидаты в бурение']];
const OBJ_LABEL = { all: 'Все объекты', 'Ю-II': 'Ю-II', 'М-I': 'М-I' };

export function resNav(patch) {
  const q = { ...route.value.query, ...patch };
  const s = Object.entries(q).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  go('/reservoir' + (s ? '?' + s : ''));
}

// Блоки и ячейки в порядке: вне нормы — сверху; ячейки — под своим блоком
export function orderedRows(obj) {
  const bl = BLOCK_ROWS.filter((r) => obj === 'all' || r.obj === obj).sort((a, b) => rankOf(a) - rankOf(b) || a.name.localeCompare(b.name));
  return bl.flatMap((b) => [b, ...CELL_ROWS.filter((c) => c.blk === b.id).sort((x, y) => rankOf(x) - rankOf(y))]);
}

export function ReservoirPage() {
  const q = route.value.query;
  const view = VIEWS.some((v) => v[0] === q.view) ? q.view : 'cells';
  const obj = q.obj === 'all' || OBJECTS.includes(q.obj) ? q.obj : 'Ю-II';
  const rows = orderedRows(obj);
  const sel = q.sel || null;

  const sections = [
    <SideSection title="Объект разработки" collapsible={false} tabs
      items={['all', ...OBJECTS].map((o) => ({ id: o, label: OBJ_LABEL[o], meta: o === 'all' ? BLOCK_ROWS.length : BLOCK_ROWS.filter((r) => r.obj === o).length, active: obj === o }))}
      onItem={(id) => resNav({ obj: id, sel: null })} />,
    <SideSection title="Блоки и ячейки" subtitle="вне нормы — сверху" count={rows.length} tabs
      items={rows.map((r) => ({
        id: r.id, label: r.kind === 'cell' ? `  ячейка нагн. скв. ${r.inj}` : `${r.name} · ${r.obj}`,
        dot: r.level ? (r.level === 'dev' ? 'var(--abai-ui-warning)' : 'transparent') : null, hint: r.level ? (r.level === 'dev' ? 'Отклонение' : 'На контроле') : 'в норме',
        active: view === 'cells' && (sel || 'blk3') === r.id,
      }))}
      onItem={(id) => resNav({ view: 'cells', sel: id })} />,
    view === 'inj' && (
      <SideSection title="Состояние нагнетательных" count={INJ_COUNT.all} tabs
        items={[['all', 'Все', INJ_COUNT.all], ['work', 'В работе', INJ_COUNT.work], ['stop', 'Простой', INJ_COUNT.stop], ['idle', 'Бездействие', INJ_COUNT.idle]].map(([k, l, n]) => ({ id: k, label: l, meta: n, active: (q.st || 'all') === k }))}
        onItem={(id) => resNav({ st: id === 'all' ? null : id })} />
    ),
    view === 'inj' && (
      <SideSection title="КНС" tabs
        items={[{ id: 'all', label: 'Все КНС', meta: INJ_COUNT.all, active: !q.kns }, ...KNS_ROWS.map((k) => ({ id: k.id, label: `${k.name} · ${k.vrp.join(', ')}`, meta: k.n, active: q.kns === k.id }))]}
        onItem={(id) => resNav({ kns: id === 'all' ? null : id })} />
    ),
  ].filter(Boolean);

  const metrics = [
    { label: 'Закачка, факт / план', value: `${fmt(BAL.inj.fact)} / ${fmt(BAL.inj.plan)}`, unit: 'м³/сут' },
    { label: 'Компенсация текущая / накопленная', value: `${fmt(BAL.compCur)} / ${fmt(BAL.compAcc)}`, unit: '%', hint: 'по месторождению' },
  ];

  let body = null, aside = null;
  if (view === 'cells') { const sl = ROW[sel] ? sel : 'blk3'; body = <CellsView obj={obj} rows={rows} sel={sl} />; aside = <CellPreview id={sl} />; }
  if (view === 'inj') { body = <InjView q={q} />; aside = <InjPreview id={INJ_ROW[sel] ? sel : INJ_ROWS.find((r) => r.kolm).id} />; }
  if (view === 'diag') body = <DiagView />;
  if (view === 'scen') body = <ScenView q={q} />;
  if (view === 'drill') { body = <DrillView sel={sel} obj={obj} />; aside = <DrillPreview id={sel || 'crns1'} />; }

  return (
    <Module title="Пласт и ППД" subtitle="В. Молдабек · объекты Ю-II, М-I" icon="plast" sections={sections}
      crumbs={[['Актив'], ['Пласт и ППД']]} badge={{ label: `Данные на ${DATA_AT} · ГДМ на 01.12`, tone: 'neutral', dot: false }}
      metrics={metrics} toolbarExtra={<div class="rk-modes"><Tabs items={VIEWS} value={view} onChange={(v) => resNav({ view: v, sel: null })} /></div>} aside={aside}>
      {body}
      <Spr>
        <Card title="Справка: расчёты экрана">
          <p class="small mu">Поле Pпл — расчёт ГДМ (демонстрационная функция давления, откалиброванная на значения блоков). Замеры: 27 датчиков давления ИСУ и КВУ блока 3 с датой. Целевое Pпл = 0,85 от начального ({fmt(BLK3.pInit, 1)} МПа) — сверить с проектным документом. Цель компенсации при Pпл ниже целевого — {BLK3.compTarget[0]}–{BLK3.compTarget[1]} % до восстановления давления. Компенсация считается по объекту разработки; распределение закачки многопластовых нагнетательных — по ПГИ. Сценарии закачки: Optimize на ГДМ — расчёт, не ИИ; модель отклика ячеек экрана — аппроксимация трёх вариантов Optimize. ЦРНС 2.0 работает для ЭМГ. Все значения демонстрационные.</p>
        </Card>
      </Spr>
    </Module>
  );
}

// ---------- Ячейки: карта ΔP + таблица ----------
function CellsView({ obj, rows, sel }) {
  const r = ROW[sel];
  const selBlock = r?.kind === 'block' ? r.id : r?.blk;
  const under = usePressureLayer({ obj, selBlock, onBlock: (id) => resNav({ sel: id }) });
  const marks = {};
  for (const c of CELL_ROWS) marks[c.injId] = c.level || 'attn';
  if (obj === 'Ю-II') for (const x of INJ_ROWS) if (x.obj !== 'Ю-II') marks[x.id] = 'muted';
  if (obj === 'М-I') for (const x of INJ_ROWS) if (x.obj !== 'М-I') marks[x.id] = 'muted';
  const onMap = (id) => {
    const cell = CELL_ROWS.find((c) => c.injId === id || c.prods.some((p) => p.id === id));
    if (cell) return resNav({ sel: cell.id });
    const w = WELL[id];
    const b = w && BLOCK_ROWS.find((x) => inEll(x.id, w));
    if (b) resNav({ sel: b.id });
  };
  const nMeas = MEAS.filter((m) => m.kind === 'sensor').length;
  return (
    <>
      <Card title={`Pпл против целевого · ${obj === 'all' ? 'все объекты' : 'объект ' + obj}`} sub={`расчёт ГДМ на 01.12 · замеры: ${nMeas} датчиков, КВУ блока 3`}>
        <AssetMap under={under} marks={marks} show={{ inj: true }} selected={r?.kind === 'cell' ? r.injId : null} onSelect={onMap} height={430} title="Пластовое давление относительно целевого" />
        <DPLegend />
      </Card>
      <Card title="Компенсация и Pпл по блокам и ячейкам" sub="компенсация — по объекту разработки; при Pпл ниже целевого цель 110–120 %" pad0>
        <CellTable rows={rows} sel={sel} />
      </Card>
    </>
  );
}
const inEll = (bid, w) => { const b = BLOCK[bid]; return ((w.x - b.x) / b.rx) ** 2 + ((w.z - b.z) / b.rz) ** 2 <= 1; };

function CellTable({ rows, sel }) {
  const groups = OBJECTS.map((o) => ({ o, rs: rows.filter((r) => r.obj === o) })).filter((g) => g.rs.length);
  return (
    <div class="rk-tw">
      <table class="tbl rk-tbl">
        <thead><tr>
          <th>Блок / ячейка</th><th class="rk-bcol">Компенсация текущая, %</th><th class="rk-bcol">Накопленная, %</th><th class="rk-bcol">Pпл, МПа</th><th>Источник Pпл</th><th>Состояние</th><th>Отклонение</th>
        </tr></thead>
        <tbody>
          {groups.map((g) => [
            <tr class="rk-grp"><td colspan="7">Объект {g.o} · целевое Pпл {fmt(g.rs[0].pT, 1)} МПа</td></tr>,
            ...g.rs.map((r) => {
              const cn = compNorm(r.p, r.pT);
              return (
                <tr class={`click ${sel === r.id ? 'sel' : ''} ${r.kind === 'cell' ? 'rk-sub' : ''}`} onClick={() => resNav({ sel: r.id })}>
                  <td><b>{r.kind === 'cell' ? <>ячейка нагн. скв. <WellA num={r.inj} /></> : r.name}</b><div class="xs mu">{r.kind === 'cell' ? r.sub : r.sub}</div></td>
                  <td class="rk-bcol"><Bullet compact value={r.compCur} min={0} max={140} norm={cn} target={(cn[0] + cn[1]) / 2} level={r.lvC} unit="%" refText={`цель ${cn[0]}–${cn[1]} %`} /></td>
                  <td class="rk-bcol">{r.compAcc != null ? <Bullet compact value={r.compAcc} min={0} max={140} norm={[100, 110]} target={100} unit="%" refText="цель не ниже 100 %" /> : '—'}</td>
                  <td class="rk-bcol"><Bullet compact value={r.p} min={7.5} max={12.5} norm={[r.pT - 0.25, r.pT + 0.25]} target={r.pT} level={r.lvP} digits={1} unit="МПа" refText={`цель ${fmt(r.pT, 1)} МПа`} /></td>
                  <td class="xs" title={r.kvu?.length ? r.kvu.map((k) => `КВУ ${k.when}: ${fmt(k.p, 1)} МПа`).join('; ') : ''}>{r.kind === 'cell' ? 'расчёт' : r.kvu.length ? `расчёт · КВУ ${r.kvu[r.kvu.length - 1].when}: ${fmt(r.kvu[r.kvu.length - 1].p, 1)}` : `расчёт · датчиков ${r.sensors}`}</td>
                  <td><Mark level={r.level} word={r.level ? (r.level === 'dev' ? 'Отклонение' : 'На контроле') : null} /></td>
                  <td>{r.dev ? <DevA id={r.dev}>{r.kind === 'cell' ? 'блок 3 →' : 'Блок 3 · Ю-II →'}</DevA> : r.donor ? <span class="xs mu">донор закачки для блока 3</span> : <span class="mu">—</span>}</td>
                </tr>
              );
            }),
          ])}
        </tbody>
      </table>
    </div>
  );
}

// ---------- Превью блока или ячейки ----------
function CellPreview({ id }) {
  const r = ROW[id];
  if (!r) return null;
  const cn = compNorm(r.p, r.pT);
  const lvWord = r.level === 'dev' ? 'Отклонение' : r.level === 'attn' ? 'На контроле' : null;
  const common = (
    <>
      <Row l="Pпл">{<Bullet value={r.p} min={7.5} max={12.5} norm={[r.pT - 0.25, r.pT + 0.25]} target={r.pT} level={r.lvP} digits={1} unit="МПа" refText={`целевое ${fmt(r.pT, 1)} МПа · расчёт ГДМ · ΔP ${r.p - r.pT > 0 ? '+' : ''}${fmt(r.p - r.pT, 1)}`} />}</Row>
      <Row l="Компенсация текущая"><Bullet value={r.compCur} min={0} max={140} norm={cn} target={(cn[0] + cn[1]) / 2} level={r.lvC} unit="%" refText={`цель ${cn[0]}–${cn[1]} %`} /></Row>
      {r.compAcc != null && <Row l="Компенсация накопленная"><Bullet value={r.compAcc} min={0} max={140} norm={[100, 110]} target={100} unit="%" refText="цель не ниже 100 %" /></Row>}
    </>
  );
  if (r.kind === 'block') {
    const cells = CELL_ROWS.filter((c) => c.blk === r.id);
    return (
      <Preview title={`${r.name} · ${r.obj}`} tag={<Mark level={r.level} word={lvWord} />} sub={`${r.sub} · добывающих ${r.prods}`}
        actions={<>
          {r.id === 'blk3' && <Btn kind="primary" size="sm" onClick={() => resNav({ view: 'scen', sel: null })}>Сценарии закачки</Btn>}
          {r.id === 'blk3' && <Btn size="sm" onClick={() => resNav({ view: 'diag', sel: null })}>Диагностика</Btn>}
          <Btn size="sm" icon="map" onClick={() => go('/field')}>Показать в 3D</Btn>
        </>}>
        {common}
        <Row l="Замеры Pпл">{r.kvu.length ? r.kvu.map((k) => `КВУ ${k.when}: ${fmt(k.p, 1)} МПа`).join(' · ') : `датчиков в блоке: ${r.sensors}`}</Row>
        {r.note && <p class="rk-note">{r.note}</p>}
        {r.dev && <DevLine id={r.dev} />}
        {cells.length > 0 && (
          <div class="rk-list">
            <div class="rk-list__h">Ячейки</div>
            {cells.map((c) => <button type="button" class="rk-list__i" onClick={() => resNav({ sel: c.id })}><Mark level={c.level} word={false} /><span>нагн. скв. {c.inj}</span><span class="mu">{c.sub}</span><span class="num">{fmt(c.compCur)}{' '}%</span></button>)}
          </div>
        )}
      </Preview>
    );
  }
  const inj = INJ_ROW[r.injId];
  return (
    <Preview title={`Ячейка нагн. скв. ${r.inj}`} tag={<Mark level={r.level} word={lvWord} />} sub={`Блок 3 · ${r.obj} · ${r.sub}`}
      actions={<>
        <Btn kind="primary" size="sm" onClick={() => resNav({ view: 'scen', sel: null })}>Сценарии закачки</Btn>
        <Btn size="sm" icon="map" onClick={() => go('/field')}>Показать в 3D</Btn>
      </>}>
      <Row l="Нагнетательная"><WellA num={r.inj}>скв. {r.inj}</WellA>{inj && <span class="mu"> · закачка {u(inj.fact, 'м³/сут')} при плане {fmt(inj.plan)} · {inj.src}</span>}</Row>
      {common}
      <Row l="Добывающие ячейки">{r.prods.map((p, i) => <>{i > 0 && ', '}<WellA num={WELL[p.id].num} /></>)}</Row>
      <Row l="Мера по расчёту Optimize">{r.measure}</Row>
      <DevLine id={r.dev} />
    </Preview>
  );
}
