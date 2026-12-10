// «Отклонения» (уровень 2, master-detail): Список · Карта · Сроки по стадиям.
// Очередь по ожидаемым потерям до устранения; фильтры одной строкой; превью справа; массовые действия.
import { useState } from 'preact/hooks';
import './Dev.css';
import { st, role } from '../../state.js';
import { route, go } from '../../router.js';
import { Module } from '../Module.jsx';
import { Spr } from '../kit.jsx';
import { WS, DEV_GROUPS, STAGES, KMG_THRESHOLD, DZO_THRESHOLD, DATA_AT } from '../../data/asset.js';
import { devList, devAct, byExpected, DevTable, StageText, Due, rateText, expText, moneyText, stageLabel } from '../dev/devkit.jsx';
import { openAction } from '../dev/ActionDrawer.jsx';
import { AssetMap } from '../AssetMap.jsx';
import { WELL } from '../../data/field.js';
import { Bullet, fmt } from '../viz.jsx';
import { toast } from '../../state.js';
import { stageActions, waitText, canAct, ownerRole, STAGE_H, NORM_H, normCat, EFF_TYPE, ROLE_NAME } from './DevLogic.jsx';

const ORGS = ['ЦИО ЭМГ', 'Департаменты ЭМГ', 'Служба энергетики ЭМГ', 'НГДУ «Кайнармунайгаз»'];
const OPEN_STAGES = STAGES.filter((x) => x.id !== 'closed');
const setView = (v, gzu) => { const p = [v !== 'list' && 'view=' + v, gzu && 'gzu=' + gzu].filter(Boolean).join('&'); go(`/dev${p ? '?' + p : ''}`); };
const gzuName = (id) => 'ГЗУ-' + String(id).replace(/\D/g, '');
const onGzu = (d, gzu) => (d.wells || []).some((w) => WS[w]?.gzu === gzu);

// Время на стадии, ч: по журналу действий (после изменения) или по исходному состоянию
export function hoursOn(v, s = st.value) {
  const last = v.log[v.log.length - 1];
  if (last && last.t) return Math.max(0.1, (s.clock - last.t) / 3.6e6);
  return STAGE_H[v.id] ?? 0;
}
export function normOf(v) {
  if (v.stage === 'exec') return null;
  if (v.stage === 'effect') return (EFF_TYPE[v.id]?.[2] || 7) * 24;
  const n = NORM_H[normCat(v)];
  if (v.stage === 'decision' && (v.data.approval?.status === 'pending' || /согласован/.test(v.sub || ''))) return n.decisionAgr;
  return n[v.stage] ?? null;
}
export const fmtH = (h) => (h == null ? '—' : h < 48 ? `${fmt(h, h < 10 && h % 1 ? 1 : 0)} ч` : `${fmt(h / 24, h < 240 && (h / 24) % 1 ? 1 : 0)} сут`);
const isLate = (v) => !!v.overdue || (normOf(v) != null && hoursOn(v) > normOf(v) && v.stage !== 'effect');
const aboveKmg = (v) => (v.rate || 0) >= KMG_THRESHOLD || (v.money || 0) >= 50;
const aboveDzo = (v) => (v.rate || 0) >= DZO_THRESHOLD || !!v.escalated || ownerRole(v.owner) === 'dzo' || v.data.approval?.status === 'pending';

