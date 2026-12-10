// Карточка скважины 360 (уровень 3): шапка, «входит в отклонение», режим против техрежима, параметры по типу ГНО,
// тренды 30 сут; вкладки «Обзор · Конструкция · История · Осложнения · Диагностика» (?tab=…).
import './Well.css';
import { route, go, href } from '../../router.js';
import { st, mutate, role, toast } from '../../state.js';
import { Module } from '../Module.jsx';
import { LineTabs, Spr } from '../kit.jsx';
import { TrendChart, Bullet, fmt, fmtSigned, StatusMark } from '../viz.jsx';
import { devView, StageText } from '../dev/devkit.jsx';
import { openAction } from '../dev/ActionDrawer.jsx';
import { DATA_AT, DEV, OPPS } from '../../data/asset.js';
import { NODE } from '../../data/field.js';
import { wellModel, queueInfo, devOfWell, NORM, W2117, dShort, dFull, DAY, D0 } from './WellData.jsx';
import { StateCell } from './Wells.jsx';
import { Dynamogram, PumpChart, MrpRange, Construction, DYN_NORMAL } from './WellViz.jsx';

const TABS_PROD = [['overview', 'Обзор'], ['construction', 'Конструкция'], ['history', 'История'], ['compl', 'Осложнения'], ['diag', 'Диагностика']];
const TABS_INJ = [['overview', 'Обзор'], ['construction', 'Конструкция'], ['history', 'История']];

export function WellCardPage({ num }) {
  const m = wellModel(String(num || ''));
  const crumbs = [['Скважины', '/wells'], ['скв. ' + num]];
  if (!m || (m.kind !== 'prod' && m.kind !== 'inj')) return <NotFound num={num} m={m} crumbs={crumbs} />;
  const tabs = m.kind === 'inj' ? TABS_INJ : TABS_PROD;
  const q = route.value.query;
  const tab = tabs.some((t) => t[0] === q.tab) ? q.tab : 'overview';
  return (
    <Module crumbs={crumbs} badge={{ label: `Данные на ${DATA_AT}`, tone: 'default', dot: false }}>
      <Head m={m} />
      <div class="wc-tabs"><LineTabs items={tabs} value={tab} onChange={(t) => go(`/well/${num}${t === 'overview' ? '' : '?tab=' + t}`)} /></div>
      {m.kind === 'inj'
        ? (tab === 'construction' ? <ConstrTab m={m} /> : tab === 'history' ? <InjHistory m={m} /> : <InjOverview m={m} />)
        : tab === 'construction' ? <ConstrTab m={m} /> : tab === 'history' ? <History m={m} /> : tab === 'compl' ? <Compl m={m} /> : tab === 'diag' ? <Diag m={m} /> : <Overview m={m} />}
    </Module>
  );
}

function NotFound({ num, m, crumbs }) {
  const drill = m && m.kind === 'drill';
  const o = OPPS.find((x) => x.obj.includes(num));
  return (
    <Module crumbs={crumbs}>
      <section class="card">
        <div class="abai-empty-state wc-nf">
          <b>{drill ? `Скважина ${num} в бурении: карточка откроется после ввода${o ? ` (план ввода — ${o.when})` : ''}` : `Скважина ${num} не найдена в фонде пилота. Проверьте номер.`}</b>
          <a class="abai-button abai-button--small" href={href('/wells')}>К реестру скважин</a>
        </div>
      </section>
    </Module>
  );
}

