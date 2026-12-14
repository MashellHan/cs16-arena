import './style.css';
import { XashClassicEngine } from './engine/xashBootstrap';
import { mountClassicApp } from './ui/launcherUi';

const root = document.getElementById('classic-root');
if (!root) {
  throw new Error('Missing #classic-root element');
}

const engine = new XashClassicEngine();
mountClassicApp(root, engine);
