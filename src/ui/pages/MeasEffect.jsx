// «Проверка эффекта»: скв. 1342 (решение 18.11 по ПГНО, ожидали +2,0, факт +1,7 за 21 сут, 85 %) и реестр проверок за 30 сут.
// Восстановление после ПРС эффектом ГТМ не считается — у таких строк тип «Восстановление после ПРС» и нет сравнения с ожидаемым.
import { st, role, toast } from '../../state.js';
import { go, href, route } from '../../router.js';
import { TrendChart, Bullet, StatusMark, fmt, fmtSigned } from '../viz.jsx';
import { Tabs, Spr } from '../kit.jsx';
import { openAction } from '../dev/ActionDrawer.jsx';
import { devAct, devView } from '../dev/devkit.jsx';
import { E1342, HIST_SIG, MTYPE, successLevel, successWord } from './MeasModel.jsx';

const canDecide = (r) => r === 'cio' || r === 'dzo';

function Hero() {
  const s = st.value;
  const r = role.value;
  const d = devView(s, 'd-1342');
  const closed = d.stage === 'closed';
  const pct = E1342.pct;
  const lvl = successLevel(pct);
  const confirm = () => {
    devAct('d-1342', { stage: 'closed', sub: `эффект подтверждён ${fmt(pct)} %` }, `Эффект подтверждён: ${fmtSigned(E1342.eff.fact, 1)} т/сут к базовой кривой за ${E1342.eff.days} сут (${fmt(pct)} % ожидаемого)`);
    toast({ role: r, title: 'Эффект подтверждён: скв. 1342', text: `${fmtSigned(E1342.eff.fact, 1)} т/сут · ${fmt(pct)} % ожидаемого · запись в журнале решений; фактический эффект передан в статистику ПГНО` });
  };
  const extend = () => openAction({
    title: 'Продлить проверку эффекта · скв. 1342',
    sub: `Факт ${fmtSigned(E1342.eff.fact, 1)} т/сут при ожидаемом ${fmtSigned(E1342.eff.expected, 1)} т/сут за ${E1342.eff.days} сут`,
    fields: [
      { id: 'date', label: 'Продлить до', type: 'text', value: '17.12', required: true },
      { id: 'why', label: 'Основание', type: 'textarea', value: '', required: true },
    ],
    submit: 'Продлить проверку',
    onSubmit: (v) => {
      devAct('d-1342', { sub: `проверка продлена до ${v.date}`, due: v.date }, `Проверка эффекта продлена до ${v.date}: ${v.why}`);
      toast({ role: r, title: `Проверка эффекта продлена до ${v.date}`, text: 'скв. 1342', ms: 6000 });
    },
  });
  const rows = E1342.rows;
  return (
    <section class="card rep-card">
      <header class="rep-card__hd">
        <div class="grow">
          <h3>Проверка эффекта · <a class="rep-well" href={href('/well/1342')}>скв. 1342</a> · оптимизация УЭЦН</h3>
          <div class="rep-card__sub">Отклонение <a href={href('/dev/d-1342')}>{d.obj}</a> · {closed ? 'Закрыто' : 'Проверка эффекта'} · {d.sub}</div>
        </div>
      </header>
      <div class="meas-hero">
        <div class="meas-facts">
          <div class="meas-fact"><span>Решение</span><b>18.11 · смена УЭЦН на больший типоразмер</b><span class="mu xs">ЦИО ЭМГ · тип: оптимизация ГНО (ГТМ) · проверка за 21 сут, далее 3 мес</span></div>
          <div class="meas-fact"><span>Основание</span><span class="rep-model" style={{ marginTop: 0 }}>{E1342.model}</span></div>
          <div class="meas-fact">
            <span>Прирост к базовой кривой, т/сут · 19.11–09.12</span>
            <Bullet value={E1342.eff.fact} max={2.5} target={E1342.eff.expected} level={lvl} unit="т/сут" digits={1} refText={`ожидалось ${fmtSigned(E1342.eff.expected, 1)} т/сут · факт ${fmt(pct)} % ожидаемого`} />
          </div>
          <div class={`meas-res ${lvl ? 'meas-res--' + lvl : ''}`}><StatusMark level={lvl} />{fmt(pct)} % ожидаемого · {successWord(pct)}</div>
          {!closed && canDecide(r) && (
            <div class="meas-acts">
              <button type="button" class="abai-button abai-button--primary" onClick={confirm}>Подтвердить эффект</button>
              <button type="button" class="abai-button" onClick={extend}>Продлить проверку до…</button>
            </div>
          )}
          {!closed && !canDecide(r) && <span class="rep-ro">Решение принимает ЦИО ЭМГ</span>}
          {closed && <div class="meas-fact"><span>Итог</span><b>Эффект подтверждён · {fmtSigned(E1342.eff.fact, 1)} т/сут</b><span class="mu xs">запись в журнале решений · фактический эффект учтён в статистике ПГНО</span></div>}
        </div>
        <TrendChart title="Дебит нефти скв. 1342, т/сут" meta="базовая кривая: экспоненциальное падение по истории 01.08–17.11 · версия 18.11" unit="т/сут" digits={1} height={190}
          series={[
            { id: 'fact', name: 'Факт', role: 'fact', color: 'var(--abai-ui-text-1)', data: rows.map((p) => ({ x: p.x, y: p.fact })) },
            { id: 'base', name: 'Базовая кривая (падение по истории)', role: 'potential', data: rows.map((p) => ({ x: p.x, y: p.base })) },
            { id: 'exp', name: 'Ожидаемый дебит по расчёту ПГНО', role: 'forecast', slot: 1, data: rows.map((p) => ({ x: p.x, y: p.exp })) },
          ]}
          events={[{ i: E1342.iDec, label: '18.11 смена УЭЦН, ремонт' }]} />
      </div>
    </section>
  );
}

