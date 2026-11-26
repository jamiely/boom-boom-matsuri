import './style.css';
import { Game } from './app';
import { chefGallery } from './render/chef-gallery';

const params = new URLSearchParams(location.search);
const root = document.querySelector<HTMLElement>('#app')!;

// Explicit instrumentation only, for tests and the smoke run.
declare global { interface Window { bbm?: Game } }
if (params.get('chefs') === '1') chefGallery(root);
else {
  const game = new Game(root, { autoplay: params.get('autoplay') === '1' });
  if (params.has('test') || params.get('debug') === '1' || params.has('autoplay')) window.bbm = game;
}
