/* ================= cloud sync & sharing (artifact db capability) ================= */
const SCHEMA = 1;
const CAP = { downloads: null, user: null, sample: null, dictation: null };
const COL = e => LEGACY_ENTS.has(e) ? 'e_' + e : 'e_more';
const CLOUD = { on: false, state: 'local', uid: '', db: null, canWrite: true, firstDone: false, lastSync: '', unsub: [] };
const QUEUE = new Map(), INFLIGHT = new Set(), SEEN = new Set(), SENT = new Map();
function syncLabel() { return { local: 'This phone', connecting: 'Connecting', synced: 'Synced', syncing: 'Syncing', offline: 'Offline', error: 'Sync paused', readonly: 'View only' }[CLOUD.state] || 'This phone'; }
const ENTS_ALL = () => [...Object.keys(ENT), 'cfg'];
async function initCloud() {
  const use = window.claude && window.claude.use;
  if (!use) { CLOUD.state = 'local'; afterCloudSettled(); return; }
  CLOUD.state = 'connecting'; queueRender();
  const safe = p => Promise.resolve(p).catch(() => null);
  const [db, user, dl, smp, dic] = await Promise.all([safe(window.claude.use('db')), safe(window.claude.use('user')), safe(window.claude.use('downloads')), safe(window.claude.use('sample')), safe(window.claude.use('dictation'))]);
  CAP.downloads = dl; CAP.user = user; CAP.sample = smp; CAP.dictation = dic;
  if (!db) { CLOUD.state = 'local'; afterCloudSettled(); return; }
  CLOUD.db = db;
  try { CLOUD.uid = user ? (await user.id()) || '' : ''; } catch { }
  try { const cw = user ? await user.can('data.write') : null; if (cw === false) CLOUD.canWrite = false; } catch { }
  CLOUD.on = true;
  if (CLOUD.uid) try { CLOUD.unsub.push(db.doc('data/users/' + CLOUD.uid + '/pocket').onSnapshot(s => { if (!s.exists) { if ((META.pocket || []).length) savePocket(META.pocket); return; } const rem = (s.data().entries || []).filter(x => x && x.id), loc = META.pocket || [], ids = new Set(rem.map(x => x.id)); const merged = [...rem, ...loc.filter(x => !ids.has(x.id) && x.at > (s.data().updatedAt || ''))]; META.pocket = merged; saveMeta('pocket'); if (merged.length !== rem.length) savePocket(merged); queueRender(); }, () => { })); } catch (e) { console.warn('pocket', e); }
  const COLS = [...LEGACY_ENTS].map(e => 'e_' + e).concat('e_more');
  const pending = new Set(COLS);
  const timer = setTimeout(() => { if (pending.size) { CLOUD.state = 'offline'; afterCloudSettled(); queueRender(); } }, 10000);
  for (const col of COLS) {
    try {
      const un = db.collection(col).onSnapshot(snap => {
        let changed = false;
        for (const ch of snap.docChanges()) { if (ch.type === 'removed') continue; const raw = ch.doc.data(); if (!raw || typeof raw !== 'object') continue; const e = col === 'e_more' ? String(raw._e || '') : col.slice(2); if (!ENT[e] && e !== 'cfg') continue; if (col === 'e_more' && LEGACY_ENTS.has(e)) continue; changed = mergeRemote(e, sanitize(e, JSON.parse(JSON.stringify(raw)), ch.doc.id)) || changed; }
        if (!snap.metadata.fromCache && pending.has(col)) { pending.delete(col); if (!pending.size) { clearTimeout(timer); firstSync(); } }
        if (changed) { CUR = cfg().currency || 'USD'; queueRender(); }
      }, err => {
        console.warn('sync', col, err);
        if (pending.has(col)) { pending.delete(col); if (!pending.size) { clearTimeout(timer); firstSync(); } }
        CLOUD.state = err && err.code === 'revoked' ? 'local' : 'error'; queueRender();
      });
      CLOUD.unsub.push(un);
    } catch (err) { console.warn('subscribe failed', col, err); pending.delete(col); }
  }
}
let settled = false;
function afterCloudSettled() { if (settled) return; settled = true; queueRender(); }
function firstSync() {
  CLOUD.firstDone = true;
  /* push everything the cloud doesn't have yet (first connection, or edits made while offline) */
  for (const e of ENTS_ALL()) for (const r of DB[e].values()) if (!SEEN.has(r.id) || META.dirty[r.id]) { META.dirty[r.id] = e; cloudQueue(r); }
  saveMeta('dirty');
  CLOUD.state = CLOUD.canWrite ? (QUEUE.size ? 'syncing' : 'synced') : 'readonly';
  if (!QUEUE.size) { CLOUD.lastSync = new Date().toISOString(); setPref('lastSync', CLOUD.lastSync); }
  afterCloudSettled(); queueRender();
}
/* coerce incoming values to the schema so untrusted data can't break math or markup */
function sanitize(e, r, id) {
  const out = { ...r, _e: e, id: String(id || r.id || '') };
  const def = ENT[e]; if (!def) return out;
  for (const f of def.f) {
    const v = out[f.k]; if (v === undefined) continue;
    if (f.t === 'money') out[f.k] = Math.round(Number(v) || 0);
    else if (f.t === 'num') out[f.k] = v === null || v === '' ? null : (isFinite(Number(v)) ? Number(v) : null);
    else if (f.t === 'bool') out[f.k] = !!v;
    else if (f.t === 'photo') out[f.k] = typeof v === 'string' && v.startsWith('data:image/') ? v : '';
    else out[f.k] = String(v ?? '');
  }
  for (const k of ['amount', 'balance', 'start', 'price', 'est', 'actual', 'fee', 'interest']) if (k in out && typeof out[k] !== 'number') out[k] = Math.round(Number(out[k]) || 0);
  out.version = Number(out.version) || 0; out.deleted = !!out.deleted; out.updatedAt = String(out.updatedAt || '');
  return out;
}
const SKIP = new Set(['updatedAt', 'updatedBy', 'updatedByUser', 'deviceId', 'version', 'createdAt']);
function merge3(b, l, r) {
  const keys = new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)]), merged = { ...r }, conflicts = [];
  for (const k of keys) {
    if (SKIP.has(k)) continue;
    const bv = JSON.stringify(b[k] ?? null), lv = JSON.stringify(l[k] ?? null), rv = JSON.stringify(r[k] ?? null);
    if (lv === rv || lv === bv) { merged[k] = r[k]; continue; }
    if (rv === bv) { merged[k] = l[k]; continue; }
    if (Array.isArray(l[k]) && Array.isArray(r[k]) && l[k].every(x => typeof x !== 'object')) { merged[k] = [...new Set([...r[k], ...l[k]])]; continue; }
    conflicts.push(k);
  }
  return { merged, conflicts };
}
function clearDirty(id) { delete META.dirty[id]; delete META.base[id]; saveMeta('dirty'); saveMeta('base'); }
function mergeRemote(e, rr) {
  if (!rr.id) return false;
  SEEN.add(rr.id);
  const l = DB[e].get(rr.id);
  if (!l) { putLocal(rr); return true; }
  if (l.updatedAt === rr.updatedAt && l.version === rr.version) return false;
  if (!META.dirty[rr.id]) {
    if (!CLOUD.firstDone && l.updatedAt > rr.updatedAt) { META.dirty[rr.id] = e; return false; } // local copy is newer: firstSync pushes it
    /* the other device edited the copy we had before our last write: merge field by field instead of losing our change */
    const sent = SENT.get(rr.id);
    if (sent && sent.base && rr.version <= l.version && Date.now() - sent.t < 36e5) {
      const res = merge3(sent.base, l, rr);
      if (!res.conflicts.length) { const m = { ...res.merged, _e: e, id: rr.id, createdAt: l.createdAt, version: Math.max(l.version, rr.version) + 1, updatedAt: new Date().toISOString(), updatedBy: me(), deviceId: META.deviceId }; META.base[rr.id] = rr; META.dirty[rr.id] = e; putLocal(m); cloudQueue(m); return true; }
      META.dirty[rr.id] = e; META.conflicts[rr.id] = { e, mine: l, theirs: rr, base: sent.base, fields: res.conflicts, at: new Date().toISOString() }; saveMeta('conflicts'); saveMeta('dirty');
      toast('Two people changed the same ' + (ENT[e]?.t || 'item').toLowerCase() + '. Review it in Settings.'); return true;
    }
    putLocal(rr); return true;
  }
  if (META.conflicts[rr.id]) { META.conflicts[rr.id].theirs = rr; saveMeta('conflicts'); return true; }
  /* deletes: a later edit restores the record and says so */
  if (rr.deleted !== l.deleted) {
    if (l.updatedAt > rr.updatedAt) { if (!l.deleted) toast(`Kept "${ENT[e]?.label(l) || 'a record'}": it was deleted on another device before your edit`); return false; }
    putLocal(rr); clearDirty(rr.id); return true;
  }
  const b = META.base[rr.id];
  if (!b) { if (rr.updatedAt > l.updatedAt) { putLocal(rr); clearDirty(rr.id); return true; } return false; }
  if (rr.updatedAt === b.updatedAt && rr.version === b.version) return false; // remote unchanged: our queued write wins
  const res = merge3(b, l, rr);
  if (!res.conflicts.length) {
    const m = { ...res.merged, _e: e, id: rr.id, createdAt: l.createdAt, version: Math.max(l.version, rr.version) + 1, updatedAt: new Date().toISOString(), updatedBy: me(), deviceId: META.deviceId };
    META.base[rr.id] = rr; putLocal(m); cloudQueue(m); return true;
  }
  META.conflicts[rr.id] = { e, mine: l, theirs: rr, base: b, fields: res.conflicts, at: new Date().toISOString() }; saveMeta('conflicts');
  toast('Two people changed the same ' + (ENT[e]?.t || 'item').toLowerCase() + '. Review it in Settings.'); return true;
}
let flushTimer = 0;
function cloudQueue(r) {
  if (!CLOUD.on || !CLOUD.canWrite || META.conflicts[r.id]) return;
  QUEUE.set(r.id, r._e); if (CLOUD.firstDone) CLOUD.state = 'syncing';
  clearTimeout(flushTimer); flushTimer = setTimeout(flush, 400);
}
async function flush() {
  if (!CLOUD.firstDone) return; // first sync pushes the backlog
  const batch = [...QUEUE.entries()].filter(([id]) => !INFLIGHT.has(id)).slice(0, 6);
  if (!batch.length) { if (!QUEUE.size && !INFLIGHT.size) { CLOUD.state = 'synced'; CLOUD.lastSync = new Date().toISOString(); setPref('lastSync', CLOUD.lastSync); updateSyncBadge(); } return; }
  await Promise.all(batch.map(async ([id, e]) => {
    QUEUE.delete(id); INFLIGHT.add(id);
    const rec = DB[e].get(id); if (!rec) { INFLIGHT.delete(id); return; }
    const body = JSON.parse(JSON.stringify(rec));
    const attempt = () => CLOUD.db.collection(COL(e)).doc(id).set(body);
    try {
      try { await attempt(); } catch (err) { if (err && err.code === 'unavailable') { await new Promise(r => setTimeout(r, 600 + Math.random() * 900)); await attempt(); } else throw err; }
      const cur = DB[e].get(id); if (cur && cur.version === rec.version && cur.updatedAt === rec.updatedAt) { SENT.set(id, { base: META.base[id] || null, t: Date.now() }); if (SENT.size > 500) SENT.delete(SENT.keys().next().value); clearDirty(id); }
    } catch (err) {
      console.warn('write failed', id, err);
      if (err && err.code === 'invalid_argument' && JSON.stringify(body).length < 250000) { CLOUD.canWrite = false; CLOUD.state = 'readonly'; toast('You can view this household but not change the shared copy.'); }
      else if (err && err.code === 'quota_exceeded') { CLOUD.state = 'error'; toast('Cloud storage is full. Delete old records or photos, then try again.'); }
      else if (err && err.code === 'resource_exhausted') { QUEUE.set(id, e); await new Promise(r => setTimeout(r, 1500)); }
      else if (err && err.code === 'invalid_argument') toast('One record is too large to sync (often a photo). Remove the photo and save again.');
      else { CLOUD.state = 'error'; QUEUE.set(id, e); }
    } finally { INFLIGHT.delete(id); }
  }));
  updateSyncBadge();
  if (QUEUE.size && CLOUD.state !== 'error') setTimeout(flush, 15);
  else if (!QUEUE.size && !INFLIGHT.size && CLOUD.state !== 'readonly' && CLOUD.state !== 'error') { CLOUD.state = 'synced'; CLOUD.lastSync = new Date().toISOString(); setPref('lastSync', CLOUD.lastSync); updateSyncBadge(); }
}
function updateSyncBadge() { const b = $('.top .sync'); if (b) { b.className = 'sync ' + CLOUD.state; b.querySelector('span').textContent = syncLabel(); } }
ACT.retrysync = () => { CLOUD.state = 'syncing'; for (const [id, e] of Object.entries(META.dirty)) { const r = get(e, id) || DB[e]?.get(id); if (r) QUEUE.set(id, e); } flush(); render(); };

