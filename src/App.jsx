import { route } from './router.js';
import { role, st } from './state.js';
import { Sidebar, Topbar, Toasts } from './ui/Shell.jsx';
import { Login } from './ui/Login.jsx';
import { Home } from './ui/Home.jsx';
import { Tasks } from './ui/Tasks.jsx';
import { Task } from './ui/Task.jsx';
import { RunPage, RunsPage } from './ui/Run.jsx';
import { TwinPage, FieldPage, ObjectsPage, ObjectPage } from './ui/Asset.jsx';
import { ProcessesPage, ProcessPage, AiPage, AiCard, AboutPage } from './ui/Ref.jsx';
import { TWINS, procName, PROC } from './data/catalog.js';
import { nodeOf } from './engine/exec.js';

function page() {
  const [a, b, c] = route.value.parts;
  const s = st.value;
  switch (a) {
    case undefined: return [<Home />, []];
    case 'tasks': return [<Tasks />, [['Мои задачи']]];
    case 'task': {
      const run = s.runs[b];
      const n = run && nodeOf(run.proc, c);
      return [<Task key={b + c} runId={b} nodeId={c} />, [['Мои задачи', '/tasks'], [n ? n.title : 'Задача']]];
    }
    case 'run': return [<RunPage key={b} id={b} />, [['Мои процессы', '/runs'], [s.runs[b]?.title || 'Процесс']]];
    case 'runs': return [<RunsPage />, [['Мои процессы']]];
    case 'chain': return [<RunPage key="chain" chain="C1" />, [['Мои процессы', '/runs'], ['Сквозной сценарий']]];
    case 'twin': return [<TwinPage key={b} id={b} />, [[b === 'data' ? 'Единые данные' : TWINS[b]?.name || 'Двойник']]];
    case 'field': return [<FieldPage />, [['Карта актива']]];
    case 'objects': return [<ObjectsPage />, [['Объекты']]];
    case 'object': return [<ObjectPage key={b} id={b} />, [['Объекты', '/objects'], ['скв. ' + (b || '').replace(/^w/, '')]]];
    case 'processes': return [<ProcessesPage />, [['Процессы TO-BE']]];
    case 'process': return [<ProcessPage key={b} code={b} />, [['Процессы TO-BE', '/processes'], [PROC[b] ? `${b} · ${procName(b)}` : b]]];
    case 'ai': return b ? [<AiCard key={b} code={b} />, [['ИИ в процессах', '/ai'], [b]]] : [<AiPage />, [['ИИ в процессах']]];
    case 'about': return [<AboutPage />, [['О системе']]];
    default: return [<Home />, []];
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
    </div>
  );
}
