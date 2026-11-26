import './style.css';
import { Game } from './app';

const params = new URLSearchParams(location.search);
const game = new Game(document.querySelector<HTMLElement>('#app')!, { autoplay: params.get('autoplay') === '1' });

// Explicit instrumentation only, for tests and the smoke run.
declare global { interface Window { bbm?: Game } }
if (params.has('test') || params.get('debug') === '1' || params.has('autoplay')) window.bbm = game;
