/* =====================================================================
   EXTENSIONS (features 1–100). New entities sync in one shared collection.
   ===================================================================== */
const XT = {}; // 'route:tab' -> view function
const xtab = (r, tb) => XT[r + ':' + tb] ? XT[r + ':' + tb]() : null;
const addF = (e, ...fs) => ENT[e].f.push(...fs);
const newEnt = (k, def) => { ENT[k] = def; DB[k] = DB[k] || new Map(); };
MODULES.splice(MODULES.findIndex(m => m.id === 'review'), 0,
  { id: 'goals', t: 'Savings goals' }, { id: 'family', t: 'Couples & kids' }, { id: 'home', t: 'Home care' }, { id: 'tools', t: 'Calculators' }, { id: 'reports', t: 'Reports & taxes' }, { id: 'glance', t: 'Glance' });
Object.assign(DEFAULT_CFG, { householdSize: 2, irregular: false, allowance: 0, allowanceDay: '1', approvalOver: 0, officePct: 0, boughtLunch: 1200 });

/* ---- fields added to existing records ---- */
addF('member', F('pocket', 'Personal money per month', 'money', { hint: 'Spending from it is private to that person.' }));
addF('income', F('taxPct', 'Set aside for taxes (%)', 'num', { hint: 'For side or self-employed income. Goes to a Tax set-aside fund when you record it.' }));
addF('tx', F('share', 'Shared expense', 'sel', { o: ['not shared', '50/50', 'by income'], def: 'not shared', show: r => r.kind === 'expense' }));
addF('bill', F('owner', 'Who pays it', 'member'), F('remind', 'Remind me (days before)', 'num', { def: 3 }), F('grace', 'Grace period (days after due)', 'num'), F('negNotes', 'Negotiation notes', 'area', { rows: 2 }));
addF('store', F('aisles', 'Aisle order (one section per line)', 'area', { rows: 4, ph: 'Produce\nBakery\nDairy' }));
addF('meal', F('leftover', 'Leftovers (no new cost)', 'bool'));
addF('inv', F('frozenOn', 'Frozen on', 'date', { show: r => /freezer/i.test(r.room || '') }), F('lifespan', 'Expected life (years)', 'num'), F('box', 'Moving box', 'text', { ph: 'Box 12 — kitchen' }));
addF('vehicle', F('recallChecked', 'Recalls last checked', 'date'));
addF('trip', F('parking', 'Parking', 'money'), F('tolls', 'Tolls', 'money'));
addF('repair', F('pro', 'Contractor', 'ref', { ref: 'pro' }), F('before', 'Before photo', 'photo'), F('after', 'After photo', 'photo'));
addF('uacct', F('goalPct', 'Usage goal: cut by (%)', 'num'), F('budgetBill', 'On budget billing', 'bool'), F('budgetAmount', 'Budget bill amount', 'money', { show: r => r.budgetBill }));
addF('ubill', F('avgTemp', 'Average outdoor temp (°F, optional)', 'num'));
addF('sub', F('annualPrice', 'Annual plan price (if offered)', 'money'), F('loginOwner', 'Account owner', 'member'), F('seats', 'Seats on plan', 'num'), F('seatsUsed', 'Who has a seat', 'text'),
  F('cancelUrl', 'Cancel page link (https://…)', 'text'), F('cancelSteps', 'How to cancel', 'area', { rows: 3 }));
addF('loan', F('limit', 'Credit limit', 'money', { show: r => r.type === 'credit card' }), F('minPct', 'Minimum payment: % of balance + interest', 'num', { def: 1, show: r => r.type === 'credit card' }), F('minFloor', 'Minimum payment floor', 'money', { def: 2500, show: r => r.type === 'credit card' }));
addF('fund', F('photo', 'Goal photo', 'photo'));