// ---------- Превью строки (правая карточка 400 px) ----------
export function DevPreview({ v, onClose }) {
  if (!v) return null;
  const acts = stageActions(v);
  return (
    <section class="dv-panel">
      <div class="dv-pv">
        <div>
          <h3><a href={`#/dev/${v.id}`}>{v.obj}</a></h3>
          <div class="dv-cause">{v.cause}</div>
          {v.escalated && <div class="dv-esc" style={{ marginTop: 4 }}>↑ Эскалировано: {v.escalated}</div>}
        </div>
        <div class="xs"><StageText d={v} /></div>
        <dl class="dv-kv">
          <div><dt>Темп потерь</dt><dd>{rateText(v)}{v.rate != null && <small>т/сут</small>}{v.rateNote && <span class="dv-note">{v.rateNote}</span>}</dd></div>
          <div><dt>Ожидаемые потери</dt><dd>{v.kind === 'data' ? 'не оценено' : <>{expText(v)}<small>т</small></>}{v.kind !== 'data' && <span class="dv-note">{moneyText(v)} млн ₸</span>}{v.kind === 'data' && <span class="dv-note">замер не подтверждён</span>}</dd></div>
          <div><dt>Длится</dt><dd>{v.dur}</dd></div>
          <div><dt>Срок стадии</dt><dd><Due d={v} /></dd></div>
          <div style={{ gridColumn: '1 / -1' }}><dt>Владелец</dt><dd style={{ fontSize: 13 }}>{v.owner}{v.agenda && <span class="dv-note">в повестке оперативки</span>}</dd></div>
        </dl>
        {acts ? <div class="dv-acts"><button type="button" class="abai-button abai-button--primary" onClick={acts.primary[1]}>{acts.primary[0]}</button></div>
          : <div class="dv-wait">{waitText(v) || (v.sub ? `Закрыто · ${v.sub}` : 'Закрыто')}</div>}
        <div class="dv-acts">
          <a class="abai-button abai-button--text" href={`#/dev/${v.id}`}>Открыть карточку →</a>
          {onClose && <button type="button" class="abai-button abai-button--text" onClick={onClose}>Скрыть</button>}
        </div>
      </div>
    </section>
  );
}

// ---------- Массовые действия ----------
function bulkAssign(ids, done) {
  openAction({ title: 'Назначить владельца', sub: `Отклонений: ${ids.length}`, submit: 'Назначить', fields: [{ id: 'owner', label: 'Владелец', type: 'select', value: ORGS[0], options: ORGS.map((o) => [o, o]) }],
    onSubmit: (x) => { ids.forEach((id) => devAct(id, { owner: x.owner }, `Назначен владелец: ${x.owner} (массово)`)); toast({ role: role.value, title: 'Владелец назначен', text: `${x.owner} · ${ids.length} откл.`, ms: 6000 }); done(); } });
}
function bulkDue(ids, done) {
  openAction({ title: 'Установить срок', sub: `Отклонений: ${ids.length}`, submit: 'Установить', fields: [{ id: 'due', label: 'Срок стадии', value: '11.12', required: true }],
    onSubmit: (x) => { ids.forEach((id) => devAct(id, { due: x.due, overdue: null }, `Установлен срок стадии: ${x.due} (массово)`)); toast({ role: role.value, title: 'Срок установлен', text: `${x.due} · ${ids.length} откл.`, ms: 6000 }); done(); } });
}
function bulkMerge(rows, done) {
  const main = [...rows].sort(byExpected)[0];
  openAction({ title: 'Объединить в одно отклонение', sub: 'Скважины и потери переходят в основное отклонение; остальные закрываются с исходом «Объединено».', submit: 'Объединить',
    fields: [{ id: 'to', label: 'Основное отклонение', type: 'select', value: main.id, options: rows.map((d) => [d.id, d.obj]) }],
    onSubmit: (x) => {
      const t = rows.find((d) => d.id === x.to);
      rows.filter((d) => d.id !== x.to).forEach((d) => { devAct(d.id, { stage: 'closed', outcome: 'merged', sub: `объединено с: ${t.obj}` }, `Объединено с: ${t.obj}`); devAct(t.id, {}, `Присоединено: ${d.obj}`); });
      toast({ role: role.value, title: 'Отклонения объединены', text: t.obj, ms: 6000 }); done();
    } });
}
function bulkAgenda(rows, done) {
  rows.forEach((d) => devAct(d.id, { agenda: true }, 'Включено в повестку оперативки 11.12 08:00'));
  toast({ role: role.value, title: 'Включено в повестку оперативки', text: `11.12 08:00 · ${rows.length} откл.`, ms: 6000 }); done();
}

