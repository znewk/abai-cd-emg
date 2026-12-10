// Подрядчик ТКРС — «Мои бригады и заявки» (06a §3.2, 06b §4.5, 07 §5). Без ₸, без потерь, без области.
import { useRef, useState } from 'preact/hooks';
import { st, toast } from '../../state.js';
import { href } from '../../router.js';
import { CREWS, CREW_FREE, QUEUE, WELLS, queueOrder, TODAY } from '../../data/asset.js';
import { WORKS, inboxFor } from '../../data/works.js';
import { openAction } from '../dev/ActionDrawer.jsx';
import { ChartFrame, Legend, VizTip, useWidth, fmt } from '../viz.jsx';
import { SumPage, StatusItem, Block, WellLink, sumMark, sumGet } from './SumKit.jsx';

// Время в часах от 10.12 00:00
const D0 = 10, DAYS = 8;
const h = (d, hh = 0) => (d - D0) * 24 + hh;
const lbl = (x) => { const d = D0 + Math.floor(x / 24), hh = Math.round(x % 24); return `${String(d).padStart(2, '0')}.12 ${String(hh).padStart(2, '0')}:00`; };
const NOW = h(10, 8 + 38 / 60);
const FREE_AT = { 'ПРС-3': h(10, 14), 'ПРС-5': h(11, 8), 'ПРС-1': h(11, 20), 'ПРС-6': h(12, 8) }; // = CREW_FREE
// В asset.js: окончание текущих работ бригад без записи в CREW_FREE, норматив ПРС 36 ч, переезд 2 ч
const END_AT = { 'ПРС-2': h(12, 18), 'ПРС-4': h(13, 12), 'ПРС-7': h(11, 16), 'КРС-1': h(15, 12), 'КРС-2': h(16, 20), 'КРС-3': h(14, 8) };
const PRS_H = 36, MOVE_H = 2;
// В asset.js: бригадо-часы 01–09.12 (рапорт подрядчика против подтверждения по ИСУ и телеметрии подъёмника), НПВ по сторонам
const HOURS = { reported: 2376, confirmed: 2298, npv: { contractor: 41, customer: 37 }, diff: [['ПРС-3', 216, 201, 'простой подъёмника 15 ч без записи в ИСУ'], ['КРС-2', 216, 198, 'ожидание цементировочного агрегата 18 ч'], ['ПРС-6', 216, 207, 'переезд 9 ч сверх норматива']] };

function plan() {
  const order = queueOrder('loss');
  const bars = []; // { crew, a, b, kind: 'work'|'plan'|'wait', text, prio, well }
  for (const c of CREWS) {
    if (c.well) {
      const end = FREE_AT[c.name] ?? END_AT[c.name] ?? h(17, 24);
      const since = WELLS.find((w) => w.num === c.well);
      bars.push({ crew: c.name, a: 0, b: end, kind: 'work', well: c.well, text: `скв. ${c.well} · ${c.kind}`, note: since ? `${c.kind === 'ПРС' ? 'текущий' : 'капитальный'} ремонт` : '' });
    }
  }
  order.forEach((q, i) => {
    const f = CREW_FREE[i];
    const a = FREE_AT[f.crew] + MOVE_H;
    bars.push({ crew: f.crew, a, b: a + PRS_H, kind: 'plan', prio: i + 1, well: q.num, text: `${i + 1} · скв. ${q.num}`, note: `заявка: ${q.cause}` });
  });
  // скв. 1088: установка не поставлена — заявка ждёт поставки 12.12, бригада после скв. 2263
  const after = bars.filter((b) => b.crew === CREW_FREE[0].crew).reduce((m, b) => Math.max(m, b.b), 0);
  const b1088 = QUEUE.find((q) => q.blocked);
  if (b1088) bars.push({ crew: CREW_FREE[0].crew, a: Math.max(after + MOVE_H, h(12, 12)), b: Math.max(after + MOVE_H, h(12, 12)) + PRS_H, kind: 'wait', well: b1088.num, text: `${order.length + 1} · скв. ${b1088.num}`, note: 'ожидает установку: поставка УЭЦН 12.12' });
  const krs4 = CREWS.find((c) => c.reserve);
  if (krs4) bars.push({ crew: krs4.name, a: h(16, 8), b: h(17, 24), kind: 'wait', text: krs4.reserve, note: 'по согласованию мероприятий ППД блока 3' });
  return { bars, order };
}