/* ---- new records ---- */
const M = id => memberName(id) || 'someone';
newEnt('move', { t: 'Money move', p: 'Money moves', f: [F('from', 'From category', 'ref', { ref: 'category', req: 1 }), F('to', 'To category', 'ref', { ref: 'category', req: 1 }), F('amount', 'Amount', 'money', { req: 1 }), F('month', 'Month (YYYY-MM)', 'text', { def: () => today().slice(0, 7), req: 1 }), F('note', 'Why', 'text')], label: r => catName(r.from) + ' → ' + catName(r.to), sub: r => r.month + (r.note ? ' · ' + r.note : ''), amt: r => r.amount, sort: r => r.createdAt, dir: -1 });
newEnt('alloc', { t: 'Paycheck split line', p: 'Paycheck split', f: [F('income', 'Paycheck', 'ref', { ref: 'income', req: 1 }), F('kind', 'Send to', 'sel', { o: ['fund', 'transfer', 'category'], def: 'fund' }), F('fund', 'Sinking fund', 'ref', { ref: 'fund', show: r => r.kind === 'fund' }), F('account', 'Account (transfer to)', 'ref', { ref: 'account', show: r => r.kind === 'transfer' }), F('category', 'Category (earmark)', 'ref', { ref: 'category', show: r => r.kind === 'category' }), F('amount', 'Fixed amount', 'money'), F('pct', 'Or % of the paycheck', 'num')], label: r => r.kind === 'fund' ? (get('fund', r.fund)?.name || 'Fund') : r.kind === 'transfer' ? 'Transfer to ' + (get('account', r.account)?.name || 'account') : 'Earmark ' + catName(r.category), sub: r => get('income', r.income)?.name || '', amt: r => r.amount || 0 });
newEnt('settle', { t: 'Settle-up', p: 'Settle-ups', f: [F('from', 'Paid by', 'member', { req: 1 }), F('to', 'Paid to', 'member', { req: 1 }), F('amount', 'Amount', 'money', { req: 1 }), F('date', 'Date', 'date', { def: today })], label: r => M(r.from) + ' paid ' + M(r.to), sub: r => fmtDate(r.date), amt: r => r.amount, sort: r => r.date, dir: -1 });
newEnt('tmpl', { t: 'Budget template', p: 'Budget templates', f: [F('name', 'Name', 'text', { req: 1 })], label: r => r.name, sub: r => Object.keys(r.targets || {}).length + ' categories' });
newEnt('bmonth', { t: 'Month plan', p: 'Month plans', f: [F('month', 'Month', 'text', { req: 1 })], label: r => r.month, sub: () => '' });
newEnt('annual', { t: 'Yearly cost', p: 'Yearly costs', f: [F('name', 'What', 'text', { req: 1, ph: 'Holiday gifts' }), F('amount', 'Amount', 'money', { req: 1 }), F('month', 'Month it hits (1–12)', 'num', { req: 1 }), F('category', 'Category', 'ref', { ref: 'category' })], label: r => r.name, sub: r => monthName(r.month), amt: r => -r.amount });
newEnt('cashenv', { t: 'Cash envelope', p: 'Cash envelopes', f: [F('name', 'Envelope', 'text', { req: 1, ph: 'Groceries cash' }), F('category', 'Category', 'ref', { ref: 'category' }), F('budget', 'Refill to', 'money', { req: 1 }), F('balance', 'Cash in it now', 'money')], label: r => r.name, sub: r => money(r.balance) + ' of ' + money(r.budget), amt: r => r.balance });
const monthName = m => new Date(2026, (Number(m) || 1) - 1, 1).toLocaleDateString(undefined, { month: 'long' });

/* ---- 1, 11, 12: month targets with moves, templates, copy forward ---- */
function monthTarget(c, month) {
  const bm = all('bmonth').find(b => b.month === month), o = bm && bm.targets ? bm.targets[c.id] : undefined;
  let v = o != null ? Number(o) || 0 : (c.target || 0);
  for (const m of all('move')) if (m.month === month) { if (m.to === c.id) v += m.amount || 0; if (m.from === c.id) v -= m.amount || 0; }
  return v;
}
function setMonthTargets(month, targets) { const bm = all('bmonth').find(b => b.month === month); save('bmonth', { ...(bm ? { id: bm.id } : {}), month, targets }); }
ACT.copyfwd = async d => {
  const prev = addMonths(d.m + '-01', -1).slice(0, 7), t = {}; all('category').forEach(c => t[c.id] = monthTarget(c, prev));
  if (!await confirmBox(`Use ${fmtDate(prev + '-01', { month: 'long' })}'s targets (including money moves) for ${fmtDate(d.m + '-01', { month: 'long' })}?`, { ok: 'Copy forward' })) return;
  setMonthTargets(d.m, t); toast('Targets copied forward');
};
ACT.movemoney = d => openForm('move', {}, { defaults: { month: d.m } });
BUDGET_TABS.tmpl = () => {
  const m = addMonths(monthStart(today()), budgetOffset).slice(0, 7);
  const builtins = [['Normal', 1, 1], ['Lean month', 1, 0.7], ['Holiday month', 1, 1.5]];
  return `<section class="card"><h3>Apply to ${fmtDate(m + '-01', { month: 'long', year: 'numeric' })}</h3><p class="mut small">Templates set this month's targets without changing your usual ones.</p>
    <div class="mini">${builtins.map(([n, need, want]) => `<div class="mrow"><span>${n}<small>${n === 'Normal' ? 'your usual targets' : n === 'Lean month' ? 'Wants cut 30%' : 'Wants up 50% for gifts and travel'}</small></span><button class="ghost sm" data-act="applytmpl" data-b="${want}" data-m="${m}">Apply</button></div>`).join('')}
    ${all('tmpl').map(t => `<div class="mrow"><span>${esc(t.name)}<small>saved template</small></span><button class="ghost sm" data-act="applytmpl" data-id="${esc(t.id)}" data-m="${m}">Apply</button></div>`).join('')}</div>
    <div class="row2"><button class="ghost" data-act="savetmpl" data-m="${m}">Save this month as a template</button><button class="ghost" data-act="copyfwd" data-m="${m}">Copy last month forward</button></div></section>`;
};
ACT.applytmpl = d => {
  const t = {};
  if (d.id) Object.assign(t, get('tmpl', d.id)?.targets || {});
  else all('category').forEach(c => t[c.id] = c.group === 'Wants' ? Math.round((c.target || 0) * Number(d.b)) : (c.target || 0));
  setMonthTargets(d.m, t); toast('Template applied');
};
ACT.savetmpl = async d => { const v = await askForm('Save as template', [F('name', 'Template name', 'text', { req: 1 })], {}); if (!v) return; const t = {}; all('category').forEach(c => t[c.id] = monthTarget(c, d.m)); save('tmpl', { name: v.name, targets: t }); toast('Template saved'); };

