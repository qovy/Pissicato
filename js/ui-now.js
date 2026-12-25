/* The mini player and the full "now playing" screen, with the string seek bar. */
(function (P) {
  'use strict';
  const { $, $$, h, icon } = P, Q = P.q, E = P.engine;
  const NP = (P.np = { open: false, p: 0, panel: 'art' });
  let ui = {}, sp = null, box = null;

  P.buildPlayer = () => {
    const b = (cls, name, label, fn, size) => h('button', { class: 'round ' + cls, 'aria-label': label, onclick: fn, 'data-icon': name }, icon(name, size));
    ui.mArt = h('span', { class: 'm-art' }, P.cover(null)); ui.mTitle = h('b'); ui.mSub = h('small'); ui.mPlay = b('', 'play', 'Play', () => P.toggle(), 26); ui.mBar = h('i');
    const open = h('button', { class: 'm-open', 'aria-label': 'Open player', onclick: () => { if (!dragged) NP.show(); } }, ui.mArt, h('span', { class: 'meta' }, ui.mTitle, ui.mSub));
    $('#mini').replaceChildren(open, b('m-prev', 'prev', 'Previous song', () => P.prev(), 26), ui.mPlay, b('', 'next', 'Next song', () => P.next(), 26), h('span', { class: 'm-bar' }, ui.mBar));

    ui.art = h('div', { class: 'np-art' }, P.cover(null, 'np-cover')); ui.lyrics = h('div', { class: 'np-lyrics', tabindex: 0 }); ui.queue = h('div', { class: 'np-queue' });
    ui.stage = h('div', { class: 'np-stage' }, ui.art, ui.lyrics, ui.queue);
    ui.title = h('h2'); ui.sub = h('p'); ui.from = h('span', { class: 'np-from' }); ui.fav = b('', 'heart', 'Favourite', () => Q.track() && P.setFav(Q.track()), 26);
    ui.seek = h('canvas', { class: 'np-seek', role: 'slider', tabindex: 0, 'aria-label': 'Position in song', 'aria-valuemin': 0 }); ui.t0 = h('time'); ui.t1 = h('button', { class: 'np-left', 'aria-label': 'Time left or total', onclick: () => { left = !left; tick(); } });
    ui.play = b('np-play', 'play', 'Play', () => P.toggle(), 42); ui.shuffle = b('mode', 'shuffle', 'Shuffle', () => P.setShuffle(!P.S.shuffle)); ui.repeat = b('mode', 'repeat', 'Repeat', () => P.setRepeat({ none: 'all', all: 'one', one: 'none' }[P.S.repeat]));
    ui.vis = h('canvas', { class: 'np-vis', 'aria-hidden': 'true' });
    ui.lyBtn = b('mode', 'lyrics', 'Lyrics', () => NP.show2('lyrics')); ui.quBtn = b('mode', 'queue', 'Queue', () => NP.show2('queue')); ui.sleep = b('mode', 'moon', 'Sleep timer', sleepMenu); ui.loop = b('mode', 'ab', 'Repeat a part (A to B)', () => { const l = P.markLoop(); P.toast(!l ? 'Part repeat off' : l.b == null ? 'Start marked. Tap again at the end of the part.' : 'Repeating this part'); });
    ui.vol = P.slider({ min: 0, max: 1, step: 0.01, value: P.S.volume, label: 'Volume', fmt: (v) => Math.round(v * 100) + '%', oninput: (v) => { P.S.volume = v; E.volume(v); P.save(); } });
    $('#np').replaceChildren(h('div', { class: 'np-bg' }), ui.vis, h('div', { class: 'np-in' },
      h('header', { class: 'np-top' }, b('', 'down', 'Close player', () => NP.close()), ui.from, b('', 'more', 'More', (e) => Q.track() && P.songMenu(Q.track(), {}, P.at(e)))), ui.stage,
      h('div', { class: 'np-ctl' }, h('div', { class: 'np-info' }, h('div', {}, ui.title, ui.sub), ui.fav), h('div', { class: 'np-time' }, ui.seek, ui.t0, ui.t1),
        h('div', { class: 'np-btns' }, ui.shuffle, b('big', 'prev', 'Previous song', () => P.prev(), 34), ui.play, b('big', 'next', 'Next song', () => P.next(), 34), ui.repeat), h('div', { class: 'np-vol' }, icon('volumelow', 18), ui.vol, icon('volume', 18)),
        h('div', { class: 'np-tools' }, ui.lyBtn, b('mode', 'sliders', 'Sound', () => { NP.close(); P.go('sound'); }), ui.loop, ui.sleep, ui.quBtn))));
    gestures(); seekbar(); P.setIcon($('#embed-close'), 'close', 16); $('#embed-close').onclick = () => { P.pause(); P.embed.stop(); };
    P.on('track track-info', track); P.on('state', state); P.on('fav', state); P.on('tick', tick); P.on('modes look', modes); P.on('queue', queue); P.on('embed', () => { place(); }); P.on('sleep loop', modes); P.on('peaks', () => kick());
    addEventListener('resize', () => { place(); kick(); }); track(); state(); modes(); tick();
  };
  let left = true, dragged = false, lastTrack = null;

  const track = () => {
    const t = Q.track(); $('#mini').hidden = !t; document.documentElement.classList.toggle('has-track', !!t); if (!t) { if (NP.open) NP.close(); document.title = 'Pissicato'; return; }
    ui.mTitle.textContent = ui.title.textContent = t.title; ui.mSub.textContent = t.artist || (t.src ? P.SOURCES[t.src] : 'Unknown artist'); ui.sub.replaceChildren(...[P.badge(t), [t.artist, t.album].filter(Boolean).join(' · ') || (t.src ? '' : 'Unknown artist')].filter(Boolean)); ui.from.textContent = Q.from ? 'Playing from ' + Q.from : '';
    ui.mArt.replaceChildren(P.cover(t)); if (lastTrack !== t.id + P.artOf(t)) { const c = P.cover(t, 'np-cover'); c.loading = 'eager'; if (lastTrack && lastTrack.split('data:')[0]) c.classList.add('swap'); ui.art.replaceChildren(c); if (P.isLink(t)) c.classList.add('keep'); }
    $('#np').style.setProperty('--art', `url(${JSON.stringify(P.artOf(t))})`);
    lastTrack = t.id + P.artOf(t); document.title = `${t.title}${t.artist ? ' · ' + t.artist : ''}`; P.paintAmbient(t); lyrics(t); state(); tick(); place(); kick();
  };
  const state = () => { const t = Q.track(); for (const b of [ui.play, ui.mPlay]) { P.setIcon(b, Q.playing ? 'pause' : 'play', b === ui.play ? 42 : 26); b.setAttribute('aria-label', Q.playing ? 'Pause' : 'Play'); } if (t) { P.setIcon(ui.fav, t.fav ? 'heartfill' : 'heart', 26); ui.fav.classList.toggle('on', t.fav); ui.fav.setAttribute('aria-pressed', String(!!t.fav)); } if (Q.playing) kick(); };
  const modes = () => { ui.shuffle.classList.toggle('on', P.S.shuffle); ui.shuffle.setAttribute('aria-pressed', String(P.S.shuffle)); P.setIcon(ui.repeat, P.S.repeat === 'one' ? 'repeat1' : 'repeat'); ui.repeat.classList.toggle('on', P.S.repeat !== 'none'); ui.repeat.setAttribute('aria-label', 'Repeat: ' + { none: 'off', all: 'whole queue', one: 'this song' }[P.S.repeat]); ui.sleep.classList.toggle('on', !!Q.sleep); ui.loop.classList.toggle('on', !!Q.loop); ui.sleep.dataset.left = Q.sleep && Q.sleep.at ? Math.max(1, Math.ceil((Q.sleep.at - Date.now()) / 60000)) + 'm' : ''; if (ui.vol) ui.vol.set(P.S.volume); kick(); };
  const tick = () => { const t = drag == null ? Q.time() : drag * Q.dur(), D = Q.dur(); ui.t0.textContent = P.time(t); ui.t1.textContent = left ? '-' + P.time(D - t) : P.time(D); ui.mBar.style.transform = `scaleX(${D ? P.clamp(Q.time() / D, 0, 1) : 0})`; ui.seek.setAttribute('aria-valuemax', Math.round(D)); ui.seek.setAttribute('aria-valuenow', Math.round(t)); ui.seek.setAttribute('aria-valuetext', `${P.time(t)} of ${P.time(D)}`); if (NP.open) { sync(); if (!Q.playing) kick(); } };

  /* ---------- opening: the mini player grows into the full screen ---------- */
  const measure = () => { const m = $('#mini').getBoundingClientRect(), a = ui.mArt.getBoundingClientRect(); ui.art.style.transform = ''; const b = ui.art.getBoundingClientRect(); box = { m, a, b }; };
  const step = (p) => {
    NP.p = p; const n = $('#np'), { m, a, b } = box, q = P.clamp(p, 0, 1), k = 1 - q, W = innerWidth, H = P.height();
    n.style.clipPath = p >= 0.999 ? '' : `inset(${m.top * k}px ${(W - m.right) * k}px ${(H - m.bottom) * k}px ${m.left * k}px round ${20 + 10 * k}px)`;
    n.style.setProperty('--p', q); $('#mini').style.opacity = P.clamp(1 - q * 5, 0, 1);
    if (b.width) { const s = P.lerp(a.width / b.width, 1, p); ui.art.style.transform = p >= 0.999 && p <= 1.001 ? '' : `translate(${(a.left - b.left) * (1 - p)}px, ${(a.top - b.top) * (1 - p)}px) scale(${Math.max(0.02, s)})`; }
  };
  let drop = null;
  const settle = (to, v = 0) => { if (sp) sp.stop(); const n = $('#np'); sp = P.spring({ from: NP.p, to, velocity: v, stiffness: 230, damping: 27, step, done: () => { sp = null; if (!to) { n.classList.remove('up'); $('#mini').style.opacity = ''; } place(); kick(); } }); };
  const begin = () => { const n = $('#np'); if (!n.classList.contains('up')) { n.classList.add('up'); measure(); step(0); } };
  NP.show = (v) => { if (!Q.track()) return; begin(); if (!NP.open) { NP.open = true; drop = P.layer(() => NP.close()); $('#np').inert = false; $('#view').inert = $('#nav').inert = $('#mini').inert = true; queue(); setTimeout(() => $('.np-top button').focus({ preventScroll: true }), 50); } $('#embed').classList.add('moving'); settle(1, v); kick(); P.emit('np'); };
  NP.close = (v) => { if (!NP.open) return; NP.open = false; drop && drop(); $('#np').inert = true; $('#view').inert = $('#nav').inert = $('#mini').inert = false; if (NP.p >= 0.999) measure(); $('#embed').classList.add('moving'); settle(0, v); $('.m-open').focus({ preventScroll: true }); P.emit('np'); };
  NP.show2 = (panel) => { NP.panel = NP.panel === panel ? 'art' : panel; ui.stage.dataset.panel = NP.panel; ui.lyBtn.classList.toggle('on', NP.panel === 'lyrics'); ui.quBtn.classList.toggle('on', NP.panel === 'queue'); ui.lyBtn.setAttribute('aria-pressed', String(NP.panel === 'lyrics')); ui.quBtn.setAttribute('aria-pressed', String(NP.panel === 'queue')); if (NP.panel === 'queue') { queue(); const r = $('.song.now', ui.queue); r && (ui.queue.scrollTop = r.offsetTop - 60); } sync(true); setTimeout(place, 380); place(); };

  function gestures() {
    const track_ = (el, from) => el.addEventListener('pointerdown', (e) => {
      if (e.button || (from && e.target.closest('button,.np-seek,input'))) return; const y0 = e.clientY, x0 = e.clientX, H = P.height() * 0.8; let mode = 0, last = e.timeStamp, y = y0, v = 0, dx = 0; dragged = false;
      const mv = (m) => {
        if (!mode) { const a = Math.abs(m.clientY - y0), b = Math.abs(m.clientX - x0); if (Math.max(a, b) < 8) return; mode = b > a ? 2 : 1; dragged = true; if (sp) { sp.stop(); sp = null; } if (mode === 1) { if (!from) begin(); else measure(); $('#embed').classList.add('moving'); } try { el.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } }
        if (mode === 1) { v = (m.clientY - y) / Math.max(1, m.timeStamp - last); y = m.clientY; last = m.timeStamp; const d = (y - y0) / H; step(P.clamp(from ? 1 - d : -d, 0, 1)); }
        else { dx = m.clientX - x0; const c = from ? ui.art.firstChild : $('.m-open'); if (!from || ui.art.contains(e.target)) { c.style.transition = 'none'; c.style.transform = `translateX(${dx}px) rotate(${from ? dx / 40 : 0}deg)`; c.style.opacity = 1 - Math.min(0.7, Math.abs(dx) / 400); } }
      };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); setTimeout(() => { dragged = false; }, 0); if (mode === 1) { const go = from ? !(v > 0.4 || (NP.p < 0.65 && v > -0.3)) : v < -0.4 || (NP.p > 0.35 && v < 0.3), vel = (-v * 1000) / H; if (go) { if (from) settle(1, vel); else NP.show(vel); } else if (from) NP.close(vel); else settle(0, vel); }
        if (mode === 2) { const c = from ? ui.art.firstChild : $('.m-open'), ok = !from || ui.art.contains(e.target); c.style.transition = ''; c.style.transform = ''; c.style.opacity = ''; if (ok && Math.abs(dx) > 70) dx < 0 ? P.next() : (Q.i > 0 && Q.time() <= 3 ? P.prev() : Q.i > 0 ? P.jump(Q.i - 1) : P.seek(0)); } };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    });
    track_($('#mini'), false); track_($('.np-top'), true); track_(ui.art, true); track_($('.np-info'), true);
  }

  /* The official players must stay visible while they play: big on this screen, small above the mini player */
  function place() {
    const el = $('#embed'), X = P.embed, on = !!(X.t && X.box); el.hidden = !on; document.documentElement.classList.toggle('embedding', on); if (!on) return;
    el.classList.toggle('full', NP.open); el.classList.remove('moving');
    if (NP.open && !sp) { const small = NP.panel !== 'art', s = ui.stage.getBoundingClientRect(), w = Math.min(s.width, 720), hh = small ? 200 : Math.max(200, Math.min(s.height, X.t.src === 'yt' ? (w * 9) / 16 : X.t.src === 'sp' ? 352 : 420)); Object.assign(el.style, { left: s.left + (s.width - w) / 2 + 'px', top: s.top + (small ? 0 : (s.height - hh) / 2) + 'px', width: w + 'px', height: hh + 'px' }); } else Object.assign(el.style, { left: '', top: '', width: '', height: '' });
  }

  /* ---------- lyrics ---------- */
  let lines = null, lineEls = [], cur = -1, hold = 0;
  function lyrics(t) {
    lines = P.parseLrc(t.lyrics); cur = -1; lineEls = [];
    if (lines) { lineEls = lines.map((l) => h('button', { class: 'line', onclick: () => P.seek(l.t) }, l.text || '♪')); ui.lyrics.replaceChildren(...lineEls); }
    else if (t.lyrics) ui.lyrics.replaceChildren(h('p', { class: 'whole' }, t.lyrics));
    else ui.lyrics.replaceChildren(h('div', { class: 'none' }, h('p', {}, 'No lyrics for this song.'), P.tracks.has(t.id) && h('button', { class: 'btn', onclick: () => P.editSheet(t) }, 'Add lyrics')));
    ui.lyrics.scrollTop = 0;
  }
  const sync = (force) => { if (!lines || NP.panel !== 'lyrics') return; const t = Q.time() + 0.15; let i = lines.length - 1; while (i >= 0 && lines[i].t > t) i--; if (i === cur && !force) return; lineEls.forEach((e, k) => { e.classList.toggle('on', k === i); e.classList.toggle('past', k < i); }); cur = i; if (i >= 0 && Date.now() > hold) ui.lyrics.scrollTo({ top: lineEls[i].offsetTop - ui.lyrics.clientHeight * 0.36, behavior: P.motion() === 'off' ? 'auto' : 'smooth' }); };
  document.addEventListener('pointerdown', (e) => { if (ui.lyrics && ui.lyrics.contains(e.target)) hold = Date.now() + 3500; });

  /* ---------- queue ---------- */
  const queue = () => {
    if (!NP.open) return; const keep = ui.queue.scrollTop, a = Math.max(0, Q.i - 20), b = Math.min(Q.items.length, Q.i + 120), box_ = h('div', { class: 'songs' });
    Q.items.slice(a, b).forEach((x, k) => { const t = P.get(x.id), i = a + k; if (!t) return; const r = P.dragRow(t, k, box_, (m, n) => P.moveQueue(a + m, a + n), (c) => h('button', { class: 'song-main', onclick: () => (i === Q.i ? P.toggle() : P.jump(i)) }, h('span', { class: 'thumb' }, c, P.eqBars()), h('span', { class: 'meta' }, h('b', {}, t.title), h('small', {}, t.artist)))); if (i === Q.i) r.classList.add('now'); else { r.classList.toggle('done', i < Q.i); $('.grip', r).before(h('button', { class: 'round', 'aria-label': 'Remove ' + t.title, onclick: () => P.dropQueue(i) }, icon('close', 16))); } box_.append(r); });
    ui.queue.replaceChildren(); P.add(ui.queue, h('div', { class: 'tools' }, h('b', {}, `Queue, ${Math.max(0, Q.items.length - Q.i - 1)} to go`), h('span', { class: 'gap' }), h('button', { class: 'btn small quiet', onclick: async () => { const n = await P.prompt('Save queue as playlist', '', { place: 'Name' }); if (n) { const ids = Q.items.map((x) => x.id); await P.keep(ids.map(P.get)); P.pl.create(n, [...new Set(ids)]); P.toast('Saved'); } } }, 'Save'), h('button', { class: 'btn small quiet', onclick: P.clearNext }, 'Clear')), box_, b < Q.items.length && h('p', { class: 'foot' }, `and ${Q.items.length - b} more`)); ui.queue.scrollTop = keep;
  };
  P.on('track', () => queue());

  const sleepMenu = (e) => P.menu([Q.sleep && { icon: 'close', label: 'Turn off timer', run: () => P.setSleep(null) }, ...[5, 15, 30, 45, 60, 90].map((m) => ({ label: m + ' minutes', run: () => { P.setSleep(m); P.toast(`Music stops in ${m} minutes`); } })), { label: 'When this song ends', on: !!(Q.sleep && Q.sleep.end), run: () => { P.setSleep('end'); P.toast('Music stops after this song'); } }], { title: 'Sleep timer', at: P.at(e) });

  /* ---------- the seek bar is a string: drag to pull it, let go to pluck it ---------- */
  let drag = null, pull = 0, amp = 0, ampAt = 0, side = 1, raf = 0; const wave = new Uint8Array(1024), freq = new Uint8Array(2048);
  function seekbar() {
    const c = ui.seek, at = (e) => { const r = c.getBoundingClientRect(); pull = P.clamp(e.clientY - r.top - r.height / 2, -20, 20); return P.clamp((e.clientX - r.left - 8) / (r.width - 16), 0, 1); };
    c.addEventListener('pointerdown', (e) => { if (!Q.track()) return; c.setPointerCapture(e.pointerId); drag = at(e); tick(); kick(); const mv = (m) => { drag = at(m); tick(); kick(); }; const up = (u) => { c.removeEventListener('pointermove', mv); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); if (u.type === 'pointerup') P.seek(drag * Q.dur()); side = pull < 0 ? -1 : 1; amp = Math.max(7, Math.abs(pull)); ampAt = performance.now(); drag = null; pull = 0; tick(); kick(); }; c.addEventListener('pointermove', mv); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); });
    c.addEventListener('keydown', (e) => { const d = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 30, PageDown: -30 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); P.seek(Q.time() + d); amp = 8; ampAt = performance.now(); kick(); } else if (e.key === 'Home') { e.preventDefault(); P.seek(0); } });
  }
  P.fit = (c) => { const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, hh = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(hh * d)) { c.width = Math.round(w * d); c.height = Math.round(hh * d); } const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, hh); return [x, w, hh]; };
  P.level = () => { if (!E.meter || !Q.playing || P.embed.t) return 0; E.meter.getByteTimeDomainData(wave); let s = 0; for (let i = 0; i < 1024; i++) s += (wave[i] - 128) ** 2; return Math.min(1, Math.sqrt(s / 1024) / 42); };
  function paintSeek(now) {
    const [x, W, H] = P.fit(ui.seek), D = Q.dur(), p = drag != null ? drag : D ? P.clamp(Q.time() / D, 0, 1) : 0, a = 8, b = W - 8, px = P.lerp(a, b, p), y = H / 2, t = Q.track(), mv = P.motion() !== 'off'; let style = P.S.look.seek, alive = false; const rest = 'rgba(255,255,255,.24)';
    if (style === 'bar') { x.lineCap = 'round'; x.lineWidth = 12; for (const [q, col] of [[b, rest], [px, P.accent]]) { x.strokeStyle = col; x.beginPath(); x.moveTo(a, y); x.lineTo(Math.max(a, q), y); x.stroke(); } }
    else if (style === 'dots') { const n = Math.max(8, Math.floor((b - a) / 11)); for (let i = 0; i <= n; i++) { const X = P.lerp(a, b, i / n); x.fillStyle = X <= px ? P.accent : rest; x.beginPath(); x.arc(X, y, X <= px ? 3.2 : 2.2, 0, 7); x.fill(); } }
    else if (style === 'wave' && t && t.peaks) {
      const n = Math.min(t.peaks.length, Math.floor((b - a) / 4)), w = (b - a) / n; for (let i = 0; i < n; i++) { const v = t.peaks[Math.floor((i * t.peaks.length) / n)] / 255, hh = 3 + Math.pow(v, 1.3) * (H - 12), X = a + i * w; x.fillStyle = X + w / 2 < px ? P.accent : rest; x.beginPath(); x.roundRect ? x.roundRect(X + 0.5, y - hh / 2, Math.max(1.5, w - 1.5), hh, 2) : x.rect(X, y - hh / 2, w - 1.5, hh); x.fill(); }
    } else {
      const age = (now - ampAt) / 1000, A = mv && style !== 'line' ? amp * Math.exp(-age * 4.2) * side : 0, hum = mv && style !== 'line' ? P.level() * 5 : 0; if (Math.abs(A) > 0.25) alive = true;
      const seg = (x0, x1, col, w, k) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(x0, y); if (drag != null && style !== 'line' && mv) x.lineTo(x1, y); else { const n = Math.max(2, Math.ceil((x1 - x0) / 5)); for (let i = 1; i <= n; i++) { const u = i / n, e = Math.sin(Math.PI * u); x.lineTo(x0 + (x1 - x0) * u, y + e * (A * Math.cos(age * 42) * k + hum * Math.sin(now / 38 + u * 9 * k) * k)); } } x.stroke(); };
      if (drag != null && style !== 'line' && mv) { x.lineCap = x.lineJoin = 'round'; for (const [q, col, w] of [[a, P.accent, 3.5], [b, rest, 2]]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(q, y); x.lineTo(px, y + pull); x.stroke(); } } else { if (px < b - 1) seg(px, b, rest, 2, 0.35); if (px > a + 1) seg(a, px, P.accent, 3.5, 1); }
      x.fillStyle = rest; for (const q of [a, b]) { x.beginPath(); x.arc(q, y, 2.5, 0, 7); x.fill(); }
    }
    if (Q.loop && D) { x.fillStyle = '#fff'; for (const m of [Q.loop.a, Q.loop.b]) if (m != null) x.fillRect(P.lerp(a, b, m / D) - 1, 4, 2, H - 8); }
    x.fillStyle = '#fff'; x.beginPath(); x.arc(px, y + (drag != null && style === 'string' && mv ? pull : 0), drag != null ? 10 : 6.5, 0, 7); x.fill(); return alive;
  }
  function paintVis() {
    const kind = P.S.look.visual, [x, W, H] = P.fit(ui.vis); if (kind === 'off' || !E.meter || P.embed.t || NP.p < 0.6) return; if (kind === 'glow') { const v = P.level(), g = x.createRadialGradient(W / 2, H * 1.1, 0, W / 2, H * 1.1, Math.max(1, W * (0.35 + v * 0.55))), c = getComputedStyle(document.documentElement), k = 0.18 + v * 0.62; g.addColorStop(0, `rgba(${c.getPropertyValue('--accent-rgb')},${k})`); g.addColorStop(0.5, `rgba(${c.getPropertyValue('--accent2-rgb')},${k * 0.4})`); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(0, 0, W, H); return; } E.meter.getByteFrequencyData(freq); const rgb = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb');
    if (kind === 'wave') { E.meter.getByteTimeDomainData(wave); for (const [k, al] of [[1, 0.5], [0.55, 0.25]]) { x.strokeStyle = `rgba(${rgb},${al})`; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= 160; i++) { const v = (wave[i * 6] - 128) / 128; x.lineTo((i / 160) * W, H * 0.55 + v * H * 0.6 * k * Math.sin((Math.PI * i) / 160)); } x.stroke(); } return; }
    const n = Math.min(72, Math.floor(W / 9)), w = W / n, bin = E.ctx.sampleRate / E.meter.fftSize;
    for (let i = 0; i < n; i++) { const f0 = 35 * Math.pow(380, i / n), f1 = 35 * Math.pow(380, (i + 1) / n); let m = 0; for (let k = Math.floor(f0 / bin); k <= Math.max(Math.floor(f0 / bin), Math.floor(f1 / bin)) && k < 2048; k++) m = Math.max(m, freq[k]); const v = Math.pow(m / 255, 1.8);
      if (kind === 'mirror') { const hh = 2 + v * H * 0.8, i2 = n / 2; for (const X of [i2 + i / 2, i2 - (i + 1) / 2]) { x.fillStyle = `rgba(${rgb},${0.15 + v * 0.55})`; x.fillRect(X * w + 0.5, (H - hh) / 2, Math.max(1, w / 2 - 1), hh); } } else if (kind === 'dots') { x.fillStyle = `rgba(${rgb},${0.12 + v * 0.6})`; x.beginPath(); x.arc((i + 0.5) * w, H - 10 - v * H * 0.8, 1.5 + v * 3.5, 0, 7); x.fill(); } else { const g = x.createLinearGradient(0, H, 0, H - v * H); g.addColorStop(0, `rgba(${rgb},.3)`); g.addColorStop(1, `rgba(${rgb},.04)`); x.fillStyle = g; x.fillRect(i * w + 1, H - v * H, w - 2, v * H); } }
  }
  const frame = (now) => { raf = 0; if (!$('#np').classList.contains('up') || document.hidden) return; const alive = paintSeek(now); if (P.motion() !== 'off') paintVis(); beat(); if ((Q.playing && P.motion() !== 'off') || alive || drag != null) kick(); };
  const beat = () => { const c = ui.art.firstChild, on = P.S.look.coverMove === 'beat' && P.motion() !== 'off' && Q.playing && NP.p === 1; if (c && (on || c.style.scale)) c.style.scale = on ? (1 + P.level() * 0.07).toFixed(3) : ''; };
  /* Keep the screen on, if asked for. The phone drops this by itself when the app is hidden */
  let lock = null, asking = false;
  const awake = async () => { const want = P.S.awake && NP.open && Q.playing && !document.hidden; if (!want) { if (lock) { lock.release().catch(() => {}); lock = null; } return; } if (lock || asking || !navigator.wakeLock) return; asking = true; try { const l = await navigator.wakeLock.request('screen'); lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); } catch (e) { /* low battery or not allowed */ } asking = false; if (lock && !(P.S.awake && NP.open && Q.playing)) awake(); };
  P.on('state awake np', awake); document.addEventListener('visibilitychange', awake);
  const kick = () => { if (!raf && ui.seek && $('#np').classList.contains('up')) raf = requestAnimationFrame(frame); };
  document.addEventListener('visibilitychange', () => kick());
})(window.Pz = window.Pz || {});
