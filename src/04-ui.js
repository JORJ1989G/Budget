/* ---------- UI framework: routing, lists, forms, dialogs, charts ---------- */
const VIEWS = {}, ACT = {}, ON = {}, TABS = {}, LS = {};
let ROUTE = 'dashboard', AFTER = [], LOCKED = false, MEMO = new Map();
const tab = (r, def) => TABS[r] || def;
/* memoize heavy calculations for one screen draw (cleared on every change) */
const memo = (k, f) => { if (MEMO.has(k)) return MEMO.get(k); const v = f(); MEMO.set(k, v); return v; };
function go(r) { if (location.hash !== '#' + r) location.hash = r; else { ROUTE = r; render(); } }
const NAVSTACK = [], SCROLLS = {}; let backNav = false;
window.addEventListener('hashchange', () => {
  const r = location.hash.slice(1), next = VIEWS[r] ? r : 'dashboard';
  SCROLLS[ROUTE] = window.scrollY;
  if (!backNav && next !== ROUTE) { NAVSTACK.push(ROUTE); if (NAVSTACK.length > 30) NAVSTACK.shift(); }
  if (next !== 'dashboard') setPref('recent', [next, ...(prefs().recent || []).filter(x => x !== next)].slice(0, 6));
  const wasBack = backNav; backNav = false; ROUTE = next; closeAllModals(true); render();
  window.scrollTo(0, wasBack ? SCROLLS[next] || 0 : 0);
});
ACT.back = () => { backNav = true; const p = NAVSTACK.pop(); location.hash = p || 'dashboard'; if (!p && ROUTE === 'dashboard') backNav = false; };
ACT.totop = () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
const NAV_ICONS = { dashboard: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z', budget: 'M4 6h16v12H4zM4 10h16M8 14h3', shop: 'M5 7h14l-2 10H7zM9 7a3 3 0 016 0', vehicles: 'M4 15l2-6h12l2 6v3H4zM7 18v2M17 18v2M6 15h12', meals: 'M6 3v8M9 3v8M6 7h3M7.5 11v10M16 3c-2 2-2 6 0 8v10', prices: 'M4 4h7l9 9-7 7-9-9zM8 8h.01', subs: 'M4 6h16v10H4zM9 20h6M12 16v4', loans: 'M4 18h16M6 18V9M10 18V9M14 18V9M18 18V9M3 9l9-5 9 5', goals: 'M12 3v18M5 8h11a3 3 0 010 6H6', utilities: 'M13 2L4 14h7l-1 8 9-12h-7z', family: 'M8 8a3 3 0 100-.01M16 9a2.5 2.5 0 100-.01M3 20c0-3 2-5 5-5s5 2 5 5M13 20c0-2 1.5-4 4-4s4 2 4 4', home: 'M3 11l9-7 9 7M5 10v10h14V10', more: 'M5 12h.01M12 12h.01M19 12h.01' };
const navTabs = () => { const t = (prefs().navTabs || ['dashboard', 'budget', 'shop', 'vehicles']).filter(r => VIEWS[r]); return t.length === 4 ? t : ['dashboard', 'budget', 'shop', 'vehicles']; };
const modTitle = r => (MODULES.find(m => m.id === r) || {}).t || r;
const SHORT = { dashboard: 'Home', budget: 'Budget', shop: 'Shopping', vehicles: 'Cars', meals: 'Meals', prices: 'Prices', subs: 'Subs', loans: 'Debt', goals: 'Goals', utilities: 'Utilities', family: 'Family', home: 'Home care', gas: 'Gas', mileage: 'Mileage', repairs: 'Repairs', inventory: 'Inventory', advances: 'Advances', tools: 'Calcs', reports: 'Reports', review: 'Review', glance: 'Glance', settings: 'Settings' };
function render() {
  const root = $('#app'); if (!root) return;
  MEMO = new Map();
  applyTheme();
  document.documentElement.style.setProperty('--z', prefs().textScale || 1);
  document.body.classList.toggle('hidem', !!prefs().hideAmts); document.body.classList.toggle('hic', !!prefs().hiContrast); document.body.classList.toggle('compact', prefs().density === 'compact');
  if (LOCKED) { root.innerHTML = lockScreen(); return; }
  if (!get('cfg', 'cfg')) { root.innerHTML = setupScreen(); return; }
  AFTER = [];
  const mod = MODULES.find(m => m.id === ROUTE) || MODULES[0];
  let body = '';
  try { body = VIEWS[ROUTE] ? VIEWS[ROUTE]() : VIEWS.dashboard(); }
  catch (e) { console.error(e); body = `<div class="card bad">Something went wrong drawing this screen: ${esc(e.message)}</div>`; }
  const y = window.scrollY, tabs = navTabs(), hi = memo('alertsHi', () => alerts().filter(a => a.sev >= 2).length);
  const banner = CLOUD.on && (CLOUD.state === 'offline' || CLOUD.state === 'error') ? `<button class="netbar" data-act="retrysync">${CLOUD.state === 'offline' ? 'Offline — changes are saved on this phone and will sync later.' : 'Sync paused.'} Tap to retry.</button>` : '';
  root.innerHTML = `
  <header class="top"><button class="ghost back" data-act="back" aria-label="Back"${ROUTE === 'dashboard' ? ' hidden' : ''}>‹</button>
    <h1 data-act="totop" title="Back to top">${esc(ROUTE === 'dashboard' ? '0h $hit' : mod.t)}</h1>
    <button class="ghost ico" data-act="search" aria-label="Search everything"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 110 14 7 7 0 010-14zM20 20l-4-4"/></svg></button>
    <button class="ghost ico" data-act="privacy" aria-label="${prefs().hideAmts ? 'Show amounts' : 'Hide amounts'}" aria-pressed="${!!prefs().hideAmts}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${prefs().hideAmts ? 'M3 3l18 18M10.6 6.1A9 9 0 0121 12a13 13 0 01-2.3 3M6.3 6.3A13 13 0 003 12s3 6 9 6a9 9 0 004.2-1' : 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12zM12 9a3 3 0 110 6 3 3 0 010-6z'}"/></svg></button>
    <button class="sync ${esc(CLOUD.state)}" data-act="nav" data-r="settings" data-tab="data" aria-label="Sync status: ${esc(syncLabel())}"><i></i><span>${esc(syncLabel())}</span></button></header>
  ${banner}<main id="main" class="${PTR.on ? 'ptr' : ''}">${body}${HELP[ROUTE] ? `<button class="helplink" data-act="help">How this screen works</button>` : ''}</main>
  <button class="fab" data-act="quick" aria-label="Quick add">+</button>
  <nav class="tabs">${[...tabs, 'more'].map(r => `<button data-act="${r === 'more' ? 'more' : 'nav'}" data-r="${r}" class="${(r === ROUTE || (r === 'more' && !tabs.includes(ROUTE))) ? 'on' : ''}"${r === ROUTE ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${NAV_ICONS[r] || NAV_ICONS.more}"/></svg>${esc(r === 'more' ? 'More' : SHORT[r] || modTitle(r))}${r === 'dashboard' && hi ? `<em class="badge" aria-label="${hi} alerts">${hi > 9 ? '9+' : hi}</em>` : ''}</button>`).join('')}</nav>`;
  window.scrollTo(0, y);
  AFTER.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  $$('.seg').forEach(s => { const b = s.querySelector('[aria-selected=true]'); if (b) s.scrollLeft = Math.max(0, b.offsetLeft - s.clientWidth / 2 + b.offsetWidth / 2); });
}

/* event delegation (with tap feedback and double-tap protection) */
let lastTap = { el: null, t: 0 };
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const f = ACT[el.dataset.act]; if (!f) return;
  const now = Date.now(); if (lastTap.el === el && now - lastTap.t < 350 && !el.closest('.wkgrid,.stepper')) { ev.preventDefault(); return; } lastTap = { el, t: now };
  ev.preventDefault(); f(el.dataset, el, ev);
});
document.addEventListener('input', ev => { const el = ev.target.closest('[data-on]'); if (el && ON[el.dataset.on]) ON[el.dataset.on](el.dataset, el, ev); });
document.addEventListener('change', ev => { const el = ev.target.closest('[data-ch]'); if (el && ON[el.dataset.ch]) ON[el.dataset.ch](el.dataset, el, ev); });
document.addEventListener('submit', ev => ev.preventDefault());
const buzz = () => { if (prefs().haptics !== false) try { navigator.vibrate && navigator.vibrate(12); } catch { } };

