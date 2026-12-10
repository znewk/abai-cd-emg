// Карточка отклонения (уровень 3, страница): шапка со стадией и главным действием, «Почему сработало», «Где»,
// разделы по стадиям (текущая раскрыта, пройденные — строка-итог, будущие скрыты), вкладки «Скважины», «События потерь», «Журнал решений».
import { useState } from 'preact/hooks';
import './Dev.css';
import { st, role } from '../../state.js';
import { go } from '../../router.js';
import { Toolbar } from '../Module.jsx';
import { Spr, LineTabs, fmtWhen } from '../kit.jsx';
import { DEV, STAGES, STAGE, EVENTS, WS, QUEUE, INFRA, BLK3, CAT, DQ, STATE_LABEL, devOfWell, mln, DATA_AT, GROUP, LOSS_CATS } from '../../data/asset.js';
import { devView, StageSteps, StageText, Due, rateText, expText, moneyText, TrendArrow } from '../dev/devkit.jsx';
import { TrendChart, BarRank, Bullet, fmt, fmtSigned } from '../viz.jsx';
import { AssetMap } from '../AssetMap.jsx';
import { WELL, NODE } from '../../data/field.js';
import { WORKS } from '../../data/works.js';
import { linkOfAct } from '../Work.jsx';
import {
  stageActions, waitText, hypsOf, DROP_HYP, variantsOf, recVariant, tasksOf, EFF_TYPE, checkDate, PAST, expectedOf, ROLE_NAME, openWorkAct,
} from './DevLogic.jsx';

// ---------- Ряды для «Почему сработало» ----------
// В asset.js: помесячные компенсация и Pпл блока 3 (14 мес), суточные ряды скв. 2117 и коллектора ГЗУ-7.
const BLK3_COMP14 = [101, 100, 97, 95, 94, 92, 91, 90, 89, 88, 86, 86, 85, 84];
const BLK3_P14 = [10.6, 10.6, 10.6, 10.5, 10.3, 10.2, 10.0, 9.8, 9.7, 9.5, 9.3, 9.2, 9.0, 8.9];
const M14 = BLK3_COMP14.map((_, i) => new Date(2025, 9 + i, 1).getTime());
const D14 = Array.from({ length: 14 }, (_, i) => new Date(2026, 10, 26 + i).getTime());
const W2117_LIQ = D14.map((_, i) => +(25 - (10 * i) / 13 + (i % 3 === 1 ? 0.4 : i % 3 === 2 ? -0.3 : 0)).toFixed(1));
const W2117_PIN = D14.map((_, i) => +(3.1 + (0.8 * i) / 13).toFixed(2));
const D21 = Array.from({ length: 21 }, (_, i) => new Date(2026, 10, 19 + i).getTime());
const GZU7_P = D21.map((_, i) => +(1.0 + (0.6 * i) / 20 + (i % 4 === 2 ? 0.03 : 0)).toFixed(2));
const ser = (xs, ys, name) => [{ id: 'f', name, role: 'fact', data: xs.map((x, i) => ({ x, y: ys[i] })) }];

const RULES = {
  'd-pzp': 'Снижение коэффициента продуктивности более 15 % за 30 сут по замерам ГЗУ',
  'd-gno': 'Насос вне рабочей зоны или подача ниже техрежима более 10 % 7 сут подряд',
  'd-queue': 'Ожидание ремонта более 24 ч или темп потерь в ожидании выше 5 т/сут',
  'd-f12': 'Три и более отключений фидера за 30 сут (правило повторяемости)',
  'd-gzu7': 'Давление в коллекторе выше 1,0 МПа более 7 сут',
  'd-grp': 'Перенос ГТМ из месячной программы',
  'd-rupt': 'Останов скважин по порыву выкидной линии (событие ООС)',
  'd-2117': 'Подача ниже техрежима более 30 % за 14 сут при росте Pприём',
  'd-1305': 'Расхождение ИСУ и ГЗУ более 3 сут',
  'd-1342': 'Наступил срок проверки эффекта: 21 сут после мероприятия',
};