/* ---- 4: irregular income baseline ---- */
function irregularBaseline() {
  const t = today(), months = [1, 2, 3].map(i => addMonths(monthStart(t), -i));
  const tot = months.map(m => sum(all('tx').filter(x => x.kind === 'income' && x.src !== 'adv-in' && x.date >= m && x.date <= monthEnd(m)), x => x.amount)).filter(v => v > 0);
  return tot.length ? Math.min(...tot) : null;
}

/* ---- 2, 10, 15: paycheck splitter ---- */
PAY_HOOK = (inc, date) => {
  const allocs = all('alloc').filter(a => a.income === inc.id), tax = inc.taxPct ? Math.round(inc.amount * inc.taxPct / 100) : 0;
  const nextP = nextPay(inc, date, true), bills = obligations(addDays(date, 0), addDays(nextP, -1), false);
  if (!allocs.length && !tax && !bills.length) return;
  const lines = allocs.map(a => ({ a, amt: a.amount || Math.round(inc.amount * (a.pct || 0) / 100) }));
  const left = inc.amount - tax - sum(lines, l => l.amt) - sum(bills, b => b.amt);
  const m = openModal(`<h2>Split this paycheck</h2><p class="mut">${esc(inc.name)} · ${money(inc.amount)} · ${fmtDate(date)}</p>
    <h4>Bills this paycheck covers (due before ${fmtDate(nextP)})</h4><div class="mini">${bills.map(b => `<div class="mrow"><span>${esc(b.name)}<small>${fmtDate(b.date)}</small></span><b>${money(b.amt)}</b></div>`).join('') || '<p class="mut small">None.</p>'}</div>
    ${lines.length || tax ? `<h4>Set aside now</h4><div class="mini">${lines.map(l => `<div class="mrow"><span>${esc(ENT.alloc.label(l.a))}<small>${l.a.kind === 'category' ? 'earmarked' : l.a.kind === 'transfer' ? 'moves money' : 'adds to the fund'}</small></span><b>${money(l.amt)}</b></div>`).join('')}${tax ? `<div class="mrow"><span>Tax set-aside<small>${num(inc.taxPct)}% of this paycheck</small></span><b>${money(tax)}</b></div>` : ''}</div>` : ''}
    <div class="mini"><div class="mrow tot"><span>Left for everyday spending</span><b class="${left < 0 ? 'bad' : ''}">${money(left)}</b></div></div>
    <div class="actions"><button class="ghost" data-act="close">Skip</button><span></span><button class="btn" id="dosplit"${lines.length || tax ? '' : ' hidden'}>Apply set-asides</button></div>`);
  $('#dosplit', m).onclick = () => {
    for (const l of lines) {
      if (l.a.kind === 'fund') { const f = get('fund', l.a.fund); if (f) save('fund', { id: f.id, balance: (f.balance || 0) + l.amt }, { quiet: true }); }
      if (l.a.kind === 'transfer' && l.a.account) postTx('split', l.a.id, { kind: 'transfer', amount: l.amt, date, account: inc.account, toAccount: l.a.account, payee: 'Paycheck split' }, date);
    }
    if (tax) { let f = all('fund').find(x => /tax set-aside/i.test(x.name)); if (!f) f = save('fund', { name: 'Tax set-aside', goal: 0, balance: 0, monthly: 0 }, { quiet: true }); save('fund', { id: f.id, balance: (f.balance || 0) + tax }, { quiet: true }); }
    closeModal(); render(); toast('Paycheck split applied');
  };
};

