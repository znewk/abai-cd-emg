// Работы, поручения, заявки и входящие — прикладной слой поверх регламента
import { useState } from 'preact/hooks';
import { Card, Badge, Btn, Avatar, Link, Empty, Tabs, DocChip, fmtWhen, fmtDur, fmtNum, Spr, isSpr } from './kit.jsx';
import { Icon } from './icons.jsx';
import { formFor, Options, AiBlock, AutoResults, Facts, heroWellFacts, HeroCharts, DESIGN } from './forms.jsx';
import { Map3D, IsoLegend, OptRun, CellTable, CellsExplorer } from './forms_r4.jsx';
import { aiOf, ROLES, procName } from '../data/catalog.js';
import { aiOut } from './aiout.jsx';
import { nodeOf } from '../engine/exec.js';
import { st, role, mutate, toast, setRole } from '../state.js';
import { go } from '../router.js';
import { objOf } from '../data/story.js';
import { WELL, P4 } from '../data/field.js';
import { Field3D } from './Field3D.jsx';
import { StatusTrail, statusOf, Steps } from './Task.jsx';
import { RouteMap, collect } from './Run.jsx';
import { PROC } from '../data/catalog.js';
import { WORKS, WORK_ORDER, workState, orderStatus, inboxFor, runAct, takeSignal, signalsFor } from '../data/works.js';

// ---------- Выполнение поручения ----------
function specArgs(run, node, s, vals) {
  const f0 = formFor({ run, node, s, v: vals || {} });
  const v = vals || f0.init || {};
  const f = vals ? f0 : formFor({ run, node, s, v });
  const a = (f.actions || [])[0] || {};
  return { decision: a.decision ? a.decision(v) : undefined, choices: a.choices ? a.choices(v) : undefined, data: a.data ? a.data(v) : undefined, dur: a.dur };
}

export function readyAll(s) {
  const out = [];
  for (const wid of WORK_ORDER) {
    const ws = workState(s, wid);
    if (ws.exists) for (const a of ws.ready) out.push({ wid, ...a });
  }
  return out;
}

export function performAct(wid, aid, vals) {
  const me = role.value;
  const before = new Set(readyAll(st.value).map((a) => a.wid + a.id));
  mutate((s) => runAct(s, wid, aid, { role: me, firstVals: vals, specOf: specArgs }));
  const after = readyAll(st.value);
  const fresh = after.filter((a) => !before.has(a.wid + a.id));
  const next = fresh.find((a) => a.role !== me) || fresh[0];
  if (next) {
    const nr = next.role;
    const to = linkOfAct(next.wid, next.id, nr);
    toast({ role: nr, title: nr === me ? 'Следующее поручение у вас' : `Передано: ${ROLES[nr].name}`, text: next.title, actionLabel: 'Открыть', action: () => { setRole(nr); go(to); }, ms: 12000 });
    if (nr === me) { go(to); return; }
  } else {
    // Новых поручений нет — показываем, у кого работа сейчас (параллельные ветки, ожидание)
    const ws = workState(st.value, wid);
    const other = ws.ready.find((a) => a.role !== me) || ws.ready[0];
    const w = ws.waiting[0];
    if (other) {
      toast({ role: other.role, title: `Выполнено · ждёт: ${ROLES[other.role].name}`, text: other.title, actionLabel: 'Открыть', action: () => { setRole(other.role); go(linkOfAct(wid, other.id, other.role)); }, ms: 12000 });
    } else {
      toast({ role: me, title: ws.finished ? 'Работа завершена' : 'Выполнено', text: w ? `Ожидает: ${w.waiting}` : WORKS[wid].title, ms: 7000 });
    }
  }
  const own = WORKS[wid].acts[aid];
  go(me === 'contractor' ? (own.order ? `/order/${wid}/${own.order}` : '/') : `/work/${wid}`);
}

export function linkOfAct(wid, aid, r) {
  const a = WORKS[wid].acts[aid];
  if (a.order && r === 'contractor') return `/order/${wid}/${a.order}`;
  return `/work/${wid}?act=${aid}`;
}

