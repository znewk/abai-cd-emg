// Формы шагов основного сценария C1: Р4 «Оптимизация системы ППД» → Б3 КРС нагнетательной скважины → Р4.
// Шаги и исполнители — из BPMN ЭМГ TO-BE; замеры, номера и эффекты — демонстрационные.
import { useState } from 'preact/hooks';
import { Icon } from './icons.jsx';
import { go } from '../router.js';
import { Badge, fmtDur, fmtNum, Spr, Btn } from './kit.jsx';
import { LineChart } from './chart.jsx';
import { Facts, Options } from './forms.jsx';
import { Field3D } from './Field3D.jsx';
import { WELL, P4 } from '../data/field.js';

import { TextField, Checkbox, Radio as MRadio } from '@mui/material';
import { Table, TableHead, TableBody, TableRow, TableCell } from '@mui/material';
const W = (id) => WELL[id];
const C = P4.cells;
const KRS = C.find((c) => c.krs);
const KRSN = W(KRS.inj).num;
const BLOCK_QO = +C.flatMap((c) => c.prods).reduce((a, p) => a + (W(p.id).qO || 0), 0).toFixed(1);
const DQO = +C.reduce((a, c) => a + c.dQo, 0).toFixed(1);
const DQW = C.reduce((a, c) => a + c.dQw, 0);

// Помесячные ряды блока 3: пластовое давление и компенсация отбора закачкой
export const MONTHS = ['12.25', '01.26', '02.26', '03.26', '04.26', '05.26', '06.26', '07.26', '08.26', '09.26', '10.26', '11.26'];
export const PRES = [10.6, 10.5, 10.3, 10.2, 10.0, 9.8, 9.7, 9.5, 9.3, 9.2, 9.0, 8.9];
export const COMP = [97, 95, 94, 92, 91, 90, 89, 88, 86, 86, 85, 84];
const AFTER_M = ['12.26', '01.27'];
const PRES_A = [9.2, 9.6];
const COMP_A = [99, 102];

const cellRow = (c) => (
  <TableRow>
    <TableCell><b>{c.title}</b><div class="xs mu">{c.problem}</div></TableCell>
    <TableCell className="r num">{c.comp ? `${c.comp}%` : '—'}</TableCell>
    <TableCell>{c.measure}</TableCell>
    <TableCell className="r num">{c.from} → <b>{c.to}</b></TableCell>
    <TableCell className="r num" style={{ color: 'var(--ok)' }}>+{fmtNum(c.dQo, 1)}</TableCell>
    <TableCell className="r num">{c.dQw}</TableCell>
  </TableRow>
);
export const CellTable = ({ cells = C, sel, onToggle }) => (
  <Table size="small" className="tbl">
    <TableHead><TableRow>{onToggle && <TableCell />}<TableCell>Ячейка заводнения</TableCell><TableCell className="r">Компенсация</TableCell><TableCell>Мероприятие</TableCell><TableCell className="r">Закачка, м³/сут</TableCell><TableCell className="r">Δ нефть, т/сут</TableCell><TableCell className="r">Δ вода, м³/сут</TableCell></TableRow></TableHead>
    <TableBody>
      {cells.map((c) => onToggle ? (
        <TableRow className="click" onClick={() => onToggle(c.id)}>
          <TableCell><Checkbox size="small" checked={sel.includes(c.id)} sx={{ p: 0.25 }} /></TableCell>
          <TableCell><b>{c.title}</b><div class="xs mu">{c.problem}</div>{c.krs && <div style={{ marginTop: 4 }}><Badge tone="warn">потребуется капитальный ремонт</Badge></div>}</TableCell>
          <TableCell className="r num">{c.comp ? `${c.comp}%` : '—'}</TableCell>
          <TableCell>{c.measure}</TableCell>
          <TableCell className="r num">{c.from} → <b>{c.to}</b></TableCell>
          <TableCell className="r num" style={{ color: 'var(--ok)' }}>+{fmtNum(c.dQo, 1)}</TableCell>
          <TableCell className="r num">{c.dQw}</TableCell>
        </TableRow>
      ) : cellRow(c))}
    </TableBody>
  </Table>
);

export const Map3D = ({ k = 0, cells = true, h = 420 }) => (
  <Field3D mode="blk" focus="blk" layer="pres" presK={k} cells={cells} height={h} legend={false} />
);
export const IsoLegend = () => (
  <div class="row wrap small mu" style={{ gap: 14, marginTop: 8 }}>
    <span class="row gap6"><span style={{ width: 90, height: 8, borderRadius: 4, background: 'linear-gradient(90deg,#2c4fd6,#21a8c9,#4cc36b,#e8c33a,#e3612b)' }} />пластовое давление 8 → 12,5 МПа</span>
    <span class="row gap6"><span style={{ width: 18, height: 3, background: 'var(--accent)' }} />межскважинная связь (толщина — доля влияния)</span>
  </div>
);
const histT = (r, c) => r && r.hist.find((h) => h.code === c)?.t;
const chainRun = (s, run, p) => Object.values(s.runs).find((r) => r.chain === run.chain && r.proc === p);

