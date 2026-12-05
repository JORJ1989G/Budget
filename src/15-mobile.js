/* =====================================================================
   MOBILE IMPROVEMENTS
   ===================================================================== */
const PTR = { on: false };
/* appearance: light by default, dark on request (overrides the viewer's own setting) */
const themeWanted = () => prefs().theme === 'dark' ? 'dark' : 'light';
function applyTheme() { const t = themeWanted(), r = document.documentElement; if (r.getAttribute('data-theme') !== t) r.setAttribute('data-theme', t); const mc = document.querySelector('meta[name=theme-color]'); if (mc) mc.content = t === 'dark' ? '#0b0b0c' : '#b8f5d0'; try { localStorage.setItem('hfh-theme', t); } catch { } }
new MutationObserver(() => { if (document.documentElement.getAttribute('data-theme') !== themeWanted()) applyTheme(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
ACT.theme = d => { setPref('theme', d.v); applyTheme(); closeAllModals(true); render(); };
META.snooze = META.snooze || {};
const HELP = {
  dashboard: 'Safe to Spend is the money in your spendable accounts minus everything due before payday, the rest of your Needs budget, fund savings and your safety buffer. Tap "How it\'s figured" for the math. Customize which cards show here in Settings → Phone.',
  budget: 'Plan sets monthly targets per category. Transactions is everything in and out. Bills shows what\'s due and which paycheck pays it. Swipe left or right to move between tabs.',
  shop: 'Tap the box to put an item in the cart, use − and + for quantity, and tap a price to update it. Check out records one purchase and teaches the price book.',
  prices: 'Pick your store, then search or scan. You\'ll see this store\'s price, your usual price, cheaper options and what it does to your grocery budget.',
  meals: 'Pick a recipe for each meal, then Generate grocery list. Pantry items are subtracted automatically.',
  vehicles: 'Each car shows its real cost per mile. Log fill-ups and trips from the car card; maintenance due dates are estimated from how much you drive.',
  gas: 'Mark "Filled the tank" for accurate MPG. A partial fill is added to the next full one.',
  mileage: 'Set your rates in Settings. Business, medical and charity miles add up for taxes.',
  utilities: 'Add each bill with its usage to see cost per unit and catch spikes. Read your meter between bills to spot leaks.',
  subs: 'Tap Used when you use a service to see cost per use. Unused or duplicate services show up as ones you could cancel.',
  loans: 'Tap a loan for its full schedule. The planner compares paying highest-interest first with smallest-balance first.',
  settings: 'Back up here, see sync status, manage people, and set phone options like text size and bottom tabs.'
};
ACT.help = () => openModal(`<h2>${esc(modTitle(ROUTE))}</h2><p>${esc(HELP[ROUTE] || '')}</p>`);
ACT.privacy = () => { setPref('hideAmts', !prefs().hideAmts); render(); toast(prefs().hideAmts ? 'Amounts hidden' : 'Amounts shown'); };

/* ---- global search ---- */
ACT.search = () => {
  const m = openModal(`<h2>Search everything</h2><input id="gsq" type="search" placeholder="Payee, item, bill, note, serial…" enterkeyhint="search" autocomplete="off" aria-label="Search everything"><div id="gsr" class="mini" aria-live="polite"></div>`);
  let tm = 0;
  const run = () => {
    const q = $('#gsq', m).value.trim().toLowerCase(), out = $('#gsr', m); if (q.length < 2) { out.innerHTML = '<p class="mut small">Type at least 2 letters.</p>'; return; }
    const hits = [];
    for (const e of Object.keys(ENT)) { if (['note', 'bmonth', 'tmpl', 'alloc'].includes(e)) continue; for (const r of all(e)) { if (recText(e, r).includes(q)) { hits.push({ e, r }); if (hits.length > 60) break; } } if (hits.length > 60) break; }
    out.innerHTML = hits.length ? hits.map(h => { const d = ENT[h.e], a = d.amt ? d.amt(h.r) : null; return `<button class="mrow" data-act="edit" data-e="${h.e}" data-id="${esc(h.r.id)}"><span>${esc(d.label(h.r))}<small>${esc(d.t)} · ${esc(d.sub ? d.sub(h.r) : '')}</small></span>${typeof a === 'number' ? `<b>${money(a)}</b>` : ''}</button>`; }).join('') : '<p class="mut">No matches.</p>';
  };
  $('#gsq', m).addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(run, 150); });
  setTimeout(() => $('#gsq', m).focus(), 80);
};

/* ---- customizable Home ---- */
const DASH_CARDS = [['today', 'Today strip'], ['setup', 'Setup checklist'], ['recent', 'Recently used'], ['alerts', 'Needs attention'], ['waiting', 'Waiting on you'], ['streaks', 'Streaks & milestones'], ['meals', "Today's meals"], ['due', 'Due in the next 7 days'], ['forecast', '60-day forecast'], ['spending', 'Spending this month'], ['sums', 'Module summaries']];
const dashOrder = () => { const o = prefs().dashOrder || []; return [...o.filter(k => DASH_CARDS.some(c => c[0] === k)), ...DASH_CARDS.map(c => c[0]).filter(k => !o.includes(k))]; };
function setupSteps() {
  const p = prefs(), c = cfg();
  return [
    ['Pick who uses this phone', !!me(), 'settings', 'members'], ['Add your bills', all('bill').length > 0, 'budget', 'bills'], ['Check your category targets', !!p.targetsSeen, 'budget', 'overview'],
    ['Record a paycheck', all('income').some(i => i.lastRecorded), 'budget', 'income'], ['Add a second person (optional)', all('member').length > 1 || p.skipPartner, 'settings', 'members'],
    ['Make your first backup', !!(p.lastExport || CLOUD.on), 'settings', 'data']
  ];
}
function stsSpark() {
  const h = prefs().stsHist || {}, ds = Object.keys(h).sort().slice(-30); if (ds.length < 3) return '';
  const v = ds.map(d => h[d]), lo = Math.min(...v), hi = Math.max(...v), W = 120, H = 28, x = i => i * W / (v.length - 1), y = a => H - 2 - (hi === lo ? H / 2 : (a - lo) * (H - 4) / (hi - lo));
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-label="Safe to Spend, last ${ds.length} days"><path d="${v.map((a, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(a).toFixed(1)).join('')}"/></svg>`;
}
VIEWS.dashboard = () => {
  const s = memo('sts', safeToSpend), c = cfg(), t = today(), hide = new Set(prefs().dashHide || []);
  const h = prefs().stsHist || {}; if (h[t] !== s.sts) { h[t] = s.sts; const ks = Object.keys(h).sort(); while (ks.length > 60) delete h[ks.shift()]; setPref('stsHist', h); }
  const hero = `<section class="hero ${s.sts < 0 ? 'negv' : ''}"><p class="lbl">Safe to spend until payday</p><div class="herorow"><p class="big">${money(s.sts, { whole: 1 })}</p>${stsSpark()}</div>
    <p class="meta">${fmtDate(s.np, { weekday: 'short', month: 'short', day: 'numeric' })} · ${s.days} ${s.days === 1 ? 'day' : 'days'} · <b>${money(Math.max(0, s.daily), { whole: 1 })}/day</b></p>
    <div class="row2"><button class="btn inv" data-act="afford">Can I afford this?</button><button class="ghost inv" data-act="ststell">How it's figured</button></div></section>`;
  const C = {
    today: () => { const spent = sum(all('tx').filter(x => x.kind === 'expense' && x.date === t), x => x.amount), due = obligations(t, t), meals = all('meal').filter(m => m.date === t); return `<div class="strip"><button data-act="nav" data-r="budget" data-tab="tx"><small>Spent today</small><b>${money(spent, { whole: 1 })}</b></button><button data-act="nav" data-r="budget" data-tab="bills"><small>Due today</small><b>${due.length ? money(sum(due, o => o.amt), { whole: 1 }) : 'none'}</b></button><button data-act="nav" data-r="meals"><small>Meals</small><b>${meals.length || '—'}</b></button></div>`; },
    setup: () => { const st = setupSteps(), left = st.filter(x => !x[1]); if (!left.length || prefs().setupDone) return ''; return `<section class="card"><h3>Finish setting up <span class="count">${st.length - left.length}/${st.length}</span></h3><div class="mini">${st.map(([l, done, r, tb]) => `<button class="mrow${done ? ' done' : ''}" data-act="setupgo2" data-r="${r}" data-tab="${tb}" data-l="${esc(l)}"><span>${done ? '✓ ' : ''}${esc(l)}</span><b>${done ? '' : '›'}</b></button>`).join('')}</div><button class="ghost wide" data-act="setupdone">Hide this</button></section>`; },
    recent: () => { const r = (prefs().recent || []).filter(x => VIEWS[x] && !navTabs().includes(x)).slice(0, 4); return r.length ? `<div class="chips scroll recent">${r.map(x => `<button class="chip" data-act="nav" data-r="${x}">${esc(modTitle(x))}</button>`).join('')}</div>` : ''; },
    alerts: () => { const al = memo('alerts', alerts); return al.length ? `<section class="card"><h3>Needs attention <span class="count">${al.length}</span></h3>${alertList(al.slice(0, 5))}${al.length > 5 ? `<button class="ghost wide" data-act="allalerts">See all ${al.length}</button>` : ''}</section>` : ''; },
    waiting: () => DASH_EXT[0](), streaks: () => DASH_EXT[1](),
    meals: () => { const ms = all('meal').filter(m => m.date === t).sort(by(m => ['breakfast', 'lunch', 'dinner', 'snack'].indexOf(m.slot))); return ms.length ? `<section class="card"><h3>Today's meals</h3><div class="mini">${ms.map(m => `<button class="mrow" data-act="recipeview" data-id="${esc(m.recipe)}" data-s="${m.servings || ''}"><span>${esc(get('recipe', m.recipe)?.name || 'Meal')}<small>${esc(m.slot)}${m.leftover ? ' · leftovers' : ''}</small></span><b>›</b></button>`).join('')}</div></section>` : ''; },
    due: () => { const up = obligations(t, addDays(t, 7)); return `<section class="card"><h3>Due in the next 7 days</h3>${up.length ? `<div class="mini">${up.map(o => `<div class="mrow${o.overdue ? ' bad' : ''}"><span>${esc(o.name)}<small>${o.overdue ? 'overdue' : fmtDate(o.date, { weekday: 'short', month: 'short', day: 'numeric' })}</small></span><b>${money(o.amt)}</b></div>`).join('')}</div>` : '<p class="mut">Nothing due this week.</p>'}</section>`; },
    forecast: () => { const fc = memo('fc60', () => forecast(60)), lows = fc.days.filter(d => d.bal < (c.buffer || 0)); const chart = lineChart('fc', { labels: fc.labels, series: [{ name: 'Projected balance', vals: fc.vals.map(v => Math.round(v / 100)) }], ref: Math.round((c.buffer || 0) / 100), refLabel: 'buffer', yfmt: (v, full) => full ? money(v * 100, { whole: 1 }) : '$' + num(v / 1000, 1) + 'k', area: 1, h: 170, title: 'Projected balance, next 60 days' }); return `<section class="card">${chart}<p class="mut small">${lows.length ? `Dips under your buffer on ${fmtDate(lows[0].date)}${lows[0].items.length ? ' when ' + esc(lows[0].items.map(i => i.name).join(', ')) + ' come out' : ''}.` : 'Stays above your buffer for the next 60 days.'} Tap the chart to read a day.</p></section>`; },
    spending: () => { const rg = periodRange(), cats = all('category').filter(x => (x.target || 0) > 0 && (x.group === 'Needs' || x.group === 'Wants')).map(x => ({ label: x.name, val: catSpent(x.id, rg[0], rg[1]), max: catTarget(x, rg), act: `data-act="catdetail" data-id="${esc(x.id)}" data-f="${rg[0]}" data-t="${rg[1]}" role="button" tabindex="0"` })).sort(by(m => m.val / (m.max || 1), -1)).slice(0, 6); return cats.length ? `<section class="card"><h3>Spending this ${c.budgetMode === 'payperiod' ? 'pay period' : 'month'}</h3>${meters(cats)}<button class="ghost wide" data-act="nav" data-r="budget">Open budget</button></section>` : ''; },
    sums: () => `<section class="sums">${summaries().map(x => `<button class="sum" data-act="nav" data-r="${x.r}"><span>${esc(x.t)}</span><b>${x.v}</b><small>${esc(x.s || '')}</small></button>`).join('')}</section>`
  };
  return hero + dashOrder().filter(k => !hide.has(k)).map(k => { try { return C[k] ? C[k]() : ''; } catch (e) { console.error(e); return ''; } }).join('') + `<button class="ghost wide" data-act="nav" data-r="settings" data-tab="phone">Customize this screen</button>`;
};
ACT.setupgo2 = d => { if (d.l.startsWith('Check your category')) setPref('targetsSeen', true); if (d.l.startsWith('Add a second') && all('member').length < 2) { openForm('member', {}); return; } ACT.nav(d); };
ACT.setupdone = () => { setPref('setupDone', true); render(); };
/* alerts: snooze or dismiss */
ACT.dismiss = d => {
  const m = openModal(`<h2>Hide this alert</h2><div class="grid2"><button class="tile" data-snz="1">For a day</button><button class="tile" data-snz="7">For a week</button><button class="tile wide" data-snz="0">For good</button></div>`);
  m.querySelector('.grid2').onclick = e => { const b = e.target.closest('[data-snz]'); if (!b) return; const n = +b.dataset.snz; if (n) { META.snooze[d.k] = Date.now() + n * 864e5; saveMeta('snooze'); } else { META.dismissed[d.k] = Date.now(); saveMeta('dismissed'); } m._done = true; closeModal(); render(); };
};
const _alerts0 = alerts;
alerts = function () { return _alerts0().filter(a => !((META.snooze[a.key] || 0) > Date.now())).map(a => a.key.startsWith('backup:') ? { ...a, backup: true } : a); };
const _alertList0 = alertList;
alertList = function (al) { return _alertList0(al).replace(/<button class="rowmain" data-act="nav" data-r="settings" data-tab="data"><span class="t">(No backup[^<]*)<\/span><\/button>/, (m0, t) => `<button class="rowmain" data-act="nav" data-r="settings" data-tab="data"><span class="t">${t}</span></button><button class="btn sm" data-act="export">Back up</button>`); };

/* ---- quick expense: 3 taps ---- */
function topPayees(n = 6) { const from = addDays(today(), -90), c = {}; for (const t of all('tx')) if (t.kind === 'expense' && t.date >= from && t.payee && !['bill', 'loan', 'sub', 'util'].includes(t.src)) { const k = t.payee; c[k] = c[k] || { n: 0, cat: {}, amt: [] }; c[k].n++; c[k].cat[t.category] = (c[k].cat[t.category] || 0) + 1; c[k].amt.push(t.amount); } return Object.entries(c).sort(by(([, v]) => -v.n)).slice(0, n).map(([p, v]) => ({ p, cat: Object.entries(v.cat).sort(by(([, x]) => -x))[0]?.[0] || '' })); }
function topCats(n = 8) { const c = {}; for (const t of all('tx')) if (t.kind === 'expense' && t.category && t.date >= addDays(today(), -90) && !['bill', 'loan', 'sub', 'util', 'adv-out', 'latefee', 'med', 'bnpl'].includes(t.src)) c[t.category] = (c[t.category] || 0) + 1; return Object.entries(c).sort(by(([, x]) => -x)).slice(0, n).map(([id]) => get('category', id)).filter(Boolean); }
function quickExpense() {
  const pay = topPayees(), cats = topCats(), acct = prefs().last_tx_account || all('account').find(a => a.type === 'checking')?.id || '';
  const m = openModal(`<h2>Quick expense</h2><div class="pre big3"><span>$</span><input id="qxa" inputmode="decimal" placeholder="0.00" aria-label="Amount" data-money autocomplete="off"></div>
    ${pay.length ? `<p class="mut small">Where</p><div class="chips scroll" id="qxp">${pay.map(p => `<button type="button" class="chip" data-p="${esc(p.p)}" data-c="${esc(p.cat)}" aria-pressed="false">${esc(p.p)}</button>`).join('')}</div>` : ''}
    <input id="qxpay" placeholder="Or type where" autocapitalize="words" aria-label="Payee" autocomplete="off">
    <p class="mut small">Category</p><div class="chips" id="qxc">${cats.map(c => `<button type="button" class="chip" data-c="${esc(c.id)}" aria-pressed="false">${esc(c.name)}</button>`).join('')}<button type="button" class="chip" data-c="" data-more="1">Other…</button></div>
    <div class="actions sticky"><button class="ghost" id="qxfull">More options</button><span></span><button class="btn" id="qxsave">Save</button></div>`);
  let cat = '';
  const pick = (box, attr, val) => $$('.chip', box).forEach(b => b.setAttribute('aria-pressed', b.dataset[attr] === val && val !== '' ? 'true' : 'false'));
  $('#qxp', m)?.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; $('#qxpay', m).value = b.dataset.p; pick($('#qxp', m), 'p', b.dataset.p); if (b.dataset.c) { cat = b.dataset.c; pick($('#qxc', m), 'c', cat); } });
  $('#qxc', m).addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; if (b.dataset.more) { full(); return; } cat = b.dataset.c; pick($('#qxc', m), 'c', cat); });
  const vals = () => ({ kind: 'expense', amount: toCents($('#qxa', m).value), payee: $('#qxpay', m).value.trim(), category: cat, account: acct, date: today() });
  const full = () => { const v = vals(); m._done = true; closeModal(); openForm('tx', {}, { defaults: v }); };
  $('#qxfull', m).onclick = full;
  $('#qxsave', m).onclick = async () => { const v = vals(); if (!v.amount) { $('#qxa', m).focus(); toast('Enter an amount'); return; } const chk = await ENT.tx.check({ ...v, status: 'cleared' }, {}); if (chk === false) return; save('tx', { ...v, status: 'cleared', member: me() }); m._done = true; closeModal(); buzz(); toast(money(v.amount) + ' saved' + (v.category ? ' to ' + catName(v.category) : '')); };
  m._dirty = false; m.addEventListener('input', () => m._dirty = true);
  setTimeout(() => $('#qxa', m).focus(), 80);
}
const _qa0 = ACT.qa;
ACT.qa = d => { if (d.k === 'expense') { closeModal(); return quickExpense(); } return _qa0(d); };

