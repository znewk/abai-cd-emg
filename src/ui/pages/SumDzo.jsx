// Департаменты ЭМГ — «Ждут вашего решения» (06a §3.2, 06b §4.2, 07 §5).
// Решения с экономикой: эффект, затраты, ₸/т, окупаемость, срок, кто считал, риск → Утвердить / Вернуть с замечанием.
import { useState } from 'preact/hooks';
import { st, toast } from '../../state.js';
import { href } from '../../router.js';
import { DEV, BLK3, OPPS, INFRA, BAL, BLOCK_STATE, mln, TODAY } from '../../data/asset.js';
import { WORKS, inboxFor } from '../../data/works.js';
import { nodeOf } from '../../engine/exec.js';
import { devView, devAct } from '../dev/devkit.jsx';
import { openAction } from '../dev/ActionDrawer.jsx';
import { Bullet, fmt } from '../viz.jsx';
import { Tabs, Spr } from '../kit.jsx';
import { SumPage, StatusItem, Block, Funnel, DevLink, doInbox, sumMark, NB } from './SumKit.jsx';

const DEPTS = [['all', 'Все'], ['ddng', 'ДДНГ'], ['dpg', 'ДПГиРМ'], ['energy', 'Энергетика'], ['econ', 'Экономика']];
const DEPT_NAME = { ddng: 'ДДНГ', dpg: 'ДПГиРМ', energy: 'Энергетика', econ: 'Экономика' };
const DKEY = 'emg-dept';

// В asset.js: экономика решений департаментов (затраты, срок, риск) — демонстрационные значения
const gtmOpps = OPPS.filter((o) => o.kind !== 'Бурение' && o.kind !== 'Ввод из бурения');
const ECON = {
  blk3: { eff: BLK3.effect.p50, range: [BLK3.effect.lo, BLK3.effect.hi], cost: 14, term: `исполнение 30 сут · эффект через ${BLK3.effect.after}, проверка на ${BLK3.effect.checks.join('/')} сут`, by: BLK3.effect.model, risk: 'прорыв воды к добывающим по высокопроницаемому пропластку при росте закачки', depts: ['dpg', 'econ'] },
  w2117: { eff: 6.2, effNote: 'сохраняемая добыча при плановой замене до отказа', cost: 9, term: 'ремонт 2 сут в очереди ПРС', by: 'ПГНО · медиана по 38 аналогам, МРП 300–450 сут · расчёт 10.12', risk: 'отказ до замены: аварийный ремонт и 8 сут простоя', depts: ['ddng'] },
  gtm2027: { eff: +gtmOpps.reduce((a, o) => a + o.p50, 0).toFixed(1), range: [+gtmOpps.reduce((a, o) => a + o.lo, 0).toFixed(1), +gtmOpps.reduce((a, o) => a + o.hi, 0).toFixed(1)], cost: gtmOpps.reduce((a, o) => a + o.cost, 0), term: 'январь–декабрь 2027', by: 'Подбор ГРП · расчёт 02.12; ПГНО · расчёт 08.12', risk: 'флот ГРП: 2 операции перенесены с декабря на январь', depts: ['dpg', 'econ'], note: `${gtmOpps.length} мероприятий из реестра возможностей` },
  pipe7: { eff: INFRA.gzu7.rate, cost: 3.2, term: INFRA.gzu7.fix, by: 'Расчёт нефтесбора · расчёт 09.12', risk: 'повторное отложение АСПО через 3–4 мес без ингибитора', depts: ['ddng'], due: '11.12' },
  grp: { eff: OPPS.filter((o) => o.id === 'o-grp1' || o.id === 'o-grp2').reduce((a, o) => a + o.p50, 0), cost: OPPS.filter((o) => o.id === 'o-grp1' || o.id === 'o-grp2').reduce((a, o) => a + o.cost, 0), term: 'флот ГРП с 08.01', by: 'Подбор ГРП · расчёт 02.12', risk: 'при занятости флота в январе — перенос на февраль', depts: ['dpg', 'econ'] },
  f12: { eff: 1.4, effNote: 'предотвращаемые потери: 41 т за 30 сут', cost: 18, term: '20 сут, по графику без отключения потребителей', by: 'Служба энергетики · журнал отключений 30/365 сут · 10.12', risk: 'грозовые отключения сохраняются до замены участка ВЛ', depts: ['energy'], what: 'Ревизия ВЛ-6 кВ фидера 12: замена изоляторов, расчистка трассы' },
};
// В asset.js: программы года ЭМГ на 09.12 (план к дате, факт)
const PROGRAMS = [
  { id: 'gtm', name: 'Программа ГТМ', unit: 'операций', year: 46, toDate: 44, fact: 41, extra: 'доп. добыча 28,9 из 30,8 тыс. т к дате', to: '/planning?view=gtm', depts: ['dpg', 'econ'] },
  { id: 'tkrs', name: 'Программа ТКРС', unit: 'ремонтов', year: 1180, toDate: 1128, fact: 1102, extra: 'КРС 81 из 86 · ПРС 1 021 из 1 042', to: '/repairs', depts: ['ddng'] },
  { id: 'ppd', name: 'Программа ППД', unit: 'тыс. м³ закачки', year: 3687, toDate: 3464, fact: 3412, extra: `компенсация текущая ${BAL.compCur} %, накопленная ${BAL.compAcc} %`, to: '/reservoir', depts: ['dpg'] },
];
// В asset.js: повторные отказы ГНО в течение 90 сут после ремонта (комиссия по отказам)
const REPEAT_FAIL = { wells: 5, loss30: 27 };

