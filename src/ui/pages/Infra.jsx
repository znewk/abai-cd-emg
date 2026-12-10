// «Наземная инфраструктура» (уровень 2): Схема · Узлы · Трубопроводы · Энергетика · Расчёт нефтесбора.
// Схема серая; узлы вне нормы — маркер рядом с узлом (не заливка). Числа — asset.js (INFRA, BAL, WELLS) и InfraData.jsx.
import { useRef } from 'preact/hooks';
import { route, go, href } from '../../router.js';
import { DATA_AT, INFRA } from '../../data/asset.js';
import { Module, SideSection } from '../Module.jsx';
import { Tabs, Spr, Card, Btn } from '../kit.jsx';
import { useWidth, fmt } from '../viz.jsx';
import { GZU, GZU_BY, SP, CPPN, KNS, VRP, WATER, INJ_SUM, NODE_BY, OUT_OF_NORM, PIPE_TOTAL, FEEDERS, FUND_INFO } from './InfraData.jsx';
import { Mark, WellA, DevLine, Row, Preview, LoadBar, u, NB } from './ResKit.jsx';
import { PipesView, EnergyView, FeederPreview, CalcView } from './InfraModes.jsx';

const VIEWS = [['scheme', 'Схема'], ['nodes', 'Узлы'], ['pipes', 'Трубопроводы'], ['energy', 'Энергетика'], ['calc', 'Расчёт нефтесбора']];
const KIND = [['all', 'Все узлы'], ['gzu', 'ГЗУ'], ['sp', 'СП'], ['kns', 'КНС'], ['vrp', 'ВРП'], ['cppn', 'ЦППН']];

export function infNav(patch) {
  const q = { ...route.value.query, ...patch };
  const s = Object.entries(q).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  go('/infra' + (s ? '?' + s : ''));
}