/* ---- 3, 17, 18, 19, 23: bills extras ---- */
function paycheckMatch(n = 4) {
  const t = today(), pays = incomeBetween(t, addDays(t, 75)).sort(by(p => p.date)).slice(0, n);
  return pays.map((p, i) => { const end = pays[i + 1] ? addDays(pays[i + 1].date, -1) : addDays(p.date, 14); const bills = obligations(p.date, end, false); return { p, end, bills, left: p.amt - sum(bills, b => b.amt) }; });
}
function billsExtras() {
  const y = today().slice(0, 4), fees = all('tx').filter(t => t.src === 'latefee' && t.date.slice(0, 4) === y), byBill = groupBy(fees, t => t.srcId.split(':')[0]);
  const auto = [...all('bill').filter(b => b.autopay).map(b => ({ n: b.name, a: b.account, amt: b.amount * (FREQ_PER_MONTH[b.freq] || 1) })), ...activeSubs().map(s => ({ n: s.service, a: s.account, amt: subMonthly(s) })), ...all('loan').filter(l => l.balance > 0).map(l => ({ n: l.name, a: l.account, amt: l.payment }))];
  const byAcct = groupBy(auto, x => x.a || '');
  return `<section class="card"><h3>Which paycheck pays which bill</h3>${paycheckMatch().map(x => `<h4>${esc(x.p.name)} · ${fmtDate(x.p.date)} · ${money(x.p.amt)}</h4><div class="mini">${x.bills.map(b => `<div class="mrow sub"><span>${esc(b.name)} · ${fmtDate(b.date)}</span><b>${money(b.amt)}</b></div>`).join('') || '<p class="mut small">No bills before the next paycheck.</p>'}<div class="mrow"><span>Left from this paycheck</span><b class="${x.left < 0 ? 'bad' : ''}">${money(x.left)}</b></div></div>`).join('') || '<p class="mut">Add your income to see this.</p>'}</section>
  <section class="card"><h3>Autopay audit</h3>${Object.entries(byAcct).map(([a, xs]) => `<h4>${esc(get('account', a)?.name || 'No account set')} · ${money(sum(xs, x => x.amt), { whole: 1 })}/mo</h4><div class="mini">${xs.map(x => `<div class="mrow sub"><span>${esc(x.n)}</span><b>${money(x.amt)}</b></div>`).join('')}</div>`).join('') || '<p class="mut">Nothing on autopay.</p>'}</section>
  <section class="card"><h3>Late fees this year · ${money(sum(fees, f => f.amount))}</h3>${Object.keys(byBill).length ? `<div class="mini">${Object.entries(byBill).map(([id, xs]) => `<div class="mrow"><span>${esc(get('bill', id)?.name || 'Bill')}<small>${xs.length} late ${xs.length === 1 ? 'fee' : 'fees'}</small></span><b>${money(sum(xs, x => x.amount))}</b></div>`).join('')}</div>` : '<p class="mut small">None. Log one from a bill\'s Late fee button.</p>'}</section>
  <div class="listfoot"><button class="btn" data-act="ics">Add due dates to my calendar</button></div>`;
}
ACT.latefee = async d => {
  const b = get('bill', d.id), v = await askForm('Late fee: ' + b.name, [F('amount', 'Fee', 'money', { req: 1 }), F('date', 'Date', 'date', { req: 1 }), F('account', 'From account', 'ref', { ref: 'account' })], { date: today(), account: b.account }, { ok: 'Log fee' });
  if (v) postTx('latefee', b.id + ':' + uid(), { kind: 'expense', amount: v.amount, date: v.date, account: v.account, category: catByRole('fees'), payee: 'Late fee: ' + b.name });
  if (v) { render(); toast('Late fee logged'); }
};
ACT.negotiate = d => {
  const b = get('bill', d.id);
  openModal(`<h2>Lower your ${esc(b.name)} bill</h2><ol class="small"><li>Find your account number and what you pay now (${money(b.amount)}).</li><li>Look up what a competitor or new customers pay. Write it down.</li><li>Call and ask for the retention or loyalty department.</li><li>Say: <i>"I've been a customer for a while and my bill is ${money(b.amount)}. I've seen offers around $___. Can you match it or find a promotion for me? Otherwise I'll need to switch."</i></li><li>If they say no, ask: <i>"Is there a cheaper plan with what I actually use?"</i> and <i>"Can you waive any fees?"</i></li><li>Get the new price, start date and length in writing or an email.</li><li>Set a reminder for when the promotion ends.</li></ol>
  <div class="field"><label for="negn">Notes</label><textarea id="negn" rows="3">${esc(b.negNotes || '')}</textarea></div><div class="field"><label for="nega">New monthly amount (if lowered)</label><div class="pre"><span>$</span><input id="nega" inputmode="decimal"></div></div>
  <div class="actions"><span></span><button class="btn" id="negsave">Save</button></div>`);
  $('#negsave').onclick = () => { const na = toCents($('#nega').value); save('bill', { id: b.id, negNotes: $('#negn').value, ...(na ? { amount: na } : {}) }); closeModal(); toast(na ? 'Saved: ' + money((b.amount - na) * 12) + '/yr less' : 'Notes saved'); };
};
HOOKS.bill = (r, prev) => { if (prev && prev.amount && r.amount !== prev.amount) save('bill', { id: r.id, hist: [...(prev.hist || []), { date: today(), amount: prev.amount }] }, { quiet: true, noHook: true }); };
ENT.bill.sub = r => 'due ' + fmtDate(r.next) + ' · ' + r.freq + (r.autopay ? ' · autopay' : '') + (r.grace ? ' · ' + r.grace + '-day grace' : '') + (r.owner && memberName(r.owner) ? ' · ' + memberName(r.owner) : '');
/* calendar file with reminders (works as phone reminders once imported) */
function icsEsc(s) { return String(s).replace(/[\\,;]/g, m => '\\' + m).replace(/\n/g, '\\n'); }
function icsFile(events) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ev = events.map(e => ['BEGIN:VEVENT', 'UID:' + e.uid + '@0hshit', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + e.date.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + addDays(e.date, 1).replace(/-/g, ''), 'SUMMARY:' + icsEsc(e.title), e.desc ? 'DESCRIPTION:' + icsEsc(e.desc) : '', 'BEGIN:VALARM', 'TRIGGER:-P' + (e.alarm ?? 2) + 'D', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(e.title), 'END:VALARM', 'END:VEVENT'].filter(Boolean).join('\r\n'));
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//0h $hit//Budget//EN', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
}
ACT.ics = () => {
  const t = today(), events = obligations(t, addDays(t, 365), false).map(o => ({ uid: o.kind + o.id + o.date, date: o.date, title: o.name + ' due ' + money(o.amt), alarm: o.kind === 'bill' ? (get('bill', o.id)?.remind ?? 2) : 2 }));
  all('sub').filter(s => s.status === 'trial' && s.trialEnd).forEach(s => events.push({ uid: 'trial' + s.id, date: s.trialEnd, title: s.service + ' free trial ends — cancel or keep', alarm: 2 }));
  all('ret').filter(r => r.status === 'to return' && r.returnBy).forEach(r => events.push({ uid: 'ret' + r.id, date: r.returnBy, title: 'Last day to return ' + r.item, alarm: 3 }));
  (cfg().rotation || []).forEach((x, i) => events.push({ uid: 'rot' + i + x.month, date: x.month + '-01', title: 'Subscription rotation: ' + x.text, alarm: 3 }));
  offerFile('0h-shit-due-dates.ics', icsFile(events), 'text/calendar');
};

