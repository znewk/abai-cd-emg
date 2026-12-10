import { useState, useEffect } from 'preact/hooks';
import { Icon, Logo } from './icons.jsx';
import { Avatar, fmtWhen, fmtDate, fmtTime, Btn } from './kit.jsx';
import { ROLES, ROLE_ORDER, TWINS, TWIN_ORDER } from '../data/catalog.js';
import { st, role, setRole, myTasks, myNotes, markRead, toasts, dropToast, refMode, setRefMode, themeMode, setTheme, toast } from '../state.js';
import { signal } from '@preact/signals';
import { route, go, href } from '../router.js';
import { FIELD, WELL } from '../data/field.js';
import { Toolbar, ScopeSelect, openObj } from './Module.jsx';
import { titleFor } from './forms.jsx';
import { inboxFor, WORKS } from '../data/works.js';

const ZOOMS = [1, 1.15, 1.3];

// Навигация как в модулях ABAI: горизонтальная, с группами выпадающих ссылок (один уровень)
function navFor(r, n) {
  if (r === 'contractor') return [
    { id: 'home', label: 'Мои заявки', to: '/' },
    { id: 'inbox', label: 'Входящие', to: '/inbox', cnt: n },
    { id: 'objects', label: 'Мои объекты', to: '/objects' },
    { id: 'about', label: 'О системе', to: '/about' },
  ];
  return [
    { id: 'home', label: 'Рабочий стол', to: '/' },
    { id: 'inbox', label: 'Входящие', to: '/inbox', cnt: n },
    { id: 'works', label: 'Работы', to: '/works', also: ['/work', '/order', '/task', '/run', '/chain'] },
    { id: 'an', label: 'Аналитика актива', children: [
      { to: '/losses', icon: 'prod', label: 'Потери и потенциал', hint: 'где теряем добычу и выручку' },
      { to: '/actions', icon: 'target', label: 'Возможности', hint: 'что сделать в первую очередь' },
      { to: '/repairs', icon: 'pump', label: 'Ремонты и бригады', hint: 'график ТКРС, очередь' },
      { to: '/efficiency', icon: 'clock', label: 'Эффективность процессов', hint: 'циклы и задержки' },
    ] },
    { id: 'tw', label: 'Цифровые двойники', children: [
      ...TWIN_ORDER.map((t) => ({ to: '/twin/' + t, icon: TWINS[t].icon, label: TWINS[t].name, color: TWINS[t].color })),
      { sep: true },
      { to: '/twin/data', icon: 'data', label: 'Единые данные', hint: 'качество и полнота' },
    ] },
    { id: 'asset', label: 'Актив', children: [
      { to: '/field', icon: 'map', label: 'Карта актива 3D' },
      { to: '/objects', icon: 'pump', label: 'Реестр объектов', also: ['/object'] },
    ] },
    { id: 'ref', label: 'Справочно', children: refMode.value
      ? [{ to: '/processes', icon: 'list', label: 'Процессы TO-BE', also: ['/process'] }, { to: '/ai', icon: 'ai', label: 'ИИ в процессах' }, { to: '/about', icon: 'info', label: 'О системе' }]
      : [{ to: '/about', icon: 'info', label: 'О системе' }] },
  ];
}
const onPath = (p, it) => (it.to === '/' ? p === '/' : [it.to, ...(it.also || [])].some((x) => p === x || p.startsWith(x + '/')));

function Nav() {
  const r = role.value;
  const p = route.value.path;
  const n = inboxFor(st.value, r).length;
  const [open, setOpen] = useState(null);
  useEffect(() => { const f = () => setOpen(null); window.addEventListener('click', f); return () => window.removeEventListener('click', f); }, []);
  useEffect(() => setOpen(null), [p]);
  return (
    <nav class="abai-navigation" aria-label="Разделы системы">
      {navFor(r, n).map((it) => it.children ? (
        <div class="abai-navigation__group">
          <button type="button" class={`abai-navigation__trigger ${it.children.some((c) => c.to && onPath(p, c)) ? 'abai-navigation__trigger--active' : ''}`} aria-expanded={open === it.id}
            onClick={(e) => { e.stopPropagation(); setOpen(open === it.id ? null : it.id); }}>
            {it.label}<span class={`abai-navigation__chevron ${open === it.id ? 'is-open' : ''}`}>▾</span>
          </button>
          {open === it.id && (
            <div class="abai-navigation__popper" onClick={(e) => e.stopPropagation()}>
              {it.children.map((c) => c.sep ? <div class="abai-navigation__sep" /> : (
                <a class={`abai-navigation__menu-link ${onPath(p, c) ? 'abai-navigation__item--active' : ''}`} href={href(c.to)} onClick={() => setOpen(null)}>
                  <span style={{ display: 'inline-flex', color: c.color }}><Icon n={c.icon} s={15} /></span>{c.label}{c.hint && <small>{c.hint}</small>}
                </a>
              ))}
            </div>
          )}
        </div>
      ) : (
        <a class={`abai-navigation__link ${onPath(p, it) ? 'abai-navigation__link--active' : ''}`} href={href(it.to)}>{it.label}{it.cnt > 0 && <span class="abai-navigation__cnt">{it.cnt}</span>}</a>
      ))}
    </nav>
  );
}

