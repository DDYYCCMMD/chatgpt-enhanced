import { localizePage } from '../shared/extension-page.ts';
import '../shared/library-page.css';
import { bindBookmarkLibrary } from './library.ts';

void localizePage(document).then(() => {
  let dispose = bindBookmarkLibrary(document);
  window.addEventListener('pagehide', () => dispose());
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) dispose = bindBookmarkLibrary(document);
  });
});