const WORK_DEV = { C1: 'd-blk3', C2: 'd-2117' };
const WORK_ECON = { C1: 'blk3', C2: 'w2117' };
// Шаги регламента вне сквозных работ: предметное название по процессу и шагу
const STEP_ITEM = {
  'Р2/2.7': { title: 'Программа ГТМ 2027: согласование проекта', econ: 'gtm2027', due: '15.12', to: '/planning?view=gtm' },
  'Д6/6.6': { title: 'Коллектор ГЗУ-7 → СП-2: приёмка результатов диагностики', econ: 'pipe7', due: '11.12', dev: 'd-gzu7' },
};
const terms = (x) => x.replace(/АГЗУ/g, 'ГЗУ').replace(' — ДНС-1', ' → СП-2');

// Решения на роли «Департаменты ЭМГ»
function decisions(s) {
  const out = [];
  const done = (k) => !!(s.sum || {})['dzo:' + k];
  for (const it of inboxFor(s, 'dzo')) {
    if (it.kind === 'act') {
      const a = WORKS[it.wid].acts[it.aid], dev = WORK_DEV[it.wid];
      out.push({ key: it.key, it, title: a.title, dev, econ: ECON[WORK_ECON[it.wid]], due: it.wid === 'C1' ? '12.12' : '11.12', btn: a.approval ? 'Утвердить' : a.btn, approval: !!a.approval, basis: 'Решение ЦИО ЭМГ направлено на согласование' });
    } else {
      const run = s.runs[it.runId], n = run && nodeOf(run.proc, it.nodeId), m = (n && STEP_ITEM[`${run.proc}/${n.code}`]) || {};
      out.push({ key: it.key, it, title: m.title || terms(`${it.title} · ${it.work}`), dev: m.dev, to: m.to, econ: ECON[m.econ], due: m.due || 'сегодня', btn: m.title || it.approval ? 'Утвердить' : 'Выполнить', approval: !!(m.title || it.approval), basis: terms(it.work) });
    }
  }
  const covered = new Set(out.map((x) => x.dev).filter(Boolean));
  for (const d0 of Object.values(DEV)) {
    const d = devView(s, d0);
    if (d.stage === 'closed' || covered.has(d.id) || done(d.id)) continue;
    const mine = d.owner === 'Департаменты ЭМГ' || /на согласовании/.test(d.sub || '') || d.escalated;
    if (!mine) continue;
    if (d.work && d.ws?.exists) continue; // решение по работе приходит поручением
    const e = d.id === 'd-grp' ? ECON.grp : d.id === 'd-f12' ? ECON.f12 : null;
    out.push({ key: d.id, devItem: d, title: d.id === 'd-grp' ? '2 ГРП: перенос на январь (флот ГРП с 08.01)' : d.id === 'd-f12' ? `${ECON.f12.what}` : d.obj, dev: d.id, econ: e, due: d.due, btn: 'Утвердить', approval: true, escalated: d.escalated, basis: d.escalated ? `Эскалировано: ${d.cause.toLowerCase()}` : d.sub });
  }
  const left = out.filter((x) => !done(x.key));
  out.length = 0; out.push(...left);
  const dkey = (x) => { const m = /(\d\d)\.(\d\d)/.exec(x.due || ''); return m ? (+m[2] < 6 ? 12 + +m[2] : +m[2]) * 40 + +m[1] : 9999; };
  return out.sort((a, b) => dkey(a) - dkey(b));
}

