/* Connect your own Spotify account.
   Uses Spotify's official login (OAuth with PKCE: no password or secret ever
   touches this app) and official Web Playback SDK, which needs Premium.
   Without Premium, songs fall back to Spotify's own embedded player.
   The login token stays in this browser and is left out of every export. */
(function (P) {
  'use strict';
  const S = (P.spotify = { on: false, name: '', premium: null }), AUTH = 'https://accounts.spotify.com', API = 'https://api.spotify.com/v1';
  const SCOPES = 'streaming user-read-email user-read-private user-library-read playlist-read-private playlist-read-collaborative user-modify-playback-state user-read-playback-state';
  let tok = null, blocked = 0, refreshing = null, player = null, device = null, starting = null, listener = null;
  S.redirect = () => location.origin + location.pathname.replace(/index\.html$/, '');
  S.possible = () => location.protocol === 'https:' || location.hostname === '127.0.0.1';
  const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const rand = (n) => b64(crypto.getRandomValues(new Uint8Array(n)));

  S.connect = async (clientId) => {
    P.S.spotifyId = clientId; await P.saveNow();
    const v = rand(48), state = rand(16), hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
    localStorage.setItem('pz-spotify', JSON.stringify({ v, state }));
    location.href = AUTH + '/authorize?' + new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: S.redirect(), scope: SCOPES, state, code_challenge_method: 'S256', code_challenge: b64(hash) });
  };
  const token = async (body) => {
    const r = await fetch(AUTH + '/api/token', { method: 'POST', body: new URLSearchParams({ client_id: P.S.spotifyId, ...body }) });
    if (!r.ok) { const e = new Error('Spotify did not accept the login. Please connect again.'); e.denied = r.status < 500; throw e; }
    const d = await r.json(); tok = { a: d.access_token, r: d.refresh_token || (tok && tok.r), until: Date.now() + (d.expires_in - 60) * 1000 };
    await P.db.put({ kv: [['spotify', tok]] });
  };
  const access = async () => {
    if (!tok) throw new Error('Spotify is not connected');
    if (Date.now() > tok.until) {
      refreshing = refreshing || token({ grant_type: 'refresh_token', refresh_token: tok.r }).finally(() => { refreshing = null; });
      try { await refreshing; } catch (e) { if (e.denied) await S.disconnect(); throw e; }
    }
    return tok.a;
  };
  async function api(path, opt = {}) {
    if (Date.now() < blocked) throw new Error('Spotify asked us to slow down. Try again in a little while.');
    let r; const a = await access();
    try { r = await fetch(path.startsWith('https://api.spotify.com/') ? path : API + path, { ...opt, headers: { Authorization: 'Bearer ' + a, ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } }); } catch (e) { throw new Error('Could not reach Spotify'); }
    if (r.status === 429) { blocked = Date.now() + 1000 * (+r.headers.get('Retry-After') || 60); throw new Error('Spotify asked us to slow down. Try again in a little while.'); }
    if (r.status === 401) { await S.disconnect(); throw new Error('Your Spotify login has ended. Please connect again.'); }
    if (r.status === 403) throw new Error('Spotify refused this. Check that your account is added to your Spotify app and has Premium.');
    if (!r.ok) throw new Error('Spotify had a problem (' + r.status + ')');
    return r.status === 204 ? null : r.json().catch(() => null);
  }
  S.boot = async () => { // finishes the login when Spotify sends you back
    tok = (await P.db.get('kv', 'spotify')) || null; S.on = !!tok; if (tok) S.name = tok.name || '';
    const p = new URLSearchParams(location.search); if (!p.has('state') || !(p.has('code') || p.has('error'))) return;
    let saved = null; try { saved = JSON.parse(localStorage.getItem('pz-spotify')); } catch (e) { /* none */ } localStorage.removeItem('pz-spotify');
    history.replaceState(null, '', S.redirect());
    if (!saved || saved.state !== p.get('state')) return P.toast('That Spotify login did not start here, so it was ignored');
    if (p.has('error')) return P.toast('Spotify login was cancelled');
    try {
      await token({ grant_type: 'authorization_code', code: p.get('code'), redirect_uri: S.redirect(), code_verifier: saved.v }); S.on = true;
      const me = await api('/me'); S.name = me.display_name || 'Spotify'; tok.name = S.name; if (me.product) S.premium = me.product === 'premium';
      await P.db.put({ kv: [['spotify', tok]] }); P.toast('Spotify connected'); P.emit('spotify'); return true;
    } catch (e) { P.toast(e.message); }
  };
  S.disconnect = async () => { tok = null; S.on = false; S.name = ''; S.premium = null; if (player) player.disconnect(); player = device = starting = null; await P.db.del({ kv: ['spotify'] }); P.emit('spotify'); };

  const img = (l) => { const u = l && l.length ? (l.find((x) => x.width && x.width <= 640) || l[0]).url : null; return /^https:/.test(u || '') ? u : null; };
  const song = (d) => (d && d.id && d.type === 'track' && !d.is_local ? P.blank({
    id: 'sp:track:' + d.id, src: 'sp', ref: 'spotify:track:' + d.id, title: String(d.name), artist: (d.artists || []).map((a) => a.name).join(', '), album: (d.album && d.album.name) || '',
    dur: d.duration_ms / 1000, track: d.track_number || 0, artUrl: img(d.album && d.album.images), link: 'https://open.spotify.com/track/' + d.id }) : null);
  const page = (d) => ({ tracks: ((d && d.items) || []).map((x) => song(x.item || x.track || x)).filter(Boolean), next: d && d.next });
  S.playlists = async (next) => { const d = await api(next || '/me/playlists?limit=50'); return { next: d.next, lists: d.items.filter(Boolean).map((l) => ({ id: l.id, name: l.name, art: img(l.images), n: ((l.items || l.tracks) || {}).total })) }; };
  S.tracks = async (id, next) => page(await api(next || (id === 'liked' ? '/me/tracks?limit=50' : `/playlists/${encodeURIComponent(id)}/items?limit=50`)));
  S.search = async (q) => page((await api('/search?type=track&limit=10&q=' + encodeURIComponent(q))).tracks);

  /* ---------- full playback for Premium ---------- */
  S.usable = () => S.on && S.premium !== false && S.possible();
  S.unlock = () => { if (player && player.activateElement) player.activateElement().catch(() => {}); };
  S.warm = () => (starting = starting || new Promise((ok, no) => {
    const fail = (e) => { starting = null; player = device = null; no(e); }, timer = setTimeout(() => fail(new Error('Spotify took too long to start')), 15000);
    const boot = () => {
      player = new window.Spotify.Player({ name: 'Pissicato', volume: P.S.volume ** 2, getOAuthToken: (cb) => access().then(cb, () => {}) });
      player.addListener('ready', ({ device_id }) => { clearTimeout(timer); device = device_id; ok(); });
      player.addListener('account_error', () => { clearTimeout(timer); S.premium = false; P.emit('spotify'); fail(new Error('premium')); });
      player.addListener('initialization_error', () => { clearTimeout(timer); fail(new Error("This browser can't play Spotify inside the app")); });
      player.addListener('authentication_error', () => { clearTimeout(timer); fail(new Error('Please connect Spotify again')); });
      player.addListener('autoplay_failed', () => P.emit('embed:state', false));
      player.addListener('player_state_changed', (st) => listener && listener(st)); player.connect();
    };
    if (window.Spotify) return boot();
    window.onSpotifyWebPlaybackSDKReady = boot; const s = document.createElement('script'); s.src = 'https://sdk.scdn.co/spotify-player.js'; s.onerror = () => { clearTimeout(timer); s.remove(); fail(new Error('Could not load the Spotify player')); }; document.head.append(s);
  }));
  S.start = async (t, at, on) => { // on: {state(playing,pos,dur), end()}
    await S.warm(); let begun = false, over = false, pos = at, dur = t.dur, playing = false, stamp = performance.now();
    const id = t.ref.split(':')[2], now = () => (playing ? Math.min(dur, pos + (performance.now() - stamp) / 1000) : pos);
    listener = (st) => {
      if (!st || over) return; const cur = st.track_window && st.track_window.current_track, mine = cur && (cur.id === id || (cur.linked_from && cur.linked_from.id === id) || cur.name === t.title);
      if (mine && !st.paused) begun = true; if (!begun) return;
      if (st.paused && st.position === 0 && pos > 1 && (st.track_window.previous_tracks || []).some((x) => x.id === (cur && cur.id))) { over = true; playing = false; on.end(); return; }
      pos = st.position / 1000; dur = st.duration / 1000; stamp = performance.now(); playing = !st.paused; on.state(playing, pos, dur);
    };
    await api('/me/player/play?device_id=' + device, { method: 'PUT', body: JSON.stringify({ uris: [t.ref], position_ms: Math.round(at * 1000) }) });
    return { now, play: () => player.resume(), pause: () => player.pause(), seek: (s) => { pos = s; stamp = performance.now(); player.seek(s * 1000); }, kill: () => { listener = null; player && player.pause(); } };
  };
  S.volume = (v) => { if (player) player.setVolume(v * v).catch(() => {}); };
})(window.Pz = window.Pz || {});
