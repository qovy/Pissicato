/* The queue: what plays now, what plays next, blending, sleep timer, lock screen. */
(function (P) {
  'use strict';
  const E = P.engine, X = P.embed;
  const Q = (P.q = { items: [], i: -1, from: '', playing: false, loop: null, sleep: null });
  let loading = false, wantPlay = false, token = 0, blending = false, prepared = null, counted = null, seekTo = 0, errors = 0;

  const item = (id) => ({ k: P.uid(), id });
  Q.track = () => (Q.items[Q.i] ? P.get(Q.items[Q.i].id) : null);
  Q.time = () => { if (X.t) return X.pos; const d = E.deck(); return d && d.id ? d.a.currentTime || 0 : seekTo; };
  Q.dur = () => { if (X.t) return X.dur || X.t.dur; const d = E.deck(), t = Q.track(); return d && d.id && isFinite(d.a.duration) && d.a.duration > 0 ? d.a.duration : t ? t.dur : 0; };

  /* ---------- sound that applies right now (a song can carry its own EQ) ---------- */
  P.eq = () => { const t = Q.track(); return t && t.eq ? t.eq : P.S.eq; };
  P.sound = () => ({ eq: P.eq(), fx: P.S.fx, fxOn: P.S.fxOn });
  P.applySound = () => E.apply(P.sound());
  P.applyPlay = () => { E.speed(P.S.play.rate, P.S.play.keepPitch); media(); };
  const levelGain = (t) => {
    if (!P.S.level || !t) return 0;
    if (t.rg != null) return P.clamp(t.rg + 4, -15, 6);            // ReplayGain tag, moved to about -14 LUFS
    if (t.loud == null) return 0;
    const g = P.clamp(-14 - t.loud, -15, 9), room = t.peak ? -20 * Math.log10(t.peak) : 0;
    return Math.min(g, Math.max(0, room));                         // never push peaks past full scale
  };
  P.applyLevel = () => E.decks.forEach((d) => d.id && E.gain(d, levelGain(P.get(d.id))));

  async function analyse(t) {
    if (t.src || t.peaks || t.noScan || t.dur > 1200 || t.size > 90e6) return;
    try {
      const blob = await P.fileOf(t.id), r = await E.analyse(blob);
      if (!P.has(t.id)) return;
      t.peaks = r.peaks; t.loud = r.loud; t.peak = r.peak;
    } catch (e) { t.noScan = true; }
    P.saveTrack(t); P.applyLevel(); P.emit('peaks', t);
  }

  /* ---------- starting songs ---------- */
  const sourceOf = (t) => (['audius', 'ia'].includes(t.src) ? P.streamOf(t) : P.fileOf(t.id));
  async function loadInto(d, t) {
    const blob = await sourceOf(t);
    if (!blob) throw new Error('missing');
    E.load(d, t.id, blob, levelGain(t));
  }
  async function start(at = 0, autoplay = true) {
    const t = Q.track(), my = ++token;
    blending = false; prepared = null; counted = null; Q.loop = null; seekTo = at;
    E.decks.forEach((d) => { if (d !== E.deck()) E.drop(d); });
    if (X.t) X.stop();
    if (!t) { loading = false; E.drop(E.deck()); Q.playing = false; wantPlay = false; P.emit('track'); P.emit('state'); return; }
    loading = true; E.deck().a.pause(); // its late 'pause' message must not stop the new song
    wantPlay = autoplay; P.applySound(); P.emit('track'); media(); remember();
    if (P.isLink(t)) { loading = false; E.drop(E.deck()); Q.playing = false; P.emit('state'); if (autoplay) X.load(t, at); return; }
    try {
      await (async () => { const blob = await sourceOf(t); if (my !== token) return; if (!blob) throw new Error('missing'); E.load(E.deck(), t.id, blob, levelGain(t)); })();
      if (my !== token) return;
      if (at) E.deck().a.currentTime = at;
      if (wantPlay) await E.play(false);
      errors = 0;
    } catch (e) { if (my === token) failed(e, t); }
    if (my === token) { loading = false; setTimeout(() => my === token && analyse(t), 1200); }
  }
  function failed(e, t) {
    if (e && e.name === 'AbortError') return;
    if (e && e.name === 'NotAllowedError') { wantPlay = false; Q.playing = false; P.emit('state'); P.toast('Tap play to start'); return; }
    console.warn(e); P.toast(`Can't play "${t.title}"`);
    if (++errors < 4 && Q.i < Q.items.length - 1) { Q.i++; start(); } else { errors = 0; wantPlay = false; Q.playing = false; P.emit('state'); }
  }

  P.play = (ids, i = 0, from = '') => {
    E.unlock(); ids = ids.filter((x) => P.has(x)); if (!ids.length) return;
    Q.items = ids.map(item); Q.i = P.clamp(i, 0, ids.length - 1); Q.from = from;
    if (P.S.shuffle) mix();
    Q.order = P.S.shuffle ? ids : null;
    P.emit('queue'); start();
  };
  function mix() { // current song first, the rest in random order
    const now = Q.items.splice(Math.max(0, Q.i), 1), rest = Q.items;
    for (let a = rest.length - 1; a > 0; a--) { const b = Math.floor(Math.random() * (a + 1)); [rest[a], rest[b]] = [rest[b], rest[a]]; }
    Q.items = [...now, ...rest]; Q.i = Q.items.length ? 0 : -1;
  }
  P.shuffleAll = (ids, from) => { if (!ids.length) return; P.S.shuffle = true; P.save(); P.play(ids, Math.floor(Math.random() * ids.length), from); P.emit('modes'); };
  P.setShuffle = (on) => {
    P.S.shuffle = on; P.save();
    if (on) { Q.order = Q.items.map((x) => x.id); mix(); }
    else if (Q.order) {
      const now = Q.items[Q.i], left = [...Q.items], out = [];
      for (const id of Q.order) { const j = left.findIndex((x) => x.id === id); if (j >= 0) out.push(...left.splice(j, 1)); }
      Q.items = [...out, ...left]; Q.i = Q.items.indexOf(now); Q.order = null;
    }
    changed(); P.emit('modes');
  };
  P.setRepeat = (m) => { P.S.repeat = m; P.save(); changed(); P.emit('modes'); };
  function changed() { if (!blending) unprepare(); P.emit('queue'); remember(); }
  function unprepare() { if (prepared) { E.decks.forEach((d) => d !== E.deck() && E.drop(d)); prepared = null; } }

  P.toggle = () => (wantPlay ? P.pause() : P.resume());
  P.resume = async () => {
    E.unlock(); const t = Q.track();
    if (!t) { const all = P.sorted().map((x) => x.id); if (all.length) P.play(all, 0, 'Songs'); return; }
    if (P.isLink(t)) { if (X.t === t && X.api) { wantPlay = true; X.api.play(); } else if (X.t !== t) start(seekTo); return; }
    if (E.deck().id !== t.id) return start(seekTo);
    wantPlay = true;
    try { await E.play(P.S.fadeButtons); } catch (e) { failed(e, t); }
  };
  P.pause = () => { wantPlay = false; if (X.t) { if (X.api) X.api.pause(); else X.stop(); Q.playing = false; P.emit('state'); return; } if (blending) blending = false; E.pause(P.S.fadeButtons); Q.playing = false; P.emit('state'); remember(); };
  P.seek = (t) => {
    t = P.clamp(t, 0, Math.max(0, Q.dur() - 0.25)); seekTo = t;
    if (X.t) { X.pos = t; if (X.api) X.api.seek(t); P.emit('tick'); return; }
    const d = E.deck(); if (d.id) d.a.currentTime = t;
    if (blending) { blending = false; E.decks.forEach((o) => o !== d && E.drop(o)); E.ramp(d, 1, 0.05); }
    P.emit('tick'); media(); remember();
  };
  const nextIndex = (auto) => {
    if (auto && P.S.repeat === 'one') return Q.i;
    if (Q.i + 1 < Q.items.length) return Q.i + 1;
    return P.S.repeat === 'all' || (!auto && P.S.repeat === 'one' && Q.items.length > 1) ? 0 : -1;
  };
  P.next = () => { E.unlock(); const n = nextIndex(false); if (n < 0) { P.toast('That was the last song in the queue'); return; } Q.i = n; P.emit('queue'); start(0, wantPlay || !Q.playing); };
  P.prev = () => { E.unlock(); if (Q.time() > 3 || Q.i <= 0) { P.seek(0); return; } Q.i--; P.emit('queue'); start(0, true); };
  P.jump = (i) => { E.unlock(); Q.i = i; P.emit('queue'); start(); };
  P.enqueue = (ids, next) => {
    if (Q.i < 0) { P.play(ids, 0, 'Queue'); return; }
    Q.items.splice(next ? Q.i + 1 : Q.items.length, 0, ...ids.map(item)); changed();
  };
  P.moveQueue = (a, b) => { const now = Q.items[Q.i]; Q.items.splice(b, 0, ...Q.items.splice(a, 1)); Q.i = Q.items.indexOf(now); changed(); };
  P.dropQueue = (i) => { if (i === Q.i) return; const now = Q.items[Q.i]; Q.items.splice(i, 1); Q.i = Q.items.indexOf(now); changed(); };
  P.clearNext = () => { Q.items.length = Q.i + 1; changed(); };
  P.on('removed', (ids) => {
    const gone = new Set(ids), now = Q.items[Q.i]; if (!now) return;
    const before = Q.items.slice(0, Q.i).filter((x) => !gone.has(x.id)).length;
    Q.items = Q.items.filter((x) => !gone.has(x.id));
    if (gone.has(now.id)) { const was = Q.playing; Q.i = Q.items.length ? Math.min(before, Q.items.length - 1) : -1; start(0, was); } else Q.i = before;
    changed();
  });

  /* ---------- moving on by itself ---------- */
  const sleepAtEnd = () => Q.sleep && Q.sleep.end;
  async function prepare(n) { // have the next song ready in the second player
    if (prepared || E.compat) return;
    const t = P.get(Q.items[n].id), d = E.decks[1 - E.cur]; if (!t || P.isLink(t)) return; const my = token;
    prepared = { n, key: Q.items[n].k, ready: false }; const mine = prepared;
    try { await loadInto(d, t); if (my !== token || prepared !== mine) { if (d !== E.deck() && prepared !== mine) E.drop(d); return; } E.ramp(d, 0, 0); mine.ready = true; } catch (e) { prepared = null; }
  }
  function handover(secs) {
    const n = prepared.n, old = E.deck(); if (!Q.items[n] || Q.items[n].k !== prepared.key) { unprepare(); return; }
    count(true); token++; const my = token; blending = secs > 0; prepared = null; counted = null; Q.loop = null; seekTo = 0;
    E.cur = 1 - E.cur; Q.i = n; const d = E.deck();
    E.ramp(d, 1, secs, 0);
    d.a.play().catch((e) => my === token && failed(e, Q.track()));
    if (secs > 0) { E.ramp(old, 0, secs); setTimeout(() => { if (my === token) { blending = false; E.drop(old); } }, secs * 1000 + 80); } else setTimeout(() => my === token && E.drop(old), 400);
    P.applySound(); P.emit('track'); P.emit('queue'); media(); remember();
    const t = Q.track(); setTimeout(() => my === token && analyse(t), 1200);
  }
  let gapTimer = 0;
  P.on('audio:timeupdate', () => {
    const d = E.deck(), t = d.a.currentTime, D = d.a.duration; seekTo = t;
    if (Q.loop && Q.loop.b != null && t >= Q.loop.b) { d.a.currentTime = Q.loop.a; return; }
    count(false); P.emit('tick');
    if (!isFinite(D) || !wantPlay || blending || sleepAtEnd() || (Q.loop && Q.loop.b != null)) return;
    const left = (D - t) / P.S.play.rate, n = nextIndex(true), x = Math.min(P.S.crossfade, D / P.S.play.rate / 3);
    if (n < 0 || E.compat) return;
    if (left < x + 12) prepare(n);
    if (!prepared || !prepared.ready) return;
    if (x > 0 && left <= x) handover(Math.max(0.3, left - 0.05));
    else if (x === 0 && left < 0.6) { clearTimeout(gapTimer); const my = token; gapTimer = setTimeout(() => { if (my === token && prepared && prepared.ready && wantPlay && !d.a.ended && D - d.a.currentTime < 0.5) handover(0); }, Math.max(0, left * 1000 - 40)); }
  });
  P.on('embed:state', (on) => { wantPlay = Q.playing = on; P.emit('state'); });
  P.on('embed:end', () => { count(true); if (sleepAtEnd()) { P.setSleep(null); P.pause(); return; } const n = nextIndex(true); if (n < 0) { P.pause(); return; } Q.i = n; P.emit('queue'); start(); });
  P.on('embed:error', (msg) => { P.toast(msg); X.stop(); wantPlay = Q.playing = false; P.emit('state'); });
  P.on('tick', () => { if (X.t) { seekTo = X.pos; count(false); } });
  P.on('audio:ended', () => {
    count(true);
    if (sleepAtEnd()) { P.setSleep(null); wantPlay = false; Q.playing = false; E.drop(E.deck()); seekTo = 0; P.emit('state'); return; }
    const n = nextIndex(true);
    if (n < 0) { wantPlay = false; Q.playing = false; E.drop(E.deck()); seekTo = 0; P.emit('state'); P.emit('tick'); return; }
    if (prepared && prepared.ready && prepared.n === n) return handover(0);
    Q.i = n; P.emit('queue'); start();
  });
  P.on('audio:playing audio:play', () => { Q.playing = true; P.emit('state'); media(); });
  P.on('audio:pause', (d) => {
    if (d.a.ended || loading) return; // "ended" takes over
    if (E.deck() === d && d.id) { // paused by the phone (a call, headphones unplugged)
      if (wantPlay && d.a.readyState > 1) wantPlay = false;
      if (!wantPlay) Q.playing = false; P.emit('state'); remember();
    }
  });
  P.on('audio:error', (d) => { if (d.id && d.a.error && Q.track() && d.id === Q.track().id) { token++; failed(d.a.error, Q.track()); } });
  function count(done) { // a play counts after half the song or 4 minutes
    const t = Q.track(); if (!t || counted === t.id) return;
    if (done || Q.time() > Math.min(240, Q.dur() / 2)) { counted = t.id; t.plays++; t.last = Date.now(); P.saveTrack(t); }
  }

  /* ---------- A-B repeat and sleep timer ---------- */
  P.markLoop = () => {
    if (X.t) { P.toast('Repeat A to B works on your own songs, Audius and Internet Archive'); return null; }
    const t = Q.time(), l = Q.loop;
    if (!l) Q.loop = { a: t, b: null };
    else if (l.b == null) { if (t - l.a < 0.5) Q.loop = null; else { l.b = t; P.seek(l.a); } } else Q.loop = null;
    P.emit('loop'); return Q.loop;
  };
  let sleepTick = 0;
  P.setSleep = (v) => { // minutes, 'end' or null
    clearInterval(sleepTick); if (Q.sleep && E.ctx) E.volume(P.S.volume);
    Q.sleep = v == null ? null : v === 'end' ? { end: true } : { at: Date.now() + v * 60000 };
    if (Q.sleep && Q.sleep.at) sleepTick = setInterval(() => {
      const left = (Q.sleep.at - Date.now()) / 1000;
      if (left <= 0) { P.pause(); const done = P.setSleep; setTimeout(() => done(null), 300); } else if (left < 20) E.volume(P.S.volume * (left / 20));
      P.emit('sleep');
    }, 1000);
    P.emit('sleep');
  };

  /* ---------- lock screen, headset buttons ---------- */
  const ms = navigator.mediaSession; let lastArt = '';
  function media() {
    const t = Q.track(); if (!ms || !t) return;
    const sig = [t.id, t.title, t.artist, t.album, t.art].join('|');
    if (sig !== lastArt && window.MediaMetadata) {
      lastArt = sig; const src = P.artOf(t), meta = (a) => { ms.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album, artwork: a }); };
      if (t.art) meta([{ src, sizes: '512x512', type: 'image/jpeg' }]);
      else { meta([]); const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(im, 0, 0, 512, 512); if (lastArt === sig) meta([{ src: c.toDataURL('image/png'), sizes: '512x512', type: 'image/png' }]); }; im.src = src; }
    }
    ms.playbackState = Q.playing ? 'playing' : 'paused';
    try { const D = Q.dur(); if (D) ms.setPositionState({ duration: D, position: Math.min(D, Q.time()), playbackRate: P.S.play.rate }); } catch (e) { /* not supported */ }
  }
  P.on('state track-info', () => { if (P.booted) media(); });
  if (ms) for (const [k, fn] of Object.entries({
    play: () => P.resume(), pause: () => P.pause(), previoustrack: () => P.prev(), nexttrack: () => P.next(), stop: () => P.pause(),
    seekto: (d) => P.seek(d.seekTime), seekforward: (d) => P.seek(Q.time() + (d.seekOffset || 10)), seekbackward: (d) => P.seek(Q.time() - (d.seekOffset || 10)),
  })) try { ms.setActionHandler(k, fn); } catch (e) { /* not supported */ }

  /* ---------- pick up where you left off ---------- */
  const store = () => P.wiping ? Promise.resolve() : P.db.put({ kv: [['session', { ids: Q.items.map((x) => x.id), i: Q.i, visit: Q.items.map((x) => P.visit.get(x.id)).filter(Boolean).slice(0, 200), t: seekTo, from: Q.from, order: Q.order || null }]] }).catch(() => {});
  const remember = P.debounce(store, 800);
  setInterval(() => { if (Q.playing) store(); }, 10000);
  addEventListener('pagehide', () => { if (Q.items.length) store(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && wantPlay && E.ctx && E.ctx.state !== 'running') E.ctx.resume().catch(() => {}); });
  P.restoreSession = async () => {
    const s = await P.db.get('kv', 'session'); if (!s || !s.ids) return; (s.visit || []).forEach(P.look);
    const cur = s.ids[s.i], ids = s.ids.filter((x) => P.has(x)); if (!ids.length) return;
    Q.items = ids.map(item); Q.i = Math.max(0, P.has(cur) ? s.ids.slice(0, s.i).filter((x) => P.has(x)).length : 0); Q.from = s.from || ''; Q.order = s.order; seekTo = P.has(cur) ? s.t || 0 : 0;
  };
  P.rebuildEngine = () => { const at = Q.time(), was = wantPlay; E.unlocked = false; E.init(P.S.compat); P.applySound(); P.applyPlay(); prepared = null; blending = false; if (Q.track()) { seekTo = at; if (was) { E.unlock(); start(at); } } };
})(window.Pz = window.Pz || {});
