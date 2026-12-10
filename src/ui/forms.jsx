// Формы шагов. Для шагов сквозного сценария — специальные формы, для остальных — общая форма по BPMN.
import { Icon } from './icons.jsx';
import { Badge, SysChip, DocChip, AiBadge, fmtWhen, fmtNum, fmtDur, fmtTime, Spr, isSpr } from './kit.jsx';
import { LineChart } from './chart.jsx';
import { stepSystems, aiOf, procName, ROLES, isAuto, aiStep, AI_OWNER } from '../data/catalog.js';
import { nodeOf, decisionOptions } from '../engine/exec.js';
import { WELL } from '../data/field.js';
import { objOf, heroDaily, heroTwoHour, heroAfter } from '../data/story.js';
import { S1 } from './forms_r4.jsx';
import { wellStatuses, wellNow } from './Field3D.jsx';
import { aiOut } from './aiout.jsx';

// ---------- Строительные блоки ----------
export function Facts({ items }) {
  return (
    <div class="facts">
      {items.map((f) => (
        <div class={`fact ${f.tone || ''}`}>
          <div class="l">{f.l}</div>
          <div class="v num">{f.v}{f.u && <small> {f.u}</small>}</div>
          {f.d && <div class="d">{f.d}</div>}
        </div>
      ))}
    </div>
  );
}

export function Options({ items, value, onChange }) {
  return (
    <RadioGroup value={value} onChange={(e) => onChange(items.find((o) => String(o.v) === e.target.value)?.v)} sx={{ gap: 1 }}>
      {items.map((o) => (
        <Paper variant="outlined" sx={{ px: 1.5, py: 0.75, borderRadius: '11px', cursor: 'pointer', ...(value === o.v ? { borderColor: 'primary.main', bgcolor: 'primary.soft', boxShadow: '0 0 0 3px rgba(31,95,209,.1)' } : { '&:hover': { borderColor: 'var(--line3)' } }) }} onClick={() => onChange(o.v)}>
          <FormControlLabel value={String(o.v)} control={<Radio size="small" />} sx={{ m: 0, width: '100%', alignItems: 'flex-start', '& .MuiRadio-root': { mt: '-2px' } }}
            label={<Box sx={{ py: 0.5 }}><Typography sx={{ fontWeight: 600, fontSize: 14.5 }}>{o.label}</Typography>{o.sub && <Typography variant="body2" color="text.secondary" sx={{ fontSize: 13 }}>{o.sub}</Typography>}</Box>} />
        </Paper>
      ))}
    </RadioGroup>
  );
}