const fmtExp = (h) => (MTYPE[h.type].restore ? '—' : fmtSigned(h.exp, 1));
export function EffectView() {
  const q = route.value.query;
  const f = ['todo', 'done', 'all'].includes(q.f) ? q.f : 'all';
  const all = HIST_SIG.filter((h) => h.executed).sort((a, b) => (a.confirmed - b.confirmed) || (a.confirmed ? b.checkDay - a.checkDay : a.checkDay - b.checkDay));
  const rows = all.filter((h) => (f === 'all' ? true : f === 'done' ? h.confirmed : !h.confirmed));
  return (
    <>
      <Hero />
      <section class="card rep-card">
        <header class="rep-card__hd">
          <div class="grow">
            <h3>Проверка эффекта мероприятий · 10.11–09.12</h3>
            <div class="rep-card__sub">сроки проверки: режим 3–7 сут · ПРС — запуск и ВНР · ГТМ 3, 6, 12 мес · ППД 30, 90, 180 сут · восстановление после ПРС в эффект ГТМ не входит</div>
          </div>
          <Tabs items={[['all', 'Все'], ['todo', 'К проверке'], ['done', 'Подтверждено']]} value={f} onChange={(v) => go(`/measures?view=effect&f=${v}`)} />
        </header>
        <div class="rep-tbl-wrap">
          <table class="tbl meas-tbl">
            <thead><tr><th>Объект</th><th>Мероприятие</th><th>Тип и срок проверки</th><th>Решение</th><th>Проверка</th><th class="r">Ожидалось, т/сут</th><th class="r">Факт, т/сут</th><th style={{ width: 170 }}>Факт против ожидаемого</th><th>Итог</th></tr></thead>
            <tbody>
              {rows.map((h) => {
                const T = MTYPE[h.type];
                const pct = h.confirmed && !T.restore ? (h.eff / h.exp) * 100 : null;
                const lvl = pct != null ? successLevel(pct) : null;
                return (
                  <tr class="click" onClick={() => go(h.to)}>
                    <td class="b"><a class="rep-well" href={href(h.to)} onClick={(e) => e.stopPropagation()}>{h.obj}</a></td>
                    <td>{h.what}</td>
                    <td><div>{T.label}</div><div class="meas-type">{T.check}</div></td>
                    <td class="nowrap">{h.decidedAt}</td>
                    <td class="nowrap">{h.checkAt}</td>
                    <td class="r num">{fmtExp(h)}</td>
                    <td class="r num">{h.confirmed ? (T.restore ? <span class="meas-restore">восст. {fmt(h.eff, 1)}</span> : fmtSigned(h.eff, 1)) : 'не оценено'}</td>
                    <td>{pct != null ? <Bullet value={pct} max={140} target={100} level={lvl} unit="%" compact refText={`${fmt(pct)} % ожидаемого`} /> : <span class="meas-type">{T.restore ? 'не сравнивается' : '—'}</span>}</td>
                    <td class="nowrap">
                      {T.restore ? <span class="meas-restore">{h.confirmed ? 'восстановление · не эффект ГТМ' : `запуск и ВНР до ${h.checkAt}`}</span>
                        : h.confirmed ? <span class={`meas-res ${lvl ? 'meas-res--' + lvl : 'meas-ok'}`}><StatusMark level={lvl} />{fmt(pct)} % · {successWord(pct)}</span>
                          : <span>проверка {h.checkAt}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Spr><p class="rep-spr" style={{ padding: '0 14px 10px' }}>Справка: эффект считается к базовой кривой скважины (падение по истории за 3–6 мес до мероприятия); версия базы фиксируется на дату решения и не правится задним числом. Эффект ППД — по ячейке против базового падения ячейки. Данные демонстрационные.</p></Spr>
      </section>
    </>
  );
}
