/* The Sound screen: equaliser with a curve you can draw on, tone, space, dynamics, speed. */
(function (P) {
  'use strict';
  const { $, $$, h, icon } = P, Q = P.q, E = P.engine, R = 15;
  const TYPES = [['peaking', 'Bell'], ['lowshelf', 'Low shelf'], ['highshelf', 'High shelf'], ['lowpass', 'High cut'], ['highpass', 'Low cut'], ['notch', 'Notch']];
  let el = null, cv, sel = 0, raf = 0, curve = null, bandBox, open = { tone: true };
  const X = (f, w) => ((Math.log(f / 20) / Math.log(1000)) * (w - 24)) + 12, F = (x, w) => P.clamp(20 * Math.pow(1000, (x - 12) / (w - 24)), 20, 20000), Y = (g, hh) => hh / 2 - (g / (R + 1)) * (hh / 2 - 14), G = (y, hh) => P.clamp(((hh / 2 - y) / (hh / 2 - 14)) * (R + 1), -R, R);
  const freqs = Array.from({ length: 220 }, (_, i) => 20 * Math.pow(1000, i / 219));

  /* keep: true while dragging, so the preset name flips to "Custom" only once */
  const touched = () => { const e = P.eq(); e.preset = 'Custom'; const n = el && $('.preset b', el); if (n) n.textContent = 'Custom'; commit(); };
  const commit = () => { curve = null; P.applySound(); const t = Q.track(); if (t && t.eq) saveSong(t); else P.save(); kick(); info(); };
  const saveSong = P.debounce((t) => P.saveTrack(t), 400);
  const info = () => { const o = el && $('.pre', el); if (o) o.textContent = P.signed(P.preamp(P.sound())) + ' dB'; };
  P.usePreset = (name) => { const e = P.eq(), keep = e.on; Object.assign(e, { bands: [] }, P.presetEq(name, e.n), { on: true, preset: name }); if (!keep) P.toast('Equaliser on'); sel = 0; commit(); };

  P.views.sound = () => {
    const S = P.S, e = P.eq(), t = Q.track(), own = !!(t && t.eq); curve = null; el = h('div', { class: 'sound' });
    const direct = S.compat || P.isLink(t);
    cv = h('canvas', { class: 'curve', role: 'img', 'aria-label': 'Equaliser curve. Use the band sliders below to change it with a keyboard.' }); bandBox = h('div', { class: 'bands' });
    const power = P.toggle_(e.on, 'Equaliser', (v) => { P.eq().on = v; el.classList.toggle('eqoff', !v); commit(); }); el.classList.toggle('eqoff', !e.on);
    const setMode = (v) => { const c = P.eq(); if (v === 'para') { if (c.mode !== 'para') { c.mode = 'para'; if (!c.bands.length) { c.bands = P.starterBands(); if (c.gains.some(Boolean)) { const pts = P.BANDS[c.n].map((f, i) => [f, c.gains[i]]); c.bands.forEach((b) => { b.g = Math.round(P.curveAt(pts, b.f) * 10) / 10; }); } } } } else { if (c.n !== v) { c.gains = P.resample(c.gains, c.n, v); c.n = v; } c.mode = 'graphic'; } sel = 0; touched(); drawBands(); };
    const presets = h('button', { class: 'preset', onclick: (ev) => presetMenu(P.at(ev)) }, h('small', {}, 'Preset'), h('b', {}, e.preset), icon('down', 16));
    P.add(el, h('header', { class: 'top' }, h('h1', {}, 'Sound'), power),
      direct && h('p', { class: 'warn' }, S.compat ? 'Direct playback is on (Settings, Playback), so sound effects are bypassed.' : `This song plays through ${P.SOURCES[t.src]}'s own player, which doesn't allow sound effects. They work on your own songs, Audius and Internet Archive.`),
      h('div', { class: 'card eqcard' }, h('div', { class: 'eqhead' }, presets, h('button', { class: 'btn small', 'aria-pressed': 'false', onpointerdown: () => compare(true), onpointerup: () => compare(false), onpointerleave: () => compare(false), onkeydown: (k) => { if (k.key === ' ' && !k.repeat) compare(true); }, onkeyup: () => compare(false), oncontextmenu: (k) => k.preventDefault() }, 'Hold to compare')), cv, P.seg([[5, '5'], [10, '10'], [15, '15'], [31, '31'], ['para', 'Points']], e.mode === 'para' ? 'para' : e.n, setMode, 'Number of bands'), bandBox,
        h('div', { class: 'eqfoot' }, h('button', { class: 'btn small', onclick: () => { P.usePreset('Flat'); if (P.eq().mode === 'para') P.eq().bands = []; P.redraw(); } }, icon('undo', 16), 'Reset'), h('button', { class: 'btn small', onclick: savePreset }, 'Save preset'), h('span', { class: 'gap' }), h('span', { class: 'hint' }, 'Headroom ', h('b', { class: 'pre' })))),
      t && P.group('', P.row('Only for this song', P.toggle_(own, 'Use this equaliser only for the current song', (v) => { if (v) t.eq = P.clone(S.eq); else delete t.eq; if (v) P.keep([t]); P.saveTrack(t); P.applySound(); P.redraw(); }), own ? `"${t.title}" remembers its own equaliser` : `Give "${t.title}" its own equaliser`)));
    /* one-tap scenes */
    el.append(h('h3', { class: 'lead' }, 'Scenes'), h('div', { class: 'scenes' }, Object.entries(P.SCENES).map(([k, s]) => h('button', { 'aria-pressed': String(S.scene === k), onclick: () => { S.scene = k; S.fx = { ...P.clone(P.FX), preamp: S.fx.preamp, autoPreamp: S.fx.autoPreamp, limiter: S.fx.limiter, ...s.fx }; S.play = { ...P.PLAY, ...s.play }; S.fxOn = true; P.save(); P.applySound(); P.applyPlay(); P.redraw(); } }, h('b', {}, k), h('small', {}, s.note)))));
    const fx = S.fx, ch = () => { S.scene = ''; $$('.scenes [aria-pressed=true]', el).forEach((b) => b.setAttribute('aria-pressed', 'false')); curve = null; P.applySound(); P.save(); kick(); info(); };
    const sl = (k, label, min, max, step, fmt, reset) => P.slider({ min, max, step, value: fx[k], label, fmt, reset, oninput: (v) => { fx[k] = v; ch(); } }), sw = (k, label, note) => P.row(label, P.toggle_(fx[k], label, (v) => { fx[k] = v; ch(); }), note);
    const pc = (v) => (v ? Math.round(v) + '%' : 'Off'), dB = (v) => P.signed(v) + ' dB', fold = (id, title, ...kids) => { const d = h('details', { class: 'group fold' }, h('summary', {}, h('h3', {}, title), icon('down', 16)), h('div', { class: 'card' }, kids)); d.open = !!open[id]; d.addEventListener('toggle', () => { open[id] = d.open; }); return d; };
    const pl = S.play, playCh = () => { S.scene = ''; P.applyPlay(); P.save(); };
    el.append(h('div', { class: 'folds' }, 
      fold('tone', 'Tone', sl('bass', 'Bass', -12, 12, 0.5, dB, 0), sl('bassFreq', 'Bass reaches up to', 40, 250, 5, (v) => v + ' Hz', 90), sl('treble', 'Treble', -12, 12, 0.5, dB, 0), sl('trebleFreq', 'Treble starts at', 2000, 14000, 250, (v) => P.hz(v) + 'Hz', 8000), sl('warmth', 'Warmth (tube-style)', 0, 100, 1, pc, 0)),
      fold('space', 'Space', sl('width', 'Stereo width', 0, 200, 5, (v) => v + '%', 100), sl('balance', 'Balance', -100, 100, 5, (v) => (v ? Math.abs(v) + '% ' + (v < 0 ? 'left' : 'right') : 'Centre'), 0), sl('crossfeed', 'Headphone blend', 0, 100, 5, pc, 0), sw('mono', 'Mono', 'Same sound in both ears'), h('div', { class: 'setcol' }, h('b', {}, 'Room'), P.seg(P.ROOMS.map((r) => [r, r]), fx.room, (v) => { fx.room = v; ch(); }, 'Room')), sl('reverb', 'Reverb', 0, 100, 1, pc, 0), sl('orbit', 'Circle around you', 0, 100, 5, pc, 0), sl('orbitSpeed', 'Time per circle', 2, 30, 1, (v) => v + ' s', 8)),
      fold('vol', 'Loudness', sl('comp', 'Even out loud and quiet', 0, 100, 5, pc, 0), sw('limiter', 'Limiter', 'Stops crackling on loud peaks'), sw('autoPreamp', 'Automatic headroom', 'Turns down just enough for your EQ boosts'), sl('preamp', 'Extra preamp', -15, 15, 0.5, dB, 0), P.row('Same loudness for every song', P.toggle_(S.level, 'Same loudness for every song', (v) => { S.level = v; P.save(); P.applyLevel(); }), 'Measured on your device the first time a song plays')),
      fold('speed', 'Speed and blending', P.slider({ min: 0.5, max: 2, step: 0.01, value: pl.rate, label: 'Speed', reset: 1, fmt: (v) => v.toFixed(2) + '×', oninput: (v) => { pl.rate = v; playCh(); } }), P.row('Keep the pitch', P.toggle_(pl.keepPitch, 'Keep the pitch', (v) => { pl.keepPitch = v; playCh(); }), 'Off makes slow songs deeper and fast songs higher'), P.slider({ min: 0, max: 12, step: 0.5, value: S.crossfade, label: 'Blend songs together', reset: 0, fmt: (v) => (v ? v + ' s' : 'Off, no gap'), oninput: (v) => { S.crossfade = v; P.save(); } }))));
    drawBands(); drawing(); const mine = el; P.enter = () => { if (el === mine) { cancelAnimationFrame(raf); raf = 0; el = null; } }; requestAnimationFrame(() => { info(); kick(); }); return el;
  };
  const compare = (on) => { E.apply(on ? { ...P.sound(), eq: { ...P.eq(), on: false }, fxOn: false } : P.sound()); el && el.classList.toggle('comparing', on); };

  function drawBands() {
    const e = P.eq(), g = e.mode === 'graphic'; bandBox.className = 'bands ' + (g ? 'n' + e.n : 'para'); bandBox.replaceChildren(); kick();
    if (g) {
      P.BANDS[e.n].forEach((f, i) => {
        const val = h('output'), knob = h('i'), s = h('div', { class: 'vs', role: 'slider', tabindex: 0, 'aria-orientation': 'vertical', 'aria-label': P.hz(f) + ' hertz', 'aria-valuemin': -R, 'aria-valuemax': R }, knob), b = h('div', { class: 'band' }, val, s, h('small', {}, P.hz(f)));
        const set = (v, quiet) => { v = Math.round(P.clamp(v, -R, R) * 2) / 2; if (Math.abs(v) < 0.4) v = 0; P.eq().gains[i] = v; show(); if (!quiet) touched(); }, show = () => { const v = P.eq().gains[i]; val.textContent = v ? P.signed(v, v % 1 ? 1 : 0) : '0'; s.style.setProperty('--v', (v + R) / (2 * R)); s.setAttribute('aria-valuenow', v); s.setAttribute('aria-valuetext', P.signed(v) + ' decibels'); b.classList.toggle('zero', !v); };
        b.show = show; show(); let tap = 0;
        s.addEventListener('pointerdown', (ev) => { if (ev.button) return; ev.preventDefault(); s.focus({ preventScroll: true }); s.setPointerCapture(ev.pointerId); const y0 = ev.clientY, v0 = P.eq().gains[i], H = s.clientHeight - 20, now = Date.now(); if (now - tap < 300) { set(0); tap = 0; return; } tap = now; s.classList.add('hold'); const mv = (m) => { if (Math.abs(m.clientY - y0) > 2) set(v0 + ((y0 - m.clientY) / H) * 2 * R); }, up = () => { s.removeEventListener('pointermove', mv); s.classList.remove('hold'); }; s.addEventListener('pointermove', mv); s.addEventListener('pointerup', up, { once: true }); s.addEventListener('pointercancel', up, { once: true }); });
        s.addEventListener('keydown', (k) => { const d = { ArrowUp: 0.5, ArrowRight: 0.5, ArrowDown: -0.5, ArrowLeft: -0.5, PageUp: 3, PageDown: -3 }[k.key]; if (d) { k.preventDefault(); k.stopPropagation(); set(P.eq().gains[i] + d); } else if (k.key === 'Home' || k.key === '0') { k.preventDefault(); set(0); } }); bandBox.append(b);
      });
    } else {
      sel = P.clamp(sel, 0, Math.max(0, e.bands.length - 1)); const b = e.bands[sel];
      P.add(bandBox, h('div', { class: 'chips' }, e.bands.map((x, i) => h('button', { 'aria-pressed': String(i === sel), onclick: () => { sel = i; drawBands(); } }, P.hz(x.f))), e.bands.length < 31 && h('button', { 'aria-label': 'Add band', onclick: () => { addBand(1000, 0); } }, '+ Add')));
      if (b) P.add(bandBox, h('div', { class: 'chips shapes' }, TYPES.map(([v, l]) => h('button', { 'aria-pressed': String(b.type === v), onclick: () => { b.type = v; touched(); drawBands(); } }, l))),
        P.slider({ min: 0, max: 1000, step: 1, value: Math.round((Math.log(b.f / 20) / Math.log(1000)) * 1000), label: 'Frequency', fmt: (v) => P.hz(20 * Math.pow(1000, v / 1000)) + 'Hz', oninput: (v) => { b.f = Math.round(20 * Math.pow(1000, v / 1000)); const c = $('.bands .chips [aria-pressed=true]', el); if (c) c.textContent = P.hz(b.f); touched(); } }),
        !/pass|notch/.test(b.type) && P.slider({ min: -R, max: R, step: 0.1, value: b.g, label: 'Gain', reset: 0, fmt: (v) => P.signed(v) + ' dB', oninput: (v) => { b.g = v; touched(); } }),
        !/shelf/.test(b.type) && P.slider({ min: 0, max: 100, step: 1, value: Math.round((Math.log(b.q / 0.1) / Math.log(120)) * 100), label: 'Sharpness (Q)', fmt: (v) => (0.1 * Math.pow(120, v / 100)).toFixed(2), oninput: (v) => { b.q = 0.1 * Math.pow(120, v / 100); touched(); } }), h('button', { class: 'btn small quiet', onclick: () => { e.bands.splice(sel, 1); touched(); drawBands(); } }, 'Remove this band')); else bandBox.append(h('p', { class: 'hint' }, 'Double-tap the curve to add a band.'));
    }
  }
  const addBand = (f, g) => { const e = P.eq(); if (e.bands.length >= 31) return; e.bands.push({ type: 'peaking', f: Math.round(f), g: Math.round(g * 10) / 10, q: 1 }); sel = e.bands.length - 1; touched(); drawBands(); };

  /* draw on the curve: paint across the bands, or grab the dots in parametric mode */
  function drawing() {
    let tap = 0;
    cv.addEventListener('pointerdown', (ev) => {
      if (ev.button) return; const e = P.eq(), r = cv.getBoundingClientRect(), pos = (m) => [m.clientX - r.left, m.clientY - r.top], [x, y] = pos(ev), W = r.width, H = r.height, now = Date.now(); cv.setPointerCapture(ev.pointerId); let mv;
      if (e.mode === 'graphic') { const fs = P.BANDS[e.n]; let li = -1, lg = 0; mv = (m) => { const [a, b] = pos(m), f = F(a, W); let i = 0; fs.forEach((q, k) => { if (Math.abs(Math.log(q / f)) < Math.abs(Math.log(fs[i] / f))) i = k; }); const g = Math.round(G(b, H) * 2) / 2; if (li < 0) { li = i; lg = g; } const st = Math.sign(i - li) || 1; for (let k = li; k !== i + st; k += st) { e.gains[k] = i === li ? g : Math.round(P.lerp(lg, g, (k - li) / (i - li)) * 2) / 2; bandBox.children[k] && bandBox.children[k].show(); } li = i; lg = g; touched(); }; mv(ev); }
      else {
        let bi = -1, bd = 34; e.bands.forEach((b, i) => { const d = Math.hypot(X(b.f, W) - x, Y(/pass|notch/.test(b.type) ? 0 : b.g, H) - y); if (d < bd) { bd = d; bi = i; } });
        if (bi < 0) { if (now - tap < 350) { addBand(F(x, W), G(y, H)); tap = 0; } else tap = now; return; } if (sel !== bi) { sel = bi; drawBands(); } const b = e.bands[bi];
        mv = (m) => { const [a, c] = pos(m); b.f = Math.round(F(a, W)); if (!/pass|notch/.test(b.type)) b.g = Math.round(G(c, H) * 10) / 10; touched(); };
      }
      const up = () => { cv.removeEventListener('pointermove', mv); if (P.eq().mode === 'para') drawBands(); }; cv.addEventListener('pointermove', mv); cv.addEventListener('pointerup', up, { once: true }); cv.addEventListener('pointercancel', up, { once: true });
    });
    cv.addEventListener('wheel', (w) => { const e = P.eq(), b = e.mode === 'para' && e.bands[sel]; if (!b) return; w.preventDefault(); b.q = P.clamp(b.q * (w.deltaY > 0 ? 0.92 : 1.08), 0.1, 12); touched(); drawBands(); }, { passive: false });
  }
  const spec = new Uint8Array(2048); let shown = null;
  const frame = () => {
    raf = 0; if (!el || !cv.isConnected || document.hidden || (P.np.open && P.np.p > 0.98)) return; const [x, W, H] = P.fit(cv), e = P.eq(), rgb = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb'); if (!W) return; let busy = false;
    x.font = '500 11px Inter,system-ui'; x.textAlign = 'center'; for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) { x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(X(f, W), 8, 1, H - 26); x.fillStyle = 'rgba(255,255,255,.55)'; x.fillText(P.hz(f), X(f, W), H - 5); }
    for (const g of [-12, -6, 0, 6, 12]) { x.fillStyle = g ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.16)'; x.fillRect(12, Y(g, H), W - 24, 1); }
    if (E.meter && Q.playing && !P.embed.t && P.motion() !== 'off') { E.meter.getByteFrequencyData(spec); const bin = E.ctx.sampleRate / E.meter.fftSize; x.fillStyle = 'rgba(255,255,255,.09)'; x.beginPath(); x.moveTo(12, H - 18); for (let i = 0; i <= 120; i++) { const f = 20 * Math.pow(1000, i / 120), k = Math.min(2046, f / bin), a = Math.floor(k), v = P.lerp(spec[a], spec[a + 1], k - a) / 255; x.lineTo(X(f, W), H - 18 - Math.pow(v, 1.5) * (H - 40)); } x.lineTo(W - 12, H - 18); x.fill(); busy = true; }
    curve = curve || P.response(P.sound(), freqs); if (!shown || P.motion() === 'off') shown = Float32Array.from(curve); else for (let i = 0; i < shown.length; i++) { const d = curve[i] - shown[i]; if (Math.abs(d) > 0.02) busy = true; shown[i] += d * 0.28; } // the line glides to its new shape
    const path = () => { x.beginPath(); freqs.forEach((f, i) => x.lineTo(X(f, W), P.clamp(Y(shown[i], H), 2, H - 18))); }; path(); x.lineTo(W - 12, Y(0, H)); x.lineTo(12, Y(0, H)); x.fillStyle = `rgba(${rgb},.16)`; x.fill(); path(); x.strokeStyle = e.on || P.S.fxOn ? P.accent : 'rgba(255,255,255,.3)'; x.lineWidth = 2.5; x.lineJoin = 'round'; x.stroke();
    if (e.mode === 'para') e.bands.forEach((b, i) => { const a = X(b.f, W), c = Y(/pass|notch/.test(b.type) ? 0 : b.g, H); x.beginPath(); x.arc(a, c, i === sel ? 11 : 8, 0, 7); x.fillStyle = i === sel ? '#fff' : P.accent; x.fill(); x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.45)'; x.stroke(); });
    if (busy) kick();
  };
  const kick = () => { if (!raf && el) raf = requestAnimationFrame(frame); };
  P.on('state look', kick); addEventListener('resize', kick); document.addEventListener('visibilitychange', kick); let lastEq = null; P.on('track', () => { const t = Q.track(), k = t && t.id; if (el && k !== lastEq) P.redraw(); lastEq = k; });

  /* ---------- presets ---------- */
  const savePreset = async () => { const n = await P.prompt('Save preset', P.eq().preset === 'Custom' ? '' : P.eq().preset, { place: 'Name' }); if (!n) return; if (P.PRESETS[n]) return P.toast('That name is used by a built-in preset'); const { mode, n: k, gains, bands } = P.eq(); P.S.userPresets[n] = P.checkEq({ mode, n: k, gains, bands, preset: n }); P.eq().preset = n; P.save(); commit(); P.redraw(); P.toast('Preset saved'); };
  const mini = (name) => { const u = P.S.userPresets[name], g = u && u.mode === 'graphic' ? P.resample(u.gains, u.n, 10) : P.PRESETS[name] || Array.from(P.response({ eq: { ...u, on: true }, fx: P.FX, fxOn: false }, P.BANDS[10])); return P.h('span', { class: 'spark' }, g.map((v) => h('i', { style: { height: 2 + Math.abs(v) * 1.1 + 'px', transform: `translateY(${-v * 0.55}px)` } }))); };
  const presetMenu = () => {
    const pick = (n) => { P.usePreset(n); s.close(); P.redraw(); }, item = (n) => h('button', { class: P.eq().preset === n ? 'on' : '', onclick: () => pick(n) }, mini(n), h('span', {}, n)), own = Object.keys(P.S.userPresets);
    const s = P.sheet('Presets', h('div', { class: 'presets' }, own.length > 0 && h('h3', {}, 'Yours'), own.map((n) => h('div', { class: 'own' }, item(n), h('button', { class: 'round', 'aria-label': 'Export ' + n, onclick: () => P.download(new Blob([JSON.stringify({ app: 'pissicato', kind: 'eq', name: n, eq: P.S.userPresets[n] }, null, 1)]), P.safeName(n) + '.eq.json') }, icon('save', 18)), h('button', { class: 'round', 'aria-label': 'Delete ' + n, onclick: (e) => { delete P.S.userPresets[n]; P.save(); e.currentTarget.parentNode.remove(); } }, icon('trash', 18)))), own.length > 0 && h('h3', {}, 'Built in'), h('div', { class: 'pgrid' }, Object.keys(P.PRESETS).map(item)), h('button', { class: 'btn wide', onclick: () => P.pickFile('.json,.txt,application/json,text/plain', false, async ([f]) => { try { await P.importPreset(f); s.close(); P.redraw(); } catch (e) { P.toast(e.message); } }) }, icon('folder', 18), 'Import a preset'), h('p', { class: 'hint' }, 'Opens Pissicato presets and headphone corrections in the "ParametricEQ.txt" format that AutoEq uses.')), { cls: 'tall' });
  };
  P.importPreset = async (f) => {
    const txt = await f.text(); let eq, name = f.name.replace(/(\.eq)?\.(json|txt)$/i, '').slice(0, 60);
    const apo = P.parseApo(txt); if (apo) eq = P.checkEq({ mode: 'para', bands: apo.bands }); else { let d; try { d = JSON.parse(txt); } catch (e) { /* below */ } if (!d || d.kind !== 'eq' || !d.eq) throw new Error("That file isn't an equaliser preset"); eq = P.checkEq(d.eq); name = String(d.name || name).slice(0, 60); }
    if (P.PRESETS[name] || ['__proto__', 'constructor'].includes(name)) name = 'My ' + name; eq.preset = name; P.S.userPresets[name] = eq; P.save(); P.usePreset(name); P.toast(`Using "${name}"`);
  };
})(window.Pz = window.Pz || {});
