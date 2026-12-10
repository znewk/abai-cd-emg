// Drawer действия (06b §5.2): короткая форма с подтверждением, справа, 480 px.
// openAction({ title, sub, fields, submit, onSubmit, note }) — один экземпляр на приложение (App.jsx).
// fields: [{ id, label, type: 'text'|'textarea'|'select'|'date'|'number'|'readonly', value, options: [[v, label]], required, hint }]
// Модальное окно — только для необратимых действий: openAction({ ..., confirm: true }) рисует модальное подтверждение.
import { signal } from '@preact/signals';
import { useState, useEffect } from 'preact/hooks';
import './devkit.css';

const cur = signal(null);
export const openAction = (spec) => { cur.value = spec; };
export const closeAction = () => { cur.value = null; };

export function ActionDrawer() {
  const a = cur.value;
  const [vals, setVals] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setVals(a ? Object.fromEntries((a.fields || []).map((f) => [f.id, f.value ?? ''])) : {});
    setBusy(false);
  }, [a]);
  useEffect(() => {
    const f = (e) => { if (e.key === 'Escape') closeAction(); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);
  if (!a) return null;
  const missing = (a.fields || []).filter((f) => f.required && !String(vals[f.id] ?? '').trim());
  const submit = () => {
    if (missing.length) return;
    setBusy(true);
    setTimeout(() => { const ok = a.onSubmit ? a.onSubmit(vals) : true; if (ok !== false) closeAction(); else setBusy(false); }, 250);
  };
  const set = (id, v) => setVals({ ...vals, [id]: v });
  const body = (
    <>
      {a.sub && <p class="ad-sub">{a.sub}</p>}
      {(a.fields || []).map((f) => (
        <label class="ad-field">
          <span class="abai-field-label">{f.label}{f.required && <span class="ad-req"> *</span>}</span>
          {f.type === 'readonly' ? <div class="ad-ro">{f.value}</div>
            : f.type === 'textarea' ? <textarea class="abai-input ad-input" rows={4} value={vals[f.id]} onInput={(e) => set(f.id, e.target.value)} />
              : f.type === 'select' ? (
                <select class="abai-input ad-input" value={vals[f.id]} onChange={(e) => set(f.id, e.target.value)}>
                  {(f.options || []).map(([v, l]) => <option value={v}>{l}</option>)}
                </select>
              ) : <input class="abai-input ad-input" type={f.type === 'number' ? 'number' : f.type === 'date' ? 'text' : 'text'} value={vals[f.id]} onInput={(e) => set(f.id, e.target.value)} />}
          {f.hint && <span class="ad-hint">{f.hint}</span>}
        </label>
      ))}
      {a.note && <p class="ad-note">{a.note}</p>}
    </>
  );
  const foot = (
    <div class="ad-foot">
      <button type="button" class="abai-button" onClick={closeAction}>Отмена</button>
      <button type="button" class={`abai-button ${a.danger ? 'abai-button--danger' : 'abai-button--primary'}`} disabled={busy || missing.length > 0} onClick={submit}>
        {busy ? 'Сохранение…' : a.submit || 'Подтвердить'}
      </button>
    </div>
  );
  if (a.confirm) {
    return (
      <div class="ad-backdrop" onClick={closeAction}>
        <div class="ad-modal" role="dialog" aria-modal="true" aria-label={a.title} onClick={(e) => e.stopPropagation()}>
          <h3 class="ad-title">{a.title}</h3>
          {body}
          {foot}
        </div>
      </div>
    );
  }
  return (
    <div class="ad-backdrop ad-backdrop--side" onClick={closeAction}>
      <aside class="ad-drawer" role="dialog" aria-label={a.title} onClick={(e) => e.stopPropagation()}>
        <header class="ad-head"><h3 class="ad-title">{a.title}</h3><button type="button" class="abai-button abai-button--small abai-button--icon-only" onClick={closeAction} aria-label="Закрыть">✕</button></header>
        <div class="ad-body">{body}</div>
        {foot}
      </aside>
    </div>
  );
}
