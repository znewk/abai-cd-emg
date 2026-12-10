// Движок исполнения процессов по BPMN ЭМГ TO-BE.
// Экземпляр (run) хранит токены на шагах и историю. Сервисные шаги выполняет система,
// шаги внешних организаций — вне системы; пользовательские и ручные — задачи ролей.
import { PROC, isTask, isAuto, roleOf } from '../data/catalog.js';

// ---------- Граф процесса ----------
const G = {};
export function graph(code) {
  if (G[code]) return G[code];
  const p = PROC[code];
  const by = {}, out = {}, inn = {}, byCode = {};
  for (const n of p.nodes) { by[n.id] = n; out[n.id] = []; inn[n.id] = []; if (n.code) byCode[n.code] = n; }
  for (const f of p.flows) {
    if (!by[f.from] || !by[f.to]) continue;
    out[f.from].push(f); inn[f.to].push(f);
  }
  return (G[code] = { p, by, out, inn, byCode });
}
export const nodeOf = (code, id) => graph(code).by[id];
export const nodeByCode = (code, step) => graph(code).byCode[step];

const stepNum = (s) => (s.match(/(\d+(?:\.\d+)+)/) || [])[1];

// Цель ссылки «К шагу N» / «В шаг N»: событие-приёмник, ведущее к шагу N, или сам шаг
function linkTarget(g, throwNode) {
  const num = stepNum(throwNode.name);
  if (!num) return null;
  for (const n of Object.values(g.by)) {
    if (n.kind === 'event' && n.ev === 'link' && g.out[n.id].length && !g.inn[n.id].length) {
      if (g.out[n.id].some((f) => g.by[f.to].code === num)) return n;
    }
  }
  // Ссылки в BPMN парные: если подпись не совпала ни с одним приёмником, а приёмник в процессе один — идём к нему
  const catches = Object.values(g.by).filter((n) => n.kind === 'event' && n.ev === 'link' && g.out[n.id].length && !g.inn[n.id].length);
  if (catches.length === 1) return catches[0];
  return g.byCode[num] || null;
}

// Достижимость (для слияний): может ли узел a дойти до b
const reachCache = {};
function canReach(code, a, b) {
  const key = code + '|' + a + '|' + b;
  if (key in reachCache) return reachCache[key];
  const g = graph(code);
  const seen = new Set([a]);
  const q = [a];
  let ok = false;
  while (q.length) {
    const x = q.shift();
    for (const f of g.out[x]) {
      if (f.to === b) { ok = true; break; }
      if (!seen.has(f.to)) { seen.add(f.to); q.push(f.to); }
    }
    if (ok) break;
    const n = g.by[x];
    if (n.kind === 'event' && n.ev === 'link' && !g.out[x].length) {
      const t = linkTarget(g, n);
      if (t) { if (t.id === b) { ok = true; break; } if (!seen.has(t.id)) { seen.add(t.id); q.push(t.id); } }
    }
  }
  return (reachCache[key] = ok);
}

// ---------- Время ----------
export const T0 = new Date(2026, 11, 10, 8, 38).getTime();
const MIN = 60000;
const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
export function stepDuration(n) {
  if (isAuto(n)) return (1 + (hash(n.id) % 3)) * MIN;
  if (n.role === 'ext') return 60 * MIN;
  if (n.type === 'manualTask') return (90 + (hash(n.id) % 5) * 30) * MIN;
  return (20 + (hash(n.id) % 6) * 10) * MIN;
}

// ---------- Сценарные правила (связи между экземплярами одной цепочки) ----------
// Заполняется сюжетом: story.js → setRules()
let RULES = { links: [], waits: {}, title: null };
export function setRules(r) { RULES = r; }

// ---------- Операции над состоянием (st — изменяемая копия) ----------
function newId(st, pfx) { st.seq = (st.seq || 0) + 1; return pfx + st.seq; }

export function notify(st, role, text, runId, nodeId) {
  st.notes.unshift({ id: newId(st, 'n'), role, t: st.clock, text, runId, nodeId, read: false });
}

export function startRun(st, { proc, obj, chain = null, choices = {}, title = null, at = null, actor = null }) {
  const id = newId(st, 'r');
  const run = { id, proc, obj, chain, choices: { ...choices }, title, tokens: [], hist: [], status: 'active', started: st.clock, data: {} };
  if (!run.title && RULES.title) run.title = RULES.title(run);
  st.runs[id] = run;
  const g = graph(proc);
  if (at) {
    for (const c of [].concat(at)) { const n = g.byCode[c] || g.by[c]; if (n) arrive(st, run, n.id, actor); }
  } else {
    const starts = Object.values(g.by).filter((n) => n.kind === 'event' && n.ev === 'start');
    // Если стартов несколько — тот, что ведёт к первым по номеру шагам
    const s = starts.sort((a, b) => a.y - b.y)[0];
    if (s) { run.hist.push({ n: s.id, t: st.clock, ev: true }); leave(st, run, s, null, actor); }
  }
  return run;
}

