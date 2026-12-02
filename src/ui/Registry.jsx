// Реестр объектов актива на MUI DataGrid: скважины, участки, наземные объекты, модели и программы
import { useState, useMemo } from 'preact/hooks';
import { DataGrid, useGridApiRef } from '@mui/x-data-grid';
import { Box, Chip, Stack, Tab, Tabs, Paper, Typography, TextField, MenuItem, Button } from '@mui/material';
import { Mui } from './mui.jsx';
import { wellStatuses, STATUS_LABEL, wellNow } from './Field3D.jsx';
import { STATUS_COLOR } from '../three/scene.js';
import { procName } from '../data/catalog.js';
import { st, role } from '../state.js';
import { nodeOf } from '../engine/exec.js';
import { go } from '../router.js';
import { GEO, NODE, FIELD, NEW_WELL, BLOCKS, inBlock, pres } from '../data/field.js';
import { OBJ } from '../data/story.js';
import { WORKS, workState } from '../data/works.js';
import { wellProfile } from './Objects.jsx';
import { p4State } from './chain.js';
import { fmtNum, Tabs as Seg } from './kit.jsx';

const blockOf = (w) => BLOCKS.find((b) => inBlock(b, w.x, w.z));
const stOf = (ws, w) => ws[w.id] || (w.type === 'inj' ? 'inj' : w.type === 'drill' ? 'drill' : w.status);
const ORDER = { alarm: 0, drill: 1, repair: 2, warn: 3, stop: 4, work: 5, inj: 6 };

function worksOf(s, id) {
  const out = [];
  for (const wid of Object.keys(WORKS)) {
    const W = WORKS[wid];
    const ws = workState(s, wid);
    if (ws.exists && !ws.finished && (W.obj === id || Object.values(W.orders).some((o) => o.obj === id))) out.push({ t: W.kind, href: `/work/${wid}` });
  }
  for (const r of Object.values(s.runs)) if (!r.chain && r.obj === id && r.status === 'active') out.push({ t: procName(r.proc), href: `/run/${r.id}` });
  return out;
}

const Status = ({ k }) => <Stack direction="row" spacing={1} alignItems="center"><Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: STATUS_COLOR[k] }} /><span>{STATUS_LABEL[k]}</span></Stack>;
const WorkChips = ({ works }) => (
  <Stack direction="row" spacing={0.5} sx={{ overflow: 'hidden', minWidth: 0, '& .MuiChip-root': { maxWidth: '100%' } }}>
    {works.map((x) => <Chip size="small" color="primary" variant="outlined" label={x.t} onClick={(e) => { e.stopPropagation(); go(x.href); }} />)}
  </Stack>
);

const gridProps = {
  density: 'compact', disableRowSelectionOnClick: true, showToolbar: true, autoHeight: true,
  pageSizeOptions: [25, 50, 100],
  slotProps: { toolbar: { csvOptions: { delimiter: ';', utf8WithBom: true, fileName: 'Реестр объектов' }, printOptions: { disableToolbarButton: true } } },
  sx: { '& .MuiDataGrid-cell': { display: 'flex', alignItems: 'center' } },
};