const tpt = (e) => (e.cost * 1e6) / (e.eff * 365); // ₸ на т годовой добычи
const payback = (e) => e.cost / mln(e.eff); // сут

function Econ({ e }) {
  if (!e) return <span class="mu">расчёт не приложен</span>;
  return <span class="num">эффект <b>+{fmt(e.eff, 1)}{NB}т/сут</b> · затраты <b>{fmt(e.cost)}{NB}млн ₸</b> · окупаемость <b>{fmt(payback(e))}{NB}сут</b></span>;
}

function DecisionRow({ x, open, onToggle }) {
  const e = x.econ;
  const approve = () => {
    const viewed = open;
    const note = `Утверждено Департаментами ЭМГ${viewed ? '' : ' без просмотра расчёта'} · подписание в СЭД`;
    if (x.it) doInbox(x.it);
    if (x.devItem) {
      if (x.dev === 'd-grp') devAct(x.dev, { sub: 'перенос утверждён: флот ГРП с 08.01' }, note);
      else devAct(x.dev, { stage: 'exec', sub: 'выполняет Служба энергетики · до 30.12', outcome: null }, note);
    } else if (x.dev) devAct(x.dev, {}, note);
    sumMark('dzo:' + x.key, { act: 'approved', title: x.title, viewed });
    toast({ role: 'dzo', title: 'Утверждено · направлено на подписание в СЭД', text: x.title, ms: 6000 });
  };
  const ret = () => openAction({
    title: 'Вернуть с замечанием', sub: x.title, submit: 'Вернуть',
    fields: [{ id: 'note', label: 'Замечание', type: 'textarea', required: true, hint: 'Замечание получит ЦИО ЭМГ и запишется в журнал решений' }],
    onSubmit: (v) => {
      if (x.dev) devAct(x.dev, { sub: 'возвращено с замечанием' }, `Возвращено Департаментами ЭМГ: ${v.note}`);
      sumMark('dzo:' + x.key, { act: 'returned', title: x.title, note: v.note });
      toast({ role: 'dzo', title: 'Возвращено с замечанием: ЦИО ЭМГ', text: x.title, ms: 6000 });
    },
  });
  return (
    <li class={`sum-dec ${open ? 'is-open' : ''}`}>
      <div class="sum-dec__row">
        <button type="button" class="sum-dec__tog" aria-expanded={open} onClick={onToggle} title={open ? 'Свернуть расчёт' : 'Раскрыть расчёт'}>{open ? '▾' : '▸'}</button>
        <div class="sum-dec__main" onClick={onToggle}>
          <div class="sum-dec__title">
            {x.title}
            {x.escalated && <span class="sum-esc" title={`Эскалировано: ${x.escalated}`}> ↑ эскалировано</span>}
            {e?.depts && <span class="sum-dec__dept">{e.depts.map((d) => DEPT_NAME[d]).join(' · ')}</span>}
          </div>
          <div class="sum-dec__econ"><Econ e={e} /> · срок {x.due}</div>
        </div>
        <div class="sum-dec__act">
          <button type="button" class="abai-button abai-button--primary abai-button--small" onClick={approve}>{x.btn}</button>
          <button type="button" class="abai-button abai-button--neutral abai-button--small" onClick={ret}>Вернуть с замечанием</button>
          {x.approval && <span class="sum-dec__sed">подписание в СЭД</span>}
        </div>
      </div>
      {open && (
        <div class="sum-dec__more">
          <dl class="sum-kv">
            {e && <><dt>Эффект</dt><dd>+{fmt(e.eff, 1)} т/сут{e.range ? ` (диапазон ${fmt(e.range[0], 1)}–${fmt(e.range[1], 1)})` : ''} · {fmt(mln(e.eff), 2)} млн ₸/сут{e.effNote ? ` · ${e.effNote}` : ''}{e.note ? ` · ${e.note}` : ''}</dd></>}
            {e && <><dt>Затраты</dt><dd>{fmt(e.cost)} млн ₸ · {fmt(tpt(e))} ₸ на т годовой добычи · окупаемость {fmt(payback(e))} сут</dd></>}
            {e && <><dt>Срок</dt><dd>{e.term}</dd></>}
            {e && <><dt>Кто считал</dt><dd>{e.by}</dd></>}
            {e && <><dt>Риск</dt><dd>{e.risk}</dd></>}
            <dt>Основание</dt><dd>{x.basis}{x.dev && <> · <DevLink id={x.dev}>Карточка отклонения →</DevLink></>}{x.to && <> · <a class="sum-link" href={href(x.to)}>Открыть →</a></>}{x.it?.kind === 'act' && <> · <a class="sum-link" href={href(`/work/${x.it.wid}?act=${x.it.aid}`)}>Ход работы →</a></>}</dd>
          </dl>
          <Spr><p class="sum-note">Экономика решений — демонстрационные значения; ₸/т — затраты на тонну годовой дополнительной добычи по P50.</p></Spr>
        </div>
      )}
    </li>
  );
}