function Panel({ title, meta, children, cls = '', right }) {
  return <section class={`dv-panel ${cls}`}><header><h3>{title}</h3>{meta && <span class="dv-meta">{meta}</span>}<span class="grow" />{right}</header><div class="dv-pb">{children}</div></section>;
}
const Fact = ({ l, v, u, d, sm }) => <div class="dv-fact"><div class="l">{l}</div><div class={`v ${sm ? 'dv-sm' : ''}`}>{v}{u && <small>{u}</small>}</div>{d && <div class="d">{d}</div>}</div>;
const wnum = (id) => WELL[id]?.num || id.replace(/^w/, '');
const WellLink = ({ id }) => <a href={`#/well/${wnum(id)}`}>{wnum(id)}</a>;

// ---------- Почему сработало ----------
function Why({ v }) {
  const rule = v.rule || RULES[v.id] || 'Порог по категории потерь';
  let body = null;
  if (v.id === 'd-blk3') {
    body = (
      <div class="dv-grid2c">
        <TrendChart title="Компенсация отбора закачкой, текущая, %" meta="14 мес" height={150} unit="%" digits={0} xKind="month" series={ser(M14, BLK3_COMP14, 'Компенсация')}
          norm={{ lo: BLK3.compTarget[0], hi: BLK3.compTarget[1], label: `Цель ${BLK3.compTarget[0]}–${BLK3.compTarget[1]}` }} limits={{ dev: [90, null] }} />
        <TrendChart title="Пластовое давление, расчёт, МПа" meta={`замеры КВУ: ${BLK3.pMeas.map((m) => `${m[0].replace('КВУ ', '')} — ${fmt(m[1], 1)}`).join(', ')}`} height={150} unit="МПа" digits={1} xKind="month"
          series={ser(M14, BLK3_P14, 'Pпл')} refs={[{ y: BLK3.pTarget, label: `Цель ${fmt(BLK3.pTarget, 1)}` }]} />
      </div>
    );
  } else if (v.id === 'd-2117') {
    body = (
      <div class="dv-grid2c">
        <TrendChart title="Дебит жидкости, м³/сут" meta="14 сут" height={150} unit="м³/сут" digits={1} series={ser(D14, W2117_LIQ, 'Жидкость')} refs={[{ y: 25, label: 'до снижения 25' }]} />
        <TrendChart title="Давление на приёме насоса, МПа" meta="14 сут · ТМС" height={150} unit="МПа" digits={1} series={ser(D14, W2117_PIN, 'Pприём')} />
      </div>
    );
  } else if (v.id === 'd-gzu7') {
    body = <TrendChart title={`Давление в коллекторе ${INFRA.gzu7.name}, МПа`} meta="21 сут" height={160} unit="МПа" digits={2} series={ser(D21, GZU7_P, 'Давление')}
      norm={{ lo: 0.6, hi: INFRA.gzu7.norm, label: `Норма до ${fmt(INFRA.gzu7.norm, 1)}` }} limits={{ dev: [null, INFRA.gzu7.norm + 0.15] }} />;
  } else if (v.id === 'd-queue') {
    body = (
      <table class="tbl">
        <thead><tr><th>Скважина</th><th>ГНО</th><th class="r">Темп, т/сут</th><th>Ожидание ремонта</th><th class="r">Ждёт</th><th>Заявка</th></tr></thead>
        <tbody>{[...QUEUE].sort((a, b) => b.rate - a.rate).map((q) => (
          <tr><td><a href={`#/well/${q.num}`}>{q.num}</a></td><td>{q.gno}</td><td class="r num">{fmt(q.rate, 1)}</td><td>{q.reason === 'ГНО' ? 'нет установки' : 'нет свободной бригады'} · <span class="dv-mu">{q.cause}</span></td><td class="r num">{q.waitL}</td><td class="num">{q.req}</td></tr>
        ))}</tbody>
      </table>
    );
  } else if (v.id === 'd-f12') {
    const f = INFRA.feeders.find((x) => x.id === 'f12');
    body = (
      <div class="dv-grid2c">
        <div class="dv-facts"><Fact l="Отключений за 30 сут" v={f.out30} /><Fact l="За 365 сут" v={f.out365} /><Fact l="Потери за 30 сут" v={fmt(f.loss30, 0)} u="т" /><Fact l="Скважин на фидере" v={f.wells} />
          <div class="xs dv-mu" style={{ flexBasis: '100%' }}>09.12 14:20–20:50: остановлены 7 скв., 6 перезапущены, скв. 2263 не запустилась (снижение сопротивления изоляции) и ушла в очередь ремонтов.</div></div>
        <BarRank title="Отключения фидеров за 30 сут" unit="" digits={0} rows={INFRA.feeders.map((x) => ({ id: x.id, label: x.name, value: x.out30, extra: `${x.out365} за год` }))} selected="f12" labelW={90} valueHead="Отключений" extraHead="За 365 сут" />
      </div>
    );
  } else if (v.id === 'd-1305') {
    body = <div class="dv-facts"><Fact l="Без достоверного замера" v={DQ.w1305.measAge} u="сут" /><Fact l="Телеметрия и замер" v={DQ.w1305.note} sm /><Fact l="По месторождению без замера более 5 сут" v={DQ.noMeas5} u="скв." /></div>;
  } else if (v.id === 'd-1342') {
    body = <div class="dv-facts"><Fact l="Мероприятие" v="18.11 · смена УЭЦН" sm d="на больший типоразмер по ПГНО" /><Fact l="Факт считается" v="к базовой кривой" sm d="добыча до мероприятия, прогноз падения" /></div>;
  } else if (v.id === 'd-pzp' || v.id === 'd-gno') {
    const c = CAT[v.id === 'd-pzp' ? 'pzp' : 'gno'];
    const g = GROUP.regime;
    body = <div class="dv-facts"><Fact l="Скважин" v={v.wells.length} /><Fact l="Потери за 09.12" v={fmt(v.rate, 1)} u="т" d={`категория «${c.label}»`} /><Fact l="Группа «Режим и сбор» за 09.12" v={fmt(g.t, 1)} u="т" d={`норматив ${g.norm} т · сверх ${fmtSigned(g.over, 1)}`} /></div>;
  } else if (v.id === 'd-rupt') {
    body = <div class="dv-facts"><Fact l="Остановлено" v="3" u="скв." d="с 09.12 06:12" /><Fact l="Разлив" v="0,8" u="м³" d="локализован 07:05" /><Fact l="Порывов на выкидных ГЗУ-10…14 за 12 мес" v={INFRA.ruptures12m[0].n} /></div>;
  } else if (v.id === 'd-grp') {
    body = <div class="dv-facts"><Fact l="Перенесено" v="2" u="ГРП" d="скв. 1452, 1518 · на январь 2027" /><Fact l="Фактор потенциала" v={fmtSigned(-v.rate, 0)} u="т/сут" d="к плану" /></div>;
  }
  return (
    <Panel title="Почему сработало" meta={`данные на ${DATA_AT}`}>
      <p class="dv-rule"><b>Правило:</b> {rule}</p>
      {body}
    </Panel>
  );
}

