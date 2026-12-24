/* Discover: Audius charts and search, Internet Archive, links, and your Spotify account. */
(function (P) {
  'use strict';
  const { h, icon } = P;
  let src = 'audius', genre = '', kind = 'all', words = '', run = 0;
  const load = (box, job, ok) => { const my = ++run; box.replaceChildren(h('div', { class: 'ghosts', 'aria-label': 'Loading' }, Array.from({ length: 7 }, () => h('i')))); job().then((d) => { if (my === run && box.isConnected) box.replaceChildren(...[ok(d)].flat()); }, (e) => { if (my === run) box.replaceChildren(h('div', { class: 'none' }, h('p', {}, e.message), h('button', { class: 'btn', onclick: () => load(box, job, ok) }, 'Try again'))); }); };
  const songs = (list, from) => (list.length ? P.songList(list, { from, online: true }) : h('div', { class: 'none' }, h('p', {}, 'Nothing found. Try fewer words.')));

  P.views.discover = () => {
    if (P.discoverQuery) { words = P.discoverQuery; P.discoverQuery = ''; }
    const body = h('div'), inp = h('input', { type: 'search', placeholder: 'Songs, artists, or paste a link', 'aria-label': 'Search online', value: words, enterkeyhint: 'search', autocomplete: 'off' });
    const fill = () => { run++; body.replaceChildren(); ({ audius, archive, links, spotify })[src](); };
    const go = () => { const v = inp.value.trim(), ia = P.archiveItem(v); if (ia) { inp.value = words = ''; return P.go('ialist', { id: ia, name: ia, by: '', art: 'https://archive.org/services/img/' + ia }); } if (P.parseLink(v)) { inp.value = words = ''; return P.pasteLink(v); } words = v; fill(); };
    const audius = () => {
      const box = h('div'); body.append(box);
      if (words) { box.before(others()); load(box, () => P.audius.search(words), (d) => songs(d, 'Audius search')); return; }
      const chips = h('div', { class: 'chips' }, [['', 'All'], ...P.GENRES.map((g) => [g, g])].map(([v, t]) => h('button', { 'aria-pressed': String(v === genre), onclick: () => { genre = v; fill(); } }, t))); box.before(chips);
      load(box, async () => { const t = await P.audius.trending(genre); let l = []; if (!genre) try { l = await P.audius.lists(); } catch (e) { /* charts are enough */ } return [t, l]; }, ([t, l]) => [l.length > 0 && h('h2', { class: 'sec' }, 'Playlists people love'), l.length > 0 && h('div', { class: 'shelf' }, l.map((x) => h('button', { class: 'tile', onclick: () => P.go('aulist', x) }, P.pic(x.art, x.name, 'cover'), h('b', {}, x.name), h('small', {}, x.by)))), h('h2', { class: 'sec' }, genre ? 'Trending in ' + genre : 'Trending this week'), songs(t, 'Trending'), h('p', { class: 'foot' }, 'Music from ', h('a', { href: 'https://audius.co', target: '_blank', rel: 'noopener' }, 'Audius'), ', streamed from their servers.')].filter(Boolean));
      setTimeout(() => { const on = P.$('[aria-pressed=true]', chips); if (on) chips.scrollLeft = on.offsetLeft - 60; });
    };
    const archive = () => {
      const box = h('div'), chips = h('div', { class: 'chips' }, Object.entries(P.IA_KINDS).map(([k, [t]]) => h('button', { 'aria-pressed': String(k === kind), onclick: () => { kind = k; fill(); } }, t)));
      const tiles = (l) => l.map((x) => h('button', { class: 'tile', onclick: () => P.go('ialist', x) }, P.pic(x.art, x.name, 'cover'), h('b', {}, x.name), h('small', {}, x.by || 'Internet Archive')));
      body.append(chips, box); const q = words, k = kind;
      load(box, () => P.archive.search(q, k), (d) => {
        if (!d.items.length) return h('div', { class: 'none' }, h('p', {}, 'Nothing found. Try fewer words, or another type above.'));
        let page = 1; const grid = h('div', { class: 'grid' }, tiles(d.items)), b = h('button', { class: 'btn wide', onclick: async () => { b.disabled = true; try { const m = await P.archive.search(q, k, page + 1); page++; grid.append(...tiles(m.items)); b.hidden = !m.more; } catch (e) { P.toast(e.message); } b.disabled = false; } }, 'Show more'); b.hidden = !d.more;
        return [h('h2', { class: 'sec' }, q ? `Results for "${q}"` : 'Most played'), grid, b, h('p', { class: 'foot' }, 'Free recordings from ', h('a', { href: 'https://archive.org/details/audio', target: '_blank', rel: 'noopener' }, 'Internet Archive'), '. The equaliser works on these.')];
      });
    };
    const others = () => { const q = encodeURIComponent(words); return h('div', { class: 'chips' }, h('span', {}, 'Also search:'), [['YouTube', 'https://www.youtube.com/results?search_query=' + q], ['SoundCloud', 'https://soundcloud.com/search?q=' + q], ['Spotify', 'https://open.spotify.com/search/' + q]].map(([t, u]) => h('a', { href: u, target: '_blank', rel: 'noopener' }, t))); };
    const links = () => {
      const mine = [...P.tracks.values()].filter(P.isLink).sort((a, b) => b.added - a.added);
      P.add(body, h('div', { class: 'card pad' }, h('h2', {}, 'Play from YouTube, SoundCloud and Spotify'), h('ol', { class: 'steps' }, h('li', {}, 'Find a song or playlist in their app or website.'), h('li', {}, 'Tap Share, then Copy link.'), h('li', {}, 'Paste it here. It joins your library, queue and playlists.')), h('div', { class: 'row-btns' }, h('button', { class: 'btn main', onclick: () => P.pasteLink() }, 'Paste a link'), words && others()), h('p', { class: 'hint' }, "These play in each service's own small player, with their ads. The equaliser can't change their sound.")), mine.length > 0 && h('h2', { class: 'sec' }, 'Your links'), mine.length > 0 && P.songList(mine, { from: 'Links' }));
    };
    const spotify = () => {
      const S = P.spotify; if (!S.on) return body.append(connectCard());
      const box = h('div'); body.append(h('div', { class: 'tools' }, h('span', { class: 'hint' }, 'Connected' + (S.name ? ' as ' + S.name : '')), h('span', { class: 'gap' }), h('button', { class: 'btn small quiet', onclick: async () => { if (await P.confirm('Disconnect Spotify?', 'Your Spotify account and playlists are not changed.', 'Disconnect')) S.disconnect(); } }, 'Disconnect')), premiumNote(), box);
      if (words) return load(box, () => S.search(words), (d) => songs(d.tracks, 'Spotify search'));
      const tiles = (l) => l.map((x) => h('button', { onclick: () => P.go('splist', x) }, x.art ? P.pic(x.art, x.name, 'sq') : h('span', { class: 'sq tint' }, icon(x.id === 'liked' ? 'heartfill' : 'list')), h('span', {}, h('b', {}, x.name), x.n != null && h('small', {}, P.plural(x.n, 'song')))));
      load(box, () => S.playlists(), (d) => { const list = h('div', { class: 'plist' }, tiles([{ id: 'liked', name: 'Liked Songs' }, ...d.lists])); let next = d.next; const b = h('button', { class: 'btn', onclick: async () => { b.disabled = true; try { const m = await S.playlists(next); list.append(...tiles(m.lists)); next = m.next; b.hidden = !next; } catch (e) { P.toast(e.message); } b.disabled = false; } }, 'Show more'); b.hidden = !next; return [list, b]; });
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { inp.blur(); go(); } }); inp.addEventListener('search', () => { if (!inp.value && words) go(); });
    const el = h('div', {}, h('header', { class: 'top' }, h('h1', {}, 'Discover')), h('div', { class: 'searchbox' }, icon('search', 18), inp), P.seg([['audius', 'Audius'], ['archive', 'Archive'], ['links', 'Links'], ['spotify', 'Spotify']], src, (v) => { src = v; fill(); }, 'Source'), body); queueMicrotask(fill); return el;
  };
  const premiumNote = () => h('p', { class: 'hint' }, h('b', {}, 'Recommended for Spotify Premium. '), "With a free account, Spotify plays its own ads and may only play previews. No app can remove that. Spotify also doesn't let other apps use an equaliser, speed or blending on its songs.");
  const connectCard = () => {
    const S = P.spotify, id = h('input', { class: 'field', placeholder: 'Client ID (32 letters and numbers)', value: P.S.spotifyId || '', 'aria-label': 'Spotify Client ID', autocomplete: 'off', spellcheck: 'false' }), uri = S.redirect();
    return h('div', { class: 'card pad' }, h('h2', {}, 'Connect your Spotify'), h('p', {}, 'Listen to your own Spotify playlists and liked songs with this player, queue and sleep timer, and mix them with your other music.'), premiumNote(),
      !S.possible() ? h('p', { class: 'warn' }, 'Spotify only allows login from an https:// address (or http://127.0.0.1 on a computer). Open the app from a web address first. The README shows how.') : [
        h('p', {}, 'Spotify asks each personal app to have its own free ID. You set this up once:'),
        h('ol', { class: 'steps' }, h('li', {}, 'Open ', h('a', { href: 'https://developer.spotify.com/dashboard', target: '_blank', rel: 'noopener' }, 'the Spotify developer dashboard'), ' and create an app. Tick Web API and Web Playback SDK.'), h('li', {}, 'Paste this as the Redirect URI: ', h('button', { class: 'copy', onclick: () => navigator.clipboard.writeText(uri).then(() => P.toast('Copied'), () => P.toast('Press and hold the address to copy it')) }, uri)), h('li', {}, 'Copy the Client ID it gives you into this box. Never share the Client Secret; this app does not need it.')),
        id, h('button', { class: 'btn main wide', onclick: () => { const v = id.value.trim(); if (!/^[0-9a-f]{32}$/i.test(v)) return P.toast('A Client ID has 32 letters and numbers'); S.connect(v).catch((e) => P.toast(e.message)); } }, 'Connect Spotify')]);
  };
  const remote = (x, sub, job, from) => { // a playlist that lives online
    const box = h('div'), art = P.pic(x.art, x.name, 'cover big');
    const show = (tr, next) => { const el = P.detail({ art, title: x.name, sub: sub + ' · ' + P.plural(tr.length, 'song') + (next ? ' so far' : ''), tracks: tr, from: x.name, ctx: { online: true }, more: (e) => P.menu([{ icon: 'plus', label: 'Save as my playlist', run: async () => { await P.keep(tr.map(P.look)); P.pl.create(x.name, tr.map((t) => t.id)); P.toast('Saved to your playlists'); } }, { icon: 'save', label: 'Export list', note: 'CSV', run: () => { tr.forEach(P.look); P.exportList(x.name, tr.map((t) => t.id), 'csv'); } }], { at: P.at(e) }), after: next && h('button', { class: 'btn wide', onclick: async (e) => { e.currentTarget.disabled = true; try { const m = await job(next); show([...tr, ...m.tracks], m.next); } catch (er) { P.toast(er.message); } } }, 'Load more') }); box.replaceChildren(el); };
    box.append(h('header', { class: 'top' }, h('button', { class: 'round big', 'aria-label': 'Back', onclick: P.back }, icon('back')))); const wait = h('div'); box.append(wait);
    queueMicrotask(() => load(wait, () => job(), (d) => { queueMicrotask(() => show(d.tracks, d.next)); return h('i'); })); return box;
  };
  P.views.aulist = (x) => remote(x, x.by || 'Audius', async () => ({ tracks: await P.audius.listTracks(x.id) }));
  P.views.ialist = (x) => remote(x, x.by || 'Internet Archive', async () => ({ tracks: await P.archive.tracks(x.id) }));
  P.views.splist = (x) => remote(x, 'Spotify', (next) => P.spotify.tracks(x.id, next));
  P.openSpotify = () => { src = 'spotify'; words = ''; P.go('discover'); };
  P.on('spotify', () => { if (P.here() && P.here().name === 'discover') P.redraw(); });
})(window.Pz = window.Pz || {});
