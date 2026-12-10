import { render } from 'preact';
import './abai/tokens.css';
import './abai/kit.css';
import './styles.css';
import { App } from './App.jsx';
import { Mui } from './ui/mui.jsx';

render(<Mui><App /></Mui>, document.getElementById('app'));