// ---------- Где ----------
function Where({ v }) {
  const wells = v.wells || [];
  const marks = Object.fromEntries(wells.map((w) => [w, 'dev']));
  let extra = null;
  const show = { inj: true };
  if (v.id === 'd-blk3') { show.blocks = true; BLK3.inj.forEach((c) => { marks[c.id] = 'alarm'; }); extra = <>Нагнетательные: {BLK3.inj.map((c, i) => <>{i > 0 && ' · '}<a href={`#/well/${c.num}`}>{c.num}</a>{c.from === 0 ? ' (простой)' : ''}</>)}</>; }
  if (v.id === 'd-gzu7') { show.gzu = true; show.sp = true; extra = `${INFRA.gzu7.name} · ${CAT.sbor.n} скв.`; }
  if (v.id === 'd-f12') extra = 'ВЛ-6 кВ, фидер 12 · восточный сектор';
  if (wells.length === 1) { const w = WELL[wells[0]]; extra = <>скв. <WellLink id={wells[0]} /> · {w?.gno || ''}{NODE[w?.agzu] ? ` · ${NODE[w.agzu].name}` : ''}{WS[wells[0]]?.blk ? ` · ${WS[wells[0]].blk.replace('blk', 'блок ')}` : ''}</>; }
  const groups = wells.length > 1 ? [{ id: v.id, wells, level: 'dev' }] : [];
  return (
    <Panel title="Где" meta={wells.length ? `${wells.length} скв.` : 'без объекта на карте'}>
      {wells.length ? <AssetMap marks={marks} groups={groups} show={show} height={260} onSelect={(id, kind) => kind === 'well' && WELL[id] && go(`/well/${WELL[id].num}`)} /> : <div class="xs dv-mu">Объект — программа ГТМ, на карте не отображается.</div>}
      {extra && <div class="xs dv-mu" style={{ marginTop: 8 }}>{extra}</div>}
    </Panel>
  );
}