function findRule(kind, run, node) {
  return RULES.links.filter((r) => r.when.proc === run.proc && run.chain && (!r.when.chain || r.when.chain === run.chain) && (
    (kind === 'throw' && r.when.throw && r.when.throw.test(node.name)) ||
    (kind === 'done' && r.when.done && r.when.done.includes(node.code)) ||
    (kind === 'end' && r.when.end && r.when.end.test(node.name))
  ));
}

function applyRules(st, kind, run, node, actor) {
  for (const r of findRule(kind, run, node)) {
    const chainRuns = Object.values(st.runs).filter((x) => x.chain === run.chain);
    if (r.start) {
      if (chainRuns.some((x) => x.proc === r.start.proc)) continue;
      const nr = startRun(st, { proc: r.start.proc, obj: r.start.obj || run.obj, chain: run.chain, choices: r.start.choices || {}, at: r.start.at || null, actor });
      run.hist.push({ n: node.id, t: st.clock, link: nr.id, note: r.note || null });
    }
    if (r.release) {
      const tr = chainRuns.find((x) => x.proc === r.release.proc && x.status === 'active');
      if (!tr) continue;
      const tn = nodeByCode(tr.proc, r.release.code);
      const tok = tr.tokens.find((k) => k.n === tn.id);
      if (tok) {
        tr.tokens = tr.tokens.filter((k) => k !== tok);
        tr.hist.push({ n: tn.id, code: tn.code, role: tn.role, t: st.clock, by: tn.role, released: run.id, note: r.release.note });
        leave(st, tr, tn, null, actor);
      }
    }
    if (r.unwait) {
      // Снять ожидание с шага: задача становится доступной исполнителю
      const tr = chainRuns.find((x) => x.proc === r.unwait.proc && x.status === 'active');
      const tn = tr && nodeByCode(tr.proc, r.unwait.code);
      const tok = tn && tr.tokens.find((k) => k.n === tn.id && k.wait);
      if (tok) { delete tok.wait; tok.t = st.clock; if (!st._dry) notify(st, tn.role, tn.title, tr.id, tn.id); }
    }
    if (r.inject) {
      const tr = chainRuns.find((x) => x.proc === r.inject.proc);
      if (!tr) continue;
      tr.status = 'active'; tr.ended = null;
      const tn = nodeByCode(tr.proc, r.inject.code);
      run.hist.push({ n: node.id, t: st.clock, link: tr.id });
      arrive(st, tr, tn.id, actor, { from: run.id });
    }
  }
}

function visited(run, id) { return run.hist.some((h) => h.n === id && !h.ev); }

function choiceFor(run, gw) {
  if (gw.id in run.choices) return run.choices[gw.id];
  const k = Object.keys(run.choices).find((t) => t && gw.name && gw.name.startsWith(t));
  return k ? run.choices[k] : undefined;
}

const norm = (s) => (s || '').trim().toLowerCase();
function flowMatches(g, f, want) {
  const w = norm(want);
  return norm(f.label) === w || norm(g.by[f.to].code) === w || norm(g.by[f.to].name).startsWith(w);
}
const lastSeg = (c) => (c || '').split('.').pop();

function pickExclusive(st, run, gw, prev, dec) {
  const g = graph(run.proc);
  const outs = g.out[gw.id];
  let want = dec ?? choiceFor(run, gw);
  let cand = outs;
  if (want !== undefined) {
    const m = outs.filter((f) => flowMatches(g, f, want));
    if (m.length) cand = m;
  }
  if (cand.length > 1 && prev?.code) {
    const same = cand.filter((f) => g.by[f.to].code && lastSeg(g.by[f.to].code) === lastSeg(prev.code));
    if (same.length) cand = same;
  }
  const score = (f) => {
    const t = g.by[f.to];
    let s = 0;
    if (/^да$/i.test((f.label || '').trim())) s += 3;
    if (t.kind === 'event' && t.ev === 'link' && !g.out[t.id].length) {
      if (/Возврат/i.test(t.name)) s -= 6;
      const lt = linkTarget(g, t);
      if (lt && visited(run, lt.id)) s -= 5;
    }
    if (visited(run, t.id)) s -= 4;
    return s;
  };
  return [...cand].sort((a, b) => score(b) - score(a))[0];
}