/* ================= export / import ================= */
function exportObject() { return { app: 'household-finance-hub', schemaVersion: SCHEMA, exportedAt: new Date().toISOString(), householdId: cfg().hid || '', members: all('member'), settings: cfg(), data: snapshotData() }; }
function migrate(obj) { /* future schema changes go here, oldest first */ if (!obj.schemaVersion) obj.schemaVersion = 1; return obj; }
async function parseImport(text) {
  let obj = JSON.parse(text);
  if (obj.hfhEncrypted) { const v = await askForm('Encrypted backup', [F('pass', 'Passphrase', 'text', { req: 1 })], {}, { ok: 'Unlock' }); if (!v) return null; try { obj = JSON.parse(await decryptText(obj, v.pass)); } catch { toast('Wrong passphrase'); return null; } }
  if (obj.app !== 'household-finance-hub' || !obj.data) throw new Error('This isn\'t a 0h $hit backup file.');
  return migrate(obj);
}
function importPreview(obj) {
  const rows = [];
  for (const e of ENTS_ALL()) {
    const inc = (obj.data[e] || []).filter(r => r && typeof r === 'object' && r.id).map(r => sanitize(e, r, r.id)); let add = 0, upd = 0, keep = 0, del = 0;
    for (const r of inc) { const l = DB[e].get(r.id); if (!l) { if (!r.deleted) add++; } else if (r.updatedAt > l.updatedAt) { r.deleted && !l.deleted ? del++ : upd++; } else keep++; }
    if (inc.length) rows.push({ e, inc, add, upd, keep, del });
  }
  return rows;
}
async function startImport(text) {
  let obj; try { obj = await parseImport(text); } catch (e) { toast(e.message || 'Could not read that file'); return; } if (!obj) return;
  const rows = importPreview(obj);
  const m = openModal(`<h2>Import backup</h2><p class="mut">From ${esc(obj.settings?.name || 'a household')} · exported ${obj.exportedAt ? fmtDateY(obj.exportedAt.slice(0, 10)) : 'unknown date'}</p>
    <div class="scroll"><table class="cmp"><thead><tr><th>Module</th><th>New</th><th>Updated</th><th>Deleted</th><th>Kept yours</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.e === 'cfg' ? 'Settings' : ENT[r.e].p)}</td><td class="r">${r.add}</td><td class="r">${r.upd}</td><td class="r">${r.del}</td><td class="r">${r.keep}</td></tr>`).join('')}</tbody></table></div>
    <p class="mut small"><b>Merge</b> keeps whichever copy of each record was changed most recently. <b>Replace</b> makes this phone (and the shared copy) match the file exactly. A backup snapshot is saved first either way.</p>
    <div class="actions"><button class="danger ghost" id="imprep">Replace</button><span></span><button class="ghost" data-act="close">Cancel</button><button class="btn" id="impmerge">Merge</button></div>`);
  $('#impmerge', m).onclick = () => { closeModal(); applyImport(rows, false); };
  $('#imprep', m).onclick = async () => { if (!await confirmBox('Everything not in the file will be deleted, for everyone sharing this household.', { typed: 'REPLACE', ok: 'Replace', danger: 1 })) return; closeAllModals(); applyImport(rows, true); };
}
function applyImport(rows, replace) {
  makeSnapshot(replace ? 'before replace import' : 'before merge import');
  let n = 0;
  if (replace) { const ids = new Set(rows.flatMap(r => r.inc.map(x => x.id))); for (const e of ENTS_ALL()) for (const r of [...DB[e].values()]) if (!ids.has(r.id) && !r.deleted) save(e, { id: r.id, deleted: true }, { quiet: true, noHook: true }); }
  for (const row of rows) for (const r of row.inc) {
    const l = DB[row.e].get(r.id);
    if (!replace && l && !(r.updatedAt > l.updatedAt)) continue;
    const rec = { ...r, version: Math.max(r.version || 0, l?.version || 0) + (l ? 1 : 0) };
    putLocal(rec); if (CLOUD.on) { if (l && !META.dirty[r.id]) META.base[r.id] = l; META.dirty[r.id] = row.e; cloudQueue(rec); } n++;
  }
  saveMeta('dirty'); saveMeta('base'); render(); toast(n + ' records imported');
}

/* ================= settings ================= */
VIEWS.settings = () => {
  const tb = tab('settings', 'household'), nc = Object.keys(META.conflicts).length;
  const bar = tabsBar('settings', [['household', 'Household'], ['members', 'People'], ['data', 'Data & sync'], ['conflicts', 'Conflicts' + (nc ? ' (' + nc + ')' : '')], ['activity', 'Activity'], ['security', 'Security']], tb);
  return bar + (SETTINGS_TABS[tb] || SETTINGS_TABS.household)();
};
const CFG_FIELDS = () => [F('name', 'Household name', 'text', { req: 1 }), F('currency', 'Currency', 'sel', { o: ['USD', 'CAD', 'EUR', 'GBP', 'AUD', 'MXN', 'INR', 'JPY', 'NZD'] }), F('buffer', 'Safety buffer (never spend below)', 'money'),
  F('budgetMode', 'Budget by', 'sel', { o: ['month', 'payperiod'] }), F('payAdjust', 'Payday on a weekend moves', 'sel', { o: ['early', 'late', 'none'] }), F('weekStart', 'Week starts', 'sel', { o: ['0', '1'] }), F('subCap', 'Monthly subscription cap', 'money'),
  F('householdSize', 'People eating at home', 'num'), F('allowance', 'Weekly fun money (Wants), 0 = off', 'money'), F('allowanceDay', 'Fun money resets on (0 = Sunday)', 'sel', { o: ['0', '1', '2', '3', '4', '5', '6'] }), F('approvalOver', 'Ask partner before spending over', 'money', { hint: '0 turns approvals off.' }), F('officePct', 'Home office share of home (%)', 'num'), F('boughtLunch', 'Typical bought lunch', 'money')];
const SETTINGS_TABS = {
  household() {
    const c = cfg(), cats = all('category').sort(by(x => x.name));
    return `<form class="form card" id="cfgform">${formBody(CFG_FIELDS(), { ...c, weekStart: String(c.weekStart || 0), allowanceDay: String(c.allowanceDay ?? 1) })}<p class="mut small">Week starts: 0 = Sunday, 1 = Monday.</p>
      <h3>Mileage rates ($ per mile)</h3><div class="grid2">${['business', 'medical', 'charity', 'personal'].map(p => `<div class="field"><label for="rate_${p}">${p}</label><input id="rate_${p}" type="number" step="0.001" inputmode="decimal" value="${esc((c.rates || {})[p] ?? 0)}"></div>`).join('')}</div>
      <h3>Where each module posts spending</h3>${Object.keys(CAT_ROLES).map(k => `<div class="field"><label for="role_${k}">${esc({ grocery: 'Groceries & shopping', gas: 'Fuel', util: 'Utilities', subs: 'Subscriptions', repair: 'Repairs', debt: 'Loan payments', fees: 'Interest & fees', insurance: 'Insurance' }[k])}</label><select id="role_${k}"><option value="">—</option>${cats.map(x => `<option value="${esc(x.id)}"${x.id === catByRole(k) ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>`).join('')}
      <h3>Modules</h3><div class="grid2">${MODULES.filter(m => !['dashboard', 'settings', 'budget'].includes(m.id)).map(m => `<label class="tog"><input type="checkbox" id="mod_${m.id}"${c.off.includes(m.id) ? '' : ' checked'}><span>${esc(m.t)}</span></label>`).join('')}</div>
      <div class="actions"><span></span><button class="btn" data-act="savecfg">Save settings</button></div></form>`;
  },
  members() {
    return `<section class="card"><h3>This phone belongs to</h3><div class="chips">${all('member').map(m => `<button class="chip${m.id === me() ? ' on' : ''}" data-act="setme" data-id="${esc(m.id)}">${esc(m.name)}</button>`).join('')}</div><p class="mut small">New records are marked with this person. Each phone remembers its own choice.</p></section>` + listView('members', 'member', all('member'), { lead: m => `<i class="who" style="--c:${esc(m.color || '#888')}">${esc((m.name || '?').slice(0, 1))}</i>` });
  },
  data() {
    AFTER.push(storageInfo);
    const st = CLOUD, nd = Object.keys(META.dirty).length;
    return `<section class="card"><h3>Sync & sharing</h3>
      <p><b class="sync ${esc(st.state)}"><i></i> ${esc(syncLabel())}</b>${st.lastSync || prefs().lastSync ? ` · last synced ${esc(new Date(st.lastSync || prefs().lastSync).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}` : ''}${nd ? ` · ${nd} changes waiting` : ''}</p>
      ${st.on ? `<p class="small">Your household is saved to this app's private cloud storage, so it's the same on every phone and browser where you open this page signed in. ${st.canWrite ? '' : 'You have view-only access: ask the owner to make you a Contributor or Editor.'}</p>
        <p class="small"><b>To share with your partner:</b> use this page's Share button, invite them by email, and give them <b>Contributor</b> or <b>Editor</b> access. Changes show up on both phones within seconds. Viewers and people outside your invite can't see your data.</p>
        ${st.state === 'error' || nd ? '<button class="ghost" data-act="retrysync">Retry sync now</button>' : ''}`
      : `<p class="small">Cloud sync isn't available in this view${st.state === 'offline' ? ' (no connection)' : ''}, so data stays on this phone. Use backups below to move it.</p>`}</section>
    <section class="card"><h3>Backup file</h3><p class="small">Save everything to one file you can keep, email to yourself, or import on another phone.</p>
      <div class="field"><label for="exppass">Passphrase (optional, encrypts the file)</label><input id="exppass" type="text" class="masked" autocomplete="off"><small>If you forget it, the file can't be opened.</small></div>
      <div class="row2"><button class="btn" data-act="export">Export backup</button><label class="btn ghost file">Import backup<input type="file" accept=".json,application/json" data-ch="importfile" hidden></label></div>
      <details><summary>Or paste backup text</summary><textarea id="imppaste" rows="5" class="mono"></textarea><button class="ghost" data-act="importpaste">Import pasted text</button></details></section>
    <section class="card"><h3>Spreadsheets (CSV)</h3><div class="field"><label for="csvent">Export a module</label><select id="csvent">${Object.keys(ENT).map(e => `<option value="${e}">${esc(ENT[e].p)}</option>`).join('')}</select></div>
      <div class="row2"><button class="ghost" data-act="csvent">Export CSV</button><button class="ghost" data-act="nav" data-r="budget" data-tab="import">Import bank CSV</button></div></section>
    <section class="card"><h3>Snapshots on this phone</h3><p class="mut small">Saved weekly and before every import. The last 5 are kept.</p>
      ${(META.snaps || []).length ? `<div class="mini">${META.snaps.map((s, i) => `<div class="mrow"><span>${esc(new Date(s.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}<small>${esc(s.reason)} · ${num(s.size / 1024, 0)} KB</small></span><button class="ghost sm" data-act="snaprestore" data-i="${i}">Restore</button></div>`).join('')}</div>` : '<p class="mut">None yet.</p>'}
      <button class="ghost" data-act="snapnow">Take a snapshot now</button></section>
    <section class="card"><h3>Storage</h3><p class="small" id="storeinfo">Checking…</p><button class="ghost" data-act="persist">Ask the browser to keep data</button></section>
    <section class="card"><h3>Start over</h3><div class="row2"><button class="ghost" data-act="sample">Load sample household</button><button class="danger" data-act="wipe">Delete all data</button></div></section>`;
  },
  conflicts() {
    const cs = Object.entries(META.conflicts);
    if (!cs.length) return empty('No conflicts. When two people change the same field on the same record before syncing, it shows up here.');
    return cs.map(([id, c]) => `<section class="card"><h3>${esc(ENT[c.e]?.t || c.e)}: ${esc(ENT[c.e]?.label(c.mine) || id)}</h3>
      <div class="scroll"><table class="cmp"><thead><tr><th>Field</th><th>Yours</th><th>Theirs</th></tr></thead><tbody>${c.fields.map(k => { const f = ENT[c.e]?.f.find(x => x.k === k) || { k, l: k, t: 'text' }; return `<tr><td>${esc(f.l)}</td><td>${esc(cellText(f, c.mine[k]))}</td><td>${esc(cellText(f, c.theirs[k]))}</td></tr>`; }).join('')}</tbody></table></div>
      <div class="row2"><button class="ghost" data-act="resolve" data-id="${esc(id)}" data-w="mine">Keep mine</button><button class="ghost" data-act="resolve" data-id="${esc(id)}" data-w="theirs">Keep theirs</button><button class="btn" data-act="resolve" data-id="${esc(id)}" data-w="combine">Combine</button></div>
      <p class="mut small">Combine keeps every field only one of you changed, and for fields you both changed keeps the most recent text, joining notes.</p></section>`).join('');
  },
  activity() {
    const recs = ENTS_ALL().flatMap(e => [...DB[e].values()]).filter(r => r.updatedAt).sort(by(r => r.updatedAt, -1)).slice(0, 60);
    return `<section class="card"><h3>Recent changes</h3><div class="mini">${recs.map(r => `<div class="mrow"><span>${esc(r._e === 'cfg' ? 'Settings' : (ENT[r._e]?.label(r) || r._e))}<small>${esc(r._e === 'cfg' ? 'Settings' : ENT[r._e]?.t || '')} ${r.deleted ? 'deleted' : r.version > 1 ? 'edited' : 'added'} by ${esc(memberName(r.updatedBy) || 'someone')} · ${esc(new Date(r.updatedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}${r.deviceId === META.deviceId ? ' · this phone' : ''}</small></span></div>`).join('')}</div></section>`;
  },
  security() {
    const p = prefs();
    return `<section class="card"><h3>App passcode</h3><p class="small">${p.pinHash ? 'A passcode protects this app on this phone.' : 'Lock the app on this phone with a 4–8 digit passcode.'}</p>
      <div class="row2"><button class="btn" data-act="setpin">${p.pinHash ? 'Change passcode' : 'Set passcode'}</button>${p.pinHash ? '<button class="ghost" data-act="clearpin">Remove</button><button class="ghost" data-act="locknow">Lock now</button>' : ''}</div>
      ${p.pinHash ? `<div class="field"><label for="lockmin">Lock after inactive for</label><select id="lockmin" data-ch="lockmin">${[1, 5, 15, 60].map(n => `<option value="${n}"${(p.lockMin || 5) === n ? ' selected' : ''}>${n} min</option>`).join('')}</select></div>` : ''}</section>
    <section class="card"><h3>Privacy</h3><ul class="small"><li>No bank logins, ads, analytics or trackers.</li><li>The app makes no outside requests. Prices come from what your household logs; barcodes are read on the phone.</li><li>With sync on, data lives in this app's private storage and is readable only by people you share the page with at Contributor level or higher.</li><li>Backup files can be encrypted with a passphrase (AES-GCM, 310,000-round PBKDF2).</li></ul></section>`;
  }
};
ACT.savecfg = () => {
  const f = $('#cfgform'), v = readFields(f, CFG_FIELDS()); if (!validate(f, CFG_FIELDS(), v)) return;
  const rates = {}; ['business', 'medical', 'charity', 'personal'].forEach(p => rates[p] = Number($('#rate_' + p).value) || 0);
  const cats = {}; Object.keys(CAT_ROLES).forEach(k => { const x = $('#role_' + k).value; if (x) cats[k] = x; });
  const off = MODULES.filter(m => $('#mod_' + m.id) && !$('#mod_' + m.id).checked).map(m => m.id);
  setCfg({ ...v, weekStart: Number(v.weekStart) || 0, rates, cats, off }); toast('Settings saved');
};
ACT.setme = d => { setPref('me', d.id); render(); };
ACT.export = async () => {
  const pass = $('#exppass')?.value || ''; let text = JSON.stringify(exportObject());
  if (pass) text = await encryptText(text, pass);
  offerFile('0h-shit-backup-' + today() + (pass ? '-encrypted' : '') + '.json', text);
};
ON.importfile = async (d, el) => { const f = el.files?.[0]; if (f) startImport(await readFileText(f)); el.value = ''; };
ACT.importpaste = () => { const t = $('#imppaste').value.trim(); if (t) startImport(t); };
ACT.csvent = () => ACT.csvout({ e: $('#csvent').value, key: '_none' });
ACT.snapnow = () => { makeSnapshot('manual'); render(); toast('Snapshot saved'); };
ACT.snaprestore = async d => {
  const s = META.snaps[+d.i]; if (!s) return;
  startImport(JSON.stringify({ app: 'household-finance-hub', schemaVersion: SCHEMA, exportedAt: s.t, settings: cfg(), data: JSON.parse(s.json) }));
};
ACT.persist = async () => { try { const ok = await navigator.storage?.persist?.(); toast(ok ? 'The browser will keep this data' : 'The browser said no; keep backups or use sync'); } catch { toast('Not supported here'); } storageInfo(); };
async function storageInfo() { const el = $('#storeinfo'); if (!el) return; try { const e = await navigator.storage.estimate(), p = await navigator.storage.persisted?.(); el.textContent = `Using ${num((e.usage || 0) / 1048576, 1)} MB of about ${num((e.quota || 0) / 1048576, 0)} MB on this phone. ${p ? 'Protected from automatic clearing.' : 'The browser may clear it if space runs low, so keep sync on or export backups.'}`; } catch { el.textContent = 'Storage details aren\'t available in this browser.'; } }
ACT.sample = async () => { if (all('tx').length && !await confirmBox('Sample records are added alongside your own data.', { ok: 'Add sample data' })) return; loadSample(); go('dashboard'); };
ACT.wipe = async () => {
  if (!await confirmBox('This deletes every record' + (CLOUD.on ? ' for everyone who shares this household' : '') + '. Export a backup first if you might want it.', { typed: 'DELETE', ok: 'Delete everything', danger: 1 })) return;
  makeSnapshot('before delete all');
  for (const e of ENTS_ALL()) for (const r of [...DB[e].values()]) if (!r.deleted) save(e, { id: r.id, deleted: true }, { quiet: true, noHook: true });
  if (!CLOUD.on) for (const e of ENTS_ALL()) { for (const id of DB[e].keys()) idbPut('recs', id, null); DB[e].clear(); }
  render(); toast('All data deleted');
};
ACT.resolve = d => {
  const c = META.conflicts[d.id]; if (!c) return;
  let body;
  if (d.w === 'mine') body = { ...c.mine };
  else if (d.w === 'theirs') body = { ...c.theirs };
  else { body = { ...merge3(c.base, c.mine, c.theirs).merged }; for (const k of c.fields) { const a = c.mine[k], b = c.theirs[k]; body[k] = typeof a === 'string' && typeof b === 'string' && /note|memo|steps|ingredients|quotes/i.test(k) ? [b, a].filter(Boolean).join('\n') : (c.mine.updatedAt > c.theirs.updatedAt ? a : b); } }
  delete META.conflicts[d.id]; saveMeta('conflicts');
  META.base[d.id] = c.theirs;
  const r = { ...body, _e: c.e, id: d.id, version: Math.max(c.mine.version, c.theirs.version) + 1, updatedAt: new Date().toISOString(), updatedBy: me(), deviceId: META.deviceId };
  putLocal(r); META.dirty[d.id] = c.e; cloudQueue(r); render(); toast('Resolved');
};

/* ================= passcode lock ================= */
let lastActive = Date.now();
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => lastActive = Date.now(), { passive: true }));
setInterval(() => { if (prefs().pinHash && !LOCKED && Date.now() - lastActive > (prefs().lockMin || 5) * 60000) { LOCKED = true; closeAllModals(); render(); } }, 15000);
document.addEventListener('visibilitychange', () => { if (document.hidden) idbFlush(); });
function lockScreen() { return `<div class="lock"><h1>0h $hit</h1><p>Enter your passcode</p><form id="unlock"><input id="pin" type="text" class="masked" inputmode="numeric" autocomplete="off" maxlength="8" aria-label="Passcode"><button class="btn" data-act="unlock">Unlock</button></form><p class="mut small">Forgot it? Clearing this site's data in your browser removes the passcode. Synced data stays safe in the cloud.</p></div>`; }
ACT.unlock = async () => { const v = $('#pin').value; if (await sha256(prefs().pinSalt + v) === prefs().pinHash) { LOCKED = false; lastActive = Date.now(); render(); } else { $('#pin').value = ''; toast('Wrong passcode'); } };
ACT.setpin = async () => {
  const v = await askForm('Set passcode', [F('pin', 'New passcode (4–8 digits)', 'text', { req: 1 }), F('pin2', 'Repeat it', 'text', { req: 1 })], {}, { ok: 'Save' });
  if (!v) return; if (!/^\d{4,8}$/.test(v.pin) || v.pin !== v.pin2) { toast('Passcodes must match and be 4–8 digits'); return; }
  const salt = b64(crypto.getRandomValues(new Uint8Array(12))); setPref('pinSalt', salt); setPref('pinHash', await sha256(salt + v.pin)); render(); toast('Passcode set');
};
ACT.clearpin = () => { setPref('pinHash', ''); render(); toast('Passcode removed'); };
ACT.locknow = () => { LOCKED = true; render(); };
ON.lockmin = (d, el) => setPref('lockMin', +el.value);

/* ================= quick add ================= */
ACT.quick = () => openModal(`<h2>Quick add</h2><div class="grid2">
  <button class="tile" data-act="qa" data-k="expense">Expense</button><button class="tile" data-act="qa" data-k="income">Income</button>
  <button class="tile" data-act="qa" data-k="fuel">Fill-up</button><button class="tile" data-act="qa" data-k="trip">Trip</button>
  <button class="tile" data-act="qa" data-k="item">Shopping item</button><button class="tile" data-act="qa" data-k="price">Shelf price</button>
  <button class="tile" data-act="qa" data-k="ubill">Utility bill</button><button class="tile" data-act="qa" data-k="repair">Repair</button>
  <button class="tile" data-act="qa" data-k="wish">Wishlist</button><button class="tile" data-act="qa" data-k="receipt">Receipt photo</button>
  <button class="tile" data-act="qa" data-k="pocket">My money</button><button class="tile" data-act="lunchq" data-k="packed">Packed lunch</button>
  ${CAP.dictation ? '<button class="tile wide" data-act="voice">Say it (voice)</button>' : ''}<button class="tile wide" data-act="qa" data-k="afford">Can I afford this?</button></div>`);
ACT.qa = d => {
  closeModal();
  const k = d.k;
  if (k === 'afford') return openAfford({});
  if (k === 'expense' || k === 'income') return openForm('tx', {}, { defaults: { kind: k } });
  if (k === 'item') { const L = curList(); if (!L) return openForm('list', {}, { onSaved: () => openForm('item', {}) }); return openForm('item', {}, { defaults: { list: L.id } }); }
  if (k === 'price') return openForm('price', {}, { defaults: { store: prefs().curStore || '' } });
  if (k === 'pocket') return ACT.pocketadd();
  openForm(k, {});
};

/* ================= first run ================= */
function setupScreen() {
  if (CLOUD.state === 'connecting' && !settled) return `<div class="lock"><h1>0h $hit</h1><p class="mut">Loading your household…</p></div>`;
  return `<div class="setup"><h1>0h $hit</h1><p class="lead">Budget, bills, groceries, cars, utilities and debt in one place, built around one number: what's safe to spend until payday.</p>
  <form class="form card" id="setupf">
    ${formBody(SETUP_FIELDS, { hname: 'Our household', freq: 'biweekly', next: nextFriday(), buffer: 10000 })}
    <div class="actions"><button class="ghost" data-act="setupsample">Explore with sample data</button><span></span><button class="btn" data-act="setupgo">Start</button></div></form>
  <p class="mut small">${CLOUD.on ? 'Your data will sync privately to every phone where you open this page, and to anyone you share it with.' : 'Data stays on this phone. Export a backup from Settings to move it.'}</p></div>`;
}
const nextFriday = () => { let d = today(); while (pd(d).getDay() !== 5) d = addDays(d, 1); return d; };
const SETUP_FIELDS = [F('hname', 'Household name', 'text', { req: 1 }), F('you', 'Your name', 'text', { req: 1 }), F('partner', 'Partner\'s name (optional)', 'text'),
  F('pay', 'Your take-home pay per paycheck', 'money', { req: 1 }), F('freq', 'Paid', 'sel', { o: ['weekly', 'biweekly', 'semimonthly', 'monthly'] }), F('next', 'Next payday', 'date', { req: 1 }),
  F('ppay', 'Partner\'s take-home per paycheck (optional)', 'money'), F('checking', 'Checking balance today', 'money', { req: 1 }), F('savings', 'Savings balance today', 'money'), F('buffer', 'Safety buffer', 'money', { hint: 'Safe to Spend keeps this much aside.' })];
ACT.setupgo = () => {
  const f = $('#setupf'), v = readFields(f, SETUP_FIELDS); if (!validate(f, SETUP_FIELDS, v)) return;
  const m1 = save('member', { name: v.you, color: COLORS[1] }, { quiet: true }); setPref('me', m1.id);
  const m2 = v.partner ? save('member', { name: v.partner, color: COLORS[2] }, { quiet: true }) : null;
  const chk = save('account', { name: 'Checking', type: 'checking', start: v.checking, spendable: true }, { quiet: true });
  if (v.savings) save('account', { name: 'Savings', type: 'savings', start: v.savings, spendable: false }, { quiet: true });
  save('income', { name: v.you + "'s paycheck", member: m1.id, amount: v.pay, freq: v.freq, next: v.next, account: chk.id }, { quiet: true });
  if (m2 && v.ppay) save('income', { name: v.partner + "'s paycheck", member: m2.id, amount: v.ppay, freq: v.freq, next: v.next, account: chk.id }, { quiet: true });
  DEFAULT_CATS.forEach(([name, group, target]) => save('category', { name, group, target, rollover: false }, { quiet: true }));
  save('list', { name: 'Groceries', category: '' }, { quiet: true });
  save('cfg', { id: 'cfg', ...DEFAULT_CFG, name: v.hname, buffer: v.buffer || 0, hid: uid() });
  toast('Welcome! Adjust category targets in Budget to match your life.'); go('dashboard');
};
ACT.setupsample = () => { loadSample(); go('dashboard'); };