// ---------- Шапка ----------
function Head({ m }) {
  const s = st.value;
  const d0 = m.kind === 'inj' ? (m.dev ? DEV[m.dev] : null) : devOfWell(m.id);
  const d = d0 ? devView(s, d0) : null;
  const qi = m.kind === 'prod' ? queueInfo(m.num) : null;
  const reqs = (s.wellReq || {})[m.num] || [];
  const canAct = ['cio', 'ngdu', 'dzo'].includes(role.value);
  const eff = m.num === '1342' ? DEV['d-1342'].effect : null;
  const passport = m.kind === 'inj'
    ? ['нагнетательная', `объект ${m.hz}`, m.blk ? m.blk.name : null, `${m.vrp?.name} → ${m.kns?.name}`, m.flowmeter ? 'расходомер' : 'без расходомера: расчёт по КНС', `ввод ${m.constr.year}`]
    : ['добывающая', `${m.gno.kind} ${m.gno.size}`, `спуск ${fmt(m.gno.depth)} м`, `${NODE[m.x.gzu]?.name} → ${NODE[m.x.sp]?.name}`, `фидер ${m.x.feeder}`, m.blk ? `${m.blk.name} · объект ${m.hz}` : `объект ${m.hz}`, `ввод ${m.constr.year}`];
  return (
    <section class="card wc-head">
      <div class="wc-head__top">
        <div class="wc-head__id">
          <h1>скв. {m.num}</h1>
          <StateCell m={m} />
        </div>
        <div class="wc-head__act">
          {canAct && <button type="button" class="abai-button abai-button--small" onClick={() => requestMeas(m)}>Запросить замер</button>}
          {d && <a class="abai-button abai-button--primary abai-button--small" href={href('/dev/' + d.id)}>Открыть отклонение →</a>}
        </div>
      </div>
      <div class="wc-pass">{passport.filter(Boolean).join(' · ')}</div>
      {d && (
        <div class="wc-line">
          <span class="wc-line__k">Входит в отклонение</span>
          <a href={href('/dev/' + d.id)} class="wc-line__v"><b>{d.obj}</b> · {d.cause}</a>
          <span class="wc-line__m"><StageText d={d} /> · {d.owner} · срок {d.overdue ? <span class="dk-overdue">просрочено {d.overdue}</span> : d.due}</span>
          {d.stage === 'cause' && <a class="wc-line__go" href={href('/dev/' + d.id)}>Гипотезы причины и варианты — в карточке отклонения →</a>}
        </div>
      )}
      {qi && (
        <div class="wc-line">
          <span class="wc-line__k">Очередь ремонтов</span>
          {qi.q.blocked
            ? <span class="wc-line__v"><StatusMark level="dev" title="Ожидание ремонта" />исключена из очереди до поставки ГНО · {qi.q.blocked}</span>
            : <span class="wc-line__v"><b>№ {qi.posLoss} по потерям</b> (№ {qi.posDate} по дате заявки) из {qi.n} · ближайшая бригада {qi.crew.crew}, {qi.crew.l}</span>}
          <span class="wc-line__m">ожидание {qi.q.waitL} · причина ожидания: {qi.q.reason === 'ГНО' ? 'нет установки на складе' : 'нет свободной бригады'} · {qi.q.cause} · заявка {qi.q.req}{qi.q.design ? ` · ${qi.q.design}` : ''}</span>
          <a class="wc-line__go" href={href('/repairs?view=queue')}>Ремонты → очередь</a>
        </div>
      )}
      {eff && (
        <div class="wc-line">
          <span class="wc-line__k">Эффект оптимизации 18.11</span>
          <span class="wc-line__v wc-eff"><Bullet value={eff.fact} min={0} max={2.6} target={eff.expected} level="attn" unit="т/сут" digits={1} width={140} /><span>{fmtSigned(eff.fact, 1)} т/сут против ожидаемых {fmtSigned(eff.expected, 1)} · {fmt((eff.fact / eff.expected) * 100)} % · за {eff.days} сут к базовой кривой</span></span>
          <span class="wc-line__m">{eff.model} · проверка эффекта 10.12</span>
          <a class="wc-line__go" href={href('/measures?view=effect')}>Мероприятия → проверка эффекта</a>
        </div>
      )}
      {reqs.map((r) => <div class="wc-line"><span class="wc-line__k">Суточное задание ЦДНГ</span><span class="wc-line__v">{r.kind} · срок {r.due}</span><span class="wc-line__m">назначено {r.at}{r.note ? ' · ' + r.note : ''}</span></div>)}
    </section>
  );
}

function requestMeas(m) {
  const opts = m.kind === 'inj' ? ['Замер приёмистости', 'Профиль приёмистости (ПГИ)', 'Проверка расходомера']
    : m.esp ? ['Повторный замер на ГЗУ', 'Отбор пробы на обводнённость', 'Проверка данных ТМС'] : ['Повторный замер на ГЗУ', 'Отбор пробы на обводнённость', 'Отбивка уровня эхолотом', 'Динамограмма'];
  const first = m.kind === 'prod' && m.x.sampleAge > NORM.sampleDays && m.x.measAge <= NORM.measDays ? opts[1] : opts[0];
  openAction({
    title: `Запросить замер · скв. ${m.num}`,
    sub: m.kind === 'prod' ? `Последний замер ГЗУ ${m.x.measAge} сут назад (норма не более ${NORM.measDays}), проба ${m.x.sampleAge} сут назад (норма не более ${NORM.sampleDays}).` : `Источник значения закачки: ${m.flowmeter ? 'расходомер' : 'расчёт по КНС'}.`,
    fields: [
      { id: 'kind', label: 'Вид замера', type: 'select', value: first, options: opts.map((o) => [o, o]) },
      { id: 'due', label: 'Срок', type: 'text', value: '10.12 до 16:00', required: true },
      { id: 'to', label: 'Исполнитель', type: 'readonly', value: 'ЦДНГ · НГДУ «Кайнармунайгаз»' },
      { id: 'note', label: 'Комментарий', type: 'textarea', value: '' },
    ],
    submit: 'В суточное задание',
    onSubmit: (v) => {
      mutate((s) => { s.wellReq = s.wellReq || {}; (s.wellReq[m.num] = s.wellReq[m.num] || []).push({ kind: v.kind, due: v.due, note: v.note, at: '10.12 ' + new Date(s.clock).toTimeString().slice(0, 5) }); });
      toast({ role: role.value, title: 'Замер включён в суточное задание', text: `скв. ${m.num}: ${v.kind.toLowerCase()} · ЦДНГ · ${v.due}`, ms: 7000 });
    },
  });
}

