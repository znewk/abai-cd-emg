// «Ремонты и бригады» (уровень 2, шаблон Module): График бригад · Очередь · Простои бригад (НПВ) · Качество ремонтов.
// Сайдбар — вид ремонта, подрядчики, бригады (у подрядчика только свои). Режим и фильтры — в route.query.
import './Rep.css';
import { st, role } from '../../state.js';
import { go, route } from '../../router.js';
import { Module, SideSection } from '../Module.jsx';
import { Tabs, Spr } from '../kit.jsx';
import { fmt } from '../viz.jsx';
import { CREWS, WELLS, STATE_LABEL, DATA_AT } from '../../data/asset.js';
import { QUEUE, QUEUE_SUM, QN, ORGS, MY_ORG, ganttRows, curMode, tLabel, H0, assignment, W1088, orgOf } from './RepModel.jsx';
import { RepGantt } from './RepGantt.jsx';
import { QueueView, ContractorRequests } from './RepQueue.jsx';
import { NpvView, QualityView } from './RepNpv.jsx';

const VIEWS = [['gantt', 'График бригад'], ['queue', 'Очередь'], ['npv', 'Простои бригад (НПВ)'], ['quality', 'Качество ремонтов']];
const VIEWS_C = [['gantt', 'График бригад'], ['queue', 'Заявки'], ['npv', 'Простои (НПВ)'], ['quality', 'Качество ремонтов']];
const KIND = { prs: 'ПРС', krs: 'КРС' };
const ORG_KEY = { 'Подрядчик А': 'a', 'Подрядчик Б': 'b', 'Подрядчик В': 'v' };
const KEY_ORG = Object.fromEntries(Object.entries(ORG_KEY).map(([k, v]) => [v, k]));

function setQ(patch) {
  const q = { ...route.value.query, ...patch };
  const qs = Object.entries(q).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  go('/repairs' + (qs ? '?' + qs : ''));
}

function WellAside({ num, rows, contractor }) {
  const w = WELLS.find((x) => x.num === num);
  const segs = rows.flatMap((r) => r.segs.filter((s) => s.well === num && s.type !== 'move').map((s) => ({ ...s, crew: r.crew, org: r.org })));
  const q = QN[num];
  return (
    <section class="card rep-card rep-aside">
      <header class="rep-card__hd">
        <div class="grow"><h3>скв. {num}</h3><div class="rep-card__sub">{w ? `${STATE_LABEL[w.st] || w.st} · ${w.gno || 'нагнетательная'}` : 'нагнетательная'}</div></div>
        <button type="button" class="abai-button abai-button--small abai-button--icon-only" aria-label="Закрыть" onClick={() => setQ({ sel: null })}>✕</button>
      </header>
      <div class="rep-aside__body">
        {segs.map((s) => (
          <div class="rep-aside__seg">
            <div class="b">{s.type === 'npv' ? `НПВ · ${s.code}` : s.op || s.label}</div>
            <div class="mu xs">{s.crew} · {s.org}</div>
            <div class="xs">{s.t0 <= H0 ? 'начат до 10.12' : tLabel(s.t0)} — {tLabel(s.t1)}{s.cond ? ` · ${s.cond}` : ''}</div>
            {s.design && <div class="rep-model">{s.design}</div>}
          </div>
        ))}
        {q && !contractor && <div class="rep-aside__fact"><span class="mu">Ожидание ремонта</span><b>{fmt(q.rate, 1)} т/сут · {q.waitL}</b></div>}
        {q && <div class="rep-aside__fact"><span class="mu">Причина ожидания</span><b>{q.blocked || (q.reason === 'бригада' ? 'нет свободной бригады' : q.reason)}</b></div>}
        <div class="rep-aside__acts">
          <button type="button" class="abai-button abai-button--primary abai-button--small" onClick={() => go('/well/' + num)}>Карточка скважины</button>
          {q && <button type="button" class="abai-button abai-button--small" onClick={() => go('/repairs?view=queue')}>Очередь ремонтов</button>}
        </div>
      </div>
    </section>
  );
}