ACT.nav = d => { if (d.tab) TABS[d.r] = d.tab; closeAllModals(true); go(d.r); };
ACT.tab = d => { TABS[d.r] = d.t; render(); };
const MORE_GROUPS = [
  ['Money', [['budget', 'Plan, transactions, bills'], ['subs', 'What renews and what to cancel'], ['loans', 'Loans, cards, medical, pay later'], ['advances', 'Payday advances and their real cost'], ['goals', 'Goals, challenges, emergency fund'], ['reports', 'Taxes, year in review, heat map'], ['review', 'This month at a glance']]],
  ['Food & shopping', [['shop', 'Lists, wallet, receipts, returns'], ['prices', 'Prices while you shop'], ['meals', 'Plan, recipes, pantry, lunches']]],
  ['Cars', [['vehicles', 'Cars, tires, schedule'], ['gas', 'Fill-ups and MPG'], ['mileage', 'Trips and deductions']]],
  ['Home', [['home', 'Maintenance, pros, checklists'], ['repairs', 'What needs fixing'], ['inventory', 'What you own'], ['utilities', 'Water, sewer, power']]],
  ['People & tools', [['family', 'Splits, approvals, kids'], ['tools', 'Calculators'], ['glance', 'One-screen summary'], ['settings', 'Backups, sync, people, security']]]
];
ACT.more = () => openModal(`<h2>Everything</h2><button class="ghost wide themeq" data-act="theme" data-v="${prefs().theme === 'dark' ? 'light' : 'dark'}">${prefs().theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}</button>${(prefs().recent || []).length ? `<div class="chips scroll">${prefs().recent.filter(r => VIEWS[r]).map(r => `<button class="chip" data-act="nav" data-r="${r}">${esc(modTitle(r))}</button>`).join('')}</div>` : ''}<div class="row2 moreq"><button class="ghost" data-act="wbtemplate">Download import template (.xlsx)</button><label class="ghost file btnlike">Import workbook<input type="file" accept=".xlsx" data-ch="wbfile" hidden></label></div>${MORE_GROUPS.map(([g, ms]) => { const vis = ms.filter(([id]) => !cfg().off.includes(id) && VIEWS[id]); return vis.length ? `<h4>${g}</h4><div class="grid2">${vis.map(([id, s]) => `<button class="tile tl" data-act="nav" data-r="${id}"><b>${esc(modTitle(id))}</b><small>${esc(s)}</small></button>`).join('')}</div>` : ''; }).join('')}`);
ACT.edit = d => { const r = get(d.e, d.id); openForm(d.e, r || {}); };
ACT.add = d => openForm(d.e, {}, { defaults: d.def ? JSON.parse(d.def) : {} });
ACT.close = () => guardedClose();
ACT.setdate = (d, el) => { const i = el.closest('.datewrap').querySelector('input'); i.value = addDays(today(), +d.v); i.dispatchEvent(new Event('change', { bubbles: true })); i.dispatchEvent(new Event('input', { bubbles: true })); };