export function InfraPage() {
  const q = route.value.query;
  const view = VIEWS.some((v) => v[0] === q.view) ? q.view : 'scheme';
  const sel = q.sel || null;
  const kind = KIND.some((k) => k[0] === q.kind) ? q.kind : 'all';
  const cnt = (k) => (k === 'all' ? Object.keys(NODE_BY).length : Object.values(NODE_BY).filter((n) => n.kind === k).length);
  const sections = [
    <SideSection title="Вне нормы" count={OUT_OF_NORM.length + 1} tabs collapsible={false}
      items={[
        ...OUT_OF_NORM.map((g) => ({ id: g.id, label: g.id === 'agzu7' ? 'Коллектор ГЗУ-7 → СП-2' : `${g.name}: ${g.ev.short}`, dot: g.ev.level === 'alarm' ? 'var(--abai-ui-danger)' : 'var(--abai-ui-warning)', hint: g.ev.text, active: (view === 'scheme' || view === 'nodes') && (sel || 'agzu7') === g.id, onClick: () => infNav({ view: view === 'nodes' ? 'nodes' : 'scheme', sel: g.id }) })),
        { id: 'f12', label: 'Фидер 12: повторные отключения', dot: 'var(--abai-ui-warning)', active: view === 'energy' && (sel || 'f12') === 'f12', onClick: () => infNav({ view: 'energy', sel: 'f12' }) },
        { id: 'upn', label: `${CPPN.name}: загрузка ${fmt(CPPN.load * 100)} %`, hint: 'На контроле: загрузка выше 75 %', active: sel === 'upn', onClick: () => infNav({ view: 'scheme', sel: 'upn' }) },
      ]} />,
    (view === 'scheme' || view === 'nodes') && (
      <SideSection title="Тип узла" tabs items={KIND.map(([k, l]) => ({ id: k, label: l, meta: cnt(k), active: kind === k }))} onItem={(id) => infNav({ view: 'nodes', kind: id === 'all' ? null : id })} />
    ),
    view === 'scheme' && (
      <SideSection title="Слои схемы" tabs items={[['all', 'Нефтесбор и ППД'], ['oil', 'Нефтесбор'], ['water', 'ППД']].map(([k, l]) => ({ id: k, label: l, active: (q.layer || 'all') === k }))} onItem={(id) => infNav({ layer: id === 'all' ? null : id })} />
    ),
  ].filter(Boolean);
  const metrics = [
    { label: 'Узлов вне нормы', value: OUT_OF_NORM.length, tone: 'warn' },
    { label: 'Порывов за 12 мес', value: PIPE_TOTAL.n },
    { label: 'Отключений фидеров за 30 сут', value: FEEDERS.reduce((a, f) => a + f.out30, 0) },
  ];
  let body = null, aside = null;
  const nodeSel = NODE_BY[sel] ? sel : 'agzu7';
  if (view === 'scheme') { body = <SchemeView sel={nodeSel} layer={q.layer || 'all'} />; aside = <NodePreview id={nodeSel} />; }
  if (view === 'nodes') { body = <NodesView kind={kind} sel={nodeSel} />; aside = <NodePreview id={nodeSel} />; }
  if (view === 'pipes') body = <PipesView />;
  if (view === 'energy') { body = <EnergyView sel={sel || 'f12'} />; aside = <FeederPreview id={sel || 'f12'} />; }
  if (view === 'calc') body = <CalcView />;
  return (
    <Module title="Наземная инфраструктура" subtitle="В. Молдабек · сбор, подготовка, ППД" icon="infra" sections={sections}
      crumbs={[['Актив'], ['Наземная инфраструктура']]} badge={{ label: `Данные на ${DATA_AT}`, tone: 'neutral', dot: false }} metrics={metrics}
      toolbarExtra={<div class="rk-modes"><Tabs items={VIEWS} value={view} onChange={(v) => infNav({ view: v, sel: null, kind: null })} /></div>} aside={aside}>
      {body}
      <Spr>
        <Card title="Справка: расчёты экрана">
          <p class="small mu">Схема по топоплану: {INFRA.gzu} ГЗУ, {INFRA.sp} СП, {INFRA.kns} КНС, {INFRA.cppn} — внешний узел. Нефтесбор {INFRA.oilLines} линий, водоводы {INFRA.waterLines}. Давления ГЗУ — расчёт гидравлики по замерам жидкости; модель нефтесбора — функция на стенде, результаты демонстрационные. Прогноз PIPE (утонение стенки, остаточный ресурс) — на стенде, в работе не используется. INFRAPLAN — расчёт, не ИИ.</p>
        </Card>
      </Spr>
    </Module>
  );
}