// Блок ИИ на шаге: тексты — из ИИ-карты KMG Digital без изменений
export function AiBlock({ refs }) {
  if (!refs.length) return null;
  return (
    <div class="col" style={{ gap: 10 }}>
      {refs.map(({ a, proc, code, chain }) => {
        const si = aiStep(a, proc, code);
        const pas = a.pass;
        const pub = pas && pas.eff && pas.eff.kind === 'Публично';
        const out = aiOut(chain, proc, code, a.code);
        if (!out && !isSpr()) return null;
        return (
          <div class="aicard">
            <div class="h"><Icon n="ai" s={16} />{out ? out.head : a.name}<span class="sp"><AiBadge a={a} /></span></div>
            {out && <div class="xs mu" style={{ marginTop: 2 }}>{a.name.replace(/:.*/, '')}</div>}
            {out && <div style={{ marginTop: 10 }}><Facts items={out.facts} />{out.note && <p class="small" style={{ marginTop: 8 }}>{out.note}</p>}</div>}
            <Spr>
              <div class="row wrap" style={{ gap: 6, marginTop: 8 }}>
                {(si?.cls || a.cls) && <span class="bdg line">{si?.cls || a.cls}</span>}
                {si?.who?.length > 0 && <span class="bdg line">решает: {si.who.join(', ')}</span>}
                <span class="bdg line">{AI_OWNER[a.owner] || a.who}</span>
              </div>
              <p><b>На этом шаге: </b>{si?.act || <span class="mu">описание действия ИИ на шаге в источнике отсутствует</span>}</p>
            </Spr>
            <Spr>{si?.note && si.note !== si.act && <p class="small mu" style={{ marginTop: 4 }}>Примечание аналитиков: {si.note}</p>}</Spr>
            {isSpr() && pas && (
              <details style={{ marginTop: 8 }}>
                <summary class="small b" style={{ cursor: 'pointer', color: 'var(--ai)' }}>Как работает модель</summary>
                <div class="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginTop: 8 }}>
                  <div><div class="xs mu b">ВХОДНЫЕ ДАННЫЕ</div>{(pas.inputs || []).map((x) => <div class="small" style={{ marginTop: 4 }}>{x.t}<div class="xs mu">{x.s}</div></div>)}</div>
                  <div><div class="xs mu b">МОДЕЛЬ</div>{pas.model && <div class="small" style={{ marginTop: 4 }}><b>{pas.model.t}</b><div class="xs mu">{pas.model.d}</div></div>}</div>
                  <div><div class="xs mu b">РЕЗУЛЬТАТ</div>{(pas.outputs || []).map((x) => <div class="small" style={{ marginTop: 4 }}>{x.t}</div>)}</div>
                </div>
                {pas.lim && <p class="small" style={{ marginTop: 8 }}><b>Ограничение: </b>{pas.lim}</p>}
              </details>
            )}
            {isSpr() && a.hyp && (
              <details style={{ marginTop: 6 }}>
                <summary class="small b" style={{ cursor: 'pointer', color: 'var(--ai)' }}>Что должно измениться</summary>
                <p class="small" style={{ marginTop: 6 }}>{a.hyp.h}</p>
                <p class="small" style={{ marginTop: 4 }}><b>Показатель: </b>{a.hyp.m}</p>
                <p class="small" style={{ marginTop: 4 }}><b>Цель: </b>{a.hyp.tgt} <span class="bdg muted">экспертная оценка KMG Digital</span></p>
              </details>
            )}
            <Spr>{pub && <p class="small" style={{ marginTop: 6 }}><b>Подтверждённый эффект: </b>{pas.eff.ev}</p>}
            <div class="xs mu" style={{ marginTop: 8 }}>Источник: ИИ-карта KMG Digital · {a.code} · <a href={`#/ai/${encodeURIComponent(a.code)}`}>карточка элемента</a></div></Spr>
          </div>
        );
      })}
    </div>
  );
}

