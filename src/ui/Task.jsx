import { useState, useMemo } from 'preact/hooks';
import { Card, Badge, Btn, Avatar, RoleTag, SysChip, DocChip, Link, fmtWhen, fmtDur, Empty, Spr, isSpr } from './kit.jsx';
import { Icon } from './icons.jsx';
import { formFor, Options, AiBlock, AutoResults, titleFor } from './forms.jsx';
import { aiOut } from './aiout.jsx';
import { ROLES, procName, stepSystems, aiOf, isAuto, PROC } from '../data/catalog.js';
import { nodeOf, predict, tasksFor } from '../engine/exec.js';
import { st, role, completeTask, toast, setRole } from '../state.js';
import { go } from '../router.js';
import { objOf } from '../data/story.js';
import { dueOf, fromWhom } from './Tasks.jsx';
import { Field3D } from './Field3D.jsx';
import { WELL } from '../data/field.js';

// Ход процесса: выполненные шаги, текущие и прогноз следующих
export function Steps({ run, s, upto = 5, compact }) {
  const scope = run.chain ? Object.values(s.runs).filter((r) => r.chain === run.chain) : [run];
  const done = scope.flatMap((r) => r.hist.filter((h) => h.code).map((h) => ({ r, h, n: nodeOf(r.proc, h.n), kind: 'done' })));
  done.sort((a, b) => a.h.t - b.h.t);
  const cur = scope.flatMap((r) => r.status === 'active' ? r.tokens.filter((k) => !k.join).map((k) => ({ r, k, n: nodeOf(r.proc, k.n), kind: k.wait ? 'wait' : 'cur' })) : []);
  // Прогноз
  const p = useMemo(() => predict(s, run.chain ? { chain: run.chain } : { id: run.id }, 90), [s, run.id]);
  const pr = run.chain ? Object.values(p.runs).filter((r) => r.chain === run.chain) : [p.runs[run.id]];
  const knownIds = new Set(done.map((x) => x.r.id + x.h.n + x.h.t));
  const future = pr.flatMap((r) => r.hist.filter((h) => h.code && !h.seeded).map((h) => ({ r, h, n: nodeOf(r.proc, h.n) })))
    .filter((x) => x.h.t > s.clock && !knownIds.has(x.r.id + x.h.n + x.h.t))
    .filter((x) => !cur.some((c) => c.r.id === x.r.id && c.n.id === x.n.id))
    .sort((a, b) => a.h.t - b.h.t);
  const shownDone = compact ? done.slice(-upto) : done;
  const items = [...shownDone, ...cur, ...future.slice(0, compact ? upto : 60).map((x) => ({ ...x, kind: 'next' }))];
  let lastProc = null;
  return (
    <div class="steps">
      {compact && done.length > upto && <div class="xs mu" style={{ margin: '0 0 6px 39px' }}>ещё {done.length - upto} выполненных шагов выше</div>}
      {items.map((x) => {
        const n = x.n;
        const brk = run.chain && x.r.proc !== lastProc ? x.r.proc : null;
        lastProc = x.r.proc;
        const r = ROLES[n.role];
        const auto = isAuto(n) || n.role === 'ext';
        const h = x.h;
        return (
          <>
            {brk && <div class="pbreak">{isSpr() ? `${brk} · ` : ''}{procName(brk)}</div>}
            <div class={`st ${x.kind}`}>
              <span class={`m ${auto ? 'auto' : ''}`} style={{ background: r?.color || '#7a8699' }}>
                {x.kind === 'done' ? (auto ? <Icon n="gear" s={13} /> : <Icon n="check" s={14} c="#fff" w={2.4} />) : auto ? <Icon n="gear" s={13} /> : (r?.ini || '··')}
              </span>
              <div class="grow">
                <div class="t">{n.title}</div>
                <div class="s">
                  {auto ? (n.role === 'ext' ? 'Внешняя организация' : 'Система') : r?.name}
                  {x.kind === 'done' && ` · ${fmtWhen(h.t, s.clock)}`}
                  {x.kind === 'cur' && ' · выполняется сейчас'}
                  {x.kind === 'wait' && ` · ${x.k.wait.label}`}
                  {x.kind === 'next' && ' · далее'}
                  {h?.decision && ` · решение: ${h.decision}`}
                </div>
              </div>
            </div>
          </>
        );
      })}
    </div>
  );
}