// ---------- Технологическая схема ----------
function SchemeView({ sel, layer }) {
  const box = useRef(null), W0 = useWidth(box), W = Math.max(760, W0 || 900);
  const oil = layer !== 'water', water = layer !== 'oil';
  const CW = 50, CH = 18, GX = 4, GY = 5;
  const gx0 = 150, gx1 = W * 0.6, cols = Math.max(4, Math.floor((gx1 - gx0) / (CW + GX)));
  const spX = W * 0.66, spW = 118, cpW = 150, cpX = W - cpW - 10;
  // Полосы СП
  let y = 30;
  const lanes = SP.map((s) => {
    const gs = GZU.filter((g) => g.sp === s.id), rows = Math.ceil(gs.length / cols), h = rows * (CH + GY) + 6;
    const lane = { s, gs, y0: y, h, chips: gs.map((g, i) => ({ g, x: gx0 + (i % cols) * (CW + GX), y: y + Math.floor(i / cols) * (CH + GY) })) };
    y += h + 18;
    return lane;
  });
  const oilTop = 30, oilBot = oil ? y - 18 : 30;
  const busX = gx0 + cols * (CW + GX) + 8;
  const qMax = Math.max(...SP.map((s) => s.q));
  const wTop = oil ? oilBot + 54 : 34, kH = 40, vH = 32;
  const knsY = (i) => wTop + 16 + i * (kH + 10), vrpY = (i) => wTop + 6 + i * (vH + 8);
  const kX = W * 0.27, kW = 150, vX = W * 0.52, vW = 120, iX = cpX, H = (water ? wTop + Math.max(3 * (kH + 10), 4 * (vH + 8)) + 30 : oilBot + 20);
  const selN = (id) => (sel === id ? 'is-sel' : '');
  const open = (id) => infNav({ sel: id });
  const Node = ({ id, x, y: ny, w, h, t, s, s2, load, ext, mark }) => (
    <g class={`is-node ${selN(id)} ${ext ? 'is-ext' : ''}`} onClick={() => id && open(id)}>
      <rect x={x} y={ny} width={w} height={h} rx="4" />
      <text class="is-t" x={x + 8} y={ny + 15}>{t}</text>
      {s && <text class="is-s" x={x + 8} y={ny + 28}>{s}</text>}
      {s2 && <text class="is-s" x={x + 8} y={ny + 40}>{s2}</text>}
      {load != null && <g transform={`translate(${x + 8},${ny + h - 9})`}><rect width={w - 16} height="4" rx="1" fill="var(--abai-ui-bg-6)" /><rect width={(w - 16) * 0.75} height="4" fill="var(--abai-viz-norm)" /><rect width={(w - 16) * Math.min(1, load)} y="1" height="2" fill={load > 0.75 ? 'var(--abai-ui-warning)' : 'var(--abai-ui-text-1)'} /></g>}
      {mark && <MarkSvg level={mark} x={x + w - 12} y={ny + 12} />}
    </g>
  );
  const lane7 = lanes.find((l) => l.gs.some((g) => g.id === 'agzu7'));
  const c7 = lane7?.chips.find((c) => c.g.id === 'agzu7');
  const sp2 = lane7 && { y: lane7.y0 + lane7.h / 2 };
  return (
    <Card title="Технологическая схема сбора и ППД" sub={`сутки 09.12 · жидкость ${fmt(CPPN.q)} м³/сут · закачка ${fmt(VRP.reduce((a, v) => a + v.fact, 0))} м³/сут`}>
      <div class="is-wrap" ref={box}>
        <svg width={W} height={H} role="img" aria-label="Технологическая схема">
          {oil && <>
            <text class="is-lane" x="8" y="16">НЕФТЕСБОР · СКВАЖИНЫ → ГЗУ → СП → ЦППН</text>
            <Node x={8} y={oilTop + (oilBot - oilTop) / 2 - 30} w={124} h={56} t="Добывающие" s={`${FUND_INFO.prod} скв.`} s2={`в работе ${FUND_INFO.work}`} />
            {lanes.map((l) => {
              const cy = l.y0 + l.h / 2, w = 1 + (3 * l.s.q) / qMax;
              return (
                <g>
                  <path class="is-pipe" d={`M132,${oilTop + (oilBot - oilTop) / 2}C${gx0 - 8},${oilTop + (oilBot - oilTop) / 2} ${gx0 - 20},${cy} ${gx0 - 4},${cy}`} stroke-width="1" />
                  <path class="is-pipe" d={`M${busX},${l.y0 + CH / 2}L${busX},${l.y0 + l.h - CH / 2 - 6}`} stroke-width="1.5" />
                  {Array.from({ length: Math.ceil(l.gs.length / cols) }, (_, r) => { const ry = l.y0 + r * (CH + GY) + CH / 2, last = Math.min(l.gs.length, (r + 1) * cols) - r * cols; return <path class="is-pipe" d={`M${gx0 + last * (CW + GX) - GX},${ry}L${busX},${ry}`} stroke-width="1" />; })}
                  <path class="is-pipe" d={`M${busX},${cy}L${spX},${cy}`} stroke-width={w} />
                  <text class="is-flow" x={busX + 8} y={cy - 5}>{fmt(l.s.q)} м³/сут</text>
                  <path class="is-pipe" d={`M${spX + spW},${cy}L${cpX},${cy}`} stroke-width={w} />
                  <Node id={l.s.id} x={spX} y={cy - 24} w={spW} h={48} t={l.s.name} s={`${l.s.gzu} ГЗУ · ${l.s.n} скв.`} load={l.s.load} />
                  {l.chips.map((c) => (
                    <g class={`is-chip ${selN(c.g.id)}`} onClick={() => open(c.g.id)}>
                      <title>{`${c.g.name} · ${c.g.n} скв. · ${fmt(c.g.q)} м³/сут · ${fmt(c.g.p, 2)} МПа`}</title>
                      <rect x={c.x} y={c.y} width={CW} height={CH} rx="3" />
                      <text x={c.x + CW / 2} y={c.y + 13} text-anchor="middle">{c.g.name}</text>
                      {c.g.ev && <MarkSvg level={c.g.ev.level} x={c.x + CW - 1} y={c.y - 1} small />}
                    </g>
                  ))}
                </g>
              );
            })}
            {c7 && <>
              <rect class="is-chip-dev" x={c7.x - 2} y={c7.y - 2} width={CW + 4} height={CH + 4} rx="4" />
              <path class="is-pipe is-pipe--dev" d={`M${busX - 6},${c7.y + CH / 2}L${busX + 4},${c7.y + CH / 2}L${busX + 4},${sp2.y + 8}L${spX},${sp2.y + 8}`} stroke-width="2" />
              <text class="is-flag" x={busX + 10} y={sp2.y + 22}>▲ ГЗУ-7 → СП-2: 1,6 МПа при норме ≤ 1,0</text>
            </>}
            <Node id="upn" x={cpX} y={oilTop} w={cpW} h={oilBot - oilTop} ext t={CPPN.name} s="внешний узел" s2={`${fmt(CPPN.q)} из ${fmt(CPPN.cap)} м³/сут`} load={CPPN.load} mark={CPPN.level} />
            <text class="is-s" x={cpX + 8} y={oilTop + 56}>сдача {fmt(CPPN.sales)} т</text>
          </>}
          {water && <>
            <text class="is-lane" x="8" y={wTop - 14}>ППД · ВОДОЗАБОР И ПОДТОВАРНАЯ ВОДА → КНС → ВРП → НАГНЕТАТЕЛЬНЫЕ</text>
            <Node x={8} y={knsY(0)} w={124} h={46} t="Водозаборные" s={`${WATER.wells} скв. · ${fmt(WATER.intake)} м³/сут`} />
            {oil && <><path class="is-pipe" d={`M${cpX + cpW / 2},${oilBot}L${cpX + cpW / 2},${wTop - 6}L${kX + kW / 2},${wTop - 6}L${kX + kW / 2},${knsY(0)}`} stroke-width="2" />
              <text class="is-flow" x={vX} y={wTop - 10}>подтоварная вода {fmt(WATER.produced)} м³/сут</text></>}
            {KNS.map((k, i) => <path class="is-pipe" d={`M132,${knsY(0) + 23}C${kX - 30},${knsY(0) + 23} ${kX - 40},${knsY(i) + kH / 2} ${kX},${knsY(i) + kH / 2}`} stroke-width="1" />)}
            {VRP.map((v, j) => { const i = KNS.findIndex((k) => k.id === v.kns); return <path class="is-pipe" d={`M${kX + kW},${knsY(i) + kH / 2}C${vX - 30},${knsY(i) + kH / 2} ${vX - 30},${vrpY(j) + vH / 2} ${vX},${vrpY(j) + vH / 2}`} stroke-width={1 + v.fact / 1400} />; })}
            {VRP.map((v, j) => <path class="is-pipe" d={`M${vX + vW},${vrpY(j) + vH / 2}C${iX - 40},${vrpY(j) + vH / 2} ${iX - 40},${wTop + 70} ${iX},${wTop + 70}`} stroke-width={1 + v.fact / 1400} />)}
            {KNS.map((k, i) => <Node id={k.id} x={kX} y={knsY(i)} w={kW} h={kH} t={k.name} s={`${fmt(k.fact)} м³/сут · ${fmt(k.p, 1)} МПа`} load={k.load} />)}
            {VRP.map((v, j) => <Node id={v.id} x={vX} y={vrpY(j)} w={vW} h={vH} t={v.name} s={`${v.work}/${v.n} скв. · ${fmt(v.fact)}`} />)}
            <Node x={iX} y={wTop + 40} w={cpW} h={60} t="Нагнетательные" s={`${INJ_SUM.all} скв. · в работе ${INJ_SUM.work}`} s2={`простой ${INJ_SUM.stop} · бездействие ${INJ_SUM.idle}`} />
          </>}
        </svg>
      </div>
      <div class="is-leg">
        <span><i class="l" />трубопровод, толщина — расход</span>
        <span><i class="l l--dev" />участок вне нормы</span>
        <span><i class="st-mark st-mark--dev" />Отклонение: противодавление</span>
        <span><i class="st-mark st-mark--alarm" />Авария: порыв</span>
        <span><i class="st-mark st-mark--attn" />На контроле: загрузка выше 75 %</span>
      </div>
    </Card>
  );
}
function MarkSvg({ level, x, y, small }) {
  const s = small ? 4.5 : 6;
  if (level === 'dev') return <path class="is-m--dev" d={`M${x},${y - s}L${x + s},${y + s * 0.8}L${x - s},${y + s * 0.8}Z`}><title>Отклонение</title></path>;
  if (level === 'alarm') return <path class="is-m--alarm" d={`M${x},${y - s}L${x + s},${y}L${x},${y + s}L${x - s},${y}Z`}><title>Авария</title></path>;
  if (level === 'attn') return <circle class="is-m--attn" cx={x} cy={y} r={s - 1}><title>На контроле</title></circle>;
  return null;
}

