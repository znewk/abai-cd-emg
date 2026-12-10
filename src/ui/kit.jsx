import { useState } from 'preact/hooks';
// Базовые компоненты интерфейса на MUI
import { Stack } from '@mui/material';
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

// AbaiTag: tone ok / warn / bad / info / ai / teal / muted / line
const TAG = { ok: 'success', warn: 'warning', bad: 'danger', info: 'primary', ai: 'purple', teal: 'teal', muted: 'neutral', line: 'outline', '': 'neutral' };
export const Badge = ({ tone = '', children, title, dot }) => (
  <span class={`abai-tag abai-tag--${TAG[tone] || 'neutral'}`} title={title}>{dot && <span class="abai-tag__dot" />}{children}</span>
);

// AbaiButton: kind primary / soft / ghost / danger / success / warn / teal / ai
const BTN = { primary: 'primary', soft: 'primary', ghost: 'text', danger: 'danger', success: 'success', ok: 'success', warn: 'warning', teal: 'teal', ai: 'purple', '': 'neutral' };
export function Btn({ kind = '', size = '', icon, children, onClick, href: h, disabled, title, style, active, block, class: cls = '' }) {
  const c = `abai-button abai-button--${BTN[kind] || 'neutral'} abai-button--${size === 'sm' ? 'small' : size === 'lg' ? 'large' : 'default'}${active ? ' abai-button--active' : ''}${block ? ' abai-button--block' : ''}${children == null || children === false ? ' abai-button--icon-only' : ''} ${cls}`;
  const ic = icon ? <Icon n={icon} s={size === 'sm' ? 12 : 14} /> : null;
  return h
    ? <a class={c} href={h} title={title} style={style} onClick={onClick}>{ic}{children}</a>
    : <button type="button" class={c} onClick={onClick} disabled={disabled} title={title} style={style}>{ic}{children}</button>;
}

export function Avatar({ role, s = 34 }) {
  const r = roleOf(role);
  return <span class="av" style={{ width: s, height: s, background: r.color, fontSize: s * 0.36, borderRadius: Math.round(s * 0.26) }}>{r.ini || 'ВН'}</span>;
}

export function RoleTag({ role }) {
  const r = roleOf(role);
  return <span class="abai-tag abai-tag--outline"><span class="abai-tag__dot" style={{ background: r.color }} />{r.name}</span>;
}

// AbaiKpiCard: подпись, значение с единицей, мета-строка (дельта, полоса, описание)
const KV = { bad: 'danger', ok: 'success', warn: 'warning', info: 'primary', ai: 'purple', teal: 'teal' };
const KD = { bad: 'negative', ok: 'positive', warn: 'warning' };
export function AKpi({ v, u, l, chip, bar, barColor, ft, tone, onClick, href: h, icon, size, sel }) {
  const variant = KV[tone] || 'neutral';
  const cls = `abai-kpi-card abai-kpi-card--${variant} abai-kpi-card--${size || 'default'} abai-kpi-card--delta-${KD[chip?.tone] || 'neutral'}${onClick || h ? ' abai-kpi-card--click' : ''}${sel ? ' abai-kpi-card--sel' : ''}`;
  const body = (
    <>
      <div class="abai-kpi-card__header">
        {icon && <span class="abai-kpi-card__icon"><Icon n={icon} s={14} /></span>}
        <div class="abai-kpi-card__label" title={typeof l === 'string' ? l : undefined}>{l}</div>
      </div>
      <div class="abai-kpi-card__value-row"><span class="abai-kpi-card__value">{v}</span>{u && <span class="abai-kpi-card__unit">{u}</span>}</div>
      {(chip || bar != null || ft) && (
        <div class="abai-kpi-card__meta">
          {chip && <span class="abai-kpi-card__delta">{chip.t}</span>}
          {bar != null && <span class="abai-kpi-card__bar"><i style={{ width: `${Math.max(2, Math.min(100, bar * 100))}%`, background: barColor }} /></span>}
          {ft && <span class="abai-kpi-card__description" style={{ flex: bar == null ? 1 : 'none', maxWidth: bar == null ? undefined : '55%' }} title={typeof ft === 'string' ? ft : undefined}>{ft}</span>}
        </div>
      )}
    </>
  );
  return h ? <a class={cls} href={'#' + h}>{body}</a> : <article class={cls} onClick={onClick}>{body}</article>;
}
export const KStrip = ({ children, n }) => <div class="kstrip" style={{ gridTemplateColumns: `repeat(${n || children.length}, minmax(0,1fr))` }}>{children}</div>;

export function Kpi({ label, value, unit, foot, tone = '', children, href: h, go: goLabel }) {
  return <AKpi v={value} u={unit} l={label} ft={foot} tone={tone} chip={tone ? { t: tone === 'bad' ? '▼' : tone === 'ok' ? '▲' : '●', tone } : null} href={h} />;
}

