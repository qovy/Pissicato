/* The sound engine (Web Audio).
   two players -> level -> fade -> [preamp, tone, EQ, warmth, stereo, orbit,
   reverb, compressor, limiter] -> meter -> volume -> speakers
   Stages that do nothing are unplugged, which saves battery. */
(function (P) {
  'use strict';
  const SILENCE = 'data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
  const ROOMS = { Studio: [0.5, 0.004, 0.75], Plate: [1.6, 0.002, 0.95], Room: [0.9, 0.012, 0.5], Hall: [2.6, 0.025, 0.55], Cathedral: [5.5, 0.045, 0.4] };
  P.ROOMS = Object.keys(ROOMS);
  const db = (v) => Math.pow(10, v / 20);

  /* ---------- the effect chain; also used by the tests with an offline context ---------- */
  P.buildChain = (ctx) => {
    const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const bi = (type) => { const n = ctx.createBiquadFilter(); n.type = type; return n; };
    const input = g(), out = g(), pre = g();
    input.channelCount = 2; input.channelCountMode = 'explicit';
    const bass = bi('lowshelf'), treble = bi('highshelf'), eq = Array.from({ length: 31 }, () => bi('peaking'));
    const warm = ctx.createWaveShaper(); warm.oversample = '2x';

    // stereo matrix: width, mono, balance + headphone crossfeed
    const st = { in: g(), out: g(), split: ctx.createChannelSplitter(2), merge: ctx.createChannelMerger(2), ll: g(), rr: g(), lr: g(0), rl: g(0), xl: g(0), xr: g(0) };
    st.in.connect(st.split);
    for (const [from, node, to] of [[0, st.ll, 0], [1, st.rr, 1], [0, st.lr, 1], [1, st.rl, 0]]) { st.split.connect(node, from); node.connect(st.merge, 0, to); }
    for (const [from, node, to] of [[0, st.xl, 1], [1, st.xr, 0]]) {
      const lp = bi('lowpass'), d = ctx.createDelay(0.01); lp.frequency.value = 700; lp.Q.value = -3; d.delayTime.value = 0.0003;
      st.split.connect(lp, from); lp.connect(d); d.connect(node); node.connect(st.merge, 0, to);
    }
    st.merge.connect(st.out);

    const pan = ctx.createStereoPanner(), lfo = ctx.createOscillator(), lfoAmt = g(0);
    lfo.connect(lfoAmt); lfoAmt.connect(pan.pan); lfo.start();

    const rv = { in: g(), out: g(), dry: g(), wet: g(0), conv: ctx.createConvolver(), room: null };
    rv.in.connect(rv.dry); rv.dry.connect(rv.out); rv.in.connect(rv.conv); rv.conv.connect(rv.wet); rv.wet.connect(rv.out);

    const comp = ctx.createDynamicsCompressor(); comp.attack.value = 0.006; comp.release.value = 0.25; comp.knee.value = 24;
    const lc = ctx.createDynamicsCompressor(); lc.threshold.value = -1.5; lc.knee.value = 0; lc.ratio.value = 20; lc.attack.value = 0.001; lc.release.value = 0.12;
    const lim = { in: lc, out: g(db(-1.5 * 0.95 * 0.6)) }; lc.connect(lim.out); // browsers add make-up gain by themselves; take it back out

    let wired = '';
    const set = (param, v, now) => { if (now) param.value = v; else param.setTargetAtTime(v, ctx.currentTime, 0.025); };

    function impulse(name) {
      const [secs, delay, bright] = ROOMS[name] || ROOMS.Hall, sr = ctx.sampleRate;
      const n = Math.floor(sr * (secs + delay)), buf = ctx.createBuffer(2, n, sr), d0 = Math.floor(delay * sr);
      let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;
      for (let c = 0; c < 2; c++) {
        const x = buf.getChannelData(c); let lp = 0;
        for (let i = d0; i < n; i++) {
          const t = (i - d0) / (n - d0), a = bright * (1 - 0.75 * t); // tail gets darker
          lp += (rnd() - lp) * a;
          x[i] = lp * Math.pow(10, -3 * t) * Math.min(1, (i - d0) / (0.003 * sr));
        }
      }
      return buf;
    }

    function apply(snd, now) {
      const { eq: e, fx: f, fxOn } = snd, stages = [], bands = P.eqBands(e);
      const flat = !e.on && !fxOn;
      set(pre.gain, flat ? 1 : db(P.preamp(snd)), now); stages.push(pre);
      if (fxOn && f.bass) { set(bass.frequency, f.bassFreq, now); set(bass.gain, f.bass, now); stages.push(bass); }
      if (fxOn && f.treble) { set(treble.frequency, f.trebleFreq, now); set(treble.gain, f.treble, now); stages.push(treble); }
      if (e.on) bands.forEach((b, i) => {
        const n = eq[i]; if (n.type !== b.type) n.type = b.type;
        set(n.frequency, Math.min(b.f, ctx.sampleRate / 2 - 100), now); set(n.gain, b.g, now);
        set(n.Q, b.type === 'lowpass' || b.type === 'highpass' ? 20 * Math.log10(b.q) : b.q, now); stages.push(n);
      });
      if (fxOn && f.warmth) {
        if (warm.amount !== f.warmth) {
          const k = 0.4 + f.warmth / 28, c = new Float32Array(2049);
          for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1; c[i] = (Math.tanh(k * x + 0.12 * x * x) / Math.tanh(k)) * (1 - f.warmth / 400); }
          warm.curve = c; warm.amount = f.warmth;
        }
        stages.push(warm);
      }
      if (fxOn && (f.width !== 100 || f.mono || f.balance || f.crossfeed)) {
        const w = f.mono ? 0 : f.width / 100, a = (1 + w) / 2, b = (1 - w) / 2, L = Math.min(1, 1 - f.balance / 100), R = Math.min(1, 1 + f.balance / 100);
        const x = f.crossfeed / 100 * 0.6, t = 1 / (1 + x * 0.5);
        set(st.ll.gain, a * L * t, now); set(st.rl.gain, b * L * t, now); set(st.rr.gain, a * R * t, now); set(st.lr.gain, b * R * t, now);
        set(st.xl.gain, x * R * t, now); set(st.xr.gain, x * L * t, now); stages.push(st);
      }
      if (fxOn && f.orbit) { set(lfoAmt.gain, f.orbit / 100, now); set(lfo.frequency, 1 / f.orbitSpeed, now); stages.push(pan); }
      if (fxOn && f.reverb) {
        if (rv.room !== f.room) { rv.conv.buffer = impulse(f.room); rv.room = f.room; }
        set(rv.wet.gain, f.reverb / 100 * 1.6, now); set(rv.dry.gain, 1 - f.reverb / 220, now); stages.push(rv);
      }
      if (fxOn && f.comp) { set(comp.threshold, -10 - f.comp * 0.28, now); set(comp.ratio, 1.5 + f.comp / 16, now); stages.push(comp); }
      if (f.limiter) stages.push(lim);

      const key = stages.map((s) => (eq.includes(s) ? 'e' : [pre, bass, treble, warm, st, pan, rv, comp, lim].indexOf(s))).join();
      if (key === wired) return;
      wired = key;
      const I = (s) => s.in || s, O = (s) => s.out || s;
      for (const s of [input, pre, bass, treble, ...eq, warm, st, pan, rv, comp, lim]) O(s).disconnect();
      let last = input;
      for (const s of stages) { O(last).connect(I(s)); last = s; }
      O(last).connect(out);
    }
    return { input, out, apply };
  };

  P.eqBands = (e) => (e.mode === 'para' ? e.bands : P.BANDS[e.n].map((f, i) => ({ type: 'peaking', f, g: e.gains[i], q: P.BAND_Q[e.n] })));

  /* Real response of the EQ (dB) at the given frequencies, using the browser's own filters */
  let calc = null;
  P.response = (snd, freqs, withTone = true) => {
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    calc = calc || new Off(1, 1, 48000);
    calc.pzFilter = calc.pzFilter || calc.createBiquadFilter();
    const n = calc.pzFilter, F = Float32Array.from(freqs), mag = new Float32Array(F.length), ph = new Float32Array(F.length), sum = new Float32Array(F.length);
    const list = snd.eq.on ? P.eqBands(snd.eq).filter((b) => b.g || /pass|notch/.test(b.type)) : [];
    if (withTone && snd.fxOn) list.push({ type: 'lowshelf', f: snd.fx.bassFreq, g: snd.fx.bass, q: 1 }, { type: 'highshelf', f: snd.fx.trebleFreq, g: snd.fx.treble, q: 1 });
    for (const b of list) {
      n.type = b.type; n.frequency.value = b.f; n.gain.value = b.g; n.Q.value = /pass/.test(b.type) ? 20 * Math.log10(b.q) : b.q;
      n.getFrequencyResponse(F, mag, ph);
      for (let i = 0; i < F.length; i++) sum[i] += 20 * Math.log10(Math.max(1e-5, mag[i]));
    }
    return sum;
  };
  const PROBE = Array.from({ length: 160 }, (_, i) => 20 * Math.pow(1000, i / 159));
  P.preamp = (snd) => (snd.fx.autoPreamp ? -Math.max(0, ...P.response(snd, PROBE)) : 0) + snd.fx.preamp;

  /* ---------- the live player ---------- */
  const E = (P.engine = { ctx: null, meter: null, decks: [], cur: 0, compat: false, sound: null, rate: 1, keepPitch: true });
  let chain, master, fadeTimer = 0;

  E.init = (compat) => {
    E.decks.forEach((d) => { d.a.pause(); d.a.removeAttribute('src'); d.a.load(); d.dead = true; });
    if (E.ctx) { E.ctx.close().catch(() => {}); E.ctx = null; E.meter = null; }
    E.compat = compat; E.cur = 0;
    if (navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch (e) { /* older iOS */ }
    if (!compat) {
      const AC = window.AudioContext || window.webkitAudioContext;
      E.ctx = new AC({ latencyHint: 'playback' });
      chain = P.buildChain(E.ctx);
      E.meter = E.ctx.createAnalyser(); E.meter.fftSize = 4096; E.meter.smoothingTimeConstant = 0.78;
      master = E.ctx.createGain();
      chain.out.connect(E.meter); E.meter.connect(master); master.connect(E.ctx.destination);
      if (E.sound) chain.apply(E.sound, true);
    }
    E.decks = (compat ? [0] : [0, 1]).map((i) => {
      const a = new Audio(), d = { a, i, id: null, url: null, gain: 0 };
      a.preload = 'auto';
      if (!compat) {
        d.level = E.ctx.createGain(); d.fade = E.ctx.createGain();
        E.ctx.createMediaElementSource(a).connect(d.level); d.level.connect(d.fade); d.fade.connect(chain.input);
      }
      for (const ev of ['timeupdate', 'ended', 'play', 'pause', 'error', 'waiting', 'playing', 'durationchange'])
        a.addEventListener(ev, () => { if (!d.dead && d.i === E.cur && !d.priming) P.emit('audio:' + ev, d); });
      return d;
    });
    E.volume(P.S ? P.S.volume : 1);
  };
  E.deck = () => E.decks[E.cur];
  E.apply = (snd) => { E.sound = snd; if (chain && E.ctx) chain.apply(snd); };
  E.volume = (v) => { P.spotify.volume(v); if (E.ctx) master.gain.setTargetAtTime(v * v, E.ctx.currentTime, 0.02); else E.decks.forEach((d) => { d.a.volume = v * v; }); };
  E.speed = (rate, keep) => {
    E.rate = rate; E.keepPitch = keep;
    for (const { a } of E.decks) { a.preservesPitch = a.webkitPreservesPitch = a.mozPreservesPitch = keep; a.defaultPlaybackRate = a.playbackRate = rate; }
  };
  /* Phones only let a player start by itself later if it was first touched by a tap */
  E.unlock = () => {
    P.spotify.unlock();
    if (E.ctx && E.ctx.state !== 'running') E.ctx.resume().catch(() => {});
    if (E.unlocked || E.compat) return;
    E.unlocked = true;
    for (const d of E.decks) if (!d.id) {
      d.priming = true; d.a.src = SILENCE;
      const end = () => { if (!d.id) d.a.pause(); d.priming = false; };
      d.a.play().then(end, end);
    }
  };
  E.load = (d, id, blob, gainDb) => {
    const old = d.url;
    d.priming = false; d.id = id; d.url = typeof blob === 'string' ? blob : URL.createObjectURL(blob);
    if (typeof blob === 'string') d.a.crossOrigin = 'anonymous'; else d.a.removeAttribute('crossorigin'); // lets the EQ work on streams
    d.a.src = d.url; E.gain(d, gainDb);
    E.speed(E.rate, E.keepPitch);
    if (old) URL.revokeObjectURL(old);
  };
  E.gain = (d, gainDb) => { if (d.level) d.level.gain.setTargetAtTime(db(gainDb), E.ctx.currentTime, 0.05); };
  E.drop = (d) => { d.a.pause(); d.id = null; if (d.url) { URL.revokeObjectURL(d.url); d.url = null; d.a.removeAttribute('src'); } };
  E.ramp = (d, to, secs, start) => {
    if (!d.fade) return;
    const p = d.fade.gain, t = E.ctx.currentTime, from = start == null ? p.value : start;
    p.cancelScheduledValues(t);
    if (secs <= 0) { p.setValueAtTime(to, t); return; }
    const c = new Float32Array(33); // equal-power shape keeps loudness steady while blending
    for (let i = 0; i < 33; i++) { const x = i / 32; c[i] = to > from ? from + (to - from) * Math.sin(x * Math.PI / 2) : to + (from - to) * Math.cos(x * Math.PI / 2); }
    p.setValueCurveAtTime(c, t, secs);
  };
  E.play = async (fade) => {
    const d = E.deck(); clearTimeout(fadeTimer);
    if (E.ctx && E.ctx.state !== 'running') E.ctx.resume().catch(() => {});
    if (fade) E.ramp(d, 1, 0.22, 0); else E.ramp(d, 1, 0);
    await d.a.play();
  };
  E.pause = (fade) => {
    const d = E.deck(); clearTimeout(fadeTimer);
    E.decks.forEach((o) => { if (o !== d) E.drop(o); });
    if (fade && E.ctx) { E.ramp(d, 0, 0.18); fadeTimer = setTimeout(() => d.a.pause(), 190); } else d.a.pause();
  };

  /* Loudness and waveform of a file, worked out once per song at a low sample rate */
  E.analyse = async (blob) => {
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const buf = await new Off(1, 1, 11025).decodeAudioData(await blob.arrayBuffer());
    const ch = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c)), n = buf.length;
    const N = 240, peaks = new Uint8Array(N), per = n / N; let peak = 0, top = 0; const raw = [];
    for (let i = 0; i < N; i++) {
      let s = 0; const a = Math.floor(i * per), b = Math.floor((i + 1) * per);
      for (let j = a; j < b; j++) for (const c of ch) { const v = Math.abs(c[j]); s += v * v; if (v > peak) peak = v; }
      raw.push(Math.sqrt(s / Math.max(1, (b - a) * ch.length))); top = Math.max(top, raw[i]);
    }
    raw.forEach((v, i) => { peaks[i] = Math.round((v / (top || 1)) * 255); });
    const block = 4410, L = []; // 0.4 s blocks, quiet parts ignored (a simplified LUFS measure)
    for (let a = 0; a + block <= n; a += block) { let s = 0; for (const c of ch) for (let j = a; j < a + block; j++) s += c[j] * c[j]; L.push(s / block); }
    const mean = (x) => x.reduce((p, q) => p + q, 0) / (x.length || 1), lufs = (p) => -0.691 + 10 * Math.log10(p || 1e-12);
    let keep = L.filter((p) => lufs(p) > -70); const gate = mean(keep) / 10; keep = keep.filter((p) => p > gate);
    return { peaks, loud: keep.length ? lufs(mean(keep)) : null, peak };
  };
})(window.Pz = window.Pz || {});
