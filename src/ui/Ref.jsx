import { useState } from 'preact/hooks';
import { Card, Badge, Btn, Avatar, Tabs, Link, Empty, AiBadge, SysChip, RoleTag, Kpi, isSpr } from './kit.jsx';
import { Icon } from './icons.jsx';
import { TWINS, TWIN_ORDER, PROC, PROC_LIST, procName, procStats, AI, AI_STATUS, AI_BY_CODE, AI_META, AI_OWNER, aiProcCode, roleOf, stepSystems, aiOf, isTask, ROLES, DIRS, twinOfProc } from '../data/catalog.js';
import { st, resetDemo, setRole } from '../state.js';
import { route, go } from '../router.js';
import { globalStats } from './Home.jsx';

import { Table, TableHead, TableBody, TableRow, TableCell } from '@mui/material';
export function ProcessesPage() {
  const groups = [...TWIN_ORDER.map((t) => [TWINS[t].name, TWINS[t].procs.filter((c) => PROC[c]), TWINS[t]])];
  const g = globalStats();
  return (
    <div class="page">
      <div class="ph"><div class="grow"><h1>Процессы TO-BE</h1><div class="lead">Целевые процессы АО «Эмбамунайгаз» по схемам BPMN аналитиков (01.12.2026), сгруппированные по цифровым двойникам. Прототип исполняет процессы по этим схемам: шаги, исполнители, развилки и системы.</div></div></div>
      <div class="grid g4" style={{ marginBottom: 18 }}>
        <Kpi label="Схем BPMN" value={PROC_LIST.length} foot="КС4 и КС5 — пока в PDF" />
        <Kpi label="Шагов" value={g.n} foot="задачи всех процессов" />
        <Kpi label="Шагов в информационных системах" value={g.isPct} unit="%" foot="у шага указана система" />
        <Kpi label="Выполняет система" value={g.autoPct} unit="%" foot="сервисные шаги" />
      </div>
      {groups.map(([name, list, T]) => (
        <Card title={<span class="row" style={{ gap: 8 }}><Icon n={T.icon} c={T.color} />{name}</span>} sub={T.tag} pad0 style={{ marginBottom: 16 }}>
          <Table size="small" className="tbl" style={{ marginTop: 10 }}>
            <TableHead><TableRow><TableCell style={{ width: 70 }}>Код</TableCell><TableCell>Процесс</TableCell><TableCell className="r">Шагов</TableCell><TableCell className="r">В системах</TableCell><TableCell className="r">Авто</TableCell><TableCell className="r">ИИ</TableCell><TableCell>Участники</TableCell></TableRow></TableHead>
            <TableBody>
              {list.map((c) => {
                const x = procStats(PROC[c]);
                return (
                  <TableRow className="click" onClick={() => go('/process/' + encodeURIComponent(c))}>
                    <TableCell><span class="bdg info">{c}</span></TableCell>
                    <TableCell><b>{procName(c)}</b><div class="xs mu">{PROC[c].title}</div></TableCell>
                    <TableCell className="r num">{x.steps}</TableCell>
                    <TableCell className="r num">{Math.round((x.inIS / x.steps) * 100)}%</TableCell>
                    <TableCell className="r num">{x.auto}</TableCell>
                    <TableCell className="r num">{x.ai || '—'}</TableCell>
                    <TableCell><div class="row" style={{ gap: 3 }}>{x.roles.map((r) => <Avatar role={r} s={22} />)}</div></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      ))}
    </div>
  );
}

function wrap(text, w) {
  const per = Math.max(8, Math.floor((w - 12) / 5.9));
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const wd of words) {
    if ((cur + ' ' + wd).trim().length > per) { if (cur) lines.push(cur); cur = wd; } else cur = (cur + ' ' + wd).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

export function Bpmn({ p, hi, onPick, scale = 1 }) {
  const minX = Math.min(...p.nodes.map((n) => n.x));
  const maxX = Math.max(...p.nodes.map((n) => n.x + n.w));
  const off = Math.max(0, minX - 70);
  const W = Math.min(p.w, maxX + 60), H = p.h;
  const k = scale === 'fit' ? Math.min(1, 1240 / (W - off)) : scale;
  return (
    <svg width={(W - off) * k} height={H * k} viewBox={`${off} 0 ${W - off} ${H}`} style={{ display: 'block' }}>
      <defs>
        <marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" style={{ fill: '#7d8aa0' }} /></marker>
      </defs>
      <rect x={off} y="0" width={W - off} height={H} fill="var(--card)" stroke="#c9d3e3" />
      {p.lanes.map((l) => {
        const r = roleOf(l.role);
        return (
          <g>
            <rect x={off} y={l.y} width={W - off} height={l.h} fill={l.role === 'ext' ? 'var(--surface)' : '#fff'} stroke="var(--line3)" />
            <rect x={off} y={l.y} width="30" height={l.h} fill={r.color} opacity="0.12" />
            <rect x={off} y={l.y} width="4" height={l.h} fill={r.color} />
            <text transform={`translate(${off + 19} ${l.y + l.h / 2}) rotate(-90)`} text-anchor="middle" font-size="12" font-weight="600" fill="#33435c">{l.name.length > Math.floor(l.h / 7) ? l.name.slice(0, Math.floor(l.h / 7)) + '…' : l.name}</text>
          </g>
        );
      })}
      {p.flows.map((f) => {
        if (!f.wp || f.wp.length < 2) return null;
        const d = f.wp.map((q, i) => `${i ? 'L' : 'M'}${q[0]},${q[1]}`).join('');
        const m = f.wp[0], m2 = f.wp[1];
        return (
          <g>
            <path d={d} fill="none" stroke="var(--mu)" stroke-width="1.3" marker-end="url(#ar)" />
            {f.label && <text x={(m[0] + m2[0]) / 2 + 4} y={(m[1] + m2[1]) / 2 - 4} font-size="10.5" fill="#46566e" font-weight="600">{f.label}</text>}
          </g>
        );
      })}
      {p.nodes.map((n) => {
        if (n.kind === 'task') {
          const r = roleOf(n.role);
          const on = hi && n.code === hi;
          const ai = aiOf(p.code, n.code).length > 0;
          const lines = wrap(n.title, n.w).slice(0, Math.floor((n.h - 10) / 12));
          return (
            <g style={{ cursor: 'pointer' }} onClick={() => onPick && onPick(n.code)}>
              <rect x={n.x} y={n.y} width={n.w} height={n.h} rx="8" fill={on ? 'var(--accent-soft)' : '#fff'} stroke={on ? 'var(--accent)' : r.color} stroke-width={on ? 3 : 1.4} />
              {n.type === 'serviceTask' && <text x={n.x + 5} y={n.y + 12} font-size="11" fill="var(--accent)">⚙</text>}
              {n.type === 'manualTask' && <text x={n.x + 5} y={n.y + 12} font-size="11" fill="var(--warn)">✋</text>}
              {ai && <text x={n.x + n.w - 13} y={n.y + 13} font-size="12" fill="var(--ai)">✦</text>}
              <text x={n.x + n.w / 2} y={n.y + 13} font-size="9.5" fill="var(--mu)" text-anchor="middle" font-weight="700">{n.code}</text>
              {lines.map((ln, i) => <text x={n.x + n.w / 2} y={n.y + 26 + i * 11.5} font-size="10" fill="var(--ink)" text-anchor="middle">{ln}</text>)}
            </g>
          );
        }
        if (n.kind === 'gateway') {
          const cx = n.x + n.w / 2, cy = n.y + n.h / 2, rr = n.w / 2;
          return (
            <g>
              <path d={`M${cx},${cy - rr}L${cx + rr},${cy}L${cx},${cy + rr}L${cx - rr},${cy}Z`} fill="var(--warn-soft)" stroke="#c48a12" stroke-width="1.4" />
              <text x={cx} y={cy + 4} font-size="13" text-anchor="middle" fill="#9a6a08">{n.type === 'parallelGateway' ? '+' : n.type === 'inclusiveGateway' ? '○' : '×'}</text>
              {n.name && wrap(n.name, 150).slice(0, 3).map((ln, i) => <text x={cx} y={n.y - 6 - (Math.min(3, wrap(n.name, 150).length) - 1 - i) * 11} font-size="9.5" fill="#6a5210" text-anchor="middle">{ln}</text>)}
            </g>
          );
        }
        const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
        return (
          <g>
            <circle cx={cx} cy={cy} r={n.w / 2} fill="var(--card)" stroke={n.ev === 'end' ? 'var(--bad)' : n.ev === 'start' ? 'var(--ok)' : 'var(--mu)'} stroke-width={n.ev === 'end' ? 3 : 1.6} />
            {n.ev === 'link' && <text x={cx} y={cy + 4} font-size="11" text-anchor="middle" fill="var(--mu)">➜</text>}
            {n.name && wrap(n.name, 140).slice(0, 3).map((ln, i) => <text x={cx} y={n.y + n.h + 12 + i * 11} font-size="9.5" fill="#46566e" text-anchor="middle">{ln}</text>)}
          </g>
        );
      })}
    </svg>
  );
}

export function ProcessPage({ code }) {
  const p = PROC[code];
  const [scale, setScale] = useState(0.8);
  const hi = route.value.query.step;
  if (!p) return <div class="page"><Empty>Процесс не найден</Empty></div>;
  const x = procStats(p);
  const tw = twinOfProc(code);
  const tasks = p.nodes.filter(isTask).sort((a, b) => a.code.localeCompare(b.code, 'ru', { numeric: true }));
  const pick = (c) => go(`/process/${encodeURIComponent(code)}?step=${encodeURIComponent(c)}`);
  return (
    <div class="page">
      <div class="ph">
        <div class="grow">
          <div class="row" style={{ gap: 8, marginBottom: 8 }}><Badge tone="info">{code}</Badge>{tw && <Badge tone="line">{TWINS[tw].name}</Badge>}<Badge tone="line">{DIRS[p.dir]}</Badge></div>
          <h1>{procName(code)}</h1>
          <div class="lead">{p.title}. Схема TO-BE ЭМГ: {x.steps} шагов, в информационных системах — {Math.round((x.inIS / x.steps) * 100)}%, выполняет система — {x.auto}, ИИ-элементов — {x.ai}.</div>
        </div>
      </div>
      <div class="grid g2" style={{ marginBottom: 18 }}>
        <Card title="Откуда приходит" sub="Входящие смежные процессы">
          <div class="chips">{p.adjacent.in.length ? p.adjacent.in.map((a) => <span class="chip">{a}</span>) : <span class="mu small">Не указаны</span>}</div>
        </Card>
        <Card title="Куда передаёт результат" sub="Исходящие смежные процессы">
          <div class="chips">{p.adjacent.out.length ? p.adjacent.out.map((a) => <span class="chip">{a}</span>) : <span class="mu small">Не указаны</span>}</div>
        </Card>
      </div>
      <Card title="Схема процесса" sub="Дорожки — роли; ⚙ — шаг выполняет система; ✋ — ручная операция; ✦ — ИИ на шаге" pad0 style={{ marginBottom: 18 }}
        right={<div class="zoom">{[['fit', 'Вписать'], [0.8, '80%'], [1, '100%']].map(([z, l]) => <button class={z === scale ? 'on' : ''} onClick={() => setScale(z)}>{l}</button>)}</div>}>
        <div class="bpmn" style={{ maxHeight: 620, marginTop: 12 }}><Bpmn p={p} hi={hi} onPick={pick} scale={scale} /></div>
      </Card>
      <Card title="Шаги" pad0>
        <Table size="small" className="tbl" style={{ marginTop: 10 }}>
          <TableHead><TableRow><TableCell style={{ width: 70 }}>Шаг</TableCell><TableCell>Содержание</TableCell><TableCell>Исполнитель</TableCell><TableCell>Системы</TableCell><TableCell>ИИ</TableCell></TableRow></TableHead>
          <TableBody>
            {tasks.map((n) => (
              <TableRow className="click" onClick={() => pick(n.code)} style={{ background: n.code === hi ? 'var(--hover)' : '' }}>
                <TableCell className="b">{n.code}</TableCell>
                <TableCell>{n.title}<div class="xs mu">{n.type === 'serviceTask' ? 'выполняет система' : n.type === 'manualTask' ? 'ручная операция' : 'действие в системе'}</div></TableCell>
                <TableCell><RoleTag role={n.role} /></TableCell>
                <TableCell><div class="chips">{stepSystems(n).map((s) => <SysChip id={s} />)}</div></TableCell>
                <TableCell>{aiOf(code, n.code).map((a) => <div style={{ marginBottom: 4 }}><a href={`#/ai/${encodeURIComponent(a.code)}`} onClick={(e) => e.stopPropagation()}><AiBadge a={a} full /></a></div>)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

export function AiPage() {
  const [f, setF] = useState('all');
  const keys = ['prod', 'test', 'cfg', 'unk', 'plan'];
  const cnt = (k) => AI.filter((a) => a.st.key === k).length;
  const list = AI.filter((a) => f === 'all' || a.st.key === f);
  const label = Object.fromEntries(Object.values(AI_STATUS).map((x) => [x.key, x.label]));
  return (
    <div class="page">
      <div class="ph"><div class="grow"><h1>ИИ в процессах</h1><div class="lead">Элементы ИИ на шагах целевых процессов ЭМГ: что делает каждый на шаге, кто принимает решение, статус для ЭМГ, паспорт модели и гипотеза эффекта. Источник — ИИ-карта цифрового двойника ЭМГ (KMG Digital, 18–24.11.2026); тексты приведены без изменений.</div></div></div>
      <div class="grid" style={{ gridTemplateColumns: 'repeat(5, 1fr)', marginBottom: 18 }}>
        {keys.map((k) => <Kpi label={label[k]} value={cnt(k)} foot={k === 'prod' ? 'ЦРНС, KMG AI SAP, ЭНД, подбор ГТМ, ПГНО' : k === 'test' ? 'ПиАЭГТМ, УЗ + NUMEX, технологический режим' : ''} />)}
      </div>
      <Card pad0 title="Матрица ИИ × процессы" sub="Строка — карточка элемента" right={<Tabs value={f} onChange={setF} items={[['all', 'Все'], ...keys.map((k) => [k, label[k]])]} />}>
        <Table size="small" className="tbl" style={{ marginTop: 10 }}>
          <TableHead><TableRow><TableCell>Код</TableCell><TableCell>Элемент ИИ</TableCell><TableCell>Класс</TableCell><TableCell>Статус для ЭМГ</TableCell><TableCell>Кто</TableCell><TableCell>Шаги TO-BE</TableCell></TableRow></TableHead>
          <TableBody>
            {list.map((a) => (
              <TableRow className="click" onClick={() => go('/ai/' + encodeURIComponent(a.code))}>
                <TableCell className="b">{a.code}</TableCell>
                <TableCell>{a.name}{a.does && <div class="xs mu">{a.does}</div>}</TableCell>
                <TableCell className="small">{a.cls || '—'}</TableCell>
                <TableCell><AiBadge a={a} /></TableCell>
                <TableCell className="small">{AI_OWNER[a.owner] || a.who}</TableCell>
                <TableCell className="small">{a.steps}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

const Row2 = ({ l, children }) => (children ? <div class="small" style={{ marginBottom: 9 }}><div class="mu xs b" style={{ textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 2 }}>{l}</div>{children}</div> : null);

export function AiCard({ code }) {
  const a = AI_BY_CODE[code];
  if (!a) return <div class="page"><Empty>Элемент не найден</Empty></div>;
  const pas = a.pass, h = a.hyp;
  const verd = a.verdict && AI_META.verd[a.verdict];
  return (
    <div class="page">
      <div class="ph">
        <span class="av" style={{ width: 52, height: 52, borderRadius: 14, background: 'var(--ai)' }}><Icon n="ai" s={26} c="#fff" /></span>
        <div class="grow">
          <div class="row wrap" style={{ gap: 8, marginBottom: 6 }}>
            <span class="bdg info">{a.code}</span><AiBadge a={a} />{a.cls && <span class="bdg line">{a.cls}</span>}
            <span class="bdg line">{AI_OWNER[a.owner] || a.who}</span>{verd && <span class="bdg line">Рекомендация карты: {verd.n}</span>}
          </div>
          <h1>{a.name}</h1>
          {(pas?.full || a.does) && <div class="lead">{pas?.full ? `${pas.full}. ` : ''}{a.does || ''}</div>}
        </div>
      </div>
      <div class="grid g2" style={{ marginBottom: 18 }}>
        <Card title="Какое решение поддерживает">
          <Row2 l="Решение">{a.dec}</Row2>
          <Row2 l="Результат">{a.out && a.out.join(' · ')}</Row2>
          <Row2 l="Данные">{a.src && a.src.map(([t, s2]) => <div>{t} <span class="mu">— {s2}</span></div>)}</Row2>
          {!a.dec && !a.out && !a.src && <span class="small mu">В источнике не указано</span>}
        </Card>
        <Card title="Где реализовано">
          <Row2 l="ABAI">{a.abai}</Row2>
          <Row2 l="Nedra">{a.ned}</Row2>
          <Row2 l="Системы ДЗО">{a.sys}</Row2>
          {!a.abai && !a.ned && !a.sys && <span class="small mu">В источнике не указано</span>}
        </Card>
      </div>
      <Card title="Шаги целевых процессов" sub="Что делает ИИ на каждом шаге — по схемам TO-BE в разметке ИИ-карты" pad0 style={{ marginBottom: 18 }}>
        <Table size="small" className="tbl" style={{ marginTop: 10 }}>
          <TableHead><TableRow><TableCell>Шаг</TableCell><TableCell>Что делает ИИ</TableCell><TableCell>Класс</TableCell><TableCell>Решает</TableCell></TableRow></TableHead>
          <TableBody>
            {(a.stepInfo || []).map((x) => {
              const pc = aiProcCode(x.p);
              return (
                <TableRow>
                  <TableCell style={{ minWidth: 230 }}>{PROC[pc] ? <a href={`#/process/${encodeURIComponent(pc)}?step=${encodeURIComponent(x.num)}`}><b>{pc} {x.num}</b></a> : <b>{pc} {x.num}</b>}<div class="xs mu">{x.name}</div></TableCell>
                  <TableCell>{x.act || <span class="mu">описание в источнике отсутствует</span>}{x.note && x.note !== x.act && <div class="xs mu" style={{ marginTop: 4 }}>Примечание аналитиков: {x.note}</div>}</TableCell>
                  <TableCell className="small">{x.cls}</TableCell>
                  <TableCell className="small">{(x.who || []).join(', ') || x.lane}</TableCell>
                </TableRow>
              );
            })}
            {!(a.stepInfo || []).length && <TableRow><TableCell colSpan="4" className="mu">{a.nostep || a.steps}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
      <div class="grid g2" style={{ marginBottom: 18 }}>
        {pas ? (
          <Card title="Паспорт модели" sub="Как работает: данные → модель → результат">
            <Row2 l="Функция">{pas.func}</Row2>
            <Row2 l="Входные данные">{(pas.inputs || []).map((x) => <div style={{ marginBottom: 3 }}>{x.t} <span class="mu">— {x.s}</span>{x.d && <div class="xs mu">{x.d}</div>}</div>)}</Row2>
            <Row2 l="Подготовка">{pas.prep && pas.prep.map((x) => <div style={{ marginBottom: 3 }}>{x.t}<div class="xs mu">{x.d}</div></div>)}</Row2>
            <Row2 l="Модель">{pas.model && <div>{pas.model.t}<div class="xs mu">{pas.model.d}</div></div>}</Row2>
            <Row2 l="Результат">{(pas.outputs || []).map((x) => <div>{x.t}{x.d && <span class="mu"> — {x.d}</span>}</div>)}</Row2>
            <Row2 l="Решение">{pas.decision && <div>{pas.decision.t}<div class="xs mu">{pas.decision.d}</div></div>}</Row2>
            <Row2 l="Ограничение">{pas.lim}</Row2>
          </Card>
        ) : <Card title="Паспорт модели"><span class="small mu">Паспорт по элементу в источнике не составлен.</span></Card>}
        <div class="col" style={{ gap: 18 }}>
          {pas?.eff && (
            <Card title="Эффект">
              <Row2 l="Ожидаемый">{pas.eff.exp}</Row2>
              <Row2 l="Как измерять">{pas.eff.measure}</Row2>
              <Row2 l={pas.eff.kind === 'Публично' ? 'Подтверждено публично' : 'Подтверждение'}>{pas.eff.ev}</Row2>
            </Card>
          )}
          {h ? (
            <Card title="Гипотеза эффекта" sub="Цели — экспертная оценка KMG Digital">
              <p style={{ fontSize: 15, marginBottom: 10 }}><b>{h.h}</b></p>
              {a.updn && <div class="row wrap" style={{ gap: 8, marginBottom: 10 }}><span class="bdg ok">▲ {a.updn[0]}</span><span class="bdg bad">▼ {a.updn[1]}</span></div>}
              <Row2 l="Показатель">{h.m}</Row2>
              <Row2 l="База">{h.base}</Row2>
              <Row2 l="Цель">{h.tgt}</Row2>
              <Row2 l="Ранний признак">{h.lead}</Row2>
              <Row2 l="Как проверить">{h.exp}</Row2>
              <Row2 l="Когда остановить">{h.kill}</Row2>
            </Card>
          ) : <Card title="Гипотеза эффекта"><span class="small mu">Гипотеза по элементу в источнике не сформулирована.</span></Card>}
          {a.q && a.q.length > 0 && (
            <Card title="Открытые вопросы">
              <div class="col" style={{ gap: 6 }}>{a.q.map((x) => <div class="row small" style={{ alignItems: 'flex-start' }}><Icon n="info" s={15} c="var(--warn)" />{x}</div>)}</div>
            </Card>
          )}
        </div>
      </div>
      <p class="xs mu">Источник: {AI_META.source}. Тексты приведены без изменений.</p>
    </div>
  );
}

export function AboutPage() {
  return (
    <div class="page">
      <div class="ph"><div class="grow"><h1>О системе</h1><div class="lead">Прототип информационной системы «Цифровой двойник актива» на платформе ABAI для АО «Эмбамунайгаз».</div></div></div>
      <div class="grid g2">
        <Card title="Цель системы">
          <div class="col" style={{ gap: 10, fontSize: 14.5 }}>
            <p><b>Управление добычей от потенциала актива.</b> Система ежедневно раскладывает недобор к плану и потери к потенциалу по причинам и владельцам, ведёт каждое отклонение от причины до решения, исполнения и проверки эффекта и передаёт проверенные эффекты в планирование (программа ГТМ, бизнес-план).</p>
            <p>Участники — ЦИО, департаменты ЭМГ, НГДУ, КМГ, КМГИ, подрядчики, проектный институт — работают с одними числами и передают друг другу решения внутри системы.</p>
          </div>
        </Card>
        <Card title="Методика: потенциал, план, потери">
          <div class="col" style={{ gap: 8, fontSize: 14 }}>
            <p><b>Потенциал скважины</b> — дебит нефти по утверждённому техрежиму (утверждается к 4-му числу) с поправкой на текущее падение; для скважин с ТМС или эхолотом — проверка по притоку при допустимом забойном давлении. Изменение потенциала вручную — только с причиной и согласованием. Потенциал считается по действующему фонду; бездействующий фонд — возможность, а не потеря.</p>
            <p><b>План</b> = плановый потенциал − нормативные потери (ПРС по МРП, КРС и ГТМ по программе, ГДИС и ППР, плановые отключения).</p>
            <p><b>Факт</b> = фактический потенциал − фактические потери; потери разложены по кодам полностью, мелкие — отдельной строкой «ниже порога реагирования».</p>
            <p><b>Недобор к плану</b> = (потенциал факт − потенциал план) − (потери факт − норматив). Первое слагаемое — база, ГТМ, ввод; второе — потери сверх норматива по категориям.</p>
            <p class="mu small">Темп потерь, т/сут — сейчас; потери, т — за период. Расхождение оперативной и товарной добычи — качество учёта, не потеря.</p>
          </div>
        </Card>
        {isSpr() && <Card title="Источники">
          <div class="col" style={{ gap: 10, fontSize: 14 }}>
            <div class="row" style={{ alignItems: 'flex-start' }}><Icon n="doc" /><div><b>Целевые процессы ЭМГ TO-BE</b><div class="mu small">Схемы BPMN аналитиков, 01.12.2026: геология, разработка, бурение и ВСР, добыча, капитальное строительство. Шаги, исполнители, развилки, системы и документы — из схем.</div></div></div>
            <div class="row" style={{ alignItems: 'flex-start' }}><Icon n="ai" /><div><b>ИИ-карта цифрового двойника ЭМГ</b><div class="mu small">KMG Digital, 18–24.11.2026: состав двойников, ЦИО, матрица ИИ × процессы и статусы для ЭМГ, данные пилотного месторождения.</div></div></div>
            <div class="row" style={{ alignItems: 'flex-start' }}><Icon n="info" /><div><b>Демонстрационные данные</b><div class="mu small">Расположение скважин, замеры, номера, оборудование и сроки — демонстрационные. Число скважин и оснащённость телеметрией Восточного Молдабека — по ИИ-карте.</div></div></div>
          </div>
        </Card>}
        {isSpr() && <Card title="Демонстрация">
          <div class="col" style={{ gap: 12 }}>
            <p class="small">Все числа демонстрационные и сведены в один баланс отчётных суток 09.12 (данные на 10.12 08:38). Сквозные сценарии: блок 3 — недокомпенсация закачки (ЦИО → департаменты → подрядчик КРС → ЦИО), скв. 2117 — снижение подачи УЭЦН, очередь ремонтов по потерям, проверка эффекта скв. 1342.</p>
            <div class="row wrap">
              <Btn kind="primary" icon="play" onClick={() => { resetDemo(); setRole('cio'); go('/'); }}>Начать сценарий заново</Btn>
              <Btn icon="reset" onClick={() => { resetDemo(); go('/'); }}>Сбросить демонстрационные данные</Btn>
            </div>
          </div>
        </Card>}
        <Card title="Платформа">
          <div class="chips">{['ABAI БД 2.0', 'КХД', 'ABAI ЦД добычи', 'ABAI Подбор ГНО', 'ABAI Цифровой мониторинг ТКРС', 'ABAI Цифровое бурение', 'ABAI ЦРНС 2.0', 'ABAI УЗ 2.0', 'ABAI ПиАЭГТМ 2.0', 'ABAI Наземная инфраструктура', 'ABAI Целостность трубопроводов'].map((x) => <span class="chip abai">{x}</span>)}</div>
          <p class="small mu" style={{ marginTop: 12 }}>Все модули — веб-приложения в едином портале; вход — через корпоративную учётную запись.</p>
        </Card>
      </div>
    </div>
  );
}