export function RepairsPage() {
  const s = st.value;
  const r = role.value;
  const contractor = r === 'contractor';
  const q = route.value.query;
  const view = VIEWS.some(([k]) => k === q.view) ? q.view : 'gantt';
  const kind = KIND[q.kind] || null;
  const org = contractor ? MY_ORG : KEY_ORG[q.org] || null;
  const crews = CREWS.filter((c) => (!contractor || c.contractor === MY_ORG));
  const allRows = ganttRows(s).filter((x) => (!contractor || x.org === MY_ORG));
  const rows = allRows.filter((x) => (!kind || x.kind === kind) && (!org || x.org === org || (x.ext && !contractor && !org)));
  const cnt = (k) => crews.filter((c) => !k || c.kind === k).length;
  const reqState = s.repReq || {};
  const myReqs = [...assignment(curMode(s)).filter((a) => a.org === MY_ORG).map((a) => a.q.num), ...(orgOf(W1088.crew) === MY_ORG ? ['1088'] : [])];

  const sections = (
    <>
      <SideSection title="Вид ремонта" items={[
        { id: '', label: 'Все бригады', meta: cnt(null), active: !kind },
        ...['prs', 'krs'].filter((k) => cnt(KIND[k])).map((k) => ({ id: k, label: KIND[k], meta: cnt(KIND[k]), active: q.kind === k })),
      ]} onItem={(id) => setQ({ kind: id || null })} />
      {!contractor && (
        <SideSection title="Подрядчики" items={[
          { id: '', label: 'Все подрядчики', meta: CREWS.length, active: !org },
          ...ORGS.map((o) => ({ id: ORG_KEY[o], label: o, meta: CREWS.filter((c) => c.contractor === o).length, active: org === o })),
        ]} onItem={(id) => setQ({ org: id || null })} />
      )}
      <SideSection title={contractor ? 'Мои бригады' : 'Бригады'} items={crews.filter((c) => (!kind || c.kind === kind) && (!org || c.contractor === org)).map((c) => ({
        id: c.name, label: c.name, meta: c.well ? `скв. ${c.well}` : 'резерв', active: q.sel && c.well === q.sel,
        onClick: () => go(`/repairs?view=gantt${q.kind ? '&kind=' + q.kind : ''}${q.org ? '&org=' + q.org : ''}${c.well ? '&sel=' + c.well : ''}`),
      }))} />
    </>
  );

  const metrics = contractor
    ? [
      { label: 'Бригады', value: crews.length },
      { label: 'Заявки', value: myReqs.length },
      { label: 'Требуют ответа', value: myReqs.filter((n) => !reqState[n]).length },
    ].filter((m) => m.value !== 0)
    : [
      { label: 'Ждут ремонта', value: QUEUE.length, unit: 'скв.' },
      { label: 'Темп потерь в ожидании', value: fmt(QUEUE_SUM.rate, 1), unit: 'т/сут' },
      { label: 'Бригады', value: CREWS.length, unit: `ПРС ${cnt('ПРС')} · КРС ${cnt('КРС')}` },
    ];

  const sel = view === 'gantt' && q.sel ? q.sel : null;
  const mode = curMode(s);
  let body;
  if (view === 'gantt') {
    body = (
      <section class="card rep-card rep-pad">
        {rows.length ? (
          <RepGantt rows={rows} sel={sel} onSel={(n) => setQ({ sel: n })} contractor={contractor}
            meta={contractor ? 'заявки по приоритету заказчика' : `следующие заявки — по ${mode === 'loss' ? 'очереди по потерям' : 'дате заявки'}`} />
        ) : (
          <div class="abai-empty-state">По выбранным условиям ничего нет<button type="button" class="abai-button abai-button--text abai-button--small" onClick={() => go('/repairs?view=gantt')}>Сбросить фильтры</button></div>
        )}
        <Spr><p class="rep-spr">Справка: график строится по рапортам ТКРС (АПК ДЭЛ-140/150) и очереди ремонтов; нормы времени — УНВ; данные демонстрационные.</p></Spr>
      </section>
    );
  } else if (view === 'queue') {
    body = contractor ? <ContractorRequests /> : (kind === 'КРС'
      ? <div class="abai-empty-state">По выбранным условиям ничего нет: очередь ожидания — скважины ПРС<button type="button" class="abai-button abai-button--text abai-button--small" onClick={() => go('/repairs?view=queue')}>Сбросить фильтры</button></div>
      : <QueueView org={org} />);
    body = <>{body}<Spr><p class="rep-spr">Справка: потери до начала ремонта = темп потерь × время до освобождения бригады; ожидаемые потери после начала ремонта одинаковы при обоих порядках и в сравнение не входят. Цель «ожидание ремонта −20 %» — гипотеза ИИ-карты. Данные демонстрационные.</p></Spr></>;
  } else if (view === 'npv') {
    body = <NpvView kind={kind} org={org} contractor={contractor} />;
  } else {
    body = <QualityView kind={kind} org={org} contractor={contractor} />;
  }

  return (
    <Module title={contractor ? 'Мои бригады и заявки' : 'Ремонты и бригады'} subtitle={contractor ? MY_ORG : `${CREWS.length} бригад · ${QUEUE.length} скважин ждут ремонта`} icon="pump"
      sections={sections} crumbs={[[contractor ? 'Бригады' : 'Ремонты и бригады']]} badge={{ label: `Данные на ${DATA_AT}`, tone: 'neutral', dot: false }}
      metrics={metrics} toolbarExtra={<Tabs items={contractor ? VIEWS_C : VIEWS} value={view} onChange={(v) => setQ({ view: v, sel: null, order: null })} />}
      aside={sel ? <WellAside num={sel} rows={allRows} contractor={contractor} /> : null}>
      {body}
    </Module>
  );
}
