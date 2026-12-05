/* ================= shared helpers used across modules ================= */
const weekStartOf = s => { const d = pd(s), w = (d.getDay() - (cfg().weekStart || 0) + 7) % 7; return addDays(s, -w); };
const productBase = p => p && p.size ? toBase(p.size, p.unit) : { dim: 'c', q: 1 };
const latestPrice = (pid, storeId) => all('price').filter(e => e.product === pid && (!storeId || e.store === storeId)).sort(by(e => e.date + e.createdAt, -1))[0] || null;
function unitPrice(entry) { const p = get('product', entry?.product); const b = productBase(p); return b.q ? entry.price / b.q : entry?.price || 0; }
const unitFmt = (cents, pid) => { const b = productBase(get('product', pid)); return (cents < 100 ? num(cents, 1) + '¢' : money(cents)) + '/' + BASE_LABEL[b.dim]; };
const findProduct = name => { const n = String(name || '').trim().toLowerCase(); if (!n) return null; const ps = all('product'); return ps.find(p => p.name.toLowerCase() === n) || ps.find(p => (p.group || '').toLowerCase() === n) || ps.find(p => n.includes(p.name.toLowerCase()) || p.name.toLowerCase().includes(n)) || null; };
/* cost of a quantity of something, from the price book */
function costOf(name, qty, unit) {
  const p = findProduct(name); if (!p) return 0;
  const e = latestPrice(p.id); if (!e) return 0;
  const need = toBase(qty, unit), pb = productBase(p);
  if (need.dim !== pb.dim) return e.price; // can't convert: assume one package
  return Math.round(e.price * need.q / (pb.q || 1));
}
function recipeCost(r) { if (!r) return 0; return sum(String(r.ingredients || '').split('\n').filter(l => l.trim()), l => { const g = parseIngredient(l); return costOf(g.name, g.qty, g.unit); }); }
function mealCost(m) { if (m.leftover) return 0; const r = get('recipe', m.recipe); return r ? Math.round(recipeCost(r) * (m.servings || r.servings || 1) / (r.servings || 1)) : 0; }
const groceryRemaining = () => { const c = catByRole('grocery'), cat = get('category', c); if (!cat) return null; const rg = periodRange(); const tg = catTarget(cat, rg), sp = catSpent(c, rg[0], rg[1]); return { cat, target: tg, spent: sp, left: tg - sp }; };

