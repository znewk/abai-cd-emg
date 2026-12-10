// «Скважины» (уровень 2): реестр · карта · механизированный фонд. Сайдбар — только фасеты со счётчиками.
// Фильтры, сортировка, страница и выбранная скважина хранятся в адресе (#/wells?view=…&st=…), чтобы возврат
// из карточки сохранял состояние (06b §3.5).
import './Well.css';
import { route, go, href } from '../../router.js';
import { st } from '../../state.js';
import { Module, SideSection } from '../Module.jsx';
import { Tabs, Spr } from '../kit.jsx';
import { AssetMap } from '../AssetMap.jsx';
import { RangeBar, Bullet, BarRank, fmt, StatusMark } from '../viz.jsx';
import { devView } from '../dev/devkit.jsx';
import { DATA_AT, FUND, DEV, BAL, INFRA, QUEUE } from '../../data/asset.js';
import { NODE, GEO } from '../../data/field.js';
import {
  PROD_LIST, INJ_LIST, mechStats, GNO_STOCK, ENERGY_BY_GNO, NORM, stateText, devOfWell, dShort,
} from './WellData.jsx';

const PAGE = 50;
const MS_CACHE = {};
const mechFor = (gno, sp) => { const k = `${gno || ''}|${sp || ''}`; return MS_CACHE[k] || (MS_CACHE[k] = mechStats((m) => (!gno || m.gno.kind === gno) && (!sp || m.x.sp === sp))); };
const VIEWS = [['list', 'Реестр'], ['map', 'Карта'], ['mech', 'Механизированный фонд']];

// ---------- Адрес ----------
function setQ(patch, keepPage) {
  const q = { ...route.value.query, ...patch };
  if (!keepPage && !('page' in patch)) delete q.page;
  for (const k of Object.keys(q)) if (q[k] == null || q[k] === '' || q[k] === false) delete q[k];
  const s = new URLSearchParams(q).toString();
  go('/wells' + (s ? '?' + s : ''));
}
const FILTER_KEYS = ['st', 'gno', 'sp', 'gzu', 'dev', 'meas', 'sample', 'kns', 'src', 'low', 'q'];

// ---------- Фильтры ----------
const devId = (m) => { const d = m.kind === 'inj' ? (m.dev ? DEV[m.dev] : null) : devOfWell(m.id); return d ? d.id : null; };
const STF = { work: (m) => ['work', 'warn', 'alarm'].includes(m.st), below: (m) => m.st === 'warn' || m.st === 'alarm', repair: (m) => m.st === 'repair', stop: (m) => m.st === 'stop' };
function prodMatch(m, f, skip) {
  if (skip !== 'st' && f.st && !STF[f.st](m)) return false;
  if (skip !== 'gno' && f.gno && m.gno.kind !== f.gno) return false;
  if (skip !== 'sp' && f.sp && m.x.sp !== f.sp) return false;
  if (skip !== 'gzu' && f.gzu && m.x.gzu !== f.gzu) return false;
  if (skip !== 'dev' && f.dev && !devId(m)) return false;
  if (skip !== 'meas' && f.meas && !(m.x.measAge > NORM.measDays)) return false;
  if (skip !== 'sample' && f.sample && !(m.x.sampleAge > NORM.sampleDays)) return false;
  if (skip !== 'q' && f.q && !m.num.includes(f.q)) return false;
  return true;
}
const INJ_ST = { work: 'в работе', stop: 'простой', idle: 'бездействие' };
function injMatch(m, f, skip) {
  if (skip !== 'st' && f.st && m.st !== f.st) return false;
  if (skip !== 'kns' && f.kns && m.kns?.id !== f.kns) return false;
  if (skip !== 'src' && f.src && m.flowmeter) return false;
  if (skip !== 'low' && f.low && !(m.st === 'work' && m.fact < m.plan * 0.9)) return false;
  if (skip !== 'dev' && f.dev && !m.dev) return false;
  if (skip !== 'q' && f.q && !m.num.includes(f.q)) return false;
  return true;
}