// ---------- Карта ----------
// Контур рисуется только у компактной группы (блок, фидер, ГЗУ); рассредоточенные — только отметки скважин
function compact(ids) {
  const ws = ids.map((id) => WELL[id]).filter(Boolean);
  let m = 0;
  for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) m = Math.max(m, Math.hypot(ws[i].x - ws[j].x, ws[i].z - ws[j].z));
  return m < 50;
}
function DevMap({ rows, sel, onSel }) {
  const ranked = [...rows].sort(byExpected);
  const marks = {}, groups = [];
  const withWells = ranked.filter((d) => (d.wells || []).length);
  // крупные контуры — ниже мелких
  const spread = [];
  [...withWells].sort((a, b) => b.wells.length - a.wells.length).forEach((d) => {
    const lvl = d.overdue ? 'alarm' : 'dev';
    if (d.wells.length < 2) return;
    if (!compact(d.wells)) { spread.push(d); return; }
    groups.push({ id: d.id, wells: d.wells, n: ranked.indexOf(d) + 1, level: d.kind === 'system' ? 'neutral' : lvl });
  });
  withWells.forEach((d) => d.wells.forEach((w) => { if (!marks[w] || d.kind !== 'system') marks[w] = d.overdue ? 'alarm' : 'dev'; }));
  const cur = rows.find((d) => d.id === sel);
  if (cur && (cur.wells?.length === 1 || spread.includes(cur))) cur.wells.forEach((w) => { marks[w] = 'sel'; });
  const pick = (id, kind) => {
    if (kind === 'group') { onSel(id); return; }
    const d = withWells.filter((x) => x.wells.includes(id)).sort((a, b) => a.wells.length - b.wells.length)[0];
    if (d) onSel(d.id);
  };
  const off = ranked.filter((d) => !(d.wells || []).length);
  return (
    <section class="dv-panel">
      <header><h3>Объекты открытых отклонений</h3><span class="dv-meta">номер — место в очереди по ожидаемым потерям · данные на {DATA_AT}</span></header>
      <div class="dv-pb0">
        <AssetMap marks={marks} groups={groups} selected={cur ? (cur.wells?.length === 1 ? cur.wells[0] : cur.id) : null} onSelect={pick} height={600}
          legend={<span class="dv-maplegend"><span><i class="k-dev" />скважина отклонения</span><span><i class="k-grp" />групповое отклонение</span><span><i class="k-ctx" />остальной фонд</span></span>} />
      </div>
      {spread.length > 0 && <div class="dv-pb xs dv-mu">Скважины по всему фонду, без контура: {[...spread].sort(byExpected).map((d, i) => <>{i > 0 && ' · '}<a href={`#/dev/${d.id}`} onClick={(e) => { e.preventDefault(); onSel(d.id); }}>{ranked.indexOf(d) + 1}. {d.obj}</a></>)}</div>}
      {off.length > 0 && <div class="dv-pb xs dv-mu">Без объекта на карте: {off.map((d, i) => <>{i > 0 && ', '}<a href={`#/dev/${d.id}`} onClick={(e) => { e.preventDefault(); onSel(d.id); }}>{ranked.indexOf(d) + 1}. {d.obj}</a></>)}</div>}
    </section>
  );
}

