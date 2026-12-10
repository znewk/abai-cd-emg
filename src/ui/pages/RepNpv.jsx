// Простои бригад (НПВ) и качество ремонтов. Нейтральная палитра; цвет — только у бригады с НПВ выше нормы
// и у подрядчика с показателем качества вне нормы (всегда со словом и формой).
import { useRef, useState } from 'preact/hooks';
import { st, mutate, role, toast } from '../../state.js';
import { href } from '../../router.js';
import { ChartFrame, VizTip, useWidth, fmt, withUnit, Bullet, StatusMark } from '../viz.jsx';
import { openAction } from '../dev/ActionDrawer.jsx';
import { NPV, NPV_CODES, NPV_CODE, NPV_NORM, NPV_HOURS, QUALITY, Q_NORM, REPEATS } from './RepModel.jsx';

const SEG = [
  { k: 'prod', name: 'Производительное время', fill: 'var(--abai-viz-context)' },
  { k: 'move', name: 'Переезды', fill: 'var(--abai-ui-bg-6)' },
  { k: 'idle', name: 'Резерв без заявки', fill: 'url(#npv-idle)' },
  { k: 'npvC', name: 'НПВ подрядчика', fill: 'var(--abai-ui-text-2)', npv: true },
  { k: 'npvZ', name: 'НПВ заказчика', fill: 'url(#npv-z)', npv: true },
];
const mlnT = (h, rate) => (h * rate) / 1e6;