export function AutoResults({ run, s, limit = 4 }) {
  const items = run.hist.filter((h) => h.code && (h.auto || h.ext)).slice(-limit);
  if (!items.length) return null;
  return (
    <div>
      {items.map((h) => {
        const n = nodeOf(run.proc, h.n);
        const sy = stepSystems(n).slice(0, 3);
        return (
          <div class="sysres">
            <span class="ic"><Icon n={h.ext ? 'ext' : 'gear'} s={15} /></span>
            <div class="grow">
              <div class="b">{n.title}</div>
              <div class="xs mu">{h.ext ? 'Внешняя организация' : 'Выполнено системой'} · {fmtWhen(h.t, s.clock)}{sy.length ? ' · ' : ''}{sy.map((x) => <span>{x === sy[0] ? '' : ', '}{SYSTEM_NAME(x)}</span>)}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
import { sysLabel } from '../data/catalog.js';
import { RadioGroup, Radio, FormControlLabel, Paper, Box, Typography, TextField } from '@mui/material';
import { Table, TableHead, TableBody, TableRow, TableCell } from '@mui/material';
const SYSTEM_NAME = (id) => sysLabel(id);

export function heroWellFacts(run) {
  const h22 = run && run.hist.find((h) => h.code === '2.2');
  return [
    { l: 'Дебит нефти', v: '3,8', u: 'т/сут', d: '−2,4 т/сут к режиму 6,2', tone: 'bad' },
    { l: 'Дебит жидкости', v: '31', u: 'м³/сут', d: 'было 52 м³/сут (−40%)', tone: 'bad' },
    { l: 'Ток двигателя УЭЦН', v: '24,7', u: 'А', d: 'норма 31,5 А', tone: 'bad' },
    { l: 'Обводнённость', v: '86', u: '%', d: 'без изменений' },
    { l: 'Выявлено', v: h22 ? fmtTime(h22.t) : '05:55', d: '01.12 · автоматически, ЦД добычи' },
  ];
}

export function HeroCharts() {
  const two = heroTwoHour();
  const xf = (x) => fmtTime(x);
  return (
    <div class="grid g2" style={{ gap: 14 }}>
      <div>
        <div class="small b" style={{ marginBottom: 4 }}>Дебит жидкости, м³/сут · замеры АГЗУ</div>
        <LineChart h={190} w={520} series={[{ name: 'Факт', color: 'var(--bad)', data: two.map((p) => ({ x: p.x, y: p.qL })), dots: true, area: true }, { name: 'Режим', color: 'var(--accent)', dash: true, data: two.map((p) => ({ x: p.x, y: 52 })) }]} xFmt={xf} xTicks={5} marks={[{ i: 7, label: 'снижение', dy: 0 }]} />
      </div>
      <div>
        <div class="small b" style={{ marginBottom: 4 }}>Ток двигателя УЭЦН, А · телеметрия ИСУ</div>
        <LineChart h={190} w={520} series={[{ name: 'Ток', color: 'var(--warn)', data: two.map((p) => ({ x: p.x, y: p.amp })), dots: true }, { name: 'Норма', color: 'var(--accent)', dash: true, data: two.map((p) => ({ x: p.x, y: 31.5 })) }]} xFmt={xf} xTicks={5} />
      </div>
    </div>
  );
}

export const DESIGN = [
  { l: 'Насос', v: 'ЭЦН5-60-1200', d: 'было ЭЦН5-50-1300' },
  { l: 'Двигатель', v: '32', u: 'кВт' },
  { l: 'Глубина спуска', v: '480', u: 'м' },
  { l: 'Прогноз дебита жидкости', v: '55', u: 'м³/сут', tone: 'ok', d: 'потенциал по ИМА — 58' },
  { l: 'Прогноз дебита нефти', v: '6,4', u: 'т/сут', tone: 'ok' },
];

function chainRun(s, run, proc) { return Object.values(s.runs).find((r) => r.chain && r.chain === run.chain && r.proc === proc); }
function histOf(r, code) { return r && r.hist.find((h) => h.code === code); }

// ---------- Специальные формы ----------
const S = {
  'Д2/2.4.3': ({ v, run }) => ({
    title: 'Определить причину отклонения и выбрать действие',
    lead: 'ЦД добычи выявил снижение добычи на скв. 2117 и предварительно отнёс причину к работе насосного оборудования. Подтвердите причину — дальнейшие процессы система запустит сама.',
    blocks: [
      { h: 'Карточка отклонения', icon: 'warn', body: <><Facts items={heroWellFacts(run)} /><div style={{ marginTop: 16 }}><HeroCharts /></div></> },
      { h: 'Сделано системой', icon: 'gear', auto: true },
      { h: 'ИИ на предыдущих шагах', icon: 'ai', aiFrom: [['Д2', '2.2']] },
      { h: 'Причина отклонения', icon: 'target', body: (set) => <Options value={v.cause} onChange={(x) => set('cause', x)} items={[
        { v: 'esp', label: 'Снижение подачи УЭЦН', sub: 'Ток и подача снижаются одновременно, обводнённость стабильна — признак износа рабочих органов насоса' },
        { v: 'intake', label: 'Засорение приёма насоса', sub: 'Снижение подачи при росте тока' },
        { v: 'tubing', label: 'Негерметичность НКТ', sub: 'Снижение подачи при нормальном токе' },
      ]} /> },
      { h: 'Действие', icon: 'flow', body: (set) => <Options value={v.act} onChange={(x) => set('act', x)} items={[
        { v: 'НЕТ', label: 'Заменить насосное оборудование', sub: 'Режимом не устранить: система запустит подбор насосного оборудования и ремонт скважины' },
        { v: 'ДА', label: 'Изменить режим работы скважины', sub: 'Компенсирующие мероприятия: решение ЦИО и задание НГДУ' },
      ]} /> },
    ],
    init: { cause: 'esp', act: 'НЕТ' },
    actions: [{ label: 'Подтвердить причину', primary: true, choices: (vv) => ({ 'Возможно устранить режимными': vv.act }), data: (vv) => ({ cause: vv.cause }), dur: 18 * 60000 }],
  }),

  'Д4/4.1': () => ({
    title: 'Зарегистрировать потребность в замене ГНО',
    lead: 'ЦИО подтвердил снижение подачи УЭЦН на скв. 2117 и инициировал подбор оборудования. Данные скважины и основание заполнены системой — проверьте и классифицируйте потребность.',
    blocks: [
      { h: 'Скважина и текущее оборудование', icon: 'pump', body: <Facts items={[
        { l: 'Скважина', v: '2117', d: 'В. Молдабек · АГЗУ' },
        { l: 'Способ эксплуатации', v: 'УЭЦН' },
        { l: 'Насос', v: 'ЭЦН5-50-1300' },
        { l: 'Наработка', v: '418', u: 'сут' },
        { l: 'Недобор', v: '2,4', u: 'т/сут', tone: 'bad' },
      ]} /> },
      { h: 'Основание', icon: 'link', body: <div class="sysres"><span class="ic"><Icon n="doc" s={15} /></span><div><div class="b">Карточка отклонения · скв. 2117</div><div class="xs mu">ЦИО ЭМГ: причина — снижение подачи УЭЦН, режимом не устранить</div></div></div> },
      { h: 'Классификация', icon: 'list', body: (set, v) => <Options value={v.cls} onChange={(x) => set('cls', x)} items={[
        { v: 'op', label: 'Оперативная потребность', sub: 'Отказ или недобор, инициирована ЦИО через мониторинг добычи' },
        { v: 'plan', label: 'Плановая потребность', sub: 'Ввод новой скважины или программа замены' },
      ]} /> },
    ],
    init: { cls: 'op' },
    actions: [{ label: 'Зарегистрировать', primary: true }],
  }),

  'Д4/4.2': () => ({
    title: 'Проверить, нужен ли новый дизайн ГНО',
    lead: 'Система сравнила текущие условия скважины с условиями последнего подбора.',
    blocks: [
      { h: 'Условия скважины', icon: 'pump', body: (
        <Table size="small" className="tbl">
          <TableHead><TableRow><TableCell>Параметр</TableCell><TableCell className="r">При последнем подборе</TableCell><TableCell className="r">Сейчас</TableCell></TableRow></TableHead>
          <TableBody>
            <TableRow><TableCell>Потенциал по интегрированной модели, м³/сут</TableCell><TableCell className="r">50</TableCell><TableCell className="r b">58</TableCell></TableRow>
            <TableRow><TableCell>Обводнённость, %</TableCell><TableCell className="r">81</TableCell><TableCell className="r b">86</TableCell></TableRow>
            <TableRow><TableCell>Динамический уровень, м</TableCell><TableCell className="r">360</TableCell><TableCell className="r b">410</TableCell></TableRow>
          </TableBody>
        </Table>
      ) },
    ],
    decision: { 'ДА': { label: 'Нужен новый подбор', sub: 'Условия изменились — подобрать оборудование под текущий потенциал' }, 'НЕТ': { label: 'Заменить на аналогичное', sub: 'Перейти к подтверждению наличия оборудования' } },
    init: { dec: 'ДА' },
  }),

  'Д4/4.5.2': () => ({
    title: 'Экспертиза расчётного дизайна и подтверждение наличия УЭЦН',
    lead: 'Дизайн рассчитан автоматически в ABAI Подбор ГНО. Подтвердите применимость и наличие оборудования, приложите ТКП.',
    blocks: [
      { h: 'Расчётный дизайн · ABAI Подбор ГНО', icon: 'layers', body: <Facts items={DESIGN} /> },
      { h: 'ИИ при подборе', icon: 'ai', aiFrom: [['Д4', '4.5.1']] },
      { h: 'Наличие оборудования', icon: 'pump', body: (set, v) => <Options value={v.av} onChange={(x) => set('av', x)} items={[
        { v: 'stock', label: 'В наличии на сервисной базе', sub: 'Выдача в день заявки, комплектация полная' },
        { v: 'supply', label: 'Требуется поставка', sub: 'Срок поставки — до 14 суток' },
      ]} /> },
    ],
    init: { av: 'stock' },
    actions: [{ label: 'Подтвердить и направить ТКП', primary: true }],
  }),

  'Д4/4.5.3': () => ({
    title: 'Экспертиза дизайна УЭЦН',
    lead: 'Департаменты ЭМГ запросили экспертизу дизайна: изменён типоразмер насоса под новый потенциал скважины.',
    blocks: [
      { h: 'Расчётный дизайн', icon: 'layers', body: <Facts items={DESIGN} /> },
      { h: 'Заключение', icon: 'doc', body: (set, v) => <Options value={v.c} onChange={(x) => set('c', x)} items={[
        { v: 'ok', label: 'Согласовано без замечаний', sub: 'Дизайн соответствует методике подбора' },
        { v: 'rem', label: 'Согласовано с замечаниями', sub: 'Рекомендации учесть при выводе на режим' },
      ]} /> },
    ],
    init: { c: 'ok' },
    actions: [{ label: 'Направить заключение', primary: true }],
  }),

  'Д4/4.5.4': ({ run }) => ({
    title: 'Свести данные и оценить предложение поставщика',
    lead: 'ТКП подрядчика и заключение КМГИ получены. Сведите данные для утверждения дизайна.',
    blocks: [
      { h: 'Получено', icon: 'doc', body: (
        <div>
          <div class="sysres"><span class="ic"><Icon n="doc" s={15} /></span><div><div class="b">ТКП · ЭЦН5-60-1200</div><div class="xs mu">Подрядчик: оборудование в наличии на сервисной базе</div></div></div>
          <div class="sysres"><span class="ic"><Icon n="doc" s={15} /></span><div><div class="b">Экспертное заключение КМГИ</div><div class="xs mu">Дизайн соответствует методике подбора</div></div></div>
        </div>
      ) },
      { h: 'Расчётный дизайн', icon: 'layers', body: <Facts items={DESIGN} /> },
    ],
    actions: [{ label: 'Данные сведены', primary: true }],
  }),

  'Д4/4.5.5': () => ({
    title: 'Утвердить дизайн УЭЦН',
    lead: 'После утверждения система направит скважину в график бригад текущего ремонта и запустит обеспечение оборудованием.',
    blocks: [
      { h: 'Дизайн к утверждению', icon: 'layers', body: <Facts items={DESIGN} /> },
      { h: 'Согласования', icon: 'check', body: <div class="chips"><Badge tone="ok">Подрядчик · ТКП</Badge><Badge tone="ok">КМГИ · заключение</Badge><Badge tone="ok">ИИ ПГНО · расчёт</Badge></div> },
    ],
    decision: { 'ДА': { label: 'Утвердить дизайн', sub: 'Запустить ремонт скважины и обеспечение оборудованием' }, 'НЕТ': { label: 'Вернуть на повторный подбор' } },
    init: { dec: 'ДА' },
  }),

  'Д4/4.6': () => ({
    title: 'Подтвердить наличие оборудования и сроки замены',
    lead: 'Остатки и сроки — из SAP ERP.',
    blocks: [{ h: 'Обеспечение', icon: 'pump', body: <Facts items={[{ l: 'ЭЦН5-60-1200', v: '2', u: 'ед.', d: 'склад сервисной базы', tone: 'ok' }, { l: 'Кабельная линия', v: 'в наличии', tone: 'ok' }, { l: 'Срок выдачи', v: 'сегодня' }]} /> }],
    actions: [{ label: 'Подтвердить', primary: true, dur: 40 * 60000 }],
  }),

  'Д4/4.7': () => ({
    title: 'Оформить аренду оборудования',
    lead: 'Аренда по действующему договору с сервисной организацией — заявка формируется в PROCU.',
    blocks: [{ h: 'Договор', icon: 'doc', body: (set, v) => <Options value={v.k} onChange={(x) => set('k', x)} items={[{ v: 'rent', label: 'Аренда по действующему договору', sub: 'Заявка в PROCU, без новой закупки' }, { v: 'buy', label: 'Новая закупка', sub: 'Через ИСЭЗ «Самрук-Казына»' }]} /> }],
    init: { k: 'rent' },
    actions: [{ label: 'Оформить', primary: true, dur: 35 * 60000 }],
  }),

  'Б3/3.2.1': () => ({
    title: 'Включить скв. 2117 в график движения бригад ТРС',
    lead: 'Заявка на ремонт поступила автоматически после утверждения дизайна ГНО. Выберите окно в графике бригад.',
    blocks: [
      { h: 'Окна в графике бригад ТРС', icon: 'clock', body: (set, v) => <Options value={v.slot} onChange={(x) => set('slot', x)} items={[
        { v: 'b7', label: 'Бригада ТРС-7 · ближайшее окно, через 2 ч', sub: 'Переезд 6 км · работы на текущей скважине завершаются' },
        { v: 'b3', label: 'Бригада ТРС-3 · следующее окно, завтра утром', sub: 'Переезд 14 км' },
      ]} /> },
      { h: 'ИИ на шаге', icon: 'ai', ai: true },
    ],
    init: { slot: 'b7' },
    actions: [{ label: 'Включить в график', primary: true, data: (v) => ({ brigade: v.slot === 'b7' ? 'ТРС-7' : 'ТРС-3' }) }],
  }),

  'Б3/3.4.1': ({ run }) => ({
    title: 'Назначить бригаду ТРС на скважину',
    lead: `Бригада ${run.data.brigade || 'ТРС-7'} получит назначение и маршрут в ABAI Цифровой мониторинг ТКРС; спецтехника — через ИС УТО.`,
    blocks: [{ h: 'Назначение', icon: 'user', body: <Facts items={[{ l: 'Бригада', v: run.data.brigade || 'ТРС-7' }, { l: 'Скважина', v: '2117' }, { l: 'Начало', v: run.data.brigade === 'ТРС-3' ? 'завтра утром' : 'через 2 ч' }, { l: 'Вид работ', v: 'Смена УЭЦН' }]} /> }],
    actions: [{ label: 'Назначить', primary: true, dur: 15 * 60000 }],
  }),

  'Б3/3.5.1': () => ({
    title: 'Сформировать план работ на ТРС',
    lead: 'План работ собран по шаблону из данных скважины и утверждённого дизайна ГНО.',
    blocks: [{ h: 'Операции', icon: 'list', body: (
      <Table size="small" className="tbl">
        <TableHead><TableRow><TableCell>№</TableCell><TableCell>Операция</TableCell><TableCell className="r">Норма, ч</TableCell></TableRow></TableHead>
        <TableBody>{[['Глушение скважины', 3], ['Подъём УЭЦН', 4], ['Шаблонирование, промывка', 2], ['Спуск УЭЦН ЭЦН5-60-1200', 4.5], ['Пуск и вывод на режим', 2]].map(([o, h], i) => <TableRow><TableCell>{i + 1}</TableCell><TableCell>{o}</TableCell><TableCell className="r">{h}</TableCell></TableRow>)}</TableBody>
      </Table>
    ) }],
    actions: [{ label: 'Утвердить план работ', primary: true }],
  }),

  'Б3/3.6.1': () => ({
    title: 'Выполнить текущий ремонт скважины',
    lead: 'Ход работ поступает с агрегата (АПК ДЭЛ-140/150) в ABAI Цифровой мониторинг ТКРС; наряд-допуск — в ЭНД. Подтвердите завершение работ.',
    blocks: [{ h: 'Ход работ', icon: 'clock', body: (
      <Table size="small" className="tbl">
        <TableHead><TableRow><TableCell>Операция</TableCell><TableCell className="r">Норма, ч</TableCell><TableCell className="r">Факт, ч</TableCell></TableRow></TableHead>
        <TableBody>{[['Глушение скважины', 3, 2.8], ['Подъём УЭЦН', 4, 4.2], ['Шаблонирование, промывка', 2, 1.9], ['Спуск УЭЦН ЭЦН5-60-1200', 4.5, 4.4], ['Пуск', 1, 0.8]].map(([o, n, f]) => <TableRow><TableCell>{o}</TableCell><TableCell className="r">{n}</TableCell><TableCell className="r b">{f}</TableCell></TableRow>)}</TableBody>
      </Table>
    ) }],
    actions: [{ label: 'Подтвердить завершение работ', primary: true, dur: 14.1 * 3600000 }],
  }),

  'Б3/3.8.1': ({ run }) => ({
    title: 'Контроль хода текущего ремонта',
    lead: 'Фактические данные бригады сопоставляются с планом работ автоматически.',
    blocks: [
      { h: 'План и факт', icon: 'clock', body: <Facts items={[{ l: 'Продолжительность', v: '14,1', u: 'ч', d: 'план 14,5 ч', tone: 'ok' }, { l: 'Простои', v: '0', u: 'ч', tone: 'ok' }, { l: 'Операций', v: '5 из 5', tone: 'ok' }]} /> },
      { h: 'ИИ на следующем шаге', icon: 'ai', aiFrom: [[run.proc, '3.9.1']] },
      { h: 'Итог контроля', icon: 'check', body: (set, v) => <Options value={v.dev} onChange={(x) => set('dev', x)} items={[{ v: 'Нет', label: 'Отклонений нет', sub: 'Оформить акт-наряд и сдать скважину' }, { v: 'Да', label: 'Есть отклонения', sub: 'Подготовить корректирующие мероприятия' }]} /> },
    ],
    init: { dev: 'Нет' },
    actions: [{ label: 'Подтвердить', primary: true, choices: (v) => ({ 'Отклонения выявлены?': v.dev }) }],
  }),

  'Б3/3.13': () => ({
    title: 'Сдать скважину в эксплуатацию',
    lead: 'Акт-наряд сформирован системой по факту работ. После подписания НГДУ получит задачу на вывод скважины на режим.',
    blocks: [{ h: 'Акт-наряд', icon: 'doc', body: <Facts items={[{ l: 'Вид ремонта', v: 'ТРС · смена УЭЦН' }, { l: 'Продолжительность', v: '14,1', u: 'ч' }, { l: 'Спущено', v: 'ЭЦН5-60-1200' }]} /> }],
    actions: [{ label: 'Подписать акт сдачи', primary: true, dur: 25 * 60000 }],
  }),

  'Д4/4.9': () => ({
    title: 'Вывести скв. 2117 на режим и зафиксировать параметры',
    lead: 'Параметры поступают по телеметрии ИСУ и замерам АГЗУ. Подтвердите вывод на режим.',
    blocks: [{ h: 'Параметры после пуска', icon: 'pump', body: <Facts items={[
      { l: 'Дебит жидкости', v: '54', u: 'м³/сут', d: 'расчёт 55', tone: 'ok' },
      { l: 'Дебит нефти', v: '6,1', u: 'т/сут', d: 'режим 6,2', tone: 'ok' },
      { l: 'Ток двигателя', v: '31,8', u: 'А', tone: 'ok' },
      { l: 'Давление на приёме', v: '4,1', u: 'МПа' },
    ]} /> }],
    actions: [{ label: 'Подтвердить вывод на режим', primary: true, dur: 6 * 3600000 }],
  }),

  'Д2/2.12': ({ run, s }) => {
    const d2 = run;
    const d4 = chainRun(s, run, 'Д4');
    const b3 = chainRun(s, run, 'Б3');
    const t0 = histOf(d2, '2.2')?.t, t1 = histOf(d2, '2.4.3')?.t, t2 = histOf(d4, '4.5.5')?.t, t3 = histOf(b3, '3.13')?.t, t4 = histOf(d4, '4.9')?.t;
    const after = heroAfter();
    return {
      title: 'Оценить эффективность мероприятия',
      lead: 'Мероприятие на скв. 2117 выполнено. Система сравнила добычу до и после и рассчитала путь от сигнала до результата.',
      blocks: [
        { h: 'Добыча нефти скв. 2117, т/сут', icon: 'prod', body: <LineChart h={210} w={1000} series={[{ name: 'Факт', color: 'var(--accent)', data: after.map((p) => ({ x: p.x, y: p.y || null })), dots: false, area: true }, { name: 'Режим', color: 'var(--ok)', dash: true, data: after.map((p) => ({ x: p.x, y: p.plan })) }]} xFmt={(x) => `${String(x.getDate()).padStart(2, '0')}.${String(x.getMonth() + 1).padStart(2, '0')}`} xTicks={8} yMin={0} marks={[{ i: 29, label: 'отклонение', left: true }, { i: 31, label: 'режим восстановлен', left: true, dy: 24, color: 'var(--ok)' }]} /> },
        { h: 'Путь от сигнала до результата', icon: 'flow', body: <Facts items={[
          { l: 'Сигнал → решение ЦИО', v: t0 && t1 ? fmtDur(t1 - t0) : '—' },
          { l: 'Решение → утверждённый дизайн', v: t1 && t2 ? fmtDur(t2 - t1) : '—' },
          { l: 'Дизайн → скважина сдана', v: t2 && t3 ? fmtDur(t3 - t2) : '—' },
          { l: 'Сигнал → режим восстановлен', v: t0 && t4 ? fmtDur(t4 - t0) : '—', tone: 'ok' },
          { l: 'Добыча восстановлена', v: '+2,3', u: 'т/сут', tone: 'ok' },
        ]} /> },
        { h: 'Извлечённые уроки', icon: 'doc', body: (set, v) => <TextField multiline minRows={3} fullWidth value={v.note} onChange={(e) => set('note', e.target.value)} /> },
      ],
      init: { note: 'Снижение подачи УЭЦН выявлено по совместному снижению тока и дебита. Рекомендация: включить контроль тока в правила раннего выявления.' },
      actions: [{ label: 'Утвердить анализ', primary: true }],
    };
  },
};

// ---------- Общая форма по BPMN ----------
function generic({ run, node, s }) {
  const blocks = [];
  const o = objOf(run.obj);
  const w = WELL[run.obj];
  if (w && w.type === 'prod') {
    blocks.push({ h: `Объект · ${o.name}`, icon: 'pump', body: <Facts items={[{ l: 'Способ', v: w.gno }, { l: 'Дебит нефти', v: fmtNum(wellNow(w, wellStatuses(s)[w.id] || w.status).qO, 1), u: 'т/сут' }, { l: 'Дебит жидкости', v: wellNow(w, wellStatuses(s)[w.id] || w.status).qL, u: 'м³/сут' }, { l: 'Обводнённость', v: w.wc, u: '%' }]} /> });
  } else {
    blocks.push({ h: 'Объект', icon: 'target', body: <div class="sysres"><span class="ic"><Icon n="target" s={15} /></span><div><div class="b">{o.name}</div><div class="xs mu">{o.sub}</div></div></div> });
  }
  blocks.push({ h: 'Сделано системой', icon: 'gear', auto: true });
  blocks.push({ h: 'ИИ на шаге', icon: 'ai', ai: true });
  return {
    title: node.title,
    lead: isSpr() ? `Шаг процесса «${procName(run.proc)}». Исходные данные и документы предыдущих шагов доступны в системе.` : '',
    blocks,
    generic: true,
  };
}

// Специальная форма шага: C1 — сценарий Р4, C2 — сценарий «Отклонение добычи»
function specOf(run, code) {
  const key = `${run.proc}/${code}`;
  if (run.chain === 'C1') return S1[key];
  if (run.chain === 'C2') return S[key];
  return null;
}

export function formFor(ctx) {
  const sp = specOf(ctx.run, ctx.node.code);
  const f = sp ? sp(ctx) : generic(ctx);
  // Решение по развилке после шага
  const dopt = decisionOptions(ctx.run.proc, ctx.node.id);
  if (dopt && !f.actions) {
    const labels = dopt.labels;
    f.decisionGw = dopt.gw;
    f.decisionItems = labels.map((l) => ({ v: l, label: f.decision?.[l]?.label || l, sub: f.decision?.[l]?.sub || '' }));
    f.init = { dec: f.init?.dec || pickDefault(labels), ...(f.init || {}) };
    f.actions = [{ label: 'Принять решение', primary: true, decision: (v) => v.dec }];
  }
  if (!f.actions) f.actions = [{ label: ctx.node.type === 'manualTask' ? 'Подтвердить выполнение' : 'Выполнить', primary: true }];
  return f;
}
const pickDefault = (labels) => labels.find((l) => /^да$/i.test(l)) || labels[0];

export { S as SPECIAL };

// Предметное название задачи: у шагов сквозного сценария — из формы, иначе — из BPMN
export function titleFor(run, node, s) {
  const sp = specOf(run, node.code);
  if (sp) {
    try { return sp({ run, node, s, v: {} }).title; } catch (e) { /* по BPMN */ }
  }
  return node.title;
}