// ---------- Страница ----------
export function WellsPage() {
  const q = route.value.query;
  const view = VIEWS.some((v) => v[0] === q.view) ? q.view : 'list';
  const fund = q.fund === 'inj' ? 'inj' : 'prod';
  const list = fund === 'inj' ? INJ_LIST : PROD_LIST;
  const match = fund === 'inj' ? injMatch : prodMatch;
  const rows = list.filter((m) => match(m, q));
  const cnt = (skip, extra) => list.filter((m) => match(m, q, skip) && extra(m)).length;
  const anyFilter = FILTER_KEYS.some((k) => q[k]);
  const reset = () => setQ(Object.fromEntries(FILTER_KEYS.map((k) => [k, null])));
  const tog = (k, v) => setQ({ [k]: q[k] === v ? null : v });

  const ms = view === 'mech' ? mechFor(q.gno, q.sp) : null;
  const mcnt = (k, f) => PROD_LIST.filter((m) => (k === 'gno' || !q.gno || m.gno.kind === q.gno) && (k === 'sp' || !q.sp || m.x.sp === q.sp) && f(m)).length;
  const sections = view === 'mech' ? (
    <>
      <SideSection title="ГНО" items={[{ id: '', label: 'Весь добывающий фонд', meta: mcnt('gno', () => true), active: !q.gno }, ...['ШГН', 'УЭЦН'].map((g) => ({ id: g, label: g, meta: mcnt('gno', (m) => m.gno.kind === g), active: q.gno === g }))]} onItem={(id) => setQ({ gno: id || null, mode: null }, true)} />
      <SideSection title="Сбор: СП" items={GEO.sp.map((x) => ({ id: x.id, label: x.name, meta: mcnt('sp', (m) => m.x.sp === x.id), active: q.sp === x.id }))} onItem={(id) => setQ({ sp: q.sp === id ? null : id, mode: null }, true)}
        action={q.gno || q.sp ? { label: 'Сбросить фильтры', variant: 'neutral', onClick: () => setQ({ gno: null, sp: null, mode: null }, true) } : null} />
    </>
  ) : (
    <>
      <SideSection title="Фонд" collapsible={false} tabs
        items={[{ id: 'prod', label: 'Добывающие', meta: PROD_LIST.length, active: fund === 'prod' }, { id: 'inj', label: 'Нагнетательные', meta: INJ_LIST.length, active: fund === 'inj' }]}
        onItem={(id) => setQ({ fund: id === 'inj' ? 'inj' : null, ...Object.fromEntries(FILTER_KEYS.map((k) => [k, null])), sort: null, dir: null, sel: null })} />
      {fund === 'prod' ? (
        <>
          <SideSection title="Состояние" items={[
            { id: '', label: 'Все', meta: cnt('st', () => true), active: !q.st },
            { id: 'work', label: 'В работе', meta: cnt('st', STF.work), active: q.st === 'work' },
            { id: 'below', label: '· из них ниже техрежима', meta: cnt('st', STF.below), active: q.st === 'below' },
            { id: 'repair', label: 'В ремонте', meta: cnt('st', STF.repair), active: q.st === 'repair' },
            { id: 'stop', label: 'Простой', meta: cnt('st', STF.stop), active: q.st === 'stop' },
          ]} onItem={(id) => setQ({ st: id || null })} />
          <SideSection title="ГНО" items={['ШГН', 'УЭЦН'].map((g) => ({ id: g, label: g, meta: cnt('gno', (m) => m.gno.kind === g), active: q.gno === g }))} onItem={(id) => tog('gno', id)} />
          <SideSection title="Сбор: ГЗУ → СП" items={GEO.sp.map((s) => ({ id: s.id, label: s.name, meta: cnt('sp', (m) => m.x.sp === s.id), active: q.sp === s.id }))} onItem={(id) => setQ({ sp: q.sp === id ? null : id, gzu: null })}>
            <label class="wl-side-sel">
              <span class="abai-field-label">ГЗУ</span>
              <select class="abai-input__control" value={q.gzu || ''} onChange={(e) => setQ({ gzu: e.target.value || null })}>
                <option value="">Все ГЗУ{q.sp ? ` ${NODE[q.sp].name}` : ''}</option>
                {GEO.agzu.filter((a) => !q.sp || a.sp === q.sp).map((a) => ({ a, n: cnt('gzu', (m) => m.x.gzu === a.id) })).filter((o) => o.n > 0 || q.gzu === o.a.id)
                  .sort((a, b) => +a.a.name.slice(4) - +b.a.name.slice(4)).map(({ a, n }) => <option value={a.id}>{a.name} · {n}</option>)}
              </select>
            </label>
          </SideSection>
          <SideSection title="Признаки" items={[
            { id: 'dev', label: 'Есть открытое отклонение', meta: cnt('dev', (m) => !!devId(m)), active: !!q.dev },
            { id: 'meas', label: `Замер ГЗУ старше ${NORM.measDays} сут`, meta: cnt('meas', (m) => m.x.measAge > NORM.measDays), active: !!q.meas },
            { id: 'sample', label: `Проба старше ${NORM.sampleDays} сут`, meta: cnt('sample', (m) => m.x.sampleAge > NORM.sampleDays), active: !!q.sample },
          ]} onItem={(id) => tog(id, '1')} action={anyFilter ? { label: 'Сбросить фильтры', variant: 'neutral', onClick: reset } : null} />
        </>
      ) : (
        <>
          <SideSection title="Состояние" items={[
            { id: '', label: 'Все', meta: cnt('st', () => true), active: !q.st },
            ...Object.entries(INJ_ST).map(([k, l]) => ({ id: k, label: l[0].toUpperCase() + l.slice(1), meta: cnt('st', (m) => m.st === k), active: q.st === k })),
          ]} onItem={(id) => setQ({ st: id || null })} />
          <SideSection title="КНС" items={GEO.knsAll.map((k) => ({ id: k.id, label: k.name, meta: cnt('kns', (m) => m.kns?.id === k.id), active: q.kns === k.id }))} onItem={(id) => tog('kns', id)} />
          <SideSection title="Признаки" items={[
            { id: 'low', label: 'Закачка ниже плана более 10 %', meta: cnt('low', (m) => m.st === 'work' && m.fact < m.plan * 0.9), active: !!q.low },
            { id: 'src', label: 'Без расходомера: расчёт по КНС', meta: cnt('src', (m) => !m.flowmeter), active: !!q.src },
            { id: 'dev', label: 'Есть открытое отклонение', meta: cnt('dev', (m) => !!m.dev), active: !!q.dev },
          ]} onItem={(id) => tog(id, '1')} action={anyFilter ? { label: 'Сбросить фильтры', variant: 'neutral', onClick: reset } : null} />
        </>
      )}
    </>
  );

  const metrics = view === 'mech'
    ? [{ label: 'МРП', value: fmt(ms.mrpFund), unit: 'сут', hint: 'Наработка на отказ по выбранному фонду за 12 мес' },
      { label: 'ЧРФ', value: fmt(ms.chrf.length), unit: 'скв.', hint: 'Часто ремонтируемый фонд: 2 и более ремонтов за 12 мес' },
      { label: 'Преждевременные отказы', value: fmt(ms.premShare, 1), unit: '%', tone: ms.premShare > NORM.prematureTarget ? 'warn' : null, hint: `Наработка менее ${NORM.premature} сут · цель не более ${NORM.prematureTarget} %` }]
    : fund === 'inj'
      ? [{ label: 'Закачка, м³/сут', value: `${fmt(BAL.inj.fact)} / ${fmt(BAL.inj.plan)}`, hint: 'факт / план за 09.12' }, { label: 'Расходомеры', value: `${FUND.injFlowmeter} из ${FUND.inj}` }]
      : [{ label: 'КИФ', value: fmt(FUND.kif, 2), hint: 'действующий / эксплуатационный фонд' }, { label: 'КЭ', value: fmt(FUND.ke, 2), hint: 'по журналу ИСУ: отработанное / календарное время' }];

  const sel = q.sel ? list.find((m) => m.id === q.sel) || PROD_LIST.find((m) => m.id === q.sel) || INJ_LIST.find((m) => m.id === q.sel) : null;
  const toolbarExtra = (
    <div class="wl-tb">
      <Tabs items={VIEWS} value={view} onChange={(v) => setQ({ view: v === 'list' ? null : v, sel: null, page: null })} />
      {view !== 'mech' && (
        <input class="abai-input__control wl-search" type="search" placeholder="Номер скважины" value={q.q || ''} aria-label="Поиск по номеру скважины"
          onInput={(e) => setQ({ q: e.target.value.replace(/\D/g, '') || null })}
          onKeyDown={(e) => { if (e.key === 'Enter') { const m = list.find((x) => x.num === e.target.value.trim()); if (m) go('/well/' + m.num); } }} />
      )}
    </div>
  );

  return (
    <Module title="Скважины" subtitle={view === 'mech' ? 'механизированный фонд' : fund === 'inj' ? 'нагнетательный фонд' : 'добывающий фонд'} icon="well" sections={sections}
      crumbs={[['Актив'], ['Скважины']]} badge={{ label: `Данные на ${DATA_AT}`, tone: 'default', dot: false }} metrics={metrics} toolbarExtra={toolbarExtra}
      aside={view === 'map' && sel ? <Preview m={sel} /> : null}>
      {view === 'list' && (fund === 'inj' ? <InjTable rows={rows} q={q} reset={reset} /> : <ProdTable rows={rows} q={q} reset={reset} />)}
      {view === 'map' && <MapView rows={rows} fund={fund} sel={q.sel} />}
      {view === 'mech' && <MechView MECH={ms} />}
    </Module>
  );
}

