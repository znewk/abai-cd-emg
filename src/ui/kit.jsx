// Базовые компоненты интерфейса на MUI
import { Paper, Box, Typography, Chip, Button, Avatar as MAvatar, ToggleButton, ToggleButtonGroup, LinearProgress, Stack } from '@mui/material';
import { Icon } from './icons.jsx';
import { roleOf, AI_STATUS, sysLabel, SYSTEMS } from '../data/catalog.js';
import { href } from '../router.js';
import { refMode } from '../state.js';

// Показывать только в режиме «Справка»
export const Spr = ({ children }) => (refMode.value ? children : null);
export const isSpr = () => refMode.value;

export function Card({ title, sub, right, children, class: cls = '', pad0, style, id }) {
  return (
    <Paper component="section" variant="outlined" className={`card ${pad0 ? 'pad0' : ''} ${cls}`} style={style} id={id}>
      {(title || right) && (
        <div class="hd">
          <div class="grow">
            {title && <Typography component="h3" variant="h6" sx={{ fontSize: 16, fontWeight: 650 }}>{title}</Typography>}
            {sub && <Typography variant="body2" color="text.secondary" sx={{ fontSize: 13 }}>{sub}</Typography>}
          </div>
          {right}
        </div>
      )}
      <div class="bd">{children}</div>
    </Paper>
  );
}

// tone: ok / warn / bad / info / ai / muted / line
const TONE = { ok: 'success', warn: 'warning', bad: 'error', info: 'primary', ai: 'secondary', muted: 'default', line: 'default', '': 'default' };
export const Badge = ({ tone = '', children, title }) => (
  <Chip size="small" title={title} label={children} color={TONE[tone] || 'default'} variant={tone === 'line' || tone === 'muted' || tone === '' ? 'outlined' : 'filled'}
    sx={{ fontWeight: 600, height: 22, fontSize: 12, ...(tone && tone !== 'line' && tone !== 'muted' && tone !== '' ? { bgcolor: `${TONE[tone]}.soft`, color: `${TONE[tone]}.dark` } : {}) }} />
);

export function Btn({ kind = '', size = '', icon, children, onClick, href: h, disabled, title, style }) {
  const variant = kind === 'primary' ? 'contained' : kind === 'ghost' ? 'text' : kind === 'soft' ? 'soft' : 'outlined';
  const props = {
    variant: variant === 'soft' ? 'contained' : variant, color: kind === 'danger' ? 'error' : 'primary', disableElevation: variant === 'soft',
    size: size === 'sm' ? 'small' : size === 'lg' ? 'large' : 'medium', startIcon: icon ? <Icon n={icon} s={16} /> : undefined,
    onClick, disabled, title, style,
    sx: { whiteSpace: 'nowrap', ...(variant === 'soft' ? { bgcolor: 'primary.soft', color: 'primary.dark', '&:hover': { bgcolor: '#dbe7fc' } } : {}), ...(variant === 'outlined' ? { borderColor: 'divider', color: 'text.primary', bgcolor: '#fff' } : {}) },
  };
  return h ? <Button component="a" href={h} {...props}>{children}</Button> : <Button {...props}>{children}</Button>;
}

export function Avatar({ role, s = 34 }) {
  const r = roleOf(role);
  return <MAvatar variant="rounded" sx={{ width: s, height: s, bgcolor: r.color, fontSize: s * 0.36, fontWeight: 700, borderRadius: `${s * 0.3}px` }}>{r.ini || 'ВН'}</MAvatar>;
}

export function RoleTag({ role }) {
  const r = roleOf(role);
  return <Chip size="small" variant="outlined" label={r.name} icon={<Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: r.color, ml: '8px !important' }} />} sx={{ fontWeight: 600 }} />;
}

export function Kpi({ label, value, unit, foot, tone = '', children, href: h, go: goLabel }) {
  const body = (
    <Paper variant="outlined" className="card kpi" sx={h ? { transition: 'box-shadow .15s', '&:hover': { boxShadow: 3, borderColor: '#bcd0ef' } } : undefined}>
      <div class="l">{label}</div>
      <div class="v num">{value}{unit && <small>{unit}</small>}</div>
      {foot && <div class={`f ${tone}`}>{foot}</div>}
      {h && goLabel && <div class="go">{goLabel} →</div>}
      {children}
    </Paper>
  );
  return h ? <a class="kpi-link" href={'#' + h}>{body}</a> : body;
}

// Сегментный переключатель
export function Tabs({ items, value, onChange, size = 'small' }) {
  return (
    <ToggleButtonGroup exclusive size={size} value={value} onChange={(e, v) => v != null && onChange(v)} className="mtabs">
      {items.map(([k, label]) => <ToggleButton value={k}>{label}</ToggleButton>)}
    </ToggleButtonGroup>
  );
}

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
  return <Chip size="small" title={s.desc || ''} label={sysLabel(id)} variant={abai ? 'filled' : 'outlined'} icon={<Icon n={abai ? (s.group === 'data' ? 'data' : 'layers') : s.group === 'field' ? 'pump' : 'ext'} s={14} />}
    sx={{ fontWeight: 550, ...(abai ? { bgcolor: 'primary.soft', color: 'primary.dark', '& svg': { color: 'primary.main' } } : {}) }} />;
}

export const DocChip = ({ name }) => <Chip size="small" variant="outlined" label={name} icon={<Icon n="doc" s={14} />} sx={{ fontWeight: 550, bgcolor: '#fff' }} />;

export function Empty({ children }) { return <Typography className="empty" variant="body2" color="text.secondary">{children}</Typography>; }

export function Progress({ v }) { return <LinearProgress variant="determinate" value={Math.round(v * 100)} sx={{ height: 8, borderRadius: 99 }} />; }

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
