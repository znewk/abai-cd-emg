// «Планирование · БП 2027» и «Программа ГТМ»: уровень добычи от потенциала, разрыв до цели, реестр возможностей.
import { useState } from 'preact/hooks';
import { st, mutate, role, toast } from '../../state.js';
import { OPPS, OPP_STATUS, PLAN27 } from '../../data/asset.js';
import { TrendChart, RangeBar, fmt, fmtSigned } from '../viz.jsx';
import { Tabs, Spr } from '../kit.jsx';
import { openAction } from '../dev/ActionDrawer.jsx';
import { StackCols } from './ProdViz.jsx';

// В asset.js: месяц начала эффекта возможности в 2027 г. (0 = январь) — для расчёта вклада в уровень БП
export const OPP_START = { 'o-opz': 0, 'o-pgno': 1, 'o-idle': 2, 'o-inj': 2, 'o-grp3': 3, 'o-grp4': 3, 'o-drill': 6, 'o-grp1': 0, 'o-grp2': 0, 'o-4612': 0 };
const NORM_K = 0.048; // доля нормативных потерь в плане (127 / 2 648), как в PLAN27
const ORIG_PROG = new Set(OPPS.filter((o) => o.status === 'prog').map((o) => o.id));
const MONTHS27 = PLAN27.rows.map((_, i) => new Date(2027, i, 1).getTime());
const canEdit = () => role.value === 'cio' || role.value === 'dzo';

export const oppState = (s = st.value) => OPPS.map((o) => ({ ...o, ...((s.opps || {})[o.id] || {}) }));
// Вклад возможности в уровень добычи по месяцам 2027 (т/сут), с учётом нормативных потерь
const contrib = (o, i) => (i >= (OPP_START[o.id] ?? 0) ? o.p50 * (1 - NORM_K) : 0);
const avgContrib = (o) => PLAN27.rows.reduce((a, _, i) => a + contrib(o, i), 0) / 12;

function StatusSteps({ status }) {
  const order = ['cand', 'eval', 'prog'];
  const k = order.indexOf(status);
  return (
    <span class="pl-status" title={OPP_STATUS[status]}>
      {order.map((x, i) => <i class={i < k ? 'on' : i === k ? 'cur' : ''} />)}
      <span>{OPP_STATUS[status]}</span>
    </span>
  );
}