function TimeBalance({ rows, contractor }) {
  const box = useRef(null), W = useWidth(box);
  const [hov, setHov] = useState(null);
  const LW = 150, VW = 176, RH = 32;
  const X = (h) => LW + (h / NPV_HOURS) * Math.max(10, W - LW - VW);
  const present = SEG.filter((g) => rows.some((r) => r[g.k] > 0));
  const legend = (
    <div class="viz-legend">
      {present.map((g) => <span class="viz-legend__item" style={{ cursor: 'default' }}><i class={g.k === 'idle' ? 'rep-sw-idle' : g.k === 'npvZ' ? 'rep-sw-npvz' : ''} style={{ width: 12, height: 10, borderRadius: 2, display: 'inline-block', background: g.fill.startsWith('url') ? undefined : g.fill }} />{g.name}</span>)}
      {rows.some((r) => r.over) && <span class="viz-legend__item" style={{ cursor: 'default' }}><StatusMark level="dev" />НПВ выше нормы {fmt(NPV_NORM * 100)} %</span>}
    </div>
  );
  const table = { head: ['Бригада', 'Подрядчик', 'Производительное, ч', 'Переезды, ч', 'Резерв, ч', 'НПВ подрядчика, ч', 'НПВ заказчика, ч', 'НПВ, %'], rows: rows.map((r) => [r.crew, r.org, fmt(r.prod), fmt(r.move), fmt(r.idle), fmt(r.npvC), fmt(r.npvZ), fmt(r.share * 100, 1)]) };
  return (
    <ChartFrame title="Баланс времени бригад · 01–09.12, ч" meta={`календарное время ${NPV_HOURS} ч на бригаду · норма НПВ не более ${fmt(NPV_NORM * 100)} %`} legend={legend} table={table}>
      <div ref={box} style={{ position: 'relative', height: rows.length * RH + 20 }} onMouseLeave={() => setHov(null)}>
        {W > 0 && (
          <svg width={W} height={rows.length * RH + 20} role="img" aria-label="Баланс времени бригад">
            <defs>
              <pattern id="npv-z" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="var(--abai-ui-bg-6)" /><line x1="0" y1="0" x2="0" y2="5" stroke="var(--abai-ui-text-2)" stroke-width="2.2" /></pattern>
              <pattern id="npv-z-w" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="var(--abai-ui-bg-6)" /><line x1="0" y1="0" x2="0" y2="5" stroke="var(--abai-ui-warning)" stroke-width="2.2" /></pattern>
              <pattern id="npv-idle" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="var(--abai-ui-bg-4)" /><circle cx="2" cy="2" r=".7" fill="var(--abai-ui-text-2)" /></pattern>
            </defs>
            {[0, 54, 108, 162, 216].map((h) => <g><line x1={X(h)} x2={X(h)} y1="0" y2={rows.length * RH} stroke="var(--abai-viz-grid)" /><text class="viz-tick" x={X(h)} y={rows.length * RH + 14} text-anchor="middle">{h}</text></g>)}
            {rows.map((r, i) => {
              const y = i * RH;
              let acc = 0;
              return (
                <g>
                  <text x="0" y={y + 13} class="rep-g-crew">{r.crew}</text>
                  <text x="0" y={y + 26} class="viz-tick">{r.org}</text>
                  {SEG.map((g) => {
                    const v = r[g.k];
                    if (!v) return null;
                    const x0 = X(acc); acc += v; const x1 = X(acc);
                    const fill = r.over && g.npv ? (g.k === 'npvZ' ? 'url(#npv-z-w)' : 'var(--abai-ui-warning)') : g.fill;
                    return <rect x={x0} y={y + 9} width={Math.max(1, x1 - x0 - 1)} height="14" fill={fill} rx="1" onMouseEnter={() => setHov({ r, i })} />;
                  })}
                  <foreignObject x={W - VW + 8} y={y + 5} width={VW - 8} height={RH - 4}>
                    <div class="rep-npv-val">{r.over && <StatusMark level="dev" title="НПВ выше нормы" />}<b>{fmt(r.npv)} ч</b><span>{fmt(r.share * 100, 1)} %</span>{r.over && <em>выше нормы</em>}</div>
                  </foreignObject>
                </g>
              );
            })}
          </svg>
        )}
        {hov && <VizTip x={X(NPV_HOURS / 2)} y={hov.i * RH + RH} w={W} title={`${hov.r.crew} · ${hov.r.org}`}
          rows={[...SEG.map((g) => ({ name: g.name, value: withUnit(fmt(hov.r[g.k]), 'ч'), color: 'transparent' })), ...(contractor ? [] : [{ name: 'НПВ, млн ₸', value: fmt(mlnT(hov.r.npv, hov.r.rate), 2), color: 'transparent' }])]}
          delta={hov.r.recs.map((x) => `${x.code} ${x.h} ч`).join(' · ')} />}
      </div>
    </ChartFrame>
  );
}

