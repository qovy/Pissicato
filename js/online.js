/* Songs from the internet.
   1. Audius: an open music catalogue with a public API. Full songs, and the
      equaliser works on them.
   2. Internet Archive: live concerts, small labels and old records that are free
      to stream. The equaliser works on them too.
   3. YouTube search, with the listener's own free Google key.
   4. Links from YouTube, SoundCloud and Spotify, played by those services' own
      official embedded players. Their audio can't be touched by other apps, so
      the equaliser does not apply. Nothing is ever downloaded or ripped.
   Nothing here runs until you open Discover or play an online song. */
(function (P) {
  'use strict';
  P.visit = new Map(); // online songs you're playing but haven't added
  P.get = (id) => P.tracks.get(id) || P.visit.get(id);
  P.has = (id) => P.tracks.has(id) || P.visit.has(id);
  P.isLink = (t) => !!(t && ['yt', 'sc', 'sp'].includes(t.src));
  P.isOnline = (t) => !!(t && t.src);
  P.SOURCES = { audius: 'Audius', ia: 'Archive', yt: 'YouTube', sc: 'SoundCloud', sp: 'Spotify' };
  P.blank = (x) => ({ artist: '', albumArtist: '', album: '', track: 0, disc: 0, year: 0, genre: '', lyrics: '', art: null, rg: null, dur: 0, size: 0, type: '', added: Date.now(), plays: 0, last: 0, fav: false, key: x.id, ...x });
  P.look = (t) => { if (!P.has(t.id)) P.visit.set(t.id, t); return P.get(t.id); };
  P.keep = async (list) => { // add online songs to the library
    const fresh = list.filter((t) => !P.tracks.has(t.id)); if (!fresh.length) return 0;
    fresh.forEach((t) => { t.added = Date.now(); P.tracks.set(t.id, t); P.visit.delete(t.id); });
    await P.db.put({ tracks: fresh.map((t) => [t.id, t]) }); P.emit('library');
    fresh.filter((t) => t.api).slice(0, 25).forEach((t) => { delete t.api; P.describeLink(t).then(() => P.saveTrack(t)); }); // keep the public title, not the search answer
    return fresh.length;
  };

  /* ---------- Audius ---------- */
  const BASE = 'https://api.audius.co/v1', cache = new Map(); let stopped = '';
  const q = (path, params = {}) => {
    const u = new URL(BASE + path); for (const k in params) if (params[k]) u.searchParams.set(k, params[k]);
    if (P.S.audiusKey) u.searchParams.set('api_key', P.S.audiusKey); else u.searchParams.set('app_name', 'web-player');
    return u.href;
  };
  async function ask(path, params) {
    if (stopped) throw new Error(stopped);
    const url = q(path, params), hit = cache.get(url); if (hit && Date.now() - hit.at < 6e5) return hit.data;
    let r; try { r = await fetch(url, { headers: { Accept: 'application/json' }, referrerPolicy: 'strict-origin' }); } catch (e) { throw new Error(navigator.onLine === false ? 'You are offline' : 'Could not reach Audius'); }
    if ([401, 403, 429, 451].includes(r.status)) { // told to stop: stop, no retries until the app is reopened
      stopped = r.status === 429 ? 'Audius asked us to slow down. Reopen the app later to try again.' : 'Audius refused the request. It may need a free API key (Settings, Online music).';
      throw new Error(stopped);
    }
    if (!r.ok) throw new Error('Audius had a problem (' + r.status + ')');
    const data = (await r.json()).data || []; cache.set(url, { at: Date.now(), data }); return data;
  }
  P.audiusReset = () => { stopped = ''; cache.clear(); };
  const https = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : null);
  const fromAudius = (d) => P.blank({
    id: 'au:' + d.id, src: 'audius', ref: String(d.id), title: String(d.title || 'Untitled'), artist: String((d.user && d.user.name) || ''), genre: String(d.genre || ''),
    artUrl: https(d.artwork && (d.artwork['480x480'] || d.artwork['150x150'])), dur: +d.duration || 0, year: parseInt(d.release_date, 10) || 0,
    link: d.permalink ? 'https://audius.co' + String(d.permalink).replace(/^https?:\/\/[^/]+/, '') : null,
  });
  const usable = (d) => d && d.id && d.is_streamable !== false && !d.is_delete && !(d.access && d.access.stream === false);
  P.GENRES = ['Electronic', 'Hip-Hop/Rap', 'Pop', 'R&B/Soul', 'Rock', 'Alternative', 'Lo-Fi', 'House', 'Techno', 'Drum & Bass', 'Trap', 'Ambient', 'Jazz', 'Classical', 'Acoustic', 'Folk', 'Metal', 'Reggae', 'Latin', 'World', 'Soundtrack'];
  P.audius = {
    trending: async (genre, time = 'week') => (await ask('/tracks/trending', { genre, time })).filter(usable).map(fromAudius),
    search: async (query) => (await ask('/tracks/search', { query })).filter(usable).map(fromAudius),
    lists: async (query) => (await ask(query ? '/playlists/search' : '/playlists/trending', { query })).filter((d) => d && d.id).slice(0, 24)
      .map((d) => ({ id: String(d.id), name: String(d.playlist_name || 'Playlist'), by: String((d.user && d.user.name) || ''), art: https(d.artwork && (d.artwork['480x480'] || d.artwork['150x150'])) })),
    listTracks: async (id) => (await ask(`/playlists/${encodeURIComponent(id)}/tracks`)).filter(usable).map(fromAudius),
  };
  P.streamUrl = (t) => q(`/tracks/${encodeURIComponent(t.ref)}/stream`);

  /* ---------- Internet Archive ---------- */
  const IA = 'https://archive.org', iaCache = new Map(); let iaStop = '';
  async function askIA(path) {
    if (iaStop) throw new Error(iaStop); if (iaCache.has(path)) return iaCache.get(path);
    let r; const quit = new AbortController(), t = setTimeout(() => quit.abort(), 30000);
    try {
      try { r = await fetch(IA + path, { signal: quit.signal }); } catch (e) { throw new Error(navigator.onLine === false ? 'You are offline' : 'Internet Archive did not answer. It can be slow, so try again in a moment.'); }
      if ([401, 403, 429, 451].includes(r.status)) { iaStop = 'Internet Archive asked us to stop for now. Reopen the app later to try again.'; throw new Error(iaStop); }
      if (!r.ok) throw new Error('Internet Archive had a problem (' + r.status + ')');
      let d; try { d = await r.json(); } catch (e) { throw new Error('Internet Archive sent an answer the app could not read'); }
      iaCache.set(path, d); return d;
    } finally { clearTimeout(t); }
  }
  /* Only music collections, and only items that are open to everyone */
  const OPEN = ' AND NOT access-restricted-item:true', LIVE = '(mediatype:etree AND NOT collection:stream_only)', LABELS = '(collection:netlabels AND mediatype:audio)', OLD = '(collection:78rpm AND mediatype:audio)';
  P.IA_KINDS = { all: ['Everything', `(${LIVE} OR ${LABELS} OR ${OLD})`], artists: ['Artists', LIVE], live: ['Live concerts', LIVE], labels: ['Small labels', LABELS], old: ['Old records', OLD] };
  /* Well-known artists who let fans record and share their concerts. Checked: each has open recordings. */
  const BANDS = 'JohnMayerMusic:John Mayer|JackJohnson:Jack Johnson|SmashingPumpkins:The Smashing Pumpkins|Maroon5:Maroon 5|DeathCabforCutie:Death Cab for Cutie|JasonMraz:Jason Mraz|KingGizzardAndTheLizardWizard:King Gizzard & The Lizard Wizard|BillyStrings:Billy Strings|TenaciousD:Tenacious D|ElliottSmith:Elliott Smith|GratefulDead:Grateful Dead|311:311|Matisyahu:Matisyahu|Ween:Ween|RyanAdams:Ryan Adams|GooseBand:Goose|MyMorningJacket:My Morning Jacket|MountainGoats:The Mountain Goats|Spoon:Spoon|Mogwai:Mogwai|ExplosionsintheSky:Explosions in the Sky|GodspeedYouBlackEmperor:Godspeed You! Black Emperor|GavinDeGraw:Gavin DeGraw|DavidGray:David Gray|BluesTraveler:Blues Traveler|SpinDoctors:Spin Doctors|WarrenZevon:Warren Zevon|TedeschiTrucksBand:Tedeschi Trucks Band|HankWilliamsIII:Hank Williams III|AndrewBird:Andrew Bird|Buckethead:Buckethead|DeadAndCompany:Dead & Company|WidespreadPanic:Widespread Panic|LittleFeat:Little Feat|BigHeadToddandtheMonsters:Big Head Todd and the Monsters|GracePotterandtheNocturnals:Grace Potter and the Nocturnals|LosLobosMusic:Los Lobos|CowboyJunkies:Cowboy Junkies|Guster:Guster|OfARevolution:O.A.R.'.split('|').map((x) => { const [id, name] = x.split(':'); return { id, name, by: 'Live concerts', art: `${IA}/services/img/${id}` }; });
  P.IA_STYLES = ['Rock', 'Indie', 'Electronic', 'Hip hop', 'Jazz', 'Blues', 'Country', 'Bluegrass', 'Folk', 'Reggae', 'Funk', 'Metal', 'Punk', 'Ambient', 'Techno', 'House', 'Classical', 'Opera', 'Ragtime', 'Swing'];
  const iaWords = (s) => s.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').split(/\s+/).map((w) => w.replace(/^[-']+|[-']+$/g, '')).filter(Boolean).slice(0, 10).map((w) => `"${w}"`); // quoted, so words like OR stay plain words
  const iaList = async (q, page) => {
    const p = new URLSearchParams({ q, rows: 30, page, output: 'json' }); for (const f of ['identifier', 'title', 'creator', 'year']) p.append('fl[]', f); p.append('sort[]', 'downloads desc');
    const d = (await askIA('/advancedsearch.php?' + p)).response; if (!d) throw new Error('Internet Archive could not do that search');
    return { more: d.numFound > page * 30, items: (d.docs || []).filter((x) => okId(x.identifier)).map((x) => ({ id: x.identifier, name: one(x.title) || x.identifier, by: one(x.creator), art: `${IA}/services/img/${x.identifier}` })) };
  };
  const one = (v) => String((Array.isArray(v) ? v[0] : v) || ''), okId = (x) => /^[\w.-]{2,120}$/.test(x);
  const secs = (v) => { const p = String(v || '').split(':').map(Number); return p.every(Number.isFinite) ? p.reduce((a, b) => a * 60 + b, 0) : 0; };
  const iaPath = (id, file) => encodeURIComponent(id) + '/' + file.split('/').map(encodeURIComponent).join('/');
  P.iaTrack = (id, file, x = {}) => (!okId(id) || !/\.mp3$/i.test(file) || file.split('/').includes('..') ? null : P.blank({ id: `ia:${id}/${file}`, src: 'ia', ref: id + '/' + file, title: file.split('/').pop().replace(/\.mp3$/i, '').replace(/_/g, ' '), artUrl: `${IA}/services/img/${id}`, link: `${IA}/details/${iaPath(id, file)}`, ...x }));
  P.archive = {
    famous: BANDS,
    artists: async (words, page = 1) => { // our own picks first, then every artist in the concert archive
      const w = iaWords(words); if (!w.length && page === 1) return { more: true, items: BANDS };
      const r = await iaList('mediatype:collection AND collection:etree' + w.map((x) => ` AND title:${x}`).join(''), w.length ? page : page - 1);
      return { more: r.more, items: r.items.filter((x) => w.length || !BANDS.some((b) => b.id === x.id)).map((x) => ({ ...x, by: 'Live concerts' })) };
    },
    concerts: async (id, page = 1) => { if (!okId(id)) throw new Error('That artist could not be opened'); const r = await iaList(`collection:"${id}" AND ${LIVE}${OPEN}`, page); return { more: r.more, items: r.items.map((x) => ({ ...x, name: x.name.replace(/^.{1,80}? Live at /, '') })) }; } /* the place and date, not the artist again */,
    search: (words, kind = 'all', page = 1) => iaList(iaWords(words).map((w) => `(title:${w} OR creator:${w} OR subject:${w}) AND `).join('') + (P.IA_KINDS[kind] || P.IA_KINDS.all)[1] + OPEN, page), // not the notes: they mention every band
    tracks: async (id) => {
      if (!okId(id)) throw new Error('That Internet Archive page could not be opened'); const d = await askIA('/metadata/' + id), m = d.metadata || {};
      if (one(m['access-restricted-item']) === 'true') throw new Error('Internet Archive only plays this one on its own website');
      const mp3 = (d.files || []).filter((f) => /\.mp3$/i.test(f.name) && !f.private), rank = (f) => (/VBR/.test(f.format) ? 0 : /64Kbps/.test(f.format) ? 2 : 1), best = Math.min(...mp3.map(rank));
      const list = mp3.filter((f) => rank(f) === best).map((f, i) => ({ f, i, n: parseInt(one(f.track), 10) || 0 }));
      if (list.length > 1 && list.every((x) => x.n)) list.sort((a, b) => a.n - b.n || a.i - b.i);
      return list.map(({ f, n }) => P.iaTrack(id, f.name, { ...(one(f.title) ? { title: one(f.title) } : {}), artist: one(f.creator || f.artist || m.creator), album: one(m.title), track: n, dur: secs(f.length), year: parseInt(one(m.year || m.date), 10) || 0 })).filter(Boolean);
    },
  };
  P.archiveItem = (raw) => { const m = String(raw).match(/^https?:\/\/(?:www\.)?archive\.org\/details\/([\w.-]+)\/?(?:[?#].*)?$/); return m && okId(m[1]) ? m[1] : null; };
  P.streamOf = (t) => (t.src === 'ia' ? `${IA}/download/${iaPath(t.ref.slice(0, t.ref.indexOf('/')), t.ref.slice(t.ref.indexOf('/') + 1))}` : P.streamUrl(t));

  /* ---------- YouTube search (official Data API, the listener's own key) ---------- */
  const ytCache = new Map(); let ytFull = '';
  P.ytReset = () => { ytFull = ''; ytCache.clear(); };
  const plain = (s) => String(s || '').replace(/&(amp|lt|gt|quot|apos|#\d+);/g, (m, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[k] || (+k.slice(1) < 0x110000 ? String.fromCodePoint(+k.slice(1)) : m)));
  async function askYT(what, params) {
    if (!P.S.youtubeKey) throw new Error('Add your YouTube key first'); if (what === 'search' && ytFull) throw new Error(ytFull);
    const q = what + '?' + new URLSearchParams(params); if (ytCache.has(q)) return ytCache.get(q); // repeats don't use up searches
    let r, d; try { r = await fetch(`https://www.googleapis.com/youtube/v3/${q}&key=${encodeURIComponent(P.S.youtubeKey)}`); } catch (e) { throw new Error(navigator.onLine === false ? 'You are offline' : 'YouTube search did not answer. Check your connection.'); }
    try { d = await r.json(); } catch (e) { d = {}; }
    if (!r.ok) {
      const e = d.error || {}, why = [...(e.errors || []), ...(e.details || [])].map((x) => x.reason).join(' ');
      if (/quota|LimitExceeded|RATE_LIMIT/i.test(why) || r.status === 429) { const m = "Today's YouTube searches are used up. Google gives you more tomorrow. Pasting links still works."; if (what === 'search') ytFull = m; throw new Error(m); }
      if (/API_KEY_INVALID|keyInvalid|keyExpired/.test(why)) throw new Error('Google says this key is not right. Check that you copied all of it.');
      if (/SERVICE_DISABLED|accessNotConfigured/.test(why)) throw new Error('YouTube Data API v3 is not turned on for this key yet. Turn it on (step 2), wait a few minutes, then try again.');
      if (/REFERRER|SERVICE_BLOCKED|ipRefererBlocked/i.test(why)) throw new Error("This key's limits block the app. Check the website address and the API in step 4.");
      throw new Error(`YouTube search had a problem (${r.status})`);
    }
    ytCache.set(q, d); return d;
  }
  const ytTrack = (id, s, many) => { const t = P.parseLink(many ? 'https://www.youtube.com/playlist?list=' + id : 'https://youtu.be/' + id); if (!t || !s) return null; const im = s.thumbnails || {}; return Object.assign(t, { title: plain(s.title) || t.title, artist: plain(s.channelTitle), artUrl: https((im.medium || im.default || {}).url) || t.artUrl, api: true }); };
  P.YT_KINDS = { music: 'Songs', lists: 'Playlists', all: 'All videos' };
  P.YT_ARTISTS = ['Drake', 'Travis Scott', 'Kendrick Lamar', 'The Weeknd', 'SZA', 'Future', '21 Savage', 'J. Cole', 'Kanye West', 'Playboi Carti', 'Lil Baby', 'Metro Boomin', 'Tyler, The Creator', 'Eminem', 'Post Malone', 'Bad Bunny', 'Rihanna', 'Taylor Swift', 'Billie Eilish', 'Bruno Mars'];
  P.youtube = {
    search: async (words, kind = 'music', page = '') => {
      const many = kind === 'lists', d = await askYT('search', { part: 'snippet', q: words.slice(0, 150), maxResults: 25, type: many ? 'playlist' : 'video', ...(many ? {} : { videoEmbeddable: 'true' }), ...(kind === 'music' ? { videoCategoryId: '10' } : {}), ...(page ? { pageToken: page } : {}) });
      return { next: d.nextPageToken || '', tracks: (d.items || []).map((x) => x.id && ytTrack(many ? x.id.playlistId : x.id.videoId, x.snippet, many)).filter(Boolean) };
    },
    popular: async () => { const c = (navigator.language.match(/-([A-Z]{2})\b/) || [])[1], d = await askYT('videos', { part: 'snippet,status', chart: 'mostPopular', videoCategoryId: '10', maxResults: 50, ...(c ? { regionCode: c } : {}) }); return (d.items || []).filter((x) => !x.status || x.status.embeddable !== false).map((x) => ytTrack(x.id, x.snippet)).filter(Boolean); },
  };

  /* ---------- links ---------- */
  P.parseLink = (raw) => {
    const s = String(raw || '').trim(); let m;
    if ((m = s.match(/^spotify:(track|album|playlist|episode|show):([A-Za-z0-9]{10,40})$/))) return sp(m[1], m[2]);
    const found = s.match(/https?:\/\/[^\s"<>]+/); let u; try { u = new URL(found ? found[0] : 'https://' + s); } catch (e) { return null; }
    const h = u.hostname.replace(/^(www|m|music)\./, ''), id = (x) => /^[\w-]{11}$/.test(x || '');
    if (h === 'youtu.be' || h === 'youtube.com' || h === 'youtube-nocookie.com') {
      const parts = u.pathname.split('/'), v = h === 'youtu.be' ? parts[1] : u.searchParams.get('v') || (/^(shorts|embed|live)$/.test(parts[1]) ? parts[2] : ''), l = u.searchParams.get('list');
      if (id(v)) return P.blank({ id: 'yt:' + v, src: 'yt', ref: v, title: 'YouTube video', link: 'https://www.youtube.com/watch?v=' + v, artUrl: `https://i.ytimg.com/vi/${v}/mqdefault.jpg` });
      if (/^[\w-]{10,60}$/.test(l || '')) return P.blank({ id: 'yt:list:' + l, src: 'yt', ref: l, many: true, title: 'YouTube playlist', link: 'https://www.youtube.com/playlist?list=' + l });
      return null;
    }
    if (h === 'archive.org' && (m = u.pathname.match(/^\/(?:details|download)\/([^/]+)\/(.+\.mp3)$/i))) { try { return P.iaTrack(m[1], decodeURIComponent(m[2])); } catch (e) { return null; } }
    if (h === 'open.spotify.com' && (m = u.pathname.match(/\/(track|album|playlist|episode|show)\/([A-Za-z0-9]{10,40})/))) return sp(m[1], m[2]);
    if ((h === 'soundcloud.com' && u.pathname.split('/').filter(Boolean).length >= 2) || (h === 'on.soundcloud.com' && u.pathname.length > 2)) {
      const link = 'https://' + h + u.pathname.replace(/\/$/, ''), words = u.pathname.split('/').filter(Boolean).pop().replace(/[-_]+/g, ' ');
      return P.blank({ id: 'sc:' + link.replace(/^https:\/\//, ''), src: 'sc', ref: link, many: /\/sets\//.test(link), title: h === 'on.soundcloud.com' ? 'SoundCloud track' : words[0].toUpperCase() + words.slice(1), link });
    }
    return null;
  };
  const sp = (kind, id) => P.blank({ id: `sp:${kind}:${id}`, src: 'sp', ref: `spotify:${kind}:${id}`, many: /album|playlist|show/.test(kind), title: 'Spotify ' + kind, link: `https://open.spotify.com/${kind}/${id}` });
  /* Ask the service for the title and cover (its public "oEmbed" address). One try, no retry. */
  P.describeLink = async (t) => {
    const ep = { yt: 'https://www.youtube.com/oembed', sc: 'https://soundcloud.com/oembed', sp: 'https://open.spotify.com/oembed' }[t.src];
    if (!ep) return t;
    try {
      const r = await fetch(`${ep}?format=json&url=${encodeURIComponent(t.link)}`); if (!r.ok) return t;
      const d = await r.json(); if (d.title) t.title = String(d.title); if (d.author_name) t.artist = String(d.author_name);
      if (t.src === 'sc' && t.artist) t.title = t.title.replace(new RegExp(' by ' + t.artist.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'), '');
      t.artUrl = https(d.thumbnail_url) || t.artUrl;
    } catch (e) { /* the player fills in the title later */ }
    return t;
  };

  /* ---------- official embedded players ---------- */
  const X = (P.embed = { t: null, pos: 0, dur: 0, playing: false, api: null, box: true });
  const scripts = {};
  const script = (src, ready) => (scripts[src] = scripts[src] || new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    s.onerror = () => { delete scripts[src]; s.remove(); no(new Error('That player could not be loaded. Check your connection.')); };
    ready(ok, s); document.head.append(s);
  }));
  const box = () => P.$('#embed-slot');
  let run = 0, poll = 0;
  X.stop = () => {
    run++; clearInterval(poll); const a = X.api; X.api = null; X.t = null; X.playing = false; X.pos = X.dur = 0;
    if (a && a.kill) try { a.kill(); } catch (e) { /* already gone */ }
    box() && box().replaceChildren(); P.emit('embed', null);
  };
  const state = (my, playing) => { if (my !== run) return; X.playing = playing; P.emit('embed:state', playing); };
  const learn = (t, title, artist, dur, art) => {
    let ch = false; if (title && /^(YouTube|Spotify|SoundCloud) /.test(t.title)) { t.title = title; ch = true; }
    if (artist && !t.artist) { t.artist = artist; ch = true; } if (dur > 0 && !t.dur) { t.dur = dur; ch = true; } if (art && !t.artUrl) { t.artUrl = https(art); ch = true; }
    if (ch) { P.saveTrack(t); P.emit('track-info', t); }
  };
  const makers = {
    async yt(t, my, at) {
      if (location.protocol === 'file:') throw new Error('YouTube only plays when the app is opened from a web address (see README)');
      await script('https://www.youtube.com/iframe_api', (ok) => { window.onYouTubeIframeAPIReady = ok; }); if (my !== run) return;
      const el = document.createElement('div'); box().replaceChildren(el);
      let p; const vars = { autoplay: 1, playsinline: 1, rel: 0, start: Math.floor(at) || undefined }; if (t.many) Object.assign(vars, { listType: 'playlist', list: t.ref });
      p = new window.YT.Player(el, {
        width: '100%', height: '100%', videoId: t.many ? undefined : t.ref, playerVars: vars,
        events: {
          onReady: () => { if (my !== run) return; X.api = api; p.playVideo(); },
          onStateChange: (e) => {
            if (my !== run) return;
            if (e.data === 1) { X.dur = p.getDuration(); const d = p.getVideoData && p.getVideoData(); if (d && !t.many) learn(t, d.title, d.author, X.dur); state(my, true); }
            if (e.data === 2) state(my, false);
            if (e.data === 0 && (!t.many || p.getPlaylistIndex() >= (p.getPlaylist() || []).length - 1)) P.emit('embed:end');
          },
          onError: (e) => my === run && P.emit('embed:error', [101, 150].includes(e.data) ? 'The owner only allows this video on YouTube itself' : e.data === 100 ? 'This video no longer exists' : 'YouTube could not play this'),
        },
      });
      const api = { play: () => p.playVideo(), pause: () => p.pauseVideo(), seek: (s) => p.seekTo(s, true), kill: () => p.destroy() };
      poll = setInterval(() => { if (X.playing && p.getCurrentTime) { X.pos = p.getCurrentTime(); P.emit('tick'); } }, 500); // local read, no network
    },
    async sc(t, my, at) {
      await script('https://w.soundcloud.com/player/api.js', (ok, s) => { s.onload = ok; }); if (my !== run) return;
      const f = document.createElement('iframe'); f.allow = 'autoplay; encrypted-media'; f.title = 'SoundCloud player';
      f.src = 'https://w.soundcloud.com/player/?' + new URLSearchParams({ url: t.ref, auto_play: 'true', visual: 'true', show_comments: 'false', hide_related: 'true' });
      box().replaceChildren(f); const w = window.SC.Widget(f), ev = window.SC.Widget.Events;
      w.bind(ev.READY, () => { if (my !== run) return; X.api = { play: () => w.play(), pause: () => w.pause(), seek: (s) => w.seekTo(s * 1000) }; if (at) w.seekTo(at * 1000); });
      w.bind(ev.PLAY, () => { state(my, true); w.getDuration((d) => { if (my === run) X.dur = d / 1000; }); w.getCurrentSound((s) => s && my === run && !t.many && learn(t, s.title, s.user && s.user.username, s.duration / 1000, s.artwork_url)); });
      w.bind(ev.PAUSE, () => state(my, false));
      w.bind(ev.PLAY_PROGRESS, (e) => { if (my === run) { X.pos = e.currentPosition / 1000; P.emit('tick'); } });
      w.bind(ev.FINISH, () => { if (my !== run) return; if (!t.many) return P.emit('embed:end'); w.getSounds((l) => w.getCurrentSoundIndex((i) => my === run && i >= l.length - 1 && P.emit('embed:end'))); });
      w.bind(ev.ERROR, () => my === run && P.emit('embed:error', 'SoundCloud could not play this'));
    },
    async sp(t, my, at) {
      if (!t.many && P.spotify.usable()) { // Premium: full songs inside the app, no visible Spotify box
        X.box = false; P.emit('embed', t);
        try {
          const c = await P.spotify.start(t, at, { state: (on, pos, dur) => { if (my !== run) return; X.pos = pos; X.dur = dur; if (on !== X.playing) state(my, on); P.emit('tick'); }, end: () => my === run && P.emit('embed:end') });
          if (my !== run) return c.kill(); X.api = c; poll = setInterval(() => { if (X.playing) { X.pos = c.now(); P.emit('tick'); } }, 500); return;
        } catch (e) { if (my !== run) return; if (e.message !== 'premium') throw e; P.toast('Full Spotify songs need Premium. Using the small Spotify player.'); X.box = true; P.emit('embed', t); }
      }
      const api = await script('https://open.spotify.com/embed/iframe-api/v1', (ok) => { window.onSpotifyIframeApiReady = ok; }); if (my !== run) return;
      const el = document.createElement('div'); box().replaceChildren(el); let near = false;
      api.createController(el, { uri: t.ref, width: '100%', height: '100%' }, (c) => {
        if (my !== run) return c.destroy();
        X.api = { play: () => c.resume(), pause: () => c.pause(), seek: (s) => c.seek(s), kill: () => c.destroy() };
        c.addListener('ready', () => { if (my !== run) return; c.play(); if (at) c.seek(at); });
        c.addListener('playback_update', (e) => {
          if (my !== run) return; const d = e.data; X.pos = d.position / 1000; X.dur = d.duration / 1000;
          if (!t.many) learn(t, '', '', X.dur > 31 ? X.dur : 0);
          if (d.isPaused === X.playing && !d.isBuffering) state(my, !d.isPaused); P.emit('tick');
          if (!t.many && near && d.isPaused && (X.pos < 1 || X.dur - X.pos < 1.2)) { near = false; P.emit('embed:end'); return; }
          near = X.dur > 0 && X.dur - X.pos < 2.5;
        });
      });
    },
  };
  X.load = async (t, at = 0) => {
    X.stop(); const my = run; X.t = t; X.box = true; X.dur = t.dur; X.pos = at; P.emit('embed', t);
    try { await makers[t.src](t, my, at); } catch (e) { if (my === run) P.emit('embed:error', e.message); }
  };
})(window.Pz = window.Pz || {});
