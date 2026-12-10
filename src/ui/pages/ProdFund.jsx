// «Добыча · Фонд»: эксплуатационный = действующий (в работе + простой) + ремонт; движение за сутки; КИФ, КЭ;
// периодический и нерентабельный фонд; бездействующий по реестру — возможность, не потеря.
import { route } from '../../router.js';
import { WELLS, FUND, REPORT_DAY } from '../../data/asset.js';
import { fmt } from '../viz.jsx';
import { Spr } from '../kit.jsx';
import { prodGo, WellList, spName, gzuName } from './ProdCommon.jsx';

const ACT = (x) => ['work', 'warn', 'alarm', 'stop'].includes(x.st);
// КИФ = действующий / эксплуатационный (06a §2.13): действующий = в работе + простой
export const kifFund = () => { const active = WELLS.filter(ACT).length; return { active, kif: active / FUND.prod }; };

const UNPLAN = 'Внеплановые внутренние', PLAN = 'Плановые внутренние', NOLOSS = 'Не в потерях';
const ROWS = [
  { id: 'all', lvl: 0, label: 'Эксплуатационный фонд', test: () => true },
  { id: 'active', lvl: 1, label: 'Действующий', test: ACT },
  { id: 'work', lvl: 2, label: 'Дают продукцию (в работе)', test: (x) => ['work', 'warn', 'alarm'].includes(x.st) },
  { id: 'below', lvl: 3, label: 'в т. ч. ниже техрежима', test: (x) => x.st === 'warn' || x.st === 'alarm', code: UNPLAN, note: 'режим ГНО и ПЗП' },
  { id: 'stop', lvl: 2, label: 'Простой', test: (x) => x.st === 'stop' },
  { id: 'wait', lvl: 3, label: 'Ожидание ремонта', test: (x) => x.cat === 'wait' || x.num === '2263', code: UNPLAN, note: 'бригада — 4, установка ГНО — 1', link: ['/repairs?view=queue', 'Очередь ремонтов'] },
  { id: 'avar', lvl: 3, label: 'Аварийные остановы по защитам', test: (x) => x.cat === 'avar', code: UNPLAN },
  { id: 'rupt', lvl: 3, label: 'Порыв выкидной линии, ГЗУ-12', test: (x) => x.cat === 'rupt', code: UNPLAN, link: ['/dev/d-rupt', 'Отклонение'] },
  { id: 'gdis', lvl: 3, label: 'Исследования (ГДИС)', test: (x) => x.cat === 'gdis', code: PLAN },
  { id: 'periodic', lvl: 3, label: 'Периодическая эксплуатация', test: (x) => x.cat === 'periodic', code: NOLOSS, note: 'режим накопления по техрежиму' },
  { id: 'unprof', lvl: 3, label: 'Остановлены как нерентабельные', test: (x) => x.cat === 'unprof', code: NOLOSS, note: 'ждут решения: РИР, перевод, ликвидация', link: ['/planning?view=gtm', 'В реестр возможностей'] },
  { id: 'repair', lvl: 1, label: 'В ремонте', test: (x) => x.st === 'repair' },
  { id: 'prs', lvl: 2, label: 'ПРС: бригада на скважине', test: (x) => x.cat === 'prs', code: UNPLAN, link: ['/repairs', 'График бригад'] },
  { id: 'krs', lvl: 2, label: 'КРС и ГТМ по программе', test: (x) => x.cat === 'krs', code: PLAN },
];

// В asset.js: движение фонда за сутки 09.12 (начало суток → конец суток), скв.
export const FUND_MOVE = {
  start: { work: 344, stop: 14, repair: 14 },
  moves: [
    { from: 'В работе', to: 'Простой', n: 8, why: 'порыв выкидной линии ГЗУ-12 — 3; аварийные остановы — 4; скв. 2263 не запустилась после отключения фидера 12 — 1', d: { work: -8, stop: 8 } },
    { from: 'Ремонт', to: 'В работе', n: 2, why: 'завершён ПРС 18:00, вывод на режим', d: { repair: -2, work: 2 } },
    { from: 'Простой', to: 'Ремонт', n: 2, why: 'бригады ПРС приняли скважины из очереди ремонтов', d: { stop: -2, repair: 2 } },
    { from: 'В работе', to: 'В работе', n: 6, why: 'остановлены отключением фидера 12 в 14:20, запущены в 20:50 — состояние не изменилось', d: {} },
  ],
};

export function fundAside(f) {
  const id = route.value.query.fs;
  const r = ROWS.find((x) => x.id === id);
  if (!r || id === 'all' || id === 'active') return null;
  const ws = WELLS.filter((x) => r.test(x) && f.inPlace(x));
  return <WellList title={r.label} sub={`${ws.length} скв.${r.code ? ' · ' + r.code.toLowerCase() : ''}${r.note ? ' · ' + r.note : ''}`} wells={ws} onClose={() => prodGo({ fs: null })} sameCat={!['work', 'below', 'stop', 'repair'].includes(r.id)} />;
}