/* ---- transactions: payee suggestions, auto-category, duplicate check, split helper ---- */
ENT.tx.focus = 'amount';
ENT.tx.f.find(f => f.k === 'payee').list = () => [...new Set(all('tx').filter(t => t.payee).sort(by(t => t.date, -1)).map(t => t.payee))];
ENT.tx.live = (form, name, isNew) => {
  if (name === 'payee') { const cat = form.querySelector('[name=category]'), p = form.querySelector('[name=payee]').value.trim().toLowerCase(); if (cat && !cat.value && p) { const c = {}; all('tx').filter(t => (t.payee || '').toLowerCase() === p && t.category).forEach(t => c[t.category] = (c[t.category] || 0) + 1); const best = Object.entries(c).sort(by(([, x]) => -x))[0]; if (best) { cat.value = best[0]; toast('Category set from past ' + catName(best[0]) + ' purchases'); } } }
  if (name === 'splits' || name === 'amount') { const sp = form.querySelector('[name=splits]'), w = sp && sp.closest('.field').querySelector('small'); if (w) { const lines = parseSplits({ splits: sp.value }) || [], amt = toCents(form.querySelector('[name=amount]').value), left = amt - sum(lines, l => l.amt); w.textContent = lines.length ? (left === 0 ? 'Splits add up.' : (left > 0 ? money(left) + ' left to split' : money(-left) + ' over the amount')) : 'Splits must add up to the amount.'; w.className = lines.length && left !== 0 ? 'bad' : ''; } }
};
const _txCheck0 = ENT.tx.check;
ENT.tx.check = async (v, old) => {
  const sp = parseSplits(v); if (sp && sum(sp, l => l.amt) !== v.amount) { toast('Splits add up to ' + money(sum(sp, l => l.amt)) + ', not ' + money(v.amount)); return false; }
  if (!old.id) { const dup = all('tx').find(t => t.amount === v.amount && t.kind === v.kind && Math.abs(diffDays(t.date, v.date)) <= 1 && (t.payee || '').toLowerCase() === (v.payee || '').toLowerCase()); if (dup && !(await confirmBox(`You already have ${money(dup.amount)}${dup.payee ? ' at ' + dup.payee : ''} on ${fmtDate(dup.date)}.`, { title: 'Possible duplicate', ok: 'Save anyway' }))) return false; }
  return _txCheck0 ? _txCheck0(v, old) : true;
};

