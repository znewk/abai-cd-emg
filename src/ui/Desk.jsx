// Рабочие столы ролей: состояние актива и мои дела — без схем процессов
import { Card, Kpi, Badge, Btn, Avatar, Link, Empty, fmtWhen, fmtNum, isSpr } from './kit.jsx';
import { Icon } from './icons.jsx';
import { Field3D } from './Field3D.jsx';
import { kpis } from './Home.jsx';
import { ROLES, PROC, procName, procStats, procsOfRole } from '../data/catalog.js';
import { st, role } from '../state.js';
import { nodeOf } from '../engine/exec.js';
import { FIELD, P4, fieldStats } from '../data/field.js';
import { OBJ } from '../data/story.js';
import { WORKS, WORK_ORDER, workState, orderStatus, inboxFor } from '../data/works.js';
import { SignalFeed, InboxRow, WorkRow, worksList, performAct, StageBar } from './Work.jsx';
import { statusOf } from './Task.jsx';
import { p4State } from './chain.js';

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

// Карточка решения: суть и эффект, решение — одной кнопкой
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
    <div class="decision">
      <div class="grow">
        <div class="t">{it.title}</div>
        <div class="s">{W ? W.title : it.work} · поступило {fmtWhen(it.since, s.clock)}</div>
        {summary && <div class="sum">{summary}</div>}
      </div>
      <div class="row" style={{ gap: 8 }}>
        <Btn size="sm" href={'#' + to}>Открыть</Btn>
        {it.kind === 'act' && <Btn kind="primary" size="sm" icon="check" onClick={() => performAct(it.wid, it.aid)}>{WORKS[it.wid].acts[it.aid].btn}</Btn>}
      </div>
    </div>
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
            <span class="dot" style={{ width: 10, height: 10, background: x.tone === 'ok' ? '#128458' : x.tone === 'warn' ? '#e7a01b' : '#1f5fd1' }} />
            <div class="grow"><div class="t">{x.t}</div><div class="s">{x.s}</div></div>
            <b class="num">{x.v}</b>
          </a>
        ))}
      </div>
    </Card>
  );
}

// ---------- ЦИО: операционная картина актива ----------
function DeskCio() {
  const s = st.value;
  const inbox = inboxFor(s, 'cio');
  const works = worksList(s).filter((w) => !w.finished);
  return (
    <div class="page">
      <Head title="Операционная картина актива" />
      <div class="grid g4" style={{ marginBottom: 18 }}>{kpis('cio', s).map((k) => <Kpi {...k} />)}</div>
      <div class="grid g21" style={{ marginBottom: 18 }}>
        <Card title={`Актив · ${FIELD.name}`} sub="Состояние фонда по данным ЦД добычи" pad0 right={<Link to="/field" class="btn ghost sm">Карта актива <Icon n="arrow" s={14} /></Link>}>
          <div style={{ padding: '12px 14px 14px' }}><Field3D mode="prod" height={470} /></div>
        </Card>
        <Card title="Сигналы" sub="Выявлено системой" pad0><SignalFeed canTake limit={6} /></Card>
      </div>
      <div class="grid g21">
        <WorksCard list={works} />
        <InboxCard items={inbox} s={s} title="Мои поручения" />
      </div>
    </div>
  );
}

// ---------- Департаменты ЭМГ: состояние актива и решения ----------
function DeskDzo() {
  const s = st.value;
  const inbox = inboxFor(s, 'dzo');
  const appr = inbox.filter((x) => x.approval);
  const other = inbox.filter((x) => !x.approval);
  const ks = kpis('dzo', s);
  ks[1] = { label: 'Ждут моего решения', value: appr.length, foot: `поручений: ${other.length}`, tone: appr.length ? 'bad' : '' };
  return (
    <div class="page">
      <Head title="Состояние актива" />
      <div class="grid g4" style={{ marginBottom: 18 }}>{ks.map((k) => <Kpi {...k} />)}</div>
      <div class="grid g21" style={{ marginBottom: 18 }}>
        <Card title="Ждёт моего решения" pad0>
          <div class="col" style={{ gap: 0, marginTop: 8 }}>{appr.length === 0 ? <Empty>Решений не требуется</Empty> : appr.map((it) => <Decision it={it} s={s} />)}</div>
        </Card>
        <Programs s={s} />
      </div>
      <div class="grid g21">
        <Card title={`Актив · ${FIELD.name}`} pad0 right={<Link to="/field" class="btn ghost sm">Карта актива <Icon n="arrow" s={14} /></Link>}>
          <div style={{ padding: '12px 14px 14px' }}><Field3D mode="blk" focus="blk" layer="pres" presK={p4State(s).k} cells height={420} /></div>
        </Card>
        <InboxCard items={other} s={s} title="Поручения" empty="Поручений нет" />
      </div>
    </div>
  );
}