function pickInclusive(run, gw, dec) {
  const g = graph(run.proc);
  const outs = g.out[gw.id];
  const want = dec ?? choiceFor(run, gw);
  if (want !== undefined) {
    const ws = [].concat(want);
    const m = outs.filter((f) => ws.some((w) => flowMatches(g, f, w)));
    if (m.length) return m;
  }
  return outs.filter((f) => !(g.by[f.to].kind === 'event' && /Возврат/i.test(g.by[f.to].name)));
}

// Токен уходит из узла по исходящим потокам
function leave(st, run, node, dec, actor) {
  const g = graph(run.proc);
  for (const f of g.out[node.id]) arrive(st, run, f.to, actor, { dec, prev: node });
}

// Токен приходит в узел
export function arrive(st, run, id, actor, ctx = {}) {
  const g = graph(run.proc);
  const n = g.by[id];
  if (!n) return;
  if (run._steps === undefined) run._steps = 0;
  if (++run._steps > 4000) return; // защита от зацикливания

  if (n.kind === 'task') {
    const w = RULES.waits[`${run.chain || ''}:${run.proc}/${n.code}`] || RULES.waits[`${run.proc}/${n.code}`];
    const waitOn = w && run.chain && Object.values(st.runs).some((x) => x.chain === run.chain && x.proc === w.proc && x.status === 'active');
    if (waitOn) { run.tokens.push({ n: id, t: st.clock, wait: w }); return; }
    if (isAuto(n) || n.role === 'ext' || !n.role) {
      st.clock += (RULES.dur && RULES.dur[`${run.chain || ''}:${run.proc}/${n.code}`]) || stepDuration(n);
      run.hist.push({ n: id, code: n.code, role: n.role, t: st.clock, auto: isAuto(n), ext: n.role === 'ext' || !n.role });
      applyRules(st, 'done', run, n, actor);
      leave(st, run, n, null, actor);
      return;
    }
    // Неявное слияние: в шаг входят несколько потоков — ждём ветки, которые ещё могут сюда дойти
    if (g.inn[id].length > 1) {
      const others = run.tokens.filter((k) => k.n !== id && !k.wait && canReach(run.proc, k.n, id));
      if (others.length) {
        if (!run.tokens.some((k) => k.n === id && k.join)) run.tokens.push({ n: id, t: st.clock, join: true });
        return;
      }
      run.tokens = run.tokens.filter((k) => !(k.n === id && k.join));
    }
    if (run.tokens.some((k) => k.n === id)) return;
    // Параллельная ветка могла уже дойти до завершающего события — процесс продолжается
    if (run.status === 'done') { run.status = 'active'; run.ended = null; }
    run.tokens.push({ n: id, t: st.clock });
    if (n.role !== actor && !st._dry) notify(st, n.role, n.title, run.id, id);
    return;
  }

  if (n.kind === 'gateway') {
    const outs = g.out[id], ins = g.inn[id];
    if (ins.length > 1 && n.type !== 'exclusiveGateway') {
      // Слияние: ждём, пока другие активные токены могут сюда дойти
      const others = run.tokens.filter((k) => k.n !== id && canReach(run.proc, k.n, id));
      if (others.length) {
        if (!run.tokens.some((k) => k.n === id && k.join)) run.tokens.push({ n: id, t: st.clock, join: true });
        return;
      }
      run.tokens = run.tokens.filter((k) => !(k.n === id && k.join));
    }
    if (outs.length <= 1) { for (const f of outs) arrive(st, run, f.to, actor, ctx); return; }
    let flows;
    if (n.type === 'exclusiveGateway' || n.type === 'eventBasedGateway') flows = [pickExclusive(st, run, n, ctx.prev, ctx.dec)];
    else if (n.type === 'inclusiveGateway') flows = pickInclusive(run, n, ctx.dec);
    else flows = outs;
    run.hist.push({ n: id, t: st.clock, gw: true, chose: flows.map((f) => f.label || g.by[f.to].code || '').filter(Boolean) });
    for (const f of flows) arrive(st, run, f.to, actor, { prev: ctx.prev });
    return;
  }

  // События
  if (n.ev === 'end') {
    run.hist.push({ n: id, t: st.clock, ev: true, end: true });
    applyRules(st, 'end', run, n, actor);
    finishIfDone(st, run);
    return;
  }
  if (n.ev === 'link' && !g.out[id].length) {
    run.hist.push({ n: id, t: st.clock, ev: true });
    if (/Возврат/i.test(n.name)) { finishIfDone(st, run); return; }
    const t = linkTarget(g, n);
    if (t) {
      if (t.kind === 'event') leave(st, run, t, null, actor); else arrive(st, run, t.id, actor, ctx);
      return;
    }
    applyRules(st, 'throw', run, n, actor);
    finishIfDone(st, run);
    return;
  }
  for (const f of g.out[id]) arrive(st, run, f.to, actor, ctx);
  if (!g.out[id].length) finishIfDone(st, run);
}