// ---------- Узлы ----------
const KIND_WORD = { gzu: 'ГЗУ', sp: 'СП', kns: 'КНС', vrp: 'ВРП', cppn: 'ЦППН' };
function NodesView({ kind, sel }) {
  const all = [CPPN, ...SP, ...KNS, ...VRP, ...GZU].filter((n) => kind === 'all' || n.kind === kind);
  const lv = (n) => (n.ev ? n.ev.level : n.level || (n.load > 0.75 ? 'attn' : null));
  const rank = { alarm: 0, dev: 1, attn: 2 };
  const rows = [...all].sort((a, b) => (rank[lv(a)] ?? 3) - (rank[lv(b)] ?? 3));
  return (
    <Card title={`Узлы · ${rows.length}`} sub="вне нормы — сверху · загрузка: норма до 75 %, давление ГЗУ: норма не выше 1,0 МПа" pad0>
      <div class="rk-tw rk-tw--scroll" style={{ maxHeight: 640 }}>
        <table class="tbl rk-tbl">
          <thead><tr><th>Узел</th><th>Тип</th><th class="r">Скважин</th><th class="r">Жидкость / закачка, м³/сут</th><th>Загрузка</th><th class="r">Давление, МПа</th><th>Ограничение приёма</th><th>Состояние</th></tr></thead>
          <tbody>{rows.map((n) => (
            <tr class={`click ${sel === n.id ? 'sel' : ''}`} onClick={() => infNav({ sel: n.id })}>
              <td><b>{n.name}</b>{n.kind === 'gzu' && <div class="xs mu">→ {n.spName}</div>}</td>
              <td>{KIND_WORD[n.kind]}</td>
              <td class="r num">{n.kind === 'gzu' ? `${n.n} из ${n.out} отводов` : n.n != null ? fmt(n.n) : '—'}</td>
              <td class="r num">{fmt(n.kind === 'kns' || n.kind === 'vrp' ? n.fact : n.q)}</td>
              <td>{n.load != null ? <LoadBar v={n.load} /> : <span class="mu">—</span>}</td>
              <td class="r num">{n.p != null ? fmt(n.p, n.kind === 'gzu' ? 2 : 1) : '—'}</td>
              <td class="xs">{n.kind === 'cppn' ? `по жидкости ${fmt(n.cap)} м³/сут · ППР ${n.ppr?.d}` : n.cap ? `${fmt(n.cap)} м³/сут` : n.kind === 'gzu' ? `коллектор ≤ ${fmt(1, 1)} МПа` : '—'}</td>
              <td>{lv(n) ? <Mark level={lv(n)} word={n.ev ? n.ev.short : 'загрузка'} /> : ''}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </Card>
  );
}

// ---------- Превью узла ----------
function NodePreview({ id }) {
  const n = NODE_BY[id];
  if (!n) return null;
  if (n.kind === 'gzu') {
    const lv = n.ev?.level;
    return (
      <Preview title={n.name} tag={lv ? <Mark level={lv} word={lv === 'alarm' ? 'Авария' : 'Отклонение'} /> : null} sub={`ГЗУ · ${n.n} из ${n.out} отводов · коллектор на ${n.spName}`}
        actions={<>
          {id === 'agzu7' && <Btn kind="primary" size="sm" onClick={() => infNav({ view: 'calc', sel: null })}>Расчёт нефтесбора</Btn>}
          <Btn size="sm" href={href(`/wells?gzu=${id}`)}>Скважины ГЗУ</Btn>
        </>}>
        {n.ev && <p class="rk-note" style={{ marginTop: 0 }}>{n.ev.text}</p>}
        <Row l="Давление в коллекторе">{u(n.p, 'МПа', 2)} <span class="mu">· норма не выше 1,0{id === 'agzu7' ? ` · три недели назад ${fmt(INFRA.gzu7.p[0], 1)}` : ''}</span></Row>
        <Row l="Жидкость">{u(n.q, 'м³/сут')}</Row>
        <Row l="Нефть, факт">{u(n.oil, 'т/сут', 1)}</Row>
        {id === 'agzu12' && <Row l="Скважины остановлены">{n.wells.filter((x) => x.cat === 'rupt').map((x, i) => <>{i > 0 && ', '}<WellA num={x.num} /></>)}</Row>}
        {n.ev && <DevLine id={n.ev.dev} />}
      </Preview>
    );
  }
  if (n.kind === 'cppn') {
    return (
      <Preview title={n.name} tag={<Mark level={n.level} word="На контроле" />} sub="внешний узел · подготовка и сдача нефти">
        <Row l="Загрузка по жидкости"><LoadBar v={n.load} w={120} /> <span class="mu">{fmt(n.q)} из {fmt(n.cap)} м³/сут</span></Row>
        <Row l="Сдача нефти">{u(n.sales, 'т')} <span class="mu">· оперативная {fmt(n.fact)} т</span></Row>
        {n.ppr && <Row l="Плановые работы">{n.ppr.d}: {n.ppr.t.replace(/^.*?: /, '')}</Row>}
      </Preview>
    );
  }
  const isW = n.kind === 'kns' || n.kind === 'vrp';
  return (
    <Preview title={n.name} sub={{ sp: `СП · ${n.gzu} ГЗУ, ${n.n} скв.`, kns: `КНС · ${(n.vrp || []).join(', ')}`, vrp: `ВРП · от ${n.knsName}` }[n.kind]}
      actions={isW ? <Btn size="sm" href={href('/reservoir?view=inj' + (n.kind === 'kns' ? '&kns=' + n.id : ''))}>Нагнетательный фонд</Btn> : null}>
      <Row l={isW ? 'Закачка, факт / план' : 'Жидкость'}>{isW ? `${fmt(n.fact)} / ${fmt(n.plan)} м³/сут` : u(n.q, 'м³/сут')}</Row>
      {n.load != null && <Row l="Загрузка"><LoadBar v={n.load} w={120} /> <span class="mu">производительность {fmt(n.cap)} м³/сут</span></Row>}
      {n.p != null && <Row l={n.kind === 'kns' ? 'Давление нагнетания' : 'Давление на входе'}>{u(n.p, 'МПа', 1)}</Row>}
      {n.work != null && <Row l="Нагнетательных в работе">{n.work} из {n.n}</Row>}
    </Preview>
  );
}