export function NpvView({ kind, org, contractor }) {
  const s = st.value;
  const rows = NPV.filter((r) => (!kind || r.kind === kind) && (!org || r.org === org));
  const disputes = s.npvDisputes || {};
  const recs = rows.flatMap((r) => r.recs.map((x) => ({ ...x, rate: r.rate })));
  const byCode = NPV_CODES.map((c) => {
    const xs = recs.filter((x) => x.code === c.code);
    return { ...c, h: xs.reduce((a, x) => a + x.h, 0), mln: xs.reduce((a, x) => a + mlnT(x.h, x.rate), 0), crews: [...new Set(xs.map((x) => x.crew))], disp: xs.filter((x) => disputes[x.id]).length };
  }).filter((c) => c.h > 0).sort((a, b) => b.h - a.h);
  const side = (sd) => recs.filter((x) => x.side === sd);
  const sum = (xs) => xs.reduce((a, x) => a + x.h, 0);
  const sumM = (xs) => xs.reduce((a, x) => a + mlnT(x.h, x.rate), 0);
  const dispute = (x) => openAction({
    title: 'Не согласен с кодом НПВ',
    sub: `${x.crew} · ${x.d} · ${x.h} ч · ${x.code} «${NPV_CODE[x.code].label}» · сторона: ${x.side}`,
    fields: [
      { id: 'code', label: 'Предлагаемый код', type: 'select', value: 'ЗК-02', options: NPV_CODES.filter((c) => c.code !== x.code).map((c) => [c.code, `${c.code} · ${c.label} (${c.side})`]) },
      { id: 'comment', label: 'Комментарий', type: 'textarea', value: '', required: true, hint: 'обоснование: рапорт, время, причина' },
    ],
    submit: 'Направить замечание',
    onSubmit: (v) => {
      mutate((z) => { z.npvDisputes = z.npvDisputes || {}; z.npvDisputes[x.id] = { code: v.code, comment: v.comment, t: z.clock }; });
      toast({ role: role.value, title: `Замечание к коду НПВ направлено · ${x.crew}, ${x.d}`, text: `Предложен код ${v.code} · рассматривает ЦИТС ЭМГ`, ms: 6000 });
    },
  });
  if (!rows.length) return <div class="abai-empty-state">По выбранным условиям ничего нет</div>;
  return (
    <>
      <section class="card rep-card rep-pad">
        <TimeBalance rows={rows} contractor={contractor} />
      </section>
      <section class="card rep-card">
        <header class="rep-card__hd">
          <div class="grow">
            <h3>{contractor ? 'Записи НПВ по бригадам' : 'НПВ по кодам и стороне · 01–09.12'}</h3>
            <div class="rep-card__sub">
              {contractor
                ? `подрядчик ${fmt(sum(side('подрядчик')))} ч · заказчик ${fmt(sum(side('заказчик')))} ч · коды присвоены ЦИТС по рапортам`
                : `подрядчик ${fmt(sum(side('подрядчик')))} ч, ${fmt(sumM(side('подрядчик')), 1)} млн ₸ · заказчик ${fmt(sum(side('заказчик')))} ч, ${fmt(sumM(side('заказчик')), 1)} млн ₸`}
            </div>
          </div>
        </header>
        <div class="rep-tbl-wrap">
          {contractor ? (
            <table class="tbl">
              <thead><tr><th>Дата</th><th>Бригада</th><th>Код</th><th>Причина</th><th>Сторона</th><th class="r">Часы</th><th>Замечание</th><th /></tr></thead>
              <tbody>
                {[...recs].sort((a, b) => b.d.localeCompare(a.d)).map((x) => (
                  <tr>
                    <td class="nowrap">{x.d}</td><td>{x.crew}</td><td>{x.code}</td><td>{NPV_CODE[x.code].label}</td><td>{x.side}</td><td class="r num">{x.h}</td>
                    <td>{disputes[x.id] ? <span>предложен {disputes[x.id].code} · на рассмотрении ЦИТС</span> : '—'}</td>
                    <td class="r nowrap">{x.side === 'подрядчик' && !disputes[x.id] && <button type="button" class="abai-button abai-button--small" onClick={() => dispute(x)}>Не согласен с кодом НПВ</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table class="tbl">
              <thead><tr><th>Код</th><th>Причина</th><th>Сторона</th><th class="r">Часы</th><th class="r">млн ₸</th><th>Бригады</th><th>Замечания подрядчика</th></tr></thead>
              <tbody>
                {byCode.map((c) => (
                  <tr>
                    <td>{c.code}</td><td>{c.label}</td><td>{c.side}</td><td class="r num">{c.h}</td><td class="r num">{fmt(c.mln, 2)}</td><td>{c.crews.join(', ')}</td><td>{c.disp ? `${c.disp} на рассмотрении` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </>
  );
}

// ---------- Качество ремонтов ----------
const pct = (a, b) => (a / b) * 100;
export function QualityView({ kind, org, contractor }) {
  const rows = QUALITY.filter((q) => (!kind || q.kind === kind) && (!org || q.org === org));
  const reps = REPEATS.filter((r) => rows.some((q) => q.org === r.org));
  if (!rows.length) return <div class="abai-empty-state">По выбранным условиям ничего нет</div>;
  return (
    <>
      <section class="card rep-card">
        <header class="rep-card__hd">
          <div class="grow">
            <h3>Качество ремонтов по подрядчикам · 11.09–09.12</h3>
            <div class="rep-card__sub">норма: повторный ремонт за 30 сут не более {Q_NORM.rep30} %, за 90 сут не более {Q_NORM.rep90} % · ВНР ПРС не более {Q_NORM.vnr.ПРС} сут, КРС не более {Q_NORM.vnr.КРС} сут · МРП месторождения {Q_NORM.mrp} сут</div>
          </div>
        </header>
        <div class="rep-tbl-wrap">
          <table class="tbl rep-qual">
            <thead>
              <tr>
                <th>Подрядчик</th><th>Вид</th><th class="r">Бригад</th><th class="r">Ремонтов</th>
                <th class="r">Повторный за 30 сут</th><th style={{ width: 210 }}>Повторный за 90 сут, %</th>
                <th class="r">ВНР, сут</th><th class="r">Выход на техрежим за 3 сут</th><th class="r">МРП после ремонта, сут</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((q) => {
                const r30 = pct(q.rep30, q.n), r90 = pct(q.rep90, q.n);
                const l30 = r30 > Q_NORM.rep30 ? 'dev' : null, l90 = r90 > Q_NORM.rep90 ? 'dev' : null;
                const lv = q.vnr > Q_NORM.vnr[q.kind] ? 'dev' : null;
                const lm = q.mrp != null && q.mrp < Q_NORM.mrp ? 'attn' : null;
                return (
                  <tr>
                    <td class="b">{q.org}</td><td>{q.kind}</td><td class="r num">{q.crews}</td><td class="r num">{q.n}</td>
                    <td class="r num nowrap">{l30 && <StatusMark level={l30} />} {q.rep30} · {fmt(r30, 1)} %{l30 && <div class="rep-word">выше нормы</div>}</td>
                    <td><Bullet value={r90} max={20} norm={[0, Q_NORM.rep90]} level={l90} unit="%" digits={1} compact refText={`${q.rep90} из ${q.n}; норма не более ${Q_NORM.rep90} %`} />{l90 && <div class="rep-word">выше нормы</div>}</td>
                    <td class="r num nowrap">{lv && <StatusMark level={lv} />} {fmt(q.vnr, 1)}{lv && <div class="rep-word">выше нормы</div>}</td>
                    <td class="r num">{q.vnr3} %</td>
                    <td class="r num nowrap">{q.mrp == null ? '—' : <>{lm && <StatusMark level={lm} />} {q.mrp}{lm && <div class="rep-word rep-word--mu">на контроле</div>}</>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <section class="card rep-card">
        <header class="rep-card__hd">
          <div class="grow">
            <h3>Повторные ремонты в гарантийный срок · 10.11–09.12</h3>
            <div class="rep-card__sub">{reps.length} {reps.length === 1 ? 'скважина' : reps.length < 5 ? 'скважины' : 'скважин'} · гарантийный срок 30 сут</div>
          </div>
        </header>
        {reps.length ? (
          <div class="rep-tbl-wrap">
            <table class="tbl">
              <thead><tr><th>Скважина</th><th>Подрядчик</th><th>Бригада</th><th>Ремонт</th><th>Повторный</th><th class="r">Через, сут</th><th>Причина повторного</th></tr></thead>
              <tbody>
                {reps.map((r) => (
                  <tr><td><a class="rep-well" href={href('/well/' + r.well)}>{r.well}</a></td><td>{r.org}</td><td>{r.crew}</td><td>{r.d0}</td><td>{r.d1}</td><td class="r num">{r.days}</td><td>{r.cause}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div class="abai-empty-state">Повторных ремонтов в гарантийный срок нет · период 10.11–09.12</div>}
      </section>
    </>
  );
}