/* ---- 13: year at a glance ---- */
BUDGET_TABS.year = () => {
  const y = today().slice(0, 4), items = [];
  for (const b of all('bill')) if (['annual', 'quarterly'].includes(b.freq)) occurrences(b.next, b.freq, y + '-01-01', y + '-12-31').forEach(d => items.push({ m: +d.slice(5, 7), n: b.name, a: b.amount }));
  for (const s of all('sub')) if (s.cycle === 'annual' && s.status !== 'cancelled') items.push({ m: +s.renewal.slice(5, 7), n: s.service, a: s.price });
  for (const v of all('vehicle')) { if (v.regDue) items.push({ m: +v.regDue.slice(5, 7), n: v.name + ' registration', a: 0 }); if (v.insRenew && v.premium && !all('bill').some(b => /insur/i.test(b.name))) items.push({ m: +v.insRenew.slice(5, 7), n: v.name + ' insurance', a: v.premium }); }
  for (const a of all('annual')) items.push({ m: +a.month, n: a.name, a: a.amount, id: a.id });
  const total = sum(items, i => i.a), by = groupBy(items, i => i.m);
  return `<section class="card stats3">${stat('Yearly costs', money(total, { whole: 1 }))}${stat('Set aside / mo', money(total / 12, { whole: 1 }))}${stat('Items', items.length)}</section>
  ${Array.from({ length: 12 }, (_, i) => i + 1).map(m => `<section class="card"><h3>${monthName(m)} <span class="mut">${money(sum(by[m] || [], x => x.a), { whole: 1 })}</span></h3>${(by[m] || []).map(x => `<div class="mrow sub"${x.id ? ` data-act="edit" data-e="annual" data-id="${esc(x.id)}" role="button"` : ''}><span>${esc(x.n)}</span><b>${x.a ? money(x.a) : 'set amount'}</b></div>`).join('') || '<p class="mut small">Nothing yet.</p>'}</section>`).join('')}
  <div class="listfoot">${addBtn('annual', 'Add a yearly cost')}<button class="ghost" data-act="mkannualfund" data-a="${Math.round(total / 12)}">Make a sinking fund for these</button></div>`;
};
ACT.mkannualfund = d => { save('fund', { name: 'Yearly costs', goal: +d.a * 12, balance: 0, monthly: +d.a }); toast('Fund created'); };

