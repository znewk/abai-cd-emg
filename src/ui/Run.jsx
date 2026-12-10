import { useMemo } from 'preact/hooks';
import { Card, Badge, Btn, Avatar, RoleTag, DocChip, Link, Empty, fmtWhen, fmtDur, Spr, isSpr } from './kit.jsx';
import { Icon } from './icons.jsx';
import { ROLES, ROLE_ORDER, procName, isAuto } from '../data/catalog.js';
import { nodeOf, predict } from '../engine/exec.js';
import { st, role } from '../state.js';
import { go } from '../router.js';
import { objOf, CHAINS } from '../data/story.js';
import { chainStages } from './chain.js';
import { Field3D } from './Field3D.jsx';
import { Steps, StatusTrail } from './Task.jsx';
import { titleFor } from './forms.jsx';
import { WELL } from '../data/field.js';

import { Table, TableHead, TableBody, TableRow, TableCell } from '@mui/material';
export function collect(s, scopeRef, futureLimit = 80) {
  const scope = Object.values(s.runs).filter((r) => (scopeRef.chain ? r.chain === scopeRef.chain : r.id === scopeRef.id));
  const done = scope.flatMap((r) => r.hist.filter((h) => h.code).map((h) => ({ r, h, n: nodeOf(r.proc, h.n), kind: 'done', t: h.t })));
  const cur = scope.flatMap((r) => (r.status === 'active' ? r.tokens.filter((k) => !k.join).map((k) => ({ r, k, n: nodeOf(r.proc, k.n), kind: k.wait ? 'wait' : 'cur', t: k.t })) : []));
  const p = predict(s, scopeRef, 120);
  const pr = Object.values(p.runs).filter((r) => (scopeRef.chain ? r.chain === scopeRef.chain : r.id === scopeRef.id));
  const seen = new Set(done.map((x) => x.r.id + '|' + x.h.n + '|' + x.h.t));
  const fut = pr.flatMap((r) => r.hist.filter((h) => h.code && h.t > s.clock).map((h) => ({ r, h, n: nodeOf(r.proc, h.n), kind: 'next', t: h.t })))
    .filter((x) => !seen.has(x.r.id + '|' + x.h.n + '|' + x.h.t) && !cur.some((c) => c.r.id === x.r.id && c.n.id === x.n.id));
  done.sort((a, b) => a.t - b.t);
  fut.sort((a, b) => a.t - b.t);
  return [...done, ...cur, ...fut.slice(0, futureLimit)];
}