// Статус шага для пользователя: что сейчас происходит с работой
export function statusOf(n) {
  const t = (n.title || '').toLowerCase();
  if (/согласов|утвержд|рассмотр|приемк|приёмк/.test(t)) return 'На согласовании';
  if (/экспертиз/.test(t)) return 'На экспертизе';
  if (n.type === 'manualTask' || /выполнение|исполнение|проведение/.test(t)) return 'Выполняются работы';
  if (/контрол|мониторинг/.test(t)) return 'На контроле';
  return 'В работе';
}

// Статус и журнал движения работы — без схемы процесса и будущих шагов
export function StatusTrail({ run, s, limit = 8, journalOnly = false }) {
  const scope = run.chain ? Object.values(s.runs).filter((r) => r.chain === run.chain) : [run];
  const cur = scope.flatMap((r) => (r.status === 'active' ? r.tokens.filter((k) => !k.join).map((k) => ({ r, k, n: nodeOf(r.proc, k.n) })) : []));
  const done = scope.flatMap((r) => r.hist.filter((h) => h.code).map((h) => ({ r, h, n: nodeOf(r.proc, h.n) }))).sort((a, b) => b.h.t - a.h.t);
  const shown = done.slice(0, limit);
  return (
    <div class="col" style={{ gap: 12 }}>
      {!journalOnly && <div class="col" style={{ gap: 8 }}>
        {cur.length === 0 && <div class="row"><Badge tone="ok">Завершено</Badge></div>}
        {cur.map((x) => (
          <div class="row" style={{ alignItems: 'flex-start' }}>
            <Avatar role={x.n.role} s={28} />
            <div class="grow">
              <div class="b small">{x.k.wait ? 'Ожидает' : statusOf(x.n)} · {ROLES[x.n.role]?.name}</div>
              <div class="xs mu">{x.k.wait ? x.k.wait.label : titleFor(x.r, x.n, s)} · с {fmtWhen(x.k.t, s.clock)}</div>
            </div>
          </div>
        ))}
      </div>}
      <div>
        {!journalOnly && <div class="xs mu b" style={{ textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 6 }}>Журнал</div>}
        {done.length === 0 && <div class="xs mu">Записей пока нет</div>}
        {shown.map((x) => {
          const auto = isAuto(x.n) || x.n.role === 'ext';
          return (
            <div class="row" style={{ alignItems: 'flex-start', padding: '5px 0', borderTop: '1px solid var(--line2)' }}>
              <Icon n={auto ? 'gear' : 'check'} s={14} c={auto ? 'var(--mu)' : 'var(--ok)'} style={{ marginTop: 2 }} />
              <div class="grow">
                <div class="small">{titleFor(x.r, x.n, s)}</div>
                <div class="xs mu">{auto ? 'Система' : ROLES[x.h.by || x.n.role]?.name} · {fmtWhen(x.h.t, s.clock)}</div>
              </div>
            </div>
          );
        })}
        {done.length > limit && <div class="xs mu" style={{ marginTop: 4 }}>и ещё {done.length - limit} записей</div>}
      </div>
    </div>
  );
}

export function Regulation({ run, node }) {
  const sy = stepSystems(node);
  return (
    <div class="col" style={{ gap: 12 }}>
      <div class="small"><span class="mu">Процесс</span><br /><b>{run.proc} · {PROC[run.proc].title}</b></div>
      <div class="small"><span class="mu">Шаг по регламенту TO-BE</span><br /><b>{node.code} · {node.title}</b></div>
      <div class="small"><span class="mu">Исполнитель</span><br /><RoleTag role={node.role} /> <span class="xs mu">{node.type === 'manualTask' ? 'ручная операция с отметкой в системе' : node.type === 'serviceTask' ? 'выполняет система' : 'действие в системе'}</span></div>
      {sy.length > 0 && <div><div class="small mu" style={{ marginBottom: 6 }}>Системы шага</div><div class="chips">{sy.map((x) => <SysChip id={x} />)}</div></div>}
      {(node.docsIn.length > 0 || node.docsOut.length > 0) && <div><div class="small mu" style={{ marginBottom: 6 }}>Документы</div><div class="chips">{[...node.docsIn, ...node.docsOut].map((d) => <DocChip name={d} />)}</div></div>}
      <Link to={`/process/${encodeURIComponent(run.proc)}?step=${encodeURIComponent(node.code)}`} class="btn soft sm" style={{ alignSelf: 'flex-start' }}><Icon n="flow" s={14} />Схема процесса</Link>
    </div>
  );
}

