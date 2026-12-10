import { useEffect, useRef, useState } from 'preact/hooks';
import { FieldScene, STATUS_COLOR } from '../three/scene.js';
import { WELL, P4 } from '../data/field.js';
import { p4State } from './chain.js';
import { st, refMode, themeMode } from '../state.js';
import { go } from '../router.js';
import { fmtNum } from './kit.jsx';

// Состояние скважин по ходу сюжета
export function wellStatuses(s) {
  const m = {};
  const runs = Object.values(s.runs);
  const chain = runs.filter((r) => r.chain === 'C2');
  const b3 = chain.find((r) => r.proc === 'Б3');
  const d4 = chain.find((r) => r.proc === 'Д4');
  const d2 = chain.find((r) => r.proc === 'Д2');
  let hero = 'alarm';
  if (b3 && b3.status === 'active' && !b3.hist.some((h) => h.code === '3.13')) hero = 'repair';
  if (d4 && d4.hist.some((h) => h.code === '4.8')) hero = 'work';
  if (d2 && d2.hist.some((h) => h.code === '2.11')) hero = 'work';
  m.w2117 = hero;
  for (const r of runs) {
    if (r.chain || !r.obj.startsWith('w') || !WELL[r.obj]) continue;
    if (r.proc === 'Б3' && r.status === 'active') m[r.obj] = 'repair';
    if (r.proc === 'Б3' && r.status === 'done') m[r.obj] = 'work';
  }
  // Р4: нагнетательная скважина ячейки 3 — простой → ремонт → под закачкой
  const krsWell = P4.cells.find((c) => c.krs).inj;
  m[krsWell] = p4State(s).krs;
  return m;
}

// Текущие замеры скважины с учётом хода сценария (скв. 2117: отклонение → ремонт → режим восстановлен)
export function wellNow(w, stt) {
  if (w.num === '2117') {
    if (stt === 'alarm') return { qO: 3.8, qL: 31 };
    if (stt === 'repair') return { qO: 0, qL: 0 };
    return { qO: 6.1, qL: 54 };
  }
  return { qO: w.qO, qL: w.qL };
}

export const STATUS_LABEL = { work: 'В работе', warn: 'Отклонение режима', alarm: 'Отклонение добычи', repair: 'В ремонте', stop: 'Простой', inj: 'Нагнетательная', drill: 'Бурение' };

