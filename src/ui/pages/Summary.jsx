// Стартовые экраны ролей (уровень 1, маршрут «/»). Экран 1600×1000 без прокрутки отвечает на вопрос роли;
// ниже сгиба — контекст. Без сайдбара и KPI-плиток; строка статуса — не больше трёх элементов (06b §4).
import { role } from '../../state.js';
import { SumCio } from './SumCio.jsx';
import { SumDzo } from './SumDzo.jsx';
import { SumNgdu } from './SumNgdu.jsx';
import { SumKmg } from './SumKmg.jsx';
import { SumContractor } from './SumContractor.jsx';

export function SummaryPage() {
  switch (role.value) {
    case 'dzo': return <SumDzo />;
    case 'ngdu': return <SumNgdu />;
    case 'kmg': return <SumKmg />;
    default: return <SumCio />;
  }
}

export function ContractorHome() { return <SumContractor />; }
