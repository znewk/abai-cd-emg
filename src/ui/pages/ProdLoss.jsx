// «Добыча · Потери»: потери против норматива по группам (Парето) с раскрытием до категорий и скважин; журнал событий потерь.
import { useState } from 'preact/hooks';
import { route } from '../../router.js';
import { st, mutate, role, toast } from '../../state.js';
import { LOSS_GROUPS, LOSS_CATS, CAT, EVENTS, WELLS, WS, BAL, REPORT_DAY, mln } from '../../data/asset.js';
import { WELL } from '../../data/field.js';
import { fmt } from '../viz.jsx';
import { Tabs, Spr } from '../kit.jsx';
import { openAction } from '../dev/ActionDrawer.jsx';
import { ParetoNorm } from './ProdViz.jsx';
import { prodGo, WellList, EmptyFiltered } from './ProdCommon.jsx';

export const CAT_DEV = { wait: 'd-queue', energy: 'd-f12', rupt: 'd-rupt', gno: 'd-gno', pzp: 'd-pzp', sbor: 'd-gzu7' };
const catWells = (id) => WELLS.filter((x) => x.cat === id);

export function lossAside(f) {
  const id = route.value.query.cat;
  const c = CAT[id];
  if (!c) return null;
  const all = catWells(id), ws = all.filter(f.match);
  const dev = CAT_DEV[id];
  return (
    <WellList title={c.label} sub={`${all.length} скв. · потери ${fmt(c.t, 1)} т за ${REPORT_DAY}${f.active ? ` · по фильтру ${ws.length}` : ''}`} wells={ws}
      onClose={() => prodGo({ cat: null })} sameCat sameDev={dev}
      extra={dev && <p class="pv-aside__dev">Входит в отклонение: <a href={`#/dev/${dev}`}>{dev === 'd-gno' ? 'Режим ГНО' : dev === 'd-pzp' ? 'Режим ПЗП' : dev === 'd-queue' ? 'Очередь ремонтов' : dev === 'd-f12' ? 'Фидер 12' : dev === 'd-rupt' ? 'Порыв ГЗУ-12' : 'Коллектор ГЗУ-7 → СП-2'} ›</a></p>} />
  );
}

function Pareto() {
  const q = route.value.query;
  const rows = [...LOSS_GROUPS].sort((a, b) => b.over - a.over).map((g) => ({
    id: g.id, label: g.label, t: g.t, norm: g.norm, money: mln(Math.max(0, g.over)), hint: `Владелец: ${g.owner}`,
    sub: LOSS_CATS.filter((c) => c.group === g.id).sort((a, b) => b.t - a.t).map((c) => ({ id: c.id, label: c.label, t: c.t, n: catWells(c.id).length || c.n, dev: CAT_DEV[c.id] })),
  }));
  const open = q.g === undefined ? 'regime' : q.g || null;
  return (
    <section class="card">
      <div class="bd">
        <ParetoNorm title={`Потери к потенциалу против норматива плана, т за ${REPORT_DAY}`}
          meta={`всего ${fmt(BAL.loss)} т · норматив ${fmt(BAL.normLoss)} т · сверх ${fmt(BAL.overNorm)} т · ₸ только для сверх норматива`}
          rows={rows} open={open} onOpen={(id) => prodGo({ g: id || '' })} selected={q.cat} onSelect={(id) => prodGo({ cat: id })} />
        <Spr><p class="xs mu pv-note">Норматив — нормативные потери плана (ПРС по МРП, КРС и ГТМ по программе, ГДИС и ППР, плановые отключения), 127 т = 2 648 − 2 521. Цена 99 000 ₸/т — параметр. Демонстрационные данные.</p></Spr>
      </div>
    </section>
  );
}

const STATUS = [['all', 'Все'], ['Открыто', 'Открыто'], ['Устранение', 'Устранение'], ['Закрыто', 'Закрыто']];

function confirmCode(e) {
  openAction({
    title: 'Подтвердить код потерь',
    sub: `${e.title} · ${CAT[e.cat]?.label} · ${fmt(e.loss, 1)} т за ${REPORT_DAY}`,
    fields: [
      { id: 'cause', label: 'Причина (код уровня 3)', type: 'select', value: e.cause, options: [[e.cause, e.cause], ['отказ ГНО', 'отказ ГНО'], ['внешняя причина: электроснабжение', 'внешняя причина: электроснабжение'], ['ошибка персонала', 'ошибка персонала']] },
      { id: 'note', label: 'Комментарий', type: 'textarea', value: '' },
    ],
    submit: 'Подтвердить код',
    onSubmit: (v) => {
      mutate((s) => { s.lossEv = s.lossEv || {}; s.lossEv[e.id] = { ...(s.lossEv[e.id] || {}), code: 'подтверждён ЦДНГ', cause: v.cause, note: v.note }; });
      toast({ role: role.value, title: 'Код подтверждён', text: `${e.title}: ${v.cause}` });
    },
  });
}
function requestCode(e) {
  mutate((s) => { s.lossEv = s.lossEv || {}; s.lossEv[e.id] = { ...(s.lossEv[e.id] || {}), req: true }; });
  toast({ role: role.value, title: 'Запрос направлен ЦДНГ', text: `Подтвердить код потерь: ${e.title}`, actionLabel: 'Отменить', action: () => mutate((s) => { if (s.lossEv?.[e.id]) s.lossEv[e.id].req = false; }) });
}

