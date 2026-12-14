import '../shared/library-page.css';
import './style.css';
import { bindColorOverview } from './overview.ts';

let dispose = bindColorOverview(document);
window.addEventListener('pagehide', () => dispose());
window.addEventListener('pageshow', (event) => {
  if (event.persisted) dispose = bindColorOverview(document);
});