const tabsBar = (r, items, cur) => `<div class="seg" role="tablist" data-r="${r}">${items.map(([k, t]) => `<button role="tab" aria-selected="${k === cur}" data-act="tab" data-r="${r}" data-t="${k}">${esc(t)}</button>`).join('')}</div>`;
const amtCls = v => v < 0 ? 'neg' : v > 0 ? 'pos' : '';
const empty = (msg, btn) => `<div class="empty"><p>${msg}</p>${btn || ''}</div>`;
const addBtn = (e, label, def) => `<button class="btn" data-act="add" data-e="${e}"${def ? ` data-def='${esc(JSON.stringify(def))}'` : ''}>${esc(label || 'Add ' + ENT[e].t.toLowerCase())}</button>`;
const stat = (label, val, cls = '') => `<div class="stat ${cls}"><span>${esc(label)}</span><b>${val}</b></div>`;

/* ---------- generic list: search (text or >amount), filter, sort, day groups, paging, bulk ---------- */
const PAGE = 120;
const recText = (e, r) => { const def = ENT[e]; let s = [def.label(r), def.sub?.(r)].join(' '); for (const f of def.f) { const v = r[f.k]; if (typeof v === 'string' && f.t !== 'photo' && v.length < 300 && f.t !== 'ref' && f.t !== 'member') s += ' ' + v; } return s.toLowerCase(); };
function listView(key, e, rows, o = {}) {
  const st = LS[key] = LS[key] || { q: '', sort: 0, f: 0, sel: new Set(), selMode: false, lim: PAGE };
  st.lim = st.lim || PAGE;
  const def = ENT[e];
  const sorts = o.sorts || [['Newest', r => def.sort ? def.sort(r) : r.updatedAt, def.dir || -1], ['Name', r => String(def.label(r)).toLowerCase(), 1], ['Amount', r => def.amt ? Math.abs(def.amt(r) || 0) : 0, -1]];
  const filters = o.filters || [];
  let list = rows;
  if (filters.length && filters[st.f]) list = list.filter(filters[st.f][1]);
  const [, sf, sd] = sorts[st.sort] || sorts[0];
  list = [...list].sort(by(sf, sd));
  const total = list.length, shown = st.q ? list : list.slice(0, st.lim);
  let lastG = null;
  const row = r => {
    const a = def.amt ? def.amt(r) : null, s = recText(e, r);
    const tap = o.tap ? o.tap(r) : `data-act="edit" data-e="${e}" data-id="${esc(r.id)}"`;
    let head = '';
    if (o.group && st.sort === 0 && !st.q) { const g = o.group(r); if (g !== lastG) { head = `<div class="dayh">${esc(g)}</div>`; lastG = g; } }
    return head + `<div class="row" data-s="${esc(s)}" data-a="${a != null && typeof a === 'number' ? Math.abs(a) : ''}"${st.q && !matchQ(st.q, s, a) ? ' hidden' : ''}>
      ${st.selMode ? `<label class="chk"><input type="checkbox" data-ch="lssel" data-key="${key}" data-id="${esc(r.id)}"${st.sel.has(r.id) ? ' checked' : ''}><span class="sr">Select ${esc(def.label(r))}</span></label>` : ''}
      ${o.lead ? o.lead(r) : ''}
      <button class="rowmain" ${tap}><span class="t">${esc(def.label(r))}${o.badge ? o.badge(r) : ''}</span><span class="s">${esc(def.sub ? def.sub(r) : '')}</span></button>
      ${a != null && a !== '' ? `<span class="amt ${o.noColor ? '' : amtCls(a)}">${def.amtFmt ? esc(def.amtFmt(a)) : money(a)}</span>` : ''}
      ${o.trail ? o.trail(r) : ''}</div>`;
  };
  return `<section class="list" data-key="${key}">
    <div class="tools"><input type="search" placeholder="Search, or >50 for amounts" value="${esc(st.q)}" data-on="lsq" data-key="${key}" aria-label="Search ${esc(def.p.toLowerCase())}" enterkeyhint="search">
      <select data-ch="lssort" data-key="${key}" aria-label="Sort">${sorts.map((s, i) => `<option value="${i}"${i === st.sort ? ' selected' : ''}>${esc(s[0])}</option>`).join('')}</select></div>
    ${filters.length ? `<div class="chips scroll">${filters.map((f, i) => `<button class="chip${i === st.f ? ' on' : ''}" aria-pressed="${i === st.f}" data-act="lsf" data-key="${key}" data-i="${i}">${esc(f[0])}</button>`).join('')}</div>` : ''}
    ${o.top || ''}
    <div class="rows">${shown.length ? shown.map(row).join('') : empty(o.empty || 'Nothing here yet.')}</div>
    ${!st.q && total > st.lim ? `<button class="ghost wide" data-act="lsmore" data-key="${key}">Show ${Math.min(PAGE, total - st.lim)} more of ${total - st.lim}</button>` : ''}
    <div class="listfoot">${o.noAdd ? '' : addBtn(e, o.addLabel, o.addDef)}
      <button class="ghost" data-act="lsmode" data-key="${key}">${st.selMode ? 'Done selecting' : 'Select'}</button>
      <button class="ghost" data-act="csvout" data-e="${e}" data-key="${key}">Export CSV</button></div>
    ${st.selMode ? `<div class="bulk"><span>${st.sel.size} selected</span><button class="ghost" data-act="lsall" data-key="${key}" data-ids="${esc(shown.map(r => r.id).join(','))}">All</button>${e === 'tx' ? `<button class="ghost" data-act="lscat" data-key="${key}">Category</button>` : ''}<button class="danger" data-act="lsdel" data-key="${key}" data-e="${e}">Delete</button></div>` : ''}
  </section>`;
}
function matchQ(q, s, a) {
  const m = q.match(/^([<>]=?|=)\s*\$?(\d+(?:\.\d+)?)$/);
  if (m && a != null && a !== '') { const v = Math.abs(a) / 100, n = +m[2]; return m[1] === '>' ? v > n : m[1] === '>=' ? v >= n : m[1] === '<' ? v < n : m[1] === '<=' ? v <= n : Math.abs(v - n) < 0.005; }
  return s.includes(q);
}
let lsqTimer = 0;
ON.lsq = (d, el) => { clearTimeout(lsqTimer); lsqTimer = setTimeout(() => { const st = LS[d.key]; const q = el.value.toLowerCase().trim(), was = st.q; st.q = q; if (!!was !== !!q) { render(); const i = $(`.list[data-key="${d.key}"] input[type=search]`); if (i) { i.focus(); i.setSelectionRange(q.length, q.length); } return; } $$(`.list[data-key="${d.key}"] .row`).forEach(r => r.hidden = q && !matchQ(q, r.dataset.s, r.dataset.a === '' ? null : +r.dataset.a)); }, 140); };
ON.lssort = (d, el) => { LS[d.key].sort = +el.value; render(); };
ON.lssel = (d, el) => { const s = LS[d.key].sel; el.checked ? s.add(d.id) : s.delete(d.id); const b = $(`.list[data-key="${d.key}"] .bulk span`); if (b) b.textContent = s.size + ' selected'; };
ACT.lsf = d => { LS[d.key].f = +d.i; LS[d.key].lim = PAGE; render(); };
ACT.lsmore = d => { LS[d.key].lim += PAGE; render(); };
ACT.lsmode = d => { const st = LS[d.key]; st.selMode = !st.selMode; st.sel.clear(); render(); };
ACT.lsall = d => { d.ids.split(',').filter(Boolean).forEach(id => LS[d.key].sel.add(id)); render(); };
ACT.lscat = async d => {
  const st = LS[d.key], ids = [...st.sel]; if (!ids.length) return;
  const v = await askForm(`Category for ${ids.length} transactions`, [F('category', 'Category', 'ref', { ref: 'category', req: 1 })], {}, { ok: 'Apply' }); if (!v) return;
  ids.forEach(id => save('tx', { id, category: v.category }, { quiet: true, noHook: true })); st.sel.clear(); st.selMode = false; render(); toast(ids.length + ' updated');
};
ACT.lsdel = async d => {
  const st = LS[d.key], ids = [...st.sel]; if (!ids.length) return;
  if (!await confirmBox(`Delete ${ids.length} ${ids.length === 1 ? 'item' : 'items'}?`, { ok: 'Delete', danger: 1 })) return;
  ids.forEach(id => save(d.e, { id, deleted: true }, { quiet: true })); st.sel.clear(); st.selMode = false; render();
  toast(ids.length + ' deleted', 'Undo', () => { ids.forEach(id => save(d.e, { id, deleted: false }, { quiet: true })); render(); });
};
ACT.csvout = d => {
  const st = LS[d.key], e = d.e, rows = all(e).filter(r => !st || !st.sel.size || st.sel.has(r.id));
  const fields = ENT[e].f.filter(f => f.t !== 'photo');
  const out = [['id', ...fields.map(f => f.l)], ...rows.map(r => [r.id, ...fields.map(f => cellText(f, r[f.k]))])];
  offerFile(ENT[e].p.toLowerCase().replace(/\W+/g, '-') + '-' + today() + '.csv', csvMake(out), 'text/csv');
};
function cellText(f, v) {
  if (v == null) return '';
  if (f.t === 'money') return (v / 100).toFixed(2);
  if (f.t === 'ref') { const r = get(f.ref, v); return r ? ENT[f.ref].label(r) : ''; }
  if (f.t === 'member') return memberName(v);
  if (f.t === 'bool') return v ? 'yes' : 'no';
  return String(v);
}