// ---------- Обзор (добывающая) ----------
function RRow({ label, children, note }) {
  return <div class="wc-rrow"><div class="wc-rrow__l">{label}{note && <span class="wc-rrow__n">{note}</span>}</div><div class="wc-rrow__v">{children}</div></div>;
}
const off = (v, lo, hi) => v != null && (v < lo || v > hi);
function Overview({ m }) {
  const g = m.gno, x = m.x, lv = m.level === 'alarm' ? 'alarm' : 'dev';
  const run = m.running;
  const stopTxt = <span class="mu">не работает · {x.st === 'repair' ? 'в ремонте' : 'простой'}</span>;
  const days = m.series.days;
  const trend = (title, data, norm, digits, unit, height = 96) => {
    const lo = norm[0], hi = norm[1];
    const exit = data.findIndex((v, i) => v != null && off(v, lo, hi) && i > 0 && data.slice(i).every((y) => y == null || off(y, lo, hi)));
    return (
      <TrendChart title={title} meta="10.11–09.12" height={height} unit={unit} digits={digits}
        series={[{ id: 'f', name: title.split(',')[0], role: 'fact', data: days.map((t, i) => ({ x: t, y: data[i] })) }]}
        norm={{ lo, hi, label: `норма ${fmt(lo, digits)}–${fmt(hi, digits)}` }} limits={run ? { dev: [lo, hi] } : null}
        events={exit > 0 && run ? [{ i: exit, label: 'выход за норму', level: lv }] : []} />
    );
  };
  const qT = [m.qLtr * (1 - NORM.qLtol), m.qLtr * (1 + NORM.qLtol)];
  return (
    <div class="wc-grid">
      <section class="card">
        <div class="hd"><div class="grow"><h3>Режим против техрежима</h3><div class="sub">техрежим утверждён 04.12 · факт за 09.12</div></div></div>
        <div class="bd wc-rows">
          <RRow label="Нефть, т/сут"><Bullet value={m.oil} min={0} max={Math.max(m.oilTr, m.oil) * 1.35 || 1} norm={[m.oilTr * 0.9, m.oilTr * 1.1]} target={m.oilTr} level={m.oil < m.oilTr * 0.9 ? lv : null} digits={1} refText={`техрежим ${fmt(m.oilTr, 1)} · ${m.oil < m.oilTr ? fmtSigned(m.oil - m.oilTr, 1) : 'в коридоре'}`} /></RRow>
          <RRow label="Жидкость, м³/сут"><Bullet value={m.qL} min={0} max={m.qLtr * 1.35} norm={qT} target={m.qLtr} level={run && m.qL < qT[0] ? lv : null} digits={1} refText={`техрежим ${fmt(m.qLtr, 1)} ± 10 %`} /></RRow>
          <RRow label="Обводнённость, %"><Bullet value={m.wc} min={0} max={100} norm={[m.wcTr - NORM.wcTol, m.wcTr + NORM.wcTol]} target={m.wcTr} digits={0} refText={`техрежим ${fmt(m.wcTr)} ± ${NORM.wcTol} п. п. · массовая`} /></RRow>
          {m.esp ? <>
            <RRow label="Pприём, МПа" note="ТМС">{run ? <Bullet value={g.pIn} min={0} max={g.pInTr * 1.6} norm={[g.pInTr - NORM.pInTol, g.pInTr + NORM.pInTol]} target={g.pInTr} level={off(g.pIn, g.pInTr - NORM.pInTol, g.pInTr + NORM.pInTol) ? lv : null} digits={1} refText={`техрежим ${fmt(g.pInTr, 1)} ± ${fmt(NORM.pInTol, 1)}`} /> : stopTxt}</RRow>
            <RRow label="Частота ЧРП, Гц">{run ? <Bullet value={g.freq} min={30} max={60} norm={[g.freqTr - 1, g.freqTr + 1]} target={g.freqTr} digits={0} refText={`техрежим ${g.freqTr}`} /> : stopTxt}</RRow>
          </> : <>
            <RRow label="Нд, м" note={`эхолот ${g.echo}`}>{run ? <Bullet value={g.nd} min={0} max={g.depth} norm={[g.ndTr - NORM.ndTol, g.ndTr + NORM.ndTol]} target={g.ndTr} level={off(g.nd, g.ndTr - NORM.ndTol, g.ndTr + NORM.ndTol) ? lv : null} digits={0} refText={`техрежим ${fmt(g.ndTr)} ± ${NORM.ndTol} · спуск насоса ${fmt(g.depth)}`} /> : stopTxt}</RRow>
            <RRow label="Число качаний, кач/мин">{run ? <Bullet value={g.n} min={0} max={10} norm={[g.nTr - 0.5, g.nTr + 0.5]} target={g.nTr} digits={1} refText={`техрежим ${fmt(g.nTr, 1)} · длина хода ${fmt(g.stroke, 1)} м`} /> : stopTxt}</RRow>
          </>}
          <div class="wc-ages">
            <span>Замер ГЗУ: {x.measAge > NORM.measDays && <StatusMark level="attn" title="Старше нормы" />}<b>{x.measAge} сут назад</b> <span class="mu">· норма не более {NORM.measDays}</span></span>
            <span>Проба на обводнённость: {x.sampleAge > NORM.sampleDays && <StatusMark level="attn" title="Старше нормы" />}<b>{x.sampleAge} сут назад</b> <span class="mu">· норма не более {NORM.sampleDays}</span></span>
          </div>
        </div>
      </section>
      <section class="card">
        <div class="hd"><div class="grow"><h3>{m.esp ? `УЭЦН ${g.size} · телеметрия ТМС` : `ШГН ${g.size} · ${g.unit}`}</h3><div class="sub">{run ? `данные ИСУ на ${DATA_AT}` : 'последние данные до остановки'}</div></div></div>
        <div class="bd wc-rows">
          {m.esp ? <>
            <RRow label="Ток, А" note={g.load != null ? `загрузка ${g.load} %` : null}>{run ? <Bullet value={g.amp} min={0} max={g.inom * 1.2} norm={[g.inom * NORM.loadPct[0] / 100, g.inom * NORM.loadPct[1] / 100]} level={g.load < NORM.loadPct[0] ? lv : null} digits={1} refText={`номинал ${g.inom} А · загрузка норма ${NORM.loadPct[0]}–${NORM.loadPct[1]} %`} /> : stopTxt}</RRow>
            <RRow label="Tдвиг, °C">{run ? <Bullet value={g.tMot} min={0} max={130} norm={[0, NORM.tMotMax]} level={g.tMot > NORM.tMotMax ? 'dev' : null} digits={0} refText={`допустимо не более ${NORM.tMotMax}`} /> : stopTxt}</RRow>
            <RRow label="R изоляции, МОм">{g.rIns != null ? <Bullet value={Math.min(g.rIns, 1000)} min={0} max={1000} norm={[NORM.rInsMin, 1000]} level={g.rIns < NORM.rInsMin ? 'alarm' : null} digits={g.rIns < 10 ? 1 : 0} refText={`норма не менее ${NORM.rInsMin}${g.rIns < NORM.rInsMin ? ' · незапуск 09.12 20:50' : ''}`} /> : stopTxt}</RRow>
            <RRow label="Pприём → Pзаб" note="расчёт">{g.pIn != null ? <span class="num">{fmt(g.pIn, 1)} → {fmt(g.pIn + (m.constr.perf[0].top - g.depth) * 0.0098, 1)} МПа</span> : stopTxt}</RRow>
          </> : <>
            <Dynamogram gno={g} height={112} title="Динамограмма, кН — м" meta={`${g.cls === DYN_NORMAL ? '' : '▲ '}${g.cls}`} compact />
            <RRow label="Коэффициент наполнения">{run ? <Bullet value={g.fill} min={0} max={1.1} norm={NORM.fillCoef} level={g.fill < NORM.fillCoef[0] ? lv : null} digits={2} refText={`норма ${fmt(NORM.fillCoef[0], 1)}–${fmt(NORM.fillCoef[1], 1)}`} /> : <span class="num">{fmt(g.fillLast, 2)} <span class="mu">· до остановки</span></span>}</RRow>
            <RRow label="Класс динамограммы">{g.cls === DYN_NORMAL ? g.cls : <span class="wc-cls"><StatusMark level="dev" />{g.cls}</span>}</RRow>
          </>}
          <RRow label="Наработка, сут" note="ПГНО · расчёт 10.12">{m.run != null ? <><MrpRange mrp={m.mrp} run={m.run} /><div class="wc-sub2">МРП аналогов P50 {fmt(m.mrp.p50)} (P10–P90 {fmt(m.mrp.p10)}–{fmt(m.mrp.p90)}, {m.mrp.n} аналогов)</div></> : <span class="mu">{m.hist.find((e) => e.kind === 'Отказ') ? `отказ ${dShort(m.hist.find((e) => e.kind === 'Отказ').t)} · наработка ${fmt(m.hist.find((e) => e.kind === 'Отказ').run)} сут` : 'установка не работает'}</span>}</RRow>
        </div>
      </section>
      <section class="card wc-trends">
        <div class="hd"><div class="grow"><h3>Тренды 30 сут</h3><div class="sub">{m.num === '2117' ? `подача −40 % за ${W2117.days} сут · Pприём растёт ${fmt(W2117.pIn[0], 1)} → ${fmt(W2117.pIn[1], 1)} МПа · ток снижается` : 'суточные значения ИСУ и ГЗУ'}</div></div></div>
        <div class="bd wc-trends__b">
          {trend('Дебит жидкости, м³/сут', m.series.qL, qT, 1, 'м³/сут')}
          {m.esp ? <>
            {trend('Ток, А', m.series.a, [g.inom * NORM.loadPct[0] / 100, g.inom * NORM.loadPct[1] / 100], 1, 'А')}
            {trend('Pприём, МПа', m.series.b, [g.pInTr - NORM.pInTol, g.pInTr + NORM.pInTol], 2, 'МПа')}
          </> : <>
            {trend('Нд расчётный по динамограмме, м', m.series.a, [g.ndTr - NORM.ndTol, g.ndTr + NORM.ndTol], 0, 'м')}
            {trend('Коэффициент наполнения', m.series.b, NORM.fillCoef, 2, '')}
          </>}
        </div>
      </section>
      <section class="card wc-events">
        <div class="hd"><div class="grow"><h3>Последние события</h3></div><a class="abai-button abai-button--text abai-button--small" href={href(`/well/${m.num}?tab=history`)}>Вся история →</a></div>
        <div class="bd">
          <table class="tbl reg"><tbody>{m.hist.slice(0, 3).map((e) => <tr><td class="nowrap">{dShort(e.t)}</td><td class="nowrap">{e.kind}</td><td>{e.title}{e.root ? ` · ${e.root.toLowerCase()}` : ''}</td><td class="mu">{e.contractor || ''}</td></tr>)}</tbody></table>
        </div>
      </section>
      <Spr><p class="xs mu wc-spr">Техрежим — утверждённый режим на декабрь (Qж, обводнённость, Нд или Pзаб, частота или число качаний); потенциал по нефти равен техрежиму. Коридор нормы: Qж ± 10 %, обводнённость ± 3 п. п., Нд ± 50 м, Pприём ± 0,3 МПа. Ряды и параметры ГНО — демонстрационные.</p></Spr>
    </div>
  );
}

