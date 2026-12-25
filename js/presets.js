/* Default settings, equaliser presets and one-tap "scenes". */
(function (P) {
  'use strict';
  const oct = (n, a, b) => Array.from({ length: n }, (_, i) => a * Math.pow(b / a, i / (n - 1)));
  P.BANDS = {
    5: [60, 230, 910, 3600, 14000],
    10: [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000],
    15: [25, 40, 63, 100, 160, 250, 400, 630, 1000, 1600, 2500, 4000, 6300, 10000, 16000],
    31: [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000],
  };
  P.BAND_Q = { 5: 0.7, 10: 1.41, 15: 2.15, 31: 4.32 };

  // Gains for 31 62 125 250 500 1k 2k 4k 8k 16k
  P.PRESETS = {
    Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    'Bass lift': [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
    'Deep sub': [8, 6, 1, -1, -1, 0, 0, 0, 0.5, 1],
    'Bass cut': [-7, -5, -3, -1, 0, 0, 0, 0, 0, 0],
    'Treble lift': [0, 0, 0, 0, 0, 0.5, 1.5, 3, 4.5, 5],
    'Treble cut': [0, 0, 0, 0, 0, -0.5, -1.5, -3, -5, -6],
    'Smile curve': [5, 4, 2, 0, -2, -2, 0, 2, 4, 5],
    Vocal: [-3, -2, -1, 1, 3, 4, 4, 2.5, 0.5, -1],
    Podcast: [-8, -5, -1, 1, 1.5, 2.5, 4, 3, 0, -3],
    Acoustic: [3, 3, 2, 0.5, 1, 1, 2, 2.5, 2, 1.5],
    Classical: [3, 2.5, 2, 1, -0.5, -0.5, 0, 1.5, 2.5, 3],
    Dance: [5, 6, 3.5, 0, 1, 2, 3, 3, 2.5, 0],
    Electronic: [5, 4, 1, 0, -1.5, 1.5, 0.5, 1, 3.5, 4.5],
    'Hip-hop': [5, 5, 2, 2.5, -0.5, -0.5, 1, 0, 1.5, 2.5],
    Jazz: [3, 2, 1, 2, -1, -1, 0, 1, 2.5, 3],
    'Lo-fi': [2, 3, 3, 2, 0.5, -1, -2.5, -5, -8, -11],
    Metal: [4, 3, 0, -1.5, -2, 0, 2.5, 4, 4, 3],
    Piano: [2, 1.5, 0, 2, 2.5, 1, 2.5, 3.5, 2.5, 2],
    Pop: [-1, 0, 1.5, 3, 3.5, 3, 1.5, 0, -0.5, -1],
    'R&B': [3, 6, 5, 1, -2, -1, 1.5, 2, 2.5, 3],
    Rock: [4, 3, 2, 0.5, -0.5, -0.5, 1, 2, 3, 3.5],
    'Late night': [-4, -2, 0, 1.5, 2, 2, 2, 1, -1, -3],
    'Small speakers': [-6, 3, 5, 3.5, 1, 0, -0.5, -1.5, -2, -2.5],
  };

  P.FX = {
    preamp: 0, autoPreamp: true, bass: 0, bassFreq: 90, treble: 0, trebleFreq: 8000, warmth: 0,
    width: 100, balance: 0, mono: false, crossfeed: 0,
    reverb: 0, room: 'Hall', orbit: 0, orbitSpeed: 8, comp: 0, limiter: true,
  };
  P.PLAY = { rate: 1, keepPitch: true };

  P.SCENES = {
    Original: { note: 'Everything off', fx: {}, play: {} },
    'Slowed + reverb': { note: 'Slower, deeper, roomy', fx: { reverb: 38, room: 'Hall', bass: 3, warmth: 12 }, play: { rate: 0.85, keepPitch: false } },
    Nightcore: { note: 'Faster and higher', fx: { treble: 1.5 }, play: { rate: 1.25, keepPitch: false } },
    'Circling 8D': { note: 'Moves around your head', fx: { orbit: 85, orbitSpeed: 9, reverb: 18, room: 'Studio' }, play: {} },
    'Concert hall': { note: 'Wide with a long tail', fx: { reverb: 30, room: 'Cathedral', width: 130 }, play: {} },
    'Quiet hours': { note: 'Even volume, soft bass', fx: { comp: 65, bass: -3 }, play: {} },
    'Old radio': { note: 'Mono, warm, narrow', fx: { mono: true, warmth: 60, bass: -9, bassFreq: 200, treble: -9, trebleFreq: 4000 }, play: {} },
    'Headphone ease': { note: 'Speaker-like blend', fx: { crossfeed: 55, bass: 1.5 }, play: {} },
  };

  P.DEFAULTS = {
    eq: { on: true, mode: 'graphic', n: 10, gains: Array(10).fill(0), bands: [], preset: 'Flat' },
    fx: P.clone(P.FX), fxOn: true, scene: 'Original', userPresets: {},
    play: P.clone(P.PLAY), volume: 1, crossfade: 0, level: true, compat: false, fadeButtons: true,
    shuffle: false, repeat: 'none', audiusKey: '', youtubeKey: '', spotifyId: '',
    themes: {}, start: 'library', awake: false,
    look: {
      accent: 'art', custom: '#ff7a59', mix: false, custom2: '#ff6fa5', tone: 'graphite', bg: '#101820', backdrop: 'glow', moving: 'auto', ambient: 70, dim: 55, photoBlur: 0, glass: 70,
      font: 'system', radius: 18, text: 100, soft: 68, motion: 'auto', dock: 'float', mini: 'card', miniPrev: false,
      cover: 'square', coverSize: 100, coverMove: 'grow', npBack: 'colour', play: 'white', align: 'left', seek: 'string', visual: 'bars', vis: 85, lyric: 100, thumbs: 'square', tiles: 'big', times: true, dense: false,
    },
    lib: { tab: 'songs', sort: 'title', desc: false },
  };

  /* Read a gain off a curve given as [[freq, gain]...], on a log scale */
  P.curveAt = (pts, f) => {
    if (f <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (f <= pts[i][0]) {
      const t = Math.log(f / pts[i - 1][0]) / Math.log(pts[i][0] / pts[i - 1][0]);
      return P.lerp(pts[i - 1][1], pts[i][1], t);
    }
    return pts[pts.length - 1][1];
  };
  P.resample = (gains, from, to) => {
    const pts = P.BANDS[from].map((f, i) => [f, gains[i]]);
    return P.BANDS[to].map((f) => Math.round(P.curveAt(pts, f) * 10) / 10);
  };
  P.presetEq = (name, n) => {
    const u = P.S && P.S.userPresets[name];
    if (u) return P.clone(u);
    return { mode: 'graphic', n, gains: P.resample(P.PRESETS[name], 10, n), bands: [] };
  };
  P.starterBands = () => oct(5, 60, 10000).map((f, i) => ({ type: i === 0 ? 'lowshelf' : i === 4 ? 'highshelf' : 'peaking', f: Math.round(f), g: 0, q: 1 }));

  /* Headphone corrections exported as "ParametricEQ.txt" (AutoEq / Equalizer APO) */
  P.parseApo = (txt) => {
    const bands = []; let preamp = 0;
    const T = { PK: 'peaking', PEQ: 'peaking', LS: 'lowshelf', LSC: 'lowshelf', HS: 'highshelf', HSC: 'highshelf', LP: 'lowpass', LPQ: 'lowpass', HP: 'highpass', HPQ: 'highpass', NO: 'notch' };
    for (const line of txt.split(/\r?\n/)) {
      const pre = line.match(/^\s*Preamp:\s*([-+\d.]+)/i); if (pre) { preamp = +pre[1]; continue; }
      const m = line.match(/^\s*Filter[^:]*:\s*ON\s+(\w+)\s+Fc\s+([\d.]+)\s*Hz(?:\s+Gain\s+([-+\d.]+)\s*dB)?(?:\s+Q\s+([\d.]+))?/i);
      if (m && T[m[1].toUpperCase()]) bands.push({ type: T[m[1].toUpperCase()], f: P.clamp(+m[2], 10, 22000), g: P.clamp(+(m[3] || 0), -24, 24), q: P.clamp(+(m[4] || 0.71), 0.1, 12) });
    }
    return bands.length ? { bands: bands.slice(0, 31), preamp } : null;
  };
})(window.Pz = window.Pz || {});