/* ---------- forms ---------- */
function fieldHtml(f, v, rec) {
  const id = 'f_' + f.k, req = f.req ? ' required' : '', hint = f.hint ? `<small>${esc(f.hint)}</small>` : '';
  const hidden = f.show && !f.show(rec) ? ' hidden' : '';
  let input;
  switch (f.t) {
    case 'money': input = `<div class="pre"><span>$</span><input id="${id}" name="${f.k}" inputmode="decimal" enterkeyhint="next" data-money value="${esc(centsToInput(v))}" placeholder="0.00" autocomplete="off"${req}></div>`; break;
    case 'num': input = `<input id="${id}" name="${f.k}" type="number" inputmode="decimal" enterkeyhint="next" step="${f.step || 'any'}" value="${esc(v ?? '')}"${req}>`; break;
    case 'date': input = `<div class="datewrap"><input id="${id}" name="${f.k}" type="date" value="${esc(v || '')}"${req}><button type="button" class="chip" data-act="setdate" data-k="${f.k}" data-v="0">Today</button><button type="button" class="chip" data-act="setdate" data-k="${f.k}" data-v="-1">Yesterday</button></div>`; break;
    case 'bool': return `<label class="field tog"${hidden} data-k="${f.k}"><input id="${id}" name="${f.k}" type="checkbox"${v ? ' checked' : ''}><span>${esc(f.l)}</span>${hint}</label>`;
    case 'area': input = `<textarea id="${id}" name="${f.k}" rows="${f.rows || 3}" placeholder="${esc(f.ph || '')}"${req}>${esc(v || '')}</textarea>`; break;
    case 'sel': input = `<select id="${id}" name="${f.k}"${req}>${f.o.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`; if (f.k === 'color') input = `<div class="swatches">${f.o.map(o => `<label><input type="radio" name="${f.k}" value="${o}"${o === v ? ' checked' : ''}><i style="background:${o}"></i></label>`).join('')}</div>`; break;
    case 'ref': {
      const opts = all(f.ref).sort(by(r => String(ENT[f.ref].label(r)).toLowerCase()));
      input = `<select id="${id}" name="${f.k}"${req}><option value="">${f.req ? 'Choose…' : 'None'}</option>${opts.map(r => `<option value="${esc(r.id)}"${r.id === v ? ' selected' : ''}>${esc(ENT[f.ref].label(r))}</option>`).join('')}</select>`; break;
    }
    case 'member': input = `<select id="${id}" name="${f.k}"><option value="">—</option>${all('member').map(m => `<option value="${esc(m.id)}"${m.id === v ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select>`; break;
    case 'photo': input = `<div class="photo">${v ? `<img src="${esc(v)}" alt="">` : ''}<input id="${id}" type="file" accept="image/*" data-ch="photo" data-k="${f.k}"><input type="hidden" name="${f.k}" value="${esc(v || '')}">${v ? `<button type="button" class="ghost" data-act="photoclear" data-k="${f.k}">Remove</button>` : ''}</div>`; break;
    default: { const code = f.code || /^(barcode|vin|plate|serial|number)$/.test(f.k), lst = f.list ? f.list() : null;
      input = `<input id="${id}" name="${f.k}" value="${esc(v ?? '')}" placeholder="${esc(f.ph || '')}"${req} autocomplete="off" enterkeyhint="next"${code ? ' autocapitalize="characters" spellcheck="false"' + (f.k === 'barcode' || f.k === 'number' ? ' inputmode="numeric"' : '') : ' autocapitalize="sentences"'}${lst ? ` list="dl_${f.k}"` : ''}>${lst ? `<datalist id="dl_${f.k}">${lst.slice(0, 200).map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}`; }
  }
  return `<div class="field"${hidden} data-k="${f.k}"><label for="${id}">${esc(f.l)}${f.req ? ' <em aria-hidden="true">*</em>' : ''}</label>${input}${hint}<p class="err" hidden></p></div>`;
}
function readFields(root, fields) {
  const out = {};
  for (const f of fields) {
    const el = root.querySelector(`[name="${f.k}"]${f.k === 'color' ? ':checked' : ''}`);
    if (!el) continue;
    if (f.t === 'bool') out[f.k] = el.checked;
    else if (f.t === 'money') out[f.k] = el.value.trim() === '' ? (f.req ? null : 0) : toCents(el.value);
    else if (f.t === 'num') out[f.k] = el.value === '' ? null : Number(el.value);
    else out[f.k] = el.value.trim();
  }
  return out;
}
function defaultsFor(e, fields) {
  const o = {};
  for (const f of fields) {
    if (f.def !== undefined) o[f.k] = typeof f.def === 'function' ? f.def() : f.def;
    if (f.remember && prefs()['last_' + e + '_' + f.k]) o[f.k] = prefs()['last_' + e + '_' + f.k];
    if (f.t === 'member' && !o[f.k] && me()) o[f.k] = me();
  }
  return o;
}
function formBody(fields, vals) { return fields.map(f => fieldHtml(f, vals[f.k], vals)).join(''); }
function wireShow(root, fields) {
  const upd = () => { const v = readFields(root, fields); fields.forEach(f => { if (f.show) { const w = root.querySelector(`[data-k="${f.k}"]`); if (w) w.hidden = !f.show(v); } }); };
  root.addEventListener('change', upd); root.addEventListener('input', upd);
}
function validate(root, fields, v) {
  let ok = true;
  fields.forEach(f => {
    const w = root.querySelector(`.field[data-k="${f.k}"]`); if (!w || w.hidden) return;
    const p = w.querySelector('.err'); let msg = '';
    if (f.req && (v[f.k] === null || v[f.k] === '' || v[f.k] === undefined)) msg = 'Required';
    if (f.t === 'money' && f.req && v[f.k] === 0 && f.k === 'amount') msg = 'Enter an amount';
    if (p) { p.hidden = !msg; p.textContent = msg; } if (msg) ok = false;
  });
  if (!ok) root.querySelector('.err:not([hidden])')?.closest('.field')?.querySelector('input,select,textarea')?.focus();
  return ok;
}
/* add / edit form for any entity */
function openForm(e, rec = {}, o = {}) {
  const def = ENT[e], fields = def.f, isNew = !rec.id;
  const vals = isNew ? { ...defaultsFor(e, fields), ...(o.defaults || {}), ...rec } : { ...rec };
  const m = openModal(`<form class="form" novalidate><h2>${esc(o.title || (isNew ? 'New ' : 'Edit ') + def.t.toLowerCase())}</h2>${o.top || ''}${formBody(fields, vals)}${(o.extra || def.extra) ? `<div class="formextra">${(o.extra || def.extra)(vals)}</div>` : ''}
    <div class="actions sticky">${!isNew ? `<button type="button" class="danger ghost" data-act="formdel">Delete</button><button type="button" class="ghost" data-act="formdup">Duplicate</button>` : `<button type="button" class="ghost" data-act="saveanother">Save + another</button>`}<span></span><button type="button" class="ghost" data-act="close">Cancel</button><button class="btn" type="submit">Save</button></div></form>`);
  const form = $('form', m); wireShow(form, fields);
  m._dirty = false; form.addEventListener('input', () => m._dirty = true);
  if (def.live) form.addEventListener('change', ev => { try { def.live(form, ev.target.name, isNew); } catch (err) { console.error(err); } });
  let another = false;
  ACT.saveanother = () => { another = true; form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true })); };
  ACT.formdup = () => { const copy = { ...readFields(form, fields) }; m._done = true; closeModal(); openForm(e, {}, { defaults: copy, title: 'Copy of ' + def.t.toLowerCase() }); };
  ACT.formdel = async () => { if (!await confirmBox(`Delete this ${def.t.toLowerCase()}?`, { ok: 'Delete', danger: 1 })) return; closeModal(); remove(e, rec.id); };
  let busy = false;
  form.addEventListener('submit', async ev => {
    ev.preventDefault(); if (busy) return; busy = true; const sb = form.querySelector('[type=submit]'); sb.disabled = true;
    try {
      const v = readFields(form, fields);
      if (!validate(form, fields, v)) { another = false; return; }
      if (def.prep) Object.assign(v, def.prep({ ...rec, ...v }, rec) || {});
      if (def.check) { const msg = await def.check({ ...(isNew ? o.defaults || {} : {}), ...rec, ...v }, rec); if (msg === false) { another = false; return; } }
      fields.filter(f => f.remember && v[f.k]).forEach(f => setPref('last_' + e + '_' + f.k, v[f.k]));
      const r = save(e, { ...rec, ...(o.defaults && isNew ? o.defaults : {}), ...v });
      m._done = true; closeModal(); buzz(); toast(def.t + ' saved');
      o.onSaved && o.onSaved(r);
      if (another) setTimeout(() => openForm(e, {}, { ...o, defaults: { ...(o.defaults || {}) } }), 80);
    } finally { busy = false; sb.disabled = false; }
  });
  setTimeout(() => (form.querySelector(isNew && def.focus ? `[name="${def.focus}"]` : 'x') || form.querySelector('input:not([type=hidden]):not([type=checkbox]),select,textarea'))?.focus({ preventScroll: true }), 80);
  return m;
}
ON.photo = async (d, el) => {
  const file = el.files?.[0]; if (!file) return;
  try { const url = await compressImage(file); const w = el.closest('.photo'); w.querySelector('input[type=hidden]').value = url; let img = w.querySelector('img'); if (!img) { img = document.createElement('img'); w.prepend(img); } img.src = url; }
  catch (e) { toast(e.message); }
};
ACT.photoclear = (d, el) => { const w = el.closest('.photo'); w.querySelector('input[type=hidden]').value = ''; w.querySelector('img')?.remove(); el.remove(); };

