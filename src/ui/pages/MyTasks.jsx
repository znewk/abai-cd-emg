// «Задачи» (у КМГИ и ПИ — «Экспертизы», стартовая): только мой текущий шаг.
// Источники: поручения работ и регламента (inboxFor) + отклонения, где действие стадии за моей ролью.
import { useState } from 'preact/hooks';
import './Dev.css';
import { st, role } from '../../state.js';
import { go } from '../../router.js';
import { Module } from '../Module.jsx';
import { fmtWhen, Spr } from '../kit.jsx';
import { DEVS, DATA_AT } from '../../data/asset.js';
import { devView, openDevs, StageText, rateText, expText, moneyText } from '../dev/devkit.jsx';
import { WORKS, workState, inboxFor } from '../../data/works.js';
import { nodeOf } from '../../engine/exec.js';
import { objOf } from '../../data/story.js';
import { linkOfAct } from '../Work.jsx';
import { stageActions, stepTitle, actorsOf, ownerRole, ROLE_NAME, openTasks, STAGE_H, term } from './DevLogic.jsx';

const H = 3600000;
const DEV_OF_WORK = Object.fromEntries(DEVS.filter((d) => d.work).map((d) => [d.work, d.id]));
const CARD_ACTS = new Set(['a1', 'a2', 'a3', 'b1']); // шаги, которые решаются в карточке отклонения

function sinceOf(v, s) {
  const last = v.log[v.log.length - 1];
  return last?.t || s.clock - (STAGE_H[v.id] || 1) * H;
}

function collect(s, me) {
  const expert = me === 'kmgi' || me === 'pi';
  const mine = [];
  // 1) Поручения работ C1/C2 и шаги регламента
  for (const it of inboxFor(s, me)) {
    if (it.kind === 'act') {
      const W = WORKS[it.wid], ws = workState(s, it.wid);
      const prev = Object.entries(ws.acts).filter(([, a]) => a.done).sort((a, b) => b[1].t - a[1].t)[0];
      const devId = DEV_OF_WORK[it.wid];
      const due = it.since + (expert ? 120 : it.approval ? 24 : 8) * H;
      mine.push({ key: it.key, what: term(it.title), obj: term(objOf(W.obj).name), from: prev ? ROLE_NAME(W.acts[prev[0]].role) : 'Система · сигнал',
        since: it.since, dueT: due, late: due < s.clock, to: devId && CARD_ACTS.has(it.aid) ? `/dev/${devId}` : linkOfAct(it.wid, it.aid, me),
        toLabel: devId && CARD_ACTS.has(it.aid) ? 'Карточка отклонения' : 'Поручение', dev: devId, wid: it.wid, aid: it.aid, approval: it.approval, work: W.title });
    } else {
      const run = s.runs[it.runId];
      const n = run && nodeOf(run.proc, it.nodeId);
      const h = run && [...run.hist].reverse().find((x) => x.code && x.t <= it.since);
      const due = it.since + (expert ? 120 : it.approval ? 24 : 8) * H;
      mine.push({ key: it.key, what: term(n?.title || it.title), obj: run ? term(objOf(run.obj).name) : '', from: h ? (h.auto ? 'Система' : ROLE_NAME(h.by || h.role)) : 'Система',
        since: it.since, dueT: due, late: due < s.clock, to: `/task/${it.runId}/${it.nodeId}`, toLabel: expert ? 'Исходный расчёт' : 'Поручение', approval: it.approval, work: term(it.work) });
    }
  }
  // 2) Отклонения, где действие текущей стадии за моей ролью
  const others = [];
  for (const v of openDevs(s)) {
    const a = stageActions(v, me);
    const viaWork = v.ws?.exists && !(a && (a.task || /^Выбрать вариант/.test(a.primary[0])));
    if (a && !viaWork) {
      const t = a.task;
      mine.push({ key: 'dev-' + v.id + (t ? t.id : ''), what: t ? t.title : stepTitle(v, me), obj: v.obj, from: t ? t.from || v.owner : v.data.approval?.status === 'pending' ? ROLE_NAME(v.data.approval.by || 'cio') : 'Система · правило',
        since: sinceOf(v, s), dueText: t ? t.due : v.due, late: !!v.overdue, to: `/dev/${v.id}`, toLabel: 'Карточка отклонения', dev: v.id });
    }
    const acts = actorsOf(v);
    if (ownerRole(v.owner) === me && acts.length && !acts.includes(me)) {
      others.push({ key: 'wait-' + v.id, what: `Ожидает: ${acts.map(ROLE_NAME).join(', ')}`, obj: v.obj, from: v.owner, since: sinceOf(v, s), dueText: openTasks(v)[0]?.due || v.due, late: !!v.overdue, to: `/dev/${v.id}`, toLabel: 'Карточка отклонения', dev: v.id, waiting: true });
    }
  }
  mine.sort((a, b) => (b.late - a.late) || a.since - b.since);
  return { mine, others };
}

