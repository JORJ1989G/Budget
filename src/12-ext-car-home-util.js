/* ================= cars extras (47–56) ================= */
newEnt('tire', { t: 'Tire set', p: 'Tires', f: [F('vehicle', 'Vehicle', 'ref', { ref: 'vehicle', req: 1, remember: 1 }), F('name', 'Set', 'text', { req: 1, ph: 'All-seasons' }), F('installed', 'Installed on', 'date'), F('installedMiles', 'Installed at (miles)', 'num'), F('tread', 'Tread depth (32nds of an inch)', 'num', { hint: 'New tires are about 10/32. Replace at 4/32; 2/32 is the legal minimum in most states.' }), F('dotYear', 'Year made (from the DOT code)', 'num'), F('treadChecked', 'Tread last measured', 'date')], label: r => r.name, sub: r => (get('vehicle', r.vehicle)?.name || '') + (r.tread != null ? ' · ' + r.tread + '/32"' : '') + (r.dotYear ? ' · made ' + r.dotYear : ''), sort: r => r.installed || '', dir: -1 });
newEnt('commute', { t: 'Commute', p: 'Commutes', f: [F('member', 'Who', 'member'), F('vehicle', 'Vehicle', 'ref', { ref: 'vehicle' }), F('miles', 'Miles one way', 'num', { req: 1 }), F('days', 'Days per week', 'num', { def: 5 }), F('parking', 'Parking per day', 'money'), F('tolls', 'Tolls per day', 'money')], label: r => M(r.member) + "'s commute", sub: r => num(r.miles) + ' mi each way · ' + r.days + ' days/wk', amt: r => -commuteCost(r).month });
newEnt('doc', { t: 'Document', p: 'Documents', f: [F('title', 'Title', 'text', { req: 1 }), F('kind', 'Type', 'sel', { o: ['registration', 'insurance card', 'title', 'manual', 'warranty', 'receipt', 'lease', 'move-in photos', 'other'], def: 'other' }), F('vehicle', 'Vehicle', 'ref', { ref: 'vehicle' }), F('item', 'Home item', 'ref', { ref: 'inv' }), F('photo', 'Photo or scan', 'photo'), F('link', 'Link (https://…)', 'text'), F('expires', 'Expires', 'date'), F('notes', 'Notes', 'area')], label: r => r.title, sub: r => r.kind + (r.expires ? ' · expires ' + fmtDate(r.expires) : '') + (get('vehicle', r.vehicle) ? ' · ' + get('vehicle', r.vehicle).name : '') + (get('inv', r.item) ? ' · ' + get('inv', r.item).name : '') });
newEnt('carbook', { t: 'Car booking', p: 'Car schedule', f: [F('vehicle', 'Vehicle', 'ref', { ref: 'vehicle', req: 1 }), F('member', 'Who', 'member'), F('date', 'Date', 'date', { def: today, req: 1 }), F('from', 'From (e.g. 08:00)', 'text', { def: '08:00', req: 1 }), F('to', 'Until (e.g. 17:30)', 'text', { def: '17:00', req: 1 }), F('note', 'Where', 'text')], label: r => (get('vehicle', r.vehicle)?.name || 'Car') + ' · ' + M(r.member), sub: r => fmtDate(r.date, { weekday: 'short', month: 'short', day: 'numeric' }) + ' ' + r.from + '–' + r.to + (r.note ? ' · ' + r.note : ''), sort: r => r.date + r.from, dir: 1 });
const hhmm = s => { const m = String(s || '').match(/(\d{1,2})[:.]?(\d{2})?\s*(am|pm)?/i); if (!m) return 0; let h = +m[1] % 24; if (m[3]) { h = h % 12 + (/pm/i.test(m[3]) ? 12 : 0); } return h * 60 + (+m[2] || 0); };
ENT.carbook.check = async (v, old) => {
  const clash = all('carbook').find(b => b.id !== old.id && b.vehicle === v.vehicle && b.date === v.date && hhmm(v.from) < hhmm(b.to) && hhmm(b.from) < hhmm(v.to));
  if (clash) return (await confirmBox(`${M(clash.member)} already has ${get('vehicle', v.vehicle)?.name || 'that car'} ${clash.from}–${clash.to} that day.`, { title: 'Double-booked', ok: 'Book anyway' })) || false;
  return true;
};
const latestPpg = () => (all('fuel').filter(f => f.ppg).sort(by(f => f.date, -1))[0]?.ppg) || 3.25;
const vehMpg = vid => (vid && mpgStats(vid).avg) || (all('vehicle')[0] && mpgStats(all('vehicle')[0].id).avg) || 25;
function commuteCost(c) { const wk = (c.miles || 0) * 2 * (c.days || 0) / vehMpg(c.vehicle) * latestPpg() * 100 + ((c.parking || 0) + (c.tolls || 0)) * (c.days || 0); return { week: Math.round(wk), month: Math.round(wk * 52 / 12) }; }
function tireStatus(t) { const age = t.dotYear ? +today().slice(0, 4) - t.dotYear : null, out = []; if (t.tread != null && t.tread <= 2) out.push(['bad', 'at the legal minimum']); else if (t.tread != null && t.tread <= 4) out.push(['warn', 'replace soon']); if (age != null && age >= 6) out.push([age >= 10 ? 'bad' : 'warn', age + ' years old']); return out; }
XT['vehicles:tires'] = () => listView('tires', 'tire', all('tire'), { badge: t => tireStatus(t).map(([c, s]) => ` <span class="pill ${c}">${s}</span>`).join('') });
XT['vehicles:docs'] = () => listView('vdocs', 'doc', all('doc').filter(d => d.vehicle), { addLabel: 'Add a car document', addDef: { kind: 'registration', vehicle: all('vehicle')[0]?.id || '' }, lead: d => d.photo ? `<img class="thumb" src="${esc(d.photo)}" alt="">` : '' });
XT['vehicles:sched'] = () => {
  const t = today(), days = Array.from({ length: 7 }, (_, i) => addDays(t, i)), bk = all('carbook').filter(b => b.date >= t && b.date <= days[6]);
  return days.map(d => { const xs = bk.filter(b => b.date === d).sort(by(b => b.from)); return `<section class="card"><h3>${fmtDate(d, { weekday: 'long', month: 'short', day: 'numeric' })}</h3>${xs.map(b => `<button class="mrow" data-act="edit" data-e="carbook" data-id="${esc(b.id)}"><span>${esc(get('vehicle', b.vehicle)?.name || 'Car')} · ${esc(M(b.member))}<small>${esc(b.from)}–${esc(b.to)}${b.note ? ' · ' + esc(b.note) : ''}</small></span></button>`).join('') || '<p class="mut small">Both cars free.</p>'}</section>`; }).join('') + `<div class="listfoot">${addBtn('carbook', 'Book a car')}</div>`;
};
XT['vehicles:commute'] = () => { const cs = all('commute'); return `<section class="card stats3">${stat('Per week', money(sum(cs, c => commuteCost(c).week), { whole: 1 }))}${stat('Per month', money(sum(cs, c => commuteCost(c).month), { whole: 1 }))}${stat('Gas price used', '$' + num(latestPpg(), 3))}</section><p class="mut small">Uses each car's average MPG and your latest fill-up price.</p>` + listView('commutes', 'commute', cs, {}); };
HOOKS.vehicle = (r, prev) => { if (prev && prev.value && r.value !== prev.value) save('vehicle', { id: r.id, vhist: [...(prev.vhist || []), { date: today(), value: prev.value }] }, { quiet: true, noHook: true }); };
function sellOrKeep(v) {
  const ow = ownership(v.id), open = sum(all('repair').filter(r => r.vehicle === v.id && r.status !== 'Done'), repairCost);
  if (!v.value) return '';
  const burden = (ow.rep + open) / v.value, h = (v.vhist || []).slice(-1)[0];
  const trend = h ? ` Value ${v.value < h.value ? 'down' : 'up'} ${money(Math.abs(v.value - h.value), { whole: 1 })} since ${fmtDate(h.date)}.` : '';
  return `<p class="small ${burden > 0.4 ? 'bad' : ''}"><b>${burden > 0.4 ? 'Think about selling' : 'Keep it'}:</b> repairs (last 12 months plus open quotes) are ${pct(burden)} of its ${money(v.value, { whole: 1 })} value.${trend}</p>`;
}
ACT.recall = d => { const v = get('vehicle', d.id); openModal(`<h2>Check ${esc(v.name)} for recalls</h2><p class="small">Open the official recall lookup and enter the VIN.</p>${v.vin ? `<p class="bcnum">${esc(v.vin)}</p><button class="ghost wide" data-act="copyvin" data-v="${esc(v.vin)}">Copy VIN</button>` : '<p class="warn small">Add the VIN to this vehicle first (it\'s on your registration and insurance card).</p>'}<a class="btn wide" href="https://www.nhtsa.gov/recalls" target="_blank" rel="noopener">Open NHTSA recall lookup</a><p class="mut small">nhtsa.gov/recalls — the US government lookup.</p><div class="actions"><span></span><button class="ghost" data-act="recalldone" data-id="${esc(v.id)}">I checked today</button></div>`); };
ACT.copyvin = async d => { try { await navigator.clipboard.writeText(d.v); toast('VIN copied'); } catch { toast('Select and copy the VIN'); } };
ACT.recalldone = d => { save('vehicle', { id: d.id, recallChecked: today() }); closeModal(); toast('Next reminder in 6 months'); };
HOOKS.trip = r => {
  const v = get('vehicle', r.vehicle); if (!r.deleted && v && (r.endOdo || 0) > (v.odometer || 0)) save('vehicle', { id: v.id, odometer: r.endOdo }, { quiet: true });
  const extra = (r.parking || 0) + (r.tolls || 0);
  if (r.deleted || !extra) postTx('trip', r.id, null);
  else postTx('trip', r.id, { kind: 'expense', amount: extra, date: r.date, account: prefs().last_fuel_account || all('account')[0]?.id || '', category: catByRole('gas'), payee: 'Parking & tolls' + (r.notes ? ': ' + r.notes : '') });
};