// ---------- Форма поручения ----------
function Blocks({ run, node, s, f, vals, set }) {
  return f.blocks.map((b) => {
    let body = b.body;
    if (typeof body === 'function') body = body(set, vals);
    if (b.auto) { if (!run.hist.some((h) => h.code && (h.auto || h.ext))) return null; body = <AutoResults run={run} s={s} />; }
    if (b.ai || b.aiFrom) {
      const refs = (b.ai ? aiOf(run.proc, node.code).map((a) => ({ a, proc: run.proc, code: node.code, chain: run.chain }))
        : b.aiFrom.flatMap(([p, c]) => aiOf(p, c).map((a) => ({ a, proc: p, code: c, chain: run.chain }))))
        .filter((x) => isSpr() || aiOut(x.chain, x.proc, x.code, x.a.code));
      if (!refs.length) return null;
      body = <AiBlock refs={refs} />;
    }
    const h = (b.ai || b.aiFrom) && !isSpr() ? 'Результат ИИ' : b.h;
    return <div class="fblock"><h4><Icon n={b.icon || 'doc'} s={15} />{h}</h4>{body}</div>;
  });
}

export function ActForm({ wid, act }) {
  const s = st.value;
  const [v, setV] = useState(null);
  const run = act.run, node = act.node;
  const f0 = formFor({ run, node, s, v: v || {} });
  const vals = v || f0.init || {};
  const f = formFor({ run, node, s, v: vals });
  const set = (k, x) => setV(typeof k === 'object' ? { ...vals, ...k } : { ...vals, [k]: x });
  return (
    <section class="card actcard">
      <div class="acthd">
        <span class="ticon"><Icon n={act.approval ? 'check' : 'hand'} /></span>
        <div class="grow">
          <div class="xs mu b" style={{ textTransform: 'uppercase', letterSpacing: '.05em' }}>{act.approval ? 'Требуется ваше решение' : 'Требуется от вас'}</div>
          <h3 style={{ fontSize: 18, marginTop: 2 }}>{act.title}</h3>
          <div class="xs mu" style={{ marginTop: 2 }}>поступило {fmtWhen(act.since, s.clock)}</div>
        </div>
      </div>
      {f.lead && <div class="fblock" style={{ background: '#f8fafe' }}><p style={{ fontSize: 15, color: '#3f4f68' }}>{f.lead}</p></div>}
      <Blocks run={run} node={node} s={s} f={f} vals={vals} set={set} />
      {f.decisionItems && <div class="fblock"><h4><Icon n="flow" s={15} />Решение</h4><Options value={vals.dec} onChange={(x) => set('dec', x)} items={f.decisionItems} /></div>}
      <div class="actbar">
        <Btn kind="primary" size="lg" icon="check" onClick={() => performAct(wid, act.id, vals)}>{act.btn}</Btn>
      </div>
      <Spr><ActRegulation wid={wid} aid={act.id} /></Spr>
    </section>
  );
}

