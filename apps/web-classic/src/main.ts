import './style.css';
import { XashClassicEngine } from './engine/xashBootstrap';
import { mountClassicApp } from './ui/launcherUi';

const root = document.getElementById('classic-root');
if (!root) {
  throw new Error('Missing #classic-root element');
}

const engine = new XashClassicEngine();
const disposeUi = mountClassicApp(root, engine);

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    disposeUi();
    engine.destroy();
  });
}