// ---------- Скважины: единый реестр (объекты, двойники, блок, карта) ----------
const F0 = { q: '', type: 'all', gno: 'all', blk: 'all', node: 'all', tel: 'all' };
export function WellsGrid({ ids = null, onPick, selected, initial = 'att', type: type0, title }) {
  const s = st.value;
  const ws = wellStatuses(s);
  const api = useGridApiRef();
  const [quick, setQuick] = useState(initial === 'prod' || initial === 'inj' ? 'all' : initial);
  const [f, setF] = useState({ ...F0, type: type0 || (initial === 'prod' || initial === 'inj' ? initial : 'all') });
  const set = (k, v) => setF({ ...f, [k]: v });
  const rows = useMemo(() => [...GEO.wells, NEW_WELL].filter((w) => !ids || ids.has(w.id)).map((w) => {
    const k = stOf(ws, w);
    const now = w.type === 'prod' ? wellNow(w, k) : {};
    const p = w.type === 'drill' ? {} : wellProfile(w, k);
    const b = blockOf(w);
    return {
      id: w.id, w, num: Number(w.num), k, stOrder: ORDER[k], status: STATUS_LABEL[k], type: w.type,
      gno: w.type === 'prod' ? w.gno : w.type === 'inj' ? 'нагнетательная' : 'ГС, бурение',
      blk: b?.name || '—', blkId: b?.id || 'none', nodeId: w.agzu || w.vrp || '', node: NODE[w.agzu || w.vrp]?.name || '—',
      qO: w.type === 'prod' ? now.qO : null, qL: w.type === 'inj' ? w.qInj : w.type === 'prod' ? now.qL : null,
      wc: w.type === 'prod' ? w.wc : null, run: p.equip?.run ?? null,
      tel: w.type === 'prod' ? (w.isu ? (w.pressure ? 'ИСУ · давление' : 'ИСУ') : 'нет') : w.type === 'inj' ? (w.flowmeter ? 'расходомер' : 'нет') : 'онлайн',
      works: worksOf(s, w.id),
    };
  }), [s, ids]);
  const isAtt = (r) => ['alarm', 'warn', 'repair', 'drill'].includes(r.k);
  const byF = (r) => (!f.q || String(r.num).includes(f.q.replace(/\D/g, ''))) && (f.type === 'all' || r.type === f.type) && (f.gno === 'all' || r.gno === f.gno)
    && (f.blk === 'all' || r.blkId === f.blk) && (f.node === 'all' || r.nodeId === f.node)
    && (f.tel === 'all' || (f.tel === 'isu' ? r.tel.startsWith('ИСУ') : f.tel === 'pres' ? r.tel.includes('давление') : r.tel === 'нет'));
  const base = rows.filter(byF);
  const list = base.filter((r) => quick === 'all' || (quick === 'att' ? isAtt(r) : r.k === quick));
  const nAct = Object.entries(f).filter(([k, v]) => v !== F0[k]).length;
  const prod = list.filter((r) => r.qO != null);
  const injV = f.type === 'inj';
  const cols0 = [
    { field: 'num', headerName: 'Скважина', width: 92, renderCell: (p) => <b>скв. {p.value}</b> },
    { field: 'stOrder', headerName: 'Состояние', width: 168, renderCell: (p) => <Status k={p.row.k} />, valueFormatter: (v, r) => r.status },
    { field: 'gno', headerName: 'Способ', width: 112 },
    { field: 'blk', headerName: 'Блок', width: 72 },
    { field: 'node', headerName: injV ? 'ВРП' : 'АГЗУ', width: 82 },
    { field: 'qO', headerName: 'Нефть, т/сут', description: 'Дебит нефти, т/сут', type: 'number', width: 100, valueFormatter: (v) => (v == null ? '—' : fmtNum(v, 1)) },
    { field: 'qL', headerName: injV ? 'Приёмист., м³/сут' : 'Жидк., м³/сут', description: 'Дебит жидкости (у нагнетательных — приёмистость), м³/сут', type: 'number', width: 108, valueFormatter: (v) => (v == null ? '—' : fmtNum(v)) },
    { field: 'wc', headerName: 'Обводн., %', type: 'number', width: 92, valueFormatter: (v) => (v == null ? '—' : v) },
    { field: 'run', headerName: 'Наработка', description: 'Наработка оборудования, сут', type: 'number', width: 96, valueFormatter: (v) => (v == null ? '—' : v) },
    { field: 'tel', headerName: 'Телеметрия', width: 118 },
    { field: 'works', headerName: 'В работе', flex: 1, minWidth: 140, sortable: false, renderCell: (p) => <WorkChips works={p.value} />, valueFormatter: (v) => v.map((x) => x.t).join(', ') },
    { field: 'card', headerName: '', width: 92, sortable: false, disableExport: true, renderCell: (p) => <Button size="small" onClick={(e) => { e.stopPropagation(); go('/object/' + p.id); }}>Карточка</Button> },
  ];
  const cols = injV ? cols0.filter((c) => !['gno', 'qO', 'wc', 'run'].includes(c.field)) : cols0;
  const segs = [['att', 'Требуют внимания', base.filter(isAtt).length], ...['alarm', 'warn', 'repair', 'stop'].map((k) => [k, STATUS_LABEL[k], base.filter((r) => r.k === k).length]), ['all', 'Все', base.length]];
  const sel = (label, k, items, w = 150) => (
    <TextField select size="small" label={label} value={f[k]} onChange={(e) => set(k, e.target.value)} sx={{ minWidth: w }}>
      <MenuItem value="all">Все</MenuItem>{items.map(([v, l]) => <MenuItem value={v}>{l}</MenuItem>)}
    </TextField>
  );
  return (
    <Mui>
      <Box>
        {title && <Box sx={{ px: 2.5, pt: 2 }}>{title}</Box>}
        <div class="row wrap" style={{ gap: 10, padding: '14px 20px 0' }}>
          <Seg value={quick} onChange={setQuick} items={segs.map(([v, l, n]) => [v, `${l} · ${n}`])} />
        </div>
        <Stack direction="row" spacing={1.25} useFlexGap flexWrap="wrap" alignItems="center" sx={{ px: 2.5, pt: 1.75 }}>
          <TextField size="small" label="Номер скважины" value={f.q} onChange={(e) => set('q', e.target.value)} sx={{ width: 170 }} />
          {sel('Назначение', 'type', [['prod', 'Добывающие'], ['inj', 'Нагнетательные'], ['drill', 'В бурении']])}
          {sel('Способ', 'gno', [['УЭЦН', 'УЭЦН'], ['ШГН', 'ШГН']], 120)}
          {sel('Блок', 'blk', [...BLOCKS.map((b) => [b.id, b.name]), ['none', 'Вне блоков']], 130)}
          {sel('АГЗУ / ВРП', 'node', [...GEO.agzu.map((a) => [a.id, a.name]), ...GEO.vrp.map((v) => [v.id, v.name])], 130)}
          {sel('Телеметрия', 'tel', [['isu', 'ИСУ'], ['pres', 'Датчик давления'], ['none', 'Без телеметрии']], 150)}
          {nAct > 0 && <Button size="small" onClick={() => setF(F0)}>Сбросить · {nAct}</Button>}
          <Box sx={{ flex: 1 }} />
          <Button size="small" variant="outlined" onClick={() => api.current.exportDataAsCsv({ delimiter: ';', utf8WithBom: true, fileName: 'Фонд скважин' })}>Выгрузить</Button>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, py: 1.25 }}>
          Найдено <b>{list.length}</b> из {rows.length}{prod.length > 0 && <> · нефть <b>{fmtNum(prod.reduce((a, r) => a + r.qO, 0), 1)}</b> т/сут · жидкость <b>{fmtNum(prod.reduce((a, r) => a + (r.qL || 0), 0))}</b> м³/сут</>}
        </Typography>
        <DataGrid apiRef={api} rows={list} columns={cols} autoHeight rowHeight={50} columnHeaderHeight={52} disableRowSelectionOnClick disableColumnMenu
          pageSizeOptions={[25, 50, 100]} initialState={{ sorting: { sortModel: [{ field: 'stOrder', sort: 'asc' }] }, pagination: { paginationModel: { pageSize: 25 } } }}
          getRowClassName={(p) => (p.id === selected ? 'row-sel' : '')}
          onRowClick={(p) => (onPick ? onPick(p.id) : go('/object/' + p.id))}
          sx={{ borderTop: '1px solid #e1e7f0', borderRadius: 0, '& .MuiDataGrid-cell': { display: 'flex', alignItems: 'center' }, '& .row-sel': { bgcolor: '#eef4ff' } }} />
      </Box>
    </Mui>
  );
}