function Gantt({ bars }) {
  const box = useRef(null), W = useWidth(box);
  const [hov, setHov] = useState(null);
  const LW = 120, RH = 26, top = 22;
  const rows = CREWS.map((c) => c.name);
  const X = (x) => LW + (x / (DAYS * 24)) * (W - LW - 4);
  const H = top + rows.length * RH + 4;
  const table = { head: ['Бригада', 'Работа', 'Начало', 'Окончание', 'Статус'], rows: bars.map((b) => [b.crew, b.text, lbl(b.a), lbl(b.b), b.kind === 'work' ? 'в работе' : b.kind === 'plan' ? `план, приоритет ${b.prio}` : 'ожидает']) };
  return (
    <ChartFrame title="График бригад, 10.12–17.12" meta="Сегодня 10.12 08:38" table={table}
      legend={<Legend items={[{ id: 'w', name: 'В работе', color: 'var(--abai-ui-bg-6)', kind: 'bar' }, { id: 'p', name: 'План по заявке (номер — приоритет)', color: 'var(--abai-ui-text-2)', kind: 'bar' }, { id: 'o', name: 'Ожидает условия', color: 'var(--abai-ui-border-2)', kind: 'bar' }]} />}>
      <div ref={box} style={{ position: 'relative', height: H }}>
        {W > 0 && (
          <svg width={W} height={H} onMouseLeave={() => setHov(null)} role="img" aria-label="График бригад">
            {Array.from({ length: DAYS }, (_, i) => {
              const wd = new Date(2026, 11, D0 + i).getDay();
              return (
                <g>
                  {(wd === 0 || wd === 6) && <rect x={X(i * 24)} y={top} width={X(24) - X(0)} height={H - top} fill="var(--abai-ui-bg-4)" />}
                  <line x1={X(i * 24)} x2={X(i * 24)} y1={top - 4} y2={H} stroke="var(--abai-viz-grid)" />
                  <text class="viz-tick" x={X(i * 24 + 12)} y={12} text-anchor="middle">{D0 + i}.12</text>
                </g>
              );
            })}
            {rows.map((r, i) => {
              const c = CREWS.find((x) => x.name === r);
              return (
                <g>
                  <line x1={0} x2={W} y1={top + (i + 1) * RH} y2={top + (i + 1) * RH} stroke="var(--abai-viz-grid)" />
                  <text x={4} y={top + i * RH + 12} style={{ fill: 'var(--abai-ui-text-1)', fontSize: 11, fontWeight: 600 }}>{r}</text>
                  <text x={4} y={top + i * RH + 22} class="viz-tick">{c.contractor}</text>
                </g>
              );
            })}
            {bars.map((b, k) => {
              const i = rows.indexOf(b.crew), y = top + i * RH + 4, x = X(b.a), w = Math.max(3, X(Math.min(b.b, DAYS * 24)) - X(b.a));
              const fill = b.kind === 'work' ? 'var(--abai-ui-bg-6)' : 'transparent';
              const stroke = b.kind === 'plan' ? 'var(--abai-ui-text-2)' : b.kind === 'wait' ? 'var(--abai-ui-border-2)' : 'none';
              return (
                <g onMouseEnter={() => setHov(k)}>
                  <rect x={x} y={y} width={w} height={RH - 8} rx="3" fill={fill} stroke={stroke} stroke-dasharray={b.kind === 'wait' ? '4 3' : undefined} />
                  {w > 40 && <text x={x + 6} y={y + 12} style={{ fill: b.kind === 'wait' ? 'var(--abai-ui-text-2)' : 'var(--abai-ui-text-1)', fontSize: 10.5 }}>{w > 110 ? b.text : b.well ? (b.prio ? `${b.prio} · ${b.well}` : b.well) : ''}</text>}
                </g>
              );
            })}
            <line x1={X(NOW)} x2={X(NOW)} y1={top - 4} y2={H} stroke="var(--abai-ui-primary)" />
          </svg>
        )}
        {hov != null && W > 0 && (() => {
          const b = bars[hov];
          return <VizTip x={X(b.a)} y={top + (rows.indexOf(b.crew) + 1) * RH} w={W} title={`${b.crew} · ${b.text}`} rows={[{ name: 'Начало', value: b.a <= 0 ? 'ранее 10.12' : lbl(b.a), color: 'transparent' }, { name: 'Окончание', value: lbl(b.b), color: 'transparent' }]} delta={b.note} />;
        })()}
      </div>
    </ChartFrame>
  );
}