// Результат шага 4.3 «Автоматизированный подбор мероприятий» (ABAI УЗ 2.0 с функциями Optimize). Цифры — демонстрационные.
const SCEN = [
  { id: 'e0', name: 'Базовый вариант (без мероприятий)', oil: 0, water: 0, comp: 84, dp: -6.5, ok: false },
  { id: 'e417', name: 'Лучший вариант: перераспределение + контроль компенсации + ввод из бездействия', oil: 2850, water: -105000, comp: 101, dp: 4.2, ok: true, best: true },
  { id: 'e388', name: 'Перераспределение закачки без ввода скв. из бездействия', oil: 1760, water: -82000, comp: 93, dp: -1.0, ok: false },
  { id: 'e256', name: 'Увеличение закачки без снижения в зоне прорыва', oil: 1420, water: 36000, comp: 109, dp: 6.8, ok: false },
];
const FC_M = ['12.26', '01.27', '02.27', '03.27', '04.27', '05.27', '06.27', '07.27', '08.27', '09.27', '10.27', '11.27'];
const FC_BASE = FC_M.map((_, i) => +(BLOCK_QO * (1 - 0.0085 * i)).toFixed(1));
const FC_OPT = FC_M.map((_, i) => +(BLOCK_QO * (1 - 0.0085 * i) + DQO * Math.min(1, (i + 1) / 2.5)).toFixed(1));
export function OptRun({ value = 'e417', onChange, readOnly }) {
  const cur = SCEN.find((x) => x.id === value) || SCEN[1];
  const best = SCEN.find((x) => x.best);
  const fc = (x) => FC_M.map((_, i) => +(FC_BASE[i] + (x.oil / best.oil) * DQO * Math.min(1, (i + 1) / 2.5) * (x.id === 'e256' ? 1 - i * 0.04 : 1)).toFixed(1));
  const series = [
    { name: cur.id === 'e0' ? 'Базовый вариант' : cur.best ? 'Рекомендуемый вариант' : 'Выбранный вариант', color: cur.ok ? 'var(--ok)' : 'var(--accent)', data: FC_M.map((m, i) => ({ x: m, y: fc(cur)[i] })), area: true },
    ...(cur.id !== 'e0' ? [{ name: 'Базовый вариант', color: 'var(--mu2)', dash: true, data: FC_M.map((m, i) => ({ x: m, y: FC_BASE[i] })) }] : []),
    ...(!cur.best && cur.id !== 'e0' ? [{ name: 'Рекомендуемый вариант', color: 'var(--ok)', dash: true, data: FC_M.map((m, i) => ({ x: m, y: fc(best)[i] })) }] : []),
  ];
  return (
    <div class="col" style={{ gap: 14 }}>
      <div class="grid g3" style={{ gap: 10 }}>
        <div class="fact"><div class="l">Целевая функция</div><div class="v" style={{ fontSize: 15 }}>↑ накопленная нефть · ↓ попутная вода</div><div class="d mu">горизонт 12 месяцев</div></div>
        <div class="fact"><div class="l">Ограничения</div><div class="v" style={{ fontSize: 15 }}>компенсация текущая ≥ 1,0</div><div class="d mu">рост пластового давления ≤ 10% · закачка ≤ запаса КНС-1</div></div>
        <div class="fact"><div class="l">Расчёт</div><div class="v" style={{ fontSize: 15 }}>1 000 вариантов</div><div class="d mu">безградиентная оптимизация на модели блока 3</div></div>
      </div>
      <Table size="small" className="tbl vartbl">
        <TableHead><TableRow>{!readOnly && <TableCell style={{ width: 34 }} />}<TableCell>Вариант</TableCell><TableCell className="r">Δ нефть за 12 мес, т</TableCell><TableCell className="r">Δ вода, м³</TableCell><TableCell className="r">Компенсация, %</TableCell><TableCell className="r">Δ пл. давления, %</TableCell><TableCell>Ограничения</TableCell></TableRow></TableHead>
        <TableBody>{SCEN.map((x) => (
          <TableRow className={`${readOnly ? '' : 'click'} ${x.id === value ? 'sel' : ''} ${x.best ? 'best' : ''}`} onClick={() => !readOnly && onChange && onChange(x.id)}>
            {!readOnly && <TableCell><MRadio size="small" checked={x.id === value} sx={{ p: 0.25 }} /></TableCell>}
            <TableCell>{x.best ? <b>{x.name}</b> : x.name}{x.best && <div style={{ marginTop: 4 }}><Badge tone="ok">рекомендован системой</Badge></div>}</TableCell>
            <TableCell className="r num">{x.oil ? `+${fmtNum(x.oil)}` : '—'}</TableCell>
            <TableCell className="r num">{x.water ? fmtNum(x.water) : '—'}</TableCell>
            <TableCell className="r num">{x.comp}</TableCell>
            <TableCell className="r num">{x.dp > 0 ? '+' : ''}{fmtNum(x.dp, 1)}</TableCell>
            <TableCell>{x.ok ? <Badge tone="ok">выполнены</Badge> : x.id === 'e0' ? <span class="xs mu">база для сравнения</span> : <Badge tone="warn">{x.comp < 100 ? 'компенсация < 1,0' : 'превышен рост давления'}</Badge>}</TableCell>
          </TableRow>
        ))}</TableBody>
      </Table>
      {!cur.ok && cur.id !== 'e0' && <div class="warnline"><Icon n="warn" s={16} />Вариант нарушает ограничения: {cur.comp < 100 ? 'компенсация отбора останется ниже 1,0' : 'рост пластового давления превысит 10%'}.</div>}
      <div>
        <div class="small b">Прогноз добычи нефти блока 3, т/сут · {cur.name.replace(/:.*/, '').toLowerCase()}</div>
        <LineChart h={210} w={1000} unit="т/сут" series={series} xTicks={12} tipFmt={(m) => `Прогноз на ${m}`} />
      </div>
      <Spr><p class="xs mu">Функции оптимизации — по руководству Nedra.NUMEX Optimize 2.7.0: целевые функции (накопленная нефть, вода, FCF, NPV, затраты), ограничения по участку (закачка, коэффициенты текущей и накопленной компенсации, допустимое изменение пластового давления, обводнённость), алгоритмы GPSE и NGOpt, перераспределение закачки по группам, контроль закачки по компенсации отбора (WCONINJP), ввод из бездействия. В схеме TO-BE шаг выполняет «ABAI УЗ 2.0 (УЗ + Optimize)».</p></Spr>
    </div>
  );
}

