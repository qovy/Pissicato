/* Themes: every look option with its allowed values, the ready-made themes, and
   the short codes people use to share a theme. Anything read from a backup or a
   code goes through checkLook first, so a bad value can't break the page. */
(function (P) {
  'use strict';
  const D = P.DEFAULTS.look;
  P.LOOK = {
    pick: {
      tone: ['graphite', 'midnight', 'pine', 'plum', 'black', 'wine', 'coffee', 'navy', 'slate', 'own'],
      backdrop: ['glow', 'aurora', 'blend', 'stars', 'grid', 'photo', 'plain'], moving: ['auto', 'on', 'off'], font: ['system', 'inter', 'rounded', 'serif', 'mono'],
      dock: ['float', 'bar', 'icons'], mini: ['card', 'pill'], motion: ['auto', 'full', 'calm', 'off'],
      cover: ['square', 'soft', 'sharp', 'circle', 'vinyl'], coverMove: ['grow', 'beat', 'still'], npBack: ['colour', 'cover', 'theme'],
      play: ['white', 'accent', 'ring'], align: ['left', 'centre'], seek: ['string', 'wave', 'line', 'bar', 'dots'], visual: ['bars', 'mirror', 'wave', 'dots', 'glow', 'off'],
      thumbs: ['square', 'round', 'off'], tiles: ['big', 'small'],
    },
    range: { ambient: [0, 100], glass: [0, 100], radius: [0, 28], text: [85, 130], coverSize: [60, 100], lyric: [70, 150], soft: [50, 95], dim: [20, 90], photoBlur: [0, 40], vis: [20, 100] },
    colour: ['custom', 'custom2', 'bg'], flag: ['mix', 'dense', 'times', 'miniPrev'],
  };
  /* These belong to the person, not to a theme, so a theme never changes them */
  const PERSONAL = ['text', 'motion', 'moving', 'dense', 'times', 'soft', 'lyric', 'thumbs', 'tiles', 'miniPrev'];
  const isColour = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  P.checkLook = (x) => {
    const L = P.LOOK, out = P.clone(D); if (!x || typeof x !== 'object') return out;
    for (const k in L.pick) if (L.pick[k].includes(x[k])) out[k] = x[k];
    for (const k in L.range) if (Number.isFinite(x[k])) out[k] = P.clamp(x[k], ...L.range[k]);
    for (const k of L.colour) if (isColour(x[k])) out[k] = x[k];
    for (const k of L.flag) if (typeof x[k] === 'boolean') out[k] = x[k];
    if (['art', 'custom'].includes(x.accent) || (typeof x.accent === 'string' && Object.hasOwn(P.ACCENTS, x.accent))) out.accent = x.accent;
    return out;
  };
  P.checkThemes = (x) => Object.fromEntries(Object.entries(x && typeof x === 'object' && !Array.isArray(x) ? x : {}).filter(([n]) => n.trim() && n !== '__proto__').slice(0, 60).map(([n, l]) => [n.slice(0, 40), style(P.checkLook(l))]));
  const style = (P.lookStyle = (l) => Object.fromEntries(Object.entries(l).filter(([k]) => k in D && !PERSONAL.includes(k))));

  P.ACCENTS = { Blue: '#4b9dff', Sky: '#5cc8ff', Teal: '#45c4b8', Mint: '#7ee2b0', Green: '#62c554', Lime: '#b5e04c', Yellow: '#f5c542', Gold: '#d9ac5f', Orange: '#ff9340', Coral: '#ff7a59', Red: '#ff5c5c', Rose: '#f2879b', Pink: '#ff6fa5', Violet: '#a98bff', Silver: '#c9ccd3', White: '#ffffff' };
  P.TONES = { graphite: '#161618', slate: '#14181d', midnight: '#0c1017', navy: '#0a1228', pine: '#0c1311', plum: '#150f14', wine: '#1b0c11', coffee: '#17110d', black: '#000000' };
  const own = (bg, custom, custom2, more) => ({ tone: 'own', bg, accent: 'custom', custom, custom2: custom2 || custom, mix: !!custom2, ...more });
  P.THEMES = {
    Pissicato: {},
    'Late night': { tone: 'black', accent: 'Silver', backdrop: 'plain', npBack: 'theme', visual: 'wave', play: 'ring', radius: 14 },
    'Northern lights': own('#07131a', '#4fe3b0', '#7a8cff', { backdrop: 'aurora', ambient: 85, visual: 'glow', seek: 'wave', npBack: 'theme' }),
    Sundown: own('#1c0d14', '#ff8a4c', '#ff4f8b', { backdrop: 'blend', ambient: 80, cover: 'soft', play: 'accent', seek: 'bar', radius: 24 }),
    Starfield: own('#070a16', '#9db4ff', null, { backdrop: 'stars', ambient: 90, npBack: 'theme', visual: 'dots', seek: 'line', cover: 'circle', mini: 'pill' }),
    Arcade: own('#0d0820', '#ff4fd8', '#35d6ff', { backdrop: 'grid', ambient: 80, font: 'mono', cover: 'sharp', radius: 3, visual: 'mirror', seek: 'dots', play: 'accent', npBack: 'theme' }),
    'Record shop': { tone: 'coffee', accent: 'Gold', cover: 'vinyl', font: 'serif', backdrop: 'glow', ambient: 45, seek: 'string', visual: 'off', npBack: 'cover', align: 'centre', coverMove: 'still' },
    Terminal: own('#050b07', '#5dff8f', null, { backdrop: 'plain', font: 'mono', cover: 'sharp', radius: 0, glass: 10, play: 'ring', seek: 'dots', visual: 'bars', npBack: 'theme' }),
    Bubble: own('#121331', '#8fb2ff', '#e39bff', { backdrop: 'aurora', ambient: 80, font: 'rounded', cover: 'soft', radius: 28, mini: 'pill', play: 'accent', seek: 'bar', coverMove: 'beat' }),
    Forest: { tone: 'pine', accent: 'Mint', backdrop: 'blend', ambient: 50, custom2: '#c9d36a', mix: true, visual: 'wave', npBack: 'theme' },
    Velvet: { tone: 'wine', accent: 'Rose', backdrop: 'glow', ambient: 90, font: 'serif', cover: 'square', npBack: 'cover', align: 'centre', seek: 'line' },
    'Deep sea': { tone: 'navy', accent: 'Sky', custom2: '#45c4b8', mix: true, backdrop: 'aurora', ambient: 60, visual: 'wave', seek: 'string', dock: 'bar' },
    Lemonade: own('#141307', '#f7e04b', '#7ee26b', { backdrop: 'blend', ambient: 55, font: 'rounded', play: 'accent', cover: 'circle', visual: 'dots', coverMove: 'beat' }),
    'Red room': own('#170506', '#ff4040', null, { backdrop: 'glow', ambient: 100, visual: 'mirror', coverMove: 'beat', npBack: 'cover', dock: 'icons' }),
    Ink: { tone: 'slate', accent: 'White', backdrop: 'plain', font: 'serif', cover: 'sharp', radius: 6, play: 'ring', seek: 'line', visual: 'off', npBack: 'theme', align: 'centre', coverMove: 'still' },
    'Big cover': { tone: 'black', accent: 'art', backdrop: 'glow', npBack: 'cover', coverSize: 100, radius: 20, dock: 'icons', mini: 'pill', play: 'white', seek: 'bar', visual: 'off' },
  };
  /* Put a theme on: its own choices, defaults for the rest, and your personal options kept */
  P.themed = (theme) => { const keep = Object.fromEntries(PERSONAL.map((k) => [k, P.S.look[k]])); return P.checkLook({ ...D, ...style(theme), ...keep }); };

  const HEAD = 'PZ1.';
  P.themeCode = (look) => { const s = style(P.checkLook(look)); for (const k in s) if (s[k] === D[k]) delete s[k]; if (s.backdrop === 'photo') delete s.backdrop; return HEAD + btoa(JSON.stringify(s)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  P.readThemeCode = (txt) => { const m = String(txt).match(/PZ1\.([\w-]{2,4000})/); if (!m) return null; try { const x = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))); return x && typeof x === 'object' && !Array.isArray(x) ? style(P.checkLook(x)) : null; } catch (e) { return null; } };
  const hslHex = (H, s, l) => '#' + [0, 8, 4].map((n) => { const k = (n + H * 12) % 12; return Math.round((l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0'); }).join('');
  P.surpriseTheme = () => { const r = Math.random, one = (k, no = []) => { const l = P.LOOK.pick[k].filter((x) => !no.includes(x)); return l[Math.floor(r() * l.length)]; }, H = r(), s = {}; for (const k of ['cover', 'coverMove', 'npBack', 'play', 'align', 'seek', 'visual', 'dock', 'mini', 'font']) s[k] = one(k); return { ...s, ...own(hslHex(H, 0.45, 0.065), hslHex((H + r() * 0.12) % 1, 0.85, 0.68), hslHex((H + 0.18 + r() * 0.35) % 1, 0.8, 0.66)), backdrop: one('backdrop', ['photo', 'plain']), ambient: 50 + Math.round(r() * 45), radius: Math.round(r() * 28) }; };

  /* Your own background picture. Kept on this device, made smaller so it stays quick */
  let url = '';
  const show = (blob) => { if (url) URL.revokeObjectURL(url); url = blob ? URL.createObjectURL(blob) : ''; document.documentElement.style.setProperty('--photo', url ? `url("${url}")` : 'none'); P.hasPhoto = !!url; };
  P.loadPhoto = async () => { try { show(await P.db.get('kv', 'photo')); } catch (e) { show(null); } };
  P.setPhoto = async (file) => {
    const u = URL.createObjectURL(file);
    try {
      const im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85)); if (!b) throw new Error(); await P.db.put({ kv: [['photo', b]] }); show(b);
    } catch (e) { throw new Error('That picture could not be used'); } finally { URL.revokeObjectURL(u); }
  };
  P.dropPhoto = async () => { await P.db.del({ kv: ['photo'] }); show(null); };
})(window.Pz = window.Pz || {});