/* ad-hoc form: resolves with values or null */
function askForm(title, fields, vals = {}, o = {}) {
  return new Promise(res => {
    const m = openModal(`<form class="form" novalidate><h2>${esc(title)}</h2>${o.intro || ''}${formBody(fields, { ...defaultsFor('_', fields), ...vals })}<div class="actions"><span></span><button type="button" class="ghost" data-act="close">Cancel</button><button class="btn" type="submit">${esc(o.ok || 'OK')}</button></div></form>`, { onClose: () => res(null) });
    const form = $('form', m); wireShow(form, fields);
    form.addEventListener('submit', ev => { ev.preventDefault(); const v = readFields(form, fields); if (!validate(form, fields, v)) return; m._done = true; closeModal(); res(v); });
    setTimeout(() => form.querySelector('input,select,textarea')?.focus({ preventScroll: true }), 60);
  });
}

/* ---------- modals, confirms, toasts ---------- */
const MODALS = [];
function openModal(html, o = {}) {
  const wrap = document.createElement('div'); wrap.className = 'modal'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true');
  wrap.innerHTML = `<div class="scrim" data-act="close"></div><div class="sheet"><div class="grab" aria-hidden="true"><i></i></div><button class="x ghost" data-act="close" aria-label="Close">×</button>${html}</div>`;
  wrap._onClose = o.onClose; wrap._ret = document.activeElement; document.body.appendChild(wrap); MODALS.push(wrap); document.body.classList.add('noscroll');
  const h = wrap.querySelector('h2'); if (h) { h.id = 'mh' + MODALS.length; wrap.setAttribute('aria-labelledby', h.id); }
  /* swipe the handle down to close */
  const sheet = wrap.querySelector('.sheet'), grab = wrap.querySelector('.grab'); let y0 = null;
  grab.addEventListener('pointerdown', ev => { y0 = ev.clientY; grab.setPointerCapture(ev.pointerId); sheet.style.transition = 'none'; });
  grab.addEventListener('pointermove', ev => { if (y0 == null) return; const dy = Math.max(0, ev.clientY - y0); sheet.style.transform = `translateY(${dy}px)`; });
  grab.addEventListener('pointerup', ev => { if (y0 == null) return; const dy = ev.clientY - y0; y0 = null; sheet.style.transition = ''; sheet.style.transform = ''; if (dy > 90) guardedClose(); });
  fitSheet();
  return wrap;
}
async function guardedClose() { const m = MODALS[MODALS.length - 1]; if (!m) return; if (m._dirty && !m._done && !await confirmBox('You have changes that aren\'t saved.', { title: 'Discard changes?', ok: 'Discard', danger: 1 })) return; closeModal(); }
function closeModal() { const m = MODALS.pop(); if (!m) return; m.remove(); if (!m._done && m._onClose) m._onClose(); if (!MODALS.length) document.body.classList.remove('noscroll'); if (m._ret && document.contains(m._ret)) try { m._ret.focus({ preventScroll: true }); } catch { } }
function closeAllModals() { while (MODALS.length) closeModal(); }
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && MODALS.length) { guardedClose(); return; }
  const m = MODALS[MODALS.length - 1];
  if (e.key === 'Tab' && m) { const f = [...m.querySelectorAll('button,input,select,textarea,a[href],[tabindex]')].filter(x => !x.disabled && x.offsetParent !== null); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  /* Enter moves to the next field on phones instead of submitting early */
  const t = e.target;
  if (e.key === 'Enter' && t && t.matches && t.matches('form.form input:not([type=checkbox]):not([type=search])') && !t.closest('.additem')) {
    const fs = [...t.form.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=file]),select,textarea')].filter(x => x.offsetParent !== null), i = fs.indexOf(t);
    if (i >= 0 && i < fs.length - 1) { e.preventDefault(); fs[i + 1].focus(); }
  }
});
/* keep sheets above the on-screen keyboard and the focused field in view */
function fitSheet() { const vv = window.visualViewport; const h = vv ? vv.height : innerHeight; document.documentElement.style.setProperty('--vvh', h + 'px'); }
if (window.visualViewport) visualViewport.addEventListener('resize', fitSheet);
document.addEventListener('focusin', e => { if (e.target.closest && e.target.closest('.sheet') && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) setTimeout(() => { try { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { } }, 280); });
document.addEventListener('focusout', e => { const t = e.target; if (t && t.matches && t.matches('input[data-money]') && t.value.trim()) { const c = toCents(t.value); t.value = isFinite(c) ? (c / 100).toFixed(2) : t.value; } });
function confirmBox(msg, o = {}) {
  return new Promise(res => {
    const m = openModal(`<h2>${esc(o.title || 'Are you sure?')}</h2><p>${esc(msg)}</p>${o.typed ? `<div class="field"><label for="cfmtyped">Type <b>${esc(o.typed)}</b> to confirm</label><input id="cfmtyped" autocomplete="off"></div>` : ''}
      <div class="actions"><span></span><button class="ghost" data-act="close">Cancel</button><button class="${o.danger ? 'danger' : 'btn'}" id="cfmok">${esc(o.ok || 'OK')}</button></div>`, { onClose: () => res(false) });
    $('#cfmok', m).onclick = () => { if (o.typed && $('#cfmtyped', m).value.trim() !== o.typed) { $('#cfmtyped', m).focus(); return; } m._done = true; closeModal(); res(true); };
  });
}
let toastTimer = 0;
function toast(msg, actLabel, fn) {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.innerHTML = `<span>${esc(msg)}</span>${actLabel ? `<button>${esc(actLabel)}</button>` : ''}`; t.className = 'show';
  if (fn) t.querySelector('button').onclick = () => { fn(); t.className = ''; };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = '', actLabel ? 6000 : 2600);
}

