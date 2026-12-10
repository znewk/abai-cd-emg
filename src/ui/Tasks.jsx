import { useState } from 'preact/hooks';
import { Card, Badge, Avatar, Tabs, Empty, fmtWhen, fmtDur, Spr, isSpr } from './kit.jsx';
import { Icon } from './icons.jsx';
import { ROLES, procName, aiOf } from '../data/catalog.js';
import { st, role, myTasks } from '../state.js';
import { nodeOf, runsOfRole } from '../engine/exec.js';
import { go } from '../router.js';
import { RunList } from './Home.jsx';
import { titleFor } from './forms.jsx';
import { hasAiOut } from './aiout.jsx';

export function dueOf(tok, node) {
  const norm = node.type === 'manualTask' ? 24 : 8;
  return tok.t + norm * 3600000;
}

export function fromWhom(run, tok) {
  // Кто передал: последний выполненный шаг перед поступлением задачи
  const h = [...run.hist].reverse().find((x) => x.code && x.t <= tok.t + 1);
  if (!h) return null;
  return h.auto ? { label: 'Система', role: null } : h.ext ? { label: 'Внешняя организация', role: null } : { label: ROLES[h.by || h.role]?.name, role: h.by || h.role };
}

export function TaskRow({ t, showRole }) {
  const s = st.value;
  const { run, node, tok } = t;
  const due = dueOf(tok, node);
  const over = s.clock > due;
  const fw = fromWhom(run, tok);
  const ai = isSpr() ? aiOf(run.proc, node.code) : (hasAiOut(run.chain, run.proc, node.code) ? [1] : []);
  return (
    <div class="task" onClick={() => go(`/task/${run.id}/${node.id}`)}>
      {showRole ? <Avatar role={node.role} s={36} /> : <span class={`ticon ${node.type === 'manualTask' ? 'manual' : ''}`}><Icon n={node.type === 'manualTask' ? 'hand' : 'doc'} /></span>}
      <div class="grow">
        <div class="t">{titleFor(run, node, s)}</div>
        <div class="s">{run.title} · {procName(run.proc)}</div>
        <div class="row wrap" style={{ gap: 6, marginTop: 6 }}>
          <Spr>{run.chain && <Badge tone="info">сквозной сценарий</Badge>}</Spr>
          {fw && <span class="xs mu">от: {fw.label}</span>}
          {ai.length > 0 && <Badge tone="ai"><Icon n="ai" s={12} />ИИ на шаге</Badge>}
        </div>
      </div>
      <div class={`due ${over ? 'over' : ''}`}>
        <div>поступила {fmtWhen(tok.t, s.clock)}</div>
        <div>{over ? `просрочена на ${fmtDur(s.clock - due)}` : `срок ${fmtWhen(due, s.clock)}`}</div>
      </div>
    </div>
  );
}

export function Tasks() {
  const [tab, setTab] = useState('my');
  const s = st.value;
  const r = role.value;
  const tasks = myTasks.value;
  const done = Object.values(s.runs).flatMap((run) => run.hist.filter((h) => h.by === r && !h.seeded && h.code).map((h) => ({ run, h, node: nodeOf(run.proc, h.n) }))).sort((a, b) => b.h.t - a.h.t);
  const runs = runsOfRole(s, r);
  return (
    <div class="page">
      <div class="ph">
        <div class="grow">
          <h1>Мои задачи</h1>
          <Spr><div class="lead">Задачи приходят автоматически, когда процесс доходит до шага роли {ROLES[r].name}. После выполнения система передаёт процесс следующему участнику.</div></Spr>
        </div>
        <Tabs value={tab} onChange={setTab} items={[['my', `К выполнению · ${tasks.length}`], ['done', `Выполненные · ${done.length}`], ['runs', `Процессы · ${runs.length}`]]} />
      </div>
      {tab === 'my' && (
        <Card pad0>
          {tasks.length === 0 && <Empty>Задач нет</Empty>}
          {tasks.map((t) => <TaskRow t={t} />)}
        </Card>
      )}
      {tab === 'done' && (
        <Card pad0>
          {done.length === 0 && <Empty>В этой сессии задачи ещё не выполнялись</Empty>}
          <div class="list">
            {done.map(({ run, h, node }) => (
              <a class="li" href={`#/run/${run.id}`}>
                <span class="ticon" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}><Icon n="check" /></span>
                <div class="grow"><div class="t">{node.title}</div><div class="s">{run.title} · выполнено {fmtWhen(h.t, s.clock)}{h.decision ? ` · решение: ${h.decision}` : ''}</div></div>
              </a>
            ))}
          </div>
        </Card>
      )}
      {tab === 'runs' && <Card pad0><RunList runs={runs} /></Card>}
    </div>
  );
}
