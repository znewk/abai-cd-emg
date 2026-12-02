import { useState, useEffect } from 'preact/hooks';
import { Icon, Logo } from './icons.jsx';
import { Avatar, fmtWhen, fmtDate, fmtTime, Btn } from './kit.jsx';
import { ROLES, ROLE_ORDER, TWINS, TWIN_ORDER } from '../data/catalog.js';
import { st, role, setRole, myTasks, myNotes, markRead, toasts, dropToast, refMode, setRefMode } from '../state.js';
import { route, go, href } from '../router.js';
import { FIELD } from '../data/field.js';
import { titleFor } from './forms.jsx';
import { inboxFor, WORKS } from '../data/works.js';

const ZOOMS = [1, 1.15, 1.3];

function menuFor(r) {
  const work = [
    ['/', 'home', 'Рабочий стол'],
    ['/inbox', 'tasks', 'Входящие', 'tasks'],
    ['/works', 'flow', 'Работы'],
  ];
  if (r === 'contractor') {
    return [['Рабочее место', [['/', 'pump', 'Мои заявки'], ['/inbox', 'tasks', 'Входящие', 'tasks']]], ['Объекты', [['/objects', 'map', 'Мои объекты']]], ['Справочно', [['/about', 'info', 'О системе']]]];
  }
  return [
    ['Рабочее место', work],
    ['Цифровые двойники', [
      ...TWIN_ORDER.map((t) => ['/twin/' + t, TWINS[t].icon, TWINS[t].name, null, TWINS[t].color]),
      ['/twin/data', 'data', 'Единые данные'],
    ]],
    ['Актив', [['/field', 'map', 'Карта актива 3D'], ['/objects', 'pump', 'Объекты']]],
    ['Справочно', refMode.value ? [['/processes', 'list', 'Процессы TO-BE'], ['/ai', 'ai', 'ИИ в процессах'], ['/about', 'info', 'О системе']] : [['/about', 'info', 'О системе']]],
  ];
}

export function Sidebar() {
  const r = role.value;
  const p = route.value.path;
  const n = inboxFor(st.value, r).length;
  const isOn = (to) => (to === '/' ? p === '/' : p === to || p.startsWith(to + '/'));
  return (
    <aside class="side">
      <div class="brand">
        <Logo />
        <div><b>ABAI · ЦД Актива</b><span>АО «Эмбамунайгаз»</span></div>
      </div>
      <nav>
        {menuFor(r).map(([sec, items]) => (
          <div>
            <div class="sec">{sec}</div>
            {items.map(([to, ic, label, cnt, color]) => (
              <a class={`it ${isOn(to) ? 'on' : ''}`} href={href(to)}>
                {color ? <span style={{ color: isOn(to) ? '#fff' : color }}><Icon n={ic} /></span> : <Icon n={ic} />}
                <span>{label}</span>
                {cnt === 'tasks' && n > 0 && <span class="cnt">{n}</span>}
              </a>
            ))}
          </div>
        ))}
      </nav>
      <div class="foot">ИС «Цифровой двойник актива»<br />{refMode.value ? 'Прототип · демонстрационные данные' : 'версия 0.1'}</div>
    </aside>
  );
}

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