// ---------- Сроки по стадиям ----------
function median(a) { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function Sla({ rows, onSel, sel }) {
  const live = rows.filter((d) => d.stage !== 'closed' && d.outcome !== 'postponed');
  const post = rows.filter((d) => d.outcome === 'postponed');
  const st0 = OPEN_STAGES.map((x) => {
    const ds = live.filter((d) => d.stage === x.id);
    const hs = ds.map((d) => hoursOn(d));
    const ns = ds.map(normOf).filter((n) => n != null);
    const late = ds.filter(isLate);
    const pct = ds.filter((d) => normOf(d)).map((d) => (hoursOn(d) / normOf(d)) * 100);
    return { ...x, ds, med: median(hs), norms: [...new Set(ns)].sort((a, b) => a - b), late, ratio: pct.length ? median(pct) : null };
  });
  const neck = [...st0].sort((a, b) => b.late.length - a.late.length || (b.ratio || 0) - (a.ratio || 0))[0];
  const neckId = neck && neck.late.length ? neck.id : null;
  const devRows = live.map((d) => ({ d, h: hoursOn(d), n: normOf(d) })).sort((a, b) => (b.n ? b.h / b.n : 0) - (a.n ? a.h / a.n : 0));
  return (
    <>
      <section class="dv-panel">
        <header><h3>Время на стадиях против норматива</h3><span class="dv-meta">медиана по открытым отклонениям · нормативы: оперативный контур, ППД, системные</span></header>
        <div class="dv-pb0">
          <table class="tbl dv-sla">
            <thead><tr><th>Стадия</th><th class="r">Сейчас</th><th class="r">Медиана на стадии</th><th class="r">Норматив</th><th>Время на стадии, % норматива (медиана)</th><th class="r">Просрочено</th></tr></thead>
            <tbody>
              {st0.map((x) => (
                <tr>
                  <td><b>{x.label}</b>{x.id === neckId && <span class="dv-bneck">▲ узкое место</span>}</td>
                  <td class="r num">{x.ds.length}</td>
                  <td class="r num">{fmtH(x.med)}</td>
                  <td class="r num">{x.id === 'exec' ? 'по плану работ' : x.id === 'effect' ? 'по типу мероприятия' : x.norms.map(fmtH).join(' · ') || '—'}</td>
                  <td>{x.ratio != null ? <Bullet compact value={x.ratio} max={Math.max(200, x.ratio * 1.1)} norm={[0, 100]} target={100} level={x.id === neckId ? 'alarm' : null} unit="%" digits={0} refText="100 % — норматив" /> : <span class="xs dv-mu">—</span>}</td>
                  <td class="r num">{x.late.length ? <span class="dv-late">{x.late.length}</span> : '0'}</td>
                </tr>
              ))}
              {post.length > 0 && <tr><td class="dv-mu">Отложено</td><td class="r num">{post.length}</td><td colSpan={4} class="xs dv-mu">{post.map((d) => `${d.obj} — ${d.sub}`).join('; ')}</td></tr>}
            </tbody>
          </table>
        </div>
        <Spr><div class="dv-pb xs dv-mu">Нормативы (06b §3.3, уточнить у ЦИО): Новое 2 ч; Причина 24 ч; Решение 24 ч, с согласованием 3 сут; ППД — Причина 7 сут, Решение 14 сут; системные кейсы — Новое 24 ч. Проверка эффекта — по типу мероприятия. Заменяет прежний экран «Эффективность процессов».</div></Spr>
      </section>
      <section class="dv-panel">
        <header><h3>Отклонения по времени на стадии</h3><span class="dv-meta">сначала — ближе всего к нормативу или сверх него</span></header>
        <div class="dv-pb0">
          <table class="tbl">
            <thead><tr><th>Объект</th><th>Стадия</th><th>Владелец</th><th class="r">На стадии</th><th class="r">Норматив</th><th>Срок</th></tr></thead>
            <tbody>{devRows.map(({ d, h, n }) => (
              <tr class={`click ${sel === d.id ? 'sel' : ''}`} onClick={() => onSel(d.id)}>
                <td class="dk-obj"><a href={`#/dev/${d.id}`} onClick={(e) => e.stopPropagation()}>{d.obj}</a></td>
                <td><StageText d={d} short /></td>
                <td>{d.owner}</td>
                <td class="r num">{n != null && h > n && d.stage !== 'effect' ? <span class="dv-late">{fmtH(h)}</span> : fmtH(h)}</td>
                <td class="r num">{d.stage === 'exec' ? 'по плану' : fmtH(n)}</td>
                <td class="nowrap"><Due d={d} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
    </>
  );
}

// ---------- Страница ----------
export function DeviationsPage() {
  const s = st.value, me = role.value;
  const q = route.value.query;
  const gzu = q.gzu ? (String(q.gzu).startsWith('agzu') ? q.gzu : 'agzu' + String(q.gzu).replace(/\D/g, '')) : null;
  const view = ['list', 'map', 'sla'].includes(q.view) ? q.view : 'list';
  const [grp, setGrp] = useState('all');
  const [stg, setStg] = useState(q.stage || 'open');
  const [esc, setEsc] = useState(false);
  const [mine, setMine] = useState(false);
  const thrRole = me === 'kmg' || me === 'dzo';
  const [thr, setThr] = useState(thrRole);
  const [sel, setSel] = useState(q.sel || null);
  const [chk, setChk] = useState({});
  const all = devList(s);
  const base = all.filter((d) => !gzu || onGzu(d, gzu)).filter((d) => !thr || (me === 'kmg' ? aboveKmg(d) : me === 'dzo' ? aboveDzo(d) : true));
  const open = base.filter((d) => d.stage !== 'closed');
  const byGrp = base.filter((d) => grp === 'all' || d.group === grp);
  const filtered = byGrp
    .filter((d) => (stg === 'open' ? d.stage !== 'closed' : d.stage === stg))
    .filter((d) => !esc || d.escalated)
    .filter((d) => !mine || canAct(d, me) || ownerRole(d.owner) === me)
    .sort(byExpected);
  const cnt = (id) => byGrp.filter((d) => d.stage === id).length;
  const cur = all.find((d) => d.id === sel) || (view === 'list' ? filtered[0] : [...open].filter((d) => d.outcome !== 'postponed').sort(byExpected)[0]);
  const ids = Object.keys(chk).filter((k) => chk[k]);
  const checkedRows = all.filter((d) => ids.includes(d.id));
  const clear = () => setChk({});
  const anyFilter = grp !== 'all' || stg !== 'open' || esc || mine || !!gzu;
  const reset = () => { setGrp('all'); setStg('open'); setEsc(false); setMine(false); if (gzu) setView(view); };
  const lossOpen = open.filter((d) => d.kind !== 'data').reduce((a, d) => a + (d.exp || 0), 0);
  const late = open.filter(isLate).length;
  const bulkOk = me !== 'kmg' && me !== 'contractor';
  const modes = (
    <div class="abai-segmented-control abai-segmented-control--default" role="radiogroup" aria-label="Вид">
      {[['list', 'Список'], ['map', 'Карта'], ['sla', 'Сроки по стадиям']].map(([k, l]) => (
        <button type="button" role="radio" aria-checked={view === k} class={`abai-segmented-control__option ${view === k ? 'abai-segmented-control__option--active' : ''}`} onClick={() => setView(k, gzu)}>{l}</button>
      ))}
    </div>
  );
  const filters = (
    <div class="dv-filters">
      <label class="dv-flabel" for="dv-grp">Группа</label>
      <select id="dv-grp" class="abai-input" value={grp} onChange={(e) => setGrp(e.target.value)}>
        {DEV_GROUPS.map((g) => <option value={g.id}>{g.label}</option>)}
      </select>
      <div class="abai-segmented-control abai-segmented-control--default" role="radiogroup" aria-label="Стадия">
        {[['open', `Открытые · ${byGrp.filter((d) => d.stage !== 'closed').length}`], ...OPEN_STAGES.map((x) => [x.id, `${x.id === 'effect' ? 'Проверка' : x.label} · ${cnt(x.id)}`]), ['closed', `Закрытые · ${cnt('closed')}`]].map(([k, l]) => (
          <button type="button" role="radio" aria-checked={stg === k} class={`abai-segmented-control__option ${stg === k ? 'abai-segmented-control__option--active' : ''}`} onClick={() => setStg(k)}>{l}</button>
        ))}
      </div>
      <button type="button" class="dv-chip" aria-pressed={esc} onClick={() => setEsc(!esc)}>Эскалированные · {byGrp.filter((d) => d.escalated && d.stage !== 'closed').length}</button>
      {me !== 'kmg' && <button type="button" class="dv-chip" aria-pressed={mine} onClick={() => setMine(!mine)}>Мои · {byGrp.filter((d) => d.stage !== 'closed' && (canAct(d, me) || ownerRole(d.owner) === me)).length}</button>}
      {gzu && <button type="button" class="dv-chip" aria-pressed="true" onClick={() => setView(view)} title="Отклонения со скважинами на этой ГЗУ · снять фильтр">{gzuName(gzu)} ✕</button>}
      {thrRole && <button type="button" class="dv-chip" aria-pressed={thr} onClick={() => setThr(!thr)} title={me === 'kmg' ? 'Темп от 12,6 т/сут или ожидаемые потери от 50 млн ₸' : 'Темп от 5 т/сут, эскалированные и решения департаментов'}>{me === 'kmg' ? `Выше порога ${fmt(KMG_THRESHOLD, 1)} т/сут` : `Выше порога ${DZO_THRESHOLD} т/сут`}</button>}
      {anyFilter && <button type="button" class="abai-button abai-button--text abai-button--small dv-reset" onClick={reset}>Сбросить фильтры</button>}
    </div>
  );
  const bulk = bulkOk && ids.length > 0 && (
    <div class="dv-bulk" role="toolbar" aria-label="Действия с отмеченными">
      <b>Отмечено: {ids.length}</b>
      <button type="button" class="abai-button abai-button--small" onClick={() => bulkAssign(ids, clear)}>Назначить владельца</button>
      <button type="button" class="abai-button abai-button--small" onClick={() => bulkDue(ids, clear)}>Установить срок</button>
      <button type="button" class="abai-button abai-button--small" disabled={ids.length < 2} title={ids.length < 2 ? 'Отметьте два и более' : undefined} onClick={() => bulkMerge(checkedRows, clear)}>Объединить в одно отклонение</button>
      <button type="button" class="abai-button abai-button--small" onClick={() => bulkAgenda(checkedRows, clear)}>Включить в повестку оперативки</button>
      <button type="button" class="abai-button abai-button--text abai-button--small" onClick={clear}>Снять отметку</button>
      <Spr><span class="xs dv-mu">Массово нельзя: подтверждать причину, выбирать вариант, закрывать — это решения по объекту.</span></Spr>
    </div>
  );
  const emptyText = anyFilter
    ? <div class="abai-empty-state">По выбранным условиям ничего нет<button type="button" class="abai-button abai-button--small" onClick={reset}>Сбросить фильтры</button></div>
    : `Отклонений, требующих решения, нет. Проверка правил на ${DATA_AT}. Последнее закрытое: скв. 1342.`;
  const aside = cur ? <DevPreview v={cur} onClose={sel ? () => setSel(null) : null} /> : (
    <section class="dv-panel"><div class="dv-empty-pv">{view === 'map' ? 'Объект на карте открывает превью отклонения.' : 'Строка открывает превью отклонения.'}<Spr><br />Превью: стадия, 4–6 полей, главное действие стадии и переход в карточку.</Spr></div></section>
  );
  return (
    <Module crumbs={[['Отклонения']]} badge={{ label: `Данные на ${DATA_AT}`, tone: 'neutral' }}
      metrics={[
        { label: 'Открыто', value: String(open.length) },
        { label: 'Ожидаемые потери', value: fmt(lossOpen, 0), unit: 'т', hint: 'до устранения, без отклонений по качеству данных' },
        { label: 'Просрочено', value: String(late), tone: late ? 'bad' : undefined },
      ]}
      toolbarExtra={modes} aside={aside}>
      {view === 'list' && (
        <section class="dv-panel">
          {filters}
          {bulk}
          {typeof emptyText !== 'string' && !filtered.length ? emptyText
            : <DevTable rows={filtered} selected={cur?.id} onSelect={(id) => setSel(id === sel ? null : id)} checked={bulkOk ? chk : null} onCheck={bulkOk ? (id, v) => setChk({ ...chk, [id]: v }) : null} empty={emptyText} />}
        </section>
      )}
      {view === 'map' && <DevMap rows={base.filter((d) => d.stage !== 'closed' && d.outcome !== 'postponed')} sel={cur?.id} onSel={setSel} />}
      {view === 'sla' && <Sla rows={base} sel={cur?.id} onSel={setSel} />}
    </Module>
  );
}