export function SumDzo() {
  const s = st.value;
  const [dept, setDept0] = useState(localStorage.getItem(DKEY) || 'all');
  const setDept = (d) => { setDept0(d); localStorage.setItem(DKEY, d); };
  const [openKey, setOpen] = useState(null);
  const all = decisions(s);
  const inDept = (depts) => dept === 'all' || (depts || []).includes(dept);
  const list = all.filter((x) => inDept(x.econ?.depts));
  const doneToday = Object.entries(s.sum || {}).filter(([k]) => k.startsWith('dzo:')).map(([, v]) => v);
  const causes = [
    { t: <>ВЛ-6 кВ, фидер 12: {INFRA.feeders[0].out30} отключения за 30 сут, {INFRA.feeders[0].out365} за 12 мес · потери {INFRA.feeders[0].loss30} т за 30 сут</>, to: '/dev/d-f12', depts: ['energy'] },
    { t: <>Повторные отказы ГНО в течение 90 сут после ремонта: {REPEAT_FAIL.wells} скв. · потери {REPEAT_FAIL.loss30} т за 30 сут</>, to: '/wells?view=mech', depts: ['ddng'] },
    { t: <>Порывы выкидных линий ГЗУ-10…14: {INFRA.ruptures12m[0].n} за 12 мес на {INFRA.ruptures12m[0].km} км — наибольшая частота на км</>, to: '/infra', depts: ['ddng'] },
    { t: <>Противодавление ГЗУ-7 → СП-2: {fmt(INFRA.gzu7.p[1], 1)} МПа при норме не выше {fmt(INFRA.gzu7.norm, 1)}, {INFRA.gzu7.weeks} нед · {fmt(INFRA.gzu7.rate, 1)} т/сут</>, to: '/dev/d-gzu7', depts: ['ddng'] },
    { t: <>Непроизводительная закачка, блок 2: компенсация текущая {BLOCK_STATE.blk2.compCur} % при цели 110–120 % в блоке 3 ({BLOCK_STATE.blk3.compCur} %)</>, to: '/reservoir', depts: ['dpg'] },
  ].filter((c) => inDept(c.depts));
  const progs = PROGRAMS.filter((p) => inDept(p.depts));
  const status = (
    <>
      <StatusItem label="Ждут решения" n={all.length} />
      <StatusItem label="Эскалировано" n={all.filter((x) => x.escalated).length} tone="dev" />
      <StatusItem label="Решено сегодня" n={doneToday.length} />
    </>
  );
  return (
    <SumPage cls="sum-dzo" title="Ждут вашего решения" sub={`Департаменты ЭМГ · ${TODAY}`} status={status}>
      <Block title="Решения" meta="по сроку" right={<Tabs items={DEPTS} value={dept} onChange={setDept} />}>
        {list.length ? (
          <ul class="sum-decs">{list.map((x) => <DecisionRow key={x.key} x={x} open={openKey === x.key} onToggle={() => setOpen(openKey === x.key ? null : x.key)} />)}</ul>
        ) : all.length ? (
          <div class="sum-empty">По выбранному департаменту решений нет. <button type="button" class="abai-button abai-button--text abai-button--small" onClick={() => setDept('all')}>Сбросить фильтр</button></div>
        ) : (
          <div class="sum-empty">Решений, ожидающих Департаменты ЭМГ, нет. Последнее: {doneToday.length ? doneToday[doneToday.length - 1].title : 'нет'}.</div>
        )}
        {doneToday.length > 0 && (
          <div class="sum-done">
            <span class="mu">Решено сегодня:</span>
            {doneToday.map((d) => <span>{d.act === 'approved' ? 'утверждено' : 'возвращено'} · {d.title}{d.act === 'approved' && !d.viewed ? ' (без просмотра расчёта)' : ''}</span>)}
          </div>
        )}
      </Block>

      <div class="sum-row sum-row--2">
        <Block title="Результат за месяц" meta="10.11–09.12">
          <Funnel />
        </Block>
        <Block title="Программы года" meta="факт к плану на 09.12">
          <div class="sum-progs">
            {progs.map((p) => (
              <a class="sum-prog" href={href(p.to)}>
                <span class="sum-prog__n">{p.name}</span>
                <Bullet value={(p.fact / p.toDate) * 100} min={80} max={105} target={100} unit="%" digits={1} level={p.fact / p.toDate < 0.95 ? 'dev' : null} refText="план на дату = 100 %" />
                <span class="sum-prog__x">{fmt(p.fact)} из {fmt(p.toDate)} {p.unit} к дате (план года {fmt(p.year)}) · {p.extra}</span>
              </a>
            ))}
            {!progs.length && <div class="sum-empty">Программ по выбранному департаменту нет</div>}
          </div>
        </Block>
      </div>

      <Block title="Системные причины месяца" meta="повторяющиеся причины потерь → программы надёжности">
        <ul class="sum-feed sum-feed--plain">
          {causes.map((c) => <li><span class="sum-feed__t">{c.depts.map((d) => DEPT_NAME[d]).join(', ')}</span><span class="sum-feed__x">{c.t} <a class="sum-link" href={href(c.to)}>→</a></span></li>)}
          {!causes.length && <li><span /><span class="mu">По выбранному департаменту системных причин нет</span></li>}
        </ul>
      </Block>
    </SumPage>
  );
}
