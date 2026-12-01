import { Icon } from './icons.jsx';
import { roleOf, AI_STATUS, sysLabel, SYSTEMS } from '../data/catalog.js';
import { href } from '../router.js';
import { refMode } from '../state.js';

// Показывать только в режиме «Справка»
export const Spr = ({ children }) => (refMode.value ? children : null);
export const isSpr = () => refMode.value;

export function Card({ title, sub, right, children, class: cls = '', pad0, style, id }) {
  return (
    <section class={`card ${pad0 ? 'pad0' : ''} ${cls}`} style={style} id={id}>
      {(title || right) && (
        <div class="hd">
          <div class="grow">
            {title && <h3>{title}</h3>}
            {sub && <div class="sub">{sub}</div>}
          </div>
          {right}
        </div>
      )}
      <div class="bd">{children}</div>
    </section>
  );
}

export const Badge = ({ tone = '', children, title }) => <span class={`bdg ${tone}`} title={title}>{children}</span>;

export function Btn({ kind = '', size = '', icon, children, onClick, href: h, disabled, title, style }) {
  const cls = `btn ${kind} ${size}`;
  const inner = <>{icon && <Icon n={icon} s={16} />}{children}</>;
  if (h) return <a class={cls} href={h} title={title} style={style}>{inner}</a>;
  return <button class={cls} onClick={onClick} disabled={disabled} title={title} style={style}>{inner}</button>;
}

export function Avatar({ role, s = 34 }) {
  const r = roleOf(role);
  return <span class="av" style={{ width: s, height: s, background: r.color, fontSize: s * 0.36, borderRadius: s * 0.3 }}>{r.ini || 'ВН'}</span>;
}

export function RoleTag({ role }) {
  const r = roleOf(role);
  return <span class="bdg line"><span class="dot" style={{ background: r.color }} />{r.name}</span>;
}

export function Kpi({ label, value, unit, foot, tone = '', children, href: h, go: goLabel }) {
  const body = (
    <div class="card kpi">
      <div class="l">{label}</div>
      <div class="v num">{value}{unit && <small>{unit}</small>}</div>
      {foot && <div class={`f ${tone}`}>{foot}</div>}
      {h && goLabel && <div class="go">{goLabel} →</div>}
      {children}
    </div>
  );
  return h ? <a class="kpi-link" href={'#' + h}>{body}</a> : body;
}

export function Tabs({ items, value, onChange }) {
  return (
    <div class="tabs">
      {items.map(([k, label]) => <button class={k === value ? 'on' : ''} onClick={() => onChange(k)}>{label}</button>)}
    </div>
  );
}

const USER_AI = { prod: 'ИИ · в эксплуатации', test: 'ИИ · опытная эксплуатация', cfg: 'ИИ · настраивается для ЭМГ' };
export function AiBadge({ a, full }) {
  const st0 = a.st || AI_STATUS[a.status];
  const st = refMode.value || !USER_AI[st0.key] ? st0 : { ...st0, label: USER_AI[st0.key] };
  return (
    <span class={`bdg ${st.tone === 'ok' ? 'ok' : st.tone === 'info' ? 'info' : st.tone === 'warn' ? 'warn' : 'muted'}`} title={`${a.name} — ${st.label}`}>
      <Icon n="ai" s={12} />{full ? `${a.name} · ${st.label}` : st.label}
    </span>
  );
}

export function SysChip({ id }) {
  const s = SYSTEMS[id];
  if (!s) return null;
  return (
    <span class={`chip ${s.group === 'abai' || s.group === 'data' ? 'abai' : ''}`} title={s.desc || ''}>
      <Icon n={s.group === 'abai' ? 'layers' : s.group === 'data' ? 'data' : s.group === 'field' ? 'pump' : 'ext'} s={14} />{sysLabel(id)}
    </span>
  );
}

export const DocChip = ({ name }) => <span class="chip doc"><Icon n="doc" s={14} />{name}</span>;

export function Empty({ children }) { return <div class="empty">{children}</div>; }

export function Progress({ v }) { return <div class="progress"><i style={{ width: `${Math.round(v * 100)}%` }} /></div>; }

export const Link = ({ to, children, class: c, style }) => <a href={href(to)} class={c} style={style}>{children}</a>;

// ---------- Форматирование ----------
const pad = (n) => String(n).padStart(2, '0');
export const fmtTime = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const fmtDate = (t) => { const d = new Date(t); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`; };
export function fmtWhen(t, now) {
  const d = new Date(t), n = new Date(now);
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(n) - day(d)) / 86400000);
  if (diff === 0) return `сегодня ${fmtTime(t)}`;
  if (diff === 1) return `вчера ${fmtTime(t)}`;
  if (diff === -1) return `завтра ${fmtTime(t)}`;
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${fmtTime(t)}`;
}
export function fmtDur(ms) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} мин`;
  const h = Math.floor(m / 60), mm = m % 60;
  if (h < 24) return mm ? `${h} ч ${mm} мин` : `${h} ч`;
  const d = Math.floor(h / 24), hh = h % 24;
  return hh ? `${d} сут ${hh} ч` : `${d} сут`;
}
export const fmtNum = (v, d = 0) => (v == null ? '—' : Number(v).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d }));
export function plural(n, a, b, c) {
  const m = Math.abs(n) % 100, k = m % 10;
  if (m > 10 && m < 20) return c;
  if (k > 1 && k < 5) return b;
  if (k === 1) return a;
  return c;
}