function Wells({ ids }) {
  return <Paper variant="outlined" sx={{ borderRadius: '12px', overflow: 'hidden' }}><WellsGrid ids={ids} initial="att" /></Paper>;
}

// ---------- Участки ----------
// Показатели участка: фонд, добыча, закачка, пластовое давление и компенсация (для блока 3 — по ходу работы ППД)
export function blockStats(s, b, ws = wellStatuses(s)) {
  const p4 = p4State(s);
  const wl = GEO.wells.filter((w) => inBlock(b, w.x, w.z));
  const pr = wl.filter((w) => w.type === 'prod');
  const ij = wl.filter((w) => w.type === 'inj');
  const on = ij.filter((w) => stOf(ws, w) === 'inj');
  const alert = b.alert && p4.k < 1;
  return {
    wl, prod: pr.length, inj: ij.length, injOn: on.length,
    qO: pr.reduce((a, w) => a + wellNow(w, stOf(ws, w)).qO, 0), qInj: on.reduce((a, w) => a + (w.qInj || 0), 0),
    att: pr.filter((w) => ['alarm', 'warn', 'repair'].includes(stOf(ws, w))).length,
    P: b.alert ? (p4.k >= 1 ? 9.6 : 8.9) : wl.reduce((a, w) => a + pres(w.x, w.z, 0), 0) / wl.length,
    comp: b.alert ? (p4.k >= 1 ? 102 : 84) : b.comp, alert,
    state: b.alert ? (p4.k >= 1 ? 'Давление восстанавливается' : p4.launched ? 'Мероприятия ППД выполняются' : 'Снижение пластового давления') : 'В норме',
  };
}

