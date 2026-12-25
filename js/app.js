/* Starts everything up. */
(async function (P) {
  'use strict';
  const { $ } = P;
  P.buildNav();
  await P.boot(); await P.restoreSession(); await P.loadPhoto();
  P.applyLook(); P.engine.init(P.S.compat); P.applySound(); P.applyPlay();
  P.buildPlayer(); P.booted = true;
  P.go(P.S.start); if (!P.q.track()) P.paintAmbient(null); P.emit('queue');
  if (P.db.temporary) P.toast('This browser blocks storage, so songs are only kept until you close the page');
  if (await P.spotify.boot()) P.openSpotify();
  const sp = new URLSearchParams(location.search), shared = [sp.get('url'), sp.get('text'), sp.get('title')].find((x) => x && P.parseLink(x)); // shared from another app (Android)
  if (sp.has('url') || sp.has('text')) { history.replaceState(null, '', location.pathname); shared ? P.pasteLink(shared.match(/https?:\/\/\S+/) ? shared.match(/https?:\/\/\S+/)[0] : shared) : P.toast('Only YouTube, SoundCloud and Spotify links can be added'); }

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,textarea,select,[role=slider],[contenteditable]') || $('#layers').children.length) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, onBtn = e.target.closest('button,a,summary');
    const run = { ' ': () => !onBtn && P.toggle(), n: P.next, p: P.prev, s: () => P.setShuffle(!P.S.shuffle), r: () => P.setRepeat({ none: 'all', all: 'one', one: 'none' }[P.S.repeat]), l: () => P.q.track() && P.setFav(P.q.track()), ArrowRight: () => P.seek(P.q.time() + 5), ArrowLeft: () => P.seek(P.q.time() - 5), ArrowUp: () => vol(0.05), ArrowDown: () => vol(-0.05), Escape: () => P.np.close(), '/': () => { P.go('library'); $('.searchbox input').focus(); } }[k];
    if (!run || (/^Arrow/.test(k) && (onBtn && onBtn.getAttribute('role') === 'radio'))) return; if (!(k === ' ' && onBtn)) e.preventDefault(); run();
  });
  const vol = (d) => { P.S.volume = P.clamp(P.S.volume + d, 0, 1); P.engine.volume(P.S.volume); P.save(); P.emit('modes'); };

  // drop files anywhere
  let depth = 0; const files = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', (e) => { if (files(e)) { depth++; document.body.classList.add('dropping'); } }); addEventListener('dragleave', (e) => { if (files(e) && --depth <= 0) { depth = 0; document.body.classList.remove('dropping'); } });
  addEventListener('dragover', (e) => { if (files(e)) e.preventDefault(); }); addEventListener('drop', (e) => { if (!files(e)) return; e.preventDefault(); depth = 0; document.body.classList.remove('dropping'); P.doImport([...e.dataTransfer.files]); });
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); P.installEvent = e; if (P.here().name === 'settings') P.redraw(); });
  // makes the app itself open offline
  if ('serviceWorker' in navigator && /^http/.test(location.protocol) && !window.PZ_SINGLE) navigator.serviceWorker.register('sw.js').catch((e) => console.warn(e));
  document.documentElement.classList.add('ready');
})(window.Pz);
