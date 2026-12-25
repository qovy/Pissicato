/* Shared interface parts: look, sheets, menus, toasts, controls, song lists. */
(function (P) {
  'use strict';
  const { $, $$, h, icon } = P, root = document.documentElement;

  /* iPhone Home Screen apps get a page height that misses the status bar's share */
  P.height = () => innerHeight;
  let settled = false; // once found short, stay that way: the fix itself changes innerHeight
  const measure = () => {
    const home = navigator.standalone === true, tall = matchMedia('(orientation: portrait)').matches, gap = screen.height - innerHeight;
    if (home && tall && gap > 0 && gap <= 100) settled = true;
    const short = settled && home && tall;
    P.height = () => (short ? screen.height : innerHeight);
    root.style.setProperty('--app-h', P.height() + 'px'); root.classList.toggle('home', home); root.classList.toggle('tall-page', short);
  };
  measure(); for (const ev of ['resize', 'pageshow', 'load', 'orientationchange']) addEventListener(ev, measure);
  for (const ms of [50, 250, 1000]) setTimeout(measure, ms); // the first answer can come before the screen has settled
  document.addEventListener('visibilitychange', measure);

  /* ---------- look ---------- */
  let artColor = '#ff7a59';
  P.accent = '#ff7a59';
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), bright = ([r, g, b]) => (r * 299 + g * 587 + b * 114) / 1000, valid = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#ff7a59');
  P.lookColours = (l) => { const a = valid(l.accent === 'art' ? artColor : l.accent === 'custom' ? l.custom : P.ACCENTS[l.accent]); return [a, l.mix ? valid(l.custom2) : a]; };
  P.lookBase = (l) => { if (l.tone !== 'own') return P.TONES[l.tone] || P.TONES.graphite; const c = rgb(valid(l.bg)), k = Math.min(1, 34 / Math.max(1, bright(c))); return '#' + c.map((v) => Math.round(v * k).toString(16).padStart(2, '0')).join(''); }; // never lighter than words can stand
  P.isMoving = (l) => (l.moving === 'auto' ? l.motion === 'full' || (l.motion === 'auto' && !calm.matches) : l.moving === 'on');
  P.applyLook = () => {
    const l = P.S.look, [a, b] = P.lookColours(l), A = rgb(a), B = rgb(b), bg = P.lookBase(l), set = (k, v) => root.style.setProperty(k, v); P.accent = a;
    set('--accent', a); set('--accent2', b); set('--accent-rgb', A.join()); set('--accent2-rgb', B.join()); set('--on-accent', (bright(A) + bright(B)) / 2 > 140 ? '#111' : '#fff');
    set('--bg', bg); set('--ambient', l.ambient / 100); set('--glass', (0.96 - l.glass * 0.0046).toFixed(3)); set('--blur', Math.round(l.glass * 0.45) + 'px'); set('--dim', l.dim / 100); set('--photo-blur', l.photoBlur + 'px');
    set('--radius', l.radius + 'px'); set('--text', l.text / 100); set('--soft', l.soft / 100); set('--cover-size', l.coverSize / 100); set('--lyric', l.lyric / 100); set('--vis', l.vis / 100);
    for (const k of ['cover', 'tone', 'font', 'dock', 'mini', 'play', 'align', 'thumbs', 'tiles', 'dense', 'times']) root.dataset[k] = l[k];
    root.dataset.npback = l.npBack; root.dataset.covermove = l.coverMove; root.dataset.miniprev = l.miniPrev; root.dataset.backdrop = l.backdrop === 'photo' && !P.hasPhoto ? 'glow' : l.backdrop;
    root.dataset.motion = l.motion === 'auto' ? (calm.matches ? 'off' : 'full') : l.motion;
    root.dataset.moving = P.isMoving(l); // your own choice wins over the phone's reduced motion setting
    $('meta[name=theme-color]').content = bg; P.emit('look');
  };
  calm.addEventListener('change', () => P.applyLook());

  /* Take a lively colour from the cover, and paint the soft background with it */
  let side = 0, artTok = 0, artLast = '';
  P.paintAmbient = (t) => {
    const url = P.artOf(t); if (url === artLast) return; artLast = url;
    const my = ++artTok, im = new Image(); if (/^https:/.test(url)) im.crossOrigin = 'anonymous';
    im.onerror = () => { if (my === artTok && /^https:/.test(url)) use(P.drawnArt(t.album || t.artist || t.title)); };
    const use = (src) => { const i = new Image(); i.onload = () => my === artTok && paint(i); i.src = src; };
    im.onload = () => my === artTok && paint(im); im.src = url;
  };
  function paint(im) {
    const cv = $$('#ambient canvas'); side = 1 - side; const c = cv[side], x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0, 32, 32); cv[side].classList.add('on'); cv[1 - side].classList.remove('on');
    let d; try { d = x.getImageData(0, 0, 32, 32).data; } catch (e) { return; }
    const bins = {};
    for (let i = 0; i < d.length; i += 4) {
      const [H, s, l] = hsl(d[i], d[i + 1], d[i + 2]); if (l < 0.12 || l > 0.94) continue;
      const k = Math.round(H * 24) % 24, w = s * s * (1 - Math.abs(l - 0.55)) + 0.002, b = (bins[k] = bins[k] || [0, 0, 0, 0]); b[0] += w; b[1] += H * w; b[2] += s * w; b[3] += l * w;
    }
    const top = Object.values(bins).sort((a, b) => b[0] - a[0])[0];
    if (top) { const s = top[2] / top[0]; artColor = hex(top[1] / top[0], s < 0.12 ? s : P.clamp(s * 1.25, 0.6, 0.95), P.clamp(top[3] / top[0], 0.62, 0.72)); } else artColor = '#c9ccd3';
    P.applyLook();
  }
  const hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const a = Math.max(r, g, b), i = Math.min(r, g, b), l = (a + i) / 2, d = a - i; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); return [((a === r ? (g - b) / d + 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6) / 6, s, l]; };
  const hex = (H, s, l) => '#' + [0, 8, 4].map((n) => { const k = (n + H * 12) % 12, v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(v * 255).toString(16).padStart(2, '0'); }).join('');

  /* ---------- phone Back button closes the top layer ---------- */
  const stack = [];
  const guard = () => { if (!history.state || !history.state.pz) try { history.pushState({ pz: 1 }, ''); } catch (e) { /* file:// */ } };
  P.layer = (close) => { stack.push(close); guard(); return () => { const i = stack.indexOf(close); if (i >= 0) stack.splice(i, 1); }; };
  addEventListener('popstate', () => { const c = stack.pop(); if (c) { c(); if (stack.length) guard(); } });

  /* ---------- toast ---------- */
  P.toast = (msg, action) => {
    const box = $('#toasts'), el = h('div', { class: 'toast' }, h('span', {}, msg)); if (action) el.append(h('button', { onclick: () => { action[1](); end(); } }, action[0]));
    while (box.children.length > 1) box.firstChild.remove(); box.append(el);
    const end = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }; setTimeout(end, action ? 6000 : 3200); return el;
  };

  /* ---------- sheets (slide up on phones, float on computers) ---------- */
  P.sheet = (title, body, { onclose, cls = '', at } = {}) => {
    const back = document.activeElement, wrap = h('div', { class: 'layer ' + cls }), wide = innerWidth >= 700;
    const card = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Menu', tabindex: -1 }, h('div', { class: 'grab' }), title && h('header', {}, h('h2', {}, title), h('button', { class: 'round', 'aria-label': 'Close', onclick: () => api.close() }, icon('close', 18))), h('div', { class: 'sheet-body' }, body));
    let shut = false; const drop = P.layer(() => api.close());
    const api = { el: card, close() { if (shut) return; shut = true; drop(); wrap.classList.remove('in'); wrap.inert = true; removeEventListener('keydown', key, true); setTimeout(() => wrap.remove(), P.motion() === 'off' ? 0 : 320); back && back.focus && back.isConnected && back.focus({ preventScroll: true }); onclose && onclose(); } };
    const key = (e) => {
      if (wrap !== $('#layers').lastElementChild) return;
      if (e.key === 'Escape') { e.stopPropagation(); api.close(); }
      if (e.key === 'Tab') { const f = $$('button,input,select,textarea,a[href],[tabindex="0"]', card).filter((x) => !x.disabled && x.offsetParent); if (!f.length) return; const a = document.activeElement; if (e.shiftKey && (a === f[0] || a === card)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }
    };
    addEventListener('keydown', key, true); wrap.addEventListener('click', (e) => e.target === wrap && api.close()); wrap.append(card); $('#layers').append(wrap);
    if (at && wide) { wrap.classList.add('pop'); const r = card.getBoundingClientRect(); card.style.left = P.clamp(at.x - r.width + 20, 12, innerWidth - r.width - 12) + 'px'; card.style.top = P.clamp(at.y + 8, 12, Math.max(12, P.height() - r.height - 12)) + 'px'; }
    else P.dragDown($('.grab', card), card, () => api.close());
    card.offsetWidth; wrap.classList.add('in'); card.focus({ preventScroll: true }); return api;
  };
  P.dragDown = (handle, card, close) => {
    handle.addEventListener('pointerdown', (e) => {
      const y0 = e.clientY; let y = 0, v = 0, last = e.timeStamp; handle.setPointerCapture(e.pointerId); card.style.transition = 'none';
      const mv = (m) => { const n = Math.max(0, m.clientY - y0); v = (n - y) / Math.max(1, m.timeStamp - last); last = m.timeStamp; y = n; card.style.transform = `translateY(${y}px)`; };
      const up = () => { handle.removeEventListener('pointermove', mv); card.style.transition = ''; card.style.transform = ''; if (y > 110 || v > 0.6) close(); };
      handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', up, { once: true }); handle.addEventListener('pointercancel', up, { once: true });
    });
  };
  P.menu = (items, { title, head, at } = {}) => {
    const list = h('div', { class: 'menu' }, head, items.filter(Boolean).map((it) => (it === '-' ? h('hr') : h('button', { class: it.danger ? 'danger' : it.on ? 'on' : '', onclick: () => { s.close(); it.run(); } }, it.icon && icon(it.icon, 20), h('span', {}, it.label), it.note && h('small', {}, it.note), it.on && icon('check', 18)))));
    const s = P.sheet(title, list, { cls: 'menu-layer', at }); return s;
  };
  P.at = (e) => { const r = e.currentTarget.getBoundingClientRect ? e.currentTarget.getBoundingClientRect() : null; return r && r.width < 90 ? { x: r.right, y: r.bottom } : { x: e.clientX, y: e.clientY }; };
  P.confirm = (title, text, yes, danger = true) => new Promise((ok) => {
    let v = false; const s = P.sheet(title, h('div', { class: 'ask' }, h('p', {}, text), h('div', { class: 'row-btns' }, h('button', { class: 'btn', onclick: () => s.close() }, 'Cancel'), h('button', { class: 'btn ' + (danger ? 'red' : 'main'), onclick: () => { v = true; s.close(); } }, yes))), { onclose: () => ok(v) });
  });
  P.prompt = (title, value = '', { yes = 'Save', note, place = '', max = 400 } = {}) => new Promise((ok) => {
    let v = null; const inp = h('input', { class: 'field', type: 'text', value, maxlength: max, placeholder: place, 'aria-label': title, autocomplete: 'off' });
    const s = P.sheet(title, h('form', { class: 'ask', onsubmit: (e) => { e.preventDefault(); if (!inp.value.trim()) return inp.focus(); v = inp.value.trim(); s.close(); } }, note && h('p', {}, note), inp, h('div', { class: 'row-btns' }, h('button', { class: 'btn', type: 'button', onclick: () => s.close() }, 'Cancel'), h('button', { class: 'btn main' }, yes))), { onclose: () => ok(v) });
    inp.focus(); inp.select();
  });
  P.busy = (title) => { const bar = h('i'), txt = h('p', {}, 'Starting…'), s = P.sheet(title, h('div', { class: 'ask' }, h('div', { class: 'bar' }, bar), txt)); return { step: (i, n, name) => { bar.style.width = (100 * (i + 0.5)) / n + '%'; txt.textContent = `${i + 1} of ${n}  ${name || ''}`; }, close: () => s.close() }; };
  P.pickFile = (accept, multi, cb, dir) => { const i = h('input', { type: 'file', style: { display: 'none' } }); if (accept) i.accept = accept; i.multiple = multi; if (dir) i.webkitdirectory = true; i.onchange = () => { if (i.files.length) cb([...i.files]); i.remove(); }; i.addEventListener('cancel', () => i.remove()); document.body.append(i); i.click(); };

  /* ---------- controls ---------- */
  P.toggle_ = (on, label, fn) => { const b = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(!!on), 'aria-label': label, onclick: () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); fn(v); } }, h('i')); return b; };
  P.slider = ({ min, max, step = 1, value, label, fmt = String, oninput, reset }) => {
    const out = h('output', {}, fmt(value)), inp = h('input', { type: 'range', min, max, step, 'aria-label': label }), mid = min < 0 && max > 0 ? -min / (max - min) : 0;
    const paint = () => { const p = (inp.value - min) / (max - min); inp.style.setProperty('--a', Math.min(p, mid) * 100 + '%'); inp.style.setProperty('--b', Math.max(p, mid) * 100 + '%'); out.textContent = fmt(+inp.value); inp.setAttribute('aria-valuetext', out.textContent); };
    inp.value = value; paint(); inp.addEventListener('input', () => { paint(); oninput(+inp.value); });
    if (reset != null) { const r = () => { inp.value = reset; paint(); oninput(reset); }; inp.addEventListener('dblclick', r); out.title = 'Tap to reset'; out.addEventListener('click', r); }
    const el = h('label', { class: 'slide' }, h('span', {}, label), out, inp); el.set = (v) => { inp.value = v; paint(); }; return el;
  };
  P.seg = (opts, cur, fn, label) => { // [[value,label]]
    const thumb = h('i', { class: 'knob' }), el = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label, style: { '--n': opts.length } }, thumb);
    const paint = () => { const i = opts.findIndex((o) => o[0] === cur); el.style.setProperty('--i', Math.max(0, i)); thumb.hidden = i < 0; $$('button', el).forEach((b, k) => { b.setAttribute('aria-checked', String(k === i)); b.tabIndex = k === Math.max(0, i) ? 0 : -1; }); };
    opts.forEach(([v, t], k) => el.append(h('button', { role: 'radio', type: 'button', onclick: () => { if (cur !== v) { cur = v; paint(); fn(v); } }, onkeydown: (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); const b = $$('button', el)[(k + d + opts.length) % opts.length]; b.focus(); b.click(); } } }, t)));
    el.set = (v) => { cur = v; paint(); }; paint(); return el;
  };
  P.row = (label, ctl, note) => h('div', { class: 'setrow' }, h('div', {}, h('b', {}, label), note && h('small', {}, note)), ctl);
  P.group = (title, ...kids) => h('section', { class: 'group' }, title && h('h3', {}, title), h('div', { class: 'card' }, kids));

  /* ---------- covers and song lists ---------- */
  P.cover = (t, cls = '') => { const im = h('img', { class: 'cover ' + cls, alt: '', loading: 'lazy', decoding: 'async', draggable: false }); im.onerror = () => { im.onerror = null; im.src = P.drawnArt((t && (t.album || t.artist || t.title)) || 'Pissicato'); }; im.src = P.artOf(t); return im; };
  P.pic = (url, name, cls) => { const im = h('img', { class: cls, alt: '', loading: 'lazy', draggable: false }); im.onerror = () => { im.onerror = null; im.src = P.drawnArt(name); }; im.src = url || P.drawnArt(name); return im; };
  P.eqBars = () => h('span', { class: 'eqbars', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
  P.badge = (t) => t.src && h('span', { class: 'badge ' + t.src }, P.SOURCES[t.src]);
  const markPlaying = () => { const t = P.q.track(); $$('.song').forEach((r) => r.classList.toggle('now', !!t && r.dataset.id === t.id)); root.classList.toggle('playing', P.q.playing); };
  P.on('track state', markPlaying);

  /* ctx: {from, numbered, playlist, select:Set, onselect, ids} */
  P.songList = (tracks, ctx = {}) => {
    const box = h('div', { class: 'songs', role: 'list' }), ids = tracks.map((t) => t.id); let n = 0;
    const more = () => { const f = document.createDocumentFragment(), end = Math.min(tracks.length, n + 80); for (; n < end; n++) f.append(row(tracks[n], n)); end_.before(f); if (n >= tracks.length) { io.disconnect(); end_.remove(); } };
    const row = (t, i) => {
      const main = h('button', { class: 'song-main', onclick: () => { if (ctx.select) { ctx.select.has(t.id) ? ctx.select.delete(t.id) : ctx.select.add(t.id); el.classList.toggle('picked', ctx.select.has(t.id)); main.setAttribute('aria-pressed', String(ctx.select.has(t.id))); ctx.onselect(); } else { tracks.forEach(P.look); const c = P.q.track(); if (c && c.id === t.id && P.q.from === ctx.from) P.toggle(); else P.play(ids, i, ctx.from); } } },
        ctx.select && h('span', { class: 'tick' }, icon('check', 14)), h('span', { class: 'thumb' }, ctx.numbered ? h('span', { class: 'num' }, t.track || i + 1) : P.cover(t), P.eqBars()),
        h('span', { class: 'meta' }, h('b', {}, t.title), h('small', {}, P.badge(t), [t.artist || (t.src ? '' : 'Unknown artist'), ctx.numbered ? '' : t.album].filter(Boolean).join(' · '))), t.fav && h('span', { class: 'favdot', title: 'Favourite' }, icon('heartfill', 13)), h('time', {}, t.dur ? P.time(t.dur) : ''));
      const el = h('div', { class: 'song' + (ctx.select && ctx.select.has(t.id) ? ' picked' : ''), role: 'listitem', 'data-id': t.id }, main, !ctx.select && ctx.online && !P.tracks.has(t.id) && h('button', { class: 'round add', 'aria-label': 'Add to library', onclick: async (e) => { const b = e.currentTarget; await P.keep([P.look(t)]); b.replaceChildren(icon('check', 18)); b.disabled = true; P.toast('Added to your library'); } }, icon('plus', 20)), !ctx.select && h('button', { class: 'round', 'aria-label': 'More for ' + t.title, onclick: (e) => P.songMenu(P.look(t), { ...ctx, i }, P.at(e)) }, icon('more', 20)));
      el.addEventListener('contextmenu', (e) => { if (ctx.select) return; e.preventDefault(); P.songMenu(P.look(t), { ...ctx, i }, { x: e.clientX, y: e.clientY }); }); return el;
    };
    const end_ = h('div', { style: { height: '1px' } }), io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && more(), { rootMargin: '900px' });
    box.append(end_); more(); if (end_.parentNode) io.observe(end_); queueMicrotask(markPlaying); return box;
  };

  P.songMenu = (t, ctx = {}, at) => {
    const inLib = P.tracks.has(t.id), l = ctx.playlist, q = P.q;
    P.menu([
      !inLib && { icon: 'plus', label: 'Add to library', run: async () => { await P.keep([t]); P.toast('Added to your library'); } },
      { icon: 'queue', label: 'Play next', run: () => { P.enqueue([t.id], true); P.toast('Plays next'); } },
      { icon: 'list', label: 'Add to queue', run: () => { P.enqueue([t.id]); P.toast('Added to queue'); } },
      { icon: 'plus', label: 'Add to playlist…', run: () => P.pickPlaylist([t.id]) },
      { icon: t.fav ? 'heartfill' : 'heart', label: t.fav ? 'Remove from favourites' : 'Favourite', run: () => P.setFav(t) }, '-',
      t.album && !t.src && { icon: 'disc', label: 'Go to album', run: () => P.go('album', P.albums().find((a) => a.tracks.includes(t)).key) },
      t.artist && inLib && { icon: 'person', label: 'Go to artist', run: () => P.go('artist', P.artists().find((a) => a.tracks.includes(t)).key) },
      t.link && { icon: 'right', label: 'Open in ' + P.SOURCES[t.src], run: () => window.open(t.link, '_blank', 'noopener') },
      inLib && { icon: 'edit', label: 'Edit info', run: () => P.editSheet(t) },
      !t.src && { icon: 'save', label: 'Export song file', run: () => P.exportSong(t).catch((e) => P.toast(e.message)) },
      l && { icon: 'close', label: 'Remove from this playlist', run: () => { const i = l.ids.indexOf(t.id); l.ids.splice(i, 1); P.pl.save(); P.toast('Removed', ['Undo', () => { l.ids.splice(i, 0, t.id); P.pl.save(); }]); } },
      ctx.queue != null && ctx.queue !== q.i && { icon: 'close', label: 'Remove from queue', run: () => P.dropQueue(ctx.queue) },
      inLib && '-', inLib && { icon: 'trash', label: 'Delete from library', danger: true, run: () => P.askDelete([t.id]) },
    ], { at, head: h('div', { class: 'menu-head' }, P.cover(t), h('div', {}, h('b', {}, t.title), h('small', {}, t.artist))) });
  };
  P.askDelete = async (ids) => { const own = ids.some((i) => !P.get(i).src); if (await P.confirm(`Delete ${ids.length === 1 ? 'this song' : ids.length + ' songs'}?`, own ? 'The copy stored in Pissicato is removed. Your original file is not touched.' : 'It is removed from your library and playlists.', 'Delete')) { await P.removeTracks(ids); P.toast('Deleted'); return true; } };
  P.pickPlaylist = (ids) => P.menu([{ icon: 'plus', label: 'New playlist…', run: async () => { const n = await P.prompt('New playlist', '', { place: 'Name', yes: 'Create' }); if (n) { P.pl.create(n); P.pl.add(P.playlists[P.playlists.length - 1], ids); P.toast(`Added to ${n}`); } } }, P.playlists.length && '-', ...P.playlists.map((l) => ({ icon: 'list', label: l.name, note: String(l.ids.length), run: () => { const k = P.pl.add(l, ids); P.toast(k ? `Added to ${l.name}` : `Already in ${l.name}`); } }))], { title: 'Add to playlist' });
  P.editSheet = (t) => {
    let art = null; const f = {}, img = P.cover(t), inp = (k, label, type = 'text') => h('label', { class: 'lab' }, label, (f[k] = h('input', { class: 'field', type, value: t[k] || '', inputmode: type === 'number' ? 'numeric' : null })));
    const s = P.sheet('Edit info', h('form', { class: 'edit', onsubmit: async (e) => { e.preventDefault(); const p = {}; for (const k in f) p[k] = ['track', 'year'].includes(k) ? parseInt(f[k].value, 10) || 0 : f[k].value.trim(); p.title = p.title || t.title; s.close(); await P.editTrack(t, p, art); P.toast('Saved'); } },
      h('button', { class: 'art-pick', type: 'button', 'aria-label': 'Change cover picture', onclick: () => P.pickFile('image/*', false, ([x]) => { art = x; img.src = URL.createObjectURL(x); }) }, img, h('span', {}, 'Change cover')),
      inp('title', 'Title'), inp('artist', 'Artist'), inp('album', 'Album'), inp('albumArtist', 'Album artist'), h('div', { class: 'two' }, inp('track', 'Track number', 'number'), inp('year', 'Year', 'number')), inp('genre', 'Genre'),
      h('label', { class: 'lab' }, 'Lyrics (plain, or timed like [00:12.50] words)', (f.lyrics = h('textarea', { class: 'field', rows: 5 }, t.lyrics || ''))), h('button', { class: 'btn main' }, 'Save')));
  };
})(window.Pz = window.Pz || {});