function finishIfDone(st, run) {
  // Остались только токены слияний, до которых больше никто не дойдёт, — завершаем
  const live = run.tokens.filter((k) => !k.join);
  if (!live.length) {
    run.tokens = [];
    if (run.status !== 'done') { run.status = 'done'; run.ended = st.clock; }
  }
}

// Пользователь выполняет задачу
export function complete(st, runId, nodeId, { role, decision, choices, data, note, dur } = {}) {
  const run = st.runs[runId];
  const g = graph(run.proc);
  const n = g.by[nodeId];
  const tok = run.tokens.find((k) => k.n === nodeId && !k.join && !k.wait);
  if (!tok) return false;
  run.tokens = run.tokens.filter((k) => k !== tok);
  st.clock += dur ?? stepDuration(n);
  if (choices) Object.assign(run.choices, choices);
  if (data) Object.assign(run.data, data);
  run.hist.push({ n: nodeId, code: n.code, role: n.role, t: st.clock, by: role || n.role, decision: decision ?? null, note: note || null, since: tok.t });
  run._steps = 0;
  applyRules(st, 'done', run, n, role);
  leave(st, run, n, decision, role);
  if (!run.tokens.length) finishIfDone(st, run);
  return true;
}

// ---------- Запросы ----------
export function tasksFor(st, role) {
  const res = [];
  for (const run of Object.values(st.runs)) {
    if (run.status !== 'active') continue;
    for (const k of run.tokens) {
      if (k.join || k.wait) continue;
      const n = nodeOf(run.proc, k.n);
      if (n && isTask(n) && n.role === role) res.push({ run, node: n, tok: k });
    }
  }
  return res.sort((a, b) => a.tok.t - b.tok.t);
}

export function allTasks(st) {
  const res = [];
  for (const run of Object.values(st.runs)) {
    if (run.status !== 'active') continue;
    for (const k of run.tokens) {
      if (k.join) continue;
      const n = nodeOf(run.proc, k.n);
      if (n && isTask(n)) res.push({ run, node: n, tok: k });
    }
  }
  return res;
}

export function runsOfRole(st, role) {
  return Object.values(st.runs).filter((r) =>
    r.hist.some((h) => h.role === role || h.by === role) ||
    r.tokens.some((k) => nodeOf(r.proc, k.n)?.role === role));
}

// Следующая задача: исполнитель, если ход передан
export function decisionOptions(code, nodeId) {
  // Исключающая развилка сразу после шага → варианты решения для формы
  const g = graph(code);
  const outs = g.out[nodeId];
  if (outs.length !== 1) return null;
  const gw = g.by[outs[0].to];
  if (!gw || gw.kind !== 'gateway' || gw.type !== 'exclusiveGateway') return null;
  const fs = g.out[gw.id].filter((f) => f.label);
  if (fs.length < 2) return null;
  const labels = [...new Set(fs.map((f) => f.label.trim()))];
  return { gw, labels };
}

// Прогноз пути цепочки: копия состояния, задачи выполняются по умолчанию
export function predict(st, chainOrRun, limit = 140) {
  const s = JSON.parse(JSON.stringify(st));
  s._dry = true;
  const inScope = (r) => (chainOrRun.chain ? r.chain === chainOrRun.chain : r.id === chainOrRun.id);
  const seen = new Set();
  for (let i = 0; i < limit; i++) {
    const ts = Object.values(s.runs).filter(inScope).flatMap((r) => r.status === 'active'
      ? r.tokens.filter((k) => !k.join && !k.wait).map((k) => ({ r, k })) : []);
    if (!ts.length) break;
    ts.sort((a, b) => a.k.t - b.k.t);
    const { r, k } = ts[0];
    const key = r.id + k.n;
    if (seen.has(key)) { r.tokens = r.tokens.filter((x) => x !== k); continue; }
    seen.add(key);
    complete(s, r.id, k.n, { role: nodeOf(r.proc, k.n).role });
  }
  return s;
}

export const who = (n) => roleOf(n.role);