// ---------- БП 2027 ----------
export function PlanBP() {
  const s = st.value;
  const opps = oppState(s);
  const saved = s.plan27?.sel;
  const added = opps.filter((o) => o.status === 'prog' && !ORIG_PROG.has(o.id)); // включены в программу после расчёта 10.12
  const cands = opps.filter((o) => o.status === 'cand' || o.status === 'eval');
  const [sel, setSel] = useState(() => Object.fromEntries((saved || []).map((id) => [id, true])));
  const chosen = [...added, ...cands.filter((o) => sel[o.id])];
  const scen = PLAN27.rows.map((r, i) => r.level + chosen.reduce((a, o) => a + contrib(o, i), 0));
  const scenAvg = scen.reduce((a, b) => a + b, 0) / 12;
  const gap = PLAN27.gap, rest = scenAvg - PLAN27.target;
  const data = PLAN27.rows.map((r) => ({ x: r.m, parts: { carry: r.carry, gtm: r.gtm, vns: r.vns, norm: -r.norm }, delta: `база ${fmt(r.base)} · потенциал ${fmt(r.pot)} · уровень ${fmt(r.level)} т/сут · к цели ${fmtSigned(r.level - PLAN27.target)}` }));
  const keys = [
    { id: 'carry', name: 'Переходящие ГТМ 2026', slot: 2 },
    { id: 'gtm', name: 'Программа ГТМ 2027', slot: 1 },
    { id: 'vns', name: 'Ввод из бурения (ВНС)', slot: 3 },
    { id: 'norm', name: 'Нормативные потери (4,8 %)', color: 'var(--abai-viz-loss)' },
  ];
  const table = { head: ['Месяц', 'База', 'Переходящие ГТМ', 'Программа ГТМ', 'ВНС', 'Потенциал', 'Нормативные потери', 'Уровень', 'К цели'],
    rows: PLAN27.rows.map((r) => [r.m, fmt(r.base), fmt(r.carry), fmt(r.gtm), fmt(r.vns), fmt(r.pot), fmt(-r.norm), fmt(r.level), fmtSigned(r.level - PLAN27.target)]) };
  const series = [
    { id: 'lvl', name: 'Уровень добычи от потенциала', role: 'fact', slot: 1, data: PLAN27.rows.map((r, i) => ({ x: MONTHS27[i], y: r.level })) },
    { id: 'base', name: 'База (падение 0,85 %/мес)', color: 'var(--abai-ui-text-2)', data: PLAN27.rows.map((r, i) => ({ x: MONTHS27[i], y: r.base })) },
    ...(chosen.length ? [{ id: 'sc', name: 'С выбранными возможностями', role: 'forecast', slot: 2, data: scen.map((y, i) => ({ x: MONTHS27[i], y })) }] : []),
  ];
  const save = () => {
    const ids = cands.filter((o) => sel[o.id]).map((o) => o.id);
    mutate((x) => { x.plan27 = { sel: ids, by: role.value }; });
    toast({ role: role.value, title: 'Сценарий БП 2027 сохранён', text: `${ids.length} возможност${ids.length === 1 ? 'ь' : 'и'} · уровень ${fmt(scenAvg)} т/сут, к цели ${fmtSigned(rest, 1)}` });
  };
  const include = () => {
    const ids = cands.filter((o) => sel[o.id]).map((o) => o.id);
    mutate((x) => { x.opps = x.opps || {}; for (const id of ids) x.opps[id] = { ...(x.opps[id] || {}), status: 'prog', by: role.value }; x.plan27 = { sel: [] }; });
    setSel({});
    toast({ role: role.value, title: 'Включено в программу ГТМ 2027', text: `${ids.length} мероприят${ids.length === 1 ? 'ие' : 'ия'} · статус «В программе»`, actionLabel: 'Отменить', action: () => mutate((x) => { for (const id of ids) delete x.opps[id]; }) });
  };
  const nSel = cands.filter((o) => sel[o.id]).length;
  return (
    <>
      <div class="pv-grid2">
        <section class="card">
          <div class="bd">
            <TrendChart title="Уровень добычи против цели, т/сут" meta={`2027 · среднее ${fmt(PLAN27.avg.level)} при цели ${fmt(PLAN27.target)}`} series={series}
              refs={[{ y: PLAN27.target, label: `Цель ${fmt(PLAN27.target)}` }]} xKind="month" unit="т/сут" digits={0} height={190} />
          </div>
        </section>
        <section class="card">
          <div class="hd"><div class="grow"><h3>Возможности для закрытия разрыва</h3><div class="sub pv-sub">кандидаты и мероприятия на оценке из реестра возможностей · вклад — среднегодовой, за вычетом нормативных потерь</div></div></div>
          <div class="bd">
            <p class="pl-gap">Разрыв до цели: <b class="pv-over">{fmtSigned(gap, 1)} т/сут</b>{chosen.length > 0 && <> · с выбранными: <b class={rest < 0 ? 'pv-over' : ''}>{fmtSigned(rest, 1)} т/сут</b>{rest >= 0 && ' — разрыв закрыт'}</>}</p>
            {added.length > 0 && <p class="xs mu">Учтены включённые в программу после расчёта: {added.map((o) => `${o.kind} (${o.obj})`).join(', ')}</p>}
            <table class="tbl pl-tbl">
              <thead><tr>{canEdit() || role.value === 'kmg' ? <th class="pl-chk" /> : null}<th>Возможность</th><th class="r">P50, т/сут</th><th>С</th><th class="r">Вклад 2027, т/сут</th><th class="r">₸/т</th><th>Статус</th></tr></thead>
              <tbody>
                {[...cands].sort((a, b) => avgContrib(b) - avgContrib(a)).map((o) => (
                  <tr class={sel[o.id] ? 'sel' : ''}>
                    {(canEdit() || role.value === 'kmg') && <td class="pl-chk"><input type="checkbox" checked={!!sel[o.id]} onChange={(e) => setSel({ ...sel, [o.id]: e.target.checked })} aria-label={`Учесть: ${o.kind}`} /></td>}
                    <td><b>{o.kind}</b><div class="xs mu">{o.obj}</div></td>
                    <td class="r num">{fmt(o.p50, 1)}</td>
                    <td class="nowrap xs">{PLAN27.rows[OPP_START[o.id] ?? 0].m}</td>
                    <td class="r num">+{fmt(avgContrib(o), 1)}</td>
                    <td class="r num">{fmt(o.tPerT)}</td>
                    <td><StatusSteps status={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!cands.length && <div class="abai-empty-state pv-empty">Все возможности реестра включены в программу</div>}
            <div class="pl-foot">
              <button type="button" class="abai-button abai-button--small" onClick={save}>Сохранить сценарий</button>
              {canEdit() && <button type="button" class="abai-button abai-button--small abai-button--primary" disabled={!nSel} onClick={include}>Включить выбранные в программу ГТМ{nSel ? ` · ${nSel}` : ''}</button>}
              <a class="abai-button abai-button--small abai-button--text" href="#/planning?view=gtm">Программа ГТМ ›</a>
            </div>
          </div>
        </section>
      </div>
      <section class="card">
        <div class="bd">
          <StackCols title="Составляющие уровня сверх базы, т/сут" meta={`уровень = база + переходящие ГТМ + программа ГТМ + ВНС − нормативные потери · ${PLAN27.method}`} data={data} keys={keys} table={table} unit="т/сут" xHead="Месяц" height={170} />
        </div>
      </section>
      <Spr><p class="xs mu pv-note">База — кривые падения по группам скважин; переходящие ГТМ — эффект мероприятий 2026; ВНС — скв. 4612 с января и 3 точки ЦРНС с июня; нормативные потери — 4,8 % потенциала (КЭ плана). Цель 2 520 т/сут — ожидание КМГ. Демонстрационные данные.</p></Spr>
    </>
  );
}

// ---------- Программа ГТМ ----------
const FILTERS = [['all', 'Все'], ['cand', 'Кандидат'], ['eval', 'Оценка'], ['prog', 'В программе']];

function toEval(o) {
  mutate((s) => { s.opps = s.opps || {}; s.opps[o.id] = { ...(s.opps[o.id] || {}), status: 'eval', by: role.value }; });
  toast({ role: role.value, title: 'Взято в оценку', text: `${o.kind} · ${o.obj}`, actionLabel: 'Отменить', action: () => mutate((s) => { delete s.opps[o.id]; }) });
}
function toProg(o) {
  openAction({
    title: 'Включить в программу ГТМ',
    sub: `${o.kind} · ${o.obj} · прирост P50 ${fmt(o.p50, 1)} т/сут (${fmt(o.lo, 1)}–${fmt(o.hi, 1)}) · затраты ${fmt(o.cost)} млн ₸`,
    fields: [
      { id: 'when', label: 'Срок выполнения', type: 'text', value: o.when, required: true },
      { id: 'note', label: 'Основание', type: 'textarea', value: '' },
    ],
    submit: 'Включить в программу',
    onSubmit: (v) => {
      mutate((s) => { s.opps = s.opps || {}; s.opps[o.id] = { ...(s.opps[o.id] || {}), status: 'prog', when: v.when, note: v.note || o.note, by: role.value }; });
      toast({ role: role.value, title: 'Включено в программу ГТМ', text: `${o.kind} · ${o.obj} · ${v.when}`, actionLabel: 'Отменить', action: () => mutate((s) => { s.opps[o.id] = { status: o.status }; }) });
    },
  });
}
function fromProg(o) {
  mutate((s) => { s.opps[o.id] = { status: 'eval', by: role.value }; });
  toast({ role: role.value, title: 'Исключено из программы', text: `${o.kind} · ${o.obj} · статус «Оценка»` });
}

export function PlanGtm() {
  const [flt, setFlt] = useState('all');
  const opps = oppState();
  const cnt = (k) => opps.filter((o) => o.status === k).length;
  const prog = opps.filter((o) => o.status === 'prog');
  const list = (flt === 'all' ? opps : opps.filter((o) => o.status === flt)).sort((a, b) => ['prog', 'eval', 'cand'].indexOf(a.status) - ['prog', 'eval', 'cand'].indexOf(b.status) || b.p50 - a.p50);
  const maxHi = Math.max(...opps.map((o) => o.hi));
  return (
    <section class="card pad0">
      <div class="hd">
        <div class="grow">
          <h3>Программа ГТМ и реестр возможностей</h3>
          <div class="sub pv-sub">кандидаты из реестра возможностей: подбор ГРП, ПГНО, анализ ячеек и бездействующего фонда, ЦРНС · Кандидат → Оценка → В программе</div>
        </div>
        <Tabs items={FILTERS.map(([k, l]) => [k, `${l} · ${k === 'all' ? opps.length : cnt(k)}`])} value={flt} onChange={setFlt} />
      </div>
      <div class="bd">
        <div class="pl-sum" style={{ padding: '10px 14px 0' }}>
          <span>В программе: <b>{prog.length}</b> · прирост P50 <b>+{fmt(prog.reduce((a, o) => a + o.p50, 0), 1)} т/сут</b> · затраты <b>{fmt(prog.reduce((a, o) => a + o.cost, 0))} млн ₸</b></span>
          <span>Флот ГРП — с 08.01</span>
        </div>
        {!list.length ? <div class="abai-empty-state pv-empty">Мероприятий со статусом «{OPP_STATUS[flt]}» нет <button type="button" class="abai-button abai-button--small" onClick={() => setFlt('all')}>Сбросить фильтр</button></div> : (
          <table class="tbl pl-tbl">
            <thead><tr><th>Мероприятие · объект</th><th class="r">Прирост P50, т/сут</th><th>Диапазон</th><th class="r">Затраты, млн ₸</th><th class="r" title="Затраты на тонну годовой добычи при P50">₸/т</th><th>Срок</th><th>Статус</th><th>Расчёт</th><th /></tr></thead>
            <tbody>
              {list.map((o) => (
                <tr>
                  <td><b>{o.kind}</b><div class="xs mu">{o.obj}{o.dev && <> · <a href={`#/dev/${o.dev}`}>отклонение ›</a></>}</div>{o.note && <div class="xs mu">{o.note}</div>}</td>
                  <td class="r num"><b>{fmt(o.p50, 1)}</b></td>
                  <td class="nowrap"><span class="row" style={{ gap: 6 }}><RangeBar value={o.p50} lo={o.lo} hi={o.hi} min={0} max={maxHi} w={80} unit="т/сут" /><span class="xs mu num">{fmt(o.lo, 1)}–{fmt(o.hi, 1)}</span></span></td>
                  <td class="r num">{o.cost ? fmt(o.cost) : '—'}</td>
                  <td class="r num">{o.tPerT ? fmt(o.tPerT) : '—'}</td>
                  <td class="xs">{o.when}</td>
                  <td><StatusSteps status={o.status} /></td>
                  <td class="pl-src">{o.src}</td>
                  <td class="nowrap">{canEdit() && (o.status === 'cand' ? <button type="button" class="abai-button abai-button--small" onClick={() => toEval(o)}>Взять в оценку</button>
                    : o.status === 'eval' ? <button type="button" class="abai-button abai-button--small abai-button--primary" onClick={() => toProg(o)}>Включить в программу</button>
                      : !ORIG_PROG.has(o.id) ? <button type="button" class="abai-button abai-button--small abai-button--text" onClick={() => fromProg(o)}>Исключить</button> : <span class="xs mu">утверждено</span>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Spr><p class="xs mu pv-note" style={{ padding: '0 14px 10px' }}>Прирост — P50 и диапазон по модели или аналогам; ₸/т — затраты на тонну годовой добычи при P50. Работают для ЭМГ: ЦРНС 2.0, ПГНО, подбор ГРП. Демонстрационные данные.</p></Spr>
      </div>
    </section>
  );
}