/* ---- transactions screen: day groups, inbox, account filter, clear pending ---- */
const dayLabel = d => d === today() ? 'Today' : d === addDays(today(), -1) ? 'Yesterday' : fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' });
BUDGET_TABS.tx = () => {
  const counts = groupBy(all('note'), n => n.tx), cats = all('category').sort(by(c => c.name)), pend = all('tx').filter(t => t.status === 'pending').length;
  const unc = all('tx').filter(t => t.kind === 'expense' && !t.category && !parseSplits(t)).length;
  return listView('tx', 'tx', all('tx'), {
    group: t => dayLabel(t.date),
    filters: [['All', () => true], ['Spending', t => t.kind === 'expense'], ['Income', t => t.kind === 'income' || t.kind === 'refund'], ['Needs a category' + (unc ? ' (' + unc + ')' : ''), t => t.kind === 'expense' && !t.category && !parseSplits(t)], ['Pending', t => t.status !== 'cleared'], ['Shared', t => t.share && t.share !== 'not shared'], ['This month', t => t.date >= monthStart(today())], ...all('account').map(a => [a.name, t => t.account === a.id || t.toAccount === a.id])],
    addLabel: 'Add transaction',
    top: pend ? `<button class="ghost wide" data-act="clearpend">Mark ${pend} pending as cleared</button>` : '',
    badge: t => (t.member && memberName(t.member) ? `<i class="who" style="--c:${esc(get('member', t.member)?.color || '#888')}">${esc(memberName(t.member).slice(0, 1))}</i>` : '') + (counts[t.id] ? ` <span class="pill">${counts[t.id].length} comment${counts[t.id].length > 1 ? 's' : ''}</span>` : ''),
    trail: t => t.kind === 'expense' && !t.category && !parseSplits(t) ? `<select class="catpick" data-ch="txcat" data-id="${esc(t.id)}" aria-label="Category for ${esc(t.payee || 'transaction')}"><option value="">Category…</option>${cats.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>` : ''
  });
};
ON.txcat = (d, el) => { if (el.value) { save('tx', { id: d.id, category: el.value }); buzz(); } };
ACT.clearpend = () => { const ps = all('tx').filter(t => t.status === 'pending'); ps.forEach(t => save('tx', { id: t.id, status: 'cleared' }, { quiet: true })); render(); toast(ps.length + ' cleared', 'Undo', () => { ps.forEach(t => save('tx', { id: t.id, status: 'pending' }, { quiet: true })); render(); }); };
/* account detail with running balance */
const _acctTab0 = BUDGET_TABS.accounts;
BUDGET_TABS.accounts = () => _acctTab0().replace(/data-act="edit" data-e="account" data-id="/g, 'data-act="acctview" data-id="');
ACT.acctview = d => {
  const a = get('account', d.id), txs = all('tx').filter(t => !t.deleted && t.status !== 'planned' && (t.account === a.id || t.toAccount === a.id)).sort(by(t => t.date + t.createdAt));
  let b = a.start || 0; const rows = txs.map(t => { const delta = t.kind === 'transfer' ? (t.toAccount === a.id ? t.amount : -t.amount) : txSigned(t); b += delta; return { t, delta, b }; }).reverse().slice(0, 80);
  openModal(`<h2>${esc(a.name)}</h2><p class="big2">${money(acctBalance(a.id))}</p><p class="mut small">${esc(a.type)}${a.reconciledAt ? ' · reconciled ' + fmtDate(a.reconciledAt) : ''}</p>
    <div class="mini">${rows.map(r => `<button class="mrow" data-act="edit" data-e="tx" data-id="${esc(r.t.id)}"><span>${esc(r.t.payee || r.t.kind)}<small>${fmtDate(r.t.date)} · balance ${money(r.b)}</small></span><b class="${amtCls(r.delta)}">${money(r.delta)}</b></button>`).join('') || '<p class="mut">No transactions.</p>'}</div>
    <div class="actions sticky"><button class="ghost" data-act="edit" data-e="account" data-id="${esc(a.id)}">Edit</button><span></span><button class="btn" data-act="reconcile" data-id="${esc(a.id)}">Reconcile</button></div>`);
};
/* category detail with 6-month trend and rollover explained */
ACT.catdetail = d => {
  const c = get('category', d.id), nm = c.name.toLowerCase(), rg = [d.f, d.t];
  const txs = all('tx').filter(t => t.date >= d.f && t.date <= d.t && (t.category === c.id || (parseSplits(t) || []).some(s => s.name === nm))).sort(by(t => t.date, -1));
  const months = [5, 4, 3, 2, 1, 0].map(i => addMonths(monthStart(today()), -i)), n0 = AFTER.length;
  const chart = lineChart('cd' + c.id.slice(0, 6), { labels: months.map(monthLabel), series: [{ name: 'Spent', vals: months.map(m => catSpent(c.id, m, monthEnd(m)) / 100) }, { name: 'Target', vals: months.map(m => monthTarget(c, m.slice(0, 7)) / 100), dash: 1 }], dots: 1, h: 140, yfmt: (v, f) => f ? money(v * 100) : '$' + num(v, 0) });
  const carried = c.rollover ? catTarget(c, rg) - monthTarget(c, d.f.slice(0, 7)) : 0;
  openModal(`<h2>${esc(c.name)}</h2><p class="mut">${fmtDate(d.f)} – ${fmtDate(d.t)} · ${money(catSpent(c.id, d.f, d.t))} of ${money(catTarget(c, rg))}</p>
    ${c.rollover ? `<p class="small">${carried >= 0 ? 'Includes ' + money(carried) + ' left over from last month.' : 'Reduced by ' + money(-carried) + ' you overspent last month.'}</p>` : ''}${c.notes ? `<p class="small">${esc(c.notes)}</p>` : ''}${chart}
    <div class="mini">${txs.map(t => `<button class="mrow" data-act="edit" data-e="tx" data-id="${esc(t.id)}"><span>${esc(t.payee || t.kind)}<small>${fmtDate(t.date)}</small></span><b>${money(txSigned(t))}</b></button>`).join('') || '<p class="mut">No transactions.</p>'}</div>
    <div class="actions sticky"><button class="ghost" data-act="edit" data-e="category" data-id="${esc(c.id)}">Edit</button><button class="ghost" data-act="movemoney" data-m="${d.f.slice(0, 7)}">Move money</button><span></span><button class="btn" data-act="add" data-e="tx" data-def='${esc(JSON.stringify({ category: c.id }))}'>Add expense</button></div>`);
  AFTER.splice(n0).forEach(f => f());
};
addF('category', F('notes', 'Notes', 'text'));

/* ---- shopping list: steppers, tap price, sort, clear, copy, usual items ---- */
ACT.qty = d => { const i = get('item', d.id), q = Math.max(0, Math.round(((i.qty || 1) + +d.d) * 100) / 100); if (q <= 0) { remove('item', i.id); return; } save('item', { id: i.id, qty: q }); buzz(); };
ACT.itemprice = async d => {
  const i = get('item', d.id), L = get('list', i.list), v = await askForm('Price for ' + i.name, [F('est', 'Shelf price each', 'money', { req: 1 })], { est: i.est }, { ok: 'Update' }); if (!v) return;
  save('item', { id: i.id, est: v.est }); if (i.product && L && L.store) save('price', { product: i.product, store: L.store, price: v.est, date: today(), src: 'manual' }, { quiet: true });
};
ACT.listsort = d => { setPref('listSort', d.s); render(); };
ACT.clearchecked = d => { const xs = all('item').filter(i => i.list === d.id && i.checked && !i.hidden); xs.forEach(i => save('item', { id: i.id, deleted: true }, { quiet: true })); render(); toast(xs.length + ' cleared', 'Undo', () => { xs.forEach(i => save('item', { id: i.id, deleted: false }, { quiet: true })); render(); }); };
ACT.copylist = async d => { const L = get('list', d.id), xs = all('item').filter(i => i.list === L.id && !i.checked && !i.hidden).sort(by(i => (i.section || '~') + i.name)); const txt = L.name + '\n' + xs.map(i => '- ' + i.name + (i.qty > 1 ? ' ×' + num(i.qty) : '')).join('\n'); try { await navigator.clipboard.writeText(txt); toast('List copied — paste it into a text'); } catch { openModal(`<h2>Copy this list</h2><textarea rows="10" readonly>${esc(txt)}</textarea>`); } };
function usualItems(L) {
  const from = addDays(today(), -90), c = {};
  for (const p of all('price')) if (p.date >= from && (p.src === 'checkout' || p.src === 'receipt') && (!L.store || p.store === L.store)) c[p.product] = (c[p.product] || 0) + 1;
  const on = new Set(all('item').filter(i => i.list === L.id && !i.hidden).map(i => i.product));
  return Object.entries(c).filter(([pid, n]) => n >= 2 && !on.has(pid) && get('product', pid)).sort(by(([, n]) => -n)).slice(0, 6).map(([pid]) => get('product', pid));
}
ACT.addusual = d => { const p = get('product', d.id), L = curList(), e = latestPrice(p.id, L.store) || latestPrice(p.id); save('item', { list: L.id, name: p.name, product: p.id, qty: 1, est: e?.price || 0, section: p.section || '', member: me(), checked: false, recurring: 'never' }); buzz(); };
ON.itemchk = (d, el) => { save('item', { id: d.id, checked: el.checked, checkedBy: el.checked ? me() : '' }); buzz(); if (el.checked) toast('In the cart', 'Undo', () => save('item', { id: d.id, checked: false, checkedBy: '' })); };
/* shop mode: remaining list items as big targets; keep screen awake */
let wakeLock = null;
ACT.wake = async () => {
  try { if (wakeLock) { await wakeLock.release(); wakeLock = null; toast('Screen can sleep again'); } else { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); toast('Screen stays on while you shop'); } render(); }
  catch { toast('Your phone or browser doesn\'t allow keeping the screen on here'); }
};
document.addEventListener('visibilitychange', async () => { if (!document.hidden && wakeLock === null && prefs().wantWake) try { wakeLock = await navigator.wakeLock.request('screen'); } catch { } });
const _prices0 = VIEWS.prices;
VIEWS.prices = () => {
  const html = _prices0(); if (tab('prices', 'shop') !== 'shop') return html;
  const L = curList(), left = L ? all('item').filter(i => i.list === L.id && !i.checked && !i.hidden && i.product) : [];
  const picks = left.length ? `<section class="card"><h3>Still to get</h3><div class="picks">${left.map(i => `<button class="pick${PSEL === i.product ? ' on' : ''}" data-act="psel" data-id="${esc(i.product)}">${esc(i.name)}</button>`).join('')}</div></section>` : '';
  const wake = 'wakeLock' in navigator ? `<button class="ghost wide" data-act="wake">${wakeLock ? 'Let the screen sleep' : 'Keep screen on while shopping'}</button>` : '';
  return html.replace('<div class="scan">', picks + '<div class="scan">') + wake;
};

