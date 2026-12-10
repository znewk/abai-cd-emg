// Рабочие столы ролей: состояние актива и мои дела — без схем процессов
import { useState } from 'preact/hooks';
import { Card, Kpi, Badge, Btn, Avatar, Link, Empty, Tabs, fmtWhen, fmtNum, isSpr } from './kit.jsx';
import { MetricRow, deskMetrics } from './Metric.jsx';
import { LossSummary } from './Analytics.jsx';
import { Icon } from './icons.jsx';
import { Field3D } from './Field3D.jsx';
import { kpis } from './Home.jsx';
import { ROLES, PROC, procName, procStats, procsOfRole } from '../data/catalog.js';
import { st, role, mutate } from '../state.js';
import { go } from '../router.js';
import { nodeOf } from '../engine/exec.js';
import { FIELD, P4, fieldStats } from '../data/field.js';
import { OBJ } from '../data/story.js';
import { WORKS, WORK_ORDER, workState, orderStatus, inboxFor, signalsFor, takeSignal } from '../data/works.js';
import { SignalFeed, InboxRow, WorkRow, worksList, performAct, StageBar, WorkProgress } from './Work.jsx';
import { objOf } from '../data/story.js';
import { statusOf } from './Task.jsx';
import { p4State } from './chain.js';

import { Table, TableHead, TableBody, TableRow, TableCell } from '@mui/material';
const fmtDay = (t) => new Date(t).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });

function Head({ title }) {
  const s = st.value;
  const r = ROLES[role.value];
  return (
    <div class="ph">
      <div class="grow">
        <h1>{title}</h1>
        <div class="lead">{r.name} · {r.org.split('·').pop().trim()} · {fmtDay(s.clock)}</div>
      </div>
    </div>
  );
}

function InboxCard({ items, s, title = 'Входящие', limit = 6, empty = 'Входящих нет' }) {
  return (
    <Card title={title} sub={items.length ? `${items.length} · сначала поступившие раньше` : ''} pad0 right={<Link to="/inbox" class="btn ghost sm">Все <Icon n="arrow" s={14} /></Link>}>
      <div style={{ marginTop: 8 }}>
        {items.length === 0 && <Empty>{empty}</Empty>}
        {items.slice(0, limit).map((it) => <InboxRow it={it} s={s} />)}
      </div>
    </Card>
  );
}

function WorksCard({ list, title = 'Работы в ходу', limit = 8 }) {
  return (
    <Card title={title} pad0 right={<Link to="/works" class="btn ghost sm">Все работы <Icon n="arrow" s={14} /></Link>}>
      <div class="list" style={{ marginTop: 8 }}>{list.length === 0 ? <Empty>Нет работ</Empty> : list.slice(0, limit).map((w) => <WorkRow w={w} />)}</div>
    </Card>
  );
}

function Programs({ s }) {
  const c1 = workState(s, 'C1');
  const p4 = p4State(s);
  const gtm = Object.values(s.runs).find((r) => !r.chain && r.obj === 'gtm2027');
  const gn = gtm && gtm.tokens.map((k) => nodeOf(gtm.proc, k.n)).find(Boolean);
  const rep = Object.values(s.runs).filter((r) => r.proc === 'Б3' && r.status === 'active').length;
  const rows = [
    { t: 'Система ППД · блок 3', s: c1.exists ? (c1.finished ? 'Мероприятия выполнены, компенсация 102%' : `Стадия: ${c1.stages[c1.cur].title.toLowerCase()}`) : 'Сигнал: падение пластового давления, компенсация 84%', tone: c1.finished ? 'ok' : 'warn', href: c1.exists ? '/work/C1' : null, v: p4.k >= 1 ? '102%' : '84%' },
    { t: 'Программа ГТМ 2027', s: gn ? `${statusOf(gn)} · ${ROLES[gn.role]?.name}` : 'Утверждена', tone: 'info', href: gtm ? `/run/${gtm.id}` : null, v: 'проект' },
    { t: 'Ремонтный фонд', s: `Ремонтов в работе: ${rep}`, tone: 'info', href: '/works', v: String(fieldStats().repair) },
  ];
  return (
    <Card title="Программы и направления" pad0>
      <div class="list" style={{ marginTop: 8 }}>
        {rows.map((x) => (
          <a class="li" href={x.href ? '#' + x.href : undefined}>
            <span class="dot" style={{ width: 10, height: 10, background: x.tone === 'ok' ? 'var(--ok)' : x.tone === 'warn' ? 'var(--abai-ui-warning)' : 'var(--accent)' }} />
            <div class="grow"><div class="t">{x.t}</div><div class="s">{x.s}</div></div>
            <b class="num">{x.v}</b>
          </a>
        ))}
      </div>
    </Card>
  );
}