function States({ f }) {
  const sel = route.value.query.fs;
  const place = f.gzu ? gzuName(f.gzu) : f.sp ? spName(f.sp) : null;
  return (
    <section class="card pad0">
      <div class="hd">
        <div class="grow"><h3>Фонд добывающих скважин на 08:00 10.12</h3><div class="sub pv-sub">эксплуатационный = действующий (в работе + простой) + ремонт{place ? ` · ${place}` : ''} · код уровня 1 — классификатор потерь</div></div>
      </div>
      <div class="bd">
        <table class="tbl pv-fund">
          <thead><tr><th>Состояние</th><th class="r">Скв.</th><th class="r">Потенциал, т/сут</th><th class="r">Потери, т за {REPORT_DAY}</th><th>Код уровня 1</th><th>Переход</th></tr></thead>
          <tbody>
            {ROWS.map((r) => {
              const ws = WELLS.filter((x) => r.test(x) && f.inPlace(x));
              const pot = ws.reduce((a, x) => a + x.pot, 0), loss = ws.reduce((a, x) => a + x.loss, 0);
              const click = r.lvl > 0 && r.id !== 'active';
              return (
                <tr class={`pv-l${r.lvl} ${click ? 'click' : ''} ${sel === r.id ? 'sel' : ''}`} onClick={() => click && prodGo({ fs: sel === r.id ? null : r.id })}>
                  <td style={{ paddingLeft: 10 + r.lvl * 18 }}>{r.lvl < 2 ? <b>{r.label}</b> : r.label}{r.note && <div class="xs mu">{r.note}</div>}</td>
                  <td class="r num">{r.lvl < 2 ? <b>{ws.length}</b> : ws.length}</td>
                  <td class="r num">{r.code === NOLOSS ? <span class="mu">0</span> : fmt(pot, 1)}</td>
                  <td class="r num">{r.code === NOLOSS ? <span class="mu">—</span> : loss > 0.05 ? fmt(loss, 1) : '—'}</td>
                  <td class={r.code === NOLOSS ? 'mu' : ''}>{r.code || ''}</td>
                  <td onClick={(e) => e.stopPropagation()}>{r.link && <a href={'#' + r.link[0]}>{r.link[1]} ›</a>}</td>
                </tr>
              );
            })}
            <tr class="pv-l0 pv-idle">
              <td style={{ paddingLeft: 10 }}><b>Бездействующий фонд (по реестру)</b><div class="xs mu">вне эксплуатационного; потенциал не входит в потери</div></td>
              <td class="r num"><b>{FUND.idleRegistry}</b></td><td class="r mu">—</td><td class="r mu">—</td><td>Возможность</td>
              <td><a href="#/planning?view=gtm">Вывод из бездействия ›</a></td>
            </tr>
          </tbody>
        </table>
        <Spr><p class="xs mu pv-note">Потенциал неработающих скважин — по техрежиму до остановки. Периодические (режим по техрежиму) и нерентабельные (экономически обоснованный потенциал равен нулю) в потерях не участвуют. Демонстрационные данные.</p></Spr>
      </div>
    </section>
  );
}

function Movement() {
  const s = FUND_MOVE.start, end = { ...s };
  for (const m of FUND_MOVE.moves) for (const [k, v] of Object.entries(m.d)) end[k] += v;
  return (
    <section class="card pad0">
      <div class="hd"><div class="grow"><h3>Движение фонда за {REPORT_DAY}</h3><div class="sub pv-sub">начало суток → конец суток, скв.</div></div></div>
      <div class="bd">
        <table class="tbl pv-move">
          <thead><tr><th /><th class="r">В работе</th><th class="r">Простой</th><th class="r">Ремонт</th></tr></thead>
          <tbody>
            <tr><td>На 00:00 {REPORT_DAY}</td><td class="r num">{s.work}</td><td class="r num">{s.stop}</td><td class="r num">{s.repair}</td></tr>
            {FUND_MOVE.moves.map((m) => (
              <tr>
                <td><b>{m.from} → {m.to}: {m.n}</b><div class="xs mu">{m.why}</div></td>
                {['work', 'stop', 'repair'].map((k) => <td class="r num">{m.d[k] ? (m.d[k] > 0 ? '+' : '−') + Math.abs(m.d[k]) : <span class="mu">0</span>}</td>)}
              </tr>
            ))}
            <tr class="pv-grp"><td>На 24:00 {REPORT_DAY}</td><td class="r num">{end.work}</td><td class="r num">{end.stop}</td><td class="r num">{end.repair}</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

function OutOfLoss() {
  const per = WELLS.filter((x) => x.cat === 'periodic'), un = WELLS.filter((x) => x.cat === 'unprof');
  return (
    <section class="card">
      <div class="hd"><div class="grow"><h3>Фонд вне потерь</h3><div class="sub pv-sub">периодический и нерентабельный фонд — режим и решение, а не потеря</div></div></div>
      <div class="bd pv-ool">
        <div>
          <h4 class="pv-h4">Периодическая эксплуатация · {per.length} скв.</h4>
          <ul class="pv-list">{per.map((x) => <li><a href={`#/well/${x.num}`}>скв. {x.num}</a><span class="mu">{gzuName(x.gzu)} · режим накопления по техрежиму</span></li>)}</ul>
        </div>
        <div>
          <h4 class="pv-h4">Нерентабельные · {un.length} скв.</h4>
          <ul class="pv-list">{un.map((x) => <li><a href={`#/well/${x.num}`}>скв. {x.num}</a><span class="mu">{x.note}</span></li>)}</ul>
          <a class="abai-button abai-button--small" href="#/planning?view=gtm">В реестр возможностей ›</a>
        </div>
        <div>
          <h4 class="pv-h4">Бездействующий фонд · {FUND.idleRegistry} скв.</h4>
          <p class="xs mu">По реестру фонда; не входит в эксплуатационный. Кандидаты на вывод из бездействия оцениваются в программе ГТМ.</p>
          <a class="abai-button abai-button--small" href="#/planning?view=gtm">Программа ГТМ ›</a>
        </div>
      </div>
    </section>
  );
}

export function ProdFund({ f }) {
  return (
    <>
      <States f={f} />
      <div class="pv-grid2">
        <Movement />
        <OutOfLoss />
      </div>
    </>
  );
}