const NI = ({ d, f }) => <svg width="17" height="17" viewBox="0 0 24 24" fill={f ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d={d} /></svg>;

export function Field3D({ mode = 'overview', focus = 'w2117', theme: theme0, interactive = true, autoRotate = false, labels = true, height = 460, legend = true, hint = true, nav: navProp, layer = 'sat', presK = 0, cells = false, selected = null, cellFocus = null, onPick, children, style }) {
  const theme = theme0 || themeMode.value;
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const nav = navProp ?? true;
  const mini = typeof height === 'number' && height < 400;
  const el = useRef(null);
  const sc = useRef(null);
  const [tip, setTip] = useState(null);
  const [cut, setCut] = useState(false);
  const [help, setHelp] = useState(false);
  const [full, setFull] = useState(false);
  const act = (fn) => (e) => { e.stopPropagation(); if (sc.current) fn(sc.current); };
  const onKey = (e) => {
    const x = sc.current; if (!x) return;
    const k = e.key.toLowerCase();
    const map = { arrowleft: () => x.pan(-1, 0), a: () => x.pan(-1, 0), ф: () => x.pan(-1, 0), arrowright: () => x.pan(1, 0), d: () => x.pan(1, 0), в: () => x.pan(1, 0),
      arrowup: () => x.pan(0, 1), w: () => x.pan(0, 1), ц: () => x.pan(0, 1), arrowdown: () => x.pan(0, -1), s: () => x.pan(0, -1), ы: () => x.pan(0, -1),
      q: () => x.rotate(0.35), й: () => x.rotate(0.35), e: () => x.rotate(-0.35), у: () => x.rotate(-0.35), '+': () => x.zoom(0.75), '=': () => x.zoom(0.75), '-': () => x.zoom(1.33), r: () => x.resetView(), к: () => x.resetView() };
    if (map[k]) { e.preventDefault(); map[k](); }
  };
  const toggleFull = (e) => {
    e.stopPropagation();
    if (document.fullscreenElement) document.exitFullscreen(); else el.current.requestFullscreen();
  };
  useEffect(() => {
    const f = () => setFull(document.fullscreenElement === el.current);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  const s = st.value;

  useEffect(() => {
    const scene = new FieldScene(el.current, {
      mode, focus, theme, interactive, autoRotate, labels, layer, presK, cells,
      onPick: (id) => (pickRef.current ? pickRef.current(id) : id.startsWith('cell:') ? null : WELL[id] || id === 'blk3' ? go('/object/' + id) : go('/field?sel=' + id)),
      onHover: (id, e) => {
        if (!id) { setTip(null); return; }
        const r = el.current.getBoundingClientRect();
        setTip({ id, x: e.clientX - r.left, y: e.clientY - r.top });
      },
    });
    sc.current = scene;
    scene.setStatuses(wellStatuses(st.value));
    scene.setCellState(p4State(st.value).krs);
    return () => scene.dispose();
  }, [theme]);
  useEffect(() => { if (sc.current) { sc.current.setMode(mode, focus); setCut(false); } }, [mode, focus]);
  useEffect(() => { if (sc.current) { sc.current.setStatuses(wellStatuses(s)); sc.current.setCellState(p4State(s).krs); } }, [s]);
  useEffect(() => { if (sc.current) sc.current.setLayer(layer, presK); }, [layer, presK]);
  useEffect(() => { if (sc.current) sc.current.setCells(cells); }, [cells]);
  useEffect(() => { if (sc.current && selected !== undefined) sc.current.select(selected, !!selected); }, [selected]);
  useEffect(() => { if (sc.current && cells) sc.current.focusCell(cellFocus, !!cellFocus); }, [cellFocus]);

  const ws = wellStatuses(s);
  const w = tip && WELL[tip.id];
  const stt = w && (ws[w.id] || (w.type === 'inj' ? 'inj' : w.status));
  return (
    <div class={`fs ${theme === 'dark' ? 'dark' : ''} ${full ? 'full' : ''}`} style={{ height, ...style }} ref={el} tabIndex={interactive ? 0 : -1} onKeyDown={interactive ? onKey : undefined}>
      {interactive && nav && (
        <div class={`fs-nav ${mini ? 'mini' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
          <div class="grp">
            <button title="Приблизить (+)" onClick={act((x) => x.zoom(0.72))}><NI d="M12 5v14M5 12h14" /></button>
            <button title="Отдалить (−)" onClick={act((x) => x.zoom(1.38))}><NI d="M5 12h14" /></button>
          </div>
          {!mini && <div class="grp">
            <button title="Повернуть влево (Q)" onClick={act((x) => x.rotate(0.4))}><NI d="M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4" /></button>
            <button title="Повернуть вправо (E)" onClick={act((x) => x.rotate(-0.4))}><NI d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4" /></button>
            <button title="Смотреть сверху" onClick={act((x) => x.rotate(0, -0.3))}><NI d="M12 19V5M6 11l6-6 6 6" /></button>
            <button title="Смотреть сбоку" onClick={act((x) => x.rotate(0, 0.3))}><NI d="M12 5v14M6 13l6 6 6-6" /></button>
          </div>}
          {mini ? <div class="grp">
            <button title="Исходный вид (R)" onClick={act((x) => { x.resetView(); setCut(false); })}><NI d="M3 11l9-7 9 7M5 10v10h14V10" /></button>
          </div> : <div class="grp pad">
            <span /><button title="Вперёд (W, ↑)" onClick={act((x) => x.pan(0, 1))}><NI d="M12 6l-5 6h10z" f /></button><span />
            <button title="Влево (A, ←)" onClick={act((x) => x.pan(-1, 0))}><NI d="M6 12l6-5v10z" f /></button>
            <button title="Исходный вид (R)" onClick={act((x) => { x.resetView(); setCut(false); })}><NI d="M3 11l9-7 9 7M5 10v10h14V10" /></button>
            <button title="Вправо (D, →)" onClick={act((x) => x.pan(1, 0))}><NI d="M18 12l-6-5v10z" f /></button>
            <span /><button title="Назад (S, ↓)" onClick={act((x) => x.pan(0, -1))}><NI d="M12 18l-5-6h10z" f /></button><span />
          </div>}
          <div class="grp">
            <button class={cut ? 'on' : ''} title="Разрез: показать пласт и стволы под поверхностью" onClick={act((x) => setCut(x.setCut(!cut)))}><NI d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5" /></button>
            <button title={full ? 'Выйти из полноэкранного режима' : 'Во весь экран'} onClick={toggleFull}><NI d={full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} /></button>
            {!mini && <button class={help ? 'on' : ''} title="Как управлять" onClick={(e) => { e.stopPropagation(); setHelp(!help); }}><NI d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5h.01" /></button>}
          </div>
        </div>
      )}
      {help && (
        <div class="fs-help" onClick={() => setHelp(false)}>
          <b>Управление моделью</b>
          <div><i>Левая кнопка мыши</i>вращение</div>
          <div><i>Правая кнопка мыши</i>перемещение</div>
          <div><i>Колесо</i>масштаб к курсору</div>
          <div><i>Двойной клик</i>приблизить к точке</div>
          <div><i>Клик по скважине</i>карточка / показать в разрезе</div>
          <div><i>W A S D, стрелки</i>перемещение</div>
          <div><i>Q / E</i>поворот</div>
          <div><i>+ / −</i>масштаб</div>
          <div><i>R</i>исходный вид</div>
        </div>
      )}
      {children && <div class="fs-ui">{children}</div>}
      {legend && (
        <div class="fs-legend">
          {[['work', 'В работе'], ['warn', 'Отклонение режима'], ['alarm', 'Отклонение добычи'], ['repair', 'Ремонт'], ['stop', 'Простой'], ['inj', 'Нагнетательные']].map(([k, l]) => (
            <span><i class="dot" style={{ background: STATUS_COLOR[k] }} />{l}</span>
          ))}
        </div>
      )}
      {w && (
        <div class="fs-tip" style={{ left: Math.min(tip.x + 14, (el.current?.clientWidth || 600) - 220), top: tip.y + 14 }}>
          <b>скв. {w.num}</b> <span style={{ color: STATUS_COLOR[stt] }}>● </span><span class="xs">{STATUS_LABEL[stt]}</span>
          {w.type === 'prod' && <>
            <div class="r">Способ<i>{w.gno}</i></div>
            <div class="r">Дебит нефти<i>{fmtNum(wellNow(w, stt).qO, 1)} т/сут</i></div>
            <div class="r">Дебит жидкости<i>{wellNow(w, stt).qL} м³/сут</i></div>
            <div class="r">Обводнённость<i>{w.wc}%</i></div>
          </>}
          {w.type === 'inj' && <div class="r">Приёмистость<i>{w.qInj} м³/сут</i></div>}
          {w.type === 'drill' && <div class="r">Забой<i>горизонтальный участок</i></div>}
        </div>
      )}
    </div>
  );
}