export function Task({ runId, nodeId }) {
  const [v, setV] = useState(null);
  const s = st.value;
  const run = s.runs[runId];
  if (!run) return <div class="page"><Empty>Процесс не найден</Empty></div>;
  const node = nodeOf(run.proc, nodeId);
  if (!node) return <div class="page"><Empty>Поручение не найдено — откройте его из входящих</Empty></div>;
  const tok = run.tokens.find((k) => k.n === nodeId && !k.join);
  const mine = tok && !tok.wait && node.role === role.value;
  const ctxBase = { run, node, s, v: v || {} };
  const f0 = formFor(ctxBase);
  const vals = v || f0.init || {};
  const f = formFor({ ...ctxBase, v: vals });
  const set = (k, x) => setV(typeof k === 'object' ? { ...vals, ...k } : { ...vals, [k]: x });
  const o = objOf(run.obj);
  const w = WELL[run.obj];

  const act = (a) => {
    const res = completeTask(run.id, node.id, {
      decision: a.decision ? a.decision(vals) : undefined,
      choices: a.choices ? a.choices(vals) : undefined,
      data: a.data ? a.data(vals) : undefined,
      dur: a.dur,
    });
    const after = st.value;
    const fresh = (res.fresh || []).map(({ runId: rid, nodeId: nid }) => ({ r: after.runs[rid], n: nodeOf(after.runs[rid].proc, nid) }));
    const next = fresh.find((x) => x.n.role !== role.value) || fresh[0];
    if (next) {
      const nr = next.n.role;
      toast({
        role: nr,
        title: `Задача передана: ${ROLES[nr]?.name}`,
        text: `${titleFor(next.r, next.n, after)} · ${next.r.title}`,
        actionLabel: nr === role.value || !isSpr() ? 'Открыть задачу' : `Войти как ${ROLES[nr]?.short}`,
        action: () => { setRole(nr); go(`/task/${next.r.id}/${next.n.id}`); },
        ms: 14000,
      });
    } else {
      // Новых задач нет — показываем, кого ждёт процесс (та же цепочка или тот же экземпляр)
      const r0 = after.runs[run.id];
      const scope = Object.values(after.runs).filter((x) => x.status === 'active' && (r0.chain ? x.chain === r0.chain : x.id === r0.id));
      const pend = scope.flatMap((x) => x.tokens.filter((k) => !k.join && !k.wait).map((k) => ({ r: x, n: nodeOf(x.proc, k.n) })));
      const waiting = pend.find((x) => x.n.role !== role.value) || pend.find((x) => x.n.role === role.value);
      const wt = scope.flatMap((x) => x.tokens.filter((k) => k.wait).map((k) => k.wait.label))[0];
      if (waiting) {
        const nr = waiting.n.role;
        toast({ role: nr, title: nr === role.value ? 'Шаг выполнен · следующая задача у вас' : `Шаг выполнен · процесс ждёт: ${ROLES[nr]?.name}`, text: `${titleFor(waiting.r, waiting.n, after)}${wt ? ` · параллельно: ${wt.toLowerCase()}` : ''}`,
          actionLabel: nr === role.value || !isSpr() ? 'Открыть задачу' : `Войти как ${ROLES[nr]?.short}`, action: () => { setRole(nr); go(`/task/${waiting.r.id}/${waiting.n.id}`); }, ms: 14000 });
      } else {
        toast({ role: role.value, title: 'Шаг выполнен', text: r0.status === 'done' ? 'Процесс завершён' : 'Процесс продолжен системой', ms: 6000 });
      }
    }
    const own = tasksFor(after, role.value);
    const same = fresh.find((x) => x.n.role === role.value);
    if (same) go(`/task/${same.r.id}/${same.n.id}`);
    else go(own.length ? '/tasks' : `/run/${run.id}`);
  };

  const fw = tok ? fromWhom(run, tok) : null;
  const due = tok ? dueOf(tok, node) : null;
  const doneH = !tok && [...run.hist].reverse().find((h) => h.n === nodeId);

  return (
    <div class="page">
      <div class="ph">
        <div class="grow">
          <div class="row wrap" style={{ gap: 8, marginBottom: 8 }}>
            <Badge tone="info">{isSpr() ? `${run.proc} · ` : ''}{procName(run.proc)}</Badge>
            <Spr>{run.chain && <Badge tone="ai">сквозной сценарий</Badge>}</Spr>
            {tok && !tok.wait && <Badge tone={s.clock > due ? 'bad' : 'line'}>{s.clock > due ? 'просрочена' : `срок ${fmtWhen(due, s.clock)}`}</Badge>}
            {!tok && <Badge tone="ok">выполнено {doneH ? fmtWhen(doneH.t, s.clock) : ''}</Badge>}
          </div>
          <h1>{f.title}</h1>
          <div class="lead">{run.title}{fw ? ` · поступила от: ${fw.label}, ${fmtWhen(tok.t, s.clock)}` : ''}</div>
        </div>
        <RoleTag role={node.role} />
      </div>
      <div class="tp">
        <div class="card">
          {f.lead && <div class="fblock" style={{ background: 'var(--surface)', borderRadius: '12px 12px 0 0' }}><p style={{ fontSize: 15, color: 'var(--ink2)' }}>{f.lead}</p></div>}
          {f.blocks.map((b) => {
            let body = b.body;
            if (typeof body === 'function') body = body(set, vals);
            if (b.auto) { body = <AutoResults run={run} s={s} />; if (!run.hist.some((h) => h.code && (h.auto || h.ext))) return null; }
            if (b.ai || b.aiFrom) {
              const refs = b.ai ? aiOf(run.proc, node.code).map((a) => ({ a, proc: run.proc, code: node.code, chain: run.chain }))
                : b.aiFrom.flatMap(([p, c]) => aiOf(p, c).map((a) => ({ a, proc: p, code: c, chain: run.chain })));
              // В рабочем режиме — только ИИ с результатом по объекту; описания моделей — в «Справке»
              const vis = refs.filter((x) => isSpr() || aiOut(x.chain, x.proc, x.code, x.a.code));
              if (!vis.length) return null;
              refs.length = 0; refs.push(...vis);
              body = <AiBlock refs={refs} />;
            }
            const h = (b.ai || b.aiFrom) && !isSpr() ? 'Результат ИИ' : b.h;
            return <div class="fblock"><h4><Icon n={b.icon || 'doc'} s={15} />{h}</h4>{body}</div>;
          })}
          {mine && f.decisionItems && (
            <div class="fblock"><h4><Icon n="flow" s={15} />Решение · {f.decisionGw.name}</h4>
              <Options value={vals.dec} onChange={(x) => set('dec', x)} items={f.decisionItems} />
            </div>
          )}
          {node.docsOut.length > 0 && (
            <div class="fblock"><h4><Icon n="doc" s={15} />Результат шага</h4><div class="chips">{node.docsOut.map((d) => <DocChip name={d} />)}</div><Spr><div class="xs mu" style={{ marginTop: 8 }}>Документ формируется системой по данным шага и доступен следующим участникам.</div></Spr></div>
          )}
          {mine ? (
            <div class="actbar">
              {f.actions.map((a) => <Btn kind={a.primary ? 'primary' : ''} size="lg" icon={a.primary ? 'check' : null} onClick={() => act(a)}>{a.label}</Btn>)}
              <Spr><span class="xs mu sp">После выполнения процесс перейдёт к следующему участнику автоматически</span></Spr>
            </div>
          ) : (
            <div class="actbar">
              {tok && tok.wait && <span class="small"><Icon n="clock" s={15} /> {tok.wait.label}</span>}
              {tok && !tok.wait && <><span class="small">{statusOf(node)} · <b>{ROLES[node.role]?.name}</b></span><Spr><Btn kind="soft" size="sm" onClick={() => setRole(node.role)}>Войти как {ROLES[node.role]?.short}</Btn></Spr></>}
              {!tok && <span class="small">{isAuto(node) ? 'Выполнено системой' : `Выполнено · ${ROLES[doneH?.by || node.role]?.name || ''}`}{doneH ? `, ${fmtWhen(doneH.t, s.clock)}` : ''}. <Link to={`/run/${run.id}`}>Статус работы</Link></span>}
            </div>
          )}
        </div>
        <div class="col" style={{ gap: 18 }}>
          <Card title={o.name} sub={o.sub} right={w && <Link to={`/object/${w.id}`} class="btn ghost sm">Карточка</Link>}>
            {w && w.type !== 'inj' && <Field3D mode="well" focus={w.id} height={230} legend={false} hint={false} labels={false} />}
          </Card>
          {isSpr() ? (
            <Card title="Ход процесса" sub={run.chain ? `Сквозной сценарий: ${run.chain === 'C1' ? 'Р4 → Б3 → Р4' : 'Д2 → Д4 → Б3'}` : run.title} right={<Link to={`/run/${run.id}`} class="btn ghost sm">Подробно</Link>}>
              <Steps run={run} s={s} compact upto={4} />
            </Card>
          ) : (
            <Card title="Статус работы" sub={run.title} right={<Link to={`/run/${run.id}`} class="btn ghost sm">Подробно</Link>}>
              <StatusTrail run={run} s={s} limit={5} />
            </Card>
          )}
          <Spr><Card title="Шаг по регламенту"><Regulation run={run} node={node} /></Card></Spr>
        </div>
      </div>
    </div>
  );
}
