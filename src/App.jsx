import { route } from './router.js';
import { role, st } from './state.js';
import { Sidebar, Topbar, Toasts } from './ui/Shell.jsx';
import { ExecDialog } from './ui/Exec.jsx';
import { Login } from './ui/Login.jsx';
import { Desk } from './ui/Desk.jsx';
import { WorkPage, WorksPage, OrderPage, InboxPage } from './ui/Work.jsx';
import { WORKS } from './data/works.js';
import { Tasks } from './ui/Tasks.jsx';
import { Task } from './ui/Task.jsx';
import { RunPage, RunsPage } from './ui/Run.jsx';
import { TwinPage, ObjectsPage } from './ui/Asset.jsx';
import { WellPage, BlockPage } from './ui/Objects.jsx';
import { FieldPage } from './ui/FieldMap.jsx';
import { ObjectsRegistry } from './ui/Registry.jsx';
import { ProcessesPage, ProcessPage, AiPage, AiCard, AboutPage } from './ui/Ref.jsx';
import { TWINS, procName, PROC } from './data/catalog.js';
import { nodeOf } from './engine/exec.js';

function page() {
  const [a, b, c] = route.value.parts;
  const s = st.value;
  switch (a) {
    case undefined: return [<Desk />, []];
    case 'inbox': case 'tasks': return [<InboxPage />, [['Входящие']]];
    case 'works': case 'runs': return [<WorksPage />, [['Работы']]];
    case 'work': return [<WorkPage key={b + (route.value.query.act || '')} wid={b} focusAct={route.value.query.act} />, [['Работы', '/works'], [WORKS[b]?.title || 'Работа']]];
    case 'order': return [<OrderPage key={b + c} wid={b} oid={c} />, [['Входящие', '/inbox'], [WORKS[b]?.orders[c]?.title || 'Заявка']]];
    case 'task': {
      const run = s.runs[b];
      const n = run && nodeOf(run.proc, c);
      if (run && run.chain && run.tokens.some((k) => k.n === c)) return [<WorkPage key={'w' + run.chain} wid={run.chain} />, [['Работы', '/works'], [WORKS[run.chain].title]]];
      return [<Task key={b + c} runId={b} nodeId={c} />, [['Входящие', '/inbox'], [n ? n.title : 'Поручение']]];
    }
    case 'run': {
      // Процесс в составе работы открывается как работа (подрядчику — его заявка)
      const ch = s.runs[b]?.chain;
      if (ch) {
        const oid = Object.keys(WORKS[ch].orders)[0];
        if (role.value === 'contractor' && oid) return [<OrderPage key={ch + oid} wid={ch} oid={oid} />, [['Входящие', '/inbox'], [WORKS[ch].orders[oid].title]]];
        return [<WorkPage key={'w' + ch} wid={ch} />, [['Работы', '/works'], [WORKS[ch].title]]];
      }
      return [<RunPage key={b} id={b} />, [['Работы', '/works'], [s.runs[b]?.title || 'Работа']]];
    }
    case 'chain': return [<WorkPage key={'chain' + (b || 'C1')} wid={b || 'C1'} />, [['Работы', '/works'], [WORKS[b || 'C1'].title]]];
    case 'twin': return [<TwinPage key={b} id={b} />, [[b === 'data' ? 'Единые данные' : TWINS[b]?.name || 'Двойник']]];
    case 'field': return [<FieldPage />, [['Карта актива']]];
    case 'objects': return [<ObjectsRegistry />, [['Объекты']]];
    case 'object': return b === 'blk3' ? [<BlockPage key={b} />, [['Объекты', '/objects'], ['Блок 3']]] : [<WellPage key={b} id={b} />, [['Объекты', '/objects'], ['скв. ' + (b || '').replace(/^w/, '')]]];
    case 'processes': return [<ProcessesPage />, [['Процессы TO-BE']]];
    case 'process': return [<ProcessPage key={b} code={b} />, [['Процессы TO-BE', '/processes'], [PROC[b] ? `${b} · ${procName(b)}` : b]]];
    case 'ai': return b ? [<AiCard key={b} code={b} />, [['ИИ в процессах', '/ai'], [b]]] : [<AiPage />, [['ИИ в процессах']]];
    case 'about': return [<AboutPage />, [['О системе']]];
    default: return [<Desk />, []];
  }
}

export function App() {
  if (!role.value) return <Login />;
  const [el, crumbs] = page();
  return (
    <div class="app">
      <Sidebar />
      <main class="main">
        <Topbar crumbs={crumbs} />
        {el}
      </main>
      <Toasts />
      <ExecDialog />
    </div>
  );
}