function Panel({ it, s, me }) {
  if (!it) return <section class="dv-panel"><div class="dv-empty-pv">Строка открывает суть задачи и решение.</div></section>;
  const v = it.dev ? devView(s, it.dev) : null;
  const acts = v && !it.waiting ? stageActions(v, me) : null;
  const ws = it.wid ? workState(s, it.wid) : null;
  return (
    <section class="dv-panel dv-tkp">
      <div class="dv-pv">
        <div><h3>{it.what}</h3>{it.work && <div class="dv-sub">{it.work}</div>}</div>
        {v && <p>{v.cause}. {v.kind === 'data' ? 'Потери не оценены: замер не подтверждён.' : v.kind === 'effect' ? `Ожидалось +${String(v.effect.expected).replace('.', ',')} т/сут.` : `Темп потерь ${rateText(v)}${v.rate != null ? ' т/сут' : ''}, ожидаемые потери ${expText(v)} т (${moneyText(v)} млн ₸).`}</p>}
        {v && <div class="xs"><StageText d={v} /></div>}
        {ws?.exists && !v && <div class="xs dv-mu">этап: {ws.stages.find((x) => x.cur)?.title || 'завершение'}</div>}
        <div class="dv-acts">
          {acts ? <button type="button" class="abai-button abai-button--primary" onClick={acts.primary[1]}>{acts.primary[0]}</button>
            : !it.waiting && <button type="button" class="abai-button abai-button--primary" onClick={() => go(it.to)}>{it.approval ? 'Рассмотреть' : 'Открыть поручение'} →</button>}
          {acts?.more?.slice(0, 1).map(([l, f]) => <button type="button" class="abai-button" onClick={f}>{l}</button>)}
        </div>
        {acts?.approval && <span class="xs dv-mu">подписание в СЭД</span>}
        <a class="abai-button abai-button--text" href={`#${it.to}`}>{it.toLabel} →</a>
      </div>
    </section>
  );
}

export function MyTasksPage() {
  const s = st.value, me = role.value;
  const expert = me === 'kmgi' || me === 'pi';
  const [flt, setFlt] = useState('mine');
  const [sel, setSel] = useState(null);
  const { mine, others } = collect(s, me);
  const late = mine.filter((x) => x.late);
  const list = flt === 'late' ? late : flt === 'others' ? others : mine;
  const cur = list.find((x) => x.key === sel) || list[0];
  const title = expert ? 'Экспертизы' : 'Задачи';
  const modes = (
    <div class="abai-segmented-control abai-segmented-control--default" role="radiogroup" aria-label="Фильтр задач">
      {[['mine', `На мне · ${mine.length}`], ['late', `Просрочено · ${late.length}`], ['others', `Ожидают других · ${others.length}`]].map(([k, l]) => (
        <button type="button" role="radio" aria-checked={flt === k} class={`abai-segmented-control__option ${flt === k ? 'abai-segmented-control__option--active' : ''}`} onClick={() => { setFlt(k); setSel(null); }}>{l}</button>
      ))}
    </div>
  );
  const empty = flt === 'late' ? 'Просроченных задач нет.'
    : flt === 'others' ? 'Шагов, ожидающих других участников, нет.'
      : me === 'kmg' ? `Решений на уровне КМГ сейчас не требуется. Проверено на ${DATA_AT}.`
        : `Задач на вас нет. Проверено на ${DATA_AT}.`;
  return (
    <Module crumbs={[[title]]} badge={{ label: `Данные на ${DATA_AT}`, tone: 'neutral' }} toolbarExtra={modes}
      aside={<Panel it={cur} s={s} me={me} />}>
      <section class="dv-panel">
        <header><h3>{expert ? 'Экспертизы на роли' : 'Мой текущий шаг'} · {ROLE_NAME(me)}</h3><span class="dv-meta">сначала просроченные, затем поступившие раньше</span></header>
        <div class="dv-pb0">
          {!list.length ? <div class="dk-empty">{empty}</div> : (
            <table class="tbl dv-tk">
              <thead><tr><th>{expert ? 'Экспертиза' : 'Что сделать'}</th><th>Объект</th><th>От кого</th><th>Поступило</th><th>{expert ? 'Срок (норматив 5 сут)' : 'Срок'}</th><th>{expert ? 'Исходный расчёт' : 'Источник'}</th></tr></thead>
              <tbody>{list.map((x) => (
                <tr class={`click ${cur && cur.key === x.key ? 'sel' : ''}`} onClick={() => setSel(x.key)}>
                  <td class="dv-what">{x.what}{x.approval && <div class="xs">решение</div>}</td>
                  <td>{x.obj}</td>
                  <td>{x.from}</td>
                  <td class="nowrap">{fmtWhen(x.since, s.clock)}</td>
                  <td class="nowrap">{x.late ? <span class="dv-late">{x.dueText ? `просрочено · ${x.dueText}` : `просрочено · ${fmtWhen(x.dueT, s.clock)}`}</span> : x.dueText || fmtWhen(x.dueT, s.clock)}</td>
                  <td><a href={`#${x.to}`} onClick={(e) => e.stopPropagation()}>{x.toLabel} →</a></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </section>
      <Spr><div class="xs dv-mu">«Задачи» показывают только текущий шаг роли: поручения работ и регламента и действия стадии отклонений. Счётчик меню — у «Задач».</div></Spr>
    </Module>
  );
}