export const railOpen = signal(false);

function Notes({ onClose }) {
  // Уведомления — только о поручениях (первый шаг поручения) и шагах вне сквозных работ
  const ns = myNotes.value.filter((n) => {
    const run = st.value.runs[n.runId];
    if (!run || !run.chain) return true;
    const nd = nodeOf(run.proc, n.nodeId);
    return Object.values(WORKS[run.chain].acts).some((a) => a.do[0] === `${run.proc}:${nd?.code}`);
  });
  const s = st.value;
  return (
    <div class="pop" onClick={(e) => e.stopPropagation()}>
      <div class="hd"><b>Уведомления</b><Btn kind="ghost" size="sm" onClick={() => markRead(ns.map((n) => n.id))}>Отметить прочитанными</Btn></div>
      <div class="lst">
        {ns.length === 0 && <div class="empty">Новых уведомлений нет</div>}
        {ns.slice(0, 30).map((n) => {
          const run = s.runs[n.runId];
          return (
            <div class={`n ${n.read ? '' : 'unread'}`} onClick={() => { markRead([n.id]); onClose(); const run = s.runs[n.runId]; go(run && run.chain ? (role.value === 'contractor' ? '/' : `/work/${run.chain}`) : `/task/${n.runId}/${n.nodeId}`); }}>
              <span class="ticon" style={{ width: 30, height: 30 }}><Icon n="tasks" s={15} /></span>
              <div class="grow">
                <div class="b">{run && run.chain ? (Object.values(WORKS[run.chain].acts).find((a) => a.do[0] === `${run.proc}:${nodeOf(run.proc, n.nodeId)?.code}`)?.title || n.text) : `Поручение: ${run && nodeOf(run.proc, n.nodeId) ? titleFor(run, nodeOf(run.proc, n.nodeId), s) : n.text}`}</div>
                <div class="xs mu">{run?.title} · {fmtWhen(n.t, s.clock)}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RoleSwitch({ onClose, zoom, setZoom }) {
  const s = st.value;
  return (
    <div class="pop" style={{ width: 380 }} onClick={(e) => e.stopPropagation()}>
      <div class="hd" style={{ gap: 8 }}><b class="grow">Роль и настройки</b>
        <div class="abai-segmented-control abai-segmented-control--small" title="Масштаб интерфейса для большого экрана">
          {ZOOMS.map((z) => <button type="button" class={`abai-segmented-control__option ${z === zoom ? 'abai-segmented-control__option--active' : ''}`} onClick={() => setZoom(z)}>{Math.round(z * 100)}%</button>)}
        </div>
      </div>
      <div class="lst">
        {ROLE_ORDER.map((k) => {
          const cnt = Object.values(s.runs).reduce((a, r) => a + (r.status === 'active' ? r.tokens.filter((t) => !t.join && !t.wait && nodeRole(r, t) === k).length : 0), 0);
          return (
            <div class="rolei" onClick={() => { setRole(k); onClose(); go('/'); }}>
              <Avatar role={k} s={32} />
              <div class="grow"><div class="b">{ROLES[k].name}</div><div class="xs mu ell">{ROLES[k].org}</div></div>
              {cnt > 0 && <span class="bdg info">{cnt}</span>}
              {k === role.value && <Icon n="check" s={16} c="var(--accent)" />}
            </div>
          );
        })}
        <div class="rolei" onClick={() => { setRole(null); onClose(); go('/'); }}>
          <span class="ticon" style={{ width: 32, height: 32 }}><Icon n="out" s={16} /></span><div class="b">Выйти</div>
        </div>
      </div>
    </div>
  );
}
import { nodeOf } from '../engine/exec.js';
const nodeRole = (r, t) => nodeOf(r.proc, t.n)?.role;

export function Header() {
  const [pop, setPop] = useState(null);
  const [zoom, setZoom] = useState(Number(localStorage.getItem('emg-zoom') || 1));
  const r = ROLES[role.value];
  const unread = myNotes.value.filter((n) => !n.read).length;
  const s = st.value;
  useEffect(() => {
    const f = () => setPop(null);
    window.addEventListener('click', f);
    return () => window.removeEventListener('click', f);
  }, []);
  useEffect(() => { const ap = document.querySelector('.app2'); if (ap) ap.style.zoom = zoom; localStorage.setItem('emg-zoom', zoom); }, [zoom]);
  return (
    <header class="ahead">
      <a class="brand" href={href('/')} title="Рабочий стол"><Logo s={28} /><div><b>ABAI</b><span>ЦД актива</span></div></a>
      <span class="vsep" />
      <Nav />
      <div class="right">
        <ScopeSelect />
        <label class="search"><Icon n="search" s={13} /><input placeholder="Скважина №" onKeyDown={(e) => { if (e.key === 'Enter') { const v = e.target.value.replace(/\D/g, ''); if (v && WELL['w' + v]) { openObj('w' + v); e.target.value = ''; } else if (v) toast({ role: role.value, title: `Скважина ${v} не найдена`, text: 'Фонд месторождения: скв. 101–472', ms: 4000 }); } }} /></label>
        <label class={`tgl ${refMode.value ? 'on' : ''}`} title="Справка: коды и шаги регламента, источники данных, примечания аналитиков, подсказки" onClick={(e) => { e.preventDefault(); setRefMode(!refMode.value); }}><span class="sw" />Справка</label>
        <button class="ibtn" title={themeMode.value === 'dark' ? 'Светлая тема' : 'Тёмная тема'} onClick={() => setTheme(themeMode.value === 'dark' ? 'light' : 'dark')}>
          {themeMode.value === 'dark'
            ? <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
            : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>}
        </button>
        <div style={{ position: 'relative' }}>
          <button class="ibtn" title="Уведомления" onClick={(e) => { e.stopPropagation(); setPop(pop === 'n' ? null : 'n'); }}><Icon n="bell" />{unread > 0 && <span class="badge">{unread}</span>}</button>
          {pop === 'n' && <Notes onClose={() => setPop(null)} />}
        </div>
        <div style={{ position: 'relative' }}>
          <button class="me" onClick={(e) => { e.stopPropagation(); setPop(pop === 'r' ? null : 'r'); }} style={{ background: 'transparent' }}>
            <Avatar role={role.value} s={28} />
            <div style={{ textAlign: 'left' }}><b>{r.name}</b><span>{fmtDate(s.clock)} · {fmtTime(s.clock)}</span></div>
            <Icon n="chevd" s={14} />
          </button>
          {pop === 'r' && <RoleSwitch onClose={() => setPop(null)} zoom={zoom} setZoom={setZoom} />}
        </div>
      </div>
    </header>
  );
}

// Шапка простой страницы (без панели модуля) — AbaiToolbar с крошками
export function PageBar({ crumbs }) {
  const c = [['ЭМГ · ' + FIELD.short, '/'], ...crumbs.map((x, i) => [x[0], i < crumbs.length - 1 ? x[1] : null])];
  return <div class="pg-toolbar"><Toolbar crumbs={c.length > 1 ? c : [['Рабочий стол']]} badge={{ label: 'Онлайн', tone: 'ok' }} /></div>;
}

export function Toasts() {
  return (
    <div class="toasts">
      {toasts.value.map((t) => (
        <div class="toast">
          <Avatar role={t.role} s={28} />
          <div class="grow">
            <div class="t">{t.title}</div>
            {t.text && <div class="s">{t.text}</div>}
            <div class="row" style={{ gap: 8 }}>
              {t.action && <Btn kind="primary" size="sm" onClick={() => { dropToast(t.id); t.action(); }}>{t.actionLabel}</Btn>}
              <Btn size="sm" onClick={() => dropToast(t.id)}>Закрыть</Btn>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
