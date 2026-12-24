/* Import and export: playlists (M3U, CSV, JSON), songs, and ZIP bundles holding both. */
(function (P) {
  'use strict';
  /* ---------- a small ZIP writer / reader ---------- */
  const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
  const crc = (u) => { let c = -1; for (let i = 0; i < u.length; i++) c = T[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  P.zip = async (files, onStep) => { // files: [{name, blob}], stored without compression (music is already compressed)
    const parts = [], dir = []; let at = 0; const enc = new TextEncoder();
    for (const [i, f] of files.entries()) {
      onStep && onStep(i, files.length, f.name);
      const name = enc.encode(f.name), sum = crc(new Uint8Array(await f.blob.arrayBuffer())), size = f.blob.size;
      if (at + size > 4.2e9 || files.length > 65000) throw new Error('That is too much for one ZIP (4 GB limit). Export playlists one at a time.');
      const head = (central) => {
        const b = new DataView(new ArrayBuffer(central ? 46 : 30)); let o = 0; const s = (v) => { b.setUint16(o, v, true); o += 2; }, l = (v) => { b.setUint32(o, v, true); o += 4; };
        l(central ? 0x02014b50 : 0x04034b50); if (central) s(20); s(20); s(0x0800); s(0); s(0); s(0x21); l(sum); l(size); l(size); s(name.length); s(0);
        if (central) { s(0); s(0); s(0); l(0); l(at); } return b.buffer;
      };
      dir.push(head(true), name); parts.push(head(false), name, f.blob); at += 30 + name.length + size;
    }
    const cd = new Blob(dir), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cd.size, true); e.setUint32(16, at, true);
    return new Blob([...parts, cd, e.buffer], { type: 'application/zip' });
  };
  P.unzip = async (blob) => {
    const from = Math.max(0, blob.size - 66000), tail = new DataView(await blob.slice(from).arrayBuffer()); let i = tail.byteLength - 22;
    while (i >= 0 && tail.getUint32(i, true) !== 0x06054b50) i--; if (i < 0) throw new Error('This ZIP file is damaged');
    const n = tail.getUint16(i + 10, true), len = tail.getUint32(i + 12, true), off = tail.getUint32(i + 16, true);
    if (off === 0xffffffff) throw new Error('This ZIP is over 4 GB, please split it');
    const v = new DataView(await blob.slice(off, off + len).arrayBuffer()), out = []; let p = 0;
    for (let k = 0; k < n && p + 46 <= v.byteLength; k++) {
      const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), full = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(v.buffer, p + 46, nl)); p += 46 + nl + xl + cl;
      if (name.endsWith('/') || /(^|\/)(__MACOSX|\._)/.test(name)) continue;
      out.push({ name, size: full, async read() {
        const h = new DataView(await blob.slice(at, at + 30).arrayBuffer()), a = at + 30 + h.getUint16(26, true) + h.getUint16(28, true), raw = blob.slice(a, a + size);
        if (how === 0) return raw;
        if (how !== 8 || !window.DecompressionStream) throw new Error('This kind of ZIP is not supported on this browser');
        if (full > 2e9) throw new Error('A file in this ZIP is too big');
        return new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      } });
    }
    return out;
  };

  /* ---------- helpers ---------- */
  P.download = (blob, name) => {
    const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const safe = (s) => (s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '').trim().slice(0, 100) || 'Untitled';
  P.safeName = safe;
  const ext = (t) => (t.key.split('|')[0].match(/\.[a-z0-9]{2,5}$/i) || ['.mp3'])[0].toLowerCase();
  const namer = () => { const used = new Set(); return (t) => { const b = safe(t.artist ? `${t.artist} - ${t.title}` : t.title); let n = b + ext(t), i = 2; while (used.has(n.toLowerCase())) n = `${b} (${i++})${ext(t)}`; used.add(n.toLowerCase()); return n; }; };
  const line = (s) => String(s || '').replace(/[\r\n]+/g, ' ');
  const fold = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\(.*?\)|\[.*?\]|\s-\s.*(remaster|version|edit).*$/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
  const FIELDS = ['title', 'artist', 'albumArtist', 'album', 'track', 'disc', 'year', 'genre', 'lyrics', 'fav', 'plays', 'dur', 'rg', 'eq'];
  const LINK = ['id', 'src', 'ref', 'many', 'link', 'artUrl', ...FIELDS];
  const only = (t, keys) => Object.fromEntries(keys.filter((k) => t[k] != null && t[k] !== '' && t[k] !== 0 && t[k] !== false).map((k) => [k, t[k]]));

  P.m3u = (name, tracks, path) => '#EXTM3U\n#PLAYLIST:' + line(name) + '\n' + tracks.map((t) => `#EXTINF:${Math.round(t.dur) || -1},${line(t.artist ? t.artist + ' - ' + t.title : t.title)}\n${t.src ? t.link || t.ref : path(t)}`).join('\n') + '\n';
  const cell = (v) => { v = line(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  P.csv = (tracks) => 'Track Name,Artist Name(s),Album Name,Duration (s),Link\n' + tracks.map((t) => [t.title, t.artist, t.album, Math.round(t.dur), t.link || ''].map(cell).join(',')).join('\n') + '\n';

  /* ---------- export ---------- */
  P.exportList = async (name, ids, how, onStep) => {
    const tr = ids.map(P.get).filter(Boolean), n = safe(name);
    if (how === 'm3u8') return P.download(new Blob([P.m3u(name, tr, (t) => t.key.split('|')[0])], { type: 'audio/x-mpegurl' }), n + '.m3u8');
    if (how === 'csv') return P.download(new Blob(['\ufeff' + P.csv(tr)], { type: 'text/csv' }), n + '.csv');
    return P.download(await P.bundle(name, tr, [{ name, ids }], false, onStep), n + '.zip');
  };
  P.bundle = async (name, tracks, lists, everything, onStep) => {
    const nm = namer(), files = [], index = new Map(), covers = new Map(), meta = [];
    for (const t of tracks) {
      if (index.has(t.id)) continue; index.set(t.id, meta.length);
      if (t.src) { meta.push(only(t, LINK)); continue; }
      const blob = await P.fileOf(t.id); if (!blob) { meta.push({ gone: true }); continue; }
      const file = 'Songs/' + nm(t), m = { file, orig: t.key.split('|')[0], ...only(t, FIELDS) }; files.push({ name: file, blob }); index.set(t.id + '/file', file);
      const art = t.art && P.artBlob(t.art); if (art) { m.cover = 'Covers/' + t.art + '.jpg'; if (!covers.has(t.art)) { covers.set(t.art, 1); files.push({ name: m.cover, blob: art }); } }
      meta.push(m);
    }
    const doc = { app: 'pissicato', version: 1, kind: 'bundle', tracks: meta, playlists: lists.map((l) => ({ name: l.name, songs: l.ids.map((i) => index.get(i)).filter((x) => x != null) })) };
    if (everything) doc.settings = P.cleanSettings();
    for (const l of lists) files.push({ name: safe(l.name) + '.m3u8', blob: new Blob([P.m3u(l.name, l.ids.map(P.get).filter(Boolean), (t) => index.get(t.id + '/file') || t.title)]) });
    files.push({ name: 'pissicato.json', blob: new Blob([JSON.stringify(doc, null, 1)], { type: 'application/json' }) });
    return P.zip(files, onStep);
  };
  P.exportAll = async (onStep) => P.download(await P.bundle('Library', [...P.tracks.values()], P.playlists, true, onStep), `Pissicato library ${new Date().toLocaleDateString('sv')}.zip`);
  P.exportSong = async (t) => { const b = await P.fileOf(t.id); if (!b) throw new Error('The file is missing'); P.download(b, namer()(t)); };

  /* ---------- import ---------- */
  P.parseCsv = (txt) => {
    const rows = [[]]; let cur = '', quoted = false; txt = txt.replace(/^\ufeff/, '');
    const sep = (txt.split('\n')[0].match(/;/g) || []).length > (txt.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (quoted) { if (c === '"' && txt[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') quoted = false; else cur += c; }
      else if (c === '"') quoted = true; else if (c === sep) { rows[rows.length - 1].push(cur); cur = ''; }
      else if (c === '\n') { rows[rows.length - 1].push(cur.replace(/\r$/, '')); cur = ''; rows.push([]); } else cur += c;
    }
    rows[rows.length - 1].push(cur); return rows.filter((r) => r.some((x) => x.trim()));
  };
  /* Every list format becomes [{title, artist, album, link, path, dur}] */
  P.readList = (name, txt) => {
    const base = name.replace(/^.*\//, '').replace(/\.[^.]+$/, '');
    if (/\.csv$/i.test(name)) {
      const rows = P.parseCsv(txt), hd = (rows.shift() || []).map((x) => x.trim().toLowerCase()), col = (re) => hd.findIndex((x) => re.test(x));
      let ti = col(/^(track name|track title|title|song|song title|name|track)$/); const ar = col(/artist/), al = col(/^album( name| title)?$/), li = col(/(track )?(uri|url)$|^link$/), vid = col(/video id/), du = col(/duration/), pl = col(/^playlist( name)?$/);
      if (ti < 0 && li < 0 && vid < 0) throw new Error('No song column found in this CSV');
      const at = (r, i) => (i >= 0 ? (r[i] || '').trim().replace(/^'(?=[=+\-@])/, '') : ''), groups = new Map();
      for (const r of rows) { const d = parseFloat(at(r, du)) || 0, g = at(r, pl) || base; if (!groups.has(g)) groups.set(g, []); groups.get(g).push({ title: at(r, ti), artist: at(r, ar), album: at(r, al), dur: d > 5000 ? d / 1000 : d, link: vid >= 0 ? 'https://youtu.be/' + at(r, vid) : at(r, li) }); }
      return [...groups].map(([n, items]) => ({ name: n, items }));
    }
    const items = []; let title = base, info = null;
    for (let l of txt.replace(/^\ufeff/, '').split(/\r?\n/)) {
      l = l.trim(); let m; if (!l) continue;
      if ((m = l.match(/^#PLAYLIST:(.+)/i))) title = m[1].trim();
      else if ((m = l.match(/^#EXTINF:\s*(-?[\d.]+)[^,]*,(.*)/i))) { const x = m[2].split(/\s+-\s+/); info = { dur: Math.max(0, +m[1]), title: x.length > 1 ? x.slice(1).join(' - ') : x[0], artist: x.length > 1 ? x[0] : '' }; }
      else if (l[0] !== '#') {
        const link = /^(https?:|spotify:)/i.test(l); let path = link ? '' : l.replace(/^file:\/\//, ''); try { path = decodeURIComponent(path); } catch (e) { /* a plain % sign */ }
        items.push({ title: '', artist: '', ...(info || {}), ...(link ? { link: l } : { path }) }); info = null;
      }
    }
    return [{ name: title, items }];
  };
  async function matchList(list, res, alias = {}) {
    const byFile = new Map(), byName = new Map(), byTitle = new Map(), ids = [], links = [];
    for (const t of P.tracks.values()) { byFile.set(t.key.split('|')[0].toLowerCase(), t); byName.set(fold(t.title) + '|' + fold(t.artist), t); if (!byTitle.has(fold(t.title))) byTitle.set(fold(t.title), t); }
    for (const x of list.items) {
      const file = (x.path || '').split(/[\\/]/).pop().toLowerCase(), stem = file.replace(/\.[^.]+$/, ''), one = (x.artist || '').split(/[,;]/)[0];
      let t = (file && (P.tracks.get(alias[file]) || byFile.get(file))) || (x.title && (byName.get(fold(x.title) + '|' + fold(x.artist)) || byName.get(fold(x.title) + '|' + fold(one)) || (!x.artist && byTitle.get(fold(x.title))))) || null;
      if (!t && x.link) {
        const l = P.parseLink(x.link), au = !l && x.link.match(/^https:\/\/audius\.co\//) && [...P.tracks.values()].find((k) => k.link === x.link);
        if (au) t = au; else if (l) { if (x.title) l.title = x.title; if (x.artist) l.artist = x.artist; if (x.album) l.album = x.album; if (x.dur) l.dur = x.dur; t = P.get(l.id) || l; links.push(t); }
      }
      if (t) ids.push(t.id); else res.missing.push({ title: x.title || stem || x.link || 'Unknown', artist: x.artist || '' });
    }
    await P.keep(links); res.links += links.length;
    let nm = String(list.name || 'Imported').slice(0, 80);
    if (ids.length) { if (P.playlists.some((l) => l.name === nm)) nm += ' (imported)'; P.pl.create(nm, [...new Set(ids)]); res.lists.push({ name: nm, n: ids.length }); }
  }
  async function readBundle(entries, doc, res, onStep) {
    const by = new Map(entries.map((e) => [e.name, e])), ids = []; const have = new Map([...P.tracks.values()].map((t) => [t.key, t.id]));
    for (const [i, m] of (doc.tracks || []).entries()) {
      ids[i] = null; if (!m || m.gone) continue;
      if (m.src) { // rebuild links from scratch so a crafted file can't smuggle in odd addresses
        let t = m.src === 'audius' && /^[A-Za-z0-9]{1,20}$/.test(m.ref || '') ? P.blank({ id: 'au:' + m.ref, src: 'audius', ref: m.ref, link: /^https:\/\/audius\.co\//.test(m.link) ? m.link : null, title: 'Untitled' }) : m.src === 'ia' ? P.parseLink(m.link) : P.parseLink(m.link);
        if (!t) continue; Object.assign(t, tidy(m)); if (/^https:\/\//.test(m.artUrl || '')) t.artUrl = m.artUrl;
        await P.keep([t]); ids[i] = t.id; res.links++; continue;
      }
      const e = by.get(m.file); if (!e) continue; onStep && onStep(i, doc.tracks.length, m.title);
      const raw = await e.read(), orig = String(m.orig || m.file.split('/').pop()), key = orig + '|' + raw.size; if (have.has(key)) { ids[i] = have.get(key); res.skipped++; continue; }
      const r = await P.importFiles([new File([raw], orig, { type: mime(orig) })], { quiet: true }); if (!r || !r.added.length) { res.failed.push(orig); continue; }
      const t = P.tracks.get(r.added[0]); Object.assign(t, tidy(m)); const c = m.cover && by.get(m.cover); if (c && !t.art) t.art = await P.addArt(await c.read());
      await P.saveTrack(t); ids[i] = t.id; res.added.push(t.id);
    }
    for (const l of doc.playlists || []) {
      const x = (l.songs || []).map((k) => ids[k]).filter(Boolean), nm = String(l.name || 'Imported').slice(0, 80), old = P.playlists.find((p) => p.name === nm);
      if (old) P.pl.add(old, x); else P.pl.create(nm, [...new Set(x)]); res.lists.push({ name: nm, n: x.length });
    }
    if (doc.settings && typeof doc.settings === 'object') { P.loadSettings({ ...doc.settings, audiusKey: P.S.audiusKey, youtubeKey: P.S.youtubeKey, spotifyId: P.S.spotifyId }); await P.saveNow(); P.emit('restored'); }
  }
  const tidy = (m) => {
    const o = {}; for (const k of ['title', 'artist', 'albumArtist', 'album', 'genre', 'lyrics']) if (typeof m[k] === 'string') o[k] = m[k];
    for (const k of ['track', 'disc', 'year', 'plays', 'dur', 'rg']) if (Number.isFinite(m[k])) o[k] = m[k]; if (m.fav === true) o.fav = true; if (m.eq) o.eq = P.checkEq(m.eq); return o;
  };
  const mime = (n) => ({ mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', webm: 'audio/webm' }[n.split('.').pop().toLowerCase()] || '');
  const LIST = /\.(m3u8?|csv)$/i;

  /* One door for everything: songs, lyrics, playlists, bundles, backups */
  P.importAny = async (input, onStep) => {
    const res = { added: [], skipped: 0, failed: [], lists: [], links: 0, missing: [] }, songs = [], lists = [];
    for (const f of [...input]) {
      try {
        if (/\.zip$/i.test(f.name)) {
          const es = await P.unzip(f), j = es.find((e) => e.name === 'pissicato.json');
          if (j) { await readBundle(es, JSON.parse(await (await j.read()).text()), res, onStep); continue; }
          for (const e of es) { const n = e.name.split('/').pop(); if (LIST.test(n)) lists.push([n, await (await e.read()).text()]); else if (mime(n) || /\.lrc$/i.test(n)) songs.push(new File([await e.read()], n, { type: mime(n) })); }
        } else if (/\.json$/i.test(f.name)) {
          const txt = await f.text(), d = JSON.parse(txt); if (!d || d.app !== 'pissicato') throw new Error('Not a Pissicato file');
          if (d.kind === 'eq') { await P.importPreset(f); res.restored = true; } else if (d.kind === 'bundle') await readBundle([], d, res, onStep); else { await P.restore(txt); res.restored = true; }
        } else if (LIST.test(f.name)) lists.push([f.name, await f.text()]); else songs.push(f);
      } catch (e) { console.warn(f.name, e); res.failed.push(`${f.name} (${e.message})`); }
    }
    if (songs.length) { const r = await P.importFiles(songs, { onStep }); if (r) { res.added.push(...r.added); res.skipped += r.skipped; res.failed.push(...r.failed); res.full = r.full; } }
    for (const [n, txt] of lists) try { for (const l of P.readList(n, txt)) await matchList(l, res); } catch (e) { res.failed.push(`${n} (${e.message})`); }
    return res;
  };
})(window.Pz = window.Pz || {});
