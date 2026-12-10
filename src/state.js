import { signal, computed } from '@preact/signals';
import { seedState } from './data/story.js';
import { complete as exComplete, tasksFor, startRun } from './engine/exec.js';

const KEY = 'emg-cd-proto-v3';

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.v === 4) return s;
  } catch (e) { /* пусто */ }
  return seedState();
}

export const st = signal(load());
export const role = signal(localStorage.getItem(KEY + ':role') || null);
export const toasts = signal([]);
// Режим «Справка»: показывает коды и шаги регламента, источники, примечания аналитиков, подсказки интерфейса
export const refMode = signal(localStorage.getItem('emg-ref') === '1');
export function setRefMode(v) { refMode.value = v; localStorage.setItem('emg-ref', v ? '1' : '0'); }

// Тема оформления: тёмная (как ABAI) или светлая
export const themeMode = signal(localStorage.getItem('emg-theme') || 'dark');
document.documentElement.dataset.theme = themeMode.value;
export function setTheme(v) { themeMode.value = v; localStorage.setItem('emg-theme', v); document.documentElement.dataset.theme = v; }

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(st.value)); } catch (e) { /* пусто */ }
}

export function setRole(r) {
  role.value = r;
  if (r) localStorage.setItem(KEY + ':role', r); else localStorage.removeItem(KEY + ':role');
}

export function mutate(fn) {
  const s = JSON.parse(JSON.stringify(st.value));
  const res = fn(s);
  st.value = s;
  save();
  return res;
}

export function resetDemo() {
  st.value = seedState();
  save();
}

export function completeTask(runId, nodeId, opts) {
  return mutate((s) => {
    const before = new Set(Object.values(s.runs).flatMap((r) => r.tokens.filter((k) => !k.join && !k.wait).map((k) => r.id + '|' + k.n)));
    const ok = exComplete(s, runId, nodeId, { role: role.value, ...opts });
    const after = Object.values(s.runs).flatMap((r) => r.tokens.filter((k) => !k.join && !k.wait).map((k) => ({ r, k })));
    const fresh = after.filter(({ r, k }) => !before.has(r.id + '|' + k.n));
    return { ok, fresh: fresh.map(({ r, k }) => ({ runId: r.id, nodeId: k.n })) };
  });
}

export function markRead(ids) {
  mutate((s) => { for (const n of s.notes) if (!ids || ids.includes(n.id)) n.read = true; });
}

export function toast(t) {
  const id = Math.random().toString(36).slice(2);
  toasts.value = [...toasts.value, { id, ...t }];
  setTimeout(() => { toasts.value = toasts.value.filter((x) => x.id !== id); }, t.ms || 9000);
}
export function dropToast(id) { toasts.value = toasts.value.filter((x) => x.id !== id); }

export const myTasks = computed(() => (role.value ? tasksFor(st.value, role.value) : []));
export const myNotes = computed(() => st.value.notes.filter((n) => n.role === role.value));

export { startRun };