function RoleSwitch({ onClose }) {
  const s = st.value;
  return (
    <div class="pop" style={{ width: 380 }} onClick={(e) => e.stopPropagation()}>
      <div class="hd"><b>Сменить роль</b></div>
      <div class="lst">
        {ROLE_ORDER.map((k) => {
          const cnt = Object.values(s.runs).reduce((a, r) => a + (r.status === 'active' ? r.tokens.filter((t) => !t.join && !t.wait && nodeRole(r, t) === k).length : 0), 0);
          return (
            <div class="rolei" onClick={() => { setRole(k); onClose(); go('/'); }}>
              <Avatar role={k} s={32} />
              <div class="grow"><div class="b">{ROLES[k].name}</div><div class="xs mu ell">{ROLES[k].org}</div></div>
              {cnt > 0 && <span class="bdg info">{cnt}</span>}
              {k === role.value && <Icon n="check" s={16} c="#1f5fd1" />}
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
import { TextField, InputAdornment, Switch, FormControlLabel, ToggleButtonGroup, ToggleButton, Badge as MBadge, IconButton } from '@mui/material';
const nodeRole = (r, t) => nodeOf(r.proc, t.n)?.role;

export function Topbar({ crumbs = [] }) {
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
  useEffect(() => { const ap = document.querySelector('.app'); if (ap) ap.style.zoom = zoom; localStorage.setItem('emg-zoom', zoom); }, [zoom]);
  return (
    <header class="top">
      <div class="crumbs">
        <a href={href('/')}>ЦД Актива</a>
        {crumbs.map((c, i) => <><Icon n="chev" s={14} />{i === crumbs.length - 1 ? <b class="ell">{c[0]}</b> : <a href={href(c[1])}>{c[0]}</a>}</>)}
      </div>
      <div class="sp" />
      <TextField size="small" placeholder="Номер скважины" sx={{ width: 220, '& .MuiInputBase-root': { bgcolor: '#f1f4f9' } }}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><Icon n="search" s={16} /></InputAdornment> } }}
        onKeyDown={(e) => { if (e.key === 'Enter') { const v = e.target.value.replace(/\D/g, ''); if (v) go('/object/w' + v); } }} />
      <div class="asset"><Icon n="map" s={16} /><div><small>Актив</small> <b>ЭМГ · {FIELD.short}</b></div></div>
      <div class="clock" title="Время демонстрации"><Icon n="clock" s={16} />{fmtDate(s.clock)} <b>{fmtTime(s.clock)}</b></div>
      <FormControlLabel control={<Switch size="small" checked={refMode.value} onChange={(e) => setRefMode(e.target.checked)} />} label="Справка" title="Справка: коды и шаги регламента, источники данных, примечания аналитиков, подсказки" sx={{ mr: 0, '& .MuiFormControlLabel-label': { fontSize: 13.5, fontWeight: 600, color: '#3f4f68' } }} />
      <ToggleButtonGroup size="small" exclusive value={zoom} onChange={(e, v) => v && setZoom(v)} title="Масштаб интерфейса для большого экрана" sx={{ '& .MuiToggleButton-root': { px: 1.2, py: 0.4, fontSize: 12.5 } }}>
        {ZOOMS.map((z) => <ToggleButton value={z}>{Math.round(z * 100)}%</ToggleButton>)}
      </ToggleButtonGroup>
      <div style={{ position: 'relative' }}>
        <button class="ibtn" onClick={(e) => { e.stopPropagation(); setPop(pop === 'n' ? null : 'n'); }}><Icon n="bell" />{unread > 0 && <span class="badge">{unread}</span>}</button>
        {pop === 'n' && <Notes onClose={() => setPop(null)} />}
      </div>
      <div style={{ position: 'relative' }}>
        <button class="me" onClick={(e) => { e.stopPropagation(); setPop(pop === 'r' ? null : 'r'); }} style={{ background: 'transparent' }}>
          <Avatar role={role.value} s={36} />
          <div style={{ textAlign: 'left' }}><b>{r.name}</b><span>{r.org.split('·').pop().trim()}</span></div>
          <Icon n="chevd" s={16} />
        </button>
        {pop === 'r' && <RoleSwitch onClose={() => setPop(null)} />}
      </div>
    </header>
  );
}

export function Toasts() {
  return (
    <div class="toasts">
      {toasts.value.map((t) => (
        <div class="toast">
          <Avatar role={t.role} s={36} />
          <div class="grow">
            <div class="t">{t.title}</div>
            {t.text && <div class="s">{t.text}</div>}
            <div class="row" style={{ gap: 8 }}>
              {t.action && <Btn kind="primary" size="sm" onClick={() => { dropToast(t.id); t.action(); }}>{t.actionLabel}</Btn>}
              <Btn size="sm" style={{ background: 'transparent', color: '#c3d3f2', borderColor: 'rgba(255,255,255,.2)' }} onClick={() => dropToast(t.id)}>Закрыть</Btn>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
