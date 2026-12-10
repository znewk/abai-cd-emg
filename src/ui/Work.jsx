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
import { SysDone, StepDocs, AfterStep, WorkRecord, flowOf, missingDocs } from './stepkit.jsx';
import { startExec } from './Exec.jsx';
import { stepSystems, sysLabel, procStats } from '../data/catalog.js';
import { TextField, MenuItem, LinearProgress, Table, TableHead, TableBody, TableRow, TableCell } from '@mui/material';
import { FIELD } from '../data/field.js';
const FIELD_NAME = FIELD.name;
import { nodeByCode } from '../engine/exec.js';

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
function Blocks({ run, node, s, f, vals, set, flow }) {
  return f.blocks.map((b) => {
    if (flow && (b.auto || b.aiFrom)) return null;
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
  const [note, setNote] = useState('');
  const flow = flowOf(wid, act.id);
  const runs = Object.values(s.runs).filter((r) => r.chain === wid);
  const sys = [...new Set((WORKS[wid].acts[act.id].do || []).flatMap((x) => { const [p, c] = x.split(':'); const n = nodeByCode(p, c); return n ? stepSystems(n) : []; }))].slice(0, 4);
  const miss = missingDocs(s, wid, act.id);
  const submit = () => {
    if (note.trim()) mutate((x) => { x.notes = { ...(x.notes || {}), [`${wid}:${act.id}`]: note.trim() }; });
    startExec({ wid, aid: act.id, done: () => performAct(wid, act.id, vals) });
  };
  return (
    <section class="card actcard">
      <div class="acthd">
        <span class="ticon"><Icon n={act.approval ? 'check' : 'hand'} /></span>
        <div class="grow">
          <div class="xs mu b" style={{ textTransform: 'uppercase', letterSpacing: '.05em' }}>{act.approval ? 'Требуется ваше решение' : 'Требуется от вас'}</div>
          <h3 style={{ fontSize: 18, marginTop: 2 }}>{act.title}</h3>
          <div class="xs mu" style={{ marginTop: 2 }}>поступило {fmtWhen(act.since, s.clock)}{sys.length > 0 && <> · работа в {sys.map((x) => sysLabel(x)).join(', ')}</>}</div>
        </div>
      </div>
      {f.lead && <div class="fblock" style={{ background: 'var(--surface)' }}><p style={{ fontSize: 15, color: 'var(--ink2)' }}>{f.lead}</p></div>}
      {flow && <SysDone wid={wid} aid={act.id} s={s} runs={runs} />}
      <Blocks run={run} node={node} s={s} f={f} vals={vals} set={set} flow={!!flow} />
      {f.decisionItems && <div class="fblock"><h4><Icon n="flow" s={15} />Решение</h4><Options value={vals.dec} onChange={(x) => set('dec', x)} items={f.decisionItems} /></div>}
      {flow && <StepDocs wid={wid} act={act} s={s} note={note} setNote={setNote} />}
      {flow && <AfterStep wid={wid} aid={act.id} />}
      <div class="actbar">
        <Btn kind="primary" size="lg" icon="check" onClick={submit} disabled={miss.length > 0}>{act.btn}</Btn>
        {miss.length > 0 && <span class="small" style={{ color: 'var(--warn-ink)' }}>Загрузите: {miss.map((m) => m.n).join(', ')}</span>}
        {act.approval && <Btn size="lg" onClick={() => toast({ role: role.value, title: 'Возврат на доработку', text: note.trim() ? 'Замечания будут направлены исполнителю' : 'Укажите замечания в комментарии', ms: 6000 })}>Вернуть на доработку</Btn>}
      </div>
      <Spr><ActRegulation wid={wid} aid={act.id} /></Spr>
    </section>
  );
}

// ---------- Справка: регламент под поручением и маршрут процесса ----------
function ActRegulation({ wid, aid }) {
  const a = WORKS[wid].acts[aid];
  return (
    <div class="fblock" style={{ background: 'var(--surface)', borderRadius: '0 0 var(--r) var(--r)' }}>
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
      <span class="ic" style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}><Icon n="pump" /></span>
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
        <Btn size="sm" disabled={vi === 0} onClick={() => setPick(vi - 1 === curI ? null : vi - 1)}><Icon n="back" s={14} />{vi > 0 ? ws.stages[vi - 1].title : 'Назад'}</Btn>
        <div class="grow" style={{ textAlign: 'center' }}>
          <b>Этап {vi + 1} из {ws.stages.length} · {sel.title}</b>
          <span class="xs mu"> · {sel.done ? `завершён${endT ? ' ' + fmtWhen(endT, s.clock) : ''}` : sel.cur ? 'текущий' : 'впереди'}</span>
          {vi !== curI && <Btn kind="ghost" size="sm" onClick={() => setPick(null)}>К текущему этапу</Btn>}
        </div>
        <Btn size="sm" disabled={vi === ws.stages.length - 1} onClick={() => setPick(vi + 1 === curI ? null : vi + 1)}>{vi < ws.stages.length - 1 ? ws.stages[vi + 1].title : 'Далее'}<Icon n="chev" s={14} /></Btn>
      </div>
      <div class="tp">
        <div class="col" style={{ gap: 18 }}>
          {mineHere.sort((a, b) => (a.id === focusAct ? -1 : b.id === focusAct ? 1 : 0)).map((a) => <ActForm key={a.id} wid={wid} act={a} />)}
          {mineElse.length > 0 && (
            <div class="workbar"><Icon n="hand" s={18} c="var(--accent)" /><div class="grow"><b>У вас поручение на этапе «{ws.stages[mineElse[0].si].title}»</b><div class="xs mu">{mineElse[0].title}</div></div><Btn kind="primary" size="sm" onClick={() => setPick(mineElse[0].si === curI ? null : mineElse[0].si)}>Перейти</Btn></div>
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
          <WorkRecord s={s} wid={wid} />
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
          <Card title="Заявка" sub={`от АО «Эмбамунайгаз» · ${W.title}`}>
            <Facts items={wid === 'C1' ? [{ l: 'Объект', v: o.name, d: 'нагнетательная · блок 3' }, { l: 'Вид работ', v: 'КРС', d: 'замена пакера' }, { l: 'Бригада', v: 'КРС-4', d: 'агрегат А-60 № 3' }, { l: 'Норма', v: '64', u: 'ч', d: 'окно через 2 сут' }]
              : [{ l: 'Объект', v: o.name }, { l: 'Работы', v: W.kind }, { l: 'Статус', v: os.status }]} />
          </Card>
          {mine.map((a) => <ActForm key={a.id} wid={wid} act={a} />)}
          <Card title="Ход заявки">
            <div class="col" style={{ gap: 2 }}>{os.acts.filter((a) => isSpr() || a.done || a.ready || a.waiting).map((a) => <ActLine a={{ ...a, wid }} s={s} />)}</div>
          </Card>
          <WorkRecord s={s} wid={wid} proc={(W.acts[os.acts[0].id].do[0] || '').split(':')[0]} />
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

// Сведения о поручении для реестра входящих: объект, от кого, срок, системы, суть
function inboxMeta(s, it) {
  let obj = '', from = 'Система', node = null, run = null, stages = null;
  if (it.kind === 'act') {
    const W = WORKS[it.wid];
    const ws = workState(s, it.wid);
    obj = objOf(W.obj).name;
    const prev = Object.entries(ws.acts).filter(([, a]) => a.done).sort((a, b) => b[1].t - a[1].t)[0];
    from = prev ? ROLES[W.acts[prev[0]].role].name : 'Система · сигнал';
    run = ws.acts[it.aid].run; node = ws.acts[it.aid].node; stages = ws.stages;
  } else {
    run = s.runs[it.runId]; node = run && nodeOf(run.proc, it.nodeId);
    obj = run ? objOf(run.obj).name : '';
    const h = run && [...run.hist].reverse().find((x) => x.code && x.t <= it.since);
    from = h ? (h.auto ? 'Система' : ROLES[h.by || h.role]?.name || 'Система') : 'Система';
  }
  let lead = '';
  try { if (run && node) lead = formFor({ run, node, s, v: {} }).lead || ''; } catch (e) { lead = ''; }
  const due = it.since + (it.approval ? 24 : 8) * 3600000;
  const left = due - s.clock;
  return { obj, from, node, run, stages, lead, due, left, sys: node ? stepSystems(node).map((x) => sysLabel(x)) : [], hi: !!it.wid };
}
const leftLabel = (ms) => (ms < 0 ? `просрочено на ${fmtDur(-ms)}` : `осталось ${fmtDur(ms)}`);

export function InboxPage() {
  const s = st.value;
  const me = role.value;
  const items = inboxFor(s, me).map((it) => ({ ...it, m: inboxMeta(s, it) }));
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null);
  const list = items.filter((x) => (tab === 'all' || (tab === 'appr' ? x.approval : tab === 'late' ? x.m.left < 0 : !x.approval)) && (!q || (x.title + x.work + x.m.obj).toLowerCase().includes(q.toLowerCase())));
  const cur = list.find((x) => x.key === sel) || list[0];
  const open = (it) => go(it.kind === 'act' ? linkOfAct(it.wid, it.aid, me) : `/task/${it.runId}/${it.nodeId}`);
  return (
    <div class="page">
      <div class="ph"><div class="grow"><h1>Входящие</h1><div class="lead">Поручения и решения, назначенные на роль «{ROLES[me].name}» · сначала поступившие раньше</div></div></div>
      <div class="row wrap" style={{ gap: 12, marginBottom: 14 }}>
        <Tabs value={tab} onChange={setTab} items={[['all', `Все · ${items.length}`], ['appr', `Ждут решения · ${items.filter((x) => x.approval).length}`], ['do', `Поручения · ${items.filter((x) => !x.approval).length}`], ['late', `Просрочено · ${items.filter((x) => x.m.left < 0).length}`]]} />
        <TextField size="small" placeholder="Поиск по поручению, работе, объекту" value={q} onChange={(e) => setQ(e.target.value)} sx={{ width: 320, bgcolor: 'var(--card)' }} />
      </div>
      <div class="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) 420px', alignItems: 'start' }}>
        <Card pad0>
          {list.length === 0 ? <Empty>Входящих нет</Empty> : (
            <Table size="small" className="tbl">
              <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Поручение</TableCell><TableCell>Объект</TableCell><TableCell>От кого</TableCell><TableCell>Поступило</TableCell><TableCell>Срок</TableCell></TableRow></TableHead>
              <TableBody>{list.map((x) => (
                <TableRow className={`click ${cur && cur.key === x.key ? 'sel' : ''}`} onClick={() => setSel(x.key)} onDblClick={() => open(x)}>
                  <TableCell sx={{ pl: 2.5, py: 1.25 }}>
                    <div class="row" style={{ gap: 10, alignItems: 'flex-start' }}>
                      <span class={`ticon ${x.approval ? 'appr' : ''}`} style={{ width: 28, height: 28 }}><Icon n={x.approval ? 'check' : x.order ? 'pump' : 'hand'} s={14} /></span>
                      <div><div class="b" style={{ fontSize: 14 }}>{x.title}</div><div class="xs mu">{x.work}{x.approval ? ' · решение' : ''}{x.m.hi ? ' · высокий приоритет' : ''}</div></div>
                    </div>
                  </TableCell>
                  <TableCell sx={{ fontSize: 13 }}>{x.m.obj}</TableCell>
                  <TableCell sx={{ fontSize: 13 }}>{x.m.from}</TableCell>
                  <TableCell sx={{ fontSize: 13, whiteSpace: 'nowrap' }}>{fmtWhen(x.since, s.clock)}</TableCell>
                  <TableCell sx={{ fontSize: 13, whiteSpace: 'nowrap', color: x.m.left < 0 ? 'var(--bad)' : x.m.left < 4 * 3600000 ? 'var(--warn)' : undefined, fontWeight: x.m.left < 4 * 3600000 ? 600 : 400 }}>{fmtWhen(x.m.due, s.clock)}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          )}
        </Card>
        {cur && (
          <Card title={cur.title} sub={cur.work} right={<Badge tone={cur.approval ? 'warn' : 'info'}>{cur.approval ? 'решение' : 'поручение'}</Badge>}>
            {cur.m.stages && <div style={{ marginBottom: 12 }}><StageBar stages={cur.m.stages} compact /><div class="xs mu" style={{ marginTop: 4 }}>этап: {cur.m.stages.find((x) => x.cur)?.title || 'завершение'}</div></div>}
            {cur.m.lead && <p class="small" style={{ color: 'var(--ink2)', marginBottom: 12 }}>{cur.m.lead}</p>}
            <Facts items={[{ l: 'Объект', v: cur.m.obj || '—' }, { l: 'От кого', v: cur.m.from }, { l: 'Поступило', v: fmtWhen(cur.since, s.clock) }, { l: 'Срок', v: fmtWhen(cur.m.due, s.clock), d: leftLabel(cur.m.left), tone: cur.m.left < 0 ? 'bad' : cur.m.left < 4 * 3600000 ? 'warn' : '' }]} />
            {cur.m.sys.length > 0 && <div class="xs mu" style={{ marginTop: 10 }}>Работа в: {cur.m.sys.join(', ')}</div>}
            <div class="row wrap" style={{ gap: 8, marginTop: 14 }}>
              <Btn kind="primary" icon="arrow" onClick={() => open(cur)}>{cur.approval ? 'Рассмотреть' : 'Открыть и выполнить'}</Btn>
              {cur.wid && <Btn href={`#/work/${cur.wid}`}>Открыть работу</Btn>}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

// ---------- Работы ----------
export function worksList(s) {
  const out = [];
  const me = role.value;
  for (const wid of WORK_ORDER) {
    const ws = workState(s, wid);
    if (!ws.exists) continue;
    const now = [...ws.ready, ...ws.waiting][0];
    out.push({ key: wid, href: `/work/${wid}`, title: WORKS[wid].title, kind: WORKS[wid].kind, obj: objOf(WORKS[wid].obj).name, owner: WORKS[wid].owner, stages: ws.stages, finished: ws.finished,
      now: now ? `${now.waiting ? 'Ожидает' : statusOf({ title: now.title })} · ${ROLES[now.role].name}` : 'Завершена', nowRole: now?.role, mine: ws.ready.some((a) => a.role === me), roles: [...new Set(Object.values(WORKS[wid].acts).map((a) => a.role))], since: ws.started });
  }
  for (const r of Object.values(s.runs)) {
    if (r.chain) continue;
    const k = r.tokens.find((x) => !x.join);
    const n = k && nodeOf(r.proc, k.n);
    const done = r.hist.filter((h) => h.code).length;
    const total = procStats(PROC[r.proc]).steps;
    out.push({ key: r.id, href: `/run/${r.id}`, title: r.title, kind: procName(r.proc), obj: objOf(r.obj).name, owner: r.hist.find((h) => h.role)?.role, finished: r.status === 'done', progress: { done: Math.min(done, total), total },
      now: n ? `${statusOf(n)} · ${ROLES[n.role]?.name || 'Система'}` : 'Завершена', nowRole: n?.role, mine: !!n && n.role === me, roles: [...new Set([...r.hist.map((h) => h.role), ...r.tokens.map((t) => nodeOf(r.proc, t.n)?.role)].filter((x) => x && ROLES[x]))], since: r.started || r.hist[0]?.t || s.clock });
  }
  return out;
}

export function WorkProgress({ w }) {
  if (w.stages) return <StageBar stages={w.stages} compact />;
  if (!w.progress) return <span class="xs mu">—</span>;
  const p = w.progress;
  return <div><LinearProgress variant="determinate" value={(p.done / p.total) * 100} sx={{ height: 6, borderRadius: 9 }} /><div class="xs mu" style={{ marginTop: 3 }}>шаг {p.done} из {p.total}</div></div>;
}

export function WorkRow({ w }) {
  return (
    <a class="li" href={'#' + w.href}>
      <span class="ticon"><Icon n="flow" /></span>
      <div class="grow">
        <div class="t">{w.title}</div>
        <div class="s">{w.kind} · {w.now}</div>
      </div>
      <div style={{ width: 150 }}><WorkProgress w={w} /></div>
      <div class="row" style={{ gap: 3 }}>{w.roles.slice(0, 5).map((r) => <Avatar role={r} s={22} />)}</div>
    </a>
  );
}

export function WorksPage() {
  const s = st.value;
  const me = role.value;
  const [tab, setTab] = useState('mine');
  const [stt, setStt] = useState('active');
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState('');
  const all = worksList(s);
  const kinds = [...new Set(all.map((w) => w.kind))];
  const base = all.filter((w) => tab === 'all' || w.roles.includes(me));
  const list = base.filter((w) => (stt === 'all' || (stt === 'active' ? !w.finished : stt === 'mine' ? w.mine : w.finished)) && (kind === 'all' || w.kind === kind) && (!q || (w.title + w.obj).toLowerCase().includes(q.toLowerCase())));
  const days = (t) => { const d = Math.max(0, Math.round((s.clock - t) / 86400000)); return d === 0 ? 'сегодня' : `${d} сут`; };
  const cnt = [['active', 'В работе', base.filter((w) => !w.finished).length, ''], ['mine', 'Ждут меня', base.filter((w) => w.mine).length, 'warn'], ['done', 'Завершены', base.filter((w) => w.finished).length, 'ok'], ['all', 'Всего', base.length, '']];
  return (
    <div class="page">
      <div class="ph"><div class="grow"><h1>Работы</h1><div class="lead">Работы по активу {FIELD_NAME}: этапы, текущий исполнитель, участники</div></div>
        <Tabs value={tab} onChange={setTab} items={[['mine', 'С моим участием'], ['all', 'Все работы актива']]} />
      </div>
      <div class="grid g4" style={{ marginBottom: 14 }}>
        {cnt.map(([k, l, n, tone]) => (
          <div class={`card kpi ${stt === k ? 'sel' : ''}`} style={{ cursor: 'pointer', borderColor: stt === k ? 'var(--accent)' : undefined, boxShadow: stt === k ? '0 0 0 3px rgba(31,95,209,.1)' : undefined }} onClick={() => setStt(k)}>
            <div class="l">{l}</div><div class="v num" style={{ color: tone === 'warn' && n ? 'var(--warn)' : undefined }}>{n}</div>
          </div>
        ))}
      </div>
      <div class="row wrap" style={{ gap: 12, marginBottom: 14 }}>
        <TextField size="small" placeholder="Поиск по работе или объекту" value={q} onChange={(e) => setQ(e.target.value)} sx={{ width: 300, bgcolor: 'var(--card)' }} />
        <TextField select size="small" label="Тип работы" value={kind} onChange={(e) => setKind(e.target.value)} sx={{ minWidth: 240, bgcolor: 'var(--card)' }}>
          <MenuItem value="all">Все</MenuItem>{kinds.map((k) => <MenuItem value={k}>{k}</MenuItem>)}
        </TextField>
      </div>
      <Card pad0>
        {list.length === 0 ? <Empty>Работ нет</Empty> : (
          <Table size="small" className="tbl">
            <TableHead><TableRow><TableCell sx={{ pl: 2.5 }}>Работа</TableCell><TableCell>Объект</TableCell><TableCell>Ход</TableCell><TableCell>Сейчас</TableCell><TableCell>Ведёт</TableCell><TableCell>В работе</TableCell><TableCell>Участники</TableCell></TableRow></TableHead>
            <TableBody>{list.map((w) => (
              <TableRow className="click" onClick={() => go(w.href)}>
                <TableCell sx={{ pl: 2.5, py: 1.25 }}><div class="b" style={{ fontSize: 14 }}>{w.title}</div><div class="xs mu">{w.kind}</div></TableCell>
                <TableCell sx={{ fontSize: 13 }}>{w.obj}</TableCell>
                <TableCell sx={{ width: 170 }}><WorkProgress w={w} /></TableCell>
                <TableCell sx={{ fontSize: 13 }}>{w.mine ? <Badge tone="warn">ждёт вас</Badge> : w.now}</TableCell>
                <TableCell sx={{ fontSize: 13 }}>{ROLES[w.owner]?.name || '—'}</TableCell>
                <TableCell sx={{ fontSize: 13, whiteSpace: 'nowrap' }}>{w.finished ? 'завершена' : days(w.since)}</TableCell>
                <TableCell><div class="row" style={{ gap: 3 }}>{w.roles.slice(0, 5).map((r) => <Avatar role={r} s={22} />)}</div></TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

// ---------- Сигналы ----------
export function SignalFeed({ limit = 6, canTake }) {
  const s = st.value;
  const sig = signalsFor(s).sort((a, b) => (a.inWork - b.inWork) || (b.at - a.at)).slice(0, limit);
  const tone = { high: 'var(--abai-ui-danger)', mid: 'var(--abai-ui-warning)', low: 'var(--abai-ui-success)' };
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
