/* ================= shopping extras (24–36) ================= */
newEnt('receipt', { t: 'Receipt', p: 'Receipts', f: [F('store', 'Store', 'ref', { ref: 'store', remember: 1 }), F('date', 'Date', 'date', { def: today, req: 1 }), F('total', 'Total', 'money', { req: 1 }), F('photo', 'Receipt photo', 'photo'), F('lines', 'Items (one per line: item | price)', 'area', { rows: 6, ph: 'Whole milk | 3.89\nEggs | 3.29' }), F('account', 'Paid from', 'ref', { ref: 'account', remember: 1 }), F('category', 'Category', 'ref', { ref: 'category' })], label: r => (get('store', r.store)?.name || 'Receipt'), sub: r => fmtDate(r.date) + ' · ' + receiptLines(r).length + ' items', amt: r => -r.total, sort: r => r.date, dir: -1 });
newEnt('coupon', { t: 'Coupon', p: 'Coupons', f: [F('desc', 'Deal', 'text', { req: 1, ph: '$1 off coffee' }), F('store', 'Store', 'ref', { ref: 'store' }), F('product', 'Product', 'ref', { ref: 'product' }), F('value', 'Worth', 'money'), F('expires', 'Expires', 'date'), F('used', 'Used', 'bool')], label: r => r.desc, sub: r => (get('store', r.store)?.name || 'Any store') + (r.expires ? ' · until ' + fmtDate(r.expires) : '') + (r.used ? ' · used' : ''), amt: r => r.value });
newEnt('loyal', { t: 'Loyalty card', p: 'Loyalty cards', f: [F('store', 'Store or program', 'text', { req: 1 }), F('number', 'Card number', 'text', { req: 1 }), F('member', 'Whose', 'member'), F('photo', 'Photo of the card', 'photo')], label: r => r.store, sub: r => r.number });
newEnt('skip', { t: 'Skipped buy', p: 'Skipped buys', f: [F('item', 'What you skipped', 'text', { req: 1 }), F('amount', 'Saved', 'money', { req: 1 }), F('date', 'Date', 'date', { def: today })], label: r => r.item, sub: r => fmtDate(r.date), amt: r => r.amount, sort: r => r.date, dir: -1 });
newEnt('wish', { t: 'Wishlist item', p: 'Wishlist', f: [F('item', 'What', 'text', { req: 1 }), F('price', 'Price', 'money', { req: 1 }), F('store', 'Where', 'text'), F('note', 'Why I want it', 'text'), F('status', 'Status', 'sel', { o: ['waiting', 'bought', 'skipped'], def: 'waiting' })], label: r => r.item, sub: r => r.status === 'waiting' ? (Date.now() - Date.parse(r.createdAt) >= 864e5 ? 'ready to decide' : 'decide after ' + new Date(Date.parse(r.createdAt) + 864e5).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })) : r.status, amt: r => -r.price });
newEnt('ret', { t: 'Return', p: 'Returns', f: [F('item', 'Item', 'text', { req: 1 }), F('store', 'Store', 'text'), F('amount', 'Refund expected', 'money', { req: 1 }), F('purchased', 'Bought on', 'date'), F('returnBy', 'Return by', 'date', { req: 1 }), F('status', 'Status', 'sel', { o: ['to return', 'returned', 'refunded'], def: 'to return' }), F('account', 'Refund to', 'ref', { ref: 'account' })], label: r => r.item, sub: r => (r.store ? r.store + ' · ' : '') + (r.status === 'to return' ? 'return by ' + fmtDate(r.returnBy) : r.status), amt: r => r.amount, sort: r => r.returnBy, dir: 1 });
const receiptLines = r => String(r.lines || '').split('\n').map(l => l.split('|').map(s => s.trim())).filter(p => p[0] && p[1]).map(p => ({ item: p[0], price: toCents(p[1]) }));
HOOKS.receipt = r => {
  if (r.deleted) return postTx('receipt', r.id, null);
  postTx('receipt', r.id, { kind: 'expense', amount: r.total, date: r.date, account: r.account, category: r.category || catByRole('grocery'), payee: get('store', r.store)?.name || 'Receipt', memo: receiptLines(r).length + ' items (receipt)' });
  if (r.store) for (const l of receiptLines(r)) { const p = findProduct(l.item); if (p && l.price) { const last = latestPrice(p.id, r.store); if (!last || last.price !== l.price || last.date !== r.date) save('price', { product: p.id, store: r.store, price: l.price, date: r.date, src: 'receipt' }, { quiet: true }); } }
};
HOOKS.ret = (r, prev) => { if (r.deleted || r.status !== 'refunded') return postTx('ret', r.id, null); postTx('ret', r.id, { kind: 'refund', amount: r.amount, date: r.refundDate || today(), account: r.account, category: r.category || '', payee: 'Refund: ' + r.item }); };
/* 25: read a receipt photo with Claude */
ENT.receipt.extra = v => CAP.sample ? `<button type="button" class="ghost wide" data-act="readreceipt">Read the photo with Claude</button><p class="mut small" id="rrout">Fills in the store, date, total and items from the photo above. You check them before saving.</p>` : '';
function dataUrlBlob(u) { const [h, b] = u.split(','), mime = h.match(/:(.*?);/)[1], bin = atob(b), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: mime }); }
ACT.readreceipt = async (d, el) => {
  const form = el.closest('form'), photo = form.querySelector('input[name=photo]').value, out = $('#rrout');
  if (!photo) { out.textContent = 'Add a photo of the receipt first.'; return; }
  el.disabled = true; out.textContent = 'Reading…';
  try {
    const lim = await CAP.sample.limits().catch(() => null); if (!lim || !lim.images) throw { code: 'images_unavailable' };
    const r = await CAP.sample.json('This is a photo of a store receipt. Reply with only JSON: {"store": string, "date": "YYYY-MM-DD" or "", "total": number, "items": [{"item": string, "price": number}]}. Prices in dollars as numbers. Leave out tax, subtotal, savings, payment and change lines. Use short plain item names.', { images: dataUrlBlob(photo), modelTier: 'default', cache: false });
    if (r && typeof r === 'object') {
      if (r.total) form.querySelector('[name=total]').value = Number(r.total).toFixed(2);
      if (/^\d{4}-\d\d-\d\d$/.test(r.date || '')) form.querySelector('[name=date]').value = r.date;
      if (Array.isArray(r.items)) form.querySelector('[name=lines]').value = r.items.filter(x => x && x.item).map(x => String(x.item).replace(/\|/g, '/').slice(0, 60) + ' | ' + Number(x.price || 0).toFixed(2)).join('\n');
      const st = r.store && all('store').find(s => s.name.toLowerCase().includes(String(r.store).toLowerCase().slice(0, 6)) || String(r.store).toLowerCase().includes(s.name.toLowerCase()));
      if (st) form.querySelector('[name=store]').value = st.id;
      out.textContent = 'Done. Check the items and total, then save.' + (r.store && !st ? ` Store read as "${String(r.store).slice(0, 40)}".` : '');
    }
  } catch (e) { out.textContent = e && e.code === 'not_granted' ? 'Reading photos with Claude was not allowed.' : e && e.code === 'images_unavailable' ? 'Photo reading isn\'t available here. Type the items instead.' : 'Couldn\'t read that photo. Try a sharper, flatter picture or type the items.'; }
  el.disabled = false;
};
/* 27: Code 128 barcode for loyalty cards */
const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232'.split(' ');
function barcodeSvg(text) {
  const s = String(text).replace(/[^\x20-\x7e]/g, ''); if (!s) return '';
  const codes = [104, ...[...s].map(c => c.charCodeAt(0) - 32)]; let chk = 104; codes.slice(1).forEach((c, i) => chk += c * (i + 1)); codes.push(chk % 103);
  const pat = codes.map(c => C128[c]).join('') + '2331112';
  let x = 10, rects = ''; [...pat].forEach((w, i) => { w = +w; if (i % 2 === 0) rects += `<rect x="${x}" y="0" width="${w}" height="60"/>`; x += w; });
  return `<svg class="bc" viewBox="0 0 ${x + 10} 60" preserveAspectRatio="none" role="img" aria-label="Barcode ${esc(s)}"><rect width="100%" height="60" fill="#fff"/><g fill="#000">${rects}</g></svg>`;
}
ACT.showcard = d => { const c = get('loyal', d.id); openModal(`<h2>${esc(c.store)}</h2><div class="cardbc">${barcodeSvg(c.number)}<p class="bcnum">${esc(c.number)}</p></div>${c.photo ? `<img src="${esc(c.photo)}" alt="Card photo" class="cardphoto">` : ''}<p class="mut small">Turn your screen brightness up if the scanner can't read it.</p><div class="actions"><button class="ghost" data-act="edit" data-e="loyal" data-id="${esc(c.id)}">Edit</button></div>`); };
/* shopping screen tabs */
const _shopLists = VIEWS.shop;
VIEWS.shop = () => {
  const tb = tab('shop', 'lists');
  const bar = tabsBar('shop', [['lists', 'Lists'], ['wallet', 'Wallet'], ['receipts', 'Receipts'], ['returns', 'Returns'], ['wish', 'Wishlist']], tb);
  if (tb === 'wallet') return bar + `<h3 class="sec2">Loyalty cards</h3>` + listView('loyal', 'loyal', all('loyal'), { tap: c => `data-act="showcard" data-id="${esc(c.id)}"`, noColor: 1 }) + `<h3 class="sec2">Coupons</h3>` + listView('coupons', 'coupon', all('coupon'), { filters: [['Active', c => !c.used && (!c.expires || c.expires >= today())], ['Used or expired', c => c.used || (c.expires && c.expires < today())]], sorts: [['Expires soonest', c => c.expires || '9', 1], ['Value', c => c.value || 0, -1]] });
  if (tb === 'receipts') return bar + `<p class="mut small">Snap a receipt to record the purchase and update your price book in one step.</p>` + listView('receipts', 'receipt', all('receipt'), { addLabel: 'Add a receipt' });
  if (tb === 'returns') return bar + listView('rets', 'ret', all('ret'), { filters: [['Open', r => r.status !== 'refunded'], ['Refunded', r => r.status === 'refunded'], ['All', () => true]], badge: r => r.status === 'to return' && diffDays(today(), r.returnBy) <= 3 ? ` <span class="pill bad">${relDays(r.returnBy)}</span>` : '', trail: r => r.status !== 'refunded' ? `<button class="ghost sm" data-act="refunded" data-id="${esc(r.id)}">Refunded</button>` : '' });
  if (tb === 'wish') {
    const saved = sum(all('skip'), s => s.amount);
    return bar + `<section class="card"><h3>The 24-hour rule</h3><p class="small">Add anything you're tempted to buy. After a day, the app asks if you still want it. Most of the time you won't.</p><div class="stats3">${stat('Waiting', all('wish').filter(w => w.status === 'waiting').length)}${stat('Skipped', all('skip').length)}${stat('Saved', money(saved, { whole: 1 }), 'good')}</div></section>` +
      listView('wish', 'wish', all('wish'), { filters: [['Waiting', w => w.status === 'waiting'], ['Decided', w => w.status !== 'waiting']], trail: w => w.status === 'waiting' && Date.now() - Date.parse(w.createdAt) >= 864e5 ? `<button class="ghost sm" data-act="wishskip" data-id="${esc(w.id)}">Skip</button><button class="ghost sm" data-act="wishbuy" data-id="${esc(w.id)}">Buy</button>` : '' }) +
      `<h3 class="sec2">Skipped buys · ${money(saved)} kept</h3>` + listView('skips', 'skip', all('skip'), { addLabel: 'Log a skipped buy' });
  }
  return bar + _shopLists();
};
ACT.refunded = async d => { const r = get('ret', d.id), v = await askForm('Refund for ' + r.item, [F('amount', 'Refund amount', 'money', { req: 1 }), F('account', 'Refunded to', 'ref', { ref: 'account', req: 1 })], { amount: r.amount, account: r.account || all('account')[0]?.id }, { ok: 'Record refund' }); if (v) save('ret', { id: r.id, status: 'refunded', amount: v.amount, account: v.account, refundDate: today() }); };
ACT.wishskip = d => { const w = get('wish', d.id); save('skip', { item: w.item, amount: w.price, date: today() }, { quiet: true }); save('wish', { id: w.id, status: 'skipped' }); toast('Nice — ' + money(w.price) + ' kept'); };
ACT.wishbuy = d => { const w = get('wish', d.id); closeAllModals(); openAfford({ amount: w.price, label: w.item }); save('wish', { id: w.id, status: 'bought' }, { quiet: true }); };
ACT.skipit = d => { save('skip', { item: d.label || 'Purchase', amount: +d.amt || 0, date: today() }); closeAllModals(); toast('Skipped — ' + money(+d.amt || 0) + ' kept'); };
ACT.wishit = d => { save('wish', { item: d.label || 'Something', price: +d.amt || 0, status: 'waiting' }); closeAllModals(); toast('On your wishlist. Decide tomorrow.'); };
/* 28: cheapest store for a list; 31: aisle order; 32: who checked it */
function bestStoreCard(L, items) {
  const open = items.filter(i => !i.checked && i.product); if (open.length < 2) return '';
  const rows = all('store').map(s => { let tot = 0, miss = 0; for (const i of open) { const e = latestPrice(i.product, s.id); if (e) tot += e.price * (i.qty || 1); else { miss++; tot += (i.est || 0) * (i.qty || 1); } } return { s, tot, miss }; }).filter(r => r.miss < open.length).sort(by(r => r.miss * 1e9 + r.tot));
  if (rows.length < 2) return '';
  return `<details class="card"><summary><b>Cheapest store for this list: ${esc(rows[0].s.name)} · ${money(rows[0].tot)}</b></summary><div class="mini">${rows.map(r => `<div class="mrow"><span>${esc(r.s.name)}<small>${r.miss ? r.miss + ' items not priced there (estimated)' : 'every item priced'}</small></span><b>${money(r.tot)}</b></div>`).join('')}</div></details>`;
}
function aisleOrder(storeId) { return String(get('store', storeId)?.aisles || '').split('\n').map(s => s.trim().toLowerCase()).filter(Boolean); }
ACT.arrange = d => {
  const L = get('list', d.id), s = get('store', L.store); if (!s) { toast('Set a store on this list first'); return; }
  const secs = [...new Set([...aisleOrder(s.id), ...all('item').filter(i => i.list === L.id).map(i => (i.section || 'Other').toLowerCase()), ...all('product').map(p => (p.section || '').toLowerCase()).filter(Boolean)])];
  const names = Object.fromEntries([...all('item'), ...all('product')].map(x => [(x.section || 'Other').toLowerCase(), x.section || 'Other']));
  let order = secs;
  const draw = m => { $('#aisles', m).innerHTML = order.map((k, i) => `<div class="mrow"><span>${i + 1}. ${esc(names[k] || k)}</span><span class="row2"><button class="ghost sm" data-mv="${i}" data-d="-1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button class="ghost sm" data-mv="${i}" data-d="1" aria-label="Move down"${i < order.length - 1 ? '' : ' disabled'}>↓</button></span></div>`).join(''); };
  const m = openModal(`<h2>Aisle order at ${esc(s.name)}</h2><p class="mut small">Put sections in the order you walk the store.</p><div class="mini" id="aisles"></div><div class="actions"><span></span><button class="btn" id="aisok">Save</button></div>`);
  draw(m);
  $('#aisles', m).onclick = e => { const b = e.target.closest('[data-mv]'); if (!b) return; const i = +b.dataset.mv, j = i + +b.dataset.d; [order[i], order[j]] = [order[j], order[i]]; draw(m); };
  $('#aisok', m).onclick = () => { save('store', { id: s.id, aisles: order.map(k => names[k] || k).join('\n') }); closeModal(); };
};
ON.itemchk = (d, el) => save('item', { id: d.id, checked: el.checked, checkedBy: el.checked ? me() : '' });
/* 29, 26: price history and coupons inside the price card */
function priceExtras(p, S) {
  const es = all('price').filter(e => e.product === p.id).sort(by(e => e.date)); let chart = '';
  if (es.length >= 3) {
    const stores = Object.entries(groupBy(es, e => e.store)).sort(by(([, xs]) => -xs.length)).slice(0, 2), dates = [...new Set(es.map(e => e.date))].sort();
    chart = lineChart('ph' + p.id.slice(0, 6), { labels: dates.map(d => fmtDate(d)), series: stores.map(([sid, xs]) => ({ name: get('store', sid)?.name || 'Store', vals: dates.map(d => { const e = xs.find(x => x.date === d); return e ? e.price / 100 : null; }) })), dots: 1, h: 150, yfmt: (v, full) => full ? money(v * 100) : '$' + num(v, 2), title: 'Price history' });
  }
  const cps = all('coupon').filter(c => !c.used && (!c.expires || c.expires >= today()) && (c.product === p.id || (!c.product && c.desc.toLowerCase().includes((p.group || p.name).toLowerCase()))) && (!c.store || !S || c.store === S.id));
  return (cps.length ? `<div class="impact">Coupon: ${cps.map(c => esc(c.desc) + (c.expires ? ' (until ' + fmtDate(c.expires) + ')' : '')).join('; ')}</div>` : '') + chart;
}