function Wells({ ids }) {
  const max = 8;
  const nums = ids.map((id) => WELL[id]?.num).filter(Boolean);
  return (
    <div class="pv-ev-wells">
      {nums.slice(0, max).map((n, i) => <>{i > 0 && ', '}<a href={`#/well/${n}`}>{n}</a></>)}
      {nums.length > max && <span class="mu"> и ещё {nums.length - max}</span>}
    </div>
  );
}

function Journal({ f }) {
  const q = route.value.query;
  const [stf, setStf] = useState('all');
  const ov = st.value.lossEv || {};
  const fset = new Set(f.wells.map((x) => x.id));
  let list = EVENTS.map((e) => ({ ...e, ...(ov[e.id] || {}) }));
  if (f.active) list = list.filter((e) => e.wells.some((w) => fset.has(w)));
  if (q.cat) list = list.filter((e) => e.cat === q.cat);
  const counts = Object.fromEntries(STATUS.map(([k]) => [k, k === 'all' ? list.length : list.filter((e) => e.status === k).length]));
  if (stf !== 'all') list = list.filter((e) => e.status === stf);
  list.sort((a, b) => b.loss - a.loss);
  const r = role.value;
  const roots = EVENTS.filter((e) => e.root).length;
  return (
    <section class="card pad0">
      <div class="hd">
        <div class="grow">
          <h3>События потерь за {REPORT_DAY}</h3>
          <div class="sub pv-sub">{EVENTS.length} записей · корневые события ({roots}) — одной строкой с перечнем скважин{q.cat ? ` · категория: ${CAT[q.cat]?.label}` : ''}</div>
        </div>
        {q.cat && <button type="button" class="abai-button abai-button--small" onClick={() => prodGo({ cat: null })}>Все категории</button>}
        <Tabs items={STATUS.map(([k, l]) => [k, `${l} · ${counts[k]}`])} value={stf} onChange={setStf} />
      </div>
      <div class="bd">
        {!list.length ? (f.active ? <EmptyFiltered /> : <div class="abai-empty-state pv-empty">Событий со статусом «{stf}» за {REPORT_DAY} нет</div>) : (
          <table class="tbl pv-ev">
            <thead><tr><th>Событие</th><th>Категория · причина</th><th>Начало</th><th class="r" title="Темп потерь сейчас">Темп, т/сут</th><th class="r" title={`Потери за сутки ${REPORT_DAY}`}>Потери, т</th><th>Статус</th><th>Код</th><th>Отклонение</th></tr></thead>
            <tbody>
              {list.map((e) => {
                const single = e.wells.length === 1 && !e.root;
                const num = single ? WELL[e.wells[0]]?.num : null;
                const pending = e.code === 'ожидает подтверждения ЦДНГ';
                return (
                  <tr>
                    <td class="pv-ev-t">
                      {single ? <a href={`#/well/${num}`}><b>скв. {num}</b></a> : <b>{e.title}</b>}
                      {e.ooc && <span class="dk-tag">ООС</span>}
                      {e.repeat && <span class="dk-tag" title="Повторное событие за 30 сут">{e.repeat}-е за 30 сут</span>}
                      {!single && <Wells ids={e.wells} />}
                    </td>
                    <td class="pv-ev-c"><div>{CAT[e.cat]?.label}</div>{e.cause && <div class="xs mu">{e.cause}</div>}</td>
                    <td class="nowrap">{e.since || (single && WS[e.wells[0]]?.since) || '—'}{e.until ? `–${e.until}` : ''}</td>
                    <td class="r num">{e.status === 'Закрыто' && !e.rate ? '0' : fmt(e.rate, 1)}</td>
                    <td class="r num">{fmt(e.loss, 1)}</td>
                    <td class="nowrap">{e.status}{e.planned && <div class="xs mu">плановое</div>}</td>
                    <td class="pv-ev-code">
                      <div class={pending ? 'pv-pending' : ''}>{pending && <i class="st-mark st-mark--attn" />} {e.code}</div>
                      {pending && (r === 'ngdu'
                        ? <button type="button" class="abai-button abai-button--small abai-button--primary" onClick={() => confirmCode(e)}>Подтвердить код</button>
                        : e.req ? <div class="xs mu">запрошено у ЦДНГ</div>
                          : r !== 'kmg' && <button type="button" class="abai-button abai-button--small" onClick={() => requestCode(e)}>Запросить подтверждение</button>)}
                      {e.note && <div class="xs mu">{e.note}</div>}
                    </td>
                    <td class="xs">{e.dev ? <a href={`#/dev/${e.dev}`}>Открыть ›</a> : <span class="mu">—</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

export function ProdLoss({ f }) {
  return (
    <>
      <Pareto />
      <Journal f={f} />
    </>
  );
}
