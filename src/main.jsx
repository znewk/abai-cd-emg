import { render } from 'preact';
import './abai/tokens.css';
import './abai/kit.css';
import './styles.css';
import './data/asset.js'; // единый источник чисел: состояния скважин до первой отрисовки
import { App } from './App.jsx';
import { Mui } from './ui/mui.jsx';

render(<Mui><App /></Mui>, document.getElementById('app'));