/* ================= meals extras (37–46) ================= */
newEnt('waste', { t: 'Wasted food', p: 'Food waste', f: [F('item', 'What', 'text', { req: 1 }), F('cost', 'What it cost', 'money'), F('date', 'Date', 'date', { def: today }), F('reason', 'Why', 'sel', { o: ['went bad', 'forgot it', 'made too much', 'didn\'t like it', 'other'], def: 'went bad' })], label: r => r.item, sub: r => fmtDate(r.date) + ' · ' + r.reason, amt: r => -(r.cost || 0), sort: r => r.date, dir: -1 });
newEnt('lunch', { t: 'Lunch', p: 'Lunches', f: [F('date', 'Date', 'date', { def: today }), F('member', 'Who', 'member'), F('kind', 'Lunch was', 'sel', { o: ['packed', 'bought'], def: 'packed' }), F('cost', 'Cost', 'money')], label: r => r.kind === 'packed' ? 'Packed lunch' : 'Bought lunch', sub: r => fmtDate(r.date) + ' · ' + M(r.member), amt: r => -(r.cost || 0), sort: r => r.date, dir: -1 });
const recTags = r => String(r.tags || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
XT['meals:recipes'] = () => {
  const tags = [...new Set(all('recipe').flatMap(recTags))].sort();
  return `<div class="listfoot"><button class="ghost" data-act="pasterecipe">Paste a recipe</button></div>` + listView('recipes', 'recipe', all('recipe'), { filters: [['All', () => true], ...tags.map(t => [t, r => recTags(r).includes(t)])], sorts: [['Name', r => r.name.toLowerCase(), 1], ['Cost/serving', r => recipeCost(r) / (r.servings || 1), 1]] });
};
ACT.pasterecipe = () => {
  const m = openModal(`<h2>Paste a recipe</h2><p class="mut small">Paste the whole thing: title, ingredients and steps. You'll review it before saving.</p><textarea id="rtext" rows="10"></textarea><div class="actions"><span></span><button class="btn" id="rgo">Import</button></div>`);
  $('#rgo', m).onclick = () => {
    const lines = $('#rtext', m).value.replace(/[½]/g, ' 1/2').replace(/[¼]/g, ' 1/4').replace(/[¾]/g, ' 3/4').split('\n').map(l => l.replace(/^\s*[-•*▢□]\s*/, '').trim()).filter(Boolean);
    if (!lines.length) return;
    const name = lines.shift(), ing = [], steps = []; let servings = 4;
    for (const l of lines) {
      const sv = l.match(/(?:serves|servings|yield)[^\d]*(\d+)/i); if (sv) { servings = +sv[1]; continue; }
      if (/^(ingredients|directions|instructions|method|steps)\s*:?$/i.test(l)) continue;
      if (/^\d+([./]\d+)?(\s+\d\/\d)?\s*[a-zA-Z]/.test(l) && l.length < 80 && !/^\d+[.)]\s/.test(l)) ing.push(l); else steps.push(l.replace(/^\d+[.)]\s*/, ''));
    }
    closeModal(); openForm('recipe', { name, servings, ingredients: ing.join('\n'), steps: steps.map((s, i) => (i + 1) + '. ' + s).join('\n') }, { title: 'Review imported recipe' });
  };
};
XT['meals:pantry2'] = null;
XT['meals:history'] = () => {
  const past = all('meal').filter(m => m.date < today() && !m.leftover), by = groupBy(past, m => m.recipe);
  const rows = Object.entries(by).map(([rid, ms]) => { const r = get('recipe', rid); return r ? { r, n: ms.length, per: recipeCost(r) / (r.servings || 1), last: ms.map(m => m.date).sort().pop() } : null; }).filter(Boolean).sort(by2(x => x.per));
  return `<section class="card"><h3>Cheapest dinners you actually make</h3>${rows.length ? `<div class="mini">${rows.map(x => `<div class="mrow"><span>${esc(x.r.name)}<small>made ${x.n}× · last ${fmtDate(x.last)}</small></span><b>${money(x.per)}/serving</b></div>`).join('')}</div>` : '<p class="mut">Plan some meals and this fills in over time.</p>'}</section>`;
  function by2(f) { return (a, b) => f(a) - f(b); }
};
XT['meals:lunch'] = () => {
  const m0 = monthStart(today()), ls = all('lunch').filter(l => l.date >= m0), packed = ls.filter(l => l.kind === 'packed'), bought = ls.filter(l => l.kind === 'bought');
  const avgB = bought.length ? sum(bought, l => l.cost) / bought.length : cfg().boughtLunch || 1200, avgP = packed.length ? sum(packed, l => l.cost) / packed.length : 300;
  return `<section class="card"><h3>Lunches this month</h3><div class="stats3">${stat('Packed', packed.length)}${stat('Bought', bought.length)}${stat('Saved by packing', money(packed.length * Math.max(0, avgB - avgP), { whole: 1 }), 'good')}</div><p class="mut small">A bought lunch averages ${money(avgB)}, a packed one ${money(avgP)}.</p>
    <div class="row2"><button class="btn" data-act="lunchq" data-k="packed">Packed today</button><button class="ghost" data-act="lunchq" data-k="bought">Bought today</button></div></section>` + listView('lunches', 'lunch', all('lunch'), {});
};
ACT.lunchq = async d => { const v = await askForm(d.k === 'packed' ? 'Packed lunch' : 'Bought lunch', [F('cost', 'About what it cost', 'money')], { cost: d.k === 'packed' ? 300 : cfg().boughtLunch || 1200 }); if (!v) return; save('lunch', { date: today(), member: me(), kind: d.k, cost: v.cost }); if (d.k === 'bought') postTx('lunch', uid(), { kind: 'expense', amount: v.cost, date: today(), category: all('category').find(c => /dining/i.test(c.name))?.id || '', payee: 'Lunch out', account: prefs().last_tx_account || all('account')[0]?.id }); };
XT['meals:waste'] = () => { const m0 = monthStart(today()), ws = all('waste'); return `<section class="card stats3">${stat('This month', money(sum(ws.filter(w => w.date >= m0), w => w.cost), { whole: 1 }), 'bad')}${stat('This year', money(sum(ws.filter(w => w.date.slice(0, 4) === today().slice(0, 4)), w => w.cost), { whole: 1 }))}${stat('Top reason', (Object.entries(groupBy(ws, w => w.reason)).sort(by(([, x]) => -x.length))[0] || ['—'])[0])}</section>` + listView('waste', 'waste', ws, {}); };
/* 41: check in groceries; 45: toss food */
ACT.checkin = () => {
  const m = openModal(`<h2>Check in groceries</h2><p class="mut small">Type, pick or scan each item as you unpack. It adds to your pantry.</p><div class="additem"><input id="ciname" list="prodnames3" placeholder="Item or barcode" autocomplete="off"><input id="ciqty" type="number" value="1" min="0" step="any" aria-label="Packages"><button class="btn" id="ciadd">Add</button></div>
    <label class="btn ghost file wide">Scan a barcode photo<input type="file" accept="image/*" capture="environment" id="ciscan" hidden></label>
    <datalist id="prodnames3">${all('product').map(p => `<option value="${esc(p.name)}">`).join('')}</datalist><div class="mini" id="cilog"></div>`);
  const add = () => {
    const q = $('#ciname', m).value.trim(), n = +$('#ciqty', m).value || 1; if (!q) return;
    const p = all('product').find(x => x.barcode === q) || findProduct(q), name = p ? p.name : q, room = /meat|frozen/i.test(p?.section || '') ? 'Freezer' : /dairy|produce/i.test(p?.section || '') ? 'Fridge' : 'Pantry';
    const ex = all('inv').find(i => /pantry|fridge|freezer/i.test(i.room || '') && i.name.toLowerCase() === name.toLowerCase());
    const addQ = p && p.size ? p.size * n : n, unit = p ? p.unit : 'ct';
    if (ex) save('inv', { id: ex.id, qty: (ex.qty || 0) + (toBase(addQ, unit).dim === toBase(1, ex.unit).dim ? toBase(addQ, unit).q / (toBase(1, ex.unit).q || 1) : n) }, { quiet: true });
    else save('inv', { name, room, category: 'Food', qty: addQ, unit, ...(room === 'Freezer' ? { frozenOn: today() } : {}) }, { quiet: true });
    $('#cilog', m).insertAdjacentHTML('afterbegin', `<div class="mrow"><span>${esc(name)}<small>${esc(room)}</small></span><b>+${num(addQ, 2)} ${esc(unit)}</b></div>`);
    $('#ciname', m).value = ''; $('#ciname', m).focus();
  };
  $('#ciadd', m).onclick = add; $('#ciname', m).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
  $('#ciscan', m).onchange = async e => { const f = e.target.files?.[0]; if (!f) return; if (!('BarcodeDetector' in window)) { toast('Type the number under the barcode'); return; } try { const c = await new window.BarcodeDetector().detect(await createImageBitmap(f)); if (c[0]) { $('#ciname', m).value = c[0].rawValue; add(); } else toast('No barcode found'); } catch { toast('Could not read that photo'); } };
  m._onClose = () => render();
};
ACT.toss = async d => { const i = get('inv', d.id), est = costOf(i.name, i.qty || 1, i.unit); const v = await askForm('Toss ' + i.name, [F('cost', 'About what it cost', 'money'), F('reason', 'Why', 'sel', { o: ENT.waste.f[3].o })], { cost: est }, { ok: 'Log and remove' }); if (!v) return; save('waste', { item: i.name, cost: v.cost, reason: v.reason, date: today() }, { quiet: true }); remove('inv', i.id); };
/* 38: leftovers; 40: budget plan; 44: batch cooking */
ACT.leftovers = d => {
  const hh = cfg().householdSize || 2; let n = 0;
  for (const m of all('meal').filter(x => x.date >= d.ws && x.date <= addDays(d.ws, 6) && x.slot === 'dinner' && !x.leftover)) {
    const extra = (m.servings || 0) - hh, nd = addDays(m.date, 1);
    if (extra >= 1 && !all('meal').some(x => x.date === nd && x.slot === 'lunch')) { save('meal', { date: nd, slot: 'lunch', recipe: m.recipe, servings: extra, leftover: true }, { quiet: true }); n++; }
  }
  render(); toast(n ? n + ' leftover lunches planned' : 'No dinners with extra servings (household size is ' + hh + ')');
};
ACT.budgetplan = async d => {
  const g = groceryRemaining(), tags = [...new Set(all('recipe').flatMap(recTags))];
  const v = await askForm('Fill dinners within a budget', [F('limit', 'Spend at most this week', 'money', { req: 1 }), F('tag', 'Only recipes tagged (optional)', 'sel', { o: ['any', ...tags], def: 'any' })], { limit: g ? Math.max(0, Math.round(g.left * 7 / Math.max(7, diffDays(today(), monthEnd(today())) + 1))) : 6000 }, { ok: 'Fill week' });
  if (!v) return;
  const recs = all('recipe').filter(r => v.tag === 'any' || recTags(r).includes(v.tag)).map(r => ({ r, c: recipeCost(r) })).sort(by(x => x.c));
  if (!recs.length) { toast('No recipes match'); return; }
  let spent = sum(all('meal').filter(m => m.date >= d.ws && m.date <= addDays(d.ws, 6)), mealCost), n = 0, prev = null, i = 0;
  for (let k = 0; k < 7; k++) {
    const day = addDays(d.ws, k); if (all('meal').some(m => m.date === day && m.slot === 'dinner')) continue;
    let pick = recs[i % recs.length]; if (prev && pick.r.id === prev && recs.length > 1) { i++; pick = recs[i % recs.length]; }
    if (spent + pick.c > v.limit) { pick = recs.find(x => x.r.id !== prev && spent + x.c <= v.limit) || null; if (!pick) break; }
    save('meal', { date: day, slot: 'dinner', recipe: pick.r.id, servings: pick.r.servings || 4 }, { quiet: true }); spent += pick.c; prev = pick.r.id; n++; i++;
  }
  render(); toast(n + ' dinners planned · about ' + money(spent) + ' this week');
};
ENT.recipe.extra = v => v.id ? `<button type="button" class="ghost wide" data-act="batch" data-id="${esc(v.id)}">Batch cook this…</button>` : '';
ACT.batch = async d => {
  const r = get('recipe', d.id), v = await askForm('Batch cook ' + r.name, [F('date', 'Cook on', 'date', { req: 1 }), F('servings', 'Total servings you\'ll make', 'num', { req: 1 }), F('slot', 'Eat portions at', 'sel', { o: ['lunch', 'dinner'], def: 'lunch' }), F('per', 'Servings per meal', 'num', { req: 1 })], { date: today(), servings: (r.servings || 4) * 2, per: cfg().householdSize || 2 }, { ok: 'Plan portions' });
  if (!v) return; closeAllModals();
  save('meal', { date: v.date, slot: 'dinner', recipe: r.id, servings: v.servings }, { quiet: true });
  let left = v.servings - (v.per || 1), day = 1, n = 0;
  while (left >= (v.per || 1) && day < 14) { const dt = addDays(v.date, day); if (!all('meal').some(m => m.date === dt && m.slot === v.slot)) { save('meal', { date: dt, slot: v.slot, recipe: r.id, servings: v.per, leftover: true }, { quiet: true }); left -= v.per; n++; } day++; }
  render(); toast(`Cook once, eat ${n + 1} times`);
};