// ---------- Очередь «Требует действий» ----------
const TWIN_MODE = { prod: 'prod', plast: 'plast', infra: 'infra', well: 'well' };
const SEV = { high: 'var(--abai-ui-danger)', mid: 'var(--abai-ui-warning)', low: 'var(--abai-ui-success)' };
function SignalLine({ g, s, canTake }) {
  const onMap = `/field?mode=${TWIN_MODE[g.twin] || 'overview'}${g.obj && !g.obj.startsWith('pipe') ? `&sel=${g.obj}` : ''}`;
  return (
    <div class="qrow">
      <span class="dot" style={{ background: SEV[g.sev], width: 10, height: 10, marginTop: 6 }} />
      <div class="grow">
        <div class="t">{g.title}</div>
        <div class="s">{g.sub}</div>
        <div class="xs mu" style={{ marginTop: 3 }}>{g.src} · {fmtWhen(g.at, s.clock)}</div>
      </div>
      <div class="row" style={{ gap: 6, flexShrink: 0 }}>
        <Btn size="sm" href={'#' + onMap}>На карте</Btn>
        {g.starts && canTake ? <Btn kind="primary" size="sm" onClick={() => { mutate((x) => takeSignal(x, g.id)); go(`/work/${g.starts}`); }}>Взять в работу</Btn> : !canTake && <Badge tone="warn">у ЦИО</Badge>}
      </div>
    </div>
  );
}
function TakenLine({ g, s }) {
  return (
    <a class="qrow muted" href={'#' + (g.wid ? `/work/${g.wid}` : g.run ? `/run/${g.run.id}` : '/works')}>
      <span class="dot" style={{ background: 'var(--mu2)', width: 9, height: 9, marginTop: 6 }} />
      <div class="grow"><div class="t">{g.title}</div><div class="xs mu" style={{ marginTop: 2 }}>{g.src} · {fmtWhen(g.at, s.clock)}</div></div>
      <Badge tone="info">в работе</Badge>
    </a>
  );
}

// Карточка решения: суть и эффект; решение принимается в форме (с подписью)
function Decision({ it, s }) {
  const W = it.wid && WORKS[it.wid];
  let summary = null;
  if (it.wid === 'C1' && it.aid === 'a3') {
    const r4 = workState(s, 'C1').runs.find((r) => r.proc === 'Р4');
    const sel = P4.cells.filter((c) => (r4?.data.sel || P4.cells.map((x) => x.id)).includes(c.id));
    summary = `${sel.length} мероприятия · Δ нефть +${fmtNum(sel.reduce((a, c) => a + c.dQo, 0), 1)} т/сут · Δ вода ${sel.reduce((a, c) => a + c.dQw, 0)} м³/сут${sel.some((c) => c.krs) ? ' · 1 капитальный ремонт' : ''}`;
  }
  const to = it.kind === 'act' ? `/work/${it.wid}?act=${it.aid}` : `/task/${it.runId}/${it.nodeId}`;
  return (
    <div class="qrow">
      <span class="ticon appr" style={{ width: 30, height: 30 }}><Icon n="check" s={15} /></span>
      <div class="grow">
        <div class="t">{it.title}</div>
        <div class="s">{W ? W.title : it.work} · поступило {fmtWhen(it.since, s.clock)}</div>
        {summary && <div class="sum" style={{ marginTop: 6 }}>{summary}</div>}
      </div>
      <Btn kind="primary" size="sm" href={'#' + to}>Рассмотреть</Btn>
    </div>
  );
}