/* files out: download capability when present, else a copy box */
/* outside Claude (a saved copy of this page) a normal browser download works */
function plainDownload(filename, blob) { if (window.claude) return false; try { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); return true; } catch { return false; } }
async function offerFile(filename, text, mime = 'application/json') {
  if (plainDownload(filename, new Blob([text], { type: mime }))) { setPref('lastExport', new Date().toISOString()); toast('Saved ' + filename); return; }
  const dl = CAP.downloads;
  if (dl) { try { await dl.save({ filename, data: new Blob([text], { type: mime }) }); setPref('lastExport', new Date().toISOString()); toast('Saved ' + filename); return; } catch (e) { /* fall through to copy */ } }
  const m = openModal(`<h2>${esc(filename)}</h2><p class="mut">Downloads aren't available here. Copy the text and paste it into a file or note.</p><textarea rows="10" readonly class="mono">${esc(text.length > 400000 ? text.slice(0, 400000) + '\n…(truncated in preview; Copy gets everything)' : text)}</textarea><div class="actions"><span></span><button class="btn" id="cpy">Copy</button></div>`);
  $('#cpy', m).onclick = async () => { try { await navigator.clipboard.writeText(text); setPref('lastExport', new Date().toISOString()); toast('Copied'); } catch { $('textarea', m).select(); toast('Select all and copy'); } };
}
function readFileText(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(file); }); }