/* ---- 14: cash envelopes ---- */
function cashAccount() { let a = all('account').find(x => x.type === 'cash'); if (!a) a = save('account', { name: 'Cash', type: 'cash', start: 0, spendable: true }, { quiet: true }); return a; }
BUDGET_TABS.cash = () => `<p class="mut small">For spending you do in cash. Refill an envelope on payday; spend from it at the register.</p>` + listView('cashenv', 'cashenv', all('cashenv'), {
  badge: c => c.budget ? ` <span class="pill${(c.balance || 0) < c.budget * 0.2 ? ' warn' : ''}">${pct((c.balance || 0) / c.budget)}</span>` : '',
  trail: c => `<button class="ghost sm" data-act="cashspend" data-id="${esc(c.id)}">Spend</button><button class="ghost sm" data-act="cashfill" data-id="${esc(c.id)}">Refill</button>`
});
ACT.cashspend = async d => {
  const c = get('cashenv', d.id), v = await askForm('Spend from ' + c.name, [F('amount', 'Amount', 'money', { req: 1 }), F('payee', 'Where', 'text'), F('date', 'Date', 'date', { req: 1 })], { date: today() }, { ok: 'Spend' });
  if (!v) return; const a = cashAccount();
  save('tx', { kind: 'expense', amount: v.amount, date: v.date, account: a.id, category: c.category, payee: v.payee || c.name, status: 'cleared', member: me(), src: 'cash' }, { quiet: true });
  save('cashenv', { id: c.id, balance: (c.balance || 0) - v.amount }); toast(money((c.balance || 0) - v.amount) + ' left in ' + c.name);
};
ACT.cashfill = async d => {
  const c = get('cashenv', d.id), need = Math.max(0, c.budget - (c.balance || 0)); if (!need) { toast('Already full'); return; }
  const v = await askForm('Refill ' + c.name, [F('amount', 'Cash taken out', 'money', { req: 1 }), F('account', 'From account', 'ref', { ref: 'account', req: 1 })], { amount: need, account: all('account').find(a => a.type === 'checking')?.id }, { ok: 'Refill' });
  if (!v) return; const a = cashAccount();
  save('tx', { kind: 'transfer', amount: v.amount, date: today(), account: v.account, toAccount: a.id, payee: 'Cash withdrawal', status: 'cleared' }, { quiet: true });
  save('cashenv', { id: c.id, balance: (c.balance || 0) + v.amount }); toast('Refilled');
};

/* ---- 9: private personal money (stored only in each person's private space) ---- */
let pocketWrite = Promise.resolve();
function pocketEntries() { return (META.pocket || []).filter(e => !e.deleted); }
function savePocket(list) {
  META.pocket = list; saveMeta('pocket');
  if (CLOUD.on && CLOUD.uid) { const body = { entries: list.slice(-500), updatedAt: new Date().toISOString() }; pocketWrite = pocketWrite.then(() => CLOUD.db.doc('data/users/' + CLOUD.uid + '/pocket').set(body)).catch(e => console.warn('pocket', e)); }
}
BUDGET_TABS.pocket = () => {
  const mem = get('member', me()); if (!mem) return empty('Pick who uses this phone in Settings → People first.');
  const m0 = monthStart(today()), ents = pocketEntries().filter(e => e.date >= m0).sort(by(e => e.date, -1)), spent = sum(ents, e => e.amount), allow = mem.pocket || 0;
  return `<section class="card"><h3>${esc(mem.name)}'s money · ${fmtDate(today(), { month: 'long' })}</h3>${meters([{ label: 'Spent of your personal money', val: spent, max: allow }])}
    <p class="mut small">${allow ? '' : 'Set a monthly amount on your name in Settings → People. '}Only you see what's in here${CLOUD.on ? ', on any phone where you sign in' : ' (it stays on this phone)'}. Your partner sees the monthly amount, not the spending.</p>
    <div class="row2"><button class="btn" data-act="pocketadd">Add spending</button></div></section>
    <div class="mini">${ents.map(e => `<div class="mrow"><span>${esc(e.note || 'Spending')}<small>${fmtDate(e.date)}</small></span><b>${money(e.amount)}</b><button class="ghost sm" data-act="pocketdel" data-id="${esc(e.id)}" aria-label="Delete">×</button></div>`).join('') || '<p class="mut">Nothing this month.</p>'}</div>`;
};
ACT.pocketadd = async () => { const v = await askForm('Personal spending', [F('amount', 'Amount', 'money', { req: 1 }), F('note', 'What', 'text'), F('date', 'Date', 'date', { req: 1 })], { date: today() }); if (!v) return; savePocket([...(META.pocket || []), { id: uid(), ...v, at: new Date().toISOString() }]); render(); };
ACT.pocketdel = d => { savePocket((META.pocket || []).filter(e => e.id !== d.id)); render(); };