// Ячейки заводнения: 3D и таблица связаны — выбор строки наводит камеру на ячейку, клик по ячейке в 3D выделяет строку
export function CellsExplorer({ sel, onToggle, k = 0, h = 430 }) {
  const [focus, setFocus] = useState(null);
  const pick = (id) => { if (id.startsWith('cell:')) setFocus(id.slice(5)); else go('/object/' + id); };
  return (
    <div>
      <Field3D mode="blk" focus="blk" layer="pres" presK={k} cells height={h} legend={false} cellFocus={focus} onPick={pick}>
        {focus && <Btn size="sm" style={{ background: 'var(--glass)' }} onClick={() => setFocus(null)}>Все ячейки</Btn>}
      </Field3D>
      <IsoLegend />
      <div style={{ overflowX: 'auto', marginTop: 12 }}><Table size="small" className="tbl celltbl">
        <TableHead><TableRow>{onToggle && <TableCell style={{ width: 34 }} />}<TableCell>Ячейка заводнения</TableCell><TableCell className="r">Компенсация</TableCell><TableCell>Мероприятие</TableCell><TableCell className="r">Закачка, м³/сут</TableCell><TableCell className="r">Δ нефть, т/сут</TableCell><TableCell className="r">Δ вода, м³/сут</TableCell><TableCell /></TableRow></TableHead>
        <TableBody>
          {C.map((c) => (
            <>
              <TableRow className={`click ${focus === c.id ? 'sel' : ''}`} onClick={() => setFocus(focus === c.id ? null : c.id)}>
                {onToggle && <TableCell onClick={(e) => { e.stopPropagation(); onToggle(c.id); }}><Checkbox size="small" checked={sel.includes(c.id)} sx={{ p: 0.25 }} /></TableCell>}
                <TableCell><b>{c.title}</b><div class="xs mu">{c.problem}</div>{c.krs && <div style={{ marginTop: 4 }}><Badge tone="warn">потребуется капитальный ремонт</Badge></div>}</TableCell>
                <TableCell className="r num">{c.comp ? `${c.comp}%` : '—'}</TableCell>
                <TableCell>{c.measure}</TableCell>
                <TableCell className="r num">{c.from} → <b>{c.to}</b></TableCell>
                <TableCell className="r num" style={{ color: 'var(--ok)' }}>+{fmtNum(c.dQo, 1)}</TableCell>
                <TableCell className="r num">{c.dQw}</TableCell>
                <TableCell className="r"><Icon n={focus === c.id ? 'chevd' : 'chev'} s={16} c="var(--mu2)" /></TableCell>
              </TableRow>
              {focus === c.id && (
                <TableRow className="detail"><TableCell colSpan={onToggle ? 8 : 7}>
                  <div class="row wrap" style={{ gap: 18, alignItems: 'flex-start' }}>
                    <div style={{ minWidth: 220 }}>
                      <div class="xs mu b" style={{ textTransform: 'uppercase', letterSpacing: '.05em' }}>Нагнетательная</div>
                      <a href={`#/object/${c.inj}`} class="b">скв. {W(c.inj).num}</a>
                      <div class="xs mu">приёмистость {c.from} м³/сут · {c.krs ? 'в простое' : 'в работе'}</div>
                    </div>
                    <div class="grow">
                      <div class="xs mu b" style={{ textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 4 }}>Реагирующие добывающие · доля влияния</div>
                      {c.prods.map((p) => {
                        const w = W(p.id);
                        return (
                          <a class="linkrow" href={`#/object/${p.id}`} onClick={(e) => e.stopPropagation()}>
                            <span class="b" style={{ width: 80 }}>скв. {w.num}</span>
                            <span class="bar" style={{ width: 160 }}><i style={{ width: `${Math.round(p.k * 160)}px` }} /></span>
                            <span class="num" style={{ width: 40 }}>{String(p.k).replace('.', ',')}</span>
                            <span class="xs mu">{fmtNum(w.qO, 1)} т/сут · обводн. {w.wc}%</span>
                          </a>
                        );
                      })}
                    </div>
                  </div>
                </TableCell></TableRow>
              )}
            </>
          ))}
        </TableBody>
      </Table></div>
      {sel && (
        <div class="row" style={{ gap: 16, marginTop: 12 }}>
          <Badge tone="ok">Δ нефть +{fmtNum(C.filter((c) => sel.includes(c.id)).reduce((a, c) => a + c.dQo, 0), 1)} т/сут</Badge>
          <Badge tone="info">Δ вода {C.filter((c) => sel.includes(c.id)).reduce((a, c) => a + c.dQw, 0)} м³/сут</Badge>
          <span class="xs mu">в перечень включено ячеек: {sel.length} из {C.length}</span>
        </div>
      )}
    </div>
  );
}
export const VAR_SEL = { e0: [], e417: ['c1', 'c2', 'c3'], e388: ['c1', 'c2'], e256: ['c1'] };