// ---------- НГДУ: промысел на сегодня ----------
function DeskNgdu() {
  const s = st.value;
  const inbox = inboxFor(s, 'ngdu');
  return (
    <div class="page">
      <Head title="Промысел на сегодня" />
      <div class="grid g4" style={{ marginBottom: 18 }}>{kpis('ngdu', s).map((k) => <Kpi {...k} />)}</div>
      <div class="grid g21" style={{ marginBottom: 18 }}>
        <InboxCard items={inbox} s={s} title="Задания на сегодня" empty="Заданий нет" />
        <Card title="Сигналы промысла" pad0><SignalFeed limit={4} /></Card>
      </div>
      <Card title={`Фонд · ${FIELD.name}`} pad0><div style={{ padding: '12px 14px 14px' }}><Field3D mode="prod" height={440} /></div></Card>
    </div>
  );
}

// ---------- Подрядчик: мои заявки ----------
export function contractorOrders(s) {
  const out = [];
  for (const wid of WORK_ORDER) {
    for (const oid of Object.keys(WORKS[wid].orders)) {
      const os = orderStatus(s, wid, oid);
      if (!os || !os.visible) continue;
      const ready = os.acts.find((a) => a.ready && a.role === 'contractor');
      out.push({ title: WORKS[wid].orders[oid].title, status: os.status, href: `/order/${wid}/${oid}`, need: ready ? ready.btn : null, done: os.done, since: ready?.since });
    }
  }
  for (const r of Object.values(s.runs)) {
    if (r.chain) continue;
    const k = r.tokens.find((x) => !x.join && nodeOf(r.proc, x.n)?.role === 'contractor');
    const part = r.hist.some((h) => h.role === 'contractor');
    if (!k && !part) continue;
    const n = k && nodeOf(r.proc, k.n);
    out.push({ title: r.title, status: n ? 'Требуется действие' : r.status === 'done' ? 'Закрыта' : 'У заказчика', href: k ? `/task/${r.id}/${n.id}` : `/run/${r.id}`, need: n ? n.title : null, done: r.status === 'done', since: k?.t });
  }
  return out;
}

function DeskContractor() {
  const s = st.value;
  const orders = contractorOrders(s);
  const need = orders.filter((o) => o.need);
  return (
    <div class="page">
      <Head title="Мои заявки" />
      <div class="grid g4" style={{ marginBottom: 18 }}>
        <Kpi label="Требуют действия" value={need.length} tone={need.length ? 'bad' : ''} foot="принять, отчитаться, подписать" />
        <Kpi label="Заявок в работе" value={orders.filter((o) => !o.done).length} foot="АО «Эмбамунайгаз»" />
        <Kpi label="Данные с агрегатов" value="онлайн" foot="АПК ДЭЛ-140/150 · суточные сводки" />
        <Kpi label="Акты" value="АВР+" foot="формируются по факту операций" />
      </div>
      <Card title="Заявки" pad0>
        <table class="tbl" style={{ marginTop: 8 }}>
          <thead><tr><th>Заявка</th><th>Статус</th><th>Что требуется</th><th /></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr class="click" onClick={() => (location.hash = '#' + o.href)}>
                <td class="b">{o.title}</td>
                <td><Badge tone={o.need ? 'warn' : o.done ? 'ok' : 'line'}>{o.status}</Badge></td>
                <td class="small">{o.need || <span class="mu">—</span>}</td>
                <td class="r">{o.need && <Btn kind="primary" size="sm" href={'#' + o.href}>Открыть</Btn>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

// ---------- КМГ: портфель ----------
function DeskKmg() {
  const s = st.value;
  const inbox = inboxFor(s, 'kmg');
  return (
    <div class="page">
      <Head title="Портфель · АО «Эмбамунайгаз»" />
      <div class="grid g4" style={{ marginBottom: 18 }}>{kpis('kmg', s).map((k) => <Kpi {...k} />)}</div>
      <div class="grid g21" style={{ marginBottom: 18 }}>
        <WorksCard list={worksList(s).filter((w) => !w.finished)} title="Работы ДЗО" />
        <InboxCard items={inbox} s={s} title="Ждёт решения КМГ" empty="Решений не требуется" />
      </div>
      <Card title={`Актив · ${FIELD.name}`} pad0><div style={{ padding: '12px 14px 14px' }}><Field3D mode="overview" height={440} /></div></Card>
    </div>
  );
}

// ---------- КМГИ, проектный институт: очередь работ ----------
function DeskExpert({ title }) {
  const s = st.value;
  const me = role.value;
  const inbox = inboxFor(s, me);
  const works = worksList(s).filter((w) => w.roles.includes(me));
  const models = Object.values(OBJ).filter((o) => o.kind === 'model' || (me === 'pi' && o.id === 'w4530'));
  return (
    <div class="page">
      <Head title={title} />
      <div class="grid g21" style={{ marginBottom: 18 }}>
        <InboxCard items={inbox} s={s} title={me === 'kmgi' ? 'Экспертизы и поручения' : 'Поручения'} />
        <Card title="Модели и проекты" pad0>
          <div class="list" style={{ marginTop: 8 }}>
            {models.map((o) => {
              const r = Object.values(s.runs).find((x) => x.obj === o.id && x.status === 'active');
              return <a class="li" href={r ? `#/run/${r.id}` : undefined}><span class="ticon"><Icon n="plast" /></span><div class="grow"><div class="t">{o.name}</div><div class="s">{o.sub}</div></div></a>;
            })}
          </div>
        </Card>
      </div>
      <WorksCard list={works} title="Работы с моим участием" />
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
              <Icon n="chev" s={16} c="#94a1b4" />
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