// ---------- Разделы стадий ----------
function Actions({ v, acts }) {
  if (!acts) { const w = waitText(v); return w ? <div class="dv-wait">{w}</div> : null; }
  return (
    <div class="dv-acts" style={{ marginTop: 12 }}>
      <button type="button" class="abai-button abai-button--primary" onClick={acts.primary[1]}>{acts.primary[0]}</button>
      {acts.more.map(([l, f]) => <button type="button" class="abai-button" onClick={f}>{l}</button>)}
    </div>
  );
}

function Hyps({ v }) {
  return (
    <>
      <table class="tbl">
        <thead><tr><th>Гипотеза</th><th>Признаки «за»</th><th>Признаки «против»</th><th>Оценка</th></tr></thead>
        <tbody>{hypsOf(v).map((h) => {
          const out = /исключена/.test(h.est);
          return <tr><td style={{ fontWeight: 600, maxWidth: 260 }}>{h.h}</td><td style={{ maxWidth: 300 }}>{h.pro}</td><td style={{ maxWidth: 260 }}>{h.con}</td><td class={`dv-est ${out ? 'out' : ''}`}>{h.est}</td></tr>;
        })}</tbody>
      </table>
      {DROP_HYP[v.id] && <p class="xs dv-mu" style={{ margin: '8px 0 0' }}>{DROP_HYP[v.id]}</p>}
      {v.id === 'd-blk3' && <p class="dv-model" style={{ margin: '8px 0 0' }}>Расчёт давления по модели · замер на 27 скважинах · расчёт 09.12</p>}
    </>
  );
}

