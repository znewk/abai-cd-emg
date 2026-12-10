// «Программы»: ГТМ, ТКРС, ППД — план на 09.12 и факт по операциям, дополнительной добыче и затратам;
// переходящий эффект ГТМ прошлого года — отдельной строкой; успешность по видам ГТМ (≥ 100 / 75–100 / < 75 %).
import { go, href } from '../../router.js';
import { Bullet, StatusMark, fmt } from '../viz.jsx';
import { Spr } from '../kit.jsx';
import { PROGRAMS, GTM_KINDS, successLevel, successWord } from './MeasModel.jsx';

const pct = (p) => (p && p[0] ? (p[1] / p[0]) * 100 : null);
function Cell({ p, d = 0, note }) {
  if (!p) return <><td class="r num mu" colSpan={3}>{note || '—'}</td></>;
  const v = pct(p);
  const lvl = v != null && v < 90 ? 'attn' : null;
  return (
    <>
      <td class="r num">{fmt(p[0], d)}</td>
      <td class="r num">{fmt(p[1], d)}</td>
      <td class="r num nowrap">{lvl && <StatusMark level={lvl} title="ниже плана более чем на 10 %" />} {fmt(v)} %</td>
    </>
  );
}

export function ProgView() {
  return (
    <>
      <section class="card rep-card">
        <header class="rep-card__hd">
          <div class="grow">
            <h3>Программы 2026 · план на 09.12 и факт</h3>
            <div class="rep-card__sub">дополнительная добыча — к базовой кривой; ПРС и КРС без ГТМ — восстановление добычи, в дополнительную добычу не входят</div>
          </div>
        </header>
        <div class="rep-tbl-wrap">
          <table class="tbl meas-tbl">
            <thead>
              <tr><th rowSpan={2}>Программа</th><th class="r" colSpan={3}>Операций</th><th class="r" colSpan={3}>Дополнительная добыча, тыс. т</th><th class="r" colSpan={3}>Затраты, млн ₸</th></tr>
              <tr><th class="r">план</th><th class="r">факт</th><th class="r">%</th><th class="r">план</th><th class="r">факт</th><th class="r">%</th><th class="r">план</th><th class="r">факт</th><th class="r">%</th></tr>
            </thead>
            <tbody>
              {PROGRAMS.map((p) => (
                <tr class={`${p.carry ? 'meas-carry' : ''} ${p.to ? 'click' : ''}`} onClick={() => p.to && go(p.to)}>
                  <td class="b">{p.to ? <a class="rep-well" href={href(p.to)} onClick={(e) => e.stopPropagation()}>{p.name}</a> : p.name}</td>
                  <Cell p={p.ops} note={p.carry ? 'операции 2025' : null} />
                  <Cell p={p.add} d={1} note={p.addNote} />
                  <Cell p={p.cost} note={p.carry ? '—' : null} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section class="card rep-card">
        <header class="rep-card__hd">
          <div class="grow">
            <h3>Успешность ГТМ по видам · 2026</h3>
            <div class="rep-card__sub">успешность — фактическая дополнительная добыча на операцию к ожидаемой: не ниже 100 % · 75–100 % на контроле · ниже 75 % ниже ожидаемого</div>
          </div>
        </header>
        <div class="rep-tbl-wrap">
          <table class="tbl meas-tbl">
            <thead><tr><th>Вид ГТМ</th><th class="r">Операций, факт</th><th class="r">Доп. добыча план, тыс. т</th><th class="r">Доп. добыча факт, тыс. т</th><th class="r">т на операцию</th><th style={{ width: 200 }}>Успешность, %</th><th>Оценка</th></tr></thead>
            <tbody>
              {GTM_KINDS.map((g) => {
                const lvl = successLevel(g.succ);
                return (
                  <tr>
                    <td class="b">{g.kind}{g.note && <div class="meas-type">{g.note}</div>}</td>
                    <td class="r num">{g.ops[1]}</td>
                    <td class="r num">{fmt(g.add[0], 1)}</td>
                    <td class="r num">{fmt(g.add[1], 1)}</td>
                    <td class="r num">{fmt((g.add[1] * 1000) / g.ops[1])}</td>
                    <td><Bullet value={g.succ} max={130} target={100} norm={[100, 130]} level={lvl} unit="%" compact refText={`${g.succ} % к ожидаемому`} /></td>
                    <td class="nowrap"><span class={`meas-res ${lvl ? 'meas-res--' + lvl : 'meas-ok'}`}><StatusMark level={lvl} />{successWord(g.succ)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Spr><p class="rep-spr" style={{ padding: '0 14px 10px' }}>Справка: план — программа года, приведённая к 09.12; эффект ГТМ — к базовой кривой скважины; переходящий эффект ГТМ 2025 учитывается в плане 2026 отдельно. Данные демонстрационные.</p></Spr>
      </section>
    </>
  );
}