// ---------- Общие элементы ----------
const Empty = ({ reset }) => (
  <div class="abai-empty-state wl-empty">
    <span>По выбранным условиям скважин нет</span>
    <button type="button" class="abai-button abai-button--small" onClick={reset}>Сбросить фильтры</button>
  </div>
);
const WellLink = ({ num }) => <a class="wl-num" href={href('/well/' + num)} onClick={(e) => e.stopPropagation()}>{num}</a>;
export function DevLink({ id, short }) {
  const d = id ? devView(st.value, id) : null;
  if (!d) return <span class="mu">—</span>;
  return <a class="wl-dev" href={href('/dev/' + d.id)} onClick={(e) => e.stopPropagation()} title={d.cause}>{d.obj}{!short && <span class="mu"> · {d.outcome ? 'отложено' : DEV_STAGE[d.stage]}</span>} →</a>;
}
const DEV_STAGE = { new: 'новое', cause: 'причина', decision: 'решение', exec: 'исполнение', effect: 'проверка эффекта', closed: 'закрыто' };
export const StateCell = ({ m }) => (m.kind === 'inj'
  ? <span class="wl-state">{m.st === 'stop' && m.dev ? <StatusMark level="dev" /> : null}{INJ_ST[m.st]}{m.reason && <span class="mu"> · {m.reason}</span>}</span>
  : <span class={`wl-state ${m.level ? 'is-dev' : ''}`}>{m.level && <StatusMark level={m.level} title={m.level === 'alarm' ? 'Критично' : 'Отклонение'} />}{stateText(m.x)}</span>);
