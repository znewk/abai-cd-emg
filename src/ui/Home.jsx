import { Card, Kpi, Badge, Btn, Avatar, Link, Empty, fmtWhen, fmtNum, Progress, RoleTag, Spr, isSpr } from './kit.jsx';
import { Icon } from './icons.jsx';
import { Field3D } from './Field3D.jsx';
import { TaskRow } from './Tasks.jsx';
import { ROLES, SYSTEMS, sysLabel, modulesOfRole, procsOfRole, procName, PROC, procStats, AI } from '../data/catalog.js';
import { st, role, myTasks } from '../state.js';
import { runsOfRole, nodeOf } from '../engine/exec.js';
import { fieldStats, FIELD } from '../data/field.js';
import { chainStages, chainTasks, p4State } from './chain.js';
import { CHAINS, objOf } from '../data/story.js';
import { go } from '../router.js';
import { titleFor } from './forms.jsx';

export function Greeting() {
  const r = ROLES[role.value];
  return (
    <div class="ph">
      <Avatar role={role.value} s={52} />
      <div class="grow">
        <h1>Рабочий стол · {r.name}</h1>
        <div class="lead">{r.org}{isSpr() ? `. ${r.desc}` : ''}</div>
      </div>
    </div>
  );
}

export function ChainCard({ compact }) {
  const s = st.value;
  const c = chainStages(s);
  const tasks = chainTasks(s);
  const ch = CHAINS.C1;
  return (
    <Card title={<span class="row" style={{ gap: 8 }}><Icon n="flow" s={18} c="var(--accent)" />{isSpr() ? `Сквозной сценарий · ${ch.title}` : ch.title}</span>}
      sub={c.finished ? 'Завершено: эффект мероприятий оценён' : isSpr() ? 'Процессы Р4 → Б3 → Р4 связаны: каждый следующий шаг запускается автоматически' : objOf(ch.obj).sub}
      right={<Btn kind="soft" size="sm" icon="arrow" href="#/chain">Ход работ</Btn>}>
      <div class="row" style={{ gap: 10, marginBottom: 14 }}>
        <div class="grow"><Progress v={c.done / c.total} /></div>
        <span class="small b num">{c.done} из {c.total}</span>
      </div>
      <div class="col" style={{ gap: 2 }}>
        {c.stages.map((x, i) => (
          <div class="row" style={{ padding: '6px 0', opacity: x.done || x.cur ? 1 : 0.55 }}>
            <span class="av" style={{ width: 26, height: 26, borderRadius: 13, fontSize: 12, background: x.done ? 'var(--ok)' : x.cur ? 'var(--accent)' : '#c7d1e0' }}>
              {x.done ? <Icon n="check" s={14} c="#fff" w={2.4} /> : i + 1}
            </span>
            <div class="grow">
              <div class="b" style={{ fontSize: 14, color: x.cur ? 'var(--accent-ink)' : '' }}>{x.title}</div>
              {!compact && <div class="xs mu">{x.who}</div>}
            </div>
            {x.cur && <Badge tone="info">сейчас</Badge>}
          </div>
        ))}
      </div>
      {tasks.length > 0 && (
        <div style={{ marginTop: 12, borderTop: '1px solid var(--line2)', paddingTop: 12 }} class="col gap6">
          {tasks.map((t) => (
            <div class="row">
              <Avatar role={t.node.role} s={28} />
              <div class="grow small"><b>{ROLES[t.node.role]?.name}</b> <span class="mu">· {titleFor(t.run, t.node, s)}</span></div>
              {t.node.role === role.value
                ? <Btn kind="primary" size="sm" onClick={() => go(`/task/${t.run.id}/${t.node.id}`)}>Открыть</Btn>
                : <Btn size="sm" onClick={() => go(`/task/${t.run.id}/${t.node.id}`)}>Смотреть</Btn>}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function kpis(r, s) {
  // Блок 3 (сценарий Р4): компенсация отбора и пластовое давление меняются по ходу мероприятий
  const p4 = p4State(s);
  const comp = p4.k >= 1 ? { label: 'Компенсация отбора · блок 3', value: '102', unit: '%', foot: 'было 84% · мероприятия ППД выполнены', tone: 'ok' }
    : { label: 'Компенсация отбора · блок 3', value: '84', unit: '%', foot: 'норматив ≥ 100%', tone: 'bad' };
  comp.href = '/object/blk3'; comp.go = 'Блок 3';
  const presK = p4.k >= 1 ? { label: 'Пластовое давление · блок 3', value: '9,6', unit: 'МПа', foot: 'было 8,9 · рост', tone: 'ok' }
    : { label: 'Пластовое давление · блок 3', value: '8,9', unit: 'МПа', foot: 'начальное 12,2 · снижение 11 месяцев', tone: 'bad' };
  presK.href = '/object/blk3'; presK.go = 'Блок 3';
  const f = fieldStats();
  const plan = Math.round(f.qO * 1.024);
  const prod = { label: 'Добыча нефти за сутки', value: fmtNum(f.qO), unit: 'т', foot: `${fmtNum(((f.qO - plan) / plan) * 100, 1)}% к плану · план ${fmtNum(plan)} т`, tone: 'bad' };
  const warn = { label: 'Отклонения режима', value: f.warn, foot: 'выявлены автоматически · ЦД добычи' };
  const rep = { label: 'Скважины в ремонте', value: f.repair, foot: `фонд ${f.prod} добывающих · ${f.inj} нагнетательных` };
  const isu = { label: 'Телеметрия ИСУ', value: '371', unit: 'из 372', foot: 'датчики давления — 27 скважин', tone: '' };
  const steps = globalStats();
  switch (r) {
    case 'cio': return [prod, comp, presK, warn];
    case 'dzo': return [prod, { label: 'Ждут решения департаментов', value: myTasks.value.length, foot: 'согласования и утверждения' }, comp, presK];
    case 'ngdu': return [{ label: 'Фонд в работе', value: f.work, unit: `из ${f.prod}`, foot: FIELD.ngdu }, warn, isu, { label: 'Замеры дебита', value: 'АГЗУ', foot: 'автоматически, раз в 5 минут' }];
    case 'kmg': if (!isSpr()) return [prod, comp, presK, rep];
      return [prod, { label: 'Процессов в целевой модели', value: 26, foot: '24 схемы BPMN получены, КС4 и КС5 — в PDF' }, { label: 'Шагов в информационных системах', value: steps.isPct, unit: '%', foot: `автоматически — ${steps.autoPct}% шагов` }, { label: 'ИИ работает для ЭМГ', value: AI.filter((a) => a.st.key === 'prod').length, unit: `из ${AI.length}`, foot: 'по матрице ИИ × процессы' }];
    case 'kmgi': return [{ label: 'Экспертизы в работе', value: myTasks.value.length, foot: 'модели, дизайны, проекты' }, { label: 'Модели на сопровождении', value: 2, foot: 'ИМА и ГГДМ В. Молдабек' }, { label: 'ИИ-элементов в TO-BE', value: AI.length, foot: 'по матрице KMG Digital' }, { label: 'Работают для ЭМГ', value: AI.filter((a) => a.st.key === 'prod').length, foot: 'ЦРНС, ПГНО, подбор ГТМ, KMG AI SAP, ЭНД' }];
    case 'contractor': return [{ label: 'Мои задачи', value: myTasks.value.length, foot: 'планы работ, экспертизы, отчёты' }, { label: 'Объекты в работе', value: 3, foot: 'скв. 1342, 1405, 4521' }, { label: 'Суточные сводки', value: 'Онлайн', foot: 'данные бурения и ремонта — автоматически' }, { label: 'Акты на оформлении', value: 0, foot: 'АВР — по факту из системы' }];
    default: return [{ label: 'Мои задачи', value: myTasks.value.length, foot: 'модели и проекты' }, { label: 'ГГДМ В. Молдабек', value: 'Адаптация', foot: 'актуализация 2026' }, { label: 'Техпроекты', value: 1, foot: 'скв. 4530' }, { label: 'Передача в ABAI', value: 'Карты', foot: 'наборы карт и параметров' }];
  }
}

export function globalStats() {
  let n = 0, is = 0, au = 0;
  for (const p of Object.values(PROC)) { const x = procStats(p); n += x.steps; is += x.inIS; au += x.auto; }
  return { n, isPct: Math.round((is / n) * 100), autoPct: Math.round((au / n) * 100) };
}

export function ModuleTiles({ r, limit = 8 }) {
  const mods = modulesOfRole(r).slice(0, limit);
  return (
    <div class="grid g2" style={{ gap: 10 }}>
      {mods.map(({ id, n }) => {
        const s = SYSTEMS[id];
        const tw = s.twin;
        return (
          <a class="tile" href={tw ? `#/twin/${tw}` : '#/twin/data'}>
            <span class="ic" style={{ background: s.group === 'data' ? '#eaf6f1' : 'var(--accent-soft)', color: s.group === 'data' ? 'var(--ok)' : 'var(--accent)' }}><Icon n={s.group === 'data' ? 'data' : 'layers'} /></span>
            <div class="grow"><b>{s.name}</b><span class="clamp2">{isSpr() ? <>{s.nedra ? `(${s.nedra}) · ` : ''}{n} {n === 1 ? 'шаг' : n < 5 ? 'шага' : 'шагов'} моих процессов</> : s.desc}</span></div>
          </a>
        );
      })}
    </div>
  );
}

export function Home() {
  const s = st.value;
  const r = role.value;
  const tasks = myTasks.value;
  const runs = runsOfRole(s, r).filter((x) => x.status === 'active');
  const showField = ['cio', 'dzo', 'ngdu', 'kmg'].includes(r);
  return (
    <div class="page">
      <Greeting />
      <div class="grid g21" style={{ marginBottom: 18 }}>
        <Card title="Ждёт моего действия" sub={tasks.length ? `${tasks.length} ${tasks.length === 1 ? 'задача' : tasks.length < 5 ? 'задачи' : 'задач'} · сначала поступившие раньше` : ''} pad0
          right={<Link to="/tasks" class="btn ghost sm">Все задачи <Icon n="arrow" s={14} /></Link>}>
          <div style={{ marginTop: 10 }}>
            {tasks.length === 0 && <Empty>Задач нет. Новые задачи придут автоматически, когда процесс дойдёт до вашего шага.</Empty>}
            {tasks.slice(0, 6).map((t) => <TaskRow t={t} />)}
          </div>
        </Card>
        <ChainCard compact={false} />
      </div>
      <div class="grid g4" style={{ marginBottom: 18 }}>
        {kpis(r, s).map((k) => <Kpi {...k} />)}
      </div>
      <div class="grid g21" style={{ marginBottom: 18 }}>
        {showField ? (
          <Card title={`Мой актив · ${FIELD.name}`} sub={['cio', 'dzo'].includes(r) ? 'Блок 3: карта изобар на кровле пласта, ячейки заводнения и межскважинные связи' : 'Скважины, сеть сбора и пласт — цветом показано состояние'} pad0
            right={<Link to="/field" class="btn ghost sm">Открыть карту <Icon n="arrow" s={14} /></Link>}>
            <div style={{ padding: '12px 14px 14px' }}>{['cio', 'dzo'].includes(r) ? <Field3D mode="blk" focus="blk" layer="pres" presK={p4State(s).k} cells height={430} /> : <Field3D mode="prod" height={430} />}</div>
          </Card>
        ) : (
          <Card title="Процессы с моим участием" sub="Экземпляры, в которых я выполнял или выполняю шаги" pad0>
            <RunList runs={runs} />
          </Card>
        )}
        <Card title="Мои модули" sub={isSpr() ? "Продукты ABAI, которые используются на моих шагах процессов TO-BE" : "Продукты ABAI, с которыми я работаю"}>
          <ModuleTiles r={r} limit={8} />
        </Card>
      </div>
      <div class={`grid ${isSpr() ? 'g2' : ''}`}>
        {showField && <Card title="Процессы с моим участием" sub="Экземпляры, в которых я выполнял или выполняю шаги" pad0><RunList runs={runs} /></Card>}
        {isSpr() && <Card title="Мои процессы по регламенту" sub="Процессы TO-BE, в которых у роли есть шаги" pad0>
          <div class="list" style={{ marginTop: 8 }}>
            {procsOfRole(r).map((code) => {
              const p = PROC[code];
              const my = p.nodes.filter((n) => n.kind === 'task' && n.role === r).length;
              return (
                <a class="li" href={`#/process/${encodeURIComponent(code)}`}>
                  <span class="bdg info" style={{ minWidth: 46, justifyContent: 'center' }}>{code}</span>
                  <div class="grow"><div class="t">{procName(code)}</div><div class="s">{my} {my === 1 ? 'шаг' : my < 5 ? 'шага' : 'шагов'} роли из {procStats(p).steps}</div></div>
                  <Icon n="chev" s={16} c="var(--mu2)" />
                </a>
              );
            })}
          </div>
        </Card>}
      </div>
    </div>
  );
}

export function RunList({ runs }) {
  const s = st.value;
  if (!runs.length) return <Empty>Нет активных процессов</Empty>;
  return (
    <div class="list" style={{ marginTop: 8 }}>
      {runs.map((run) => {
        const cur = run.tokens.filter((k) => !k.join).map((k) => nodeOf(run.proc, k.n)).filter(Boolean);
        return (
          <a class="li" href={run.chain ? `#/work/${run.chain}` : `#/run/${run.id}`}>
            <Spr><span class="bdg info" style={{ minWidth: 46, justifyContent: 'center' }}>{run.proc}</span></Spr>
            {!isSpr() && <span class="ticon" style={{ width: 32, height: 32 }}><Icon n="flow" s={16} /></span>}
            <div class="grow">
              <div class="t">{run.title}</div>
              <div class="s ell">{run.status === 'done' ? 'Завершён' : cur.length ? 'Сейчас: ' + cur.map((n) => `${ROLES[n.role]?.short || ''} — ${n.title}`).join('; ') : ''}</div>
            </div>
            <Spr>{run.chain && <Badge tone="ai">сквозной сценарий</Badge>}</Spr>
            <Icon n="chev" s={16} c="var(--mu2)" />
          </a>
        );
      })}
    </div>
  );
}