function ActionQueue({ tabs, height = 470 }) {
  const first = tabs.find((x) => x.n > 0) || tabs[0];
  const [tab, setTab] = useState(first.k);
  const cur = tabs.find((x) => x.k === tab) || first;
  return (
    <Card pad0 class="queue">
      <div class="qhead">
        <h3>Требует действий</h3>
        <Tabs value={cur.k} onChange={setTab} items={tabs.map((x) => [x.k, `${x.l} · ${x.n}`])} />
      </div>
      <div class="qbody" style={{ height }}>{cur.body}</div>
    </Card>
  );
}

function queueParts(s, me) {
  const all = signalsFor(s).sort((a, b) => b.at - a.at);
  const sig = all.filter((g) => !g.inWork);
  const taken = all.filter((g) => g.inWork);
  const inbox = inboxFor(s, me);
  const mineKeys = new Set(inbox.map((x) => x.wid || x.runId));
  const waiting = worksList(s).filter((w) => !w.finished && w.roles.includes(me) && !mineKeys.has(w.key));
  const L = {
    sig: (canTake) => <>{sig.length ? sig.map((g) => <SignalLine g={g} s={s} canTake={canTake} />) : <Empty>Новых сигналов нет</Empty>}{taken.length > 0 && <div class="qsub">Сигналы в работе · {taken.length}</div>}{taken.map((g) => <TakenLine g={g} s={s} />)}</>,
    inbox: (items, empty = 'Поручений нет') => (items.length ? items.map((it) => <InboxRow it={it} s={s} />) : <Empty>{empty}</Empty>),
    wait: waiting.length ? <div class="list">{waiting.map((w) => <WorkRow w={w} />)}</div> : <Empty>Нет работ, ожидающих других участников</Empty>,
  };
  return { sig, taken, inbox, waiting, L };
}