/* ---- 5, 92, 93: transaction checks (caps, approvals) and comments ---- */
newEnt('appr', { t: 'Approval request', p: 'Approval requests', f: [F('item', 'What', 'text', { req: 1 }), F('amount', 'Amount', 'money', { req: 1 }), F('by', 'Asked by', 'member'), F('status', 'Status', 'sel', { o: ['pending', 'approved', 'declined', 'bought'], def: 'pending' }), F('reply', 'Reply', 'text')], label: r => r.item, sub: r => M(r.by) + ' asked · ' + r.status + (r.reply ? ' · "' + r.reply + '"' : ''), amt: r => -r.amount, sort: r => r.createdAt, dir: -1 });
newEnt('note', { t: 'Comment', p: 'Comments', f: [F('text', 'Comment', 'text', { req: 1 })], label: r => r.text, sub: r => M(r.by) });
ENT.tx.check = async (v, old) => {
  if (v.kind === 'expense' && v.category) {
    const c = get('category', v.category), rg = periodRange(v.date), tg = c ? catTarget(c, rg) : 0, sp = c ? catSpent(c.id, rg[0], rg[1]) - (old.id && old.category === c.id ? old.amount || 0 : 0) : 0;
    if (c && tg > 0 && sp + v.amount > tg && !(await confirmBox(`This puts ${c.name} ${money(sp + v.amount - tg)} over its ${money(tg)} target.`, { title: 'Over budget', ok: 'Save anyway' }))) return false;
  }
  const lim = cfg().approvalOver || 0;
  if (!old.id && v.kind === 'expense' && lim && v.amount > lim && all('member').length > 1 && !v.approved) {
    if (await confirmBox(`Purchases over ${money(lim)} need your partner's OK. Send a request instead of saving?`, { title: 'Ask first?', ok: 'Ask my partner' })) { save('appr', { item: v.payee || catName(v.category) || 'Purchase', amount: v.amount, by: me(), status: 'pending', draft: v }); toast('Request sent'); return false; }
  }
  return true;
};
ENT.tx.extra = v => {
  if (!v.id) return '<p class="mut small">Save first to add comments.</p>';
  const ns = all('note').filter(n => n.tx === v.id).sort(by(n => n.createdAt));
  return `<h4>Comments</h4><div class="mini" id="notes">${ns.map(n => `<div class="mrow"><span>${esc(n.text)}<small>${esc(M(n.by))} · ${esc(new Date(n.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</small></span></div>`).join('')}</div><div class="additem"><input id="newnote" placeholder="Ask or explain…" aria-label="Comment"><button type="button" class="ghost" data-act="addnote" data-tx="${esc(v.id)}">Post</button></div>`;
};
ACT.addnote = d => { const el = $('#newnote'), tx = el.value.trim(); if (!tx) return; save('note', { tx: d.tx, text: tx, by: me() }, { quiet: true }); const row = document.createElement('div'); row.className = 'mrow'; row.innerHTML = `<span>${esc(tx)}<small>${esc(M(me()))} · now</small></span>`; $('#notes').append(row); el.value = ''; };
const _txBadge = BUDGET_TABS.tx;
BUDGET_TABS.tx = () => { LS.tx = LS.tx || { q: '', sort: 0, f: 0, sel: new Set(), selMode: false }; const counts = groupBy(all('note'), n => n.tx); return listView('tx', 'tx', all('tx'), { filters: [['All', () => true], ['Spending', t => t.kind === 'expense'], ['Income', t => t.kind === 'income' || t.kind === 'refund'], ['Pending', t => t.status !== 'cleared'], ['Shared', t => t.share && t.share !== 'not shared'], ['This month', t => t.date >= monthStart(today())]], addLabel: 'Add transaction', badge: t => (t.member && memberName(t.member) ? `<i class="who" style="--c:${esc(get('member', t.member)?.color || '#888')}">${esc(memberName(t.member).slice(0, 1))}</i>` : '') + (counts[t.id] ? ` <span class="pill">${counts[t.id].length} comment${counts[t.id].length > 1 ? 's' : ''}</span>` : '') }); };

/* ---- 6, 7, 77, 78, 82 + approvals + wishlist on the dashboard ---- */
function noSpendStreak() {
  const fixed = new Set(['bill', 'sub', 'loan', 'util', 'adv-out', 'repair', 'latefee', 'split']), days = new Set(all('tx').filter(t => t.kind === 'expense' && !fixed.has(t.src)).map(t => t.date));
  let n = 0, d = addDays(today(), days.has(today()) ? 0 : -1); if (days.has(today())) return { streak: 0, month: countMonth() };
  while (!days.has(d) && n < 400) { n++; d = addDays(d, -1); }
  return { streak: n, month: countMonth() };
  function countMonth() { let c = 0; for (let x = monthStart(today()); x <= today(); x = addDays(x, 1)) if (!days.has(x)) c++; return c; }
}
function allowanceWeek() {
  const day = Number(cfg().allowanceDay || 1), t = today(), w = (pd(t).getDay() - day + 7) % 7, start = addDays(t, -w);
  const wants = new Set(all('category').filter(c => c.group === 'Wants').map(c => c.id));
  return { start, spent: sum(all('tx').filter(x => x.kind === 'expense' && x.date >= start && x.date <= t && wants.has(x.category)), x => x.amount), resets: addDays(start, 7) };
}
const DASH_EXT = [];
DASH_EXT.push(() => {
  const mine = all('appr').filter(a => a.status === 'pending' && a.by !== me()), wish = all('wish').filter(w => w.status === 'waiting' && Date.now() - Date.parse(w.createdAt) >= 864e5);
  if (!mine.length && !wish.length) return '';
  return `<section class="card"><h3>Waiting on you</h3><div class="mini">${mine.map(a => `<div class="mrow"><span>${esc(M(a.by))} wants to buy ${esc(a.item)}<small>${money(a.amount)}</small></span><span class="row2"><button class="ghost sm" data-act="apprset" data-id="${esc(a.id)}" data-s="declined">No</button><button class="btn sm" data-act="apprset" data-id="${esc(a.id)}" data-s="approved">OK</button></span></div>`).join('')}${wish.map(w => `<div class="mrow"><span>Still want ${esc(w.item)}?<small>on your wishlist 24+ hours · ${money(w.price)}</small></span><span class="row2"><button class="ghost sm" data-act="wishskip" data-id="${esc(w.id)}">Skip</button><button class="btn sm" data-act="wishbuy" data-id="${esc(w.id)}">Buy</button></span></div>`).join('')}</div></section>`;
});
DASH_EXT.push(() => {
  const c = cfg(), out = [];
  if (c.allowance) { const a = allowanceWeek(); out.push(meters([{ label: 'Weekly fun money (Wants)', val: a.spent, max: c.allowance, sub: 'resets ' + fmtDate(a.resets, { weekday: 'long' }) }])); }
  const ns = noSpendStreak(), lastAdv = all('adv').sort(by(a => a.taken, -1))[0], advDays = lastAdv ? diffDays(lastAdv.taken, today()) : null;
  const ls = all('loan').filter(l => l.balance > 0), pl = ls.length ? payoffPlan(ls, prefs().payoffExtra ?? 10000, 'avalanche') : null;
  out.push(`<div class="stats3">${stat('No-spend streak', ns.streak + (ns.streak === 1 ? ' day' : ' days'))}${stat('Advance-free', advDays == null ? 'always' : advDays + ' days', advDays != null && advDays < 14 ? 'warn' : 'good')}${stat('Debt-free', pl && pl.months < 600 ? fmtDate(addMonths(monthStart(today()), pl.months), { month: 'short', year: 'numeric' }) : ls.length ? '—' : 'now', '')}</div>`);
  const buf = all('fund').find(f => /buffer/i.test(f.name)); if (buf) out.push(meters([{ label: buf.name, val: buf.balance || 0, max: buf.goal || 1 }]));
  return `<section class="card"><h3>Streaks & milestones</h3>${out.join('')}<p class="mut small">${ns.month} no-spend days this month.${pl && pl.months < 600 ? ` Debt-free in ${pl.months} months with ${money(prefs().payoffExtra ?? 10000)}/mo extra.` : ''}</p></section>`;
});
ACT.apprset = async d => {
  const a = get('appr', d.id), v = await askForm(d.s === 'approved' ? 'Approve' : 'Decline', [F('reply', 'Reply (optional)', 'text')], {}, { ok: d.s === 'approved' ? 'Approve' : 'Decline' });
  if (v) save('appr', { id: a.id, status: d.s, reply: v.reply, decidedBy: me() });
};
ACT.apprbuy = d => { const a = get('appr', d.id); openForm('tx', {}, { defaults: { ...(a.draft || { kind: 'expense', amount: a.amount, payee: a.item }), approved: true }, onSaved: () => save('appr', { id: a.id, status: 'bought' }) }); };
ACT.billmore = d => { const b = get('bill', d.id); openModal(`<h2>${esc(b.name)}</h2><div class="grid2"><button class="tile" data-act="latefee" data-id="${esc(b.id)}">Log a late fee</button><button class="tile" data-act="negotiate" data-id="${esc(b.id)}">Lower this bill</button><button class="tile" data-act="edit" data-e="bill" data-id="${esc(b.id)}">Edit</button><button class="tile" data-act="ics">Add to calendar</button></div>${(b.hist || []).length ? `<h4>Price history</h4><div class="mini">${b.hist.map(h => `<div class="mrow sub"><span>until ${fmtDate(h.date)}</span><b>${money(h.amount)}</b></div>`).join('')}<div class="mrow sub"><span>now</span><b>${money(b.amount)}</b></div></div>` : ''}`); };
ACT.splitplan = d => {
  const i = get('income', d.id), as = all('alloc').filter(a => a.income === i.id);
  openModal(`<h2>Split ${esc(i.name)}</h2><p class="mut small">Each time you record this paycheck, these amounts go to funds, savings or earmarked categories automatically, and you see which bills it covers.</p>
    <div class="mini">${as.map(a => `<button class="mrow" data-act="edit" data-e="alloc" data-id="${esc(a.id)}"><span>${esc(ENT.alloc.label(a))}<small>${a.kind}</small></span><b>${a.amount ? money(a.amount) : num(a.pct) + '%'}</b></button>`).join('') || '<p class="mut">No split lines yet.</p>'}</div>
    ${i.taxPct ? `<p class="small">Plus ${num(i.taxPct)}% to Tax set-aside.</p>` : ''}
    <div class="actions"><button class="ghost" data-act="edit" data-e="income" data-id="${esc(i.id)}">Tax set-aside %</button><span></span><button class="btn" data-act="add" data-e="alloc" data-def='${esc(JSON.stringify({ income: i.id }))}'>Add a split line</button></div>`);
};
ON.irregular = (d, el) => setCfg({ irregular: el.checked });
