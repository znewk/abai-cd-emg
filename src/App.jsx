import { route } from './router.js';
import { role, st } from './state.js';
import { Header, PageBar, Toasts } from './ui/Shell.jsx';
import { ObjDrawer } from './ui/Module.jsx';
import { ExecDialog } from './ui/Exec.jsx';
import { Login } from './ui/Login.jsx';
import { WorkPage, WorksPage, OrderPage, InboxPage } from './ui/Work.jsx';
import { WORKS } from './data/works.js';
import { Task } from './ui/Task.jsx';
import { RunPage, RunsPage } from './ui/Run.jsx';
import { TwinPage, ObjectsPage } from './ui/Asset.jsx';
import { FieldPage } from './ui/FieldMap.jsx';
import { PlastTwin } from './ui/TwinPlast.jsx';
import { ProdTwin } from './ui/TwinProd.jsx';
import { WellTwin } from './ui/TwinWell.jsx';
import { InfraTwin } from './ui/TwinInfra.jsx';
import { DataTwin } from './ui/TwinData.jsx';
import { ProcessesPage, ProcessPage, AiPage, AiCard, AboutPage } from './ui/Ref.jsx';
import { TWINS, procName, PROC } from './data/catalog.js';
import { SummaryPage, ContractorHome } from './ui/pages/Summary.jsx';
import { DeviationsPage } from './ui/pages/Deviations.jsx';
import { DevCardPage } from './ui/pages/DevCard.jsx';
import { MyTasksPage } from './ui/pages/MyTasks.jsx';
import { ProductionPage } from './ui/pages/Production.jsx';
import { PlanningPage } from './ui/pages/Planning.jsx';
import { DataQualityPage } from './ui/pages/DataQuality.jsx';
import { WellsPage } from './ui/pages/Wells.jsx';
import { WellCardPage } from './ui/pages/WellCard.jsx';
import { ReservoirPage } from './ui/pages/Reservoir.jsx';
import { InfraPage } from './ui/pages/Infra.jsx';
import { RepairsPage } from './ui/pages/RepairsPage.jsx';
import { MeasuresPage } from './ui/pages/Measures.jsx';
import { go } from './router.js';
import { ActionDrawer } from './ui/dev/ActionDrawer.jsx';
import { DEV } from './data/asset.js';
import { nodeOf } from './engine/exec.js';

function page() {
  const [a, b, c] = route.value.parts;
  const s = st.value;
  const q = route.value.query;
  const r = role.value;
  const redirect = (to) => { setTimeout(() => go(to), 0); return [null, []]; };
  switch (a) {
    // Уровень 1: стартовая страница роли
    case undefined:
      if (r === 'contractor') return [<ContractorHome />, [], true];
      if (r === 'kmgi' || r === 'pi') return [<MyTasksPage />, [], true];
      return [<SummaryPage key={r} />, [], true];
    // Уровень 2–3: отклонения и задачи
    case 'dev': return b ? [<DevCardPage key={b} id={b} />, [['Отклонения', '/dev'], [DEV[b]?.obj || 'Отклонение']], true] : [<DeviationsPage />, [['Отклонения']], true];
    case 'tasks': case 'inbox': return [<MyTasksPage />, [['Задачи']], true];
    case 'works': case 'runs': return [<WorksPage />, [['Задачи', '/tasks'], ['Работы']]];
    case 'work': return [<WorkPage key={b + (route.value.query.act || '')} wid={b} focusAct={route.value.query.act} />, [['Задачи', '/tasks'], [WORKS[b]?.title || 'Работа']]];
    case 'order': return [<OrderPage key={b + c} wid={b} oid={c} />, [['Заявки', '/tasks'], [WORKS[b]?.orders[c]?.title || 'Заявка']]];
    // Актив
    case 'prod': return [<ProductionPage key={q.view || ''} />, [['Добыча']], true];
    case 'wells': return [<WellsPage />, [['Скважины']], true];
    case 'well': return [<WellCardPage key={b + (q.tab || '')} num={b} />, [['Скважины', '/wells'], ['скв. ' + b]], true];
    case 'reservoir': return [<ReservoirPage />, [['Пласт и ППД']], true];
    case 'infra': return [<InfraPage />, [['Наземная инфраструктура']], true];
    case 'data': return [<DataQualityPage />, [['Качество данных']], true];
    case 'repairs': return [<RepairsPage />, [['Ремонты и бригады']], true];
    case 'measures': return [<MeasuresPage />, [['Мероприятия и эффект']], true];
    case 'planning': return [<PlanningPage />, [['Планирование']], true];
    // Прежние адреса → новые экраны
    case 'losses': return redirect('/prod?view=loss');
    case 'actions': return redirect('/planning?view=gtm');
    case 'efficiency': return redirect('/dev?view=sla');
    case 'objects': return redirect('/wells');
    case 'object': return redirect(b === 'blk3' ? '/dev/d-blk3' : '/well/' + (b || '').replace(/^w/, ''));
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
    case 'chain': return [<WorkPage key={'chain' + (b || 'C1')} wid={b || 'C1'} />, [['Задачи', '/tasks'], [WORKS[b || 'C1'].title]]];
    case 'twin': if (b === 'plast') return [<PlastTwin />, [['ЦД пласта']], true];
      if (b === 'prod') return [<ProdTwin key={route.value.query.o || ''} />, [['ЦД добычи']], true];
      if (b === 'well') return [<WellTwin key={(route.value.query.w || '') + (route.value.query.tab || '')} />, [['ЦД скважины']], true];
      if (b === 'infra') return [<InfraTwin key={route.value.query.sel || ''} />, [['ЦД наземной инфраструктуры']], true];
      if (b === 'data') return [<DataTwin />, [['Единые данные']], true];
      return [<TwinPage key={b} id={b} />, [[b === 'data' ? 'Единые данные' : TWINS[b]?.name || 'Двойник']]];
    case 'field': return [<FieldPage />, [['Справка'], ['Карта актива 3D']]];
    case 'processes': return [<ProcessesPage />, [['Процессы TO-BE']]];
    case 'process': return [<ProcessPage key={b} code={b} />, [['Процессы TO-BE', '/processes'], [PROC[b] ? `${b} · ${procName(b)}` : b]]];
    case 'ai': return b ? [<AiCard key={b} code={b} />, [['ИИ в процессах', '/ai'], [b]]] : [<AiPage />, [['ИИ в процессах']]];
    case 'about': return [<AboutPage />, [['О системе']]];
    default: return redirect('/');
  }
}

export function App() {
  if (!role.value) return <Login />;
  const [el, crumbs, mod] = page();
  return (
    <div class="app2">
      <Header />
      <main class="main">
        {!mod && <PageBar crumbs={crumbs} />}
        {el}
      </main>
      <Toasts />
      <ObjDrawer />
      <ExecDialog />
      <ActionDrawer />
    </div>
  );
}