export function BlocksGrid({ onPick, selected }) {
  const s = st.value;
  const ws = wellStatuses(s);
  const rows = BLOCKS.map((b) => ({ id: b.id, name: b.name, sub: b.sub, ...blockStats(s, b, ws) }));
  const cols = [
    { field: 'name', headerName: 'Участок', width: 200, renderCell: (p) => <Box sx={{ lineHeight: 1.3 }}><b>{p.value}</b><Typography variant="caption" color="text.secondary" display="block">{p.row.sub}</Typography></Box> },
    { field: 'P', headerName: 'Пласт. давление, МПа', type: 'number', width: 130, renderCell: (p) => <Box sx={{ width: '100%', textAlign: 'right', fontWeight: p.row.alert ? 700 : 400, color: p.row.alert ? 'error.main' : 'inherit' }}>{fmtNum(p.value, 1)}</Box> },
    { field: 'comp', headerName: 'Компенсация, %', description: 'Компенсация отбора закачкой', type: 'number', width: 120, renderCell: (p) => <Box sx={{ width: '100%', textAlign: 'right', fontWeight: p.value < 90 ? 700 : 400, color: p.value < 90 ? 'error.main' : 'inherit' }}>{p.value}</Box> },
    { field: 'qInj', headerName: 'Закачка, м³/сут', type: 'number', width: 120, valueFormatter: (v) => fmtNum(v) },
    { field: 'injOn', headerName: 'Нагнет. в работе', type: 'number', width: 120, valueFormatter: (v, r) => `${v} из ${r.inj}` },
    { field: 'prod', headerName: 'Добывающих', type: 'number', width: 110 },
    { field: 'qO', headerName: 'Нефть, т/сут', type: 'number', width: 110, valueFormatter: (v) => fmtNum(v, 1) },
    { field: 'att', headerName: 'Требуют внимания', type: 'number', width: 120 },
    { field: 'state', headerName: 'Состояние', flex: 1, minWidth: 220, renderCell: (p) => <Chip size="small" color={p.row.alert ? 'warning' : 'success'} variant="outlined" label={p.value} /> },
  ];
  return (
    <DataGrid {...gridProps} density="standard" rowHeight={58} columnHeaderHeight={52} hideFooter rows={rows} columns={cols}
      getRowClassName={(p) => (p.id === selected ? 'row-sel' : '')}
      onRowClick={(p) => (onPick ? onPick(p.id) : go(p.id === 'blk3' ? '/object/blk3' : `/field?sel=${p.id}`))}
      sx={{ ...gridProps.sx, '& .row-sel': { bgcolor: '#eef4ff' } }} />
  );
}

function Blocks() {
  return <Paper variant="outlined" sx={{ borderRadius: '12px', overflow: 'hidden' }}><BlocksGrid /></Paper>;
}

// ---------- Наземные объекты ----------
export function NodesGrid({ onPick, selected }) {
  const s = st.value;
  const ws = wellStatuses(s);
  const src = [
    { n: GEO.dns, kind: 'ДНС', wells: GEO.wells.filter((w) => w.type === 'prod') },
    { n: GEO.kns, kind: 'КНС', wells: GEO.wells.filter((w) => w.type === 'inj') },
    ...GEO.agzu.map((a) => ({ n: a, kind: 'АГЗУ', wells: GEO.wells.filter((w) => w.agzu === a.id) })),
    ...GEO.vrp.map((v) => ({ n: v, kind: 'ВРП', wells: GEO.wells.filter((w) => w.vrp === v.id) })),
  ];
  const rows = src.map(({ n, kind, wells }) => {
    const inj = kind === 'КНС' || kind === 'ВРП';
    return {
      id: n.id, name: n.name, kind, wells: wells.length,
      vol: inj ? wells.reduce((a, w) => a + (w.qInj || 0), 0) : wells.reduce((a, w) => a + wellNow(w, stOf(ws, w)).qL, 0),
      volKind: inj ? 'закачка' : 'жидкость',
      att: wells.filter((w) => ['alarm', 'warn', 'repair'].includes(stOf(ws, w))).length,
      meas: kind === 'АГЗУ' ? 'автоматически, раз в 5 мин' : 'телемеханика',
    };
  });
  const cols = [
    { field: 'name', headerName: 'Объект', width: 140, renderCell: (p) => <b>{p.value}</b> },
    { field: 'kind', headerName: 'Тип', width: 110, type: 'singleSelect', valueOptions: ['ДНС', 'КНС', 'АГЗУ', 'ВРП'] },
    { field: 'wells', headerName: 'Скважин', type: 'number', width: 110 },
    { field: 'vol', headerName: 'Объём, м³/сут', type: 'number', width: 140, valueFormatter: (v) => fmtNum(v) },
    { field: 'volKind', headerName: 'Поток', width: 120 },
    { field: 'att', headerName: 'Требуют внимания', type: 'number', width: 150 },
    { field: 'meas', headerName: 'Замер', flex: 1, minWidth: 200 },
  ];
  return (
    <DataGrid {...gridProps} rows={rows} columns={cols} initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
      getRowClassName={(p) => (p.id === selected ? 'row-sel' : '')}
      onRowClick={(p) => (onPick ? onPick(p.id) : go(`/field?sel=${p.id}`))}
      sx={{ ...gridProps.sx, '& .row-sel': { bgcolor: '#eef4ff' } }} />
  );
}

