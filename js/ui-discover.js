/* Discover: Audius charts and search, Internet Archive, YouTube search, links, and your Spotify account. */
(function (P) {
  'use strict';
  const { h, icon } = P;
  let src = 'audius', genre = '', kind = 'all', ykind = 'music', words = '', run = 0;
  const load = (box, job, ok) => { const my = ++run; box.replaceChildren(h('div', { class: 'ghosts', 'aria-label': 'Loading' }, Array.from({ length: 7 }, () => h('i')))); job().then((d) => { if (my === run && box.isConnected) box.replaceChildren(...[ok(d)].flat()); }, (e) => { if (my === run) box.replaceChildren(h('div', { class: 'none' }, h('p', {}, e.message), h('button', { class: 'btn', onclick: () => load(box, job, ok) }, 'Try again'))); }); };
  const songs = (list, from) => (list.length ? P.songList(list, { from, online: true }) : h('div', { class: 'none' }, h('p', {}, 'Nothing found. Try fewer words.')));

  const iaTiles = (l, view = 'ialist') => l.map((x) => h('button', { class: 'tile', onclick: () => P.go(view, x) }, P.pic(x.art, x.name, 'cover'), h('b', {}, x.name), h('small', {}, x.by || 'Internet Archive')));
  const tilePager = (d, job, view) => { let page = 1; const grid = h('div', { class: 'grid' }, iaTiles(d.items, view)), b = h('button', { class: 'btn wide', onclick: async () => { b.disabled = true; try { const m = await job(page + 1); page++; grid.append(...iaTiles(m.items, view)); b.hidden = !m.more; } catch (e) { P.toast(e.message); } b.disabled = false; } }, 'Show more'); b.hidden = !d.more; return [grid, b]; };

  P.views.discover = () => {
    if (P.discoverQuery) { words = P.discoverQuery; P.discoverQuery = ''; }
    const body = h('div'), inp = h('input', { type: 'search', placeholder: 'Songs, artists, or paste a link', 'aria-label': 'Search online', value: words, enterkeyhint: 'search', autocomplete: 'off' });
    const fill = () => { run++; body.replaceChildren(); ({ audius, archive, youtube, links, spotify })[src](); };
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
      body.append(chips, box); const q = words, k = kind, bands = k === 'artists', job = (p) => (bands ? P.archive.artists(q, p) : P.archive.search(q, k, p));
      setTimeout(() => { const on = P.$('[aria-pressed=true]', chips); if (on) chips.scrollLeft = on.offsetLeft - 60; });
      if (!q && k === 'all') box.before(h('h2', { class: 'sec' }, 'Famous artists, live'), h('div', { class: 'shelf' }, iaTiles(P.archive.famous, 'iaband')), h('h2', { class: 'sec' }, 'Styles'), h('div', { class: 'chips' }, P.IA_STYLES.map((s) => h('button', { onclick: () => { inp.value = words = s; fill(); } }, s))));
      load(box, () => job(1), (d) => {
        if (!d.items.length) return h('div', { class: 'none' }, h('p', {}, 'Nothing found. Try fewer words, or another type above.'));
        return [h('h2', { class: 'sec' }, q ? `Results for "${q}"` : bands ? 'Artists' : 'Most played'), ...tilePager(d, job, bands ? 'iaband' : 'ialist'), h('p', { class: 'foot' }, 'Free recordings from ', h('a', { href: 'https://archive.org/details/audio', target: '_blank', rel: 'noopener' }, 'Internet Archive'), '. The equaliser works on these.')];
      });
    };
    const youtube = () => {
      if (!P.S.youtubeKey) return body.append(ytCard(fill));
      const box = h('div'), chips = h('div', { class: 'chips' }, Object.entries(P.YT_KINDS).map(([k, t]) => h('button', { 'aria-pressed': String(k === ykind), onclick: () => { ykind = k; fill(); } }, t))), q = words, k = ykind;
      body.append(q ? chips : h('div', { class: 'chips' }, P.YT_ARTISTS.map((a) => h('button', { onclick: () => { inp.value = words = a; fill(); } }, a)))); body.append(box, h('p', { class: 'foot' }, "Plays in YouTube's own player, with its ads. The equaliser can't change its sound. Search uses YouTube API Services: ", h('a', { href: 'https://www.youtube.com/t/terms', target: '_blank', rel: 'noopener' }, 'YouTube Terms'), ', ', h('a', { href: 'https://policies.google.com/privacy', target: '_blank', rel: 'noopener' }, 'Google Privacy Policy'), '.'), h('button', { class: 'btn small quiet', onclick: async () => { if (await P.confirm('Remove your YouTube key?', 'Search stops working until you add a key again. Your saved songs stay.', 'Remove')) { P.S.youtubeKey = ''; P.ytReset(); P.save(); fill(); } } }, 'Remove my key'));
      if (!q) return load(box, () => P.youtube.popular(), (l) => (l.length ? [h('h2', { class: 'sec' }, 'Popular music now'), songs(l, 'YouTube')] : h('div', { class: 'none' }, h('p', {}, 'Type a song or artist above, then tap search.'))));
      load(box, () => P.youtube.search(q, k), (d) => {
        if (!d.tracks.length) return songs([]); let all = d.tracks, next = d.next; const list = h('div', {}, songs(all, 'YouTube search')), b = h('button', { class: 'btn wide', onclick: async () => { b.disabled = true; try { const m = await P.youtube.search(q, k, next), have = new Set(all.map((t) => t.id)); all = all.concat(m.tracks.filter((t) => !have.has(t.id))); next = m.next; list.replaceChildren(songs(all, 'YouTube search')); b.hidden = !next; } catch (e) { P.toast(e.message); } b.disabled = false; } }, 'Show more'); b.hidden = !next;
        return [h('h2', { class: 'sec' }, `Results for "${q}"`), list, b];
      });
    };
    const others = () => { const q = encodeURIComponent(words); return h('div', { class: 'chips' }, h('span', {}, 'Also search:'), h('button', { onclick: () => P.openYouTube(words) }, 'YouTube'), [['SoundCloud', 'https://soundcloud.com/search?q=' + q], ['Spotify', 'https://open.spotify.com/search/' + q]].map(([t, u]) => h('a', { href: u, target: '_blank', rel: 'noopener' }, t))); };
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
    const el = h('div', {}, h('header', { class: 'top' }, h('h1', {}, 'Discover')), h('div', { class: 'searchbox' }, icon('search', 18), inp), P.seg([['audius', 'Audius'], ['archive', 'Archive'], ['youtube', 'YouTube'], ['links', 'Links'], ['spotify', 'Spotify']], src, (v) => { src = v; fill(); }, 'Source'), body); queueMicrotask(fill); return el;
  };
  const premiumNote = () => h('p', { class: 'hint' }, h('b', {}, 'Recommended for Spotify Premium. '), "With a free account, Spotify plays its own ads and may only play previews. No app can remove that. Spotify also doesn't let other apps use an equaliser, speed or blending on its songs.");
  const ytCard = (done) => {
    const key = h('input', { class: 'field', placeholder: 'Paste your key here', 'aria-label': 'YouTube key', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }), site = location.origin + '/*', a = (href, t) => h('a', { href, target: '_blank', rel: 'noopener' }, t);
    return h('div', { class: 'card pad' }, h('h2', {}, 'Search YouTube here'), h('p', {}, 'Google asks for a free key so it can count your searches. You set it up once. You get about 100 searches a day.'),
      h('ol', { class: 'steps' }, h('li', {}, 'Sign in to ', a('https://console.cloud.google.com/projectcreate', 'Google Cloud'), ' and create a project. Any name is fine.'), h('li', {}, 'Open ', a('https://console.cloud.google.com/apis/library/youtube.googleapis.com', 'YouTube Data API v3'), ' and tap Enable.'), h('li', {}, 'Open ', a('https://console.cloud.google.com/apis/credentials', 'Credentials'), ', tap Create credentials, then API key.'),
        /^http/.test(location.protocol) && h('li', {}, 'Limit the key so nobody else can use it: choose Websites and add ', h('button', { class: 'copy', onclick: () => navigator.clipboard.writeText(site).then(() => P.toast('Copied'), () => P.toast('Press and hold the address to copy it')) }, site), '. Under API restrictions, pick only YouTube Data API v3.'), h('li', {}, 'Copy the key and paste it here.')),
      key, h('button', { class: 'btn main wide', onclick: () => { const v = key.value.trim(); if (!/^[\w.-]{30,100}$/.test(v)) return P.toast('That does not look like a full key'); P.S.youtubeKey = v; P.ytReset(); P.save(); P.toast('Saved on this device'); done(); } }, 'Save key'), h('p', { class: 'hint' }, "The key stays on this device and is left out of every export. Don't post it anywhere. If Google offers a free trial that wants a payment card, skip it. You don't need it."));
  };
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
  P.views.iaband = (x) => {
    const box = h('div'); queueMicrotask(() => load(box, () => P.archive.concerts(x.id), (d) => (d.items.length ? tilePager(d, (p) => P.archive.concerts(x.id, p)) : h('div', { class: 'none' }, h('p', {}, 'No open recordings for this artist right now.')))));
    return h('div', {}, h('header', { class: 'top' }, h('button', { class: 'round big', 'aria-label': 'Back', onclick: P.back }, icon('back'))), h('h1', { class: 'bandname' }, x.name), h('p', { class: 'hint' }, 'Live concerts, most played first. The equaliser works on these.'), box);
  };
  P.openYouTube = (w = '') => { src = 'youtube'; words = w; if (P.here() && P.here().name === 'discover') P.redraw(); else P.go('discover'); };
  P.openSpotify = () => { src = 'spotify'; words = ''; P.go('discover'); };
  P.on('spotify', () => { if (P.here() && P.here().name === 'discover') P.redraw(); });
})(window.Pz = window.Pz || {});
