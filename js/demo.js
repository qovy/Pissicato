/* Three little original pieces made of plucked strings, generated on the spot
   (Karplus-Strong synthesis), so there is something to hear before you add music. */
(function (P) {
  'use strict';
  const SR = 32000, hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const PIECES = [
    { title: 'Pluck and Answer', bpm: 104, bars: 20, root: 57, seed: 11, chords: [[0, 3, 7, 10], [-4, 0, 3, 7], [3, 7, 10, 14], [-2, 2, 5, 9]], pat: [0, 2, 1, 3, 2, 4, 3, 1], beat: 1, damp: 0.994 },
    { title: 'Rain on Gut Strings', bpm: 76, bars: 14, root: 62, seed: 29, chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 5]], pat: [0, 1, 2, 3, 4, 3, 2, 1], beat: 0, damp: 0.9985 },
    { title: 'Midnight Quartet', bpm: 122, bars: 24, root: 52, seed: 53, chords: [[0, 3, 7, 14], [5, 8, 12, 15], [-2, 2, 5, 9], [-4, 0, 3, 7]], pat: [0, 3, 1, 4, 2, 3, 1, 2], beat: 2, damp: 0.996 },
  ];
  function render(p) {
    let seed = p.seed; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const step = 30 / p.bpm, n = Math.floor((p.bars * 8 * step + 3) * SR), L = new Float32Array(n), R = new Float32Array(n);
    const pluck = (t, midi, vol, pan, damp) => {
      const N = Math.round(SR / hz(midi)), line = new Float32Array(N), a = Math.floor(t * SR), len = Math.min(n - a, SR * 3); let prev = 0;
      for (let i = 0; i < N; i++) { prev = 0.55 * prev + 0.45 * (rnd() * 2 - 1); line[i] = prev; }
      const gl = vol * Math.cos(pan * Math.PI / 2), gr = vol * Math.sin(pan * Math.PI / 2);
      for (let i = 0; i < len; i++) {
        const k = i % N, v = line[k]; line[k] = damp * 0.5 * (v + line[(k + 1) % N]);
        const e = Math.min(1, (len - i) / 800); L[a + i] += v * gl * e; R[a + i] += v * gr * e;
      }
    };
    const hit = (t, kick) => {
      const a = Math.floor(t * SR), len = Math.floor(SR * (kick ? 0.28 : 0.05)); let ph = 0;
      for (let i = 0; i < len && a + i < n; i++) {
        const x = i / len; let v;
        if (kick) { ph += (2 * Math.PI * (45 + 90 * Math.exp(-x * 14))) / SR; v = Math.sin(ph) * Math.exp(-x * 5) * 0.42 * Math.min(1, (len - i) / 200); }
        else v = (rnd() * 2 - 1) * Math.exp(-x * 7) * 0.05;
        L[a + i] += v; R[a + i] += v;
      }
    };
    for (let bar = 0; bar < p.bars; bar++) {
      const ch = p.chords[bar % 4], t0 = bar * 8 * step, full = bar >= 4 && bar < p.bars - 2;
      for (let i = 0; i < 8; i++) {
        const t = t0 + i * step + rnd() * 0.008, k = p.pat[(i + (bar % 8 > 3 ? 3 : 0)) % 8], note = p.root + 12 + (k > 3 ? ch[0] + 12 : ch[k]);
        pluck(t, note, 0.42 + (i % 4 ? 0 : 0.12), 0.3 + 0.4 * (k / 4), p.damp);
        if (full && rnd() > 0.62) pluck(t + step / 2, note + 12, 0.2, 0.8, p.damp);
        if (full && p.beat && i % 2 === 1) hit(t0 + i * step, false);
        if (full && ((p.beat === 1 && i % 4 === 0) || (p.beat === 2 && i % 2 === 0))) hit(t0 + i * step, true);
      }
      if (bar > 1) { pluck(t0, p.root - 12 + ch[0], 0.6, 0.5, 0.998); if (p.beat) pluck(t0 + 5 * step, p.root - 12 + ch[2] - 12, 0.45, 0.5, 0.998); }
    }
    let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    const buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf), str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
    v.setUint32(24, SR, true); v.setUint32(28, SR * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
    const k = 28000 / peak; for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, L[i] * k, true); v.setInt16(46 + i * 4, R[i] * k, true); }
    return new Blob([buf], { type: 'audio/wav' });
  }
  P.demoFiles = async (tick) => {
    const out = [];
    for (const [i, p] of PIECES.entries()) {
      tick && tick(i, PIECES.length); await new Promise((r) => setTimeout(r, 30));
      out.push({ file: new File([render(p)], p.title + '.wav', { type: 'audio/wav', lastModified: 1 }), tags: { title: p.title, artist: 'Pissicato', album: 'Demo Strings', track: i + 1, genre: 'Demo' } });
    }
    return out;
  };
})(window.Pz = window.Pz || {});