/* ================= 2. Shopping lists ================= */
const curList = () => { let l = get('list', prefs().curList); if (!l || l.deleted) l = all('list')[0] || null; return l; };
VIEWS.shop = () => {
  const lists = all('list'), L = curList();
  const chips = `<div class="chips scroll">${lists.map(l => `<button class="chip${L && l.id === L.id ? ' on' : ''}" data-act="pickList" data-id="${esc(l.id)}">${esc(l.name)} <span>${all('item').filter(i => i.list === l.id && !i.checked && !i.hidden).length}</span></button>`).join('')}<button class="chip add" data-act="add" data-e="list">+ New list</button></div>`;
  if (!L) return chips + empty('Make a list for groceries, the hardware store, or household stuff.', addBtn('list', 'Create a list'));
  const items = all('item').filter(i => i.list === L.id && !i.hidden);
  const open = items.filter(i => !i.checked).sort(by(i => (i.section || '~') + i.name.toLowerCase())), cart = items.filter(i => i.checked);
  const est = sum(open, i => (i.est || 0) * (i.qty || 1)), cartT = sum(cart, i => (i.est || 0) * (i.qty || 1));
  const cat = get('category', L.category) || get('category', catByRole('grocery'));
  const rg = periodRange(), left = cat ? catTarget(cat, rg) - catSpent(cat.id, rg[0], rg[1]) : null;
  const secs = groupBy(open, i => i.section || 'Other');
  const itemRow = i => `<div class="row item${i.checked ? ' done' : ''}"><label class="chk big"><input type="checkbox" data-ch="itemchk" data-id="${esc(i.id)}"${i.checked ? ' checked' : ''}><span class="sr">${esc(i.name)} in cart</span></label>
    <button class="rowmain" data-act="edit" data-e="item" data-id="${esc(i.id)}"><span class="t">${esc(i.name)}${i.recurring && i.recurring !== 'never' ? ' <span class="pill">staple</span>' : ''}</span><span class="s">${i.est && i.product && get('product', i.product)?.size ? esc(unitFmt(i.est / (productBase(get('product', i.product)).q || 1), i.product)) : ''}${i.member && memberName(i.member) ? ' · ' + esc(memberName(i.member)) : ''}${i.checked && i.checkedBy && memberName(i.checkedBy) ? ' · in cart by ' + esc(memberName(i.checkedBy)) : ''}</span></button>
    <span class="stepper"><button type="button" data-act="qty" data-id="${esc(i.id)}" data-d="-1" aria-label="One less ${esc(i.name)}">−</button><b>${num(i.qty || 1)}</b><button type="button" data-act="qty" data-id="${esc(i.id)}" data-d="1" aria-label="One more ${esc(i.name)}">+</button></span>
    <button class="amt pricebtn" data-act="itemprice" data-id="${esc(i.id)}" aria-label="Update price for ${esc(i.name)}">${i.est ? money(i.est * (i.qty || 1)) : 'price?'}</button></div>`;
  return chips + `
  ${L.lastTrip ? `<p class="mut small">Last trip ${fmtDate(L.lastTrip.date)}: spent ${money(L.lastTrip.actual)} vs ${money(L.lastTrip.planned)} planned.</p>` : ''}
  <section class="card stats3">${stat('To buy', money(est))}${stat('In cart', money(cartT))}${cat ? stat(cat.name + ' left', money(left), left - est - cartT < 0 ? 'bad' : '') : stat('Store', esc(get('store', L.store)?.name || 'Any'))}</section>
  ${cat && left - est - cartT < 0 ? `<p class="bad small">This list is ${money(est + cartT - left)} more than what's left in ${esc(cat.name)}.</p>` : ''}
  ${CLOUD.on && all('member').length > 1 ? `<p class="mut small">Live: check-offs show on everyone's phone within seconds.</p>` : ''}
  ${bestStoreCard(L, items)}
  <form class="additem" data-list="${esc(L.id)}"><input id="newitem" list="prodnames" placeholder="Add an item" aria-label="Item name" autocomplete="off"><input id="newqty" type="number" inputmode="decimal" value="1" min="0" step="any" aria-label="Quantity"><button class="btn" data-act="additem">Add</button></form>
  <datalist id="prodnames">${all('product').map(p => `<option value="${esc(p.name)}">`).join('')}</datalist>
  ${(() => { const us = usualItems(L); return us.length ? `<div class="chips scroll usual"><span class="mut small">Usually buy:</span>${us.map(p => `<button class="chip add" data-act="addusual" data-id="${esc(p.id)}">+ ${esc(p.name)}</button>`).join('')}</div>` : ''; })()}
  <div class="chips">${[['aisle', 'By aisle'], ['name', 'A–Z'], ['price', 'Price']].map(([k, l]) => `<button class="chip${(prefs().listSort || 'aisle') === k ? ' on' : ''}" aria-pressed="${(prefs().listSort || 'aisle') === k}" data-act="listsort" data-s="${k}">${l}</button>`).join('')}</div>
  ${(prefs().listSort || 'aisle') !== 'aisle' ? `<div class="rows">${[...open].sort(prefs().listSort === 'price' ? by(i => (i.est || 0) * (i.qty || 1), -1) : by(i => i.name.toLowerCase())).map(itemRow).join('')}</div>` : Object.keys(secs).sort(by(s => { const o = aisleOrder(L.store).indexOf(s.toLowerCase()); return (o < 0 ? 900 : o) + s.toLowerCase(); })).map(s => `<h4 class="sec">${esc(s)}</h4><div class="rows">${secs[s].map(itemRow).join('')}</div>`).join('') || '<p class="mut">Everything is in the cart.</p>'}
  ${cart.length ? `<h4 class="sec">In cart · ${money(cartT)}</h4><div class="rows">${cart.map(itemRow).join('')}</div>` : ''}
  <div class="listfoot"><button class="btn" data-act="checkout" data-id="${esc(L.id)}"${cart.length ? '' : ' disabled'}>Check out</button><button class="ghost" data-act="nav" data-r="prices">Shop mode</button>${cart.length ? `<button class="ghost" data-act="clearchecked" data-id="${esc(L.id)}">Clear checked</button>` : ''}<button class="ghost" data-act="copylist" data-id="${esc(L.id)}">Copy list</button><button class="ghost" data-act="arrange" data-id="${esc(L.id)}">Aisle order</button><button class="ghost" data-act="edit" data-e="list" data-id="${esc(L.id)}">List settings</button></div>`;
};
ACT.pickList = d => { setPref('curList', d.id); render(); };
ACT.additem = (d, el) => {
  const f = el.closest('form'), name = $('#newitem', f).value.trim(), qty = +$('#newqty', f).value || 1; if (!name) return;
  const L = get('list', f.dataset.list), p = findProduct(name), e = p ? (latestPrice(p.id, L.store) || latestPrice(p.id)) : null;
  save('item', { list: L.id, name: p && p.name.toLowerCase() === name.toLowerCase() ? p.name : name, qty, product: p?.id || '', est: e?.price || 0, section: p?.section || '', member: me(), checked: false, recurring: 'never' });
  setTimeout(() => $('#newitem')?.focus(), 30);
};
ON.itemchk = (d, el) => save('item', { id: d.id, checked: el.checked });
ACT.checkout = async d => {
  const L = get('list', d.id), cart = all('item').filter(i => i.list === L.id && i.checked && !i.hidden), est = sum(cart, i => (i.est || 0) * (i.qty || 1));
  const v = await askForm('Check out', [F('total', 'Receipt total', 'money', { req: 1 }), F('date', 'Date', 'date', { req: 1 }), F('account', 'Paid from', 'ref', { ref: 'account', remember: 1 }), F('category', 'Category', 'ref', { ref: 'category' }), F('store', 'Store', 'ref', { ref: 'store' }), F('prices', 'Save item prices to the price book', 'bool', { def: true })],
    { total: est, date: today(), account: prefs().last_tx_account || all('account')[0]?.id, category: L.category || catByRole('grocery'), store: L.store }, { intro: `<p class="mut">${cart.length} items, estimated ${money(est)}.</p>`, ok: 'Record purchase' });
  if (!v) return;
  postTx('shop', L.id + ':' + uid(), { kind: 'expense', amount: v.total, date: v.date, account: v.account, category: v.category, payee: get('store', v.store)?.name || L.name, memo: cart.length + ' items from ' + L.name });
  for (const i of cart) {
    if (v.prices && v.store && i.product && i.est) { const last = latestPrice(i.product, v.store); if (!last || last.price !== i.est || last.date !== v.date) save('price', { product: i.product, store: v.store, price: i.est, date: v.date, src: 'checkout' }, { quiet: true }); }
    if (i.recurring && i.recurring !== 'never') save('item', { id: i.id, checked: false, hidden: true, nextAdd: addDays(v.date, { week: 7, '2 weeks': 14, month: 30 }[i.recurring] || 7) }, { quiet: true });
    else save('item', { id: i.id, deleted: true }, { quiet: true });
  }
  render(); toast('Purchase recorded: ' + money(v.total));
};
function restockStaples() { all('item').filter(i => i.hidden && i.nextAdd && i.nextAdd <= today()).forEach(i => save('item', { id: i.id, hidden: false, checked: false }, { quiet: true })); }

/* ================= 7. Price check while shopping ================= */
let PSEL = null;
const curStore = () => get('store', prefs().curStore) || all('store')[0] || null;
VIEWS.prices = () => {
  const tb = tab('prices', 'shop');
  const bar = tabsBar('prices', [['shop', 'Shop mode'], ['book', 'Price book'], ['entries', 'Prices'], ['stores', 'Stores']], tb);
  if (tb === 'book') return bar + listView('products', 'product', all('product'), { trail: p => { const e = latestPrice(p.id); return e ? `<span class="amt">${money(e.price)}<small>${esc(unitFmt(unitPrice(e), p.id))}</small></span>` : ''; }, sorts: [['Name', p => p.name.toLowerCase(), 1], ['Group', p => (p.group || '~') + p.name, 1]] });
  if (tb === 'entries') return bar + listView('prices', 'price', all('price'), {});
  if (tb === 'stores') return bar + listView('stores', 'store', all('store'), {});
  const S = curStore(), L = curList(), p = PSEL ? get('product', PSEL) : null;
  const cart = L ? all('item').filter(i => i.list === L.id && i.checked && !i.hidden) : [];
  return bar + `
  <div class="shopbar"><label class="field"><span>Store</span><select data-ch="pickStore">${all('store').map(s => `<option value="${esc(s.id)}"${S && s.id === S.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}<option value="__new">+ Add a store…</option></select></label>
    <label class="field"><span>Cart list</span><select data-ch="pickListSel">${all('list').map(l => `<option value="${esc(l.id)}"${L && l.id === L.id ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label></div>
  <div class="scan"><input id="psearch" list="prodnames2" placeholder="Search or type a barcode" value="${p ? esc(p.name) : ''}" aria-label="Find a product" data-ch="psearch" autocomplete="off">
    <label class="btn ghost file" title="Scan a barcode from a photo">Scan<input type="file" accept="image/*" capture="environment" data-ch="pscan" hidden></label></div>
  <datalist id="prodnames2">${all('product').map(x => `<option value="${esc(x.name)}">${esc([x.brand, x.size ? x.size + ' ' + x.unit : ''].filter(Boolean).join(' '))}</option>`).join('')}</datalist>
  ${p ? priceCard(p, S, L) : `<p class="mut">Find an item to see its price here and at your other stores, cheaper alternatives, and what it does to your budget.</p>`}
  ${L ? `<section class="card"><h3>${esc(L.name)} cart · ${money(sum(cart, i => (i.est || 0) * (i.qty || 1)))}</h3>${cart.length ? `<div class="mini">${cart.map(i => `<div class="mrow"><span>${esc(i.name)}<small>${num(i.qty || 1)} × ${money(i.est)}</small></span><b>${money((i.est || 0) * (i.qty || 1))}</b></div>`).join('')}</div>` : '<p class="mut">Nothing in the cart yet.</p>'}<button class="ghost wide" data-act="nav" data-r="shop">Open list</button></section>` : ''}`;
};
function priceCard(p, S, L) {
  const here = S ? latestPrice(p.id, S.id) : null, hist = all('price').filter(e => e.product === p.id && (!S || e.store === S.id));
  const usual = median(hist.map(e => e.price)), up = here ? unitPrice(here) : null;
  const others = all('store').filter(s => !S || s.id !== S.id).map(s => ({ s, e: latestPrice(p.id, s.id) })).filter(x => x.e).sort(by(x => x.e.price));
  const alts = p.group ? all('product').filter(x => x.id !== p.id && (x.group || '').toLowerCase() === p.group.toLowerCase()).map(x => { const e = (S && latestPrice(x.id, S.id)) || latestPrice(x.id); return e ? { x, e, u: unitPrice(e) } : null; }).filter(Boolean).sort(by(a => a.u)) : [];
  const cheaper = up != null ? alts.filter(a => a.u < up) : alts;
  const g = groceryRemaining(), cart = L ? sum(all('item').filter(i => i.list === L.id && i.checked && !i.hidden), i => (i.est || 0) * (i.qty || 1)) : 0;
  const price = here?.price || latestPrice(p.id)?.price || 0, days = Math.max(1, diffDays(today(), nextPayday()));
  const after = g ? (g.spent + cart + price) / (g.target || 1) : null;
  return `<section class="card pc">
    <h3>${esc(p.name)}${p.brand ? ` <span class="mut">${esc(p.brand)}</span>` : ''}</h3><p class="mut small">${p.size ? num(p.size, 2) + ' ' + esc(p.unit) : 'size not set'}${p.group ? ' · group: ' + esc(p.group) : ''}${p.barcode ? ' · ' + esc(p.barcode) : ''}</p>
    <div class="stats3">${stat(S ? 'Here' : 'Last seen', here ? money(here.price) : '—', '')}${stat('Unit price', here ? esc(unitFmt(up, p.id)) : '—')}${stat('Usual', usual ? money(usual) : '—', here && usual ? (here.price > usual * 1.05 ? 'bad' : here.price < usual * 0.95 ? 'good' : '') : '')}</div>
    ${here && usual ? `<p class="small ${here.price > usual * 1.05 ? 'bad' : here.price < usual * 0.95 ? 'good' : 'mut'}">${here.price > usual * 1.05 ? `${pct(here.price / usual - 1)} above its usual price` : here.price < usual * 0.95 ? `${pct(1 - here.price / usual)} below its usual price — a good time to stock up` : 'About its usual price'} · seen ${fmtDate(here.date)}${here.sale ? ' on sale' : ''}</p>` : ''}
    ${g ? `<div class="impact ${after > 1 ? 'bad' : after > 0.85 ? 'warn' : ''}">Adding this puts <b>${esc(g.cat.name)}</b> at <b>${pct(after)}</b> with ${days} ${days === 1 ? 'day' : 'days'} to payday.</div>` : ''}
    ${cheaper.length ? `<h4>Cheaper alternatives</h4><div class="mini">${cheaper.slice(0, 4).map(a => `<button class="mrow" data-act="psel" data-id="${esc(a.x.id)}"><span>${esc(a.x.name)}${a.x.brand ? ' · ' + esc(a.x.brand) : ''}<small>${esc(get('store', a.e.store)?.name || '')} · ${esc(unitFmt(a.u, a.x.id))}${up ? ' · saves ' + pct(1 - a.u / up) + ' per ' + BASE_LABEL[productBase(a.x).dim] : ''}</small></span><b>${money(a.e.price)}</b></button>`).join('')}</div>` : p.group ? '<p class="mut small">This is the cheapest known option in its group.</p>' : '<p class="mut small">Give this product a generic group (e.g. "milk") to compare alternatives.</p>'}
    ${others.length ? `<h4>At your other stores</h4><div class="mini">${others.map(o => `<div class="mrow"><span>${esc(o.s.name)}<small>${fmtDate(o.e.date)} · ${esc(unitFmt(unitPrice(o.e), p.id))}</small></span><b class="${here && o.e.price < here.price ? 'pos' : ''}">${money(o.e.price)}</b></div>`).join('')}</div>` : ''}
    ${priceExtras(p, S)}
    <div class="pcact"><div class="pre"><span>$</span><input id="pcprice" inputmode="decimal" value="${centsToInput(price) || ''}" aria-label="Shelf price"></div><input id="pcqty" type="number" value="1" min="0" step="any" inputmode="decimal" aria-label="Quantity">
      <label class="tog"><input type="checkbox" id="pcsale"><span>Sale</span></label></div>
    <div class="row2"><button class="btn" data-act="pcadd" data-id="${esc(p.id)}"${L ? '' : ' disabled'}>Add to cart</button><button class="ghost" data-act="pclog" data-id="${esc(p.id)}"${S ? '' : ' disabled'}>Log shelf price</button><button class="ghost" data-act="edit" data-e="product" data-id="${esc(p.id)}">Edit</button></div>
    <p class="mut small">Prices come from what you and your household log. Last updated ${here ? fmtDate(here.date) : 'never at this store'}.</p></section>`;
}
ON.pickStore = async (d, el) => { if (el.value === '__new') { openForm('store', {}, { onSaved: r => { setPref('curStore', r.id); render(); } }); return; } setPref('curStore', el.value); render(); };
ON.pickListSel = (d, el) => { setPref('curList', el.value); render(); };
ON.psearch = (d, el) => {
  const q = el.value.trim(); if (!q) { PSEL = null; render(); return; }
  const p = all('product').find(x => x.barcode && x.barcode === q) || findProduct(q);
  if (p) { PSEL = p.id; render(); return; }
  openForm('product', {}, { defaults: /^\d{6,14}$/.test(q) ? { barcode: q } : { name: q }, title: 'New product', onSaved: r => { PSEL = r.id; render(); } });
};
ON.pscan = async (d, el) => {
  const f = el.files?.[0]; if (!f) return;
  if (!('BarcodeDetector' in window)) { toast('This browser can\'t read barcodes. Type the number under the bars instead.'); return; }
  try {
    const bmp = await createImageBitmap(f), codes = await new window.BarcodeDetector().detect(bmp);
    if (!codes.length) { toast('No barcode found. Try a closer, sharper photo.'); return; }
    $('#psearch').value = codes[0].rawValue; ON.psearch({}, $('#psearch'));
  } catch { toast('Could not read that photo'); }
};
ACT.psel = d => { PSEL = d.id; render(); };
ACT.pcadd = d => {
  const L = curList(), p = get('product', d.id), price = toCents($('#pcprice').value), qty = +$('#pcqty').value || 1, S = curStore();
  const ex = all('item').find(i => i.list === L.id && i.product === p.id && !i.hidden);
  if (ex) save('item', { id: ex.id, checked: true, est: price, qty });
  else save('item', { list: L.id, name: p.name, product: p.id, est: price, qty, section: p.section || '', checked: true, member: me(), recurring: 'never' });
  if (S && price && $('#pcsale')?.checked !== undefined) { const last = latestPrice(p.id, S.id); if (!last || last.price !== price) save('price', { product: p.id, store: S.id, price, date: today(), sale: $('#pcsale').checked, src: 'manual' }, { quiet: true }); }
  toast(p.name + ' added to cart');
};
ACT.pclog = d => { const S = curStore(), price = toCents($('#pcprice').value); if (!price) { toast('Enter the shelf price'); return; } save('price', { product: d.id, store: S.id, price, date: today(), sale: $('#pcsale').checked, src: 'manual' }); toast('Price logged'); };

/* ================= 6. Meal planning ================= */
let mealWeek = 0;
VIEWS.meals = () => {
  const tb = tab('meals', 'plan');
  const bar = tabsBar('meals', [['plan', 'Plan'], ['recipes', 'Recipes'], ['pantry', 'Pantry'], ['lunch', 'Lunches'], ['history', 'History'], ['waste', 'Food waste']], tb);
  const xx = xtab('meals', tb); if (xx != null) return bar + xx;
  if (tb === 'pantry') {
    const pant = all('inv').filter(i => /pantry|fridge|freezer/i.test(i.room || ''));
    const soon = pant.filter(i => i.expires && diffDays(today(), i.expires) <= 5).sort(by(i => i.expires));
    const ideas = soon.map(i => ({ i, rs: all('recipe').filter(r => String(r.ingredients || '').toLowerCase().includes(i.name.toLowerCase().split(' ').pop())) }));
    return bar + `${soon.length ? `<section class="card"><h3>Use it up</h3><div class="mini">${ideas.map(x => `<div class="mrow"><span>${esc(x.i.name)}<small>${relDays(x.i.expires)}${x.rs.length ? ' · try ' + esc(x.rs.map(r => r.name).join(', ')) : ''}</small></span></div>`).join('')}</div></section>` : ''}
    <div class="row2"><button class="btn" data-act="checkin">Check in groceries</button></div><p class="mut small">Pantry, fridge and freezer items live in Home inventory. Their quantities are subtracted when you generate a grocery list.</p>` + listView('pantry', 'inv', pant, { addLabel: 'Add pantry item', addDef: { room: 'Pantry', category: 'Food' }, filters: [['All', () => true], ['Pantry', i => /pantry/i.test(i.room)], ['Fridge', i => /fridge/i.test(i.room)], ['Freezer', i => /freezer/i.test(i.room)]], badge: i => i.frozenOn ? ` <span class="pill${diffDays(i.frozenOn, today()) > 90 ? ' warn' : ''}">frozen ${Math.round(diffDays(i.frozenOn, today()) / 7)} wk</span>` : i.expires && diffDays(today(), i.expires) <= 3 ? ` <span class="pill warn">${relDays(i.expires)}</span>` : '', trail: i => `<button class="ghost sm" data-act="toss" data-id="${esc(i.id)}">Toss</button>`, sorts: [['Use first', i => i.expires || i.frozenOn || '9', 1], ['Name', i => i.name.toLowerCase(), 1]] });
  }
  const ws = addDays(weekStartOf(today()), mealWeek * 7), days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(ws, i)), slots = ['breakfast', 'lunch', 'dinner'];
  const meals = all('meal').filter(m => m.date >= ws && m.date <= days[6]), recs = all('recipe').sort(by(r => r.name.toLowerCase()));
  const cost = sum(meals, mealCost), g = groceryRemaining();
  return bar + `<div class="period"><button class="ghost" data-act="mweek" data-d="-1" aria-label="Previous week">‹</button><b>Week of ${fmtDate(ws)}</b><button class="ghost" data-act="mweek" data-d="1" aria-label="Next week">›</button></div>
  <section class="card stats3">${stat('Meals planned', meals.length)}${stat('Est. food cost', money(cost, { whole: 1 }))}${g ? stat(g.cat.name + ' left', money(g.left, { whole: 1 }), cost > g.left ? 'bad' : '') : ''}</section>
  ${recs.length ? '' : `<p class="mut">Add a few recipes first.</p>`}
  <div class="week">${days.map(d => `<div class="dayplan${d === today() ? ' now' : ''}"><h4>${fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' })}</h4>${slots.map(sl => { const m = meals.find(x => x.date === d && x.slot === sl); return `<label class="slot"><span>${sl}${m && m.leftover ? '<br><small>leftovers</small>' : ''}</span><select data-ch="mealset" data-d="${d}" data-s="${sl}" data-id="${esc(m?.id || '')}"><option value="">—</option>${recs.map(r => `<option value="${esc(r.id)}"${m && m.recipe === r.id ? ' selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>`; }).join('')}</div>`).join('')}</div>
  <div class="listfoot"><button class="btn" data-act="genlist" data-ws="${ws}"${meals.length ? '' : ' disabled'}>Generate grocery list</button><button class="ghost" data-act="budgetplan" data-ws="${ws}">Fill dinners on a budget</button><button class="ghost" data-act="leftovers" data-ws="${ws}">Plan leftovers</button><button class="ghost" data-act="copyweek" data-ws="${ws}">Copy last week</button><button class="ghost" data-act="weektext" data-ws="${ws}">Copy as text</button>${addBtn('recipe', 'New recipe')}</div>`;
};
ACT.mweek = d => { mealWeek += +d.d; render(); };
ON.mealset = (d, el) => {
  if (!el.value) { if (d.id) remove('meal', d.id, { silent: true }); render(); return; }
  const r = get('recipe', el.value); save('meal', { id: d.id || undefined, date: d.d, slot: d.s, recipe: r.id, servings: r.servings || 4 });
};
function groceryNeeds(ws) {
  const meals = all('meal').filter(m => m.date >= ws && m.date <= addDays(ws, 6)), need = {};
  for (const m of meals) {
    if (m.leftover) continue;
    const r = get('recipe', m.recipe); if (!r) continue; const k = (m.servings || r.servings || 1) / (r.servings || 1);
    for (const l of String(r.ingredients || '').split('\n').filter(x => x.trim())) {
      const g = parseIngredient(l), b = toBase(g.qty * k, g.unit), key = g.name.toLowerCase() + '|' + b.dim;
      need[key] = need[key] || { name: g.name, dim: b.dim, q: 0, unit: g.unit, recipes: new Set() }; need[key].q += b.q; need[key].recipes.add(r.name);
    }
  }
  const pantry = all('inv').filter(i => /pantry|fridge|freezer/i.test(i.room || ''));
  return Object.values(need).map(n => {
    const have = sum(pantry.filter(i => i.name.toLowerCase().includes(n.name.toLowerCase()) || n.name.toLowerCase().includes(i.name.toLowerCase())).map(i => toBase(i.qty || 0, i.unit)).filter(b => b.dim === n.dim), b => b.q);
    const left = Math.max(0, n.q - have), u = UNITS[n.unit.toLowerCase()];
    const qtyIn = u && u[0] === n.dim ? left / u[1] : left;
    const p = findProduct(n.name), pb = productBase(p), e = p ? latestPrice(p.id) : null;
    const packs = p && pb.dim === n.dim && pb.q ? Math.max(1, Math.ceil(left / pb.q)) : 1;
    return { ...n, have, left, qtyIn: Math.round(qtyIn * 100) / 100, product: p, packs, est: e ? e.price : 0 };
  }).filter(n => n.left > 0.0001).sort(by(n => (n.product?.section || '~') + n.name));
}
ACT.genlist = async d => {
  const needs = groceryNeeds(d.ws), total = sum(needs, n => n.est * n.packs), g = groceryRemaining();
  const lists = all('list');
  const m = openModal(`<h2>Grocery list for the week</h2><p class="mut">${needs.length} items after subtracting what's in the pantry · about ${money(total)}${g ? ` · ${esc(g.cat.name)} has ${money(g.left)} left` : ''}</p>
    ${g && total > g.left ? `<p class="bad">That's ${money(total - g.left)} more than your grocery budget has left.</p>` : ''}
    <div class="mini">${needs.map(n => `<div class="mrow"><span>${esc(n.product ? n.product.name : n.name)}<small>${num(n.qtyIn, 2)} ${esc(n.unit)}${n.have ? ' (have some)' : ''}${n.product ? ' · ' + n.packs + ' pkg' : ''}</small></span><b>${n.est ? money(n.est * n.packs) : '—'}</b></div>`).join('')}</div>
    <div class="field"><label for="glist">Add to list</label><select id="glist">${lists.map(l => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('')}<option value="__new">New list: Groceries, week of ${fmtDate(d.ws)}</option></select></div>
    <div class="actions"><span></span><button class="ghost" data-act="close">Cancel</button><button class="btn" id="gok">Add ${needs.length} items</button></div>`);
  $('#gok', m).onclick = () => {
    let lid = $('#glist', m).value;
    if (lid === '__new') lid = save('list', { name: 'Groceries, week of ' + fmtDate(d.ws), category: catByRole('grocery'), store: prefs().curStore || '' }, { quiet: true }).id;
    const existing = all('item').filter(i => i.list === lid && !i.checked && !i.hidden);
    for (const n of needs) {
      const nm = n.product ? n.product.name : n.name, ex = existing.find(i => i.name.toLowerCase() === nm.toLowerCase());
      const qty = n.product ? n.packs : n.qtyIn;
      if (ex) save('item', { id: ex.id, qty: (ex.qty || 0) + qty }, { quiet: true });
      else save('item', { list: lid, name: nm, qty, product: n.product?.id || '', est: n.est, section: n.product?.section || '', member: me(), checked: false, recurring: 'never' }, { quiet: true });
    }
    setPref('curList', lid); closeModal(); go('shop'); toast(needs.length + ' items added');
  };
};

/* ================= 4. Cars, 8. Gas, 9. Mileage ================= */
const odo = vid => { const v = get('vehicle', vid); return Math.max(v?.odometer || 0, ...all('fuel').filter(f => f.vehicle === vid).map(f => f.odometer || 0), ...all('trip').filter(t => t.vehicle === vid).map(t => t.endOdo || 0)); };
const tripMiles = t => t.miles || (t.endOdo && t.startOdo ? Math.max(0, t.endOdo - t.startOdo) : 0);
function mpgStats(vid) {
  const fills = all('fuel').filter(f => f.vehicle === vid && f.odometer).sort(by(f => f.odometer));
  let lastFull = null, gal = 0, miles = 0, gtot = 0; const seg = [];
  for (const f of fills) { gal += f.gallons || 0; if (f.full !== false) { if (lastFull != null && gal > 0) { const m = f.odometer - lastFull; seg.push({ date: f.date, mpg: m / gal }); miles += m; gtot += gal; } lastFull = f.odometer; gal = 0; } }
  const avg = gtot ? miles / gtot : 0, last = seg.length ? seg[seg.length - 1].mpg : 0;
  const span = fills.length > 1 ? fills[fills.length - 1].odometer - fills[0].odometer : 0;
  const cpm = span ? sum(fills.slice(1), f => f.total) / span : 0;
  return { seg, avg, last, lastDate: seg.length ? seg[seg.length - 1].date : '', drop: seg.length >= 3 && last < avg * 0.85, cpm };
}
function maintDue(m) {
  const cur = odo(m.vehicle), ml = m.everyMiles ? (m.lastMiles || 0) + m.everyMiles - cur : null, dd = m.everyMonths && m.lastDate ? diffDays(today(), addMonths(m.lastDate, m.everyMonths)) : null;
  const over = (ml != null && ml < 0) || (dd != null && dd < 0), soon = over || (ml != null && ml <= 500) || (dd != null && dd <= 14);
  const parts = []; if (ml != null) parts.push(ml < 0 ? num(-ml, 0) + ' mi overdue' : 'in ' + num(ml, 0) + ' mi'); if (dd != null) parts.push(dd < 0 ? (-dd) + ' days overdue' : 'in ' + dd + ' days');
  return { over, soon, ml, dd, text: parts.length ? 'due ' + parts.join(' / ') : 'set a last-done reading' };
}
const maintDueText = m => maintDue(m).text;
function ownership(vid) {
  const from = addDays(today(), -365), v = get('vehicle', vid);
  const fuel = sum(all('fuel').filter(f => f.vehicle === vid && f.date >= from), f => f.total), rep = sum(all('repair').filter(r => r.vehicle === vid && r.status === 'Done' && (r.doneDate || r.updatedAt.slice(0, 10)) >= from), r => r.actual);
  const ins = v?.premium || 0, loanInt = sum(all('loan').filter(l => l.vehicle === vid), l => Math.round(l.balance * l.apr / 100));
  const fills = all('fuel').filter(f => f.vehicle === vid && f.date >= from).sort(by(f => f.odometer)), miles = fills.length > 1 ? fills[fills.length - 1].odometer - fills[0].odometer : 0;
  const total = fuel + rep + ins + loanInt; return { fuel, rep, ins, loanInt, total, monthly: Math.round(total / 12), perMile: miles ? total / miles : 0 };
}
VIEWS.vehicles = () => {
  const tb = tab('vehicles', 'cars');
  const bar = tabsBar('vehicles', [['cars', 'Vehicles'], ['maint', 'Maintenance'], ['service', 'Service history'], ['tires', 'Tires'], ['docs', 'Documents'], ['sched', 'Who has the car'], ['commute', 'Commute']], tb);
  const xx = xtab('vehicles', tb); if (xx != null) return bar + xx;
  if (tb === 'maint') return bar + listView('maint', 'maint', all('maint'), { sorts: [['Due soonest', m => { const d = maintDue(m); return Math.min(d.ml ?? 1e9, (d.dd ?? 1e9) * 30); }, 1], ['Task', m => m.task, 1]], badge: m => maintDue(m).over ? ' <span class="pill bad">overdue</span>' : maintDue(m).soon ? ' <span class="pill warn">soon</span>' : '', trail: m => `<button class="ghost sm" data-act="maintdone" data-id="${esc(m.id)}">Done</button>` });
  if (tb === 'service') return bar + listView('service', 'repair', all('repair').filter(r => r.target === 'Vehicle'), { addLabel: 'Log a repair', addDef: { target: 'Vehicle', status: 'Done' } });
  const vs = all('vehicle');
  return bar + (vs.length ? vs.map(v => {
    const mp = mpgStats(v.id), ow = ownership(v.id), due = all('maint').filter(m => m.vehicle === v.id).map(m => ({ m, d: maintDue(m) })).filter(x => x.d.soon);
    return `<section class="card veh">${v.photo ? `<img src="${esc(v.photo)}" alt="" class="vimg">` : ''}<h3>${esc(v.name)} <span class="mut">${esc([v.year, v.make, v.model].filter(Boolean).join(' '))}</span></h3>
      <div class="stats3">${stat('Odometer', num(odo(v.id), 0))}${stat('MPG', mp.avg ? num(mp.avg) : '—')}${stat('Cost / mile', ow.perMile ? money(ow.perMile) : '—')}</div>
      <div class="mini"><div class="mrow"><span>Cost to own, last 12 months<small>fuel ${money(ow.fuel, { whole: 1 })} · repairs ${money(ow.rep, { whole: 1 })} · insurance ${money(ow.ins, { whole: 1 })} · loan interest ${money(ow.loanInt, { whole: 1 })}</small></span><b>${money(ow.monthly, { whole: 1 })}/mo</b></div>
      ${v.insRenew ? `<div class="mrow"><span>Insurance${v.insurer ? ' · ' + esc(v.insurer) : ''}</span><b>${fmtDate(v.insRenew)}</b></div>` : ''}${v.regDue ? `<div class="mrow"><span>Registration</span><b>${fmtDate(v.regDue)}</b></div>` : ''}
      ${due.map(x => `<div class="mrow ${x.d.over ? 'bad' : 'warn'}"><span>${esc(x.m.task)}</span><b>${esc(x.d.text)}</b></div>`).join('')}</div>${sellOrKeep(v)}
      <div class="row2"><button class="btn" data-act="add" data-e="fuel" data-def='${esc(JSON.stringify({ vehicle: v.id }))}'>Log fill-up</button><button class="ghost" data-act="add" data-e="trip" data-def='${esc(JSON.stringify({ vehicle: v.id, startOdo: odo(v.id) }))}'>Log trip</button><button class="ghost" data-act="odoupd" data-id="${esc(v.id)}">Odometer</button><button class="ghost" data-act="vhistory" data-id="${esc(v.id)}">History</button><button class="ghost" data-act="recall" data-id="${esc(v.id)}">Recalls</button><button class="ghost" data-act="edit" data-e="vehicle" data-id="${esc(v.id)}">Edit</button></div></section>`;
  }).join('') : empty('Add your cars to track fuel, mileage, maintenance and the real cost of owning them.')) + `<div class="listfoot">${addBtn('vehicle')}${addBtn('maint', 'Add maintenance item')}</div>`;
};
ACT.maintdone = async d => {
  const m = get('maint', d.id), v = await askForm('Mark ' + m.task + ' done', [F('miles', 'Odometer', 'num', { req: 1 }), F('date', 'Date', 'date', { req: 1 }), F('cost', 'Cost (optional)', 'money'), F('account', 'Paid from', 'ref', { ref: 'account' })], { miles: odo(m.vehicle), date: today() }, { ok: 'Save' });
  if (!v) return;
  save('maint', { id: m.id, lastMiles: v.miles, lastDate: v.date });
  if (v.cost) save('repair', { title: m.task, target: 'Vehicle', vehicle: m.vehicle, status: 'Done', actual: v.cost, est: v.cost, priority: 'Soon', doneDate: v.date, account: v.account });
};
let gasVeh = '';
VIEWS.gas = () => {
  const vs = all('vehicle'); if (!vs.length) return empty('Add a vehicle first.', addBtn('vehicle'));
  const v = get('vehicle', gasVeh) || vs[0], mp = mpgStats(v.id), fills = all('fuel').filter(f => f.vehicle === v.id);
  const gcat = get('category', catByRole('gas')), rg = periodRange();
  const stations = Object.entries(groupBy(all('fuel').filter(f => f.station && f.ppg), f => f.station.trim())).map(([s, fs]) => ({ s, avg: sum(fs, f => f.ppg) / fs.length, last: fs.sort(by(f => f.date, -1))[0] })).sort(by(x => x.avg));
  const chart = mp.seg.length < 2 ? '' : lineChart('mpg', { labels: mp.seg.map(s => fmtDate(s.date)), series: [{ name: 'MPG', vals: mp.seg.map(s => Math.round(s.mpg * 10) / 10) }], ref: Math.round(mp.avg * 10) / 10, refLabel: 'avg', dots: 1, h: 170, yfmt: v => num(v), title: 'MPG by fill-up' });
  return `<div class="chips">${vs.map(x => `<button class="chip${x.id === v.id ? ' on' : ''}" data-act="gasveh" data-id="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>
  <section class="card stats3">${stat('Average MPG', mp.avg ? num(mp.avg) : '—')}${stat('Last fill-up', mp.last ? num(mp.last) + ' MPG' : '—', mp.drop ? 'bad' : '')}${stat('Fuel / mile', mp.cpm ? money(mp.cpm) : '—')}</section>
  ${mp.drop ? `<p class="bad small">MPG fell more than 15% below average. Check tire pressure, air filter and brakes.</p>` : ''}
  ${gcat ? `<section class="card">${meters([{ label: gcat.name + ' this ' + (cfg().budgetMode === 'payperiod' ? 'period' : 'month'), val: catSpent(gcat.id, rg[0], rg[1]), max: catTarget(gcat, rg) }])}</section>` : ''}
  ${chart ? `<section class="card">${chart}</section>` : '<p class="mut small">Log two full-tank fill-ups to see MPG.</p>'}
  ${stations.length ? `<section class="card"><h3>Stations, cheapest on average</h3><div class="mini">${stations.slice(0, 6).map(x => `<div class="mrow"><span>${esc(x.s)}<small>last ${fmtDate(x.last.date)} · $${num(x.last.ppg, 3)}</small></span><b>$${num(x.avg, 3)}</b></div>`).join('')}</div></section>` : ''}
  ${listView('fuel', 'fuel', fills, { addLabel: 'Log fill-up', addDef: { vehicle: v.id } })}${CALCS.drive()}`;
};
ACT.gasveh = d => { gasVeh = d.id; render(); };
VIEWS.mileage = () => {
  const y = today().slice(0, 4), trips = all('trip'), ty = trips.filter(t => t.date.slice(0, 4) === y), rates = cfg().rates || {};
  const byP = ['business', 'medical', 'charity', 'personal'].map(p => { const mi = sum(ty.filter(t => t.purpose === p), tripMiles); return { p, mi, rate: rates[p] || 0, val: Math.round(mi * (rates[p] || 0) * 100) }; });
  const tm = prefs().tripTimer;
  return `<section class="card"><h3>${y} so far</h3><div class="mini">${byP.map(x => `<div class="mrow"><span>${x.p[0].toUpperCase() + x.p.slice(1)}<small>${num(x.mi)} mi × $${num(x.rate, 3)}/mi</small></span><b>${money(x.val)}</b></div>`).join('')}<div class="mrow"><span>Parking & tolls on trips</span><b>${money(sum(ty, t => (t.parking || 0) + (t.tolls || 0)))}</b></div><div class="mrow tot"><span>Estimated deduction / reimbursement</span><b>${money(sum(byP, x => x.val) + sum(ty.filter(t => t.purpose !== 'personal'), t => (t.parking || 0) + (t.tolls || 0)))}</b></div></div>
    <p class="mut small">Rates are yours to set in Settings — check this year's official rates for your situation.</p><button class="ghost wide" data-act="mileagereport">Export ${y} report (CSV)</button></section>
  <section class="card"><h3>Trip timer</h3>${tm ? `<p>Started ${new Date(tm.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · ${esc(tm.purpose)} · start odometer ${num(tm.startOdo, 0)}</p><button class="btn" data-act="tripstop">End trip</button>` : `<p class="mut small">Tap start when you leave and end when you arrive; you'll enter the odometer. Browsers can't track location in the background, so this uses odometer readings.</p><button class="btn" data-act="tripstart">Start a trip</button>`}</section>
  ${CALCS.trip()}
  ${listView('trips', 'trip', trips, { filters: [['All', () => true], ['Business', t => t.purpose === 'business'], ['Medical', t => t.purpose === 'medical'], ['Charity', t => t.purpose === 'charity'], ['Personal', t => t.purpose === 'personal']] })}`;
};
ACT.tripstart = async () => {
  const v = await askForm('Start a trip', [F('vehicle', 'Vehicle', 'ref', { ref: 'vehicle' }), F('purpose', 'Purpose', 'sel', { o: ['business', 'medical', 'charity', 'personal'], def: 'business' }), F('startOdo', 'Odometer now', 'num', { req: 1 })], { vehicle: all('vehicle')[0]?.id, startOdo: all('vehicle')[0] ? odo(all('vehicle')[0].id) : '' }, { ok: 'Start' });
  if (v) { setPref('tripTimer', { ...v, start: Date.now() }); render(); }
};
ACT.tripstop = async () => {
  const tm = prefs().tripTimer, v = await askForm('End trip', [F('endOdo', 'Odometer now', 'num', { req: 1 }), F('notes', 'Where / why', 'text')], { endOdo: tm.startOdo }, { ok: 'Save trip' });
  if (!v) return; save('trip', { vehicle: tm.vehicle, purpose: tm.purpose, date: today(), startOdo: tm.startOdo, endOdo: v.endOdo, miles: Math.max(0, v.endOdo - tm.startOdo), notes: v.notes }); setPref('tripTimer', null); render();
};
ACT.mileagereport = () => {
  const y = today().slice(0, 4), rates = cfg().rates || {};
  const rows = all('trip').filter(t => t.date.slice(0, 4) === y).sort(by(t => t.date)).map(t => [t.date, get('vehicle', t.vehicle)?.name || '', t.purpose, t.notes || '', t.startOdo || '', t.endOdo || '', tripMiles(t), rates[t.purpose] || 0, ((tripMiles(t) * (rates[t.purpose] || 0))).toFixed(2)]);
  offerFile('mileage-' + y + '.csv', csvMake([['Date', 'Vehicle', 'Purpose', 'Notes', 'Start odometer', 'End odometer', 'Miles', 'Rate per mile', 'Value'], ...rows]), 'text/csv');
};
ENT.fuel.prep = v => { const o = {}; if (v.gallons && v.ppg && !v.total) o.total = Math.round(v.gallons * v.ppg * 100); else if (v.total && v.ppg && !v.gallons) o.gallons = Math.round(v.total / 100 / v.ppg * 1000) / 1000; else if (v.total && v.gallons && !v.ppg) o.ppg = Math.round(v.total / 100 / v.gallons * 1000) / 1000; return o; };
ENT.fuel.check = async (v, old) => {
  if (!v.gallons && !v.total) { toast('Enter gallons and price, or the total'); return false; }
  const prev = all('fuel').filter(f => f.vehicle === v.vehicle && f.id !== old.id && f.date <= v.date).sort(by(f => f.odometer, -1))[0];
  if (prev && v.odometer < prev.odometer) return (await confirmBox(`That odometer (${num(v.odometer, 0)}) is lower than the ${fmtDate(prev.date)} fill-up (${num(prev.odometer, 0)}). Save anyway?`, { ok: 'Save anyway' })) || false;
  return true;
};
ENT.trip.prep = v => (!v.miles && v.endOdo && v.startOdo ? { miles: Math.max(0, v.endOdo - v.startOdo) } : {});
HOOKS.fuel = r => {
  if (r.deleted) return postTx('fuel', r.id, null);
  postTx('fuel', r.id, { kind: 'expense', amount: r.total || 0, date: r.date, account: r.account, category: catByRole('gas'), payee: r.station || 'Fuel', memo: num(r.gallons, 3) + ' gal' });
  const v = get('vehicle', r.vehicle); if (v && (r.odometer || 0) > (v.odometer || 0)) save('vehicle', { id: v.id, odometer: r.odometer }, { quiet: true, noHook: true });
};
HOOKS.trip = r => { const v = get('vehicle', r.vehicle); if (!r.deleted && v && (r.endOdo || 0) > (v.odometer || 0)) save('vehicle', { id: v.id, odometer: r.endOdo }, { quiet: true }); };

/* ================= 3. Repairs ================= */
const parseQuotes = r => String(r.quotes || '').split('\n').map(l => l.split('|').map(s => s.trim())).filter(p => p[0]).map(p => ({ vendor: p[0], amt: toCents(p[1] || 0), note: p[2] || '' }));
const repairCost = r => { const q = parseQuotes(r).filter(x => x.amt > 0); return q.length ? Math.min(...q.map(x => x.amt)) : (r.est || 0); };
ENT.repair.extra = v => {
  const q = parseQuotes(v), f = get('fund', v.fund), it = get('inv', v.item), cost = repairCost(v), out = [];
  if (q.length) out.push(`<b>Lowest quote:</b> ${esc(q.filter(x => x.amt).sort(by(x => x.amt))[0]?.vendor || '—')} at ${money(cost)}`);
  if (f) { const need = cost - (f.balance || 0); out.push(need <= 0 ? `${esc(f.name)} fund covers it (${money(f.balance)} saved).` : f.monthly ? `${esc(f.name)} fund needs ${money(need)} more: about ${Math.ceil(need / f.monthly)} months at ${money(f.monthly)}/mo.` : `${esc(f.name)} fund is ${money(need)} short.`); }
  if (it && it.warrantyEnd) out.push(it.warrantyEnd >= today() ? `<b class="good">${esc(it.name)} is still under warranty until ${fmtDateY(it.warrantyEnd)}.</b>` : `${esc(it.name)}'s warranty ended ${fmtDateY(it.warrantyEnd)}.`);
  return out.length ? `<p class="mut small">${out.join('<br>')}</p>` : '';
};
VIEWS.repairs = () => {
  const rs = all('repair'), open = rs.filter(r => r.status !== 'Done');
  return `<section class="card stats3">${stat('Open', open.length)}${stat('Urgent', open.filter(r => r.priority === 'Urgent').length, open.some(r => r.priority === 'Urgent') ? 'bad' : '')}${stat('Estimated', money(sum(open, repairCost), { whole: 1 }))}</section>` +
    listView('repairs', 'repair', rs, {
      filters: [['Open', r => r.status !== 'Done'], ['Urgent', r => r.priority === 'Urgent' && r.status !== 'Done'], ['Home', r => r.target === 'Home'], ['Vehicle', r => r.target === 'Vehicle'], ['Done', r => r.status === 'Done'], ['All', () => true]],
      sorts: [['Priority', r => ['Urgent', 'Soon', 'Someday'].indexOf(r.priority) + (r.due || '9'), 1], ['Due date', r => r.due || '9', 1], ['Cost', r => repairCost(r), -1]],
      badge: r => r.priority === 'Urgent' && r.status !== 'Done' ? ' <span class="pill bad">urgent</span>' : '',
      trail: r => r.status !== 'Done' ? `<button class="ghost sm" data-act="afford" data-amt="${repairCost(r)}" data-ctx="${r.target === 'Vehicle' ? 'repair' : ''}" data-ref="${esc(r.vehicle || '')}" data-label="${esc(r.title)}">Afford?</button>` : ''
    });
};
HOOKS.repair = (r, prev) => {
  if (r.deleted || r.status !== 'Done' || !r.actual) { postTx('repair', r.id, null); return; }
  postTx('repair', r.id, { kind: 'expense', amount: r.actual, date: r.doneDate || today(), account: r.account || '', category: catByRole('repair'), payee: r.title, memo: r.fund ? 'Paid from ' + (get('fund', r.fund)?.name || 'fund') : '' });
  if (r.fund && r.fundApplied !== r.actual) { const f = get('fund', r.fund); if (f) save('fund', { id: f.id, balance: (f.balance || 0) - (r.actual - (r.fundApplied || 0)) }, { quiet: true }); save('repair', { id: r.id, fundApplied: r.actual, doneDate: r.doneDate || today() }, { quiet: true, noHook: true }); }
  else if (!r.doneDate) save('repair', { id: r.id, doneDate: today() }, { quiet: true, noHook: true });
};

/* ================= 5. Home inventory ================= */
VIEWS.inventory = () => {
  const tb = tab('inventory', 'items'), items = all('inv');
  const bar = tabsBar('inventory', [['items', 'Items'], ['report', 'Insurance report']], tb);
  if (tb === 'report') {
    const rooms = groupBy(items.filter(i => !/pantry|fridge|freezer/i.test(i.room || '')), i => i.room || 'Unassigned');
    const total = sum(Object.values(rooms).flat(), i => i.value || i.price || 0);
    return bar + `<section class="card"><h3>Total insured value ${money(total, { whole: 1 })}</h3><p class="mut small">${Object.values(rooms).flat().length} items, ${Object.keys(rooms).length} rooms. Food storage left out.</p><div class="row2"><button class="btn" data-act="invreport">Save report (HTML)</button><button class="ghost" data-act="csvout" data-e="inv" data-key="inv">Export CSV</button></div></section>` +
      Object.keys(rooms).sort().map(r => `<section class="card"><h3>${esc(r)} <span class="mut">${money(sum(rooms[r], i => i.value || i.price || 0), { whole: 1 })}</span></h3><button class="ghost sm" data-act="claimroom" data-r="${esc(r)}">Claim report for this room</button><div class="mini">${rooms[r].map(i => `<button class="mrow" data-act="edit" data-e="inv" data-id="${esc(i.id)}"><span>${esc(i.name)}<small>${[i.serial ? 'SN ' + i.serial : '', i.purchased ? 'bought ' + fmtDateY(i.purchased) : '', i.photo ? 'photo' : ''].filter(Boolean).map(esc).join(' · ')}</small></span><b>${money(i.value || i.price || 0)}</b></button>`).join('')}</div></section>`).join('');
  }
  const rooms = [...new Set(items.map(i => i.room).filter(Boolean))].sort();
  return bar + listView('inv', 'inv', items, {
    filters: [['All', () => true], ['Warranty ending', i => i.warrantyEnd && diffDays(today(), i.warrantyEnd) <= 60 && i.warrantyEnd >= today()], ['Packed in boxes', i => !!i.box], ...rooms.map(r => [r, i => i.room === r])],
    badge: i => { const life = i.lifespan || LIFESPAN(i), age = i.purchased ? diffDays(i.purchased, today()) / 365.25 : 0; return (i.box ? ` <span class="pill">${esc(i.box)}</span>` : '') + (life && age >= life - 1 ? ` <span class="pill warn">${num(age, 0)} yrs old</span>` : ''); },
    lead: i => i.photo ? `<img class="thumb" src="${esc(i.photo)}" alt="">` : '', noColor: 1
  });
};
ACT.invreport = () => {
  const items = all('inv').filter(i => !/pantry|fridge|freezer/i.test(i.room || '')), rooms = groupBy(items, i => i.room || 'Unassigned');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Home inventory — ${esc(cfg().name)}</title><style>body{font:14px/1.4 system-ui;margin:32px;color:#111}h1{font-size:22px}h2{font-size:17px;margin-top:28px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:6px;text-align:left;vertical-align:top}td.r{text-align:right}img{max-width:90px}</style></head><body><h1>Home inventory — ${esc(cfg().name)}</h1><p>Prepared ${fmtDateY(today())}. Total value ${money(sum(items, i => i.value || i.price || 0))}.</p>` +
    Object.keys(rooms).sort().map(r => `<h2>${esc(r)} — ${money(sum(rooms[r], i => i.value || i.price || 0))}</h2><table><tr><th>Item</th><th>Serial</th><th>Purchased</th><th>Paid</th><th>Value</th><th>Photo</th></tr>${rooms[r].map(i => `<tr><td>${esc(i.name)}${i.notes ? '<br><small>' + esc(i.notes) + '</small>' : ''}</td><td>${esc(i.serial || '')}</td><td>${esc(i.purchased || '')}</td><td class="r">${money(i.price || 0)}</td><td class="r">${money(i.value || i.price || 0)}</td><td>${i.photo ? `<img src="${esc(i.photo)}">` : ''}</td></tr>`).join('')}</table>`).join('') + `</body></html>`;
  offerFile('home-inventory-' + today() + '.html', html, 'text/html');
};

/* ================= 10. Utilities ================= */
const utilName = id => { const a = get('uacct', id); return a ? a.type + ' · ' + a.provider : 'Utility'; };
function utilSpikes() {
  const out = [];
  for (const a of all('uacct')) {
    const bs = all('ubill').filter(b => b.uacct === a.id).sort(by(b => b.end)); if (bs.length < 2) continue;
    const last = bs[bs.length - 1], prev3 = bs.slice(-4, -1), avg = prev3.length ? sum(prev3, b => b.amount) / prev3.length : 0;
    const ly = bs.find(b => b.end.slice(0, 7) === addMonths(last.end, -12).slice(0, 7));
    if (avg && last.amount > avg * 1.2) out.push({ id: last.id, msg: `${a.type} bill ${money(last.amount)} is ${pct(last.amount / avg - 1)} above the 3-month average` });
    else if (ly && last.amount > ly.amount * 1.2) out.push({ id: last.id, msg: `${a.type} bill ${money(last.amount)} is ${pct(last.amount / ly.amount - 1)} above the same month last year` });
  }
  return out;
}
VIEWS.utilities = () => {
  const tb = tab('utilities', 'bills');
  const bar = tabsBar('utilities', [['bills', 'Bills'], ['trends', 'Trends'], ['meter', 'Meter & leaks'], ['plans', 'Rate plans'], ['accts', 'Accounts']], tb);
  const xx = xtab('utilities', tb); if (xx != null) return bar + xx;
  if (tb === 'accts') return bar + listView('uaccts', 'uacct', all('uacct'), {});
  if (tb === 'trends') {
    const t = today(), months = Array.from({ length: 12 }, (_, i) => addMonths(monthStart(t), i - 11)), accts = all('uacct');
    if (!accts.length) return bar + empty('Add a utility account first.', addBtn('uacct'));
    const mAmt = (ids, m) => { const v = sum(all('ubill').filter(b => ids.includes(b.uacct) && b.end.slice(0, 7) === m.slice(0, 7)), b => b.amount); return v ? v / 100 : null; };
    const ws = accts.filter(a => a.type === 'Water' || a.type === 'Sewer').map(a => a.id);
    return bar + accts.map((a, i) => {
      const bs = all('ubill').filter(b => b.uacct === a.id).sort(by(b => b.end)), last = bs[bs.length - 1];
      const perUnit = last && last.usage ? last.amount / last.usage : 0, perDay = last && last.start ? last.amount / Math.max(1, diffDays(last.start, last.end)) : 0;
      return `<section class="card"><h3>${esc(a.type)} <span class="mut">${esc(a.provider)}</span></h3>${last ? `<div class="stats3">${stat('Last bill', money(last.amount))}${stat('Per ' + esc(a.unit), perUnit ? money(perUnit) : '—')}${stat('Per day', perDay ? money(perDay) : '—')}</div>` : ''}
      ${lineChart('ut' + i, { labels: months.map(monthLabel), series: [{ name: 'This year', vals: months.map(m => mAmt([a.id], m)) }, { name: 'Year before', vals: months.map(m => mAmt([a.id], addMonths(m, -12))), dash: 1 }], dots: 1, h: 160, yfmt: (v, full) => full ? money(v * 100) : '$' + num(v, 0) })}</section>`;
    }).join('') + (ws.length > 1 ? `<section class="card"><h3>Water + sewer combined</h3>${lineChart('utws', { labels: months.map(monthLabel), series: [{ name: 'Combined', vals: months.map(m => mAmt(ws, m)) }], dots: 1, h: 150, yfmt: (v, full) => full ? money(v * 100) : '$' + num(v, 0) })}<p class="mut small">Sewer is often billed from water usage, so the two move together.</p></section>` : '');
  }
  const sp = utilSpikes(), unpaid = all('ubill').filter(b => !b.paid);
  return bar + `${sp.length ? `<section class="card"><h3>Higher than usual</h3>${sp.map(s => `<p class="warn small">${esc(s.msg)}</p>`).join('')}</section>` : ''}
  <section class="card stats3">${stat('Unpaid', money(sum(unpaid, b => b.amount), { whole: 1 }), unpaid.some(b => (b.due || '9') < today()) ? 'bad' : '')}${stat('Last 30 days', money(sum(all('ubill').filter(b => b.end >= addDays(today(), -30)), b => b.amount), { whole: 1 }))}${stat('12-mo avg / mo', money(sum(all('ubill').filter(b => b.end >= addDays(today(), -365)), b => b.amount) / 12, { whole: 1 }))}</section>` +
    listView('ubills', 'ubill', all('ubill'), { filters: [['All', () => true], ['Unpaid', b => !b.paid], ...all('uacct').map(a => [a.type, b => b.uacct === a.id])], trail: b => b.paid ? '' : `<button class="ghost sm" data-act="ubpaid" data-id="${esc(b.id)}">Paid</button>` });
};
ACT.ubpaid = d => save('ubill', { id: d.id, paid: true, paidDate: today() });
HOOKS.ubill = r => {
  const a = get('uacct', r.uacct);
  if (r.deleted || !r.paid) return postTx('util', r.id, null);
  postTx('util', r.id, { kind: 'expense', amount: r.amount, date: r.paidDate || today(), account: a?.account || '', category: a?.category || catByRole('util'), payee: utilName(r.uacct) });
};

/* ================= 11. Subscriptions ================= */
const activeSubs = () => all('sub').filter(s => s.status === 'active' || s.status === 'trial');
const subMonthly = s => Math.round((s.price || 0) * ({ monthly: 1, annual: 1 / 12, quarterly: 1 / 3, weekly: 52 / 12 }[s.cycle] || 1));
function cancelCandidates() {
  const out = [], subs = activeSubs(), kinds = groupBy(subs, s => s.kind || 'Other');
  for (const s of subs) {
    const why = [];
    if (!s.lastUsed || diffDays(s.lastUsed, today()) > 30) why.push(s.lastUsed ? 'not used since ' + fmtDate(s.lastUsed) : 'never marked as used');
    const same = kinds[s.kind || 'Other']; if (same.length > 1 && s.kind !== 'Other') { const cheapest = [...same].sort(by(subMonthly))[0]; if (cheapest.id !== s.id) why.push(same.length + ' ' + s.kind.toLowerCase() + ' services'); }
    if (why.length) out.push({ s, why: why.join(' · '), monthly: subMonthly(s) });
  }
  return out.sort(by(x => x.monthly, -1));
}
VIEWS.subs = () => {
  const subs = activeSubs(), mo = sum(subs, subMonthly), cap = cfg().subCap || 0, cc = cancelCandidates();
  const vids = subs.filter(s => s.kind === 'Video');
  return `<section class="card stats3">${stat('Per month', money(mo))}${stat('Per year', money(mo * 12, { whole: 1 }))}${stat('Your cap', cap ? money(cap, { whole: 1 }) : 'none', cap && mo > cap ? 'bad' : '')}</section>
  ${cap && mo > cap ? `<p class="bad small">${money(mo - cap)}/month over the cap you set.</p>` : ''}
  ${cc.length ? `<section class="card"><h3>Could cancel · save ${money(sum(cc, x => x.monthly) * 12, { whole: 1 })}/yr</h3><div class="mini">${cc.map(x => `<button class="mrow" data-act="edit" data-e="sub" data-id="${esc(x.s.id)}"><span>${esc(x.s.service)}<small>${esc(x.why)}</small></span><b>${money(x.monthly)}/mo</b></button>`).join('')}</div></section>` : ''}
  ${listView('subs', 'sub', all('sub'), {
    filters: [['Active', s => s.status === 'active' || s.status === 'trial'], ['Trials', s => s.status === 'trial'], ['Cancelled', s => s.status === 'cancelled' || s.status === 'paused'], ['All', () => true]],
    sorts: [['Next charge', s => s.renewal, 1], ['Cost', s => subMonthly(s), -1], ['Name', s => s.service.toLowerCase(), 1]],
    badge: s => { const uses = (s.uses || []).filter(d => d >= addDays(today(), -30)).length, an = s.cycle === 'monthly' && s.annualPrice && s.price * 12 > s.annualPrice ? ` <span class="pill">annual saves ${money(s.price * 12 - s.annualPrice, { whole: 1 })}</span>` : ''; return (uses ? ` <span class="pill">${money(subMonthly(s) / uses)}/use</span>` : '') + an + (s.status === 'trial' && s.trialEnd ? ` <span class="pill warn">trial ends ${relDays(s.trialEnd)}</span>` : ''); },
    trail: s => s.status === 'active' || s.status === 'trial' ? `<button class="ghost sm" data-act="subused" data-id="${esc(s.id)}">Used</button><button class="ghost sm" data-act="subcharge" data-id="${esc(s.id)}">Charged</button>` : ''
  })}
  ${vids.length > 1 ? `<section class="card"><h3>Rotation planner</h3><p class="mut small">Keep one video service at a time and rotate monthly. You'd pay about ${money(sum(vids, subMonthly) / vids.length)}/mo instead of ${money(sum(vids, subMonthly))}/mo — ${money((sum(vids, subMonthly) - sum(vids, subMonthly) / vids.length) * 12, { whole: 1 })}/yr saved.</p>
    <button class="ghost" data-act="saverotation">Save rotation and add reminders to my calendar</button><div class="mini">${Array.from({ length: Math.min(6, vids.length * 2) }, (_, i) => { const m = addMonths(monthStart(today()), i), s = vids[i % vids.length]; return `<div class="mrow"><span>${fmtDate(m, { month: 'long', year: 'numeric' })}</span><b>${esc(s.service)}</b></div>`; }).join('')}</div></section>` : ''}
  ${(() => { const h = all('sub').filter(s => (s.hist || []).length); return h.length ? `<section class="card"><h3>Price changes</h3><div class="mini">${h.map(s => `<div class="mrow"><span>${esc(s.service)}<small>${s.hist.map(x => money(x.price) + ' until ' + fmtDate(x.date)).join(' → ')}</small></span><b>${money(s.price)}</b></div>`).join('')}</div></section>` : ''; })()}`;
};
ACT.subused = d => { const s = get('sub', d.id); save('sub', { id: s.id, lastUsed: today(), uses: [...(s.uses || []).filter(x => x >= addDays(today(), -60)), today()] }); toast('Marked used'); };
ACT.subcharge = d => {
  const s = get('sub', d.id);
  postTx('sub', s.id, { kind: 'expense', amount: s.price, date: s.renewal <= today() ? s.renewal : today(), account: s.account || '', category: catByRole('subs'), payee: s.service }, s.renewal);
  save('sub', { id: s.id, renewal: stepDate(s.renewal, SUB_FREQ[s.cycle] || 'monthly', s.renewal), status: s.status === 'trial' ? 'active' : s.status }); toast(s.service + ' charge recorded');
};
HOOKS.sub = (r, prev) => { if (prev && prev.price && r.price !== prev.price) save('sub', { id: r.id, hist: [...(prev.hist || []), { date: today(), price: prev.price }] }, { quiet: true, noHook: true }); };

/* ================= 12. Payday advances ================= */
ENT.adv.prep = v => (v.repay ? {} : { repay: nextPayday() });
VIEWS.advances = () => {
  const advs = all('adv'), open = advs.filter(a => !a.repaid), y = today().slice(0, 4);
  const fees = sum(advs.filter(a => (a.taken || '').slice(0, 4) === y), a => a.fee || 0);
  const aprs = advs.filter(a => a.fee).map(a => aprOf(a.amount, a.fee, Math.max(1, diffDays(a.taken, a.repay || a.taken))));
  const recent = advs.filter(a => a.taken >= addDays(today(), -90)), avgAmt = recent.length ? sum(recent, a => a.amount) / recent.length : 0;
  const nxt = all('income').map(i => ({ i, d: nextPay(i, today(), true) })).sort(by(x => x.d))[0];
  const dueNext = nxt ? sum(open.filter(a => (a.repay || nextPayday()) <= nxt.d), a => a.amount + (a.fee || 0)) : 0;
  const buf = all('fund').find(f => /buffer/i.test(f.name));
  return `<section class="card stats3">${stat('Outstanding', money(sum(open, a => a.amount + (a.fee || 0))), open.length ? 'warn' : '')}${stat('Fees this year', money(fees))}${stat('Avg APR', aprs.length ? num(sum(aprs) / aprs.length, 0) + '%' : '—', aprs.length ? 'bad' : '')}</section>
  ${nxt && dueNext ? `<section class="card"><h3>Next paycheck</h3><div class="mini"><div class="mrow"><span>${esc(nxt.i.name)} on ${fmtDate(nxt.d)}</span><b>${money(nxt.i.amount)}</b></div><div class="mrow"><span>Advance repayments taken out</span><b>−${money(dueNext)}</b></div><div class="mrow tot"><span>What actually lands</span><b>${money(nxt.i.amount - dueNext)}</b></div></div><p class="mut small">The budget for that pay period starts ${money(dueNext)} short, which is how the cycle repeats.</p></section>` : ''}
  ${recent.length ? `<section class="card"><h3>Break the cycle</h3><p>Advances here average ${money(avgAmt)}. Setting aside ${money(Math.ceil(avgAmt / 8 / 100) * 100)} a week for 8 weeks builds a paycheck buffer so you won't need the next one.</p>${buf ? meters([{ label: buf.name, val: buf.balance || 0, max: buf.goal || 1 }]) : `<button class="btn" data-act="mkbuffer" data-amt="${Math.round(avgAmt * 1.25)}">Start a paycheck buffer fund</button>`}<p class="mut small">Other options first: ask the biller for a later due date, cancel an unused subscription, or move money out of a Wants category.</p></section>` : ''}
  ${listView('advs', 'adv', advs, { filters: [['Open', a => !a.repaid], ['Repaid', a => a.repaid], ['All', () => true]], badge: a => a.fee ? ` <span class="pill bad">${num(aprOf(a.amount, a.fee, Math.max(1, diffDays(a.taken, a.repay || a.taken))), 0)}% APR</span>` : '', trail: a => a.repaid ? '' : `<button class="ghost sm" data-act="advrepaid" data-id="${esc(a.id)}">Repaid</button>` })}`;
};
ENT.adv.extra = v => { const days = Math.max(1, diffDays(v.taken || today(), v.repay || nextPayday())); return v.amount ? `<p class="apr">${num(aprOf(v.amount, v.fee || 0, days), 0)}% APR</p><p class="mut small">${money(v.fee || 0)} to borrow ${money(v.amount)} for ${days} days.</p>` : '<p class="mut small">The effective APR shows here once you save, and on the list.</p>'; };
ACT.advrepaid = d => save('adv', { id: d.id, repaid: true, repaidDate: today() });
ACT.mkbuffer = d => { save('fund', { name: 'Paycheck buffer', goal: +d.amt, balance: 0, monthly: Math.round(+d.amt / 2) }); toast('Buffer fund created'); };
HOOKS.adv = (r, prev) => {
  if (r.deleted) { postTx('adv-in', r.id, null); postTx('adv-out', r.id, null); return; }
  postTx('adv-in', r.id, { kind: 'income', amount: r.amount, date: r.taken, account: r.account || '', payee: r.provider + ' advance', member: r.member });
  if (r.repaid) postTx('adv-out', r.id, { kind: 'expense', amount: r.amount + (r.fee || 0), date: r.repaidDate || r.repay || today(), account: r.account || '', category: '', payee: r.provider + ' repayment', splits: r.fee ? `${catName(catByRole('fees')) || 'Interest & fees'}: ${(r.fee / 100).toFixed(2)}` : '', member: r.member });
  else postTx('adv-out', r.id, null);
};

/* ================= 13. Loans ================= */
function amortize(balance, apr, payment, extra = 0, maxM = 600) {
  let b = balance || 0, months = 0, interest = 0; const rows = [];
  const r = (apr || 0) / 1200;
  if (b <= 0) return { months: 0, interest: 0, rows, never: false };
  if ((payment || 0) + extra <= Math.round(b * r)) return { months: Infinity, interest: Infinity, rows, never: true };
  while (b > 0 && months < maxM) {
    const i = Math.round(b * r), pay = Math.min(b + i, (payment || 0) + extra), pr = pay - i;
    b = b + i - pay; months++; interest += i; rows.push({ n: months, pay, int: i, prin: pr, bal: b });
  }
  return { months, interest, rows, never: false };
}
function payoffPlan(loans, extra, order) {
  const L = loans.filter(l => l.balance > 0).map(l => ({ id: l.id, name: l.name, b: l.balance, r: (l.apr || 0) / 1200, min: l.payment || 0, done: 0 }));
  const budget = sum(L, l => l.min) + extra; let m = 0, interest = 0;
  const ord = order === 'avalanche' ? [...L].sort(by(l => -l.r)) : [...L].sort(by(l => l.b));
  while (L.some(l => l.b > 0) && m < 600) {
    m++; let pool = budget;
    for (const l of L) if (l.b > 0) { const i = Math.round(l.b * l.r); l.b += i; interest += i; }
    for (const l of L) if (l.b > 0) { const p = Math.min(l.b, l.min); l.b -= p; pool -= p; }
    for (const l of ord) if (l.b > 0 && pool > 0) { const p = Math.min(l.b, pool); l.b -= p; pool -= p; }
    for (const l of L) if (l.b <= 0 && !l.done) l.done = m;
    if (pool === budget) break;
  }
  return { months: m, interest, order: ord.map(l => ({ name: l.name, done: l.done })) };
}
VIEWS.loans = () => {
  const tb = tab('loans', 'loans'), lbar = tabsBar('loans', [['loans', 'Loans'], ['cards', 'Credit cards'], ['med', 'Medical'], ['bnpl', 'Pay later'], ['disputes', 'Collections']], tb);
  const xx = xtab('loans', tb); if (xx != null) return lbar + xx;
  return lbar + loansMain();
};
function loansMain() {
  const ls = all('loan'), extra = prefs().payoffExtra ?? 10000;
  const tot = sum(ls, l => l.balance), pay = sum(ls, l => l.payment), intMo = sum(ls, l => Math.round(l.balance * l.apr / 1200));
  const av = payoffPlan(ls, extra, 'avalanche'), sn = payoffPlan(ls, extra, 'snowball'), base = payoffPlan(ls, 0, 'avalanche');
  const end = mo => fmtDate(addMonths(monthStart(today()), mo), { month: 'short', year: 'numeric' });
  return `<section class="card stats3">${stat('Total owed', money(tot, { whole: 1 }))}${stat('Payments / mo', money(pay, { whole: 1 }))}${stat('Interest / mo', money(intMo, { whole: 1 }), intMo ? 'warn' : '')}</section>` +
    listView('loans', 'loan', ls, { tap: l => `data-act="loandetail" data-id="${esc(l.id)}"`, trail: l => `<button class="ghost sm" data-act="loanpay" data-id="${esc(l.id)}">Paid</button>` }) +
    (ls.length > 1 ? `<section class="card"><h3>Payoff planner</h3><div class="field"><label for="pextra">Extra toward debt each month</label><div class="pre"><span>$</span><input id="pextra" inputmode="decimal" value="${centsToInput(extra)}" data-ch="payextra"></div></div>
      <div class="scroll"><table class="cmp"><thead><tr><th></th><th>Minimums only</th><th>Avalanche<br><small>highest APR first</small></th><th>Snowball<br><small>smallest balance first</small></th></tr></thead><tbody>
      <tr><td>Debt-free</td><td>${base.months >= 600 ? 'never' : end(base.months)}</td><td>${end(av.months)}</td><td>${end(sn.months)}</td></tr>
      <tr><td>Total interest</td><td class="r">${base.months >= 600 ? '—' : money(base.interest, { whole: 1 })}</td><td class="r">${money(av.interest, { whole: 1 })}</td><td class="r">${money(sn.interest, { whole: 1 })}</td></tr>
      <tr><td>Order</td><td></td><td>${av.order.map(o => esc(o.name)).join(' → ')}</td><td>${sn.order.map(o => esc(o.name)).join(' → ')}</td></tr></tbody></table></div>
      <p class="mut small">Avalanche costs ${money(Math.abs(sn.interest - av.interest), { whole: 1 })} ${av.interest <= sn.interest ? 'less' : 'more'} in interest. Snowball clears your first loan sooner, which some people find easier to stick with.</p></section>` : '');
}
ON.payextra = (d, el) => { setPref('payoffExtra', toCents(el.value)); render(); };
ACT.loandetail = d => {
  const l = get('loan', d.id), a = amortize(l.balance, l.apr, l.payment, l.extra || 0), a0 = amortize(l.balance, l.apr, l.payment);
  const paidInt = sum(all('tx').filter(t => t.src === 'loan' && t.srcId === l.id), t => t.interest || 0);
  const m = openModal(`<h2>${esc(l.name)}</h2><p class="mut">${esc(l.lender || '')} · ${num(l.apr, 2)}% APR · ${money(l.payment)}/mo${l.extra ? ' + ' + money(l.extra) + ' extra' : ''}</p>
    <div class="stats3">${stat('Balance', money(l.balance, { whole: 1 }))}${stat('Paid off', a.never ? 'never' : fmtDate(addMonths(l.next, a.months - 1), { month: 'short', year: 'numeric' }), a.never ? 'bad' : '')}${stat('Interest left', a.never ? '—' : money(a.interest, { whole: 1 }))}</div>
    ${a.never ? '<p class="bad">The payment doesn\'t cover the monthly interest, so this balance will never go down. Raise the payment.</p>' : ''}
    <p class="small">Interest recorded so far: ${money(paidInt)}.${l.extra && !a0.never ? ` The planned extra ${money(l.extra)}/mo saves ${money(a0.interest - a.interest)} and ${a0.months - a.months} months.` : ''}</p>
    <div class="field"><label for="lx">Try an extra monthly payment</label><div class="pre"><span>$</span><input id="lx" inputmode="decimal" placeholder="50.00"></div><p id="lxout" class="small" aria-live="polite"></p></div>
    <details class="tbl"><summary>Amortization schedule (${a.never ? 0 : a.rows.length} payments)</summary><div class="scroll"><table><thead><tr><th>#</th><th>Payment</th><th>Interest</th><th>Principal</th><th>Balance</th></tr></thead><tbody>${a.rows.map(r => `<tr><td>${r.n}</td><td class="r">${money(r.pay)}</td><td class="r">${money(r.int)}</td><td class="r">${money(r.prin)}</td><td class="r">${money(r.bal)}</td></tr>`).join('')}</tbody><tfoot><tr><td></td><td class="r">${money(sum(a.rows, r => r.pay))}</td><td class="r">${money(a.interest)}</td><td class="r">${money(sum(a.rows, r => r.prin))}</td><td></td></tr></tfoot></table></div></details>
    <div class="actions"><button class="ghost" data-act="edit" data-e="loan" data-id="${esc(l.id)}">Edit</button><span></span><button class="btn" data-act="loanpay" data-id="${esc(l.id)}">Record payment</button></div>`);
  $('#lx', m).oninput = e => { const x = toCents(e.target.value), b = amortize(l.balance, l.apr, l.payment, x); $('#lxout', m).textContent = x && !b.never && !a0.never ? `Paid off ${a0.months - b.months} months sooner, saving ${money(a0.interest - b.interest)} in interest.` : ''; };
};
ACT.loanpay = async d => {
  const l = get('loan', d.id), v = await askForm('Record ' + l.name + ' payment', [F('amount', 'Amount paid', 'money', { req: 1 }), F('date', 'Date', 'date', { req: 1 }), F('account', 'From account', 'ref', { ref: 'account' })], { amount: (l.payment || 0) + (l.extra || 0), date: today(), account: l.account }, { ok: 'Record' });
  if (!v) return; closeAllModals();
  const interest = Math.min(v.amount, Math.round(l.balance * l.apr / 1200)), principal = v.amount - interest;
  postTx('loan', l.id, { kind: 'expense', amount: v.amount, date: v.date, account: v.account, category: catByRole('debt'), payee: l.name, interest, splits: `${catName(catByRole('fees')) || 'Interest & fees'}: ${(interest / 100).toFixed(2)}\n${catName(catByRole('debt')) || 'Loan payments'}: ${(principal / 100).toFixed(2)}` }, l.next);
  save('loan', { id: l.id, balance: Math.max(0, l.balance - principal), next: addMonths(l.next, 1) });
  toast(money(principal) + ' to principal, ' + money(interest) + ' interest');
};