/* ================= home care (57–65) ================= */
newEnt('hmaint', { t: 'Home task', p: 'Home maintenance', f: [F('task', 'Task', 'text', { req: 1 }), F('month', 'Best month (1–12)', 'num'), F('everyMonths', 'Every (months)', 'num', { def: 12 }), F('lastDone', 'Last done', 'date'), F('notes', 'Notes', 'text')], label: r => r.task, sub: r => hmDue(r).text, sort: r => hmDue(r).date, dir: 1 });
newEnt('pro', { t: 'Contractor', p: 'Contractors', f: [F('name', 'Name or company', 'text', { req: 1 }), F('trade', 'Trade', 'text', { ph: 'Plumber' }), F('phone', 'Phone', 'text'), F('email', 'Email', 'text'), F('rating', 'Your rating (1–5)', 'num'), F('notes', 'Notes', 'area')], label: r => r.name, sub: r => [r.trade, r.rating ? '★'.repeat(Math.min(5, Math.round(r.rating))) : '', r.phone].filter(Boolean).join(' · ') });
newEnt('check', { t: 'Checklist item', p: 'Checklists', f: [F('list', 'Checklist', 'text', { req: 1 }), F('title', 'Item', 'text', { req: 1 }), F('due', 'Due', 'date'), F('member', 'Who', 'member'), F('done', 'Done', 'bool')], label: r => r.title, sub: r => [r.due ? 'due ' + fmtDate(r.due) : '', memberName(r.member)].filter(Boolean).join(' · '), sort: r => (r.done ? '1' : '0') + (r.due || '9') + r.createdAt, dir: 1 });
newEnt('asset', { t: 'Asset', p: 'Home & assets', f: [F('name', 'Name', 'text', { req: 1, ph: 'Our house' }), F('kind', 'Type', 'sel', { o: ['Home', 'Rental deposit', 'Other'], def: 'Home' }), F('value', 'Current value (or deposit)', 'money', { req: 1 }), F('loan', 'Mortgage or loan', 'ref', { ref: 'loan', show: r => r.kind !== 'Rental deposit' }), F('paidDate', 'Deposit paid on', 'date', { show: r => r.kind === 'Rental deposit' }), F('landlord', 'Landlord / contact', 'text', { show: r => r.kind === 'Rental deposit' }), F('notes', 'Notes', 'area')], label: r => r.name, sub: r => r.kind + (get('loan', r.loan) ? ' · equity ' + money(r.value - get('loan', r.loan).balance, { whole: 1 }) : ''), amt: r => r.value });
HOOKS.asset = (r, prev) => { if (prev && prev.value && r.value !== prev.value) save('asset', { id: r.id, hist: [...(prev.hist || []), { date: today(), value: prev.value }] }, { quiet: true, noHook: true }); };
function hmDue(h) {
  let d; if (h.lastDone) d = addMonths(h.lastDone, h.everyMonths || 12); else if (h.month) { d = today().slice(0, 5) + pad(h.month) + '-01'; if (monthEnd(d) < today()) d = addMonths(d, 12); } else d = today();
  const n = diffDays(today(), d); return { date: d, n, text: (n < 0 ? 'overdue since ' : 'due ') + fmtDate(d, { month: 'short', year: 'numeric' }) + (h.everyMonths ? ' · every ' + h.everyMonths + ' mo' : '') };
}
const HM_PRESET = [['Replace HVAC filter', 1, 3], ['Test smoke and CO detectors', 3, 6], ['Clean gutters', 4, 6], ['Service the AC', 4, 12], ['Check roof and flashing', 5, 12], ['Clean dryer vent', 6, 12], ['Clean fridge coils', 7, 12], ['Flush the water heater', 9, 12], ['Service the furnace', 10, 12], ['Reverse ceiling fans', 10, 6], ['Shut off and drain outdoor faucets', 11, 12], ['Check fire extinguisher', 1, 12], ['Re-caulk tub and sinks', 2, 12], ['Clean range hood filter', 1, 3]];
const CHECK_PRESETS = {
  'Moving': ['Get 3 moving quotes', 'Book movers or truck', 'Collect boxes and tape', 'Forward mail (USPS)', 'Schedule utility shut-off at old place', 'Set up utilities at new place', 'Update address: bank, cards, employer', 'Update address: insurance and DMV', 'Label boxes with room and box number', 'Pack an open-first box', 'Photograph old place when empty', 'Return keys and get deposit info'],
  'Renter move-in': ['Photograph every room before unpacking', 'Note existing damage in writing', 'Send the damage list to the landlord', 'Test smoke detectors', 'Find the water shut-off and breaker box', 'Get renter\'s insurance', 'Save the lease in Documents', 'Record the deposit amount and date'],
  'Renter move-out': ['Give written notice on time', 'Patch small nail holes', 'Deep clean kitchen and bathrooms', 'Photograph every room when empty', 'Do a walk-through with the landlord', 'Return all keys', 'Give a forwarding address for the deposit', 'Follow up if the deposit is late']
};
VIEWS.home = () => {
  const tb = tab('home', 'seasonal');
  const bar = tabsBar('home', [['seasonal', 'Maintenance'], ['pros', 'Contractors'], ['lists', 'Checklists'], ['value', 'Home value'], ['docs', 'Documents'], ['ages', 'Appliance ages']], tb);
  if (tb === 'pros') return bar + listView('pros', 'pro', all('pro'), { sorts: [['Name', p => p.name.toLowerCase(), 1], ['Rating', p => p.rating || 0, -1]], trail: p => { const jobs = all('repair').filter(r => r.pro === p.id); return jobs.length ? `<span class="amt">${jobs.length} jobs<small>${money(sum(jobs, r => r.actual || repairCost(r)), { whole: 1 })}</small></span>` : ''; } });
  if (tb === 'docs') return bar + listView('docs', 'doc', all('doc'), { lead: d => d.photo ? `<img class="thumb" src="${esc(d.photo)}" alt="">` : '', filters: [['All', () => true], ['Home', d => !d.vehicle], ['Cars', d => !!d.vehicle], ['Expiring', d => d.expires && diffDays(today(), d.expires) <= 60]] });
  if (tb === 'lists') {
    const lists = [...new Set(all('check').map(c => c.list))].sort(), cur = prefs().curCheck && lists.includes(prefs().curCheck) ? prefs().curCheck : lists[0];
    return bar + `<div class="chips">${lists.map(l => `<button class="chip${l === cur ? ' on' : ''}" data-act="pickcheck" data-l="${esc(l)}">${esc(l)} <span>${all('check').filter(c => c.list === l && !c.done).length}</span></button>`).join('')}</div>
    <div class="row2">${Object.keys(CHECK_PRESETS).filter(k => !lists.includes(k)).map(k => `<button class="ghost sm" data-act="loadcheck" data-k="${esc(k)}">+ ${esc(k)} checklist</button>`).join('')}</div>` +
      (cur ? listView('checks', 'check', all('check').filter(c => c.list === cur), { lead: c => `<label class="chk"><input type="checkbox" data-ch="checkdone" data-id="${esc(c.id)}"${c.done ? ' checked' : ''}><span class="sr">Done</span></label>`, addDef: { list: cur }, addLabel: 'Add item', sorts: [['To do first', c => (c.done ? '1' : '0') + (c.due || '9'), 1]] }) : empty('Start a checklist above, or add your own.', addBtn('check', 'New checklist item')));
  }
  if (tb === 'value') {
    const as = all('asset'), eq = sum(as.filter(a => a.kind === 'Home'), a => a.value - (get('loan', a.loan)?.balance || 0));
    return bar + `<section class="card stats3">${stat('Home equity', money(eq, { whole: 1 }), eq >= 0 ? 'good' : 'bad')}${stat('Deposits held', money(sum(as.filter(a => a.kind === 'Rental deposit'), a => a.value), { whole: 1 }))}${stat('Other assets', money(sum(as.filter(a => a.kind === 'Other'), a => a.value), { whole: 1 }))}</section>` +
      as.filter(a => (a.hist || []).length).map((a, i) => { const h = [...a.hist, { date: today(), value: a.value }]; return `<section class="card">${lineChart('av' + i, { labels: h.map(x => fmtDate(x.date, { month: 'short', year: '2-digit' })), series: [{ name: 'Value', vals: h.map(x => x.value / 100) }], dots: 1, h: 150, yfmt: (v, f) => f ? money(v * 100, { whole: 1 }) : '$' + num(v / 1000, 0) + 'k', title: a.name + ' value' })}</section>`; }).join('') +
      listView('assets', 'asset', as, {}) + `<p class="mut small">Update the value now and then (from a recent appraisal or a home-value site) to watch equity grow. Values count toward net worth.</p>`;
  }
  if (tb === 'ages') {
    const items = all('inv').filter(i => i.purchased && !/pantry|fridge|freezer/i.test(i.room || '')).map(i => ({ i, age: diffDays(i.purchased, today()) / 365.25, life: i.lifespan || LIFESPAN(i) })).filter(x => x.life).sort(by(x => x.age / x.life, -1));
    return bar + `<p class="mut small">Typical lifespans; set your own on each item. Start saving before something wears out.</p>` + (items.length ? meters(items.map(x => ({ label: x.i.name, val: x.age, max: x.life, right: num(x.age, 1) + ' of ~' + x.life + ' yrs' }))) : empty('Add purchase dates to appliances in Home inventory.'));
  }
  const tasks = all('hmaint');
  return bar + (tasks.length ? '' : `<section class="card"><p>Start with a list of common seasonal tasks?</p><button class="btn" data-act="hmpreset">Add ${HM_PRESET.length} common tasks</button></section>`) +
    listView('hm', 'hmaint', tasks, { badge: h => hmDue(h).n < 0 ? ' <span class="pill bad">overdue</span>' : hmDue(h).n <= 30 ? ' <span class="pill warn">this month</span>' : '', trail: h => `<button class="ghost sm" data-act="hmdone" data-id="${esc(h.id)}">Done</button>`, sorts: [['Due soonest', h => hmDue(h).date, 1], ['Task', h => h.task.toLowerCase(), 1]] });
};
const LIFESPAN = i => { const n = (i.name + ' ' + (i.category || '')).toLowerCase(); return /fridge|refrigerator/.test(n) ? 13 : /washer|dryer/.test(n) ? 11 : /dishwasher/.test(n) ? 9 : /water heater/.test(n) ? 10 : /furnace/.test(n) ? 18 : /\bac\b|air cond/.test(n) ? 15 : /microwave/.test(n) ? 9 : /tv|television/.test(n) ? 8 : /laptop|computer/.test(n) ? 5 : /phone/.test(n) ? 3 : /oven|range|stove/.test(n) ? 15 : /appliance/.test(n) ? 10 : 0; };
ACT.hmpreset = () => { HM_PRESET.forEach(([task, month, everyMonths]) => save('hmaint', { task, month, everyMonths }, { quiet: true })); render(); };
ACT.hmdone = d => save('hmaint', { id: d.id, lastDone: today() });
ACT.pickcheck = d => { setPref('curCheck', d.l); render(); };
ACT.loadcheck = d => { CHECK_PRESETS[d.k].forEach(title => save('check', { list: d.k, title, done: false }, { quiet: true })); setPref('curCheck', d.k); render(); };
ON.checkdone = (d, el) => save('check', { id: d.id, done: el.checked });
/* inventory: docs on items, box view, room claim report */
ENT.inv.extra = v => { if (!v.id) return ''; const ds = all('doc').filter(d => d.item === v.id); const life = v.lifespan || LIFESPAN(v); return `${v.purchased && life ? `<p class="small">${num(diffDays(v.purchased, today()) / 365.25, 1)} years old · typical life about ${life} years.</p>` : ''}<h4>Manuals & warranty papers</h4><div class="mini">${ds.map(d => `<div class="mrow"><span>${esc(d.title)}<small>${esc(d.kind)}</small></span>${d.photo ? `<img class="thumb" src="${esc(d.photo)}" alt="">` : ''}</div>`).join('') || '<p class="mut small">None yet.</p>'}</div><button type="button" class="ghost" data-act="add" data-e="doc" data-def='${esc(JSON.stringify({ item: v.id, kind: 'manual', title: v.name + ' manual' }))}'>Attach a document</button>`; };
ACT.claimroom = d => {
  const items = all('inv').filter(i => (i.room || 'Unassigned') === d.r);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Claim: ${esc(d.r)}</title><style>body{font:14px/1.4 system-ui;margin:32px;color:#111}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:6px;text-align:left;vertical-align:top}img{max-width:120px}</style></head><body><h1>Insurance claim — ${esc(d.r)}</h1><p>${esc(cfg().name)} · prepared ${fmtDateY(today())} · ${items.length} items · total ${money(sum(items, i => i.value || i.price || 0))}</p><table><tr><th>Item</th><th>Serial</th><th>Bought</th><th>Paid</th><th>Value now</th><th>Photo</th><th>Receipt</th></tr>${items.map(i => `<tr><td>${esc(i.name)}</td><td>${esc(i.serial || '')}</td><td>${esc(i.purchased || '')}</td><td>${money(i.price || 0)}</td><td>${money(i.value || i.price || 0)}</td><td>${i.photo ? `<img src="${esc(i.photo)}">` : ''}</td><td>${i.receipt ? `<img src="${esc(i.receipt)}">` : ''}</td></tr>`).join('')}</table></body></html>`;
  offerFile('claim-' + d.r.toLowerCase().replace(/\W+/g, '-') + '.html', html, 'text/html');
};

/* ================= utilities extras (66–71) ================= */
newEnt('meter', { t: 'Meter reading', p: 'Meter readings', f: [F('uacct', 'Utility', 'ref', { ref: 'uacct', req: 1, remember: 1 }), F('date', 'Date', 'date', { def: today, req: 1 }), F('reading', 'Meter reading', 'num', { req: 1 })], label: r => utilName(r.uacct), sub: r => fmtDate(r.date) + ' · ' + num(r.reading, 0), sort: r => r.date, dir: -1 });
function meterProjection(a) {
  const rs = all('meter').filter(m => m.uacct === a.id).sort(by(m => m.date)), bs = all('ubill').filter(b => b.uacct === a.id).sort(by(b => b.end)), last = bs[bs.length - 1];
  if (rs.length < 2) return null;
  const r1 = rs[rs.length - 1], since = last ? rs.filter(m => m.date >= addDays(last.end, -3))[0] || rs[0] : rs[0];
  if (since === r1) return null;
  const days = Math.max(1, diffDays(since.date, r1.date)), used = r1.reading - since.reading, daily = used / days;
  const rate = last && last.usage ? last.amount / last.usage : 0, typical = bs.slice(-3).filter(b => b.usage && b.start).map(b => b.usage / Math.max(1, diffDays(b.start, b.end)));
  const tDaily = typical.length ? sum(typical) / typical.length : 0;
  return { daily, used, days, proj: rate ? Math.round(daily * 30 * rate) : 0, tDaily, high: tDaily && daily > tDaily * 1.5 };
}
XT['utilities:meter'] = () => all('uacct').map(a => { const p = meterProjection(a); return p ? `<section class="card"><h3>${esc(a.type)}</h3><div class="stats3">${stat('Per day now', num(p.daily, 1) + ' ' + esc(a.unit))}${stat('Usual per day', p.tDaily ? num(p.tDaily, 1) : '—', '')}${stat('Projected bill', p.proj ? money(p.proj, { whole: 1 }) : '—', p.high ? 'bad' : '')}</div>${p.high ? `<p class="bad small">${a.type === 'Water' ? 'Possible leak: water use is over 1.5× normal. Check toilets (food coloring in the tank), faucets and outdoor lines.' : 'Usage is running over 1.5× normal.'}</p>` : ''}</section>` : ''; }).join('') + `<p class="mut small">Read your meter the day your bill period ends and again any time to project the next bill and catch leaks early.</p>` + listView('meters', 'meter', all('meter'), {});
XT['utilities:plans'] = () => {
  const pw = all('uacct').filter(a => a.type === 'Power'), bs = all('ubill').filter(b => pw.some(a => a.id === b.uacct) && b.end >= addDays(today(), -365));
  const kwh = sum(bs, b => b.usage || 0) || 9000, rate = sum(bs, b => b.usage || 0) ? sum(bs, b => b.amount) / sum(bs, b => b.usage) / 100 : 0.155;
  const bb = all('uacct').filter(a => a.budgetBill).map(a => { const xs = all('ubill').filter(b => b.uacct === a.id && b.end >= addDays(today(), -365)); const actual = sum(xs, b => b.amount), paid = (a.budgetAmount || 0) * xs.length; return `<div class="mrow"><span>${esc(a.type)} · ${esc(a.provider)}<small>actual charges ${money(actual)} vs ${money(paid)} paid over ${xs.length} months</small></span><b class="${actual > paid ? 'bad' : 'good'}">${actual > paid ? 'you owe ' + money(actual - paid) : 'credit ' + money(paid - actual)}</b></div>`; });
  return `<section class="card"><h3>Budget billing true-up</h3>${bb.length ? `<div class="mini">${bb.join('')}</div>` : '<p class="mut small">Turn on budget billing on a utility account to track it.</p>'}</section>` +
    calcCard('rateplan', 'Flat rate vs time-of-use', [F('rp_kwh', 'kWh per year', 'num', { def: Math.round(kwh) }), F('rp_flat', 'Flat rate ($/kWh)', 'num', { def: Math.round(rate * 1000) / 1000, step: '0.001' }), F('rp_peak', 'Share of use at peak (%)', 'num', { def: 35 }), F('rp_pr', 'Peak rate ($/kWh)', 'num', { def: 0.28, step: '0.001' }), F('rp_or', 'Off-peak rate ($/kWh)', 'num', { def: 0.11, step: '0.001' })],
      v => { const flat = v.rp_kwh * v.rp_flat, tou = v.rp_kwh * (v.rp_peak / 100 * v.rp_pr + (1 - v.rp_peak / 100) * v.rp_or); return `<p class="big2">${tou < flat ? 'Time-of-use saves ' + money((flat - tou) * 100, { whole: 1 }) + '/yr' : 'Flat rate is cheaper by ' + money((tou - flat) * 100, { whole: 1 }) + '/yr'}</p><p class="mut small">Flat ${money(flat * 100, { whole: 1 })} vs time-of-use ${money(tou * 100, { whole: 1 })} a year. Shifting laundry, dishes and EV charging off-peak lowers your peak share.</p>`; });
};
/* weather-adjusted and goal-aware spike check (replaces the simple one) */
utilSpikes = function () {
  const out = [], dd = b => b.avgTemp != null && b.avgTemp !== '' && b.start ? Math.max(1, Math.abs(65 - b.avgTemp)) * Math.max(1, diffDays(b.start, b.end)) : null;
  for (const a of all('uacct')) {
    const bs = all('ubill').filter(b => b.uacct === a.id).sort(by(b => b.end)); if (bs.length < 2) continue;
    const last = bs[bs.length - 1], prev3 = bs.slice(-4, -1), avg = prev3.length ? sum(prev3, b => b.amount) / prev3.length : 0;
    const ly = bs.find(b => b.end.slice(0, 7) === addMonths(last.end, -12).slice(0, 7));
    if (ly && dd(last) && dd(ly) && last.usage && ly.usage) { const r = (last.usage / dd(last)) / (ly.usage / dd(ly)); if (r > 1.2) out.push({ id: last.id, msg: `${a.type} use is ${pct(r - 1)} higher than last year after adjusting for weather` }); continue; }
    if (a.type === 'Water' && ly && ly.usage && last.usage > ly.usage * 1.5) out.push({ id: last.id + 'w', msg: `Water use is ${pct(last.usage / ly.usage - 1)} above last year — check for a leak` });
    else if (avg && last.amount > avg * 1.2) out.push({ id: last.id, msg: `${a.type} bill ${money(last.amount)} is ${pct(last.amount / avg - 1)} above the 3-month average` });
    else if (ly && last.amount > ly.amount * 1.2) out.push({ id: last.id, msg: `${a.type} bill ${money(last.amount)} is ${pct(last.amount / ly.amount - 1)} above the same month last year` });
    if (a.goalPct && ly && ly.usage && last.usage) { const tgt = ly.usage * (1 - a.goalPct / 100); if (last.usage > tgt) out.push({ id: last.id + 'g', msg: `${a.type}: ${num(last.usage)} ${a.unit} vs your goal of ${num(tgt)} (−${a.goalPct}%)` }); }
  }
  for (const a of all('uacct')) { const p = meterProjection(a); if (p && p.high) out.push({ id: 'm' + a.id + today().slice(0, 7), msg: a.type === 'Water' ? 'Water use is over 1.5× normal since your last reading — possible leak' : a.type + ' use is running high since your last reading' }); }
  return out;
};