// Маршрут: строки — роли, столбцы — шаги по порядку
export function RouteMap({ items, s }) {
  const rowsSet = new Set();
  for (const x of items) rowsSet.add(isAuto(x.n) || x.n.role === 'ext' ? 'sys' : x.n.role);
  const rows = ['sys', ...ROLE_ORDER].filter((r) => rowsSet.has(r));
  const groups = [];
  for (const x of items) {
    const g = groups[groups.length - 1];
    if (!g || g.proc !== x.r.proc + x.r.id) groups.push({ proc: x.r.proc + x.r.id, code: x.r.proc, n: 1 });
    else g.n++;
  }
  return (
    <div class="route">
      <Table size="small">
        <TableHead>
          <TableRow><TableCell className="rl" /> {groups.map((g) => <TableCell colSpan={g.n} style={{ padding: '0 3px' }}><div class="proc">{isSpr() ? `${g.code} · ` : ''}{procName(g.code)}</div></TableCell>)}</TableRow>
        </TableHead>
        <TableBody>
          {rows.map((rk) => (
            <TableRow>
              <TableCell className="rl">
                <div class="row" style={{ gap: 8 }}>
                  {rk === 'sys' ? <span class="av" style={{ width: 26, height: 26, background: 'var(--card)', border: '2px solid var(--line3)', color: 'var(--accent)', borderRadius: 8 }}><Icon n="gear" s={13} /></span> : <Avatar role={rk} s={26} />}
                  <span>{rk === 'sys' ? 'Система / внешние' : ROLES[rk].name}</span>
                </div>
              </TableCell>
              {items.map((x) => {
                const rr = isAuto(x.n) || x.n.role === 'ext' ? 'sys' : x.n.role;
                if (rr !== rk) return <TableCell />;
                const cls = x.kind === 'done' ? (rr === 'sys' ? 'done auto' : 'done') : x.kind === 'next' ? 'next' : 'cur';
                return (
                  <TableCell>
                    <div class={`rstep ${cls}`} title={`${x.n.code} ${x.n.title}`} onClick={() => x.kind !== 'next' && go(`/task/${x.r.id}/${x.n.id}`)} style={{ cursor: x.kind !== 'next' ? 'pointer' : 'default' }}>
                      <div class="k">{x.kind === 'done' ? <Icon n="check" s={11} c="var(--ok)" w={2.4} /> : x.kind === 'cur' ? <span class="dot" style={{ background: 'var(--accent)' }} /> : x.kind === 'wait' ? <Icon n="clock" s={11} /> : null}{isSpr() ? x.n.code : ''}{x.kind === 'done' && <span class="sp">{fmtWhen(x.h.t, s.clock).replace('сегодня ', '')}</span>}</div>
                      <div>{x.n.title.length > 62 ? x.n.title.slice(0, 60) + '…' : x.n.title}</div>
                    </div>
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function Stages({ chainId }) {
  const s = st.value;
  const c = chainStages(s, chainId);
  return (
    <div class="grid" style={{ gridTemplateColumns: `repeat(${c.total}, 1fr)`, gap: 10 }}>
      {c.stages.map((x, i) => (
        <div class="card" style={{ padding: '12px 14px', borderColor: x.cur ? 'var(--accent)' : x.done ? 'var(--ok-line)' : '', background: x.done ? 'var(--ok-soft)' : x.cur ? 'var(--hover)' : 'var(--card)', opacity: x.done || x.cur ? 1 : 0.7 }}>
          <div class="row" style={{ gap: 8 }}>
            <span class="av" style={{ width: 24, height: 24, borderRadius: 12, fontSize: 12, background: x.done ? 'var(--ok)' : x.cur ? 'var(--accent)' : '#c7d1e0' }}>{x.done ? <Icon n="check" s={13} c="#fff" w={2.4} /> : i + 1}</span>
            {x.cur && <Badge tone="info">сейчас</Badge>}
          </div>
          <div class="b" style={{ marginTop: 8, fontSize: 14 }}>{x.title}</div>
          <div class="xs mu" style={{ marginTop: 2 }}>{x.who}</div>
        </div>
      ))}
    </div>
  );
}

function Docs({ items }) {
  const docs = [];
  for (const x of items) if (x.kind === 'done') for (const d of x.n.docsOut) docs.push({ d, x });
  if (!docs.length) return <Empty>Документы появятся по ходу процесса</Empty>;
  return (
    <div class="list">
      {docs.map(({ d, x }) => (
        <div class="li" style={{ padding: '10px 4px' }}>
          <span class="ticon" style={{ width: 30, height: 30 }}><Icon n="doc" s={15} /></span>
          <div class="grow"><div class="t" style={{ fontSize: 14 }}>{d}</div><div class="s">{x.r.proc} {x.n.code} · {isAuto(x.n) ? 'сформирован системой' : ROLES[x.n.role]?.name}</div></div>
        </div>
      ))}
    </div>
  );
}

export function RunPage({ id, chain }) {
  const s = st.value;
  const run = chain ? Object.values(s.runs).find((r) => r.chain === chain && r.proc === CHAINS[chain].main) : s.runs[id];
  const items = useMemo(() => (run ? collect(s, run.chain ? { chain: run.chain } : { id: run.id }) : []), [s, run && run.id]);
  if (!run) return <div class="page"><Empty>Процесс не найден</Empty></div>;
  const o = objOf(run.obj);
  const w = WELL[run.obj];
  const ch = run.chain && CHAINS[run.chain];
  const chainLabel = run.chain === 'C1' ? 'Р4 → Б3 → Р4' : 'Д2 → Д4 → Б3';
  const doneN = items.filter((x) => x.kind === 'done').length;
  const first = items.find((x) => x.kind === 'done');
  const last = [...items].reverse().find((x) => x.kind === 'done');
  return (
    <div class="page">
      <div class="ph">
        <div class="grow">
          <div class="row wrap" style={{ gap: 8, marginBottom: 8 }}>
            {ch ? <Spr><Badge tone="ai">сквозной сценарий · {chainLabel}</Badge></Spr> : <Badge tone="info">{isSpr() ? `${run.proc} · ` : ''}{procName(run.proc)}</Badge>}
            <Badge tone={run.status === 'done' ? 'ok' : 'line'}>{run.status === 'done' ? 'завершён' : 'в работе'}</Badge>
          </div>
          <h1>{ch ? ch.title : run.title}</h1>
          <div class="lead">{ch && isSpr() ? ch.lead : `${o.name} · ${o.sub}`}</div>
        </div>
        {first && last && <div class="small mu" style={{ textAlign: 'right' }}>выполнено шагов: <b class="num" style={{ color: 'var(--ink)' }}>{doneN}</b><br />{fmtWhen(first.t, s.clock)} — {fmtWhen(last.t, s.clock)} · {fmtDur(last.t - first.t)}</div>}
      </div>
      {ch && <div style={{ marginBottom: 18 }}><Stages chainId={run.chain} /></div>}
      {(() => {
        const mine = run.tokens.filter((k) => !k.join && !k.wait).map((k) => nodeOf(run.proc, k.n)).filter((n) => n && n.role === role.value);
        if (!mine.length) return null;
        return (
          <section class="card actcard" style={{ marginBottom: 18 }}>
            <div class="acthd" style={{ borderRadius: 'var(--r)', borderBottom: 0, alignItems: 'center' }}>
              <span class="ticon"><Icon n="hand" /></span>
              <div class="grow">
                <div class="xs mu b" style={{ textTransform: 'uppercase', letterSpacing: '.05em' }}>Требуется от вас</div>
                {mine.map((n) => <div style={{ fontSize: 17, fontWeight: 650, marginTop: 2 }}>{titleFor(run, n, s)}</div>)}
              </div>
              {mine.map((n) => <Btn kind="primary" size="lg" icon="arrow" href={`#/task/${run.id}/${n.id}`}>Открыть поручение</Btn>)}
            </div>
          </section>
        );
      })()}
      {isSpr() && <Card title="Маршрут процесса" sub="Кто и в каком порядке выполняет шаги: выполненные, текущие и следующие по регламенту TO-BE" style={{ marginBottom: 18 }}>
        <RouteMap items={items} s={s} />
        <div class="row wrap small mu" style={{ gap: 16, marginTop: 10 }}>
          <span class="row gap6"><span class="rstep done" style={{ width: 22, minHeight: 14, padding: 0 }} />выполнено</span>
          <span class="row gap6"><span class="rstep cur" style={{ width: 22, minHeight: 14, padding: 0 }} />выполняется</span>
          <span class="row gap6"><span class="rstep next" style={{ width: 22, minHeight: 14, padding: 0 }} />далее</span>
          <span class="row gap6"><Icon n="gear" s={14} />шаг выполняет система</span>
        </div>
      </Card>}
      <div class="grid g21">
        {isSpr() ? <Card title="История и следующие шаги"><Steps run={run} s={s} /></Card>
          : <Card title="Статус и журнал"><StatusTrail run={run} s={s} limit={30} /></Card>}
        <div class="col" style={{ gap: 18 }}>
          {w && <Card title={o.name} sub={o.sub} right={<Link to={`/object/${w.id}`} class="btn ghost sm">Карточка</Link>}><Field3D mode="well" focus={w.id} height={260} legend={false} hint={false} /></Card>}
          <Card title="Документы процесса"><Docs items={items} /></Card>
        </div>
      </div>
    </div>
  );
}

export function RunsPage() {
  const s = st.value;
  const r = role.value;
  const runs = Object.values(s.runs).filter((x) => x.hist.some((h) => h.by === r || h.role === r) || x.tokens.some((k) => nodeOf(x.proc, k.n)?.role === r));
  const other = Object.values(s.runs).filter((x) => !runs.includes(x));
  const Row = ({ run }) => {
    const cur = run.tokens.filter((k) => !k.join).map((k) => nodeOf(run.proc, k.n));
    return (
      <a class="li" href={`#/run/${run.id}`}>
        <Spr><span class="bdg info" style={{ minWidth: 46, justifyContent: 'center' }}>{run.proc}</span></Spr>
        <div class="grow"><div class="t">{run.title}</div><div class="s ell">{run.status === 'done' ? 'Завершён' : cur.map((n) => `${ROLES[n.role]?.short || 'Система'}: ${n.title}`).join(' · ')}</div></div>
        <Spr>{run.chain && <Badge tone="ai">сквозной сценарий</Badge>}</Spr>
        <Badge tone={run.status === 'done' ? 'ok' : 'line'}>{run.status === 'done' ? 'завершён' : 'в работе'}</Badge>
      </a>
    );
  };
  return (
    <div class="page">
      <div class="ph"><div class="grow"><h1>Мои процессы</h1><div class="lead">Экземпляры процессов, в которых участвует роль {ROLES[r].name}, и остальные процессы актива.</div></div><Btn kind="primary" icon="flow" href="#/chain">Сквозной сценарий</Btn></div>
      <div class="grid g2">
        <Card title="С моим участием" pad0><div class="list" style={{ marginTop: 8 }}>{runs.map((x) => <Row run={x} />)}</div></Card>
        <Card title="Другие процессы актива" pad0><div class="list" style={{ marginTop: 8 }}>{other.map((x) => <Row run={x} />)}</div></Card>
      </div>
    </div>
  );
}