// AbaiDropdown: триггер «подпись: значение» и выпадающее меню
export function FilterPill({ icon = 'layers', label, value, items, onChange }) {
  const [open, setOpen] = useState(false);
  const cur = items ? items.find((x) => x[0] === value) : null;
  return (
    <div class={`abai-dropdown fpill ${open ? 'abai-dropdown--open' : ''}`} onBlur={() => setTimeout(() => setOpen(false), 150)}>
      <button type="button" class="abai-dropdown__trigger" onClick={() => items && setOpen(!open)} style={{ cursor: items ? 'pointer' : 'default' }}>
        <span class="abai-dropdown__trigger-icon"><Icon n={icon} s={13} /></span>
        {label && <span class="abai-dropdown__trigger-label">{label}</span>}
        <span class="abai-dropdown__trigger-value">{cur ? cur[1] : value}</span>
        {items && <span class="abai-dropdown__chevron">▼</span>}
      </button>
      {open && <div class="abai-dropdown__popper">{items.map(([k, l]) => <button type="button" class={`abai-dropdown__item ${k === value ? 'abai-dropdown__item--active' : ''}`} onClick={(e) => { e.stopPropagation(); onChange(k); setOpen(false); }}>{l}</button>)}</div>}
    </div>
  );
}

// AbaiSegmentedControl
export function Tabs({ items, value, onChange, size = 'small', full }) {
  return (
    <div class={`abai-segmented-control abai-segmented-control--${size === 'small' ? 'default' : size}${full ? ' abai-segmented-control--full-width' : ''}`} role="radiogroup">
      {items.map(([k, label]) => <button type="button" role="radio" aria-checked={k === value} class={`abai-segmented-control__option ${k === value ? 'abai-segmented-control__option--active' : ''}`} onClick={() => onChange(k)}>{label}</button>)}
    </div>
  );
}

// AbaiTabs: линейные вкладки с индикатором
export function LineTabs({ items, value, onChange, dense }) {
  return (
    <div class={`abai-tabs ${dense ? 'abai-tabs--dense' : ''}`} role="tablist">
      {items.map(([k, label, badge]) => <button type="button" role="tab" class={`abai-tabs__item ${k === value ? 'abai-tabs__item--active' : ''}`} onClick={() => onChange(k)}>{label}{badge != null && <span class="abai-tag abai-tag--warning">{badge}</span>}</button>)}
    </div>
  );
}

// AbaiToggle
export const Toggle = ({ on, onChange, label, title }) => (
  <label class={`abai-toggle ${on ? 'abai-toggle--on' : ''}`} title={title} onClick={(e) => { e.preventDefault(); onChange(!on); }}>
    <span class="abai-toggle__track" />{label && <span>{label}</span>}
  </label>
);

// AbaiAlert
const AL = { ok: 'success', warn: 'warning', bad: 'danger', info: 'primary', '': 'primary' };
export const Alert = ({ tone = 'info', title, children, icon = 'i' }) => (
  <div class={`abai-alert abai-alert--${AL[tone] || 'primary'}`}>
    <span class="abai-alert__icon">{icon}</span>
    <div class="grow">{title && <p class="abai-alert__title">{title}</p>}{children && <div class="abai-alert__description">{children}</div>}</div>
  </div>
);

const USER_AI = { prod: 'ИИ · в эксплуатации', test: 'ИИ · опытная эксплуатация', cfg: 'ИИ · настраивается для ЭМГ' };
export function AiBadge({ a, full }) {
  const st0 = a.st || AI_STATUS[a.status];
  const st = refMode.value || !USER_AI[st0.key] ? st0 : { ...st0, label: USER_AI[st0.key] };
  const tone = st.tone === 'ok' ? 'ok' : st.tone === 'info' ? 'info' : st.tone === 'warn' ? 'warn' : 'muted';
  return <span title={`${a.name} — ${st.label}`}><Badge tone={tone}><span class="row" style={{ gap: 4 }}><Icon n="ai" s={12} />{full ? `${a.name} · ${st.label}` : st.label}</span></Badge></span>;
}

export function SysChip({ id }) {
  const s = SYSTEMS[id];
  if (!s) return null;
  const abai = s.group === 'abai' || s.group === 'data';
  return <span class={`abai-tag ${abai ? 'abai-tag--primary' : 'abai-tag--outline'}`} title={s.desc || ''}><Icon n={abai ? (s.group === 'data' ? 'data' : 'layers') : s.group === 'field' ? 'pump' : 'ext'} s={12} />{sysLabel(id)}</span>;
}

export const DocChip = ({ name }) => <span class="abai-tag abai-tag--outline"><Icon n="doc" s={12} />{name}</span>;

export function Empty({ children }) { return <div class="abai-empty-state empty">{children}</div>; }

export function Progress({ v }) { return <div class="progress"><i style={{ width: `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%` }} /></div>; }

export const Link = ({ to, children, class: c, style }) => {
  if (c && /\bbtn\b/.test(c)) {
    const kind = /primary/.test(c) ? 'primary' : /ghost/.test(c) ? 'ghost' : /soft/.test(c) ? 'soft' : '';
    return <Btn kind={kind} size={/\bsm\b/.test(c) ? 'sm' : ''} href={href(to)} style={style}>{children}</Btn>;
  }
  return <a href={href(to)} class={c} style={style}>{children}</a>;
};

export { Stack };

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
