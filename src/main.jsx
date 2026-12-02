import { render } from 'preact';
import '@fontsource-variable/inter';
import './styles.css';
import { App } from './App.jsx';
import { Mui } from './ui/mui.jsx';

render(<Mui><App /></Mui>, document.getElementById('app'));