const Age = ({ v, norm }) => (v > norm ? <span class="wl-age is-old" title={`старше нормы ${norm} сут`}><StatusMark level="attn" title="На контроле: старше нормы" />{v}</span> : <span class="wl-age">{v}</span>);

function Th({ id, children, q, r, title, def = 'desc' }) {
  const on = (q.sort || 'st') === id, dir = q.dir || 'desc';
  return (
    <th class={`sortable ${r ? 'r' : ''}`} title={title} aria-sort={on ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      onClick={() => setQ({ sort: id === 'st' ? null : id, dir: on ? (dir === 'asc' ? null : 'asc') : def === 'asc' ? 'asc' : null })}>
      {children}{on && <span class="wl-sort">{dir === 'asc' ? '▲' : '▼'}</span>}
    </th>
  );
}
function Pager({ n, page, rows }) {
  const pages = Math.ceil(n / PAGE);
  if (pages <= 1) return <div class="wl-pager"><span class="mu">{n} {n === 1 ? 'скважина' : 'скважин'}</span></div>;
  const from = (page - 1) * PAGE + 1, to = Math.min(n, page * PAGE);
  return (
    <div class="wl-pager">
      <span class="mu">{from}–{to} из {n}</span>
      <div class="wl-pages">
        <button type="button" class="abai-button abai-button--small" disabled={page <= 1} onClick={() => setQ({ page: page - 1 > 1 ? page - 1 : null }, true)} aria-label="Предыдущая страница">‹</button>
        {Array.from({ length: pages }, (_, i) => i + 1).map((p) => <button type="button" class={`abai-button abai-button--small ${p === page ? 'abai-button--primary' : ''}`} onClick={() => setQ({ page: p > 1 ? p : null }, true)}>{p}</button>)}
        <button type="button" class="abai-button abai-button--small" disabled={page >= pages} onClick={() => setQ({ page: page + 1 }, true)} aria-label="Следующая страница">›</button>
      </div>
      {rows}
    </div>
  );
}

// ---------- Реестр добывающих ----------
const LV = { alarm: 3, dev: 2 };
const PROD_SORT = {
  num: (m) => +m.num, st: (m) => (LV[m.level] || 0) * 1000 + (m.oilTr - m.oil),
  gap: (m) => m.oilTr - m.oil, qL: (m) => m.qL, wc: (m) => m.wc, meas: (m) => m.x.measAge * 100 + m.x.sampleAge / 100,
  run: (m) => (m.run != null ? m.run / m.mrp.p50 : -1), dev: (m) => (devId(m) ? 1 : 0),
};
function sortRows(rows, q, S) {
  const key = S[q.sort] ? q.sort : 'st', f = S[key], k = q.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => (f(a) - f(b)) * k || +a.num - +b.num);
}
function ProdTable({ rows, q, reset }) {
  if (!rows.length) return <section class="card"><Empty reset={reset} /></section>;
  const sorted = sortRows(rows, q, PROD_SORT);
  const page = Math.max(1, Math.min(Math.ceil(sorted.length / PAGE), +q.page || 1));
  const part = sorted.slice((page - 1) * PAGE, page * PAGE);
  return (
    <section class="card pad0 wl-reg">
      <div class="wl-reg-scroll">
        <table class="tbl reg wl-table">
          <thead>
            <tr>
              <Th id="num" q={q} def="asc">Скважина</Th>
              <Th id="st" q={q}>Состояние</Th>
              <Th id="gap" q={q} title="Сортировка по недобору к техрежиму, т/сут">Нефть за 09.12 / техрежим, т/сут</Th>
              <Th id="qL" q={q} r>Жидкость, м³/сут</Th>
              <Th id="wc" q={q} r>Обводн., %</Th>
              <Th id="meas" q={q} r title={`Норма: замер ГЗУ не реже 1 раза в ${NORM.measDays} сут, проба — ${NORM.sampleDays} сут`}>Замер ГЗУ / проба, сут</Th>
              <Th id="run" q={q} r title="Наработка текущей установки и МРП аналогов (ПГНО, P50)">Наработка / МРП аналогов, сут</Th>
              <Th id="dev" q={q}>Открытое отклонение</Th>
            </tr>
          </thead>
          <tbody>
            {part.map((m) => {
              const max = Math.max(m.oilTr, m.oil, 0.1) * 1.3;
              return (
                <tr class="click" onClick={() => go('/well/' + m.num)}>
                  <td class="nowrap"><WellLink num={m.num} /><span class="wl-sub">{m.gno.kind} · {NODE[m.x.gzu]?.name}</span></td>
                  <td><StateCell m={m} /></td>
                  <td class="nowrap">
                    <span class="wl-oil">
                      <RangeBar value={m.oil} lo={m.oilTr * 0.9} hi={m.oilTr * 1.1} min={0} max={max} level={m.oil < m.oilTr * 0.9 ? m.level || 'dev' : null} unit="т/сут" w={96} />
                      <span class="num">{fmt(m.oil, 1)} <span class="mu">/ {fmt(m.oilTr, 1)}</span></span>
                    </span>
                  </td>
                  <td class="r num">{fmt(m.qL, 1)}</td>
                  <td class="r num">{fmt(m.wc)}</td>
                  <td class="r num nowrap"><Age v={m.x.measAge} norm={NORM.measDays} /> / <Age v={m.x.sampleAge} norm={NORM.sampleDays} /></td>
                  <td class="r num nowrap">{m.run != null ? <>{m.run > m.mrp.p90 && <StatusMark level="attn" title="Наработка выше P90 аналогов" />}{fmt(m.run)} <span class="mu">/ {fmt(m.mrp.p50)}</span></> : <span class="mu">{m.st === 'repair' ? 'в ремонте' : m.hist[0]?.kind === 'Ожидание ремонта' || m.hist[0]?.kind === 'Отказ' ? `отказ ${dShort(m.hist.find((e) => e.kind === 'Отказ')?.t)}` : '—'}</span>}</td>
                  <td><DevLink id={devId(m)} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager n={sorted.length} page={page} />
    </section>
  );
}

// ---------- Реестр нагнетательных ----------
const INJ_SORT = { num: (m) => +m.num, st: (m) => ({ stop: 2, idle: 1 }[m.st] || 0) * 1000 + (m.plan - m.fact), gap: (m) => m.plan - m.fact, p: (m) => m.p ?? -1, src: (m) => (m.flowmeter ? 0 : 1), dev: (m) => (m.dev ? 1 : 0) };
function InjTable({ rows, q, reset }) {
  if (!rows.length) return <section class="card"><Empty reset={reset} /></section>;
  const sorted = sortRows(rows, q, INJ_SORT);
  const page = Math.max(1, Math.min(Math.ceil(sorted.length / PAGE), +q.page || 1));
  const part = sorted.slice((page - 1) * PAGE, page * PAGE);
  return (
    <section class="card pad0 wl-reg">
      <div class="wl-reg-scroll">
        <table class="tbl reg wl-table">
          <thead>
            <tr>
              <Th id="num" q={q} def="asc">Скважина</Th>
              <Th id="st" q={q}>Состояние</Th>
              <Th id="gap" q={q} title="Сортировка по недозакачке к плану">Закачка за 09.12 / план, м³/сут</Th>
              <Th id="p" q={q} r>Давление закачки, МПа</Th>
              <Th id="src" q={q}>Источник значения</Th>
              <th>ВРП → КНС</th>
              <th>Блок · ячейка</th>
              <Th id="dev" q={q}>Открытое отклонение</Th>
            </tr>
          </thead>
          <tbody>
            {part.map((m) => {
              const low = m.st === 'work' && m.fact < m.plan * 0.9;
              return (
                <tr class="click" onClick={() => go('/well/' + m.num)}>
                  <td class="nowrap"><WellLink num={m.num} /><span class="wl-sub">{m.hz}</span></td>
                  <td><StateCell m={m} /></td>
                  <td class="nowrap">
                    <span class="wl-oil">
                      <RangeBar value={m.fact} lo={m.plan * 0.9} hi={m.plan * 1.1} min={0} max={Math.max(m.plan, m.fact, 1) * 1.3} level={low || (m.st === 'stop' && m.plan > 0) ? 'dev' : null} unit="м³/сут" digits={0} w={96} />
                      <span class="num">{fmt(m.fact)} <span class="mu">/ {fmt(m.plan)}</span></span>
                    </span>
                  </td>
                  <td class="r num">{m.p != null ? fmt(m.p, 1) : '—'}</td>
                  <td>{m.flowmeter ? 'расходомер' : <span class="mu">расчёт по КНС</span>}</td>
                  <td class="nowrap">{m.vrp?.name} → {m.kns?.name}</td>
                  <td>{m.blk ? m.blk.name : <span class="mu">—</span>}{m.cell && <span class="mu"> · {m.cell.title.replace('Ячейка нагн. ', 'ячейка ')}</span>}</td>
                  <td>{m.dev ? <DevLink id={m.dev} /> : <span class="mu">—</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager n={sorted.length} page={page} />
    </section>
  );
}

// ---------- Карта ----------
function MapView({ rows, fund, sel }) {
  const on = new Set(rows.map((m) => m.id));
  const marks = {};
  for (const m of PROD_LIST) marks[m.id] = fund === 'prod' && on.has(m.id) ? (m.level || undefined) : 'muted';
  for (const m of INJ_LIST) marks[m.id] = fund === 'inj' ? (on.has(m.id) ? (m.st === 'stop' && m.dev ? 'dev' : undefined) : 'muted') : 'muted';
  for (const k of Object.keys(marks)) if (!marks[k]) delete marks[k];
  const legend = (
    <>
      <span class="wl-leg"><svg width="10" height="10"><circle cx="5" cy="5" r="4" fill="var(--abai-viz-context)" /></svg>{fund === 'inj' ? 'Добывающая' : 'В норме'}</span>
      {fund === 'prod' && <span class="wl-leg"><svg width="10" height="10"><circle cx="5" cy="5" r="4.5" fill="var(--abai-ui-warning)" /></svg>Отклонение: ниже техрежима, простой с потерями</span>}
      {fund === 'prod' && <span class="wl-leg"><svg width="10" height="10"><circle cx="5" cy="5" r="4.5" fill="var(--abai-ui-danger)" /></svg>Критично</span>}
      <span class="wl-leg"><svg width="10" height="10"><path d="M5,1L9,9H1Z" fill="none" stroke="var(--abai-viz-context)" stroke-width="1.3" /></svg>Нагнетательная</span>
      {fund === 'inj' && <span class="wl-leg"><svg width="10" height="10"><path d="M5,1L9,9H1Z" fill="none" stroke="var(--abai-ui-warning)" stroke-width="2" /></svg>Простой в открытом отклонении</span>}
      <span class="wl-leg mu">в фильтре: {rows.length}</span>
    </>
  );
  return (
    <section class="card wl-mapcard">
      <AssetMap marks={marks} show={{ inj: true, blocks: true }} selected={sel} height={640} legend={legend}
        onSelect={(id, kind) => kind === 'well' && setQ({ sel: sel === id ? null : id }, true)} title="Фонд скважин на плане месторождения" />
    </section>
  );
}

// ---------- Превью на карте (aside 400 px): состояние, 4 показателя с нормой, отклонение, переход ----------
function PRow({ label, children }) {
  return <div class="wl-prow"><span class="wl-prow__l">{label}</span><div class="wl-prow__v">{children}</div></div>;
}
function Preview({ m }) {
  const close = () => setQ({ sel: null }, true);
  if (m.kind === 'inj') {
    const low = m.st === 'work' && m.fact < m.plan * 0.9;
    return (
      <section class="card wl-preview">
        <header class="wl-preview__hd"><div><h3>скв. {m.num}</h3><div class="wl-sub">нагнетательная · {m.hz} · {m.vrp?.name} → {m.kns?.name}</div></div><button type="button" class="abai-button abai-button--small abai-button--icon-only" onClick={close} aria-label="Закрыть">✕</button></header>
        <div class="wl-preview__st"><StateCell m={m} />{m.since && <span class="mu"> · с {m.since}</span>}</div>
        <PRow label="Закачка, м³/сут"><Bullet value={m.fact} min={0} max={Math.max(m.plan, m.fact, 1) * 1.3} norm={[m.plan * 0.9, m.plan * 1.1]} target={m.plan} level={low || (m.st === 'stop' && m.plan > 0) ? 'dev' : null} digits={0} refText={`план ${fmt(m.plan)} · за 09.12`} /></PRow>
        <PRow label="Давление закачки, МПа">{m.p != null ? <Bullet value={m.p} min={0} max={NORM.injPmax * 1.1} norm={[m.pPlan - 1, m.pPlan + 1]} target={m.pPlan} digits={1} refText={`режим ${fmt(m.pPlan, 1)} · допустимое ${NORM.injPmax}`} /> : <span class="mu">не закачивает</span>}</PRow>
        <PRow label="Источник значения">{m.flowmeter ? 'расходомер' : 'расчёт по КНС'}</PRow>
        <PRow label="Профиль приёмистости">ПГИ {m.pgi}</PRow>
        {m.dev && <div class="wl-preview__dev"><span class="mu">Входит в отклонение</span><DevLink id={m.dev} /></div>}
        <a class="abai-button abai-button--primary abai-button--block" href={href('/well/' + m.num)}>Карточка скважины →</a>
      </section>
    );
  }
  const d = devId(m);
  return (
    <section class="card wl-preview">
      <header class="wl-preview__hd"><div><h3>скв. {m.num}</h3><div class="wl-sub">{m.gno.kind} {m.gno.size} · {NODE[m.x.gzu]?.name} → {NODE[m.x.sp]?.name}</div></div><button type="button" class="abai-button abai-button--small abai-button--icon-only" onClick={close} aria-label="Закрыть">✕</button></header>
      <div class="wl-preview__st"><StateCell m={m} /></div>
      <PRow label="Нефть за 09.12, т/сут"><Bullet value={m.oil} min={0} max={Math.max(m.oilTr, m.oil) * 1.3 || 1} norm={[m.oilTr * 0.9, m.oilTr * 1.1]} target={m.oilTr} level={m.oil < m.oilTr * 0.9 ? m.level || 'dev' : null} digits={1} refText={`техрежим ${fmt(m.oilTr, 1)}`} /></PRow>
      <PRow label="Жидкость, м³/сут"><Bullet value={m.qL} min={0} max={Math.max(m.qLtr, m.qL) * 1.3 || 1} norm={[m.qLtr * 0.9, m.qLtr * 1.1]} target={m.qLtr} level={m.running && m.qL < m.qLtr * 0.9 ? m.level || 'dev' : null} digits={1} refText={`техрежим ${fmt(m.qLtr, 1)} ± 10 %`} /></PRow>
      <PRow label="Обводнённость, %"><Bullet value={m.wc} min={0} max={100} norm={[m.wcTr - NORM.wcTol, m.wcTr + NORM.wcTol]} target={m.wcTr} digits={0} refText={`техрежим ${fmt(m.wcTr)} ± ${NORM.wcTol} п. п. · проба ${m.x.sampleAge} сут назад`} /></PRow>
      <PRow label="Замер ГЗУ, сут назад"><Bullet value={m.x.measAge} min={0} max={12} norm={[0, NORM.measDays]} level={m.x.measAge > NORM.measDays ? 'attn' : null} digits={0} refText={`норма не более ${NORM.measDays} сут`} /></PRow>
      <div class="wl-preview__dev"><span class="mu">Открытое отклонение</span>{d ? <DevLink id={d} /> : <span class="mu">нет</span>}</div>
      <a class="abai-button abai-button--primary abai-button--block" href={href('/well/' + m.num)}>Карточка скважины →</a>
    </section>
  );
}

// ---------- Механизированный фонд ----------
function MechView({ MECH }) {
  const q = route.value.query;
  const mode = q.mode && MECH.modes[q.mode] ? q.mode : null;
  const modeRows = Object.entries(MECH.modes).map(([k, v]) => ({ id: k, label: k, value: v, extra: `${fmt((v / MECH.fails.length) * 100)} %`, sub: Object.entries(MECH.modeRoots[k]).sort((a, b) => b[1] - a[1]).map(([r, n]) => [r, String(n)]) }));
  const roots = mode ? MECH.modeRoots[mode] : MECH.roots;
  const rootRows = Object.entries(roots).map(([k, v]) => ({ id: k, label: k, value: v }));
  const chrfAll = q.chrf === 'all';
  const chrf = chrfAll ? MECH.chrf : MECH.chrf.slice(0, 10);
  const prem = [...MECH.prem].sort((a, b) => b.t - a.t).slice(0, 8);
  const energyTop = PROD_LIST.filter((m) => m.kwh != null && (!q.gno || m.gno.kind === q.gno) && (!q.sp || m.x.sp === q.sp)).map((m) => ({ id: m.id, label: `скв. ${m.num} · ${m.gno.kind}`, value: m.kwh })).sort((a, b) => b.value - a.value).slice(0, 8);
  const kwh = INFRA.energy;
  return (
    <div class="wl-mech">
      <section class="card">
        <div class="hd"><div class="grow"><h3>Причины отказов ГНО за 12 мес · {MECH.fails.length} отказов</h3><div class="sub">по итогам разбора отказов: вид отказа → коренная причина · 10.12.2025–09.12.2026</div></div></div>
        <div class="bd wl-two">
          <BarRank title="Вид отказа, число отказов" rows={modeRows} digits={0} selected={mode} onSelect={(id) => setQ({ mode: id }, true)} extraHead="доля" labelW={200} limit={10} />
          <BarRank title={mode ? `Коренная причина: ${mode.toLowerCase()}` : 'Коренная причина, все отказы'} meta={mode ? null : 'вид отказа выбирается слева'} rows={rootRows} digits={0} labelW={200} limit={10} />
        </div>
      </section>
      <div class="wl-two">
        <section class="card">
          <div class="hd"><div class="grow"><h3>МРП по подрядчику ПРС, сут</h3><div class="sub">наработка установок, смонтированных подрядчиком, на один отказ · 12 мес</div></div></div>
          <div class="bd">
            <table class="tbl wl-kv">
              <thead><tr><th>Подрядчик</th><th>МРП к фонду {fmt(MECH.mrpFund)} сут</th><th class="r">Отказов</th><th class="r">Повторный ремонт до {NORM.warranty} сут</th></tr></thead>
              <tbody>{MECH.byContr.map((c) => (
                <tr><td>{c.c}</td><td><Bullet value={c.mrp} min={0} max={MECH.mrpFund * 1.4} target={MECH.mrpFund} level={c.mrp < MECH.mrpFund * 0.9 ? 'dev' : null} digits={0} compact /></td><td class="r num">{c.n}</td><td class="r num">{c.warranty > 0 ? <><StatusMark level="dev" />{c.warranty}</> : 0}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
        <section class="card">
          <div class="hd"><div class="grow"><h3>МРП по типоразмеру ГНО, сут</h3><div class="sub">типоразмеры с 5 и более отказами за 12 мес</div></div></div>
          <div class="bd">
            <table class="tbl wl-kv">
              <thead><tr><th>Типоразмер</th><th>МРП к фонду {fmt(MECH.mrpFund)} сут</th><th class="r">Скв.</th><th class="r">Отказов</th></tr></thead>
              <tbody>{MECH.bySize.filter((s) => s.n >= 5).map((s) => (
                <tr><td class="nowrap">{s.kind} {s.s}</td><td><Bullet value={s.mrp} min={0} max={MECH.mrpFund * 1.6} target={MECH.mrpFund} level={s.mrp < MECH.mrpFund * 0.75 ? 'dev' : null} digits={0} compact /></td><td class="r num">{s.wells}</td><td class="r num">{s.n}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      </div>
        <section class="card pad0">
          <div class="hd"><div class="grow"><h3>Часто ремонтируемый фонд · {MECH.chrf.length} скв.</h3><div class="sub">2 и более ремонтов за 12 мес</div></div>
            {MECH.chrf.length > 10 && <button type="button" class="abai-button abai-button--text abai-button--small" onClick={() => setQ({ chrf: chrfAll ? null : 'all' }, true)}>{chrfAll ? 'Первые 10' : `Все ${MECH.chrf.length}`}</button>}</div>
          <div class="bd">
            <table class="tbl reg wl-nowrap">
              <thead><tr><th>Скважина</th><th>ГНО</th><th class="r">Ремонтов</th><th>Последний отказ</th><th>Коренная причина</th><th>Отклонение</th></tr></thead>
              <tbody>{chrf.map((c) => (
                <tr class="click" onClick={() => go(`/well/${c.m.num}?tab=history`)}>
                  <td><WellLink num={c.m.num} /></td><td class="nowrap">{c.m.gno.kind} {c.m.gno.size}</td><td class="r num">{c.n}</td>
                  <td>{dShort(c.last.t)} · {c.last.title.toLowerCase()}{c.repeat && <span class="wl-flag" title={`повторный ремонт в течение ${NORM.warranty} сут`}> · в гарантийный срок</span>}</td>
                  <td>{c.last.root}</td><td><DevLink id={devId(c.m)} short /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      <div class="wl-two">
        <section class="card pad0">
          <div class="hd"><div class="grow"><h3>Преждевременные отказы · наработка менее {NORM.premature} сут</h3><div class="sub">{MECH.prem.length} из {MECH.fails.length} отказов за 12 мес</div></div></div>
          <div class="bd">
            <div class="wl-pad"><Bullet value={MECH.premShare} min={0} max={40} norm={[0, NORM.prematureTarget]} target={NORM.prematureTarget} level={MECH.premShare > NORM.prematureTarget ? 'dev' : null} unit="%" digits={1} refText={`цель не более ${NORM.prematureTarget} %`} /></div>
            <table class="tbl reg">
              <thead><tr><th>Скважина</th><th>Дата</th><th>Вид отказа</th><th class="r">Наработка, сут</th><th>Монтаж</th></tr></thead>
              <tbody>{prem.map((f) => (
                <tr class="click" onClick={() => go(`/well/${f.m.num}?tab=history`)}><td><WellLink num={f.m.num} /></td><td>{dShort(f.t)}</td><td>{f.title}</td><td class="r num">{fmt(f.run)}</td><td>{f.contrPrev}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
        <section class="card pad0">
          <div class="hd"><div class="grow"><h3>Установки на складе и в прокате</h3><div class="sub">наличие ГНО на 10.12 против потребности очереди ремонтов</div></div></div>
          <div class="bd">
            <table class="tbl reg">
              <thead><tr><th>Типоразмер</th><th class="r">На складе</th><th class="r">В прокате</th><th class="r">В пути</th><th class="r">Нужно очереди</th><th>Для скважин</th></tr></thead>
              <tbody>{GNO_STOCK.map((r) => (
                <tr><td class="nowrap">{r.kind} {r.size}</td><td class="r num">{r.blocked ? <><StatusMark level="dev" title="Нет на складе при потребности" />{r.stock}</> : r.stock}</td><td class="r num">{r.rent}</td><td class="r num">{r.transit || '—'}</td><td class="r num">{r.need || '—'}</td>
                  <td>{r.blocked ? <span><a class="wl-num" href={href('/well/1088')}>скв. 1088</a> · поставка 12.12 · исключена из очереди до поставки</span> : r.note || <span class="mu">—</span>}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      </div>
        <section class="card">
          <div class="hd"><div class="grow"><h3>Удельный расход электроэнергии на подъём, кВт·ч/т жидкости</h3><div class="sub">за 09.12 · норма {fmt(kwh.kwhNorm, 1)}</div></div></div>
          <div class="bd wl-two">
            <div class="wl-energy">
              <PRow label="Фонд"><Bullet value={kwh.kwhPerTLiquid} min={0} max={18} norm={[0, kwh.kwhNorm]} target={kwh.kwhNorm} level={kwh.kwhPerTLiquid > kwh.kwhNorm ? 'dev' : null} digits={1} /></PRow>
              {['УЭЦН', 'ШГН'].map((k) => <PRow label={k}><Bullet value={ENERGY_BY_GNO[k]} min={0} max={18} digits={1} compact /></PRow>)}
            </div>
            <BarRank title="Наибольший удельный расход, кВт·ч/т" rows={energyTop} target={{ value: kwh.kwhNorm, label: `норма ${fmt(kwh.kwhNorm, 1)}` }} digits={1} labelW={150} onSelect={(id) => id && go('/well/' + id.slice(1))} />
          </div>
        </section>
      <Spr><p class="xs mu">МРП группы — суммарная наработка установок группы за 12 мес, делённая на число их отказов. Причины — классификатор «вид отказа → коренная причина» по актам расследования отказов. Склад и прокат, нормы ЧРФ и преждевременных отказов — демонстрационные данные. Очередь ремонтов: {QUEUE.length} скв.</p></Spr>
    </div>
  );
}