function Nodes() {
  return <Paper variant="outlined" sx={{ borderRadius: '12px', overflow: 'hidden' }}><NodesGrid /></Paper>;
}

// ---------- Модели, программы, проекты ----------
function Models({ ids }) {
  const s = st.value;
  const kind = { model: 'Модель', program: 'Программа', doc: 'Нормативный документ', pipe: 'Трубопровод', project: 'Проект', well: 'Проектная скважина' };
  const rows = Object.values(OBJ).filter((o) => o.kind !== 'block' && (!ids || ids.has(o.id))).map((o) => {
    const r = Object.values(s.runs).find((x) => x.obj === o.id && x.status === 'active');
    const n = r && r.tokens.map((k) => nodeOf(r.proc, k.n)).find(Boolean);
    return { id: o.id, name: o.name, kind: kind[o.kind] || '—', sub: o.sub, proc: r ? procName(r.proc) : '—', now: n ? n.title : '—', run: r?.id };
  });
  const cols = [
    { field: 'name', headerName: 'Наименование', width: 280, renderCell: (p) => <b>{p.value}</b> },
    { field: 'kind', headerName: 'Тип', width: 180, type: 'singleSelect', valueOptions: Object.values(kind) },
    { field: 'proc', headerName: 'Процесс', width: 280, renderCell: (p) => <Chip size="small" color="primary" variant="outlined" label={p.value} /> },
    { field: 'now', headerName: 'Текущий шаг', flex: 1, minWidth: 260 },
    { field: 'open', headerName: '', width: 110, sortable: false, filterable: false, renderCell: (p) => p.row.run && <Button size="small" onClick={(e) => { e.stopPropagation(); go('/run/' + p.row.run); }}>Открыть</Button> },
  ];
  return (
    <Paper variant="outlined" sx={{ borderRadius: '12px', overflow: 'hidden' }}>
      <DataGrid {...gridProps} hideFooter rows={rows} columns={cols} onRowClick={(p) => p.row.run && go('/run/' + p.row.run)} />
    </Paper>
  );
}

export function ObjectsRegistry() {
  const s = st.value;
  const r = role.value;
  const [tab, setTab] = useState('wells');
  let ids = null;
  if (r === 'contractor') ids = new Set(Object.values(s.runs).filter((x) => x.hist.some((h) => h.role === 'contractor') || x.tokens.some((k) => nodeOf(x.proc, k.n)?.role === 'contractor')).map((x) => x.obj));
  const items = r === 'contractor' ? [['wells', 'Скважины']] : [['wells', 'Скважины'], ['blocks', 'Участки'], ['nodes', 'Наземные объекты'], ['models', 'Модели и программы']];
  return (
    <Mui>
      <div class="page">
        <div class="ph">
          <div class="grow"><h1>{r === 'contractor' ? 'Мои объекты' : 'Объекты актива'}</h1><div class="lead">{FIELD.name} · {FIELD.ngdu}</div></div>
        </div>
        <Tabs value={tab} onChange={(e, v) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
          {items.map(([v, l]) => <Tab value={v} label={l} />)}
        </Tabs>
        {tab === 'wells' && <Wells ids={ids} />}
        {tab === 'blocks' && <Blocks />}
        {tab === 'nodes' && <Nodes />}
        {tab === 'models' && <Models ids={ids} />}
      </div>
    </Mui>
  );
}