// ---------- Справка: регламент под поручением и маршрут процесса ----------
function ActRegulation({ wid, aid }) {
  const a = WORKS[wid].acts[aid];
  return (
    <div class="fblock" style={{ background: '#fafbfe', borderRadius: '0 0 var(--r) var(--r)' }}>
      <h4><Icon n="list" s={15} />Шаги регламента, которые закрывает поручение</h4>
      <div class="col" style={{ gap: 6 }}>
        {a.do.map((x) => {
          const [p, c] = x.split(':');
          const n = PROC[p]?.nodes.find((y) => y.code === c);
          return (
            <div class="row small" style={{ alignItems: 'flex-start' }}>
              <a class="bdg info" href={`#/process/${encodeURIComponent(p)}?step=${encodeURIComponent(c)}`} style={{ minWidth: 70, justifyContent: 'center' }}>{p} {c}</a>
              <div class="grow">{n?.title}<div class="xs mu">{ROLES[n?.role]?.name || 'Внешние'} · {n?.type === 'serviceTask' ? 'выполняет система' : n?.type === 'manualTask' ? 'ручная операция' : 'действие в системе'}</div></div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function RefProcess({ wid, s }) {
  const ws = workState(s, wid);
  if (!ws.exists) return null;
  const items = collect(s, { chain: wid });
  const main = ws.runs.find((r) => r.proc === (WORKS[wid].startAt.proc)) || ws.runs[0];
  return (
    <>
      <Card title="Маршрут процесса" sub={`Справка · процессы ${[...new Set(ws.runs.map((r) => r.proc))].join(' → ')}: выполненные, текущие и следующие шаги регламента TO-BE`} style={{ marginBottom: 18 }}>
        <RouteMap items={items} s={s} />
        <div class="row wrap small mu" style={{ gap: 16, marginTop: 10 }}>
          <span class="row gap6"><span class="rstep done" style={{ width: 22, minHeight: 14, padding: 0 }} />выполнено</span>
          <span class="row gap6"><span class="rstep cur" style={{ width: 22, minHeight: 14, padding: 0 }} />выполняется</span>
          <span class="row gap6"><span class="rstep next" style={{ width: 22, minHeight: 14, padding: 0 }} />далее по регламенту</span>
          <span class="row gap6"><Icon n="gear" s={14} />шаг выполняет система</span>
        </div>
      </Card>
      <Card title="История и следующие шаги" sub="Справка · все шаги регламента по цепочке процессов"><Steps run={main} s={s} /></Card>
    </>
  );
}

// ---------- Стадии ----------
export function StageBar({ stages, compact, selected = null, onSelect }) {
  return (
    <div class={`stagebar ${compact ? 'compact' : ''} ${onSelect ? 'nav' : ''}`}>
      {stages.map((x, i) => (
        <div class={`sb ${x.done ? 'done' : x.cur ? 'cur' : ''} ${selected === i ? 'picked' : ''}`} onClick={onSelect ? () => onSelect(i) : undefined} title={onSelect ? `Открыть этап «${x.title}»` : undefined}>
          <span class="n">{x.done ? <Icon n="check" s={compact ? 11 : 14} c="#fff" w={2.6} /> : i + 1}</span>
          {!compact && <span class="t">{x.title}</span>}
        </div>
      ))}
    </div>
  );
}

function ActLine({ a, s }) {
  const r = ROLES[a.role];
  return (
    <div class="actline">
      <span class={`dot ${a.done ? 'ok' : a.ready ? 'cur' : a.waiting ? 'wait' : ''}`} />
      <div class="grow">
        <div class="small" style={{ fontWeight: a.ready ? 600 : 450 }}>{a.title}</div>
        <div class="xs mu">{r?.name} · {a.done ? `выполнено ${fmtWhen(a.t, s.clock)}` : a.ready ? `${statusOf({ title: a.title })} с ${fmtWhen(a.since, s.clock)}` : a.waiting ? `ожидает: ${a.waiting.toLowerCase()}` : 'впереди'}</div>
      </div>

    </div>
  );
}

// Содержание стадий для всех участников (только просмотр)
function StageContent({ wid, stage, ws, s }) {
  const W = WORKS[wid];
  const acts = stage.acts.map((id) => ({ id, wid, ...W.acts[id], ...ws.acts[id] }));
  const done = stage.done;
  let extra = null;
  if (wid === 'C1') {
    if (stage.key === 'an' && (done || stage.cur)) extra = <Facts items={[{ l: 'Пластовое давление', v: '8,9', u: 'МПа', d: 'начальное 12,2', tone: 'bad' }, { l: 'Компенсация отбора', v: '84', u: '%', d: 'норматив ≥ 100%', tone: 'bad' }, { l: 'Нагнетательных в блоке', v: '3', d: 'одна в простое' }]} />;
    if (stage.key === 'var' && done) { const d = ws.runs.find((r) => r.proc === 'Р4')?.data || {}; extra = <><OptRun value={d.var || 'e417'} readOnly /><div style={{ marginTop: 14 }}><CellsExplorer sel={d.sel || P4.cells.map((x) => x.id)} k={ws.finished ? 1 : 0} h={380} /></div></>; }
    if (stage.key === 'eff' && done) extra = <><Facts items={[{ l: 'Δ нефть, факт', v: '+7,9', u: 'т/сут', d: 'план +8,6', tone: 'ok' }, { l: 'Компенсация отбора', v: '102', u: '%', d: 'было 84%', tone: 'ok' }, { l: 'Пластовое давление', v: '9,6', u: 'МПа', d: 'было 8,9', tone: 'ok' }]} /><div style={{ marginTop: 12 }}><Map3D k={1} cells /></div></>;
  }
  if (wid === 'C2') {
    if (stage.key === 'cause') extra = <><Facts items={heroWellFacts(ws.runs.find((r) => r.proc === 'Д2'))} /><div style={{ marginTop: 12 }}><HeroCharts /></div></>;
    if (stage.key === 'gno' && done) extra = <Facts items={DESIGN} />;
  }
  return (
    <div>
      {extra && <div style={{ marginBottom: 14 }}>{extra}</div>}
      <div class="col" style={{ gap: 2 }}>{acts.filter((a) => isSpr() || a.done || a.ready || a.waiting).map((a) => <ActLine a={a} s={s} />)}</div>
    </div>
  );
}

function OrderCard({ wid, oid, s }) {
  const O = WORKS[wid].orders[oid];
  const os = orderStatus(s, wid, oid);
  if (!os) return null;
  return (
    <a class="tile" href={`#/order/${wid}/${oid}`} style={{ alignItems: 'center' }}>
      <span class="ic" style={{ background: '#fff3e3', color: '#b0700a' }}><Icon n="pump" /></span>
      <div class="grow"><b>{O.title}</b><span>Подрядная организация · статус: {os.status}</span></div>
      <Badge tone={os.done ? 'ok' : 'info'}>{os.status}</Badge>
    </a>
  );
}

export function WorkPage({ wid, focusAct }) {
  const [pick, setPick] = useState(null);
  const s = st.value;
  const W = WORKS[wid];
  const ws = workState(s, wid);
  if (!ws.exists) return <div class="page"><Empty>Работа ещё не начата. Возьмите сигнал в работу на рабочем столе ЦИО.</Empty></div>;
  const me = role.value;
  const mine = ws.ready.filter((a) => a.role === me);
  const o = objOf(W.obj);
  const w = WELL[W.obj];
  const now = [...ws.ready, ...ws.waiting];
  const curI = ws.cur === -1 ? ws.stages.length - 1 : ws.cur;
  const vi = pick ?? curI;
  const sel = ws.stages[vi];
  const stageOf = (aid) => ws.stages.findIndex((x) => x.acts.includes(aid));
  const mineHere = mine.filter((a) => stageOf(a.id) === vi);
  const mineElse = mine.filter((a) => stageOf(a.id) !== vi).map((a) => ({ ...a, si: stageOf(a.id) }));
  const endT = sel.done ? Math.max(...sel.acts.map((a) => ws.acts[a].t || 0)) : null;
  return (
    <div class="page">
      <div class="ph">
        <div class="grow">
          <div class="row wrap" style={{ gap: 8, marginBottom: 8 }}>
            <Badge tone="info">{W.kind}</Badge>
            <Badge tone={ws.finished ? 'ok' : 'line'}>{ws.finished ? 'завершена' : `стадия: ${ws.stages[ws.cur].title.toLowerCase()}`}</Badge>
            <span class="xs mu">открыта {fmtWhen(ws.started, s.clock)} · ведёт {ROLES[W.owner].name}</span>
          </div>
          <h1>{W.title}</h1>
          <div class="lead">{o.name} · {o.sub}</div>
        </div>
      </div>
      <div style={{ marginBottom: 12 }}><StageBar stages={ws.stages} selected={vi} onSelect={(i) => setPick(i === curI ? null : i)} /></div>
      <div class="stagenav">
        <button class="btn sm" disabled={vi === 0} onClick={() => setPick(vi - 1 === curI ? null : vi - 1)}><Icon n="back" s={14} />{vi > 0 ? ws.stages[vi - 1].title : 'Назад'}</button>
        <div class="grow" style={{ textAlign: 'center' }}>
          <b>Этап {vi + 1} из {ws.stages.length} · {sel.title}</b>
          <span class="xs mu"> · {sel.done ? `завершён${endT ? ' ' + fmtWhen(endT, s.clock) : ''}` : sel.cur ? 'текущий' : 'впереди'}</span>
          {vi !== curI && <button class="btn ghost sm" onClick={() => setPick(null)}>К текущему этапу</button>}
        </div>
        <button class="btn sm" disabled={vi === ws.stages.length - 1} onClick={() => setPick(vi + 1 === curI ? null : vi + 1)}>{vi < ws.stages.length - 1 ? ws.stages[vi + 1].title : 'Далее'}<Icon n="chev" s={14} /></button>
      </div>
      <div class="tp">
        <div class="col" style={{ gap: 18 }}>
          {mineHere.sort((a, b) => (a.id === focusAct ? -1 : b.id === focusAct ? 1 : 0)).map((a) => <ActForm key={a.id} wid={wid} act={a} />)}
          {mineElse.length > 0 && (
            <div class="workbar"><Icon n="hand" s={18} c="#1f5fd1" /><div class="grow"><b>У вас поручение на этапе «{ws.stages[mineElse[0].si].title}»</b><div class="xs mu">{mineElse[0].title}</div></div><Btn kind="primary" size="sm" onClick={() => setPick(mineElse[0].si === curI ? null : mineElse[0].si)}>Перейти</Btn></div>
          )}
          {(sel.done || sel.cur) && !(mineHere.length && sel.key !== 'exe') && (
            <Card title={sel.title} sub={sel.done ? 'Этап завершён' : 'Текущий этап'} right={<Badge tone={sel.done ? 'ok' : 'info'}>{sel.done ? 'завершено' : 'в работе'}</Badge>}>
              {sel.key === 'exe' && Object.keys(W.orders).length > 0 && <div class="col" style={{ gap: 10, marginBottom: 12 }}>{Object.keys(W.orders).filter((k) => orderStatus(s, wid, k)?.visible).map((k) => <OrderCard wid={wid} oid={k} s={s} />)}</div>}
              <StageContent wid={wid} stage={sel} ws={ws} s={s} />
            </Card>
          )}
          {!sel.done && !sel.cur && (
            <Card title={sel.title} sub="Этап впереди" right={<Badge tone="muted">впереди</Badge>}>
              <div class="small" style={{ marginBottom: 10 }}>Этап начнётся после завершения этапа «{ws.stages[vi - 1]?.title}». Участники:</div>
              <div class="row wrap" style={{ gap: 8 }}>{[...new Set(sel.acts.map((a) => W.acts[a].role))].map((r) => <span class="bdg line"><span class="dot" style={{ background: ROLES[r].color }} />{ROLES[r].name}</span>)}</div>
              {isSpr() && <div class="col" style={{ gap: 2, marginTop: 12 }}>{sel.acts.map((id) => <ActLine a={{ id, wid, ...W.acts[id] }} s={s} />)}</div>}
            </Card>
          )}
          {isSpr() && <RefProcess wid={wid} s={s} />}
        </div>
        <div class="col" style={{ gap: 18 }}>
          <Card title="Сейчас">
            {now.length === 0 && <Badge tone="ok">Все поручения выполнены</Badge>}
            <div class="col" style={{ gap: 10 }}>
              {now.map((a) => (
                <div class="row" style={{ alignItems: 'flex-start' }}>
                  <Avatar role={a.role} s={30} />
                  <div class="grow"><div class="small b">{a.waiting ? 'Ожидает' : statusOf({ title: a.title })} · {ROLES[a.role].name}</div><div class="xs mu">{a.waiting ? a.waiting : a.title}</div></div>
                </div>
              ))}
            </div>
          </Card>
          <Card title={o.name} sub={o.sub} right={w && <Link to={`/object/${w.id}`} class="btn ghost sm">Карточка</Link>}>
            {wid === 'C1' ? <Field3D mode="blk" focus="blk" layer="pres" presK={ws.finished ? 1 : 0} cells height={260} legend={false} labels={false} /> : w && <Field3D mode="well" focus={w.id} height={260} legend={false} labels={false} />}
          </Card>
          <Card title="Журнал"><StatusTrail run={ws.runs[0]} s={s} limit={10} journalOnly /></Card>
        </div>
      </div>
    </div>
  );
}

// ---------- Заявка (вид подрядчика и участников исполнения) ----------
export function OrderPage({ wid, oid }) {
  const s = st.value;
  const W = WORKS[wid], O = W.orders[oid];
  const os = orderStatus(s, wid, oid);
  if (!os || !os.visible) return <div class="page"><Empty>Заявка ещё не выпущена</Empty></div>;
  const me = role.value;
  const mine = os.acts.filter((a) => a.ready && a.role === me).map((a) => ({ ...a, wid }));
  const steps = [O.first, ...O.statuses.map((x) => x[1])];
  const idx = steps.indexOf(os.status);
  const o = objOf(O.obj);
  const w = WELL[O.obj];
  const run = os.acts.find((a) => a.run)?.run || workState(s, wid).runs.find((r) => r.proc === (W.acts[os.acts[0].id].do[0].split(':')[0]));
  return (
    <div class="page">
      <div class="ph">
        <div class="grow">
          <div class="row wrap" style={{ gap: 8, marginBottom: 8 }}><Badge tone="info">Заявка</Badge><Badge tone={os.done ? 'ok' : 'line'}>{os.status}</Badge><span class="xs mu">заказчик: АО «Эмбамунайгаз»</span></div>
          <h1>{O.title}</h1>
          <div class="lead">{o.name} · {o.sub}</div>
        </div>
      </div>
      <div style={{ marginBottom: 18 }}><StageBar stages={steps.map((t, i) => ({ title: t, done: i < idx || (os.done && i === idx), cur: i === idx && !os.done }))} /></div>
      <div class="tp">
        <div class="col" style={{ gap: 18 }}>
          {mine.map((a) => <ActForm key={a.id} wid={wid} act={a} />)}
          <Card title="Ход заявки">
            <div class="col" style={{ gap: 2 }}>{os.acts.filter((a) => isSpr() || a.done || a.ready || a.waiting).map((a) => <ActLine a={{ ...a, wid }} s={s} />)}</div>
          </Card>
        </div>
        <div class="col" style={{ gap: 18 }}>
          <Card title={o.name} sub={o.sub} right={w && <Link to={`/object/${w.id}`} class="btn ghost sm">Карточка</Link>}>
            {w && <Field3D mode="well" focus={w.id} height={260} legend={false} labels={false} />}
          </Card>
          {me !== 'contractor' && <Card title="Работа"><a href={`#/work/${wid}`} class="small">{W.title}</a></Card>}
        </div>
      </div>
      {isSpr() && <div style={{ marginTop: 18 }}><RefProcess wid={wid} s={s} /></div>}
    </div>
  );
}

// ---------- Входящие ----------
export function InboxRow({ it, s }) {
  const me = role.value;
  const to = it.kind === 'act' ? linkOfAct(it.wid, it.aid, me) : `/task/${it.runId}/${it.nodeId}`;
  return (
    <a class="task" href={'#' + to}>
      <span class={`ticon ${it.approval ? 'appr' : ''}`}><Icon n={it.approval ? 'check' : it.order ? 'pump' : 'hand'} /></span>
      <div class="grow">
        <div class="t">{it.title}</div>
        <div class="s">{it.work}</div>
      </div>
      <div class="due"><div>поступило {fmtWhen(it.since, s.clock)}</div>{it.approval && <Badge tone="warn">решение</Badge>}</div>
    </a>
  );
}

export function InboxPage() {
  const s = st.value;
  const items = inboxFor(s, role.value);
  const [tab, setTab] = useState('all');
  const list = items.filter((x) => tab === 'all' || (tab === 'appr' ? x.approval : !x.approval));
  return (
    <div class="page">
      <div class="ph"><div class="grow"><h1>Входящие</h1></div>
        <Tabs value={tab} onChange={setTab} items={[['all', `Все · ${items.length}`], ['appr', `Ждёт решения · ${items.filter((x) => x.approval).length}`], ['do', `Поручения · ${items.filter((x) => !x.approval).length}`]]} />
      </div>
      <Card pad0>{list.length === 0 ? <Empty>Входящих нет</Empty> : list.map((it) => <InboxRow it={it} s={s} />)}</Card>
    </div>
  );
}

// ---------- Работы ----------
export function worksList(s) {
  const out = [];
  for (const wid of WORK_ORDER) {
    const ws = workState(s, wid);
    if (!ws.exists) continue;
    const now = [...ws.ready, ...ws.waiting][0];
    out.push({ key: wid, href: `/work/${wid}`, title: WORKS[wid].title, kind: WORKS[wid].kind, stages: ws.stages, finished: ws.finished,
      now: now ? `${now.waiting ? 'Ожидает' : statusOf({ title: now.title })} · ${ROLES[now.role].name}` : 'Завершена', roles: [...new Set(Object.values(WORKS[wid].acts).map((a) => a.role))], since: ws.started });
  }
  for (const r of Object.values(s.runs)) {
    if (r.chain) continue;
    const k = r.tokens.find((x) => !x.join);
    const n = k && nodeOf(r.proc, k.n);
    out.push({ key: r.id, href: `/run/${r.id}`, title: r.title, kind: procName(r.proc), finished: r.status === 'done',
      now: n ? `${statusOf(n)} · ${ROLES[n.role]?.name || 'Система'}` : 'Завершена', roles: [...new Set([...r.hist.map((h) => h.role), ...r.tokens.map((t) => nodeOf(r.proc, t.n)?.role)].filter((x) => x && ROLES[x]))], since: r.started });
  }
  return out;
}

export function WorkRow({ w }) {
  return (
    <a class="li" href={'#' + w.href}>
      <span class="ticon"><Icon n="flow" /></span>
      <div class="grow">
        <div class="t">{w.title}</div>
        <div class="s">{w.kind} · {w.now}</div>
      </div>
      {w.stages && <div style={{ width: 150 }}><StageBar stages={w.stages} compact /></div>}
      <div class="row" style={{ gap: 3 }}>{w.roles.slice(0, 5).map((r) => <Avatar role={r} s={22} />)}</div>
    </a>
  );
}

export function WorksPage() {
  const s = st.value;
  const me = role.value;
  const [tab, setTab] = useState('mine');
  const all = worksList(s);
  const list = all.filter((w) => tab === 'all' || w.roles.includes(me));
  return (
    <div class="page">
      <div class="ph"><div class="grow"><h1>Работы</h1></div>
        <Tabs value={tab} onChange={setTab} items={[['mine', 'С моим участием'], ['all', 'Все работы актива']]} />
      </div>
      <Card pad0><div class="list">{list.map((w) => <WorkRow w={w} />)}</div></Card>
    </div>
  );
}

// ---------- Сигналы ----------
export function SignalFeed({ limit = 6, canTake }) {
  const s = st.value;
  const sig = signalsFor(s).sort((a, b) => (a.inWork - b.inWork) || (b.at - a.at)).slice(0, limit);
  const tone = { high: '#e5484d', mid: '#e7a01b', low: '#2e9d6c' };
  return (
    <div class="list">
      {sig.map((g) => (
        <div class="li" style={{ alignItems: 'flex-start' }}>
          <span class="dot" style={{ background: tone[g.sev], width: 10, height: 10, marginTop: 6 }} />
          <div class="grow">
            <div class="t" style={{ fontSize: 14.5 }}>{(g.obj === 'blk3' || g.obj.startsWith('w')) ? <a href={`#/object/${g.obj}`} style={{ color: 'inherit' }}>{g.title}</a> : g.title}</div>
            <div class="s">{g.sub}</div>
            <div class="xs mu" style={{ marginTop: 3 }}>{g.src} · {fmtWhen(g.at, s.clock)}</div>
          </div>
          {g.wid ? <Btn size="sm" href={`#/work/${g.wid}`}>В работе</Btn>
            : g.run ? <Btn size="sm" href={`#/run/${g.run.id}`}>В работе</Btn>
              : g.starts && canTake ? <Btn kind="primary" size="sm" onClick={() => { mutate((x) => takeSignal(x, g.id)); go(`/work/${g.starts}`); }}>Взять в работу</Btn>
                : <Badge tone="warn">новый</Badge>}
        </div>
      ))}
    </div>
  );
}