// ---------- Работы в ходу: таблица ----------
function WorksTable({ s, me, title = 'Работы в ходу' }) {
  const [tab, setTab] = useState('mine');
  const all = worksList(s).filter((w) => !w.finished);
  const list = all.filter((w) => tab === 'all' || w.roles.includes(me));
  const days = (t) => { const d = Math.max(0, Math.round((s.clock - t) / 86400000)); return d === 0 ? 'сегодня' : `${d} сут`; };
  return (
    <Card title={title} pad0 right={<div class="row" style={{ gap: 10 }}><Tabs value={tab} onChange={setTab} items={[['mine', `С моим участием · ${all.filter((w) => w.roles.includes(me)).length}`], ['all', `Все · ${all.length}`]]} /><Link to="/works" class="btn ghost sm">Реестр работ <Icon n="arrow" s={14} /></Link></div>}>
      <Table size="small" sx={{ mt: 1, '& td, & th': { borderColor: 'var(--line2)' }, '& th': { color: 'text.secondary', fontSize: 11.5, fontWeight: 650, textTransform: 'uppercase', letterSpacing: '.04em', bgcolor: 'var(--surface)' } }}>
        <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Работа</TableCell><TableCell>Ход</TableCell><TableCell>Сейчас</TableCell><TableCell>В работе</TableCell><TableCell>Участники</TableCell></TableRow></TableHead>
        <TableBody>
          {list.map((w) => (
            <TableRow hover sx={{ cursor: 'pointer' }} onClick={() => go(w.href)}>
              <TableCell sx={{ pl: 2.5, py: 1.25 }}><div style={{ fontWeight: 600, fontSize: 14 }}>{w.title}</div><div class="xs mu">{w.kind}</div></TableCell>
              <TableCell sx={{ width: 170 }}><WorkProgress w={w} /></TableCell>
              <TableCell sx={{ fontSize: 13 }}>{w.now}</TableCell>
              <TableCell sx={{ fontSize: 13, whiteSpace: 'nowrap' }}>{days(w.since)}</TableCell>
              <TableCell><div class="row" style={{ gap: 3 }}>{w.roles.slice(0, 5).map((r) => <Avatar role={r} s={22} />)}</div></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {list.length === 0 && <Empty>Нет работ</Empty>}
    </Card>
  );
}

const AssetCard = ({ mode = 'prod', h = 455, sub = 'Состояние фонда · клик по объекту открывает карточку' }) => (
  <Card title={`Актив · ${FIELD.name}`} sub={sub} pad0 right={<Link to="/field" class="btn ghost sm">Карта актива <Icon n="arrow" s={14} /></Link>}>
    <div style={{ padding: '10px 12px 12px' }}><Field3D mode={mode} height={h} /></div>
  </Card>
);
const Row2 = ({ children }) => <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1.15fr) minmax(0,1fr)', marginBottom: 18, alignItems: 'start' }}>{children}</div>;

// ---------- ЦИО: операционная картина актива ----------
function DeskCio() {
  const s = st.value;
  const m = deskMetrics(s);
  const q = queueParts(s, 'cio');
  return (
    <div class="page">
      <Head title="Операционная картина актива" />
      <MetricRow items={[m.prod, m.loss, m.compF, m.dev]} />
      <LossSummary s={s} />
      <Row2>
        <ActionQueue tabs={[{ k: 'sig', l: 'Новые сигналы', n: q.sig.length, body: q.L.sig(true) }, { k: 'inbox', l: 'Мои поручения', n: q.inbox.length, body: q.L.inbox(q.inbox) }, { k: 'wait', l: 'Ждут других', n: q.waiting.length, body: q.L.wait }]} />
        <AssetCard />
      </Row2>
      <WorksTable s={s} me="cio" />
    </div>
  );
}

// ---------- Департаменты ЭМГ: состояние актива и решения ----------
function DeskDzo() {
  const s = st.value;
  const m = deskMetrics(s);
  const q = queueParts(s, 'dzo');
  const appr = q.inbox.filter((x) => x.approval);
  const other = q.inbox.filter((x) => !x.approval);
  const dec = { label: 'Ждут моего решения', value: appr.length, to: '/inbox', tone: appr.length ? 'bad' : 'ok', foot: `согласования и утверждения · поручений ${other.length}`,
    why: appr.length ? appr.slice(0, 3).map((it) => ({ dot: 'var(--abai-ui-warning)', t: it.title, to: it.kind === 'act' ? `/work/${it.wid}?act=${it.aid}` : `/task/${it.runId}/${it.nodeId}` })) : [{ dot: 'var(--ok)', t: 'Решений не требуется' }] };
  return (
    <div class="page">
      <Head title="Состояние актива" />
      <MetricRow items={[m.prod, dec, m.compF, m.loss]} />
      <LossSummary s={s} />
      <Row2>
        <ActionQueue tabs={[
          { k: 'dec', l: 'Ждут решения', n: appr.length, body: appr.length ? appr.map((it) => <Decision it={it} s={s} />) : <Empty>Решений не требуется</Empty> },
          { k: 'inbox', l: 'Поручения', n: other.length, body: q.L.inbox(other) },
          { k: 'sig', l: 'Сигналы актива', n: q.sig.length, body: q.L.sig(false) },
          { k: 'wait', l: 'Ждут других', n: q.waiting.length, body: q.L.wait },
        ]} />
        <div class="col" style={{ gap: 18 }}>
          <Programs s={s} />
          <AssetCard h={262} sub="Состояние фонда" />
        </div>
      </Row2>
      <WorksTable s={s} me="dzo" />
    </div>
  );
}

// ---------- НГДУ: промысел на сегодня ----------
function DeskNgdu() {
  const s = st.value;
  const m = deskMetrics(s);
  const q = queueParts(s, 'ngdu');
  return (
    <div class="page">
      <Head title="Промысел на сегодня" />
      <MetricRow items={[m.prod, m.fund, m.dev, m.meas]} />
      <Row2>
        <ActionQueue tabs={[{ k: 'inbox', l: 'Задания', n: q.inbox.length, body: q.L.inbox(q.inbox, 'Заданий нет') }, { k: 'sig', l: 'Сигналы промысла', n: q.sig.length, body: q.L.sig(false) }, { k: 'wait', l: 'Ждут других', n: q.waiting.length, body: q.L.wait }]} />
        <AssetCard sub={`${FIELD.ngdu} · фонд и замеры`} />
      </Row2>
      <WorksTable s={s} me="ngdu" />
    </div>
  );
}

// ---------- КМГ: портфель ----------
function DeskKmg() {
  const s = st.value;
  const m = deskMetrics(s);
  const q = queueParts(s, 'kmg');
  const ctrl = worksList(s).filter((w) => !w.finished);
  return (
    <div class="page">
      <Head title="Портфель · АО «Эмбамунайгаз»" />
      {isSpr() ? <div class="grid g4" style={{ marginBottom: 18 }}>{kpis('kmg', s).map((k) => <Kpi {...k} />)}</div> : <MetricRow items={[m.prod, m.loss, m.compF, m.dev]} />}
      <LossSummary s={s} />
      <Row2>
        <ActionQueue tabs={[{ k: 'inbox', l: 'Ждёт решения КМГ', n: q.inbox.length, body: q.L.inbox(q.inbox, 'Решений не требуется') }, { k: 'ctrl', l: 'Работы ДЗО', n: ctrl.length, body: <div class="list">{ctrl.map((w) => <WorkRow w={w} />)}</div> }, { k: 'sig', l: 'Сигналы актива', n: q.sig.length, body: q.L.sig(false) }]} />
        <AssetCard mode="overview" sub="Восточный Молдабек · пилот ЦД" />
      </Row2>
      <WorksTable s={s} me="kmg" title="Работы ДЗО" />
    </div>
  );
}

// ---------- КМГИ, проектный институт ----------
function DeskExpert({ title }) {
  const s = st.value;
  const me = role.value;
  const q = queueParts(s, me);
  const models = Object.values(OBJ).filter((o) => o.kind === 'model' || (me === 'pi' && o.id === 'w4530'));
  const mine = worksList(s).filter((w) => !w.finished && w.roles.includes(me));
  const ms = [
    { label: me === 'kmgi' ? 'Экспертизы и поручения' : 'Поручения', value: q.inbox.length, to: '/inbox', tone: q.inbox.length ? 'warn' : 'ok', foot: 'срок экспертизы — 5 рабочих дней', why: q.inbox.slice(0, 3).map((it) => ({ dot: 'var(--abai-ui-warning)', t: it.title, to: it.kind === 'act' ? `/work/${it.wid}?act=${it.aid}` : `/task/${it.runId}/${it.nodeId}` })) },
    { label: 'Работы с моим участием', value: mine.length, to: '/works', foot: 'в ходу по активу', why: mine.slice(0, 3).map((w) => ({ dot: 'var(--accent)', t: w.title, to: w.href })) },
    { label: 'Модели на сопровождении', value: models.length, foot: 'актуализация и адаптация', why: models.slice(0, 3).map((o) => ({ dot: 'var(--ai)', t: o.name })) },
    { label: 'Средний срок рассмотрения', value: '3,2', unit: 'сут', tone: 'ok', foot: 'норматив 5 сут · за квартал', why: [{ dot: 'var(--ok)', t: 'Просроченных экспертиз нет' }] },
  ];
  return (
    <div class="page">
      <Head title={title} />
      <MetricRow items={ms} />
      <Row2>
        <ActionQueue tabs={[{ k: 'inbox', l: me === 'kmgi' ? 'Экспертизы' : 'Поручения', n: q.inbox.length, body: q.L.inbox(q.inbox) }, { k: 'wait', l: 'Ждут других', n: q.waiting.length, body: q.L.wait }]} />
        <Card title="Модели и проекты" pad0>
          <div class="list" style={{ marginTop: 8 }}>
            {models.map((o) => {
              const r = Object.values(s.runs).find((x) => x.obj === o.id && x.status === 'active');
              const n = r && r.tokens.map((k) => nodeOf(r.proc, k.n)).find(Boolean);
              return <a class="li" href={r ? `#/run/${r.id}` : undefined}><span class="ticon"><Icon n="plast" /></span><div class="grow"><div class="t">{o.name}</div><div class="s">{o.sub}{n ? ` · ${statusOf(n).toLowerCase()}` : ''}</div></div></a>;
            })}
          </div>
        </Card>
      </Row2>
      <WorksTable s={s} me={me} />
    </div>
  );
}

// ---------- Подрядчик: кабинет заявок ----------
export function contractorOrders(s) {
  const out = [];
  for (const wid of WORK_ORDER) {
    for (const oid of Object.keys(WORKS[wid].orders)) {
      const O = WORKS[wid].orders[oid];
      const os = orderStatus(s, wid, oid);
      if (!os || !os.visible) continue;
      const ready = os.acts.find((a) => a.ready && a.role === 'contractor');
      const steps = [O.first, ...O.statuses.map((x) => x[1])];
      const idx = steps.indexOf(os.status);
      const t0 = Math.min(...os.acts.map((a) => a.since || a.t || Infinity));
      const ev = [];
      for (const a of os.acts) if (a.done) ev.push({ t: a.t, role: a.role, t1: a.title });
      out.push({ key: wid + oid, title: O.title, obj: objOf(O.obj).name, kind: 'Ремонт скважин', status: os.status, href: `/order/${wid}/${oid}`, need: ready ? ready.btn : null, needT: ready?.title, done: os.done, since: ready?.since, t0, stages: steps.map((t, i) => ({ title: t, done: i < idx || (os.done && i === idx), cur: i === idx && !os.done })), ev, wait: !ready && !os.done });
    }
  }
  for (const r of Object.values(s.runs)) {
    if (r.chain) continue;
    const k = r.tokens.find((x) => !x.join && nodeOf(r.proc, x.n)?.role === 'contractor');
    const part = r.hist.some((h) => h.role === 'contractor');
    if (!k && !part) continue;
    const n = k && nodeOf(r.proc, k.n);
    const total = procStats(PROC[r.proc]).steps;
    const ev = r.hist.filter((h) => h.code && h.role === 'contractor').map((h) => ({ t: h.t, role: 'contractor', t1: nodeOf(r.proc, h.n)?.title }));
    out.push({ key: r.id, title: r.title, obj: objOf(r.obj).name, kind: procName(r.proc), status: n ? 'Требуется действие' : r.status === 'done' ? 'Закрыта' : 'У заказчика', href: k ? `/task/${r.id}/${n.id}` : `/run/${r.id}`, need: n ? n.title : null, needT: n?.title, done: r.status === 'done', since: k?.t, t0: r.started || r.hist[0]?.t, progress: { done: r.hist.filter((h) => h.code).length, total }, ev, wait: !n && r.status !== 'done' });
  }
  return out;
}

function DeskContractor() {
  const s = st.value;
  const orders = contractorOrders(s);
  const need = orders.filter((o) => o.need);
  const act = orders.filter((o) => !o.done);
  const [tab, setTab] = useState(need.length ? 'need' : 'all');
  const list = orders.filter((o) => tab === 'all' || (tab === 'need' ? o.need : tab === 'wait' ? o.wait : o.done));
  const krs = orders.find((o) => o.key === 'C1krs');
  const brig = [
    { n: 'КРС-4', st: !krs ? 'свободна · окно с 03.12' : krs.status === 'Новая' ? 'резерв под нагн. скв. 2244' : krs.done ? 'свободна' : krs.status === 'Запланирована' ? 'переезд на нагн. скв. 2244' : 'нагн. скв. 2244 · КРС', tone: krs && !krs.done ? 'var(--accent)' : 'var(--abai-ui-success)' },
    { n: 'КРС-2', st: 'скв. 1405 · капитальный ремонт', tone: 'var(--accent)' },
    { n: 'ТРС-3', st: 'скв. 1088 · текущий ремонт', tone: 'var(--accent)' },
    { n: 'ТРС-1', st: 'переезд · 6 км', tone: 'var(--abai-ui-warning)' },
    { n: 'ZJ-40', st: 'скв. 4521 · бурение горизонтального участка', tone: 'var(--accent)' },
  ];
  const feed = orders.flatMap((o) => [{ t: o.t0, t1: 'Поступила заявка от АО «Эмбамунайгаз»', o }, ...o.ev.map((e) => ({ ...e, o }))]).filter((e) => e.t && isFinite(e.t)).sort((a, b) => b.t - a.t).slice(0, 8);
  const due = (o) => (o.since ? fmtWhen(o.since + 24 * 3600000, s.clock) : '—');
  const ms = [
    { label: 'Требуют действия', value: need.length, tone: need.length ? 'bad' : 'ok', foot: 'принять, отчитаться, подписать', why: need.slice(0, 3).map((o) => ({ dot: 'var(--abai-ui-warning)', t: `${o.title}: ${o.need.toLowerCase()}`, to: o.href })) },
    { label: 'Заявки в работе', value: act.length, foot: 'заказчик — АО «Эмбамунайгаз»', parts: [{ l: 'Требуют действия', n: need.length, c: 'var(--abai-ui-warning)', to: '/' }, { l: 'У заказчика', n: act.length - need.length, c: '#5b6ee8', to: '/' }].filter((x) => x.n), why: [{ dot: 'var(--abai-ui-warning)', t: 'Требуют действия', v: String(need.length) }, { dot: '#5b6ee8', t: 'На стороне заказчика', v: String(act.length - need.length) }] },
    { label: 'Бригады на объектах', value: brig.filter((b) => !/свободна|переезд/.test(b.st)).length, unit: `из ${brig.length}`, foot: 'данные с агрегатов АПК ДЭЛ-140/150 онлайн', why: brig.slice(0, 3).map((b) => ({ dot: b.tone, t: `${b.n} · ${b.st}` })) },
    { label: 'Акты на подписании', value: orders.filter((o) => o.need && /акт/i.test(o.needT || '')).length, foot: 'АВР формируется по факту операций · АВР+', why: [{ dot: 'var(--mu)', t: 'Подписание ЭЦП в кабинете' }] },
  ];
  return (
    <div class="page">
      <Head title="Заявки АО «Эмбамунайгаз»" />
      <MetricRow items={ms} />
      <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)', alignItems: 'start' }}>
        <Card title="Заявки" pad0 right={<Tabs value={tab} onChange={setTab} items={[['need', `Требуют действия · ${need.length}`], ['wait', `У заказчика · ${orders.filter((o) => o.wait).length}`], ['done', `Закрытые · ${orders.filter((o) => o.done).length}`], ['all', `Все · ${orders.length}`]]} />}>
          <Table size="small" className="tbl" style={{ marginTop: 8 }}>
            <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Заявка</TableCell><TableCell>Этапы</TableCell><TableCell>Статус</TableCell><TableCell>Что требуется</TableCell><TableCell>Срок</TableCell></TableRow></TableHead>
            <TableBody>
              {list.map((o) => (
                <TableRow className="click" onClick={() => go(o.href)}>
                  <TableCell sx={{ pl: 2.5, minWidth: 230 }}><b>{o.title}</b><div class="xs mu">{o.kind}</div></TableCell>
                  <TableCell sx={{ width: 130 }}>{o.stages ? <StageBar stages={o.stages} compact /> : <WorkProgress w={{ progress: o.progress }} />}</TableCell>
                  <TableCell><Badge tone={o.need ? 'warn' : o.done ? 'ok' : 'line'}>{o.status}</Badge></TableCell>
                  <TableCell className="small" sx={{ maxWidth: 220 }}>{o.need || <span class="mu">ожидает заказчика</span>}</TableCell>
                  <TableCell className="small" sx={{ whiteSpace: 'nowrap' }}>{o.need ? due(o) : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {list.length === 0 && <Empty>Заявок нет</Empty>}
        </Card>
        <div class="col" style={{ gap: 18 }}>
          <Card title="Лента заявок" sub="поступление и смена статусов" pad0>
            <div class="list" style={{ marginTop: 6 }}>
              {feed.map((e) => (
                <a class="li" href={'#' + e.o.href} style={{ padding: '9px 18px', alignItems: 'flex-start' }}>
                  {e.role ? <Avatar role={e.role} s={26} /> : <span class="ticon" style={{ width: 26, height: 26 }}><Icon n="bell" s={13} /></span>}
                  <div class="grow"><div class="small b">{e.t1}</div><div class="xs mu">{e.o.title} · {fmtWhen(e.t, s.clock)}</div></div>
                </a>
              ))}
            </div>
          </Card>
          <Card title="Бригады" sub="ABAI Цифровой мониторинг ТКРС · ИС УТО" pad0>
            <div class="list" style={{ marginTop: 6 }}>
              {brig.map((b) => <div class="li" style={{ padding: '9px 18px' }}><span class="dot" style={{ background: b.tone, width: 9, height: 9 }} /><div class="grow"><div class="small b">{b.n}</div><div class="xs mu">{b.st}</div></div></div>)}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function RefProcs() {
  const r = role.value;
  return (
    <Card title="Мои процессы по регламенту" sub="Справка · процессы TO-BE, в которых у роли есть шаги" pad0 style={{ marginTop: 18 }}>
      <div class="list" style={{ marginTop: 8 }}>
        {procsOfRole(r).map((code) => {
          const p = PROC[code];
          const my = p.nodes.filter((n) => n.kind === 'task' && n.role === r).length;
          return (
            <a class="li" href={`#/process/${encodeURIComponent(code)}`}>
              <span class="bdg info" style={{ minWidth: 46, justifyContent: 'center' }}>{code}</span>
              <div class="grow"><div class="t">{procName(code)}</div><div class="s">{my} {my === 1 ? 'шаг' : my < 5 ? 'шага' : 'шагов'} роли из {procStats(p).steps}</div></div>
              <Icon n="chev" s={16} c="var(--mu2)" />
            </a>
          );
        })}
      </div>
    </Card>
  );
}

function DeskBody() {
  switch (role.value) {
    case 'cio': return <DeskCio />;
    case 'dzo': return <DeskDzo />;
    case 'ngdu': return <DeskNgdu />;
    case 'contractor': return <DeskContractor />;
    case 'kmg': return <DeskKmg />;
    case 'kmgi': return <DeskExpert title="Экспертизы и модели" />;
    default: return <DeskExpert title="Проекты и модели" />;
  }
}

export function Desk() {
  return <>{DeskBody()}{isSpr() && <div class="page" style={{ paddingTop: 0 }}><RefProcs /></div>}</>;
}
