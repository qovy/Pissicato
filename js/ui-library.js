/* Library, albums, artists, playlists, import and export. */
(function (P) {
  'use strict';
  const { $, h, icon } = P;
  P.views = P.views || {};

  /* ---------- moving between screens ---------- */
  const TABS = [['library', 'Library', 'note'], ['discover', 'Discover', 'search'], ['sound', 'Sound', 'sliders'], ['settings', 'Settings', 'gear']];
  let here = null, undo = null; const scrolls = {};
  P.go = (name, arg, { back } = {}) => {
    if (P.np && P.np.open) P.np.close();
    const view = $('#view'), tab = TABS.some((t) => t[0] === name); if (here) scrolls[here.name + (here.arg || '')] = view.scrollTop;
    if (undo) { undo(); undo = null; }
    if (!tab) { const from = here && TABS.some((t) => t[0] === here.name) ? here : (here && here.from) || { name: 'library' }; here = { name, arg, from }; undo = P.layer(() => { undo = null; P.go(here.from.name, here.from.arg, { back: true }); }); } else here = { name, arg };
    draw(back ? 'back' : tab ? 'fade' : 'push'); view.scrollTop = back || tab ? scrolls[name + (arg || '')] || 0 : 0;
    P.$$('#nav button[data-tab]').forEach((b) => { const on = b.dataset.tab === (tab ? name : here.from.name); b.setAttribute('aria-current', on ? 'page' : 'false'); if (on) $('#nav').style.setProperty('--i', TABS.findIndex((t) => t[0] === b.dataset.tab)); });
  };
  P.back = () => here.from && P.go(here.from.name, here.from.arg, { back: true });
  P.here = () => here;
  function draw(anim) { const el = P.views[here.name](here.arg); if (P.leave) { P.leave(); P.leave = null; } if (P.enter) { P.leave = P.enter; P.enter = null; } el.classList.add('screen', anim || 'still'); $('#view').replaceChildren(el); }
  P.redraw = () => { if (here) { const y = $('#view').scrollTop; draw(); $('#view').scrollTop = y; } };
  P.buildNav = () => {
    const pl = h('div', { class: 'side-lists' });
    $('#nav').replaceChildren(h('div', { class: 'brand' }, h('img', { src: P.$('link[rel=icon]').href, alt: '', width: '28', height: '28' }), 'Pissicato'), h('div', { class: 'tabs' }, h('i', { class: 'blob' }), TABS.map(([k, t, ic]) => h('button', { 'data-tab': k, onclick: () => { if (here.name === k) $('#view').scrollTo({ top: 0, behavior: P.motion() === 'off' ? 'auto' : 'smooth' }); else P.go(k); } }, icon(ic), h('span', {}, t)))), pl);
    const lists = () => pl.replaceChildren(h('h4', {}, 'Playlists'), ...P.smart.slice(0, 1).map((s) => h('button', { onclick: () => P.go('smart', s.id) }, icon(s.icon, 18), h('span', {}, s.name))), ...P.playlists.map((l) => h('button', { onclick: () => P.go('playlist', l.id) }, icon('list', 18), h('span', {}, l.name))));
    lists(); P.on('playlists library', lists);
  };

  /* ---------- import ---------- */
  P.doImport = async (files) => {
    if (!files.length) return; const b = P.busy('Adding your music'); let r;
    try { r = await P.importAny(files, b.step); } finally { b.close(); }
    const bits = []; if (r.added.length) bits.push(P.plural(r.added.length, 'song') + ' added'); if (r.links) bits.push(P.plural(r.links, 'online song') + ' added'); if (r.lists.length) bits.push(P.plural(r.lists.length, 'playlist') + ' added'); if (r.restored) bits.push('Backup restored'); if (r.skipped) bits.push(P.plural(r.skipped, 'song') + ' already here');
    if (r.added.length || r.links || r.lists.length) P.go('library');
    if (!r.missing.length && !r.failed.length && !r.full) return P.toast(bits.join(', ') || 'Nothing to add in there');
    const s = P.sheet('Import finished', h('div', { class: 'ask' }, bits.length > 0 && h('p', {}, bits.join(', ') + '.'), r.full && h('p', {}, 'Your device ran out of storage space, so the rest was not added.'),
      r.failed.length > 0 && [h('h3', {}, "Couldn't open"), h('ul', { class: 'plain' }, r.failed.slice(0, 50).map((x) => h('li', {}, x)))],
      r.missing.length > 0 && [h('h3', {}, `${P.plural(r.missing.length, 'song')} not in your library`), h('p', {}, 'The playlist names these songs but has no file or link for them. Look for one online:'), h('ul', { class: 'plain find' }, r.missing.slice(0, 200).map((m) => h('li', {}, h('span', {}, m.title, h('small', {}, m.artist)), h('button', { class: 'btn small', onclick: () => { s.close(); P.discoverQuery = (m.title + ' ' + m.artist).trim(); P.go('discover'); } }, 'Find'))))]));
  };
  const ACCEPT = 'audio/*,.mp3,.m4a,.aac,.flac,.ogg,.opus,.wav,.lrc,.zip,.m3u,.m3u8,.csv,.json';
  const canFolder = 'webkitdirectory' in document.createElement('input') && !/iPhone|iPad|Android/.test(navigator.userAgent);
  P.addMenu = (e) => P.menu([
    { icon: 'note', label: 'Songs from this device', run: () => P.pickFile(ACCEPT, true, P.doImport) },
    canFolder && { icon: 'folder', label: 'A whole folder', run: () => P.pickFile('', true, P.doImport, true) },
    { icon: 'list', label: 'Import a playlist or ZIP', note: 'M3U, CSV, ZIP', run: () => P.pickFile('.m3u,.m3u8,.csv,.zip,.json,audio/x-mpegurl,text/csv,application/zip,application/json', true, P.doImport) },
    { icon: 'right', label: 'Paste a link', note: 'YouTube, SoundCloud, Spotify', run: () => P.pasteLink() }, '-',
    { icon: 'list', label: 'New playlist', run: newList },
    { icon: 'save', label: 'Export whole library', note: 'ZIP', run: () => runExport((s) => P.exportAll(s)) },
  ], { title: 'Add music', at: P.at(e) });
  const runExport = async (fn) => { const b = P.busy('Preparing your file'); try { await fn(b.step); P.toast('Export ready'); } catch (e) { console.warn(e); P.toast(e.message || 'Export failed'); } finally { b.close(); } };
  P.runExport = runExport;
  P.exportMenu = (name, ids, at) => {
    const files = ids.filter((i) => !P.get(i).src).length;
    P.menu([
      { icon: 'save', label: 'Playlist and songs', note: 'ZIP', run: () => runExport((s) => P.exportList(name, ids, 'zip', s)) },
      { icon: 'list', label: 'Playlist for other players', note: 'M3U8', run: () => P.exportList(name, ids, 'm3u8') },
      { icon: 'list', label: 'Spreadsheet of songs', note: 'CSV', run: () => P.exportList(name, ids, 'csv') },
    ], { title: 'Export', at, head: files < ids.length && h('p', { class: 'hint' }, `${P.plural(ids.length - files, 'online song')} will be exported as links, not as audio files.`) });
  };
  const newList = async () => { const n = await P.prompt('New playlist', '', { place: 'Name', yes: 'Create' }); if (n) P.go('playlist', P.pl.create(n).id); };
  P.pasteLink = async (value = '') => {
    const v = await P.prompt('Paste a link', value, { yes: 'Add', place: 'https://', note: 'A song or playlist from YouTube, SoundCloud or Spotify, or a song from archive.org. In their app, tap Share, then Copy link.' }); if (!v) return;
    const t = P.parseLink(v); if (!t) return P.toast("That link isn't a song from YouTube, SoundCloud, Spotify or archive.org");
    if (P.tracks.has(t.id)) return P.toast('Already in your library'); P.look(t); P.toast('Adding…'); await P.describeLink(t); await P.keep([t]);
    P.toast(`Added "${t.title}"`, ['Play', () => P.play([t.id], 0, 'Links')]);
  };
  P.loadDemo = async () => { const b = P.busy('Making demo songs'); try { const d = await P.demoFiles((i, n) => b.step(i, n, '')); await P.importFiles(d.map((x) => x.file), { tags: d.map((x) => x.tags) }); } finally { b.close(); } };

  /* ---------- library ---------- */
  let query = '', picking = null;
  P.views.library = () => {
    const el = h('div'), body = h('div'), lib = P.S.lib;
    const bar = h('div', { class: 'tools' });
    const fill = () => { bar.replaceChildren(); body.replaceChildren(); if (query) return songs(P.search(query), true); if (!P.tracks.size && lib.tab !== 'playlists') return body.append(empty()); ({ songs: () => songs(), albums: () => grid(P.albums(), 'album'), artists: () => grid(P.artists(), 'artist'), playlists })[lib.tab](); };
    const songs = (list) => {
      const tr = P.sorted(list), ids = tr.map((t) => t.id);
      if (!tr.length) return body.append(h('div', { class: 'none' }, h('p', {}, `Nothing in your library matches "${query}".`), h('button', { class: 'btn', onclick: () => { P.discoverQuery = query; P.go('discover'); } }, 'Search online instead')));
      if (picking) {
        const n = h('b', {}), up = () => { n.textContent = picking.size ? P.plural(picking.size, 'song') : 'Tap songs to select'; act.forEach((b) => { b.disabled = !picking.size; }); };
        const done = () => { picking = null; fill(); }, act = [h('button', { class: 'round', 'aria-label': 'Add to playlist', onclick: () => P.pickPlaylist([...picking]) }, icon('plus', 20)), h('button', { class: 'round', 'aria-label': 'Add to queue', onclick: () => { P.enqueue([...picking]); P.toast('Added to queue'); done(); } }, icon('queue', 20)), h('button', { class: 'round', 'aria-label': 'Export', onclick: (e) => P.exportMenu('Selected songs', [...picking], P.at(e)) }, icon('save', 20)), h('button', { class: 'round', 'aria-label': 'Delete', onclick: async () => { if (await P.askDelete([...picking])) done(); } }, icon('trash', 20))];
        bar.append(h('button', { class: 'btn small', onclick: () => { if (picking.size === ids.length) picking.clear(); else ids.forEach((i) => picking.add(i)); fill(); } }, 'All'), n, h('span', { class: 'gap' }), act, h('button', { class: 'btn small main', onclick: done }, 'Done')); up();
        return body.append(P.songList(tr, { select: picking, onselect: up }));
      }
      bar.append(h('button', { class: 'btn small main', onclick: () => P.play(ids, 0, 'Songs') }, icon('play', 16), 'Play'), h('button', { class: 'btn small', onclick: () => P.shuffleAll(ids, 'Songs') }, icon('shuffle', 16), 'Shuffle'), h('span', { class: 'gap' }),
        h('button', { class: 'btn small quiet', onclick: (e) => P.menu([...Object.entries(P.SORTS).map(([k, [t]]) => ({ label: t, on: lib.sort === k, run: () => { lib.sort = k; P.save(); fill(); } })), '-', { label: 'Reverse order', on: lib.desc, run: () => { lib.desc = !lib.desc; P.save(); fill(); } }], { title: 'Sort by', at: P.at(e) }) }, (P.SORTS[lib.sort] || P.SORTS.title)[0], icon('down', 14)),
        h('button', { class: 'btn small quiet', onclick: () => { picking = new Set(); fill(); } }, 'Select'));
      body.append(P.songList(tr, { from: 'Songs' }), h('p', { class: 'foot' }, `${P.plural(tr.length, 'song')}, ${P.long(tr.reduce((a, t) => a + t.dur, 0))}`));
    };
    const grid = (list, kind) => body.append(h('div', { class: 'grid ' + kind }, list.map((a) => h('button', { class: 'tile', onclick: () => P.go(kind, a.key) }, P.cover(a.cover), h('b', {}, a.name), h('small', {}, kind === 'album' ? a.artist : P.plural(a.tracks.length, 'song'))))));
    const playlists = () => body.append(h('div', { class: 'plist' },
      h('button', { onclick: newList }, h('span', { class: 'sq' }, icon('plus')), h('span', {}, h('b', {}, 'New playlist'))),
      h('button', { onclick: () => P.pickFile('.m3u,.m3u8,.csv,.zip,.json', true, P.doImport) }, h('span', { class: 'sq' }, icon('folder')), h('span', {}, h('b', {}, 'Import playlist'), h('small', {}, 'M3U, CSV or ZIP'))),
      P.smart.map((s) => h('button', { onclick: () => P.go('smart', s.id) }, h('span', { class: 'sq tint' }, icon(s.icon)), h('span', {}, h('b', {}, s.name), h('small', {}, P.plural(s.ids().length, 'song'))))),
      P.playlists.map((l) => h('button', { onclick: () => P.go('playlist', l.id) }, mosaic(l.ids), h('span', {}, h('b', {}, l.name), h('small', {}, P.plural(l.ids.length, 'song')))))));
    const find = h('input', { type: 'search', placeholder: 'Search your music', 'aria-label': 'Search your music', value: query, autocomplete: 'off' }); find.addEventListener('input', P.debounce(() => { query = find.value.trim(); fill(); }, 120));
    el.append(h('header', { class: 'top' }, h('h1', {}, 'Library'), h('button', { class: 'round big', 'aria-label': 'Add music', onclick: P.addMenu }, icon('plus'))), h('div', { class: 'searchbox' }, icon('search', 18), find), P.seg([['songs', 'Songs'], ['albums', 'Albums'], ['artists', 'Artists'], ['playlists', 'Playlists']], lib.tab, (v) => { lib.tab = v; picking = null; query = find.value = ''; P.save(); fill(); }, 'Show'), bar, body); fill(); return el;
  };
  const mosaic = (ids) => { const c = [...new Map(ids.map(P.get).filter(Boolean).map((t) => [P.artOf(t), t])).values()].slice(0, 4); return h('span', { class: 'sq mosaic' + (c.length > 3 ? ' four' : '') }, c.length ? (c.length > 3 ? c : c.slice(0, 1)).map((t) => P.cover(t)) : icon('list')); };
  const empty = () => h('div', { class: 'empty' }, h('img', { src: P.drawnArt('Pissicato'), alt: '' }), h('h2', {}, 'Add your first song'), h('p', {}, 'Songs you add are stored on this device, so they play offline.'), h('button', { class: 'btn main', onclick: () => P.pickFile(ACCEPT, true, P.doImport) }, 'Choose songs'), h('button', { class: 'btn', onclick: () => P.go('discover') }, 'Find songs online'), h('button', { class: 'btn quiet', onclick: P.loadDemo }, 'Try three demo songs'));

  /* ---------- detail screens ---------- */
  P.detail = ({ art, title, sub, tracks, from, ctx = {}, more, after }) => {
    const ids = tracks.map((t) => t.id), playAll = () => { tracks.forEach(P.look); P.play(ids, 0, from); };
    return h('div', { class: 'detail' }, h('header', { class: 'top' }, h('button', { class: 'round big', 'aria-label': 'Back', onclick: P.back }, icon('back')), h('span', { class: 'gap' }), more && h('button', { class: 'round big', 'aria-label': 'More', onclick: more }, icon('more'))),
      h('div', { class: 'hero' }, art, h('div', {}, h('h1', {}, title), h('p', {}, sub), tracks.length > 0 && h('div', { class: 'row-btns' }, h('button', { class: 'btn main', onclick: playAll }, icon('play', 18), 'Play'), h('button', { class: 'btn', onclick: () => { tracks.forEach(P.look); P.shuffleAll(ids, from); } }, icon('shuffle', 18), 'Shuffle')))),
      tracks.length ? P.songList(tracks, { from, ...ctx }) : h('div', { class: 'none' }, h('p', {}, 'No songs here yet.')), after);
  };
  const missing = () => { queueMicrotask(() => P.go('library', null, { back: true })); return h('div'); };
  const total = (tr) => `${P.plural(tr.length, 'song')}, ${P.long(tr.reduce((a, t) => a + t.dur, 0))}`;
  P.views.album = (key) => { const a = P.albums().find((x) => x.key === key); if (!a) return missing(); const ids = a.tracks.map((t) => t.id); return P.detail({ art: P.cover(a.cover, 'big'), title: a.name, sub: [a.artist, a.year || ''].filter(Boolean).join(' · ') + ' · ' + total(a.tracks), tracks: a.tracks, from: a.name, ctx: { numbered: true }, more: (e) => P.menu([{ icon: 'plus', label: 'Add to playlist…', run: () => P.pickPlaylist(ids) }, { icon: 'queue', label: 'Add to queue', run: () => { P.enqueue(ids); P.toast('Added to queue'); } }, { icon: 'save', label: 'Export…', run: () => P.exportMenu(a.name, ids) }, '-', { icon: 'trash', label: 'Delete album', danger: true, run: () => P.askDelete(ids) }], { at: P.at(e) }) }); };
  P.views.artist = (key) => { const a = P.artists().find((x) => x.key === key); return a ? P.detail({ art: P.cover(a.cover, 'big circle'), title: a.name, sub: total(a.tracks), tracks: a.tracks, from: a.name }) : missing(); };
  P.views.smart = (id) => { const s = P.smart.find((x) => x.id === id), tr = s.ids().map(P.get); return P.detail({ art: h('span', { class: 'cover big sq tint' }, icon(s.icon, 64)), title: s.name, sub: total(tr), tracks: tr, from: s.name, more: (e) => P.exportMenu(s.name, tr.map((t) => t.id), P.at(e)) }); };
  P.views.playlist = (id) => {
    const l = P.playlists.find((x) => x.id === id); if (!l) return missing(); const tr = l.ids.map(P.get).filter(Boolean), m = mosaic(l.ids); m.classList.add('cover', 'big');
    return P.detail({ art: m, title: l.name, sub: total(tr), tracks: tr, from: l.name, ctx: { playlist: l }, more: (e) => P.menu([
      { icon: 'save', label: 'Export…', run: () => P.exportMenu(l.name, l.ids) }, l.ids.length > 1 && { icon: 'grip', label: 'Change order', run: () => reorder(l) }, { icon: 'queue', label: 'Add to queue', run: () => { P.enqueue(l.ids); P.toast('Added to queue'); } },
      { icon: 'edit', label: 'Rename', run: async () => { const n = await P.prompt('Rename playlist', l.name); if (n) { l.name = n; P.pl.save(); } } }, '-',
      { icon: 'trash', label: 'Delete playlist', danger: true, run: async () => { if (await P.confirm('Delete this playlist?', 'The songs stay in your library.', 'Delete')) { P.pl.remove(l); P.go('library', null, { back: true }); } } }], { at: P.at(e) }) });
  };
  const reorder = (l) => { const box = h('div', { class: 'songs' }), draw = () => box.replaceChildren(...l.ids.map((id, i) => P.dragRow(P.get(id), i, box, (a, b) => { l.ids.splice(b, 0, ...l.ids.splice(a, 1)); P.pl.save(); draw(); }))); draw(); P.sheet('Change order', box, { cls: 'tall' }); };
  /* A row you can move by its handle (or with arrow keys) */
  P.dragRow = (t, i, box, move, extra) => {
    const grip = h('button', { class: 'round grip', 'aria-label': `Move ${t.title}. Use arrow keys.`, onkeydown: (e) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d && i + d >= 0 && i + d < box.children.length) { e.preventDefault(); move(i, i + d); const r = box.children[i + d]; r && P.$('.grip', r).focus(); } } }, icon('grip', 20));
    const el = h('div', { class: 'song', 'data-id': t.id }, extra ? extra(P.cover(t)) : h('span', { class: 'song-main' }, h('span', { class: 'thumb' }, P.cover(t)), h('span', { class: 'meta' }, h('b', {}, t.title), h('small', {}, t.artist))), grip);
    grip.addEventListener('pointerdown', (e) => {
      e.preventDefault(); grip.setPointerCapture(e.pointerId); const rows = [...box.children], H = el.offsetHeight, sc = box.closest('.sheet-body,.np-queue') || box, s0 = sc.scrollTop, y0 = e.clientY; let to = i, y = y0, raf; el.classList.add('lift');
      const place = () => { const dy = y - y0 + sc.scrollTop - s0; to = P.clamp(i + Math.round(dy / H), 0, rows.length - 1); el.style.transform = `translateY(${dy}px) scale(1.02)`; rows.forEach((r, k) => { if (r !== el) r.style.transform = k > i && k <= to ? `translateY(${-H}px)` : k < i && k >= to ? `translateY(${H}px)` : ''; }); };
      const auto = () => { const r = sc.getBoundingClientRect(); if (y > r.bottom - 50) sc.scrollTop += 6; else if (y < r.top + 50) sc.scrollTop -= 6; place(); raf = requestAnimationFrame(auto); }; box.classList.add('sorting'); auto();
      const mv = (m) => { y = m.clientY; }, up = () => { cancelAnimationFrame(raf); grip.removeEventListener('pointermove', mv); box.classList.remove('sorting'); rows.forEach((r) => { r.style.transform = ''; }); el.classList.remove('lift'); if (to !== i) move(i, to); };
      grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up, { once: true }); grip.addEventListener('pointercancel', () => { to = i; up(); }, { once: true });
    }); return el;
  };
  const refresh = P.debounce(() => { if (here && ['library', 'album', 'artist', 'smart', 'playlist'].includes(here.name) && document.activeElement !== $('.searchbox input')) P.redraw(); }, 60);
  P.on('library playlists track-info', refresh); P.on('fav', () => { if (here && !picking) refresh(); });
})(window.Pz = window.Pz || {});
