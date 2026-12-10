// Общие элементы экрана «Добыча»: фильтры сайдбара (СП → ГЗУ, состояние), список скважин для правой карточки.
import { route, go } from '../../router.js';
import { st } from '../../state.js';
import { WELLS, CAT, STATE_LABEL, devOfWell } from '../../data/asset.js';
import { GEO, NODE } from '../../data/field.js';
import { fmt } from '../viz.jsx';
import { openDevs } from '../dev/devkit.jsx';

// Состояния для фильтра (фасеты сайдбара)
export const STATE_FACETS = [
  { id: 'work', label: 'В работе', test: (x) => x.st === 'work' || x.st === 'warn' || x.st === 'alarm' },
  { id: 'below', label: 'в т. ч. ниже техрежима', test: (x) => x.st === 'warn' || x.st === 'alarm', sub: true },
  { id: 'repair', label: 'В ремонте', test: (x) => x.st === 'repair' },
  { id: 'stop', label: 'Простой', test: (x) => x.st === 'stop' },
];
export const SPS = GEO.sp.map((s) => ({ ...s, gzu: GEO.agzu.filter((a) => a.sp === s.id) }));
export const gzuName = (id) => NODE[id]?.name || '—';
export const spName = (id) => NODE[id]?.name || '—';

// Текущий фильтр из адреса: sp, gzu, st
export function prodFilter() {
  const q = route.value.query;
  const sp = q.sp || null, gzu = q.gzu || null, state = q.st || null;
  const fs = STATE_FACETS.find((x) => x.id === state);
  const inPlace = (x) => (gzu ? x.gzu === gzu : sp ? x.sp === sp : true);
  const inState = (x) => (fs ? fs.test(x) : true);
  const match = (x) => inPlace(x) && inState(x);
  return { sp, gzu, state, inPlace, inState, match, active: !!(sp || gzu || state), wells: WELLS.filter(match) };
}

export function prodGo(patch) {
  const q = { ...route.value.query, ...patch };
  for (const k of Object.keys(q)) if (q[k] == null || q[k] === '') delete q[k];
  const s = new URLSearchParams(q).toString();
  go('/prod' + (s ? '?' + s : ''));
}
export const resetFilters = () => prodGo({ sp: null, gzu: null, st: null });

// Открытые отклонения по набору скважин (без системных и факторов потенциала)
export function devsOfWells(ids) {
  const set = new Set(ids);
  return openDevs(st.value).filter((d) => d.kind !== 'system' && d.kind !== 'pot' && (d.wells || []).some((w) => set.has(w)));
}

const stateText = (x) => (x.st === 'alarm' ? 'ниже техрежима' : STATE_LABEL[x.st] || x.st);
const catText = (x) => (x.cat === 'none' ? '—' : x.cat === 'periodic' ? 'периодическая эксплуатация' : x.cat === 'unprof' ? 'нерентабельная' : CAT[x.cat]?.label || x.cat);

// Список скважин для правой карточки (превью): номер → /well/<номер>, отклонение → /dev/<id>
export function WellList({ title, sub, wells, onClose, extra, sameCat, sameDev }) {
  const rows = [...wells].sort((a, b) => b.loss - a.loss || b.pot - a.pot);
  return (
    <section class="card pv-aside">
      <div class="hd">
        <div class="grow"><h3>{title}</h3>{sub && <div class="sub pv-sub">{sub}</div>}</div>
        {onClose && <button type="button" class="abai-button abai-button--small abai-button--icon-only" onClick={onClose} aria-label="Закрыть">✕</button>}
      </div>
      <div class="bd pv-aside__bd">
        {extra}
        {rows.length ? (
          <table class="tbl pv-wl">
            <thead><tr><th>Скв.</th><th>Состояние · причина</th><th class="r">Потенц., т/сут</th><th class="r">Потери, т</th></tr></thead>
            <tbody>
              {rows.map((x) => {
                const d = devOfWell(x.id);
                return (
                  <tr>
                    <td class="nowrap"><a href={`#/well/${x.num}`}>{x.num}</a></td>
                    <td>
                      <div>{stateText(x)}{x.since ? ` · с ${x.since.replace('09.12 ', '')}` : ''}</div>
                      {(x.note || !sameCat) && <div class="xs mu">{x.note || catText(x)}</div>}
                      {d && d.id !== sameDev && <a class="xs" href={`#/dev/${d.id}`}>{d.obj} ›</a>}
                    </td>
                    <td class="r num">{fmt(x.pot, 1)}</td>
                    <td class="r num">{x.loss > 0 ? fmt(x.loss, 1) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : <div class="abai-empty-state pv-empty">По выбранным условиям скважин нет <button type="button" class="abai-button abai-button--small" onClick={resetFilters}>Сбросить фильтры</button></div>}
      </div>
    </section>
  );
}

export function EmptyFiltered() {
  return <div class="abai-empty-state pv-empty">По выбранным условиям ничего нет <button type="button" class="abai-button abai-button--small" onClick={resetFilters}>Сбросить фильтры</button></div>;
}