/* ---- meals: recipe detail & cook mode, copy week, plan as text ---- */
ACT.recipeview = d => {
  const r = get('recipe', d.id); if (!r) return;
  const base = r.servings || 4; let sv = +d.s || base;
  const m = openModal(`<h2>${esc(r.name)}</h2><div class="stepper big"><button type="button" data-d="-1" aria-label="Fewer servings">−</button><b id="rsv"></b><button type="button" data-d="1" aria-label="More servings">+</button></div><div id="ring" class="mini"></div><p class="small" id="rcost"></p>
    <h4>Steps</h4><div class="steps">${String(r.steps || 'No steps yet.').split('\n').filter(Boolean).map(s => `<p>${esc(s)}</p>`).join('')}</div>
    <div class="actions sticky"><button class="ghost" data-act="edit" data-e="recipe" data-id="${esc(r.id)}">Edit</button><button class="ghost" data-act="cookmode" data-id="${esc(r.id)}">Cook mode</button><span></span><button class="btn" id="r2list">Add to list</button></div>`);
  const draw = () => {
    $('#rsv', m).textContent = sv + ' servings'; const k = sv / base; let tot = 0, miss = 0;
    $('#ring', m).innerHTML = String(r.ingredients || '').split('\n').filter(x => x.trim()).map(l => { const g = parseIngredient(l), c = costOf(g.name, g.qty * k, g.unit); tot += c; if (!c) miss++; return `<div class="mrow"><span>${num(g.qty * k, 2)} ${esc(g.unit === 'ct' ? '' : g.unit)} ${esc(g.name)}</span><b>${c ? money(c) : '<small>no price</small>'}</b></div>`; }).join('');
    $('#rcost', m).textContent = `About ${money(tot)} total, ${money(tot / Math.max(1, sv))} per serving.` + (miss ? ` ${miss} ${miss === 1 ? 'ingredient has' : 'ingredients have'} no price yet.` : '');
  };
  m.querySelector('.stepper').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; sv = Math.max(1, sv + +b.dataset.d); draw(); };
  $('#r2list', m).onclick = () => {
    const L = curList(); if (!L) { toast('Make a shopping list first'); return; } const k = sv / base; let n = 0;
    for (const l of String(r.ingredients || '').split('\n').filter(x => x.trim())) { const g = parseIngredient(l), p = findProduct(g.name), e = p ? latestPrice(p.id, L.store) || latestPrice(p.id) : null; save('item', { list: L.id, name: p ? p.name : g.name, qty: p ? 1 : Math.round(g.qty * k * 100) / 100, product: p?.id || '', est: e?.price || 0, section: p?.section || '', member: me(), checked: false, recurring: 'never' }, { quiet: true }); n++; }
    m._done = true; closeModal(); render(); toast(n + ' items added to ' + L.name);
  };
  draw();
};
ACT.cookmode = d => {
  const r = get('recipe', d.id), steps = String(r.steps || '').split('\n').filter(Boolean); let i = 0;
  if ('wakeLock' in navigator) navigator.wakeLock.request('screen').then(l => { wakeLock = l; }).catch(() => { });
  const m = openModal(`<h2>${esc(r.name)}</h2><p class="cook" id="cstep"></p><p class="mut small center" id="cnum"></p><div class="actions"><button class="ghost" id="cprev">Back</button><span></span><button class="btn" id="cnext">Next</button></div>`, { onClose: () => { if (wakeLock) wakeLock.release().catch(() => { }); } });
  const draw = () => { $('#cstep', m).textContent = steps[i] || 'No steps written yet.'; $('#cnum', m).textContent = steps.length ? `Step ${i + 1} of ${steps.length}` : ''; $('#cnext', m).textContent = i >= steps.length - 1 ? 'Done' : 'Next'; };
  $('#cprev', m).onclick = () => { i = Math.max(0, i - 1); draw(); }; $('#cnext', m).onclick = () => { if (i >= steps.length - 1) { closeModal(); return; } i++; draw(); }; draw();
};
ACT.copyweek = d => {
  const prev = all('meal').filter(m => m.date >= addDays(d.ws, -7) && m.date < d.ws); let n = 0;
  for (const m of prev) { const nd = addDays(m.date, 7); if (!all('meal').some(x => x.date === nd && x.slot === m.slot)) { save('meal', { date: nd, slot: m.slot, recipe: m.recipe, servings: m.servings, leftover: !!m.leftover }, { quiet: true }); n++; } }
  render(); toast(n ? n + ' meals copied from last week' : 'Nothing to copy from last week');
};
ACT.weektext = async d => {
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(d.ws, i)), txt = 'Meals, week of ' + fmtDate(d.ws) + '\n' + days.map(x => { const ms = all('meal').filter(m => m.date === x).sort(by(m => ['breakfast', 'lunch', 'dinner', 'snack'].indexOf(m.slot))); return fmtDate(x, { weekday: 'short' }) + ': ' + (ms.map(m => (get('recipe', m.recipe)?.name || '') + (m.leftover ? ' (leftovers)' : '')).join(', ') || '—'); }).join('\n');
  try { await navigator.clipboard.writeText(txt); toast('Week copied'); } catch { openModal(`<h2>This week's meals</h2><textarea rows="9" readonly>${esc(txt)}</textarea>`); }
};
const _recipes0 = XT['meals:recipes'];
XT['meals:recipes'] = () => _recipes0().replace(/data-act="edit" data-e="recipe" data-id="/g, 'data-act="recipeview" data-id="');

/* ---- cars: fuel prefill, odometer update, timeline, due-date estimates ---- */
ENT.fuel.live = (form, name, isNew) => {
  if (!isNew) return;
  const st = form.querySelector('[name=station]').value.trim().toLowerCase(), ppg = form.querySelector('[name=ppg]'), veh = form.querySelector('[name=vehicle]').value, od = form.querySelector('[name=odometer]');
  if (name === 'station' && st && !ppg.value) { const last = all('fuel').filter(f => (f.station || '').toLowerCase() === st && f.ppg).sort(by(f => f.date, -1))[0]; if (last) { ppg.value = last.ppg; toast('Last price here: $' + num(last.ppg, 3)); } }
  if (name === 'vehicle' && veh && !od.value) od.placeholder = 'last ' + num(odo(veh), 0);
};
const milesPerDay = vid => { const fs = all('fuel').filter(f => f.vehicle === vid && f.date >= addDays(today(), -120)).sort(by(f => f.date)); if (fs.length < 2) return 0; const d = diffDays(fs[0].date, fs[fs.length - 1].date); return d > 0 ? (fs[fs.length - 1].odometer - fs[0].odometer) / d : 0; };
const _maintDue0 = maintDue;
maintDue = function (m) { const r = _maintDue0(m); if (r.ml != null && r.ml > 0) { const mpd = milesPerDay(m.vehicle); if (mpd > 0) { const est = addDays(today(), Math.round(r.ml / mpd)); r.text += ' (~' + fmtDate(est) + ')'; if (r.dd == null || diffDays(today(), est) < r.dd) r.soon = r.soon || diffDays(today(), est) <= 14; } } return r; };
ACT.odoupd = async d => { const v = get('vehicle', d.id), x = await askForm('Odometer for ' + v.name, [F('odometer', 'Reading now', 'num', { req: 1 })], { odometer: odo(v.id) }, { ok: 'Save' }); if (!x) return; if (x.odometer < odo(v.id) && !await confirmBox('That is lower than the last reading (' + num(odo(v.id), 0) + ').', { ok: 'Save anyway' })) return; save('vehicle', { id: v.id, odometer: x.odometer }); };
ACT.vhistory = d => {
  const v = get('vehicle', d.id), ev = [
    ...all('fuel').filter(f => f.vehicle === v.id).map(f => [f.date, 'Fill-up' + (f.station ? ' · ' + f.station : ''), num(f.gallons, 1) + ' gal · ' + num(f.odometer, 0) + ' mi', f.total]),
    ...all('repair').filter(r => r.vehicle === v.id && r.status === 'Done').map(r => [r.doneDate || r.updatedAt.slice(0, 10), 'Repair · ' + r.title, '', r.actual]),
    ...all('maint').filter(m => m.vehicle === v.id && m.lastDate).map(m => [m.lastDate, 'Maintenance · ' + m.task, m.lastMiles ? num(m.lastMiles, 0) + ' mi' : '', 0]),
    ...all('trip').filter(t => t.vehicle === v.id).map(t => [t.date, 'Trip · ' + (t.notes || t.purpose), num(tripMiles(t)) + ' mi ' + t.purpose, (t.parking || 0) + (t.tolls || 0)])
  ].sort(by(x => x[0], -1)).slice(0, 120);
  openModal(`<h2>${esc(v.name)} history</h2><div class="mini">${ev.map(x => `<div class="mrow"><span>${esc(x[1])}<small>${fmtDate(x[0])}${x[2] ? ' · ' + esc(x[2]) : ''}</small></span><b>${x[3] ? money(x[3]) : ''}</b></div>`).join('') || '<p class="mut">Nothing logged yet.</p>'}</div>`);
};

/* ---- undo for quick actions ---- */
const withUndo = (e, id, label) => { const before = JSON.parse(JSON.stringify(get(e, id))); return () => toast(label, 'Undo', () => { const { updatedAt, version, ...rest } = before; save(e, rest); }); };
const _ubpaid0 = ACT.ubpaid; ACT.ubpaid = d => { const u = withUndo('ubill', d.id, 'Marked paid'); _ubpaid0(d); u(); buzz(); };
const _advr0 = ACT.advrepaid; ACT.advrepaid = d => { const u = withUndo('adv', d.id, 'Marked repaid'); _advr0(d); u(); };
const _hmd0 = ACT.hmdone; ACT.hmdone = d => { const u = withUndo('hmaint', d.id, 'Marked done'); _hmd0(d); u(); buzz(); };
const _used0 = ACT.subused; ACT.subused = d => { const u = withUndo('sub', d.id, 'Marked used'); _used0(d); u(); };

/* ---- gestures: swipe between tabs, pull to refresh, FAB hides while scrolling ---- */
let tx0 = null;
document.addEventListener('touchstart', e => { if (MODALS.length || e.touches.length !== 1) { tx0 = null; return; } const t = e.touches[0], el = e.target; tx0 = { x: t.clientX, y: t.clientY, top: window.scrollY <= 0, ok: !el.closest('.chips,.seg,.fig,.scroll,input,select,textarea,.heat,.picks,.wkgrid,.cal,table') }; }, { passive: true });
document.addEventListener('touchmove', e => { if (!tx0 || !tx0.top) return; const dy = e.touches[0].clientY - tx0.y; const ind = $('#ptr'); if (dy > 20 && Math.abs(e.touches[0].clientX - tx0.x) < 40) { if (ind) { ind.style.transform = `translate(-50%, ${Math.min(70, dy / 2)}px)`; ind.classList.toggle('ready', dy > 120); } } }, { passive: true });
document.addEventListener('touchend', e => {
  if (!tx0) return; const t = e.changedTouches[0], dx = t.clientX - tx0.x, dy = t.clientY - tx0.y, ind = $('#ptr');
  if (ind) { ind.style.transform = ''; ind.classList.remove('ready'); }
  if (tx0.top && dy > 120 && Math.abs(dx) < 40) { if (CLOUD.on) ACT.retrysync(); else render(); toast('Refreshed'); tx0 = null; return; }
  if (tx0.ok && Math.abs(dx) > 70 && Math.abs(dy) < 40) { const seg = $('main .seg'); if (seg) { const bs = $$('button', seg), i = bs.findIndex(b => b.getAttribute('aria-selected') === 'true'), j = i + (dx < 0 ? 1 : -1); if (bs[j]) { TABS[seg.dataset.r] = bs[j].dataset.t; render(); } } }
  tx0 = null;
}, { passive: true });
(() => { const p = document.createElement('div'); p.id = 'ptr'; p.setAttribute('aria-hidden', 'true'); p.textContent = '↻'; document.body.appendChild(p); })();
let lastY = 0; window.addEventListener('scroll', () => { const y = window.scrollY; if (y > lastY + 8 && y > 120) document.body.classList.add('fabhide'); else if (y < lastY - 8) document.body.classList.remove('fabhide'); lastY = y; }, { passive: true });

/* ---- lock: on hide, and a delay after repeated wrong codes ---- */
document.addEventListener('visibilitychange', () => { if (document.hidden && prefs().pinHash && prefs().lockOnHide && !LOCKED) { LOCKED = true; closeAllModals(true); render(); } });
let pinFails = 0, pinWait = 0;
ACT.unlock = async () => {
  if (Date.now() < pinWait) { toast('Wait ' + Math.ceil((pinWait - Date.now()) / 1000) + ' seconds'); return; }
  const v = $('#pin').value; if (await sha256(prefs().pinSalt + v) === prefs().pinHash) { pinFails = 0; LOCKED = false; lastActive = Date.now(); render(); }
  else { pinFails++; $('#pin').value = ''; if (pinFails >= 5) { pinWait = Date.now() + 30000; pinFails = 0; toast('Too many tries. Wait 30 seconds.'); } else toast('Wrong passcode'); }
};

/* ---- settings: phone options, trash, data health, photos, per-field conflicts, activity filter, what's new ---- */
const _settings0 = VIEWS.settings;
VIEWS.settings = () => {
  const tb = tab('settings', 'household');
  const extra = { phone: phoneTab, trash: trashTab, health: healthTab, new: newTab };
  if (extra[tb]) return tabsBar('settings', SET_TABS(), tb) + extra[tb]();
  return _settings0().replace(/^<div class="seg"[\s\S]*?<\/div>/, tabsBar('settings', SET_TABS(), tb));
};
const SET_TABS = () => { const nc = Object.keys(META.conflicts).length; return [['household', 'Household'], ['phone', 'Phone'], ['members', 'People'], ['data', 'Data & sync'], ['health', 'Storage & health'], ['trash', 'Trash'], ['conflicts', 'Conflicts' + (nc ? ' (' + nc + ')' : '')], ['activity', 'Activity'], ['security', 'Security'], ['new', "What's new"]]; };
function phoneTab() {
  const p = prefs(), tabs = navTabs(), mods = MODULES.filter(m => VIEWS[m.id] && m.id !== 'settings'), hide = new Set(p.dashHide || []);
  return `<section class="card"><h3>Appearance</h3><div class="chips">${[['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<button class="chip${themeWanted() === v ? ' on' : ''}" aria-pressed="${themeWanted() === v}" data-act="theme" data-v="${v}">${l}</button>`).join('')}</div></section>
  <section class="card"><h3>Text size</h3><div class="chips">${[[1, 'Normal'], [1.1, 'Larger'], [1.22, 'Largest']].map(([z, l]) => `<button class="chip${(p.textScale || 1) === z ? ' on' : ''}" aria-pressed="${(p.textScale || 1) === z}" data-act="setp" data-k="textScale" data-v="${z}">${l}</button>`).join('')}</div>
    <h3>Lists</h3><div class="chips">${[['comfortable', 'Roomy'], ['compact', 'Compact']].map(([v, l]) => `<button class="chip${(p.density || 'comfortable') === v ? ' on' : ''}" aria-pressed="${(p.density || 'comfortable') === v}" data-act="setp" data-k="density" data-v="${v}">${l}</button>`).join('')}</div>
    <label class="tog"><input type="checkbox" data-ch="setpb" data-k="hiContrast"${p.hiContrast ? ' checked' : ''}><span>High contrast</span></label>
    <label class="tog"><input type="checkbox" data-ch="setpb" data-k="haptics"${p.haptics !== false ? ' checked' : ''}><span>Vibrate on taps that save (Android)</span></label>
    <label class="tog"><input type="checkbox" data-ch="setpb" data-k="hideAmts"${p.hideAmts ? ' checked' : ''}><span>Hide amounts (the eye button in the header)</span></label></section>
  <section class="card"><h3>Bottom tabs</h3><p class="mut small">Pick the four screens you use most. "More" is always last.</p>${[0, 1, 2, 3].map(i => `<div class="field"><label for="nt${i}">Tab ${i + 1}</label><select id="nt${i}" data-ch="navtab" data-i="${i}">${mods.map(m => `<option value="${m.id}"${tabs[i] === m.id ? ' selected' : ''}>${esc(m.t)}</option>`).join('')}</select></div>`).join('')}</section>
  <section class="card"><h3>Home screen cards</h3><div class="mini">${dashOrder().map((k, i, arr) => `<div class="mrow"><label class="tog"><input type="checkbox" data-ch="dashcard" data-k="${k}"${hide.has(k) ? '' : ' checked'}><span>${esc(DASH_CARDS.find(c => c[0] === k)[1])}</span></label><span class="row2"><button class="ghost sm" data-act="dashmv" data-k="${k}" data-d="-1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button class="ghost sm" data-act="dashmv" data-k="${k}" data-d="1" aria-label="Move down"${i < arr.length - 1 ? '' : ' disabled'}>↓</button></span></div>`).join('')}</div></section>
  <section class="card"><h3>Lock</h3><label class="tog"><input type="checkbox" data-ch="setpb" data-k="lockOnHide"${p.lockOnHide ? ' checked' : ''}${p.pinHash ? '' : ' disabled'}><span>Lock as soon as I leave the app${p.pinHash ? '' : ' (set a passcode in Security first)'}</span></label></section>`;
}
ACT.setp = d => { setPref(d.k, d.v === '' || isNaN(+d.v) ? d.v : +d.v); render(); };
ON.setpb = (d, el) => { setPref(d.k, el.checked); render(); };
ON.navtab = (d, el) => { const t = [...navTabs()]; t[+d.i] = el.value; setPref('navTabs', t); render(); };
ON.dashcard = (d, el) => { const h = new Set(prefs().dashHide || []); el.checked ? h.delete(d.k) : h.add(d.k); setPref('dashHide', [...h]); };
ACT.dashmv = d => { const o = dashOrder(), i = o.indexOf(d.k), j = i + +d.d; [o[i], o[j]] = [o[j], o[i]]; setPref('dashOrder', o); render(); };
function trashTab() {
  const cut = new Date(Date.now() - 90 * 864e5).toISOString(), rs = [];
  for (const e of Object.keys(ENT)) for (const r of DB[e].values()) if (r.deleted && r.updatedAt >= cut && !['note', 'bmonth'].includes(e)) rs.push({ e, r });
  rs.sort(by(x => x.r.updatedAt, -1));
  return `<p class="mut small">Deleted in the last 90 days. Restoring brings it back on every phone.</p><div class="mini">${rs.slice(0, 150).map(({ e, r }) => `<div class="mrow"><span>${esc(ENT[e].label(r))}<small>${esc(ENT[e].t)} · deleted ${esc(new Date(r.updatedAt).toLocaleDateString([], { month: 'short', day: 'numeric' }))}${r.updatedBy && memberName(r.updatedBy) ? ' by ' + esc(memberName(r.updatedBy)) : ''}</small></span><button class="ghost sm" data-act="restore" data-e="${e}" data-id="${esc(r.id)}">Restore</button></div>`).join('') || '<p class="mut">Trash is empty.</p>'}</div>`;
}
ACT.restore = d => { save(d.e, { id: d.id, deleted: false }); toast('Restored'); };
function healthIssues() {
  const live = (e, id) => !id || !!get(e, id) && !get(e, id).deleted, out = [];
  const add = (label, items, fix) => { if (items.length) out.push({ label, n: items.length, fix: () => items.forEach(fix) }); };
  add('Transactions pointing at a deleted category', all('tx').filter(t => t.category && !live('category', t.category)), t => save('tx', { id: t.id, category: '' }, { quiet: true, noHook: true }));
  add('Transactions pointing at a deleted account', all('tx').filter(t => (t.account && !live('account', t.account)) || (t.toAccount && !live('account', t.toAccount))), t => save('tx', { id: t.id, account: live('account', t.account) ? t.account : '', toAccount: live('account', t.toAccount) ? t.toAccount : '' }, { quiet: true, noHook: true }));
  add('List items on a deleted list', all('item').filter(i => !live('list', i.list)), i => save('item', { id: i.id, deleted: true }, { quiet: true }));
  add('Prices for deleted products or stores', all('price').filter(p => !live('product', p.product) || !live('store', p.store)), p => save('price', { id: p.id, deleted: true }, { quiet: true }));
  add('Planned meals with a deleted recipe', all('meal').filter(m => !live('recipe', m.recipe)), m => save('meal', { id: m.id, deleted: true }, { quiet: true }));
  add('Fill-ups and trips for a deleted vehicle', [...all('fuel'), ...all('trip')].filter(x => x.vehicle && !live('vehicle', x.vehicle)), x => save(x._e, { id: x.id, deleted: true }, { quiet: true }));
  return out;
}
function healthTab() {
  AFTER.push(storageInfo);
  const iss = healthIssues(), photos = [];
  for (const e of Object.keys(ENT)) { const pf = ENT[e].f.filter(f => f.t === 'photo'); if (!pf.length) continue; for (const r of all(e)) { const sz = sum(pf, f => (r[f.k] || '').length); if (sz) photos.push({ e, r, sz, pf }); } }
  photos.sort(by(x => -x.sz));
  const counts = Object.keys(ENT).map(e => [ENT[e].p, all(e).length]).filter(x => x[1]).sort(by(x => -x[1]));
  return `<section class="card"><h3>Check for problems</h3>${iss.length ? `<div class="mini">${iss.map(i => `<div class="mrow"><span>${esc(i.label)}</span><b>${i.n}</b></div>`).join('')}</div><button class="btn" data-act="fixhealth">Fix all</button>` : '<p class="good small">Everything links up correctly.</p>'}</section>
  <section class="card"><h3>Storage on this phone</h3><p class="small" id="storeinfo">Checking…</p><button class="ghost" data-act="persist">Ask the browser to keep data</button></section>
  <section class="card"><h3>Photos · ${num(sum(photos, p => p.sz) / 1024, 0)} KB</h3><p class="mut small">Photos are already shrunk. Remove ones you no longer need to free space and speed up sync.</p><div class="mini">${photos.slice(0, 15).map(p => `<div class="mrow"><span>${esc(ENT[p.e].label(p.r))}<small>${esc(ENT[p.e].t)} · ${num(p.sz / 1024, 0)} KB</small></span><button class="ghost sm" data-act="rmphoto" data-e="${p.e}" data-id="${esc(p.r.id)}">Remove</button></div>`).join('') || '<p class="mut">No photos.</p>'}</div></section>
  <section class="card"><h3>Records by module</h3><div class="mini">${counts.map(([n, c]) => `<div class="mrow sub"><span>${esc(n)}</span><b>${c}</b></div>`).join('')}</div></section>`;
}
ACT.fixhealth = () => { healthIssues().forEach(i => i.fix()); render(); toast('Fixed'); };
ACT.rmphoto = async d => { if (!await confirmBox('Remove the photos from this record?', { ok: 'Remove' })) return; const patch = {}; ENT[d.e].f.filter(f => f.t === 'photo').forEach(f => patch[f.k] = ''); save(d.e, { id: d.id, ...patch }); };
SETTINGS_TABS.conflicts = () => {
  const cs = Object.entries(META.conflicts);
  if (!cs.length) return empty('No conflicts. When two people change the same thing on the same record before syncing, you choose here.');
  return cs.map(([id, c]) => `<section class="card"><h3>${esc(ENT[c.e]?.t || c.e)}: ${esc(ENT[c.e]?.label(c.mine) || id)}</h3>${c.fields.map(k => { const f = ENT[c.e]?.f.find(x => x.k === k) || { k, l: k, t: 'text' }; return `<fieldset class="pickf"><legend>${esc(f.l)}</legend><label class="tog"><input type="radio" name="cf_${esc(id)}_${esc(k)}" value="mine" checked><span>Yours: ${esc(cellText(f, c.mine[k]) || '—')}</span></label><label class="tog"><input type="radio" name="cf_${esc(id)}_${esc(k)}" value="theirs"><span>Theirs: ${esc(cellText(f, c.theirs[k]) || '—')}</span></label></fieldset>`; }).join('')}
    <div class="row2"><button class="btn" data-act="resolvepick" data-id="${esc(id)}">Save my choices</button><button class="ghost" data-act="resolve" data-id="${esc(id)}" data-w="combine">Combine automatically</button></div></section>`).join('');
};
ACT.resolvepick = d => {
  const c = META.conflicts[d.id]; if (!c) return;
  const body = { ...merge3(c.base, c.mine, c.theirs).merged };
  for (const k of c.fields) { const r = document.querySelector(`input[name="cf_${CSS.escape(d.id)}_${CSS.escape(k)}"]:checked`); body[k] = r && r.value === 'theirs' ? c.theirs[k] : c.mine[k]; }
  delete META.conflicts[d.id]; saveMeta('conflicts'); META.base[d.id] = c.theirs;
  const rec = { ...body, _e: c.e, id: d.id, version: Math.max(c.mine.version, c.theirs.version) + 1, updatedAt: new Date().toISOString(), updatedBy: me(), deviceId: META.deviceId };
  putLocal(rec); META.dirty[d.id] = c.e; cloudQueue(rec); render(); toast('Saved');
};
const _activity0 = SETTINGS_TABS.activity;
SETTINGS_TABS.activity = () => {
  const who = prefs().actWho || '', ms = all('member');
  const html = _activity0();
  const chips = `<div class="chips">${[['', 'Everyone'], ...ms.map(m => [m.id, m.name])].map(([id, n]) => `<button class="chip${who === id ? ' on' : ''}" aria-pressed="${who === id}" data-act="setp" data-k="actWho" data-v="${esc(id)}">${esc(n)}</button>`).join('')}</div>`;
  if (!who) return chips + html;
  const name = memberName(who);
  return chips + html.replace(/<div class="mrow">([\s\S]*?)<\/div>/g, (m0, inner) => inner.includes('by ' + esc(name) + ' ') ? m0 : '');
};
function newTab() {
  return `<section class="card"><h3>Made for your phone</h3><ul class="small">
  <li>Back goes to the screen you came from, and each screen remembers where you scrolled.</li>
  <li>Swipe left or right to change tabs. Pull down at the top to refresh. Swipe a sheet's handle down to close it.</li>
  <li>The + button hides while you scroll down so it never covers buttons.</li>
  <li>Quick expense: amount, tap a recent place, tap a category, save.</li>
  <li>Search everything from the magnifier. Type &gt;50 in any list to find amounts over $50.</li>
  <li>Eye button hides amounts in public.</li>
  <li>Choose your bottom tabs, text size and Home screen cards in Settings → Phone.</li>
  <li>Shopping lists get − and + buttons, tap-to-update prices, sort, copy and "usual items".</li>
  <li>Recipes open in a cook mode with big steps and the screen kept on.</li>
  <li>Undo on check-offs and quick actions. Trash keeps deletions for 90 days.</li>
  <li>Download the import template (.xlsx) from More or Settings → Data & sync, fill it in Excel or Google Sheets, and import the whole file at once.</li>
  </ul></section>`;
}

/* ---- checkout summary ---- */
const _checkout0 = ACT.checkout;
ACT.checkout = async d => {
  const L = get('list', d.id), planned = sum(all('item').filter(i => i.list === L.id && i.checked && !i.hidden), i => (i.est || 0) * (i.qty || 1)), before = all('tx').length;
  await _checkout0(d);
  const last = all('tx').filter(t => t.src === 'shop' && t.srcKey && t.srcKey.startsWith('shop:' + L.id)).sort(by(t => t.createdAt, -1))[0];
  if (last && all('tx').length > before) { save('list', { id: L.id, lastTrip: { date: last.date, planned, actual: last.amount } }, { quiet: true }); toast(`Spent ${money(last.amount)} vs ${money(planned)} planned (${last.amount > planned ? '+' : ''}${money(last.amount - planned)})`); render(); }
};