export function SumContractor() {
  const s = st.value;
  const { bars, order } = plan();
  const reqs = [
    ...order.map((q, i) => ({ num: q.num, prio: i + 1, kind: 'ПРС', gno: q.gno, cause: q.cause, start: `${CREW_FREE[i].l}, ${CREW_FREE[i].crew}` })),
    ...QUEUE.filter((q) => q.blocked).map((q) => ({ num: q.num, prio: order.length + 1, kind: 'ПРС', gno: q.gno, cause: q.cause.split(';')[0], start: 'после поставки УЭЦН 12.12', blocked: 'ожидает установку' })),
  ].map((r) => ({ ...r, acc: sumGet('ctr:acc:' + r.num, s), prop: sumGet('ctr:prop:' + r.num, s) }));
  const inbox = inboxFor(s, 'contractor').map((it) => ({ ...it, to: it.kind === 'act' ? `/order/${it.wid}/${WORKS[it.wid].acts[it.aid].order || ''}` : `/task/${it.runId}/${it.nodeId}` }));
  const vnr = WELLS.filter((x) => x.cat === 'vnr').slice(0, 2);
  const docs = [
    { id: 'r-prs3', kind: 'Суточный рапорт за 09.12', obj: 'ПРС-3', well: '1374' },
    { id: 'r-prs5', kind: 'Суточный рапорт за 09.12', obj: 'ПРС-5', well: CREWS.find((c) => c.name === 'ПРС-5').well },
    { id: 'r-krs2', kind: 'Суточный рапорт за 09.12', obj: 'КРС-2', well: '1416' },
    ...vnr.map((x) => ({ id: 'a-' + x.num, kind: 'Акт выполненных работ · ПРС завершён 09.12', obj: '', well: x.num })),
  ].map((d) => ({ ...d, signed: sumGet('ctr:sign:' + d.id, s) }));
  const need = reqs.filter((r) => !r.acc && !r.prop).length + inbox.length;
  const toSign = docs.filter((d) => !d.signed).length;
  const accept = (r) => { sumMark('ctr:acc:' + r.num, {}); toast({ role: 'contractor', title: `Заявка принята: скв. ${r.num}`, text: `Начало: ${r.start}`, ms: 5000 }); };
  const propose = (r) => openAction({
    title: `Предложить срок · скв. ${r.num}`, sub: `Приоритет ${r.prio} · ${r.kind} · ${r.gno}`, submit: 'Направить заказчику',
    fields: [{ id: 'when', label: 'Предлагаемое начало работ', type: 'text', required: true, value: '' , hint: 'Например: 11.12 14:00' }, { id: 'why', label: 'Причина', type: 'textarea', required: true }],
    onSubmit: (v) => { sumMark('ctr:prop:' + r.num, { when: v.when, why: v.why }); toast({ role: 'contractor', title: `Предложен срок по скв. ${r.num}: ${v.when}`, text: 'Ожидает ответа заказчика', ms: 5000 }); },
  });
  const sign = (d) => { sumMark('ctr:sign:' + d.id, {}); toast({ role: 'contractor', title: 'Подписано', text: `${d.kind} · скв. ${d.well}`, ms: 4000 }); };
  const disputeNpv = () => openAction({
    title: 'Не согласен с кодом НПВ', sub: `НПВ по стороне «заказчик»: ${HOURS.npv.customer} ч за 01–09.12`, submit: 'Направить',
    fields: [{ id: 'crew', label: 'Бригада', type: 'select', value: HOURS.diff[0][0], options: HOURS.diff.map((x) => [x[0], x[0]]) }, { id: 'note', label: 'Комментарий', type: 'textarea', required: true }],
    onSubmit: (v) => { sumMark('ctr:npv:' + v.crew, { note: v.note }); toast({ role: 'contractor', title: `Возражение по НПВ направлено: ${v.crew}`, ms: 4000 }); },
  });
  const status = (
    <>
      <StatusItem label="Требуют ответа" n={need} />
      <StatusItem label="На подписании" n={toSign} />
    </>
  );
  return (
    <SumPage cls="sum-ctr" title="Мои бригады и заявки" sub={`Подрядчик ТКРС · бригады ПРС и КРС · ${TODAY}`} status={status}>
      <Block>
        <Gantt bars={bars} />
      </Block>
      <div class="sum-row sum-row--n1">
        <Block title="Заявки заказчика" meta="приоритет назначает заказчик">
          <table class="tbl sum-tbl">
            <thead><tr><th>Приоритет</th><th>Скважина</th><th>Работы</th><th>Начать</th><th /></tr></thead>
            <tbody>
              {reqs.map((r) => (
                <tr>
                  <td class="num"><b>{r.prio}</b></td>
                  <td class="nowrap">скв. <WellLink num={r.num} /></td>
                  <td class="sum-ell">{r.kind} · {r.gno} · {r.cause}{r.blocked && <span class="sum-wait"> · {r.blocked}</span>}</td>
                  <td class="nowrap">{r.start}</td>
                  <td class="r nowrap">
                    {r.acc ? <span class="mu">принята</span> : r.prop ? <span class="mu">предложен срок: {r.prop.when}</span> : (
                      <>
                        <button type="button" class="abai-button abai-button--primary abai-button--small" disabled={!!r.blocked} title={r.blocked ? 'Установка не поставлена' : undefined} onClick={() => accept(r)}>Принять заявку</button>{' '}
                        <button type="button" class="abai-button abai-button--neutral abai-button--small" onClick={() => propose(r)}>Предложить срок</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {inbox.map((it) => (
                <tr>
                  <td class="mu">—</td>
                  <td colspan={3} class="sum-ell">{it.title} · <span class="mu">{it.work}</span></td>
                  <td class="r"><a class="abai-button abai-button--neutral abai-button--small" href={href(it.to)}>Открыть</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Block>
        <Block title="Акты и рапорты" meta="на подписании">
          <table class="tbl sum-tbl">
            <tbody>
              {docs.map((d) => (
                <tr>
                  <td>{d.kind}<div class="mu xs">{d.obj ? `${d.obj} · ` : ''}скв. {d.well}</div></td>
                  <td class="r nowrap">{d.signed ? <span class="mu">подписано</span> : <button type="button" class="abai-button abai-button--primary abai-button--small" onClick={() => sign(d)}>Подписать</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Block>
      </div>
      <Block title="Подтверждённые бригадо-часы" meta="01–09.12 · рапорт против данных ИСУ и телеметрии подъёмника"
        right={<button type="button" class="abai-button abai-button--neutral abai-button--small" onClick={disputeNpv}>Не согласен с кодом НПВ</button>}>
        <div class="sum-hours">
          <span>Заявлено <b class="num">{fmt(HOURS.reported)}</b> ч · подтверждено <b class="num">{fmt(HOURS.confirmed)}</b> ч ({fmt((HOURS.confirmed / HOURS.reported) * 100)} %) · НПВ: подрядчик {HOURS.npv.contractor} ч, заказчик {HOURS.npv.customer} ч</span>
          <table class="tbl sum-tbl">
            <thead><tr><th>Бригада</th><th class="r">Заявлено, ч</th><th class="r">Подтверждено, ч</th><th>Расхождение</th></tr></thead>
            <tbody>{HOURS.diff.map(([c, a, b, why]) => <tr><td><b>{c}</b></td><td class="r num">{a}</td><td class="r num">{b}</td><td class="mu">{why}{sumGet('ctr:npv:' + c, s) ? ' · возражение направлено' : ''}</td></tr>)}</tbody>
          </table>
        </div>
      </Block>
    </SumPage>
  );
}
