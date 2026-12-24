/* Storage. Everything lives in the browser's own database (IndexedDB) on this
   device. If the browser blocks that, we fall back to memory for the visit. */
(function (P) {
  'use strict';
  const STORES = ['tracks', 'files', 'art', 'playlists', 'kv'];
  let db = null, mem = null;

  const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

  P.db = {
    get temporary() { return !!mem; },
    async open() {
      try {
        db = await new Promise((ok, no) => {
          const r = indexedDB.open('pissicato', 1);
          r.onupgradeneeded = () => STORES.forEach((s) => r.result.createObjectStore(s));
          r.onsuccess = () => ok(r.result);
          r.onerror = () => no(r.error);
          setTimeout(() => no(new Error('Storage did not answer')), 8000);
        });
        db.onversionchange = () => db.close();
      } catch (e) {
        console.warn('Using temporary storage:', e);
        mem = Object.fromEntries(STORES.map((s) => [s, new Map()]));
      }
    },
    async get(store, key) { return mem ? mem[store].get(key) : req(db.transaction(store).objectStore(store).get(key)); },
    async all(store) { return mem ? [...mem[store].values()] : req(db.transaction(store).objectStore(store).getAll()); },
    /* put({tracks: [[key, value]], files: [[key, value]]}) – all or nothing */
    async put(changes) {
      if (mem) { for (const s in changes) for (const [k, v] of changes[s]) mem[s].set(k, v); return; }
      return tx(Object.keys(changes), (t) => { for (const s in changes) for (const [k, v] of changes[s]) t.objectStore(s).put(v, k); });
    },
    async del(changes) {
      if (mem) { for (const s in changes) for (const k of changes[s]) mem[s].delete(k); return; }
      return tx(Object.keys(changes), (t) => { for (const s in changes) for (const k of changes[s]) t.objectStore(s).delete(k); });
    },
    async clear() {
      if (mem) { STORES.forEach((s) => mem[s].clear()); return; }
      return tx(STORES, (t) => STORES.forEach((s) => t.objectStore(s).clear()));
    },
  };
  function tx(stores, fn) {
    return new Promise((ok, no) => {
      const t = db.transaction(stores, 'readwrite');
      t.oncomplete = () => ok();
      t.onerror = t.onabort = () => no(t.error || new Error('Could not save'));
      try { fn(t); } catch (e) { no(e); }
    });
  }
})(window.Pz = window.Pz || {});