export const S1 = {
  'Р4/4.1': () => ({
    title: 'Проанализировать энергетическое состояние блока 3',
    lead: 'Пластовое давление в блоке 3 снижается одиннадцатый месяц подряд, компенсация отбора закачкой упала до 84%. Проанализируйте энергетическое состояние и влияние нагнетательных скважин на добывающие — дальше система ранжирует ячейки заводнения и подберёт мероприятия.',
    blocks: [
      { h: 'Энергетическое состояние блока', icon: 'plast', body: <Facts items={[
        { l: 'Пластовое давление, среднее', v: '8,9', u: 'МПа', d: 'начальное 12,2 · −27%', tone: 'bad' },
        { l: 'Компенсация отбора, текущая', v: '84', u: '%', d: 'норматив ≥ 100%', tone: 'bad' },
        { l: 'Компенсация накопленная', v: '91', u: '%' },
        { l: 'Нагнетательных в блоке', v: '3', d: `скв. ${KRSN} в простое`, tone: 'bad' },
        { l: 'Добыча нефти блока', v: fmtNum(BLOCK_QO, 1), u: 'т/сут' },
      ]} /> },
      { h: 'Карта изобар · кровля продуктивного пласта', icon: 'map', body: <><Map3D k={0} cells={false} /><IsoLegend /></> },
      { h: 'Динамика за 12 месяцев', icon: 'prod', body: (
        <div class="grid g2" style={{ gap: 14 }}>
          <div><div class="small b">Пластовое давление, МПа</div><LineChart h={180} w={520} series={[{ name: 'Факт', color: 'var(--bad)', data: MONTHS.map((m, i) => ({ x: m, y: PRES[i] })), dots: true, area: true }]} xTicks={6} legend={false} /></div>
          <div><div class="small b">Компенсация отбора закачкой, %</div><LineChart h={180} w={520} series={[{ name: 'Факт', color: 'var(--accent)', data: MONTHS.map((m, i) => ({ x: m, y: COMP[i] })), dots: true }, { name: 'Норматив', color: 'var(--ok)', dash: true, data: MONTHS.map((m) => ({ x: m, y: 100 })) }]} xTicks={6} /></div>
        </div>
      ) },
    ],
    actions: [{ label: 'Передать на ранжирование ячеек', primary: true, dur: 50 * 60000 }],
  }),

  'Р4/4.4': ({ v }) => ({
    title: 'Сформировать перечень мероприятий по ППД',
    lead: 'ABAI УЗ 2.0 выделил ячейки заводнения, оценил межскважинные связи и подобрал мероприятия с расчётом эффекта. Проверьте предложения и сформируйте перечень.',
    blocks: [
      { h: 'Сделано системой', icon: 'gear', auto: true },
      { h: 'Оптимизационный расчёт на гидродинамической модели', icon: 'layers', body: (set) => <OptRun value={v.var} onChange={(id) => set({ var: id, sel: VAR_SEL[id] })} /> },
      { h: 'Ячейки заводнения и мероприятия', icon: 'map', body: (set) => <CellsExplorer sel={v.sel} onToggle={(id) => set({ sel: v.sel.includes(id) ? v.sel.filter((x) => x !== id) : [...v.sel, id], var: 'custom' })} /> },
      { h: 'ИИ на предыдущих шагах', icon: 'ai', aiFrom: [['Р4', '4.2'], ['Р4', '4.3']] },
    ],
    init: { sel: C.map((c) => c.id), var: 'e417' },
    actions: [{ label: 'Направить на согласование', primary: true, data: (vv) => ({ sel: vv.sel, var: vv.var }), dur: 70 * 60000 }],
  }),

  'Р4/4.5': ({ run, s }) => {
    const sel = C.filter((c) => (run.data.sel || C.map((x) => x.id)).includes(c.id));
    const vr = SCEN.find((x) => x.id === run.data.var) || SCEN[1];
    const note = s?.notes?.['C1:a2'];
    const dqo = sel.reduce((a, c) => a + c.dQo, 0);
    return {
      title: 'Согласовать перечень мероприятий по ППД',
      lead: 'ЦИО сформировал перечень мероприятий по блоку 3 на основе расчёта ABAI УЗ 2.0 (Optimize). Ниже — основание, расчёт вариантов, перечень, оценка эффекта и риски. После согласования система проверит пропускную способность инфраструктуры, а ремонт нагнетательной скважины попадёт в график КРС.',
      blocks: [
        { h: 'Основание · энергетическое состояние блока 3', icon: 'plast', body: (
          <>
            <Facts items={[
              { l: 'Пластовое давление', v: '8,9', u: 'МПа', d: 'начальное 12,2 · −1,7 за год', tone: 'bad' },
              { l: 'Компенсация отбора', v: '84', u: '%', d: 'норматив ≥ 100%', tone: 'bad' },
              { l: 'Нагнетательных', v: '3', d: `скв. ${KRSN} в простое`, tone: 'bad' },
              { l: 'Добыча нефти блока', v: fmtNum(BLOCK_QO, 1), u: 'т/сут' },
            ]} />
            <div class="grid g2" style={{ gap: 14, marginTop: 12 }}>
              <div><div class="small b">Пластовое давление, МПа</div><LineChart h={150} w={520} series={[{ name: 'Факт', color: 'var(--bad)', data: MONTHS.map((m, i) => ({ x: m, y: PRES[i] })), dots: true, area: true }]} xTicks={6} legend={false} /></div>
              <div><div class="small b">Компенсация отбора, %</div><LineChart h={150} w={520} series={[{ name: 'Факт', color: 'var(--accent)', data: MONTHS.map((m, i) => ({ x: m, y: COMP[i] })), dots: true }, { name: 'Норматив', color: 'var(--ok)', dash: true, data: MONTHS.map((m) => ({ x: m, y: 100 })) }]} xTicks={6} legend={false} /></div>
            </div>
          </>
        ) },
        { h: 'Расчёт вариантов · ABAI УЗ 2.0, модуль Optimize', icon: 'layers', body: (
          <>
            <div class="sysres" style={{ marginBottom: 12 }}><span class="ic"><Icon n="check" s={15} /></span><div><div class="b">ЦИО выбрал: {vr.name.replace(/^Лучший вариант: /, '')}</div><div class="xs mu">{vr.best ? 'Совпадает с рекомендацией системы' : 'Отличается от рекомендации системы'} · Δ нефть за 12 мес +{fmtNum(vr.oil)} т · компенсация {vr.comp}%</div></div></div>
            <OptRun value={vr.id} readOnly />
          </>
        ) },
        { h: 'Перечень мероприятий', icon: 'list', body: <CellsExplorer sel={sel.map((c) => c.id)} h={360} /> },
        { h: 'Оценка эффекта и затрат', icon: 'prod', body: <Facts items={[
          { l: 'Δ нефть', v: '+' + fmtNum(dqo, 1), u: 'т/сут', d: `+${fmtNum(vr.oil)} т за 12 месяцев`, tone: 'ok' },
          { l: 'Δ попутная вода', v: fmtNum(sel.reduce((a, c) => a + c.dQw, 0)), u: 'м³/сут', d: `${fmtNum(vr.water)} м³ за 12 месяцев`, tone: 'ok' },
          { l: 'Затраты', v: sel.some((c) => c.krs) ? '1 КРС' : 'режимные', d: sel.some((c) => c.krs) ? `замена пакера · 64 ч бригады` : 'без ремонтов' },
          { l: 'Окупаемость затрат', v: '< 2', u: 'мес', d: 'расчёт Optimize, сценарий цен ЭМГ' },
        ]} /> },
        { h: 'Риски и контроль', icon: 'warn', body: (
          <div class="col" style={{ gap: 6 }}>
            {[
              ['Прорыв воды в ячейке нагн. скв. ' + W(C[1].inj).num, 'закачка снижается до 95 м³/сут; контроль закачки по компенсации отбора'],
              ['Пропускная способность КНС-1', 'проверит система после согласования (шаг 4.6)'],
              ['Срок ремонта нагн. скв. ' + KRSN, 'окно бригады КРС-4 через 2 сут · норма 64 ч'],
              ['Реакция добывающих скважин', 'прогноз начала реакции 12–20 сут · мониторинг 30 сут'],
            ].map(([a, b]) => <div class="row small" style={{ alignItems: 'flex-start' }}><span class="dot" style={{ background: 'var(--abai-ui-warning)', marginTop: 6 }} /><div><b>{a}</b><span class="mu"> — {b}</span></div></div>)}
          </div>
        ) },
        note && { h: 'Комментарий ЦИО', icon: 'user', body: <div class="sysres"><span class="ic"><Icon n="user" s={15} /></span><div class="small">«{note}»</div></div> },
        sel.some((c) => c.krs) && { h: 'Связанные работы', icon: 'pump', body: <div class="sysres"><span class="ic"><Icon n="link" s={15} /></span><div><div class="b">Капитальный ремонт нагн. скв. {KRSN}</div><div class="xs mu">Негерметичность пакера · после согласования заявка поступит в оперативный график КРС</div></div></div> },
      ].filter(Boolean),
      actions: [{ label: 'Согласовать', primary: true, dur: 3 * 3600000 }],
    };
  },

  'Б3/3.2.2': () => ({
    title: `Включить нагн. скв. ${KRSN} в оперативный график КРС`,
    lead: 'Заявка на ремонт поступила автоматически после согласования мероприятий по ППД. Выберите окно в графике бригад КРС подрядчика.',
    blocks: [
      { h: 'Скважина', icon: 'pump', body: <Facts items={[{ l: 'Скважина', v: KRSN, d: 'нагнетательная · блок 3' }, { l: 'Причина простоя', v: 'пакер', d: 'негерметичность', tone: 'bad' }, { l: 'Плановая приёмистость', v: '140', u: 'м³/сут' }, { l: 'Приоритет', v: 'высокий', d: 'мероприятие ППД' }]} /> },
      { h: 'Окна в графике КРС', icon: 'clock', body: (set, v) => <Options value={v.slot} onChange={(x) => set('slot', x)} items={[
        { v: 'k4', label: 'Бригада КРС-4 · ближайшее окно, через 2 сут', sub: 'Подрядная организация · переезд 9 км' },
        { v: 'k2', label: 'Бригада КРС-2 · через 5 сут', sub: 'Подрядная организация · переезд 3 км' },
      ]} /> },
      { h: 'ИИ на шаге', icon: 'ai', ai: true },
    ],
    init: { slot: 'k4' },
    actions: [{ label: 'Включить в график', primary: true, data: (vv) => ({ brigade: vv.slot === 'k4' ? 'КРС-4' : 'КРС-2' }) }],
  }),

  'Б3/3.3': ({ run }) => ({
    title: 'Сформировать план-заказ на КРС',
    lead: 'План-заказ собран из данных скважины и графика, согласование — в СЭД.',
    blocks: [{ h: 'План-заказ', icon: 'doc', body: <Facts items={[{ l: 'Скважина', v: KRSN }, { l: 'Вид работ', v: 'Замена пакера' }, { l: 'Бригада', v: run.data.brigade || 'КРС-4' }, { l: 'Норма', v: '64', u: 'ч' }]} /> }],
    actions: [{ label: 'Утвердить план-заказ', primary: true }],
  }),

  'Б3/3.4.2': ({ run }) => ({
    title: `Назначить бригаду КРС на нагн. скв. ${KRSN}`,
    lead: 'План-заказ получен от ЭМГ. Назначьте бригаду и подъёмный агрегат.',
    blocks: [{ h: 'Назначение', icon: 'user', body: <Facts items={[{ l: 'Бригада', v: run.data.brigade || 'КРС-4' }, { l: 'Агрегат', v: 'А-60 № 3' }, { l: 'Начало', v: 'через 2 сут' }, { l: 'Скважина', v: KRSN }]} /> }],
    actions: [{ label: 'Назначить', primary: true }],
  }),

  'Б3/3.5.2': () => ({
    title: 'Разработать план работ на КРС',
    lead: 'План работ готовится по шаблону; данные скважины подставлены из ABAI БД 2.0.',
    blocks: [{ h: 'Операции', icon: 'list', body: (
      <Table size="small" className="tbl">
        <TableHead><TableRow><TableCell>№</TableCell><TableCell>Операция</TableCell><TableCell className="r">Норма, ч</TableCell></TableRow></TableHead>
        <TableBody>{[['Глушение скважины', 6], ['Подъём НКТ с пакером', 10], ['Шаблонирование и ревизия эксплуатационной колонны', 12], ['Спуск НКТ с новым пакером', 12], ['Опрессовка', 8], ['Освоение под закачку', 16]].map(([o, h], i) => <TableRow><TableCell>{i + 1}</TableCell><TableCell>{o}</TableCell><TableCell className="r">{h}</TableCell></TableRow>)}</TableBody>
      </Table>
    ) }],
    actions: [{ label: 'Направить план работ', primary: true }],
  }),

  'Б3/3.6.2': () => ({
    title: `Выполнить капитальный ремонт нагн. скв. ${KRSN}`,
    lead: 'Ход работ поступает с агрегата (АПК ДЭЛ-140/150) в ABAI Цифровой мониторинг ТКРС; наряд-допуск — в ЭНД. Подтвердите завершение работ.',
    blocks: [{ h: 'Ход работ', icon: 'clock', body: (
      <Table size="small" className="tbl">
        <TableHead><TableRow><TableCell>Операция</TableCell><TableCell className="r">Норма, ч</TableCell><TableCell className="r">Факт, ч</TableCell></TableRow></TableHead>
        <TableBody>{[['Глушение скважины', 6, 5.5], ['Подъём НКТ с пакером', 10, 10.5], ['Шаблонирование и ревизия колонны', 12, 11], ['Спуск НКТ с новым пакером', 12, 12.5], ['Опрессовка', 8, 7], ['Освоение под закачку', 16, 15]].map(([o, n, f]) => <TableRow><TableCell>{o}</TableCell><TableCell className="r">{n}</TableCell><TableCell className="r b">{f}</TableCell></TableRow>)}</TableBody>
      </Table>
    ) }],
    actions: [{ label: 'Подтвердить завершение работ', primary: true, dur: 61.5 * 3600000 }],
  }),

  'Б3/3.8.2': () => ({
    title: 'Контроль хода капитального ремонта',
    lead: 'Фактические данные бригады сопоставляются с планом работ автоматически.',
    blocks: [
      { h: 'План и факт', icon: 'clock', body: <Facts items={[{ l: 'Продолжительность', v: '61,5', u: 'ч', d: 'план 64 ч', tone: 'ok' }, { l: 'Простои', v: '0', u: 'ч', tone: 'ok' }, { l: 'Опрессовка', v: 'герметично', tone: 'ok' }]} /> },
      { h: 'Итог контроля', icon: 'check', body: (set, v) => <Options value={v.dev} onChange={(x) => set('dev', x)} items={[{ v: 'Нет', label: 'Отклонений нет', sub: 'Оформить акт и принять скважину' }, { v: 'Да', label: 'Есть отклонения', sub: 'Подготовить корректирующие мероприятия' }]} /> },
    ],
    init: { dev: 'Нет' },
    actions: [{ label: 'Подтвердить', primary: true, choices: (vv) => ({ 'Отклонения выявлены?': vv.dev }) }],
  }),

  'Б3/3.12.2': () => ({
    title: 'Оформить акт выполненных работ',
    lead: 'Акт формируется по факту операций из системы, подписание — в АВР+.',
    blocks: [{ h: 'Акт выполненных работ', icon: 'doc', body: <Facts items={[{ l: 'Скважина', v: KRSN }, { l: 'Работы', v: 'Замена пакера' }, { l: 'Продолжительность', v: '61,5', u: 'ч' }, { l: 'Опрессовка', v: 'герметично', tone: 'ok' }]} /> }],
    actions: [{ label: 'Подписать АВР', primary: true }],
  }),

  'Б3/3.13': () => ({
    title: `Принять нагн. скв. ${KRSN} из ремонта`,
    lead: 'После приёмки ЦИО получит задачу на запуск новых режимов закачки по блоку 3.',
    blocks: [{ h: 'Скважина после ремонта', icon: 'pump', body: <Facts items={[{ l: 'Опрессовка', v: 'герметично', tone: 'ok' }, { l: 'Приёмистость при освоении', v: '146', u: 'м³/сут', tone: 'ok' }, { l: 'Акт', v: 'подписан' }]} /> }],
    actions: [{ label: 'Принять скважину', primary: true, dur: 40 * 60000 }],
  }),

  'Р4/4.7': ({ run }) => {
    const sel = C.filter((c) => (run.data.sel || C.map((x) => x.id)).includes(c.id));
    return {
      title: 'Запустить новые режимы закачки по блоку 3',
      lead: `Перечень согласован, инфраструктура проверена системой, нагн. скв. ${KRSN} принята из ремонта. Утвердите режимы закачки — наряды-допуски подготовлены в ЭНД.`,
      blocks: [
        { h: 'Режимы закачки', icon: 'pump', body: (
          <Table size="small" className="tbl">
            <TableHead><TableRow><TableCell>Скважина</TableCell><TableCell>Мероприятие</TableCell><TableCell className="r">Было, м³/сут</TableCell><TableCell className="r">Станет, м³/сут</TableCell></TableRow></TableHead>
            <TableBody>{sel.map((c) => <TableRow><TableCell><b>нагн. скв. {W(c.inj).num}</b></TableCell><TableCell>{c.measure}</TableCell><TableCell className="r num">{c.from}</TableCell><TableCell className="r num b">{c.to}</TableCell></TableRow>)}</TableBody>
          </Table>
        ) },
        { h: 'Контроль закачки', icon: 'flow', body: <Facts items={[{ l: 'Режим', v: 'по компенсации отбора', d: 'закачка следует за отбором реагирующих скважин' }, { l: 'Коэффициент компенсации', v: '1,0' }, { l: 'Радиус влияния', v: '1 000', u: 'м' }]} /> },
        { h: 'ИИ на шаге', icon: 'ai', ai: true },
      ],
      actions: [{ label: 'Утвердить режимы и выдать наряды', primary: true, dur: 2 * 3600000 }],
    };
  },

  'Р4/4.10': ({ run, s }) => {
    const b3 = chainRun(s, run, 'Б3');
    const t0 = histT(run, '4.1'), t1 = histT(run, '4.5'), t2 = histT(b3, '3.13'), t3 = histT(run, '4.7');
    return {
      title: 'Подготовить анализ работы системы ППД',
      lead: 'Прошло 30 суток после запуска новых режимов. Система оценила реакцию добывающих скважин и фактический эффект мероприятий. Утвердите анализ — результаты будут переданы для актуализации геолого-гидродинамической модели.',
      blocks: [
        { h: 'Карта изобар после мероприятий', icon: 'map', body: <><Map3D k={1} cells /><IsoLegend /></> },
        { h: 'Динамика блока 3', icon: 'prod', body: (
          <div class="grid g2" style={{ gap: 14 }}>
            <div><div class="small b">Пластовое давление, МПа</div><LineChart h={180} w={520} series={[{ name: 'Факт', color: 'var(--accent)', data: [...MONTHS, ...AFTER_M].map((m, i) => ({ x: m, y: [...PRES, ...PRES_A][i] })), dots: true, area: true }]} xTicks={7} legend={false} marks={[{ i: 11, label: 'новые режимы', color: 'var(--ok)' }]} /></div>
            <div><div class="small b">Компенсация отбора закачкой, %</div><LineChart h={180} w={520} series={[{ name: 'Факт', color: 'var(--accent)', data: [...MONTHS, ...AFTER_M].map((m, i) => ({ x: m, y: [...COMP, ...COMP_A][i] })), dots: true }, { name: 'Норматив', color: 'var(--ok)', dash: true, data: [...MONTHS, ...AFTER_M].map((m) => ({ x: m, y: 100 })) }]} xTicks={7} /></div>
          </div>
        ) },
        { h: 'Эффект мероприятий', icon: 'check', body: <Facts items={[
          { l: 'Δ нефть, факт', v: '+7,9', u: 'т/сут', d: `план +${fmtNum(DQO, 1)}`, tone: 'ok' },
          { l: 'Δ попутная вода', v: '−290', u: 'м³/сут', d: `план ${DQW}`, tone: 'ok' },
          { l: 'Компенсация отбора', v: '102', u: '%', d: 'было 84%', tone: 'ok' },
          { l: 'Пластовое давление', v: '9,6', u: 'МПа', d: 'было 8,9 · рост', tone: 'ok' },
        ]} /> },
        { h: 'Путь от анализа до эффекта', icon: 'flow', body: <Facts items={[
          { l: 'Анализ → согласованный перечень', v: t0 && t1 ? fmtDur(t1 - t0) : '—' },
          { l: 'Согласование → скважина из ремонта', v: t1 && t2 ? fmtDur(t2 - t1) : '—' },
          { l: 'Запуск режимов → оценка эффекта', v: t3 ? '30 сут' : '—' },
        ]} /> },
        { h: 'Выводы', icon: 'doc', body: (set, v) => <TextField multiline minRows={3} fullWidth value={v.note} onChange={(e) => set('note', e.target.value)} /> },
      ],
      init: { note: 'Компенсация отбора восстановлена до 102%, падение пластового давления остановлено. Прорыв воды в ячейке нагн. скв. 2231 устранён снижением закачки. Рекомендация: включить блок 3 в актуализацию ГГДМ.' },
      actions: [{ label: 'Утвердить анализ', primary: true }],
    };
  },
};
