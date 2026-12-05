/* ---------- local storage (IndexedDB, memory fallback) + repository ---------- */
const DB = {}; Object.keys(ENT).concat(['cfg']).forEach(e => DB[e] = new Map());
/* META is per-device: never synced */
const META = { prefs: {}, base: {}, dirty: {}, conflicts: {}, snaps: [], dismissed: {}, deviceId: '', pocket: [] };
let idb = null;
function idbOpen() {
  return new Promise(res => {
    try {
      const rq = indexedDB.open('household-finance-hub', 1);
      rq.onupgradeneeded = () => { const d = rq.result; if (!d.objectStoreNames.contains('recs')) d.createObjectStore('recs', { keyPath: 'id' }); if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta'); };
      rq.onsuccess = () => res(rq.result); rq.onerror = () => res(null); rq.onblocked = () => res(null);
    } catch { res(null); }
  });
}
function idbAll(store) {
  return new Promise(res => {
    if (!idb) return res(store === 'recs' ? [] : {});
    try {
      const tx = idb.transaction(store, 'readonly'), os = tx.objectStore(store);
      if (store === 'recs') { const r = os.getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); }
      else { const out = {}; const c = os.openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } else res(out); }; c.onerror = () => res(out); }
    } catch { res(store === 'recs' ? [] : {}); }
  });
}
const idbQueue = new Map(); let idbTimer = 0;
function idbPut(store, key, val) { idbQueue.set(store + '\u0000' + key, [store, key, val]); clearTimeout(idbTimer); idbTimer = setTimeout(idbFlush, 250); }
function idbFlush() {
  if (!idb || !idbQueue.size) { idbQueue.clear(); return; }
  try {
    const tx = idb.transaction(['recs', 'meta'], 'readwrite');
    for (const [store, key, val] of idbQueue.values()) {
      if (store === 'recs') { val === null ? tx.objectStore('recs').delete(key) : tx.objectStore('recs').put(val); }
      else tx.objectStore('meta').put(val, key);
    }
  } catch (e) { console.warn('IndexedDB write failed', e); }
  idbQueue.clear();
}
window.addEventListener('pagehide', idbFlush);
const saveMeta = k => idbPut('meta', k, META[k]);

/* ---------- repository ---------- */
const all = e => { const out = []; for (const r of DB[e].values()) if (!r.deleted) out.push(r); return out; };
const get = (e, id) => (id ? DB[e]?.get(id) || null : null);
const cfg = () => ({ ...DEFAULT_CFG, ...(get('cfg', 'cfg') || {}) });
const prefs = () => META.prefs;
const me = () => META.prefs.me || '';
const SYS = new Set(['_e', 'id', 'householdId', 'createdAt', 'updatedAt', 'updatedBy', 'deviceId', 'version', 'deleted', 'updatedByUser']);
const HOOKS = {};
let renderQueued = false;
function queueRender() { if (renderQueued) return; renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); }

function stamp(e, data, prev) {
  const now = new Date().toISOString();
  return {
    ...(prev || {}), ...data, _e: e, id: data.id || prev?.id || uid(), householdId: cfg().hid || 'local',
    createdAt: prev?.createdAt || now, updatedAt: now, updatedBy: me(), updatedByUser: CLOUD.uid || '', deviceId: META.deviceId,
    version: (prev?.version || 0) + 1, deleted: data.deleted ?? prev?.deleted ?? false
  };
}
/* the one write path: stamps sync fields, stores locally, queues cloud push, runs module hooks */
function save(e, data, opt = {}) {
  const prev = data.id ? get(e, data.id) : null;
  const r = stamp(e, data, prev);
  putLocal(r);
  markDirty(r, prev);
  if (!opt.noHook && HOOKS[e]) { try { HOOKS[e](r, prev); } catch (err) { console.error('hook', e, err); } }
  if (!opt.quiet) queueRender();
  return r;
}
function putLocal(r) { DB[r._e].set(r.id, r); idbPut('recs', r.id, r); if (r._e === 'cfg') CUR = cfg().currency || 'USD'; }
function markDirty(r, prev) {
  if (!CLOUD.on) return; // offline-only mode: the first cloud connection reconciles everything
  if (prev && !META.dirty[r.id]) META.base[r.id] = prev; // last synced copy, kept only while unsynced, for 3-way merges
  META.dirty[r.id] = r._e; saveMeta('dirty'); saveMeta('base');
  cloudQueue(r);
}
function remove(e, id, opt = {}) {
  const r = get(e, id); if (!r) return;
  save(e, { id, deleted: true }, { noHook: opt.noHook });
  if (!opt.silent) toast((ENT[e]?.t || 'Item') + ' deleted', 'Undo', () => save(e, { id, deleted: false }, { noHook: opt.noHook }));
}
function setCfg(patch) { save('cfg', { id: 'cfg', ...(get('cfg', 'cfg') || DEFAULT_CFG), ...patch }); }
function setPref(k, v) { META.prefs[k] = v; saveMeta('prefs'); }

/* upsert a transaction owned by another module record (fuel, utility, repair...) */
function postTx(src, srcId, data, part = '') {
  const key = src + ':' + srcId + (part ? ':' + part : '');
  const existing = all('tx').find(t => t.srcKey === key) || [...DB.tx.values()].find(t => t.srcKey === key);
  if (!data) { if (existing && !existing.deleted) save('tx', { id: existing.id, deleted: true }, { quiet: true }); return null; }
  const body = { status: 'cleared', member: me(), ...data, src, srcId, srcKey: key, deleted: false };
  if (existing) {
    const same = Object.keys(body).every(k => JSON.stringify(existing[k] ?? null) === JSON.stringify(body[k] ?? null));
    return same ? existing : save('tx', { id: existing.id, ...body }, { quiet: true });
  }
  return save('tx', body, { quiet: true });
}
function catByRole(role) {
  const c = cfg().cats?.[role];
  if (c && get('category', c)) return c;
  const name = CAT_ROLES[role]; const hit = all('category').find(x => x.name.toLowerCase() === String(name).toLowerCase());
  return hit ? hit.id : '';
}
const catName = id => get('category', id)?.name || '';
const prodName = id => get('product', id)?.name || 'Unknown product';
const memberName = id => get('member', id)?.name || '';

/* ---------- backups (local snapshots) ---------- */
function snapshotData() { const data = {}; for (const e of Object.keys(DB)) data[e] = [...DB[e].values()]; return data; }
function makeSnapshot(reason) {
  try {
    const json = JSON.stringify(snapshotData());
    META.snaps = [{ t: new Date().toISOString(), reason, size: json.length, json }, ...(META.snaps || [])].slice(0, 5);
    saveMeta('snaps');
  } catch (e) { console.warn('snapshot failed', e); }
}
function weeklySnapshot() { if (!get('cfg', 'cfg')) return; const last = META.snaps?.[0]?.t; if (!last || (Date.now() - Date.parse(last)) > 7 * 864e5) makeSnapshot('weekly'); }
