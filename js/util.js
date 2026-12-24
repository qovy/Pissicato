/* Small helpers shared by every other file: DOM, icons, formatting, springs. */
(function (P) {
  'use strict';

  P.$ = (sel, root = document) => root.querySelector(sel);
  P.$$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  /* h('button', {class:'x', onclick:fn}, 'text', child) -> element.
     Strings always become text nodes, so song titles can never inject HTML. */
  P.h = (tag, props, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat(9).filter((x) => x != null && x !== false));
    return el;
  };

  /* like element.append, but skips false/null so optional parts read naturally */
  P.add = (el, ...kids) => { el.append(...kids.flat(9).filter((x) => x != null && x !== false)); return el; };

  const s = (d, extra = '') => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  const f = (d) => `<path d="${d}" fill="currentColor"/>`;
  const ICONS = {
    play: f('M7.5 4.6c0-1 1.1-1.6 2-1.1l10.6 6.9c1 .7 1 2.1 0 2.8L9.500 20.500c-.9.5-2-.1-2-1.100z'),
    pause: f('M7.200 4h2.100c.7 0 1.200.5 1.200 1.200v13.600c0 .7-.5 1.200-1.200 1.200H7.200c-.7 0-1.200-.5-1.200-1.200V5.200C6 4.500 6.500 4 7.200 4zM14.700 4h2.100c.7 0 1.200.5 1.200 1.200v13.600c0 .7-.5 1.200-1.200 1.200h-2.100c-.7 0-1.200-.5-1.200-1.200V5.200c0-.7.5-1.200 1.200-1.200z'),
    next: f('M3 6.900c0-1 1.100-1.600 1.900-1l6.600 4.700V6.900c0-1 1.100-1.600 1.900-1l7.100 5.100c.7.5.7 1.500 0 2l-7.100 5.100c-.8.6-1.900 0-1.900-1v-3.700l-6.600 4.700c-.8.6-1.900 0-1.900-1z'),
    prev: f('M21 6.900c0-1-1.100-1.600-1.900-1l-6.600 4.700V6.900c0-1-1.100-1.600-1.900-1L3.500 11c-.7.5-.7 1.500 0 2l7.100 5.100c.8.6 1.900 0 1.900-1v-3.700l6.600 4.700c.8.6 1.900 0 1.900-1z'),
    shuffle: s('M3 7h3.500c1.500 0 2.700.8 3.500 2l3.500 6c.8 1.200 2 2 3.500 2H21M3 17h3.500c1.500 0 2.700-.8 3.500-2M13.500 9c.8-1.200 2-2 3.500-2H21M18.500 4.500 21 7l-2.500 2.500M18.500 14.500 21 17l-2.500 2.500'),
    repeat: s('M17 2.500 20 5.500l-3 3M4 11.500v-2a4 4 0 0 1 4-4h12M7 21.500l-3-3 3-3M20 12.500v2a4 4 0 0 1-4 4H4'),
    repeat1: s('M17 2.500 20 5.500l-3 3M4 11.500v-2a4 4 0 0 1 4-4h12M7 21.500l-3-3 3-3M20 12.500v2a4 4 0 0 1-4 4H4M11 10.500l1.500-1v5'),
    heart: s('M12 20s-7.800-4.700-7.800-10.200A4.300 4.300 0 0 1 12 7.300a4.300 4.300 0 0 1 7.800 2.500C19.800 15.300 12 20 12 20z'),
    heartfill: f('M12 21s-8.800-5-8.800-11.200A5.200 5.200 0 0 1 12 5.900a5.200 5.200 0 0 1 8.800 3.900C20.800 16 12 21 12 21z'),
    plus: s('M12 5v14M5 12h14'), close: s('M6 6l12 12M18 6 6 18'), check: s('M5 12.500l4.500 4.500L19 7.500'),
    more: f('M5 10.300a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400zM12 10.300a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400zM19 10.300a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400z'),
    search: s('M10.800 17.600a6.800 6.800 0 1 0 0-13.600 6.800 6.800 0 0 0 0 13.600zM20 20l-4.300-4.300'),
    note: s('M9 17.500V5.800L19.500 4v11.500M9 17.500a2.700 2.700 0 1 1-5.400 0 2.700 2.700 0 0 1 5.400 0zM19.500 15.500a2.700 2.700 0 1 1-5.400 0 2.700 2.700 0 0 1 5.400 0z'),
    list: s('M4 6.500h16M4 12h10M4 17.500h7M17.500 13v7M14 16.500h7'),
    queue: s('M4 6h16M4 11h16M4 16h9M17 14.500v5l4-2.500z'),
    sliders: s('M6 3.500v5M6 13.500v7M12 3.500v9M12 17.500v3M18 3.500v2M18 10.500v10M3.800 11h4.400M9.800 15h4.400M15.800 8h4.400'),
    gear: s('M12 15.200a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400z') + s('M10.300 3.500h3.400l.5 2.500 1.700 1 2.400-.9 1.700 3-1.900 1.600v2.600l1.900 1.600-1.700 3-2.400-.9-1.700 1-.5 2.500h-3.400l-.5-2.500-1.700-1-2.400.9-1.700-3 1.900-1.600v-2.600L4 9.100l1.700-3 2.400.9 1.700-1z'),
    lyrics: s('M4 5.500h16v11h-9l-4 3.500v-3.500H4zM8 9.500h8M8 12.800h5'),
    down: s('M5 9l7 7 7-7'), right: s('M9 5l7 7-7 7'), back: s('M15 5l-7 7 7 7'),
    trash: s('M4.500 6.500h15M9.500 6V4h5v2M6.500 6.500l.9 13.500h9.200l.9-13.500M10 10.500v6M14 10.500v6'),
    edit: s('M4 20l1-4.500L16 4.500l3.500 3.500-11 11zM13.500 7l3.500 3.500'),
    moon: s('M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z'),
    gauge: s('M4.500 18a9 9 0 1 1 15 0M12 13.500l4-4.500'),
    folder: s('M3.500 18.500v-13h6l2 2.500h9v10.500z'),
    grip: s('M5 9h14M5 15h14'),
    volume: s('M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11'),
    volumelow: s('M7 9.500v5h3.500L15 18.500v-13l-4.500 4z'),
    ab: s('M4 8V5h3M20 16v3h-3M4 16l3-7 3 7M5 14h4M14 9v6h2.500a1.500 1.500 0 0 0 0-3H14h2a1.500 1.500 0 0 0 0-3z'),
    power: s('M12 3.500v8M7 6.500a7.500 7.500 0 1 0 10 0'),
    save: s('M12 4v11M7.500 10.500 12 15l4.500-4.500M4.500 19.500h15'),
    undo: s('M8 4.500 4 8.500l4 4M4 8.500h10a5.500 5.500 0 0 1 0 11H8'),
    info: s('M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17zM12 11v5M12 8v.01'),
    person: s('M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c.6-4 3.700-6 7.500-6s6.900 2 7.500 6'),
    disc: s('M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'),
    clock: s('M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17zM12 7.500V12l3 2'),
  };
  P.icon = (name, size = 24) => {
    const el = document.createElement('span');
    el.className = 'ic';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}">${ICONS[name] || ''}</svg>`;
    return el;
  };
  P.setIcon = (btn, name, size) => {
    if (btn.dataset.icon === name) return;
    btn.dataset.icon = name;
    btn.replaceChildren(P.icon(name, size));
  };

  P.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  P.lerp = (a, b, t) => a + (b - a) * t;
  P.clone = (o) => JSON.parse(JSON.stringify(o));
  P.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  P.plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  P.time = (t) => {
    if (!isFinite(t) || t < 0) t = 0;
    t = Math.floor(t);
    const m = Math.floor(t / 60), sec = String(t % 60).padStart(2, '0');
    return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
  };
  P.long = (t) => {
    const m = Math.round(t / 60);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr ${m % 60} min`;
  };
  P.bytes = (b) => (b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? Math.round(b / 1e6) + ' MB' : Math.round(b / 1e3) + ' KB');
  P.signed = (v, d = 1) => (v > 0 ? '+' : '') + (Math.abs(v) < 0.05 ? 0 : v).toFixed(d);
  P.hz = (f) => (f >= 1000 ? +(f / 1000).toFixed(f >= 10000 ? 0 : 1) + 'k' : String(Math.round(f)));
  P.hash = (str) => { let x = 2166136261; for (const c of str) x = Math.imul(x ^ c.codePointAt(0), 16777619); return x >>> 0; };
  P.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  /* Tiny event bus */
  const subs = {};
  P.on = (name, fn) => { for (const n of name.split(' ')) (subs[n] = subs[n] || new Set()).add(fn); return () => name.split(' ').forEach((n) => subs[n].delete(fn)); };
  P.emit = (name, data) => subs[name] && [...subs[name]].forEach((fn) => fn(data));

  /* A spring that carries velocity over from a finger drag. */
  P.motion = () => document.documentElement.dataset.motion || 'full';
  P.spring = (opts) => {
    let x = opts.from, v = opts.velocity || 0, last = performance.now(), dead = false;
    const calm = P.motion() === 'calm';
    const k = opts.stiffness || 260, c = calm ? 2 * Math.sqrt(k) : opts.damping || 28;
    const finish = () => { opts.step(opts.to); opts.done && opts.done(); };
    if (P.motion() === 'off') { finish(); return { stop() {} }; }
    const tick = (now) => {
      if (dead) return;
      let dt = Math.min(0.05, (now - last) / 1000); last = now;
      while (dt > 0) { const d = Math.min(dt, 0.004); v += (-k * (x - opts.to) - c * v) * d; x += v * d; dt -= d; }
      if (Math.abs(x - opts.to) < (opts.eps || 0.0008) && Math.abs(v) < (opts.eps || 0.0008) * 12) return finish();
      opts.step(x);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return { stop() { dead = true; } };
  };
})(window.Pz = window.Pz || {});