/* ---------- charts (SVG drawn at real size) ---------- */
function lineChart(id, o) {
  AFTER.push(() => {
    const box = document.getElementById(id); if (!box) return;
    const draw = () => {
      const W = box.clientWidth, H = box.clientHeight; if (!W) return;
      const L = 46, R = 10, T = 12, B = 24, vals = o.series.flatMap(s => s.vals.filter(v => v != null));
      if (o.ref != null) vals.push(o.ref);
      let lo = Math.min(0, ...vals), hi = Math.max(...vals, 1); if (hi === lo) hi = lo + 1;
      const pad = (hi - lo) * 0.08; hi += pad; if (lo < 0) lo -= pad;
      const n = o.labels.length, x = i => L + (n <= 1 ? 0 : i * (W - L - R) / (n - 1)), y = v => T + (hi - v) * (H - T - B) / (hi - lo);
      const ticks = [0, 1, 2, 3].map(i => lo + (hi - lo) * i / 3);
      const every = Math.max(1, Math.ceil(n / (W < 400 ? 4 : 6)));
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || 'chart')}">`;
      s += ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end" class="ax">${esc(o.yfmt ? o.yfmt(t) : num(t, 0))}</text>`).join('');
      if (lo < 0) s += `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" class="zero"/>`;
      if (o.ref != null) s += `<line x1="${L}" x2="${W - R}" y1="${y(o.ref)}" y2="${y(o.ref)}" class="ref"/><text x="${W - R}" y="${y(o.ref) - 5}" text-anchor="end" class="ax refl">${esc(o.refLabel || '')}</text>`;
      o.labels.forEach((l, i) => { if (i % every === 0) s += `<text x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : 'middle'}" class="ax">${esc(l)}</text>`; });
      o.series.forEach((se, k) => {
        const pts = se.vals.map((v, i) => v == null ? null : [x(i), y(v)]);
        let d = '', pen = false; pts.forEach(p => { if (!p) { pen = false; return; } d += (pen ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1); pen = true; });
        if (o.area && k === 0 && pts.length) { const first = pts.find(Boolean), last = [...pts].reverse().find(Boolean); s += `<path d="${d}L${last[0]},${y(Math.max(lo, 0))}L${first[0]},${y(Math.max(lo, 0))}Z" class="area"/>`; }
        s += `<path d="${d}" class="ln s${k}${se.dash ? ' dash' : ''}"/>`;
        if (o.dots) pts.forEach(p => p && (s += `<circle cx="${p[0]}" cy="${p[1]}" r="3" class="dot s${k}"/>`));
      });
      s += `<line class="cross" x1="0" x2="0" y1="${T}" y2="${H - B}" hidden/></svg><div class="tip" hidden></div>`;
      box.innerHTML = s;
      const svg = box.querySelector('svg'), tip = box.querySelector('.tip'), cr = box.querySelector('.cross');
      box.onpointermove = ev => {
        const rx = ev.clientX - box.getBoundingClientRect().left, i = clamp(Math.round((rx - L) / ((W - L - R) / Math.max(1, n - 1))), 0, n - 1);
        cr.setAttribute('x1', x(i)); cr.setAttribute('x2', x(i)); cr.removeAttribute('hidden');
        tip.hidden = false; tip.innerHTML = `<b>${esc(o.labels[i])}</b>` + o.series.map((se, k) => se.vals[i] == null ? '' : `<span class="s${k}">${esc(se.name)}: ${esc(o.yfmt ? o.yfmt(se.vals[i], 1) : num(se.vals[i]))}</span>`).join('');
        tip.style.left = clamp(x(i) - 70, 0, W - 150) + 'px';
      };
      box.onpointerdown = box.onpointermove;
      box.onpointerleave = ev => { if (ev.pointerType === 'touch') return; tip.hidden = true; cr.setAttribute('hidden', ''); };
    };
    draw(); const ro = new ResizeObserver(draw); ro.observe(box);
  });
  const legend = o.series.length > 1 ? `<div class="legend">${o.series.map((s, k) => `<span class="s${k}${s.dash ? ' dash' : ''}">${esc(s.name)}</span>`).join('')}</div>` : '';
  const table = `<details class="tbl"><summary>Show as table</summary><div class="scroll"><table><thead><tr><th></th>${o.series.map(s => `<th>${esc(s.name)}</th>`).join('')}</tr></thead><tbody>${o.labels.map((l, i) => `<tr><td>${esc(l)}</td>${o.series.map(s => `<td class="r">${s.vals[i] == null ? '' : esc(o.yfmt ? o.yfmt(s.vals[i], 1) : num(s.vals[i]))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  return `<figure class="chart">${o.title ? `<figcaption>${esc(o.title)}</figcaption>` : ''}${legend}<div class="fig" id="${id}" style="height:${o.h || 200}px"></div>${table}</figure>`;
}
/* horizontal meter rows */
function meters(items) {
  return `<div class="meters">${items.map(it => {
    const p = it.max > 0 ? it.val / it.max : (it.val > 0 ? 1.01 : 0);
    const cls = p > 1.001 ? 'over' : p > 0.85 && p < 0.999 ? 'near' : '';
    return `<div class="meter ${cls}" ${it.act || ''}><div class="ml"><span>${esc(it.label)}</span><b>${it.right ?? (money(it.val, { whole: 1 }) + ' / ' + money(it.max, { whole: 1 }))}</b></div><div class="bar"><i style="width:${clamp(p * 100, 0, 100)}%"></i></div>${it.sub ? `<small>${it.sub}</small>` : ''}</div>`;
  }).join('')}</div>`;
}
