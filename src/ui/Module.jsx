// Модульный макет ABAI: AbaiSidebar (контекст модуля) → AbaiToolbar (крошки, статус, режимы) → рабочая область.
// Плюс общие элементы оболочки: AbaiMarquee (лента отклонений), AbaiDrawer (карточка объекта), AbaiTreeSelect (объект).
import { useState, useEffect } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Icon } from './icons.jsx';
import { fmtNum } from './kit.jsx';
import { go, href } from '../router.js';
import { st } from '../state.js';
import { WELL, BLOCKS, FIELD, GEO } from '../data/field.js';
import { wellStatuses, wellNow, STATUS_LABEL } from './Field3D.jsx';
import { STATUS_COLOR } from '../three/scene.js';

const TONE = { ok: 'success', warn: 'warning', bad: 'danger', info: 'primary', ai: 'purple', teal: 'teal' };
const tone = (t) => TONE[t] || t || 'neutral';

// ---------- Свернуть / развернуть боковую панель модуля ----------
export const sideOpen = signal(localStorage.getItem('emg-side') !== '0');
const toggleSide = () => { sideOpen.value = !sideOpen.value; localStorage.setItem('emg-side', sideOpen.value ? '1' : '0'); };

// ---------- AbaiSidebarSection ----------
export function SideSection({ title, subtitle, count, stats, items, onItem, tabs, action, collapsible = true, open: open0 = true, children }) {
  const [open, setOpen] = useState(open0);
  return (
    <section class={`abai-sidebar-section ${open ? '' : 'abai-sidebar-section--collapsed'}`}>
      <header class="abai-sidebar-section__header">
        {collapsible && <button type="button" class="abai-sidebar-section__toggle" onClick={() => setOpen(!open)} aria-expanded={open}>›</button>}
        <div class="abai-sidebar-section__heading">
          <h3 class="abai-sidebar-section__title">{title}</h3>
          {subtitle && <p class="abai-sidebar-section__subtitle">{subtitle}</p>}
        </div>
        {count != null && <span class="abai-sidebar-section__count">{count}</span>}
      </header>
      {open && (
        <div class="abai-sidebar-section__body">
          {stats && stats.length > 0 && (
            <div class="abai-sidebar-section__stats">
              {stats.map((x) => (
                <div class={`abai-sidebar-section__stat abai-sidebar-section__stat--${tone(x.tone)} ${x.onClick ? 'click' : ''}`} onClick={x.onClick} title={x.hint}>
                  <span class="abai-sidebar-section__stat-label">{x.label}</span>
                  <strong class="abai-sidebar-section__stat-value">{x.value}{x.unit && <span class="abai-sidebar-section__stat-unit"> {x.unit}</span>}</strong>
                </div>
              ))}
            </div>
          )}
          {items && items.length > 0 && (
            <div class={`abai-sidebar-section__items ${tabs ? 'abai-sidebar-section__items--tabs' : ''}`}>
              {items.map((x) => (
                <button type="button" disabled={x.disabled} title={x.hint}
                  class={`abai-sidebar-section__item abai-sidebar-section__item--${tone(x.tone)} ${x.active ? 'abai-sidebar-section__item--active' : ''} ${tabs ? 'tab' : ''}`}
                  onClick={() => (x.onClick ? x.onClick() : onItem && onItem(x.id))}>
                  {x.dot && <span class="dot" style={{ width: 7, height: 7, background: x.dot }} />}
                  {x.icon && <Icon n={x.icon} s={14} />}
                  <span class="abai-sidebar-section__item-label">{x.label}</span>
                  {x.meta != null && <span class="abai-sidebar-section__item-meta">{x.meta}</span>}
                </button>
              ))}
            </div>
          )}
          {children}
          {action && (
            <button type="button" class={`abai-sidebar-section__action abai-sidebar-section__action--${tone(action.variant || 'primary')}`} onClick={action.onClick} disabled={action.disabled}>
              {action.icon && <Icon n={action.icon} s={13} />}
              <span class="abai-sidebar-section__action-label">{action.label}</span>
              {action.badge != null && <span class="abai-sidebar-section__action-badge">{action.badge}</span>}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

// ---------- AbaiToolbar ----------
export function Toolbar({ crumbs = [], badge, title, eyebrow, subtitle, metrics, actions, children, onSide }) {
  return (
    <header class="abai-toolbar mod-toolbar">
      {onSide && <button type="button" class="abai-button abai-button--neutral abai-button--small abai-button--icon-only" title={sideOpen.value ? 'Скрыть панель модуля' : 'Показать панель модуля'} onClick={onSide}><Icon n={sideOpen.value ? 'back' : 'chev'} s={12} /></button>}
      <div class="abai-toolbar__main">
        {(crumbs.length > 0 || badge) && (
          <div class="abai-toolbar__info">
            <nav class="abai-breadcrumb">
              {crumbs.map((c, i) => <>{i > 0 && <span class="abai-breadcrumb__sep">›</span>}{i === crumbs.length - 1 || !c[1] ? <span class={i === crumbs.length - 1 ? 'abai-breadcrumb__current' : ''}>{c[0]}</span> : <a href={href(c[1])}>{c[0]}</a>}</>)}
            </nav>
            {badge && <span class={`abai-tag abai-tag--${tone(badge.tone || 'info')}`}>{badge.dot !== false && <span class="abai-tag__dot" />}{badge.label}</span>}
          </div>
        )}
        {(title || eyebrow) && (
          <div class="abai-toolbar__heading">
            {eyebrow && <div class="abai-toolbar__eyebrow">{eyebrow}</div>}
            {title && <h2 class="abai-toolbar__title">{title}</h2>}
            {subtitle && <p class="abai-toolbar__subtitle">{subtitle}</p>}
          </div>
        )}
      </div>
      {metrics && metrics.length > 0 && (
        <div class="abai-toolbar__metrics">
          {metrics.map((m) => (
            <div class={`abai-toolbar__metric abai-toolbar__metric--${tone(m.tone)}`} title={m.hint}>
              <span class="abai-toolbar__metric-label">{m.label}</span>
              <strong class="abai-toolbar__metric-value">{m.value}{m.unit && <span class="abai-toolbar__metric-unit"> {m.unit}</span>}</strong>
            </div>
          ))}
        </div>
      )}
      {children && <div class="abai-toolbar__content">{children}</div>}
      {actions && actions.length > 0 && (
        <div class="abai-toolbar__actions">
          {actions.map((a) => (
            <button type="button" title={a.hint} disabled={a.disabled}
              class={`abai-toolbar__action abai-toolbar__action--${tone(a.variant)} ${a.active ? 'abai-toolbar__action--active' : ''}`} onClick={a.onClick}>
              {a.icon && <Icon n={a.icon} s={13} />}
              <span class="abai-toolbar__action-label">{a.label}</span>
              {a.badge != null && a.badge !== 0 && <span class="abai-toolbar__action-badge">{a.badge}</span>}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}

// ---------- Модуль: панель слева, тулбар, рабочая область ----------
export function Module({ title, subtitle, icon = 'layers', headActions, sections, crumbs, badge, actions, metrics, toolbarExtra, children, aside }) {
  const open = sideOpen.value && sections;
  return (
    <div class={`mod ${open ? '' : 'mod--noside'}`}>
      {open && (
        <aside class="abai-sidebar mod-side">
          <header class="abai-sidebar__header">
            <span class="mod-ic"><Icon n={icon} s={15} /></span>
            <div class="abai-sidebar__heading">
              <h2 class="abai-sidebar__title">{title}</h2>
              {subtitle && <div class="abai-sidebar__subtitle">{subtitle}</div>}
            </div>
            {headActions && <div class="abai-sidebar__actions">{headActions}</div>}
          </header>
          <div class="abai-sidebar__body">{sections}</div>
        </aside>
      )}
      <div class="mod-main">
        <Toolbar crumbs={crumbs} badge={badge} actions={actions} metrics={metrics} onSide={sections ? toggleSide : null}>{toolbarExtra}</Toolbar>
        <div class={`mod-work ${aside ? 'with-aside' : ''}`}>
          <div class="mod-body">{children}</div>
          {aside && <div class="mod-aside">{aside}</div>}
        </div>
      </div>
    </div>
  );
}

// ---------- AbaiMarquee: лента отклонений ----------
export function tickerItems(s) {
  const ws = wellStatuses(s);
  const items = [];
  const hero = ws.w2117 || 'alarm';
  const c1 = Object.values(s.runs).some((r) => r.chain === 'C1');
  items.push(c1
    ? { tone: 'warning', t: 'Блок 3 · оптимизация ППД в работе', d: 'компенсация 84% → цель 100%', to: '/work/C1' }
    : { tone: 'danger', t: 'Блок 3 · падение пластового давления', d: '8,9 МПа, компенсация 84%', to: '/twin/plast' });
  if (hero === 'alarm') items.push({ tone: 'danger', t: 'скв. 2117 · отклонение добычи', d: 'дебит жидкости −40%, ток 24,7 А', to: '/twin/well?w=w2117' });
  else if (hero === 'repair') items.push({ tone: 'warning', t: 'скв. 2117 · в ремонте', d: 'бригада ТРС, замена УЭЦН', to: '/repairs' });
  else items.push({ tone: 'success', t: 'скв. 2117 · режим восстановлен', d: 'дебит нефти 6,1 т/сут', to: '/twin/well?w=w2117' });
  items.push({ tone: 'warning', t: 'АГЗУ-7 · загрузка коллектора 94%', d: 'противодавление на 26 скважинах', to: '/twin/infra' });
  items.push({ tone: 'warning', t: 'скв. 1305 · нет достоверного замера', d: '3 суток, расхождение с телеметрией', to: '/twin/data' });
  items.push({ tone: 'primary', t: 'Ремонты · 5 скважин ждут бригаду', d: 'очередь по потерям', to: '/repairs' });
  items.push({ tone: 'primary', t: 'Бурение скв. 4612 · горизонтальный участок', d: 'в графике', to: '/twin/well?tab=drill' });
  return items;
}
export function Ticker() {
  const items = tickerItems(st.value);
  const bad = items.filter((x) => x.tone === 'danger').length;
  const dur = Math.max(40, items.length * 9);
  return (
    <div class={`abai-marquee abai-marquee--${bad ? 'danger' : 'warning'} abai-marquee--pause-on-hover ticker`}>
      <div class="abai-marquee__leading"><span class="abai-marquee__indicator" /><span class="abai-marquee__label">Отклонения · {items.filter((x) => x.tone !== 'primary' && x.tone !== 'success').length}</span></div>
      <div class="abai-marquee__viewport">
        <div class="abai-marquee__track" style={{ '--abai-marquee-duration': `${dur}s` }}>
          {[0, 1].map(() => (
            <div class="abai-marquee__content">
              {items.map((x) => (
                <a class={`ticker-it ticker-it--${x.tone}`} href={href(x.to)}><span class="dot" />{x.t}<span class="d">{x.d}</span></a>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div class="abai-marquee__trailing"><a class="abai-button abai-button--text abai-button--small" href={href('/losses')}>Все отклонения</a></div>
    </div>
  );
}

// ---------- AbaiDrawer: быстрая карточка объекта ----------
export const drawer = signal(null);
export const openObj = (id) => { drawer.value = id; };
export function ObjDrawer() {
  const id = drawer.value;
  useEffect(() => {
    const f = (e) => { if (e.key === 'Escape') drawer.value = null; };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);
  if (!id) return null;
  const close = () => { drawer.value = null; };
  const nav = (to) => { close(); go(to); };
  const w = WELL[id];
  const b = BLOCKS.find((x) => x.id === id);
  let body = null, title = '';
  if (w) {
    const ws = wellStatuses(st.value);
    const k = ws[w.id] || (w.type === 'inj' ? 'inj' : w.status);
    const now = wellNow(w, k);
    title = `скв. ${w.num}`;
    const blk = BLOCKS.find((x) => ((w.x - x.x) / x.rx) ** 2 + ((w.z - x.z) / x.rz) ** 2 <= 1);
    body = (
      <>
        <div class="row gap6" style={{ marginBottom: 12 }}>
          <span class="abai-tag" style={{ color: STATUS_COLOR[k], borderColor: 'currentColor', background: 'transparent' }}><span class="abai-tag__dot" />{STATUS_LABEL[k]}</span>
          <span class="abai-tag abai-tag--outline">{w.type === 'inj' ? 'нагнетательная' : w.type === 'drill' ? 'бурение' : w.gno}</span>
          {blk && <span class="abai-tag abai-tag--outline">{blk.name}</span>}
        </div>
        <div class="abai-sidebar-section__stats" style={{ marginBottom: 12 }}>
          {w.type === 'prod' ? <>
            <div class="abai-sidebar-section__stat"><span class="abai-sidebar-section__stat-label">Дебит нефти</span><strong class="abai-sidebar-section__stat-value">{fmtNum(now.qO, 1)}<span class="abai-sidebar-section__stat-unit"> т/сут</span></strong></div>
            <div class="abai-sidebar-section__stat"><span class="abai-sidebar-section__stat-label">Дебит жидкости</span><strong class="abai-sidebar-section__stat-value">{fmtNum(now.qL)}<span class="abai-sidebar-section__stat-unit"> м³/сут</span></strong></div>
            <div class="abai-sidebar-section__stat"><span class="abai-sidebar-section__stat-label">Обводнённость</span><strong class="abai-sidebar-section__stat-value">{w.wc}<span class="abai-sidebar-section__stat-unit"> %</span></strong></div>
            <div class="abai-sidebar-section__stat"><span class="abai-sidebar-section__stat-label">Замер</span><strong class="abai-sidebar-section__stat-value" style={{ fontSize: 13 }}>{w.agzu ? w.agzu.replace('agzu', 'АГЗУ-') : '—'}</strong></div>
          </> : w.type === 'inj' ? <>
            <div class="abai-sidebar-section__stat"><span class="abai-sidebar-section__stat-label">Закачка</span><strong class="abai-sidebar-section__stat-value">{k === 'inj' ? fmtNum(w.qInj || 0) : 0}<span class="abai-sidebar-section__stat-unit"> м³/сут</span></strong></div>
            <div class="abai-sidebar-section__stat"><span class="abai-sidebar-section__stat-label">Расходомер</span><strong class="abai-sidebar-section__stat-value" style={{ fontSize: 13 }}>{w.flowmeter ? 'есть' : 'нет'}</strong></div>
          </> : null}
        </div>
        <div class="col" style={{ gap: 6 }}>
          <button class="abai-button abai-button--primary abai-button--block" onClick={() => nav('/object/' + w.id)}><Icon n="doc" s={14} />Карточка скважины</button>
          {w.type === 'prod' && <button class="abai-button abai-button--neutral abai-button--block" onClick={() => nav('/twin/well?w=' + w.id)}><Icon n="well" s={14} />ЦД скважины: насос и риск отказа</button>}
          <button class="abai-button abai-button--neutral abai-button--block" onClick={() => nav(`/field?mode=well&sel=${w.id}`)}><Icon n="map" s={14} />Показать на карте актива</button>
          {k === 'repair' && <button class="abai-button abai-button--neutral abai-button--block" onClick={() => nav('/repairs')}><Icon n="pump" s={14} />Ремонт и бригада</button>}
        </div>
      </>
    );
  } else if (b) {
    title = b.name;
    body = (
      <>
        <p class="small mu" style={{ marginBottom: 12 }}>{b.sub} · {FIELD.name}</p>
        <div class="col" style={{ gap: 6 }}>
          <button class="abai-button abai-button--primary abai-button--block" onClick={() => nav(b.id === 'blk3' ? '/object/blk3' : `/twin/plast?blk=${b.id}`)}>Карточка участка</button>
          <button class="abai-button abai-button--neutral abai-button--block" onClick={() => nav(`/twin/plast?blk=${b.id}`)}>Энергетическое состояние · ЦД пласта</button>
          <button class="abai-button abai-button--neutral abai-button--block" onClick={() => nav(`/twin/prod?blk=${b.id}`)}>План-факт добычи участка</button>
        </div>
      </>
    );
  }
  return (
    <div class="drawer-wrap" onClick={close}>
      <aside class="abai-drawer" onClick={(e) => e.stopPropagation()}>
        <header class="abai-drawer__header"><h2 class="abai-drawer__title">{title}</h2><button class="abai-modal__close" onClick={close} aria-label="Закрыть">×</button></header>
        <div class="abai-drawer__body">{body}</div>
      </aside>
    </div>
  );
}

// ---------- AbaiTreeSelect: объект (ДЗО → НГДУ → месторождение → участок) ----------
// Область — только организационная ось: ДЗО → НГДУ → месторождение (06b §3.2)
const sc0 = localStorage.getItem('emg-scope');
export const scope = signal(['emg', 'ngdu', 'field'].includes(sc0) ? sc0 : 'field');
export const setScope = (v) => { scope.value = v; localStorage.setItem('emg-scope', v); };
export const SCOPE_TREE = [
  { id: 'emg', label: FIELD.dzo, lvl: 0 },
  { id: 'ngdu', label: FIELD.ngdu, lvl: 1 },
  { id: 'field', label: FIELD.name, lvl: 2 },
];
export const scopeLabel = (v = scope.value) => { const n = SCOPE_TREE.find((x) => x.id === v); return n ? n.short || n.label : FIELD.name; };
export const scopeBlock = () => (scope.value.startsWith('blk') ? scope.value : null);
export function ScopeSelect() {
  const [open, setOpen] = useState(false);
  return (
    <div class={`abai-dropdown ${open ? 'abai-dropdown--open' : ''}`} onBlur={() => setTimeout(() => setOpen(false), 150)}>
      <button type="button" class="abai-dropdown__trigger" onClick={() => setOpen(!open)} title="Объект анализа">
        <span class="abai-dropdown__trigger-icon"><Icon n="map" s={13} /></span>
        <span class="abai-dropdown__trigger-value">Область: ЭМГ · {scope.value === 'field' ? FIELD.short : scope.value === 'ngdu' ? 'НГДУ «Кайнармунайгаз»' : 'все месторождения'}</span>
        <span class="abai-dropdown__chevron">▼</span>
      </button>
      {open && (
        <div class="abai-dropdown__popper" style={{ minWidth: 300 }}>
          {SCOPE_TREE.map((n) => (
            <button type="button" class={`abai-dropdown__item ${scope.value === n.id ? 'abai-dropdown__item--active' : ''}`} style={{ paddingLeft: 10 + n.lvl * 16 }}
              onClick={(e) => { e.stopPropagation(); setScope(n.id); setOpen(false); }}>
              <span style={{ color: 'var(--abai-ui-text-3)', width: 10 }}>{n.lvl < 2 ? '▾' : '·'}</span>{n.label}{n.id !== 'field' && <span class="xs mu" style={{ marginLeft: 8 }}>пилот: только В. Молдабек</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const GEO_ = GEO;