function Variants({ v }) {
  const vs = variantsOf(v);
  if (!vs.length) return <div class="xs dv-mu">Варианты не рассчитаны: стандартное действие по типу отклонения.</div>;
  const chosen = v.data.choice;
  const money = v.kind !== 'data';
  const eff = (x) => (x.eff != null ? <>{fmtSigned(x.eff, 1)} т/сут{x.effLo != null && <div class="xs dv-mu">диапазон {fmt(x.effLo, 0)}–{fmt(x.effHi, 0)}</div>}{x.effText && <div class="xs dv-mu">{x.effText}</div>}</> : x.effText || 'не оценено');
  const rows = [
    ['Мероприятие', (x) => x.what || '—'],
    ['Эффект', eff],
    ...(money ? [['Эффект, млн ₸', (x) => (x.eff != null ? `${fmt(mln(x.eff), 2)} в сутки` : x.saveT ? `${fmt(mln(x.saveT), 1)} разово` : '—')]] : []),
    ['Затраты, млн ₸', (x) => (x.cost == null ? 'не оценены' : x.cost === 0 ? 'без затрат' : fmt(x.cost, 1))],
    ['Срок до эффекта', (x) => x.term],
    ['Риск', (x) => x.risk],
    ['Кто считал', (x) => <span class="dv-model">{x.by}</span>],
    ['Выполнимость', (x) => x.feas],
    ['Согласование', (x) => (x.approval ? 'Департаменты ЭМГ' : 'не требуется')],
  ];
  return (
    <div style={{ overflowX: 'auto' }}>
      <table class="tbl dv-vt">
        <thead><tr><th class="dv-rowh">Вариант</th>{vs.map((x) => (
          <th class={chosen === x.id ? 'dv-on' : ''}><span class="dv-vtitle">{x.title}</span>{x.rec && <span class="dv-rec">Рекомендован расчётом</span>}{chosen === x.id && <span class="dv-chosen">Выбран</span>}{x.ext && <span class="dv-chosen" style={{ color: 'var(--abai-ui-text-2)' }}>добавлен{x.from ? `: ${x.from}` : ' из расчёта'}</span>}</th>
        ))}</tr></thead>
        <tbody>{rows.map(([l, f]) => <tr><td class="dv-rowh">{l}</td>{vs.map((x) => <td class={chosen === x.id ? 'dv-on' : ''}>{f(x)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

// Задания исполнения: задания по решению и поручения связанной работы C1/C2
const EXEC_ACTS = { C1: ['a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10'], C2: ['b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10'] };
function Exec({ v }) {
  const ts = tasksOf(v);
  const s = st.value, me = role.value;
  const acts = v.ws?.exists ? EXEC_ACTS[v.work].map((id) => ({ id, ...WORKS[v.work].acts[id], ...v.ws.acts[id] })) : [];
  return (
    <>
      {ts.length > 0 && (
        <ul class="dv-tasks">{ts.map((t) => (
          <li><i class={`mk ${t.done ? 'done' : 'cur'}`} /><div><div class="t">{t.title}</div><div class="s">{t.who}{t.from ? ` · от: ${t.from}` : ''}</div></div><div class="r">{t.done ? `выполнено ${t.doneAt ? fmtWhen(t.doneAt, s.clock) : ''}` : `срок ${t.due}`}</div></li>
        ))}</ul>
      )}
      {acts.length > 0 && (
        <>
          <div class="xs dv-mu" style={{ margin: ts.length ? '12px 0 4px' : '0 0 4px' }}>Поручения работы «{WORKS[v.work].title}»</div>
          <ul class="dv-tasks">{acts.map((a) => (
            <li><i class={`mk ${a.done ? 'done' : a.ready ? 'cur' : ''}`} />
              <div><div class="t">{a.title}</div><div class="s">{ROLE_NAME(a.role)}{a.waiting ? ` · ${a.waiting.toLowerCase()}` : ''}</div></div>
              <div class="r">{a.done ? `выполнено ${a.t ? fmtWhen(a.t, s.clock) : ''}` : a.ready ? (a.role === me ? <a href={`#${linkOfAct(v.work, a.id, me)}`}>Открыть поручение →</a> : `поступило ${fmtWhen(a.since, s.clock)}`) : 'далее'}</div></li>
          ))}</ul>
          <div class="xs" style={{ marginTop: 8 }}><a href={`#/work/${v.work}`}>Ход работы и документы →</a></div>
        </>
      )}
      {!ts.length && !acts.length && <div class="xs dv-mu">Заданий нет.</div>}
    </>
  );
}

function Effect({ v }) {
  const exp = expectedOf(v);
  const fact = v.data.effFact ?? v.effect?.fact ?? null;
  const [type, terms] = EFF_TYPE[v.id] || ['мероприятие', 'по типу'];
  const pct = exp && fact != null ? Math.round((fact / exp) * 100) : null;
  const lvl = pct == null ? null : pct < 75 ? 'alarm' : pct < 100 ? 'dev' : null;
  return (
    <div class="dv-grid2c" style={{ alignItems: 'center' }}>
      <div style={{ maxWidth: 520 }}>
        {exp != null && fact != null ? (
          <>
            <div class="xs dv-mu" style={{ marginBottom: 4 }}>Факт эффекта против ожидаемого, т/сут</div>
            <Bullet value={fact} max={Math.max(exp, fact) * 1.3} target={exp} level={lvl} unit="т/сут" digits={1} refText={`ожидалось ${fmtSigned(exp, 1)} · ${pct} % ${pct >= 100 ? '· подтверждён' : 'ожидаемого'}`} />
          </>
        ) : <div class="xs dv-mu">Ожидаемый эффект {exp != null ? `${fmtSigned(exp, 1)} т/сут` : 'не оценён'}; факт — после проверки {checkDate(v)}.</div>}
      </div>
      <div class="dv-facts"><Fact l="Тип мероприятия" v={type} sm /><Fact l="Сроки проверки" v={terms} sm />{v.effect && <div class="dv-model" style={{ flexBasis: '100%' }}>{v.effect.model}</div>}</div>
    </div>
  );
}

// Строки-итоги пройденных стадий
const WORK_ACT_STAGE = { C1: { a1: 'cause', a2: 'decision', a3: 'decision', a10: 'exec', a11: 'effect' }, C2: { b1: 'cause', b5: 'decision', b9: 'exec', b10: 'exec', b11: 'effect' } };
const LOG_STAGE = [[/^Принято|^Назначен владелец/, 'new'], [/^Причина подтверждена|^Запрошены/, 'cause'], [/^Выбран вариант|^Утверждено|^Направлено на согласование|^Отложено/, 'decision'], [/^Выполнено|^Срок перенесён/, 'exec'], [/^Эффект подтверждён|^Проверка продлена/, 'effect']];
function passedLine(v, sid, s) {
  const log = [...v.log].reverse().find((e) => LOG_STAGE.some(([re, x]) => x === sid && re.test(e.text)));
  if (log) return `${log.text} · ${ROLE_NAME(log.role)} · ${fmtWhen(log.t, s.clock)}`;
  if (v.ws?.exists) {
    const m = WORK_ACT_STAGE[v.work];
    const a = Object.keys(m).filter((k) => m[k] === sid).map((k) => ({ k, ...v.ws.acts[k] })).filter((x) => x.done).pop();
    if (a) return `${WORKS[v.work].acts[a.k].title} · ${ROLE_NAME(WORKS[v.work].acts[a.k].role)} · ${a.t ? fmtWhen(a.t, s.clock) : ''}`;
  }
  return PAST[v.id]?.[sid] || 'пройдена';
}

const SECTION = { new: 'Новое', cause: 'Причина', decision: 'Варианты решения', exec: 'Исполнение', effect: 'Эффект' };
function StageTrack({ v, acts }) {
  const s = st.value;
  const cur = STAGE[v.stage]?.i ?? 0;
  const order = STAGES.filter((x) => x.id !== 'closed');
  const passed = order.filter((x, i) => i < cur || v.stage === 'closed');
  const body = {
    new: <><p class="dv-rule" style={{ marginBottom: 0 }}>{v.sub ? `Состояние: ${v.sub}.` : ''} Владелец по категории — {v.owner}.{v.escalated ? ` Эскалировано: ${v.escalated}.` : ''}</p>{v.kind === 'data' && <p class="xs dv-mu" style={{ margin: '6px 0 0' }}>Потери по скважине не оценены до получения достоверного замера; в сумму потерь не входят.</p>}</>,
    cause: <Hyps v={v} />,
    decision: <Variants v={v} />,
    exec: <Exec v={v} />,
    effect: <Effect v={v} />,
  };
  const showExecEarly = v.stage === 'decision' && tasksOf(v).length > 0;
  return (
    <>
      {passed.length > 0 && (
        <section class="dv-panel">
          {passed.map((x) => <div class="dv-passed"><b>{x.label}</b><span>{passedLine(v, x.id, s)}</span></div>)}
          {v.stage === 'closed' && <div class="dv-passed"><b>Закрыто</b><span>{v.sub || 'закрыто'}</span></div>}
        </section>
      )}
      {v.stage !== 'closed' && (
        <Panel cls="dv-cur" title={SECTION[v.stage]} meta={<StageText d={v} />} right={<span class="xs dv-mu">срок стадии: <Due d={v} /></span>}>
          {body[v.stage]}
          <Actions v={v} acts={acts} />
        </Panel>
      )}
      {showExecEarly && <Panel title="Исполнение" meta="задания по выбранному варианту">{body.exec}</Panel>}
      {(v.stage === 'closed' && (v.data.effFact != null || v.effect)) && <Panel title="Эффект" meta={v.sub}>{body.effect}</Panel>}
    </>
  );
}

// ---------- Вкладки ----------
function WellsTab({ v }) {
  const ids = v.wells || [];
  const rows = ids.map((id) => WS[id]).filter(Boolean);
  const q = Object.fromEntries(QUEUE.map((x) => ['w' + x.num, x]));
  let summary = null;
  if (v.id === 'd-f12') { const hit = rows.filter((x) => x.cat === 'energy'); summary = `09.12 остановлены ${hit.length} из ${rows.length}; запущено ${hit.filter((x) => !x.rate).length} из ${hit.length}`; }
  else if (v.id === 'd-queue') summary = `запущено 0 из ${rows.length}; скв. 1088 ждёт установку (поставка 12.12)`;
  else if (v.id === 'd-rupt') summary = `запущено 0 из ${rows.length}`;
  else if (v.kind === 'pot') summary = `фактор потенциала: около ${fmt(BLK3.perWell, 1)} т/сут на скважину, по блоку ${fmt(-BLK3.toPlan, 0)} т/сут к плану`;
  const sorted = [...rows].sort((a, b) => (b.rate || 0) - (a.rate || 0));
  if (!rows.length) return <div class="dk-empty">Скважин в отклонении нет: объект — программа ГТМ.</div>;
  return (
    <>
      {summary && <div class="xs dv-mu" style={{ padding: '8px 14px' }}>{summary}</div>}
      <div style={{ maxHeight: 420, overflow: 'auto' }}>
        <table class="tbl">
          <thead><tr><th>Скважина</th><th>Состояние</th><th>ГНО</th><th class="r">{v.kind === 'pot' ? 'К плану, т/сут' : 'Темп, т/сут'}</th><th class="r">Потери за 09.12, т</th><th>С какого времени</th><th>Также в отклонении</th></tr></thead>
          <tbody>{sorted.map((x) => {
            const other = devOfWell(x.id);
            const qq = q[x.id];
            return (
              <tr>
                <td><a href={`#/well/${x.num}`}>{x.num}</a></td>
                <td>{v.id === 'd-f12' && x.cat === 'energy' ? (x.rate ? 'не запустилась' : 'перезапущена 20:50') : STATE_LABEL[x.st]}{x.note && v.id !== 'd-f12' ? <div class="xs dv-mu">{x.note}</div> : null}</td>
                <td>{x.gno}</td>
                <td class="r num">{v.kind === 'pot' ? fmt(-BLK3.perWell, 1) : v.kind === 'data' ? 'не оценено' : fmt(x.rate, 1)}</td>
                <td class="r num">{v.kind === 'data' ? '—' : fmt(x.loss, 1)}</td>
                <td class="nowrap">{qq ? `ждёт ${qq.waitL}` : x.since || (v.id === 'd-f12' && x.cat === 'energy' ? '09.12 14:20' : '—')}</td>
                <td>{other && other.id !== v.id ? <a href={`#/dev/${other.id}`}>{other.obj}</a> : <span class="dv-mu">—</span>}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    </>
  );
}

function eventsOf(v) {
  const one = (v.wells || []).length === 1 ? v.wells[0] : null;
  return EVENTS.filter((e) => e.dev === v.id || (one && e.wells.includes(one)));
}
function EventsTab({ v }) {
  const evs = eventsOf(v);
  if (!evs.length) return <div class="dk-empty">{v.kind === 'pot' ? 'Событий потерь нет: снижение потенциала из-за падения пластового давления учитывается фактором «потенциал», не в балансе потерь.' : v.kind === 'data' ? 'Событий потерь нет: потери не оценены до достоверного замера.' : 'Событий потерь за 09.12 нет.'}</div>;
  const one = (v.wells || []).length === 1 ? v.wells[0] : null;
  return (
    <table class="tbl">
      <thead><tr><th>Событие</th><th>Причина</th><th class="r">Скважин</th><th class="r">Потери за 09.12, т</th><th class="r">Темп, т/сут</th><th>Статус</th><th>С</th></tr></thead>
      <tbody>{evs.map((e) => (
        <tr><td style={{ fontWeight: 600 }}>{e.title}{e.repeat ? <div class="xs dv-mu">{e.repeat}-е за 30 сут</div> : null}</td><td style={{ maxWidth: 360 }}>{e.cause}{one && e.wells.length > 1 ? <div class="xs dv-mu">в т. ч. скв. {wnum(one)} — {fmt(WS[one].loss, 1)} т</div> : null}</td><td class="r num">{e.wells.length}</td><td class="r num">{fmt(e.loss, 1)}</td><td class="r num">{fmt(e.rate, 1)}</td><td>{e.status}</td><td class="nowrap">{e.since || '—'}{e.until ? `–${e.until}` : ''}</td></tr>
      ))}</tbody>
    </table>
  );
}

function logOf(v, s) {
  const out = [];
  const past = PAST[v.id] || {};
  for (const sid of ['new', 'cause', 'decision', 'exec']) if (past[sid]) {
    const m = past[sid].match(/(\d\d\.\d\d)(?: (\d\d:\d\d))?/);
    out.push({ when: m ? m[0] : 'до 10.12', who: /Создано/.test(past[sid]) ? 'Система · правило' : (past[sid].match(/· (ЦИО ЭМГ|НГДУ|ЦДНГ|Департаменты ЭМГ|ЦИТС)/)?.[1] || v.owner), text: past[sid].replace(/ · \d\d\.\d\d( \d\d:\d\d)?/, ''), k: 0 });
  }
  if (v.ws?.exists) for (const [k, a] of Object.entries(v.ws.acts)) if (a.done && a.t) out.push({ when: fmtWhen(a.t, s.clock), who: ROLE_NAME(WORKS[v.work].acts[k].role), text: `${WORKS[v.work].acts[k].title}: выполнено`, k: a.t });
  for (const e of v.log) out.push({ when: fmtWhen(e.t, s.clock), who: ROLE_NAME(e.role), text: e.text, k: e.t + 1 });
  return out.sort((a, b) => a.k - b.k);
}
function LogTab({ v }) {
  const rows = logOf(v, st.value);
  if (!rows.length) return <div class="dk-empty">Решений по отклонению ещё нет.</div>;
  return <ul class="dv-log">{rows.map((r) => <li><span>{r.when}</span><span>{r.who}</span><span>{r.text}</span></li>)}</ul>;
}

// ---------- Страница ----------
export function DevCardPage({ id }) {
  const s = st.value, me = role.value;
  const [tab, setTab] = useState('wells');
  const v = devView(s, id);
  if (!v) return <div class="dv-noaccess">Отклонение не найдено. <a href="#/dev">К списку отклонений</a></div>;
  if (me === 'contractor') return <div class="dv-noaccess">Нет доступа к этому объекту. Владелец: {v.owner}. <a href="#/">На главную</a></div>;
  const acts = stageActions(v);
  const wait = waitText(v);
  const data = v.kind === 'data';
  const eff = v.kind === 'effect';
  const nEv = eventsOf(v).length;
  // Текущая стадия — вверху: для «Новое» и «Причина» сначала основание (почему и где), дальше — раздел стадии
  const late = !['new', 'cause'].includes(v.stage);
  const ctx = <div class="dv-grid2"><Why v={v} /><Where v={v} /></div>;
  return (
    <div class="mod-main">
      <Toolbar crumbs={[['Отклонения', '/dev'], [v.obj]]} badge={{ label: `Данные на ${DATA_AT}`, tone: 'neutral' }} />
      <div class="dv-card">
        <section class="dv-panel dv-head">
          <div>
            <h1>{v.obj}</h1>
            <div class="dv-hcause">{v.cause}</div>
          </div>
          <div class="dv-hact">
            {acts ? <button type="button" class="abai-button abai-button--primary abai-button--large" onClick={acts.primary[1]}>{acts.primary[0]}</button>
              : <div class="dv-wait">{wait || (v.sub ? `Закрыто · ${v.sub}` : 'Закрыто')}</div>}
            {acts?.approval && <span class="xs dv-mu">подписание в СЭД</span>}
          </div>
          <div class="dv-facts">
            {eff ? <>
              <Fact l="Ожидалось" v={fmtSigned(v.effect.expected, 1)} u="т/сут" />
              <Fact l="Факт за 21 сут" v={fmtSigned(v.data.effFact ?? v.effect.fact, 1)} u="т/сут" d={`${Math.round(((v.data.effFact ?? v.effect.fact) / v.effect.expected) * 100)} % ожидаемого`} />
            </> : <>
              <Fact l="Темп потерь" v={<>{rateText(v)} <TrendArrow d={v} /></>} u={v.rate != null ? 'т/сут' : ''} d={v.rateNote || v.trendNote} />
              <Fact l="Ожидаемые потери" v={data ? 'не оценено' : expText(v)} u={data ? '' : 'т'} d={data ? 'замер не подтверждён' : `${moneyText(v)} млн ₸ · до устранения`} />
            </>}
            <Fact l="Длится" v={v.dur} />
            <Fact l="Владелец" v={v.owner} sm d={v.escalated ? `↑ эскалировано: ${v.escalated}` : null} />
            <Fact l="Срок стадии" v={<Due d={v} />} sm />
          </div>
          <div class="dv-steprow"><StageSteps stage={v.stage} outcome={v.outcome} /><span>·</span><StageText d={v} />{v.agenda && <span>· в повестке оперативки</span>}</div>
        </section>
        {!late && ctx}
        <StageTrack v={v} acts={acts} />
        {late && ctx}
        <section class="dv-panel">
          <div class="dv-tabs"><LineTabs value={tab} onChange={setTab} items={[['wells', `Скважины · ${(v.wells || []).length}`], ['events', `События потерь · ${nEv}`], ['log', 'Журнал решений']]} /></div>
          <div class="dv-pb0">
            {tab === 'wells' && <WellsTab v={v} />}
            {tab === 'events' && <EventsTab v={v} />}
            {tab === 'log' && <LogTab v={v} />}
          </div>
        </section>
        <Spr><div class="xs dv-mu">Стадии отклонения связаны с работой {v.work || '—'}: стадия вычисляется по фазе работы (devView). Затраты вариантов, ряды графиков и история до 10.12 — демонстрационные.</div></Spr>
      </div>
    </div>
  );
}
