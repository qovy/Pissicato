/* Your music collection: importing, browsing, playlists, backups. */
(function (P) {
  'use strict';
  P.tracks = new Map(); P.playlists = []; P.artUrls = new Map(); P.S = P.clone(P.DEFAULTS);
  const artBlobs = new Map();

  /* ---------- settings ---------- */
  const merge = (base, x) => {
    const out = P.clone(base);
    for (const k in x || {}) {
      if (['__proto__', 'constructor', 'prototype'].includes(k) || x[k] == null) continue;
      const b = out[k];
      if (b && typeof b === 'object' && !Array.isArray(b)) out[k] = k === 'userPresets' ? P.clone(x[k]) : merge(b, x[k]);
      else if (b === undefined || (typeof b === typeof x[k] && Array.isArray(b) === Array.isArray(x[k]))) out[k] = P.clone(x[k]);
    }
    return out;
  };
  /* Make sure an EQ from an old backup or a hand-edited file can't break playback */
  P.checkEq = (e) => {
    const num = (v, a, b, d) => (Number.isFinite(v) ? P.clamp(v, a, b) : d);
    const n = P.BANDS[e && e.n] ? e.n : 10, types = ['peaking', 'lowshelf', 'highshelf', 'lowpass', 'highpass', 'notch'];
    return {
      on: !e || e.on !== false, mode: e && e.mode === 'para' ? 'para' : 'graphic', n,
      gains: P.BANDS[n].map((_, i) => num(e && e.gains && e.gains[i], -15, 15, 0)),
      bands: ((e && Array.isArray(e.bands) && e.bands) || []).slice(0, 31).map((b) => ({ type: types.includes(b.type) ? b.type : 'peaking', f: num(b.f, 10, 22000, 1000), g: num(b.g, -24, 24, 0), q: num(b.q, 0.1, 12, 1) })),
      preset: String((e && e.preset) || 'Custom').slice(0, 60),
    };
  };
  P.loadSettings = (raw) => {
    P.S = merge(P.DEFAULTS, raw); P.S.eq = P.checkEq(P.S.eq); P.S.look = P.checkLook(P.S.look); P.S.themes = P.checkThemes(P.S.themes); if (!['library', 'discover', 'sound'].includes(P.S.start)) P.S.start = 'library';
    for (const k in P.S.userPresets) P.S.userPresets[k] = P.checkEq(P.S.userPresets[k]);
  };
  const saveNow = () => P.wiping ? Promise.resolve() : P.db.put({ kv: [['settings', P.S]] }).catch(saveFailed);
  P.save = P.debounce(saveNow, 300);
  P.saveNow = saveNow;
  const saveFailed = (e) => { console.warn(e); P.toast && P.toast(/quota/i.test(e.name + e.message) ? 'Your device is out of storage space' : 'Could not save that change'); };

  P.boot = async () => {
    await P.db.open();
    P.loadSettings(await P.db.get('kv', 'settings'));
    for (const t of await P.db.all('tracks')) P.tracks.set(t.id, t);
    for (const a of await P.db.all('art')) artBlobs.set(a.id, a.blob);
    P.playlists = ((await P.db.get('kv', 'playlists')) || []);
    P.playlists.forEach((l) => { l.ids = l.ids.filter((id) => P.tracks.has(id)); });
  };

  /* ---------- covers ---------- */
  P.artOf = (t) => {
    if (t && t.art && artBlobs.has(t.art)) {
      if (!P.artUrls.has(t.art)) P.artUrls.set(t.art, URL.createObjectURL(artBlobs.get(t.art)));
      return P.artUrls.get(t.art);
    }
    if (t && t.artUrl) return t.artUrl;
    return P.drawnArt(t ? (t.album || t.artist || t.title) : 'Pissicato');
  };
  /* Songs without a cover get one: a set of strings, one of them plucked. Same album, same picture. */
  const drawn = new Map();
  const PALETTES = [['#2b1a17', '#d9573a', '#f6c7a5'], ['#14231f', '#2f8f6f', '#d4ecc9'], ['#1b1c2b', '#5b77c9', '#dfe3f5'], ['#2a1622', '#c2476f', '#f4c6d0'], ['#26200f', '#c99a2e', '#f3e3b0'], ['#13242c', '#2f8fa8', '#c9ebee'], ['#241c17', '#a9714b', '#ecd6bd'], ['#1d1d1f', '#7d7f86', '#e9e9ec']];
  P.drawnArt = (key) => {
    if (drawn.has(key)) return drawn.get(key);
    const x = P.hash(key), [bg, mid, hi] = PALETTES[x % PALETTES.length], n = 5 + ((x >> 4) % 4), hit = (x >> 8) % n, lean = ((x >> 12) % 40) - 20;
    let lines = '';
    for (let i = 0; i < n; i++) {
      const gx = 60 + (i * 280) / (n - 1), w = 1.5 + ((n - i) * 7) / n, amp = i === hit ? 58 : Math.abs(i - hit) === 1 ? 14 : 0;
      if (amp) for (let k = -3; k <= 3; k++) lines += `<path d="M${gx} -20Q${gx + (amp * k * 2) / 3} 200 ${gx} 420" stroke="${k === 3 ? hi : mid}" stroke-opacity="${k === 3 ? 1 : 0.4}" stroke-width="${k === 3 ? w : 1.4}"/>`;
      else lines += `<path d="M${gx} -20V420" stroke="${mid}" stroke-width="${w}"/>`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400"><rect width="400" height="400" fill="${bg}"/><g fill="none" transform="rotate(${lean} 200 200) scale(1.15) translate(-26 -26)">${lines}</g></svg>`;
    const url = 'data:image/svg+xml,' + encodeURIComponent(svg);
    drawn.set(key, url); return url;
  };
  async function shrink(blob) {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const k = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
    } catch (e) { return null; } finally { URL.revokeObjectURL(url); }
  }
  P.artBlob = (id) => artBlobs.get(id);
  const addArt = (P.addArt = async function addArt(blob) {
    if (!blob) return null;
    const head = new Uint8Array(await blob.slice(0, 6000).arrayBuffer());
    let x = 5381; for (const b of head) x = (Math.imul(x, 33) ^ b) >>> 0;
    const id = 'a' + x.toString(36) + blob.size.toString(36);
    if (artBlobs.has(id)) return id;
    const small = await shrink(blob); if (!small) return null;
    await P.db.put({ art: [[id, { id, blob: small }]] }); artBlobs.set(id, small);
    return id;
  });

  /* ---------- importing ---------- */
  const AUDIO = /\.(mp3|m4a|m4b|aac|flac|ogg|oga|opus|wav|webm|weba|mp4|aif|aiff|caf|wma)$/i;
  const probe = (blob) => new Promise((ok) => {
    const a = new Audio(), url = URL.createObjectURL(blob);
    const end = (d) => { clearTimeout(timer); a.onloadedmetadata = a.ondurationchange = a.onerror = null; a.removeAttribute('src'); URL.revokeObjectURL(url); ok(d); };
    const timer = setTimeout(() => end(0), 10000);
    a.preload = 'metadata'; a.onerror = () => end(-1);
    a.onloadedmetadata = () => { if (isFinite(a.duration)) end(a.duration); else { a.ondurationchange = () => isFinite(a.duration) && end(a.duration); a.currentTime = 1e7; } };
    a.src = url;
  });
  let importing = false;
  P.importFiles = async (list, { tags, onStep, quiet } = {}) => {
    if (importing) { P.toast('Still adding the last batch'); return null; }
    importing = true;
    const files = [...list], res = { added: [], skipped: 0, failed: [] };
    try {
      const songs = files.filter((f) => AUDIO.test(f.name) || /^audio\//.test(f.type));
      const lrc = new Map(files.filter((f) => /\.lrc$/i.test(f.name)).map((f) => [f.name.replace(/\.lrc$/i, '').toLowerCase(), f]));
      const have = new Set([...P.tracks.values()].map((t) => t.key));
      if (songs.length && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      for (const [i, f] of songs.entries()) {
        onStep && onStep(i, songs.length, f.name);
        const key = f.name + '|' + f.size;
        if (have.has(key)) { res.skipped++; continue; }
        try {
          const dur = await probe(f);
          if (dur < 0) { res.failed.push(f.name); continue; }
          const m = tags ? tags[i] : await P.readTags(f), side = lrc.get(f.name.replace(/\.[^.]+$/, '').toLowerCase()), id = P.uid();
          const t = {
            id, key, title: m.title, artist: m.artist || '', albumArtist: m.albumArtist || '', album: m.album || '', track: m.track || 0, disc: m.disc || 0, year: m.year || 0, genre: m.genre || '',
            lyrics: side ? await side.text() : m.lyrics || '', art: m.art ? await addArt(m.art.blob) : null, rg: m.gain == null ? null : m.gain, dur, size: f.size, type: f.type, added: Date.now(), plays: 0, last: 0, fav: false,
          };
          // copy the bytes: a plain File can go stale if the original is moved
          const blob = new Blob([await f.arrayBuffer()], { type: f.type || 'audio/mpeg' });
          await P.db.put({ files: [[id, blob]], tracks: [[id, t]] });
          P.tracks.set(id, t); have.add(key); res.added.push(id);
        } catch (e) {
          console.warn(f.name, e); res.failed.push(f.name);
          if (/quota/i.test(e.name + e.message)) { res.full = true; break; }
        }
      }
    } finally { importing = false; }
    if (!quiet) P.emit('library');
    return res;
  };
  P.fileOf = (id) => P.db.get('files', id);
  P.saveTrack = (t) => P.tracks.get(t.id) !== t ? Promise.resolve() : P.db.put({ tracks: [[t.id, t]] }).catch(saveFailed);
  P.editTrack = async (t, patch, artFile) => {
    if (artFile) { const id = await addArt(artFile); if (id) patch.art = id; else P.toast('That picture could not be opened'); }
    Object.assign(t, patch); await P.saveTrack(t); P.emit('library'); P.emit('track-info', t);
  };
  P.setFav = async (t, v = !t.fav) => { t.fav = v; if (v) await P.keep([t]); P.saveTrack(t); P.emit('fav', t); };
  P.removeTracks = async (ids) => {
    await P.db.del({ tracks: ids, files: ids });
    ids.forEach((id) => P.tracks.delete(id));
    P.playlists.forEach((l) => { l.ids = l.ids.filter((x) => P.tracks.has(x)); }); savePl();
    const used = new Set([...P.tracks.values()].map((t) => t.art)), gone = [...artBlobs.keys()].filter((a) => !used.has(a));
    if (gone.length) { await P.db.del({ art: gone }); gone.forEach((a) => { artBlobs.delete(a); if (P.artUrls.has(a)) { URL.revokeObjectURL(P.artUrls.get(a)); P.artUrls.delete(a); } }); }
    P.emit('removed', ids); P.emit('library');
  };

  /* ---------- playlists ---------- */
  const savePl = () => P.db.put({ kv: [['playlists', P.playlists]] }).catch(saveFailed);
  P.pl = {
    save: () => { savePl(); P.emit('playlists'); },
    create(name, ids = []) { const l = { id: P.uid(), name, ids: [...ids], made: Date.now() }; P.playlists.push(l); P.pl.save(); return l; },
    add(l, ids) { P.keep(ids.map(P.get).filter(Boolean)); const fresh = ids.filter((i) => !l.ids.includes(i)); l.ids.push(...fresh); P.pl.save(); return fresh.length; },
    remove(l) { P.playlists = P.playlists.filter((x) => x !== l); P.pl.save(); },
  };
  P.smart = [
    { id: 'fav', name: 'Favourites', icon: 'heartfill', ids: () => pick((t) => t.fav, (a, b) => cmp(a.title, b.title)) },
    { id: 'recent', name: 'Recently added', icon: 'clock', ids: () => pick(() => true, (a, b) => b.added - a.added).slice(0, 100) },
    { id: 'top', name: 'Most played', icon: 'gauge', ids: () => pick((t) => t.plays > 0, (a, b) => b.plays - a.plays).slice(0, 50) },
  ];
  const pick = (f, s) => [...P.tracks.values()].filter(f).sort(s).map((t) => t.id);

  /* ---------- browsing ---------- */
  const coll = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }), cmp = coll.compare;
  const bare = (s) => (s || '').replace(/^(the|a|an)\s+/i, '');
  const inAlbum = (a, b) => a.disc - b.disc || a.track - b.track || cmp(a.title, b.title);
  P.SORTS = {
    title: ['Title', (a, b) => cmp(bare(a.title), bare(b.title))],
    artist: ['Artist', (a, b) => cmp(bare(a.artist) || '\uffff', bare(b.artist) || '\uffff') || cmp(a.album, b.album) || inAlbum(a, b)],
    added: ['Date added', (a, b) => b.added - a.added], plays: ['Most played', (a, b) => b.plays - a.plays || cmp(a.title, b.title)],
    dur: ['Length', (a, b) => a.dur - b.dur], year: ['Year', (a, b) => b.year - a.year || cmp(a.title, b.title)],
  };
  const fold = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  P.search = (q) => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    return [...P.tracks.values()].filter((t) => { const s = fold([t.title, t.artist, t.albumArtist, t.album, t.genre, t.year || ''].join(' ')); return words.every((w) => s.includes(w)); });
  };
  P.sorted = (list = [...P.tracks.values()]) => { const { sort, desc } = P.S.lib, out = list.sort((P.SORTS[sort] || P.SORTS.title)[1]); return desc ? out.reverse() : out; };
  P.albums = () => {
    const map = new Map();
    for (const t of P.tracks.values()) {
      if (!t.album) continue;
      // Same album name by different artists stays separate unless an album artist or cover ties them together
      const key = fold(t.album) + '|' + (t.albumArtist ? fold(t.albumArtist) : t.art || fold(t.artist));
      if (!map.has(key)) map.set(key, { key, name: t.album, tracks: [], artist: t.albumArtist || t.artist });
      const a = map.get(key); a.tracks.push(t); if (!t.albumArtist && a.artist !== t.artist) a.artist = 'Various artists';
    }
    for (const a of map.values()) { a.tracks.sort(inAlbum); a.cover = a.tracks.find((t) => t.art) || a.tracks[0]; a.year = Math.max(...a.tracks.map((t) => t.year || 0)); }
    return [...map.values()].sort((a, b) => cmp(bare(a.name), bare(b.name)));
  };
  P.artists = () => {
    const map = new Map();
    for (const t of P.tracks.values()) { const n = t.artist || 'Unknown artist', k = fold(n); if (!map.has(k)) map.set(k, { key: k, name: n, tracks: [] }); map.get(k).tracks.push(t); }
    for (const a of map.values()) { a.tracks.sort((x, y) => cmp(x.album, y.album) || inAlbum(x, y)); a.cover = a.tracks.find((t) => t.art) || a.tracks[0]; }
    return [...map.values()].sort((a, b) => cmp(bare(a.name), bare(b.name)));
  };

  /* ---------- backup (settings, presets, playlists, favourites; not the songs) ---------- */
  P.cleanSettings = () => { const s = P.clone(P.S); delete s.audiusKey; delete s.youtubeKey; delete s.spotifyId; return s; }; // keys never leave the device
  P.backup = () => JSON.stringify({
    app: 'pissicato', version: 1, settings: P.cleanSettings(),
    playlists: P.playlists.map((l) => ({ name: l.name, songs: l.ids.map((i) => P.tracks.get(i).key) })),
    songs: [...P.tracks.values()].filter((t) => t.fav || t.eq || t.plays).map((t) => ({ key: t.key, fav: t.fav, plays: t.plays, eq: t.eq })),
  }, null, 1);
  P.restore = async (txt) => {
    const d = JSON.parse(txt); if (!d || d.app !== 'pissicato') throw new Error('Not a Pissicato backup');
    if (d.settings && typeof d.settings === 'object') P.loadSettings({ ...d.settings, audiusKey: P.S.audiusKey, youtubeKey: P.S.youtubeKey, spotifyId: P.S.spotifyId }); await saveNow();
    const byKey = new Map([...P.tracks.values()].map((t) => [t.key, t]));
    for (const s of d.songs || []) { const t = byKey.get(s.key); if (t) { t.fav = !!s.fav; t.plays = Math.max(t.plays, +s.plays || 0); if (s.eq) t.eq = P.checkEq(s.eq); await P.saveTrack(t); } }
    for (const l of d.playlists || []) {
      const ids = (l.songs || []).map((k) => byKey.get(k)).filter(Boolean).map((t) => t.id), old = P.playlists.find((x) => x.name === l.name);
      if (old) P.pl.add(old, ids); else P.pl.create(String(l.name).slice(0, 80), ids);
    }
    P.emit('restored'); P.emit('library');
  };
})(window.Pz = window.Pz || {});
