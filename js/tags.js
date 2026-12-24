/* Reads song info (title, artist, cover, lyrics, ReplayGain) straight from the
   file: MP3 (ID3), FLAC, Ogg/Opus, M4A/MP4 and WAV. No libraries needed. */
(function (P) {
  'use strict';
  const GENRES = 'Blues,Classic Rock,Country,Dance,Disco,Funk,Grunge,Hip-Hop,Jazz,Metal,New Age,Oldies,Other,Pop,R&B,Rap,Reggae,Rock,Techno,Industrial,Alternative,Ska,Death Metal,Pranks,Soundtrack,Euro-Techno,Ambient,Trip-Hop,Vocal,Jazz+Funk,Fusion,Trance,Classical,Instrumental,Acid,House,Game,Sound Clip,Gospel,Noise,Alt. Rock,Bass,Soul,Punk,Space,Meditative,Instrumental Pop,Instrumental Rock,Ethnic,Gothic,Darkwave,Techno-Industrial,Electronic,Pop-Folk,Eurodance,Dream,Southern Rock,Comedy,Cult,Gangsta,Top 40,Christian Rap,Pop/Funk,Jungle,Native American,Cabaret,New Wave,Psychedelic,Rave,Showtunes,Trailer,Lo-Fi,Tribal,Acid Punk,Acid Jazz,Polka,Retro,Musical,Rock & Roll,Hard Rock'.split(',');
  const MAX = 32 * 1024 * 1024;
  const bytes = async (file, a, b) => new Uint8Array(await file.slice(a, Math.min(b, file.size)).arrayBuffer());
  const ascii = (u, a, n) => String.fromCharCode(...u.subarray(a, a + n));
  const u32 = (u, i) => ((u[i] << 24) | (u[i + 1] << 16) | (u[i + 2] << 8) | u[i + 3]) >>> 0;
  const u32le = (u, i) => ((u[i + 3] << 24) | (u[i + 2] << 16) | (u[i + 1] << 8) | u[i]) >>> 0;
  const sync = (u, i) => (u[i] << 21) | (u[i + 1] << 14) | (u[i + 2] << 7) | u[i + 3];
  const utf8 = (u) => new TextDecoder().decode(u);
  const clean = (t) => t.replace(/\0+$/, '').trim();
  const num = (t) => parseInt(t, 10) || 0;
  const pic = (u, type) => ({ blob: new Blob([u], { type: /^image\//.test(type) ? type : u[0] === 0x89 ? 'image/png' : 'image/jpeg' }) });

  function text(u, enc) {
    if (enc === 1 || enc === 2) {
      let be = enc === 2;
      if (u[0] === 0xff && u[1] === 0xfe) { u = u.subarray(2); be = false; }
      else if (u[0] === 0xfe && u[1] === 0xff) { u = u.subarray(2); be = true; }
      return new TextDecoder(be ? 'utf-16be' : 'utf-16le').decode(u);
    }
    return enc === 3 ? utf8(u) : new TextDecoder('windows-1252').decode(u);
  }
  function cut(u, enc) { // split at first text terminator -> [before, after]
    if (enc === 1 || enc === 2) {
      for (let i = 0; i + 1 < u.length; i += 2) if (!u[i] && !u[i + 1]) return [u.subarray(0, i), u.subarray(i + 2)];
    } else { const i = u.indexOf(0); if (i >= 0) return [u.subarray(0, i), u.subarray(i + 1)]; }
    return [u, u.subarray(u.length)];
  }
  function deunsync(u) {
    const out = new Uint8Array(u.length); let n = 0;
    for (let i = 0; i < u.length; i++) { out[n++] = u[i]; if (u[i] === 0xff && u[i + 1] === 0) i++; }
    return out.subarray(0, n);
  }

  function id3(u, m) {
    const ver = u[3], flags = u[5];
    let end = Math.min(u.length, 10 + sync(u, 6)), p = 10;
    if (ver < 4 && flags & 0x80) { u = deunsync(u.subarray(0, end)); end = u.length; }
    if (flags & 0x40 && ver > 2) p += ver === 4 ? sync(u, p) : u32(u, p) + 4;
    const hl = ver === 2 ? 6 : 10;
    while (p + hl < end) {
      const id = ascii(u, p, ver === 2 ? 3 : 4);
      if (!/^[A-Z0-9]+$/.test(id)) break;
      const size = ver === 2 ? (u[p + 3] << 16) | (u[p + 4] << 8) | u[p + 5] : ver === 4 ? sync(u, p + 4) : u32(u, p + 4);
      const ff = ver === 2 ? 0 : u[p + 9];
      let d = u.subarray(p + hl, Math.min(end, p + hl + size));
      p += hl + size;
      if (!size || (ver === 4 && ff & 0x0c) || (ver === 3 && ff & 0xc0)) continue; // compressed / encrypted
      if (ver === 4) { if (ff & 1) d = d.subarray(4); if (ff & 2) d = deunsync(d); }
      const enc = d[0], body = d.subarray(1), str = () => clean(text(body, enc)).replace(/\0+/g, ', ');
      switch (id) {
        case 'TIT2': case 'TT2': m.title = str(); break;
        case 'TPE1': case 'TP1': m.artist = str(); break;
        case 'TPE2': case 'TP2': m.albumArtist = str(); break;
        case 'TALB': case 'TAL': m.album = str(); break;
        case 'TRCK': case 'TRK': m.track = num(str()); break;
        case 'TPOS': case 'TPA': m.disc = num(str()); break;
        case 'TYER': case 'TDRC': case 'TYE': m.year = num(str()); break;
        case 'TCON': case 'TCO': m.genre = str().replace(/^\(?(\d+)\)?(.*)$/, (_, n, r) => r || GENRES[n] || ''); break;
        case 'USLT': case 'ULT': { const t = clean(text(cut(body.subarray(3), enc)[1], enc)); if (t) m.lyrics = t; break; }
        case 'TXXX': case 'TXX': { const [k, v] = cut(body, enc); gain(m, clean(text(k, enc)), clean(text(v, enc))); break; }
        case 'APIC': case 'PIC': {
          let mime, rest;
          if (ver === 2) { mime = ascii(body, 0, 3) === 'PNG' ? 'image/png' : 'image/jpeg'; rest = body.subarray(3); }
          else { const c = cut(body, 0); mime = ascii(c[0], 0, c[0].length); rest = c[1]; }
          const type = rest[0], img = cut(rest.subarray(1), enc)[1];
          if (img.length > 64 && (!m.art || type === 3)) m.art = pic(img, mime);
        }
      }
    }
  }
  function gain(m, k, v) { if (/^replaygain_track_gain$/i.test(k)) { const g = parseFloat(v); if (isFinite(g)) m.gain = g; } }

  function vorbis(u, m) {
    let p = 4 + u32le(u, 0), n = u32le(u, p); p += 4;
    const add = (k, v) => { m[k] = m[k] ? m[k] + ', ' + v : v; };
    while (n-- > 0 && p + 4 <= u.length) {
      const len = u32le(u, p), line = utf8(u.subarray(p + 4, p + 4 + len)); p += 4 + len;
      const i = line.indexOf('='), k = line.slice(0, i).toUpperCase(), v = line.slice(i + 1).trim();
      if (!v) continue;
      if (k === 'TITLE') m.title = v; else if (k === 'ARTIST') add('artist', v);
      else if (k === 'ALBUMARTIST' || k === 'ALBUM ARTIST') m.albumArtist = v;
      else if (k === 'ALBUM') m.album = v; else if (k === 'TRACKNUMBER') m.track = num(v);
      else if (k === 'DISCNUMBER') m.disc = num(v); else if (k === 'DATE' || k === 'YEAR') m.year = num(v);
      else if (k === 'GENRE') add('genre', v); else if (k === 'LYRICS' || k === 'UNSYNCEDLYRICS') m.lyrics = v;
      else if (k === 'METADATA_BLOCK_PICTURE') { try { flacPic(Uint8Array.from(atob(v), (c) => c.charCodeAt(0)), m); } catch (e) { /* bad cover */ } }
      else gain(m, k, v);
    }
  }
  function flacPic(u, m) {
    const type = u32(u, 0), ml = u32(u, 4), mime = ascii(u, 8, ml), dl = u32(u, 8 + ml);
    const o = 8 + ml + 4 + dl + 16, len = u32(u, o);
    if (!m.art || type === 3) m.art = pic(u.slice(o + 4, o + 4 + len), mime);
  }
  async function flac(file, p, m) {
    p += 4;
    for (let last = false; !last && p < file.size;) {
      const hd = await bytes(file, p, p + 4), type = hd[0] & 127, len = (hd[1] << 16) | (hd[2] << 8) | hd[3];
      last = !!(hd[0] & 128); p += 4;
      if (type === 4) vorbis(await bytes(file, p, p + len), m);
      if (type === 6) flacPic(await bytes(file, p, p + len), m);
      p += len;
    }
  }
  async function ogg(file, m) {
    const u = await bytes(file, 0, 16 * 1024 * 1024);
    let p = 0, packet = [], count = 0, serial = null;
    while (p + 27 < u.length && ascii(u, p, 4) === 'OggS') {
      const segs = u[p + 26], ser = u32(u, p + 14); let q = p + 27 + segs, start = q;
      if (serial === null) serial = ser;
      for (let i = 0; i < segs; i++) {
        const l = u[p + 27 + i]; q += l;
        if (l < 255 && ser === serial) {
          packet.push(u.subarray(start, q)); start = q;
          if (++count === 2) {
            const all = new Uint8Array(packet.reduce((a, b) => a + b.length, 0)); let o = 0;
            packet.forEach((b) => { all.set(b, o); o += b.length; });
            const skip = ascii(all, 0, 8) === 'OpusTags' ? 8 : ascii(all, 1, 6) === 'vorbis' ? 7 : -1;
            if (skip > 0) vorbis(all.subarray(skip), m);
            return;
          }
          packet = [];
        }
      }
      if (start < q && ser === serial) packet.push(u.subarray(start, q));
      p = q;
    }
  }

  function* atoms(u, p, end) {
    while (p + 8 <= end) {
      let size = u32(u, p), head = 8;
      if (size === 1) { size = u32(u, p + 8) * 4294967296 + u32(u, p + 12); head = 16; }
      if (size === 0) size = end - p;
      if (size < head) return;
      yield { type: ascii(u, p + 4, 4), a: p + head, b: Math.min(end, p + size) };
      p += size;
    }
  }
  const child = (u, at, type, skip = 0) => { if (at) for (const x of atoms(u, at.a + skip, at.b)) if (x.type === type) return x; return null; };
  async function mp4(file, m) {
    let p = 0;
    while (p + 8 <= file.size) {
      const hd = await bytes(file, p, p + 16);
      let size = u32(hd, 0);
      if (size === 1) size = u32(hd, 8) * 4294967296 + u32(hd, 12);
      if (size === 0) size = file.size - p;
      if (size < 8) return;
      if (ascii(hd, 4, 4) === 'moov') {
        if (size > MAX) return;
        const u = await bytes(file, p, p + size), root = child(u, { a: 0, b: u.length }, 'moov');
        const ilst = child(u, child(u, child(u, root, 'udta'), 'meta'), 'ilst', 0) || child(u, metaFix(u, child(u, root, 'udta')), 'ilst');
        if (!ilst) return;
        for (const it of atoms(u, ilst.a, ilst.b)) {
          const d = child(u, it, 'data'); if (!d) continue;
          const v = u.subarray(d.a + 8, d.b), t = () => utf8(v).trim();
          switch (it.type) {
            case '\xa9nam': m.title = t(); break; case '\xa9ART': m.artist = t(); break;
            case 'aART': m.albumArtist = t(); break; case '\xa9alb': m.album = t(); break;
            case '\xa9day': m.year = num(t()); break; case '\xa9gen': m.genre = t(); break;
            case '\xa9lyr': m.lyrics = t(); break;
            case 'trkn': m.track = (v[2] << 8) | v[3]; break; case 'disk': m.disc = (v[2] << 8) | v[3]; break;
            case 'covr': if (v.length > 64) m.art = pic(v.slice(), u[d.a + 3] === 14 ? 'image/png' : 'image/jpeg'); break;
            case '----': { const n = child(u, it, 'name'); if (n) gain(m, utf8(u.subarray(n.a + 4, n.b)), t()); }
          }
        }
        return;
      }
      p += size;
    }
  }
  // "meta" normally has 4 extra version bytes before its children
  function metaFix(u, udta) { const x = child(u, udta, 'meta'); return x && { a: x.a + 4, b: x.b }; }

  async function wav(file, m) {
    let p = 12;
    while (p + 8 < file.size) {
      const hd = await bytes(file, p, p + 12), id = ascii(hd, 0, 4), size = u32le(hd, 4);
      if (/^id3 $/i.test(id)) { const u = await bytes(file, p + 8, p + 8 + Math.min(size, MAX)); if (ascii(u, 0, 3) === 'ID3') id3(u, m); }
      else if (id === 'LIST' && ascii(hd, 8, 4) === 'INFO') {
        const u = await bytes(file, p + 12, p + 8 + size);
        for (let q = 0; q + 8 < u.length;) {
          const k = ascii(u, q, 4), n = u32le(u, q + 4), v = clean(utf8(u.subarray(q + 8, q + 8 + n)));
          const key = { INAM: 'title', IART: 'artist', IPRD: 'album', IGNR: 'genre' }[k];
          if (key && !m[key]) m[key] = v;
          if (k === 'ICRD') m.year = num(v); if (k === 'IPRT' || k === 'ITRK') m.track = num(v);
          q += 8 + n + (n & 1);
        }
      }
      p += 8 + size + (size & 1);
    }
  }

  P.readTags = async (file) => {
    const m = {};
    try {
      let at = 0, hd = await bytes(file, 0, 16);
      if (ascii(hd, 0, 3) === 'ID3') {
        at = 10 + sync(hd, 6);
        if (at < MAX) id3(await bytes(file, 0, at), m);
        hd = await bytes(file, at, at + 16);
      }
      if (ascii(hd, 0, 4) === 'fLaC') await flac(file, at, m);
      else if (ascii(hd, 0, 4) === 'OggS') await ogg(file, m);
      else if (ascii(hd, 4, 4) === 'ftyp') await mp4(file, m);
      else if (ascii(hd, 0, 4) === 'RIFF') await wav(file, m);
      else if (!m.title && file.size > 128) {
        const u = await bytes(file, file.size - 128, file.size);
        if (ascii(u, 0, 3) === 'TAG') {
          const g = (a, n) => clean(text(u.subarray(a, a + n), 0).split('\0')[0]);
          m.title = g(3, 30); m.artist = m.artist || g(33, 30); m.album = m.album || g(63, 30); m.year = m.year || num(g(93, 4));
          if (!u[125] && u[126]) m.track = u[126];
        }
      }
    } catch (e) { console.warn('Could not read tags of', file.name, e); }
    if (!m.title) { // fall back to "03 - Artist - Title.mp3" style names
      const parts = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').split(/\s+-\s+/);
      if (parts.length > 1 && /^\d{1,3}$/.test(parts[0])) m.track = m.track || num(parts.shift());
      m.title = parts.length > 1 ? parts.slice(1).join(' - ') : parts[0].replace(/^\d{1,2}[.)]?\s+(?=\D)/, '');
      if (parts.length > 1 && !m.artist) m.artist = parts[0];
    }
    return m;
  };

  /* "[01:02.50] words" -> [{t:62.5, text:'words'}], or null when not synced */
  P.parseLrc = (src) => {
    const out = []; let offset = 0;
    for (const line of (src || '').split(/\r?\n/)) {
      const o = line.match(/^\[offset:\s*([+-]?\d+)\]/i); if (o) { offset = +o[1] / 1000; continue; }
      const stamps = [...line.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
      const words = line.replace(/\[[^\]]*\]/g, '').replace(/<\d+:[\d.]+>/g, '').trim();
      for (const s of stamps) out.push({ t: Math.max(0, +s[1] * 60 + parseFloat(s[2].replace(':', '.')) - offset), text: words });
    }
    return out.length ? out.sort((a, b) => a.t - b.t) : null;
  };
})(window.Pz = window.Pz || {});