// ---------- Конструкция ----------
function ConstrTab({ m }) {
  const c = m.constr;
  return (
    <div class="wc-constr">
      <section class="card">
        <div class="hd"><div class="grow"><h3>Схема конструкции, м</h3><div class="sub">вертикальный масштаб глубин · ввод {c.year}</div></div></div>
        <div class="bd"><Construction m={m} /></div>
      </section>
      <div class="col">
        <section class="card pad0">
          <div class="hd"><div class="grow"><h3>Колонны</h3><div class="sub">состояние колонны: {c.state}</div></div></div>
          <div class="bd"><table class="tbl reg"><thead><tr><th>Колонна</th><th class="r">Диаметр, мм</th><th class="r">Глубина спуска, м</th><th>Цемент</th></tr></thead>
            <tbody>{c.casings.map((k) => <tr><td>{k.name}</td><td class="r num">{k.d}</td><td class="r num">{fmt(k.to)}</td><td>{k.cem || '—'}</td></tr>)}</tbody></table></div>
        </section>
        <section class="card pad0">
          <div class="hd"><div class="grow"><h3>Интервалы перфорации по горизонтам</h3></div></div>
          <div class="bd"><table class="tbl reg"><thead><tr><th>Горизонт</th><th class="r">Интервал, м</th><th class="r">Толщина, м</th><th>Дата</th><th>Примечание</th></tr></thead>
            <tbody>{c.perf.map((p) => <tr><td>{p.hz}</td><td class="r num">{fmt(p.top)}–{fmt(p.bot)}</td><td class="r num">{p.bot - p.top}</td><td>{p.date}</td><td>{p.note || '—'}</td></tr>)}</tbody></table></div>
        </section>
        <section class="card pad0">
          <div class="hd"><div class="grow"><h3>{m.kind === 'inj' ? 'Подземное оборудование' : 'Глубинно-насосное оборудование'}</h3></div></div>
          <div class="bd"><table class="tbl reg"><tbody>
            {m.kind === 'prod' ? <>
              <tr><td>Тип и типоразмер</td><td>{m.gno.kind} {m.gno.size}{m.gno.unit ? ` · ${m.gno.unit}` : ''}</td></tr>
              <tr><td>Глубина спуска</td><td class="num">{fmt(m.gno.depth)} м</td></tr>
              <tr><td>Подвеска</td><td>{c.tubing}</td></tr>
              <tr><td>Забой</td><td class="num">{fmt(c.bottom)} м</td></tr>
            </> : <>
              <tr><td>Подвеска</td><td>{c.tubing}</td></tr>
              <tr><td>Пакер</td><td class="num">{fmt(c.perf[0].top - 30)} м</td></tr>
              <tr><td>Забой</td><td class="num">{fmt(c.bottom)} м</td></tr>
            </>}
          </tbody></table></div>
        </section>
      </div>
    </div>
  );
}

// ---------- История ----------
function History({ m }) {
  const inst = m.hist.find((e) => e.install);
  const now = D0;
  const warrantyTxt = inst ? (inst.warranty > now ? `гарантия ${inst.contractor} до ${dFull(inst.warranty)}` : `гарантийный срок ${NORM.warranty} сут истёк ${dFull(inst.warranty)}`) : '';
  const fails12 = m.hist.filter((e) => e.kind === 'Отказ' && e.t >= D0 - 365 * DAY).length;
  return (
    <section class="card pad0">
      <div class="hd"><div class="grow"><h3>Ремонты, отказы и ГТМ</h3>
        <div class="sub">{inst ? `Текущая установка ${m.gno.kind} ${m.gno.size}: монтаж ${dFull(inst.t)}${m.run != null ? `, наработка ${fmt(m.run)} сут` : ''} · ${warrantyTxt}` : ''} · отказов за 12 мес: {fails12}{fails12 >= 2 ? ' · часто ремонтируемый фонд' : ''}</div></div></div>
      <div class="bd">
        <table class="tbl reg wc-hist">
          <thead><tr><th>Дата</th><th>Событие</th><th>Содержание · причина</th><th>Исполнитель</th><th class="r">Длит., сут</th><th class="r">Наработка, сут</th><th>Результат</th></tr></thead>
          <tbody>
            {m.hist.map((e) => (
              <tr class={e.current ? 'wc-cur' : ''}>
                <td class="nowrap">{dFull(e.t)}</td>
                <td class="nowrap">{e.kind === 'Отказ' ? <><StatusMark level={e.repeat ? 'dev' : null} />Отказ</> : e.kind}</td>
                <td>{e.title}{e.root ? <span class="mu"> · коренная причина: {e.root.toLowerCase()}</span> : ''}{e.note ? <span class="mu"> · {e.note}</span> : ''}</td>
                <td class="nowrap">{e.contractor ? `${e.contractor}${e.crew ? ' · ' + e.crew : ''}` : e.kind === 'Отказ' && e.contrPrev ? <span class="mu">монтаж: {e.contrPrev}</span> : ''}</td>
                <td class="r num">{e.dur ?? ''}</td>
                <td class="r num">{e.run != null ? fmt(e.run) : ''}</td>
                <td>{e.gtm && e.effect ? <span class="wc-effect"><Bullet value={e.effect.fact} min={0} max={Math.max(e.effect.exp, e.effect.fact) * 1.3} target={e.effect.exp} level={e.effect.fact / e.effect.exp < 0.75 ? 'alarm' : e.effect.fact / e.effect.exp < 1 ? 'attn' : null} digits={1} width={70} compact /><span>{fmtSigned(e.effect.fact, 1)} т/сут при ожидаемых {fmtSigned(e.effect.exp, 1)} · {fmt((e.effect.fact / e.effect.exp) * 100)} %{e.effect.check ? ` · проверка ${e.effect.check}` : ' · за 3 мес'}</span></span>
                  : e.kind === 'Отказ' ? (e.repeat ? <span class="wl-flag">повторный ремонт в гарантийный срок</span> : e.premature ? <span>преждевременный: менее {NORM.premature} сут</span> : <span class="mu">—</span>)
                    : e.result || (e.current ? 'текущее состояние' : '')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p class="xs mu wc-note">Восстановление добычи после ПРС эффектом ГТМ не считается. Эффект ГТМ — прирост к базовой кривой падения скважины.</p>
      </div>
    </section>
  );
}
function InjHistory({ m }) {
  return (
    <section class="card pad0">
      <div class="hd"><div class="grow"><h3>Ремонты, ГТМ и исследования</h3><div class="sub">профиль приёмистости по горизонтам: ПГИ {m.pgi}</div></div></div>
      <div class="bd">
        <table class="tbl reg"><thead><tr><th>Дата</th><th>Событие</th><th>Содержание</th><th>Исполнитель</th><th class="r">Длит., сут</th></tr></thead>
          <tbody>{m.hist.map((e) => <tr class={e.current ? 'wc-cur' : ''}><td class="nowrap">{dFull(e.t)}</td><td>{e.kind}</td><td>{e.title}</td><td>{e.contractor || ''}</td><td class="r num">{e.dur ?? ''}</td></tr>)}</tbody></table>
      </div>
    </section>
  );
}

// ---------- Осложнения ----------
function Compl({ m }) {
  const act = m.compl.filter((c) => c.active);
  return (
    <section class="card pad0">
      <div class="hd"><div class="grow"><h3>Осложнения и программа предупреждения</h3><div class="sub">{act.length ? `выявлено: ${act.map((c) => c.name.toLowerCase() + (c.over ? ' (выше нормы)' : '')).join(', ')}` : 'осложнений не выявлено · последний анализ пробы ' + m.x.sampleAge + ' сут назад'}</div></div></div>
      <div class="bd">
        <table class="tbl reg">
          <thead><tr><th>Осложнение</th><th>Признак</th><th class="r">Значение</th><th>Норма</th><th>Предупреждение</th><th>Периодичность</th><th>Последнее · следующее</th></tr></thead>
          <tbody>{m.compl.map((c) => (
            <tr>
              <td class="nowrap">{c.over && <StatusMark level="dev" title="Отклонение: выше нормы" />}<b>{c.name}</b>{!c.active && <span class="mu"> · не выявлено</span>}</td>
              <td>{c.sign}</td>
              <td class="r num nowrap">{c.value}</td>
              <td class="mu">{c.norm}</td>
              <td>{c.active ? c.prog : <span class="mu">не требуется</span>}</td>
              <td>{c.active ? c.per : ''}</td>
              <td class="nowrap">{c.active && c.last ? (c.late ? <span class="wl-flag">просрочено: последнее {c.last}</span> : `${c.last} · ${c.next}`) : c.active ? 'при ремонте' : ''}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}

// ---------- Диагностика (уровень 4) ----------
function Diag({ m }) {
  const g = m.gno, run = m.running;
  const lastFail = m.hist.find((e) => e.kind === 'Отказ');
  return (
    <div class="wc-diag">
      <section class="card">
        <div class="bd">
          {m.esp ? <PumpChart gno={g} qTr={m.qLtr} qNow={run ? m.qL : null} /> : <Dynamogram gno={g} height={240} title="Динамограмма: нагрузка, кН — ход, м" meta={`${g.cls} · ИСУ ${run ? DATA_AT : 'до остановки'}`} />}
        </div>
      </section>
      <div class="col">
        <section class="card">
          <div class="hd"><div class="grow"><h3>Наработка к МРП аналогов</h3><div class="sub">ПГНО · МРП по аналогам · расчёт {m.mrp.date}</div></div></div>
          <div class="bd">
            {m.run != null ? <MrpRange mrp={m.mrp} run={m.run} /> : null}
            <p class="wc-p">{m.run != null ? `Наработка ${fmt(m.run)} сут при МРП аналогов P50 ${fmt(m.mrp.p50)} (P10–P90 ${fmt(m.mrp.p10)}–${fmt(m.mrp.p90)}, ${m.mrp.n} аналогов) · расчёт ${m.mrp.date}` : lastFail ? `Отказ ${dFull(lastFail.t)} при наработке ${fmt(lastFail.run)} сут; МРП аналогов P50 ${fmt(m.mrp.p50)} (P10–P90 ${fmt(m.mrp.p10)}–${fmt(m.mrp.p90)}, ${m.mrp.n} аналогов)` : `МРП аналогов P50 ${fmt(m.mrp.p50)} сут`}</p>
            {m.mrp.over != null && <p class="wc-p mu">Из {m.mrp.n} аналогов при наработке более {fmt(m.run)} сут отказали {m.mrp.over} · расчёт по выборке аналогов</p>}
          </div>
        </section>
        <section class="card">
          <div class="hd"><div class="grow"><h3>Признаки по телеметрии</h3><div class="sub">ИСУ · 30 сут</div></div></div>
          <div class="bd">
            <ul class="wc-facts">{facts(m).map((f) => <li>{f.level && <StatusMark level={f.level} />}{f.t}</li>)}</ul>
            <div class="row gap6" style={{ marginTop: 10 }}>
              <button type="button" class="abai-button abai-button--small" onClick={() => go(`/field?mode=well&sel=${m.id}`)}>Показать в 3D</button>
              {devOfWell(m.id) && <a class="abai-button abai-button--small abai-button--text" href={href('/dev/' + devOfWell(m.id).id)}>Причина и варианты — в отклонении →</a>}
            </div>
          </div>
        </section>
      </div>
      <Spr><p class="xs mu wc-spr">ПГНО (подбор ГНО) работает для ЭМГ: МРП по выборке аналогов (типоразмер, горизонт, обводнённость, осложнения). Вероятность отказа работающей установки не рассчитывается — предиктивная аналитика для ЭМГ не внедрена. Характеристика скважины — расчёт по Pприём и глубине спуска; износ — снижение напора к паспорту.</p></Spr>
    </div>
  );
}
function facts(m) {
  const g = m.gno, s = m.series, n = s.qL.length, out = [];
  const pct = (a, b) => (b ? ((a - b) / b) * 100 : 0);
  if (m.num === '2117') {
    out.push({ t: `Подача ${fmtSigned(pct(W2117.qL, W2117.qLtr), 0)} % за ${W2117.days} сут: ${W2117.qLtr} → ${W2117.qL} м³/сут`, level: 'alarm' });
    out.push({ t: `Pприём растёт ${fmt(W2117.pIn[0], 1)} → ${fmt(W2117.pIn[1], 1)} МПа: уровень над насосом растёт, приток не снижается`, level: 'dev' });
    out.push({ t: `Ток снижается ${fmt(W2117.amp[0], 1)} → ${fmt(W2117.amp[1], 1)} А, загрузка ${g.load} %`, level: 'dev' });
    out.push({ t: `Tдвиг ${g.tMot} °C · R изоляции ${g.rIns} МОм — в норме` });
    return out;
  }
  if (!m.running) {
    const f = m.hist.find((e) => e.kind === 'Отказ');
    out.push({ t: f ? `Отказ ${dShort(f.t)}: ${f.title.toLowerCase()} · коренная причина: ${f.root.toLowerCase()}` : 'Скважина не работает: данные до остановки', level: f ? 'dev' : null });
    if (g.rIns != null && g.rIns < NORM.rInsMin) out.push({ t: `R изоляции ${fmt(g.rIns, 1)} МОм при норме не менее ${NORM.rInsMin}: незапуск после отключения фидера 12`, level: 'alarm' });
    return out;
  }
  const q0 = s.qL[Math.max(0, n - 15)], q1 = s.qL[n - 1];
  out.push({ t: `Дебит жидкости за 14 сут: ${fmt(q0, 1)} → ${fmt(q1, 1)} м³/сут (${fmtSigned(pct(q1, q0), 0)} %)`, level: q1 < m.qLtr * 0.9 ? 'dev' : null });
  if (m.esp) {
    out.push({ t: `Pприём ${fmt(g.pIn, 1)} МПа при техрежиме ${fmt(g.pInTr, 1)}`, level: off(g.pIn, g.pInTr - NORM.pInTol, g.pInTr + NORM.pInTol) ? 'dev' : null });
    out.push({ t: `Загрузка ПЭД ${g.load} % · Tдвиг ${g.tMot} °C · R изоляции ${g.rIns} МОм`, level: g.load < NORM.loadPct[0] ? 'dev' : null });
  } else {
    out.push({ t: `Динамограмма: ${g.cls.toLowerCase()} · коэффициент наполнения ${fmt(g.fill, 2)}`, level: g.cls !== DYN_NORMAL ? 'dev' : null });
    out.push({ t: `Нд ${fmt(g.nd)} м при техрежиме ${fmt(g.ndTr)} м · эхолот ${g.echo}`, level: off(g.nd, g.ndTr - NORM.ndTol, g.ndTr + NORM.ndTol) ? 'dev' : null });
  }
  return out;
}

// ---------- Нагнетательная: обзор ----------
function InjOverview({ m }) {
  const days = m.series.days, low = m.st === 'work' && m.fact < m.plan * 0.9;
  const pLo = m.pPlan - 1, pHi = m.pPlan + 1;
  return (
    <div class="wc-grid wc-grid--inj">
      <section class="card">
        <div class="hd"><div class="grow"><h3>Режим закачки против плана</h3><div class="sub">план на декабрь · факт за 09.12</div></div></div>
        <div class="bd wc-rows">
          <RRow label="Приёмистость, м³/сут" note={m.flowmeter ? 'расходомер' : 'расчёт по КНС'}><Bullet value={m.fact} min={0} max={Math.max(m.plan, m.fact, 1) * 1.35} norm={[m.plan * 0.9, m.plan * 1.1]} target={m.plan} level={low || (m.st === 'stop' && m.plan > 0) ? 'dev' : null} digits={0} refText={`план ${fmt(m.plan)} ± 10 %`} /></RRow>
          <RRow label="Давление закачки, МПа">{m.p != null ? <Bullet value={m.p} min={0} max={NORM.injPmax * 1.1} norm={[pLo, pHi]} target={m.pPlan} digits={1} refText={`режим ${fmt(m.pPlan, 1)} · допустимое на устье ${NORM.injPmax}`} /> : <span class="mu">не закачивает · {m.reason}{m.since ? ` · с ${m.since}` : ''}</span>}</RRow>
          <RRow label="Источник значения">{m.flowmeter ? 'расходомер на скважине' : <span><StatusMark level="nodata" title="Расчётное значение" />расчёт по КНС {m.kns?.name}: распределение по ВРП</span>}</RRow>
          <RRow label="Профиль приёмистости">{`ПГИ ${m.pgi} · объект ${m.hz}`}</RRow>
          <RRow label="Узел закачки">{m.vrp?.name} → {m.kns?.name}</RRow>
          {m.cell && <RRow label="Ячейка заводнения"><span>{m.cell.title} · компенсация {m.cell.comp} % · {m.cell.problem.toLowerCase()}</span></RRow>}
          {m.cell && <RRow label="Расчётный режим" note="Optimize на ГДМ · расчёт 09.12"><span class="num">{fmt(m.cell.from)} → {fmt(m.cell.to)} м³/сут · {m.cell.measure.toLowerCase()}</span></RRow>}
          {m.dev && <div class="wc-ages"><span>Связано с отклонением: <a href={href('/dev/' + m.dev)}>{DEV[m.dev].obj} →</a></span></div>}
        </div>
      </section>
      <section class="card wc-trends">
        <div class="hd"><div class="grow"><h3>Тренды 30 сут</h3><div class="sub">{m.flowmeter ? 'расходомер' : 'расчёт по КНС'} · датчик давления ВРП</div></div></div>
        <div class="bd wc-trends__b">
          <TrendChart title="Приёмистость, м³/сут" meta="10.11–09.12" height={90} unit="м³/сут" digits={0}
            series={[{ id: 'q', name: 'Приёмистость', role: 'fact', data: days.map((t, i) => ({ x: t, y: m.series.q[i] })) }]}
            norm={m.plan > 0 ? { lo: m.plan * 0.9, hi: m.plan * 1.1, label: `план ${fmt(m.plan)} ± 10 %` } : null} limits={m.plan > 0 ? { dev: [m.plan * 0.9, m.plan * 1.1] } : null} />
          <TrendChart title="Давление закачки, МПа" meta="10.11–09.12" height={90} unit="МПа" digits={1}
            series={[{ id: 'p', name: 'Давление', role: 'fact', data: days.map((t, i) => ({ x: t, y: m.series.p[i] })) }]}
            norm={{ lo: pLo, hi: pHi, label: `режим ${fmt(m.pPlan, 1)} ± 1` }} />
        </div>
      </section>
    </div>
  );
}
