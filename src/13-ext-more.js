/* ================= calculators framework ================= */
function calcCard(id, title, fields, fn, note) {
  const vals = {}; fields.forEach(f => vals[f.k] = typeof f.def === 'function' ? f.def() : f.def);
  AFTER.push(() => { const c = document.getElementById('calc_' + id); if (!c) return; const run = () => { const v = readFields(c, fields); try { c.querySelector('.calcout').innerHTML = fn(v); } catch (e) { c.querySelector('.calcout').textContent = ''; } }; c.addEventListener('input', run); c.addEventListener('change', run); run(); });
  return `<section class="card calc" id="calc_${id}"><h3>${esc(title)}</h3>${note ? `<p class="mut small">${note}</p>` : ''}<div class="grid2">${formBody(fields, vals)}</div><div class="calcout" aria-live="polite"></div></section>`;
}
const $n = v => Number(v) || 0;
function loanPay(P, apr, n) { const r = apr / 1200; return !n ? 0 : r ? P * r / (1 - Math.pow(1 + r, -n)) : P / n; }
const CALCS = {
  bulk: () => calcCard('bulk', 'Bulk or regular size?', [F('ba', 'Regular: size', 'num', { def: 12 }), F('bap', 'Regular: price ($)', 'num', { def: 3.49, step: '0.01' }), F('bb', 'Bulk: size', 'num', { def: 48 }), F('bbp', 'Bulk: price ($)', 'num', { def: 10.99, step: '0.01' }), F('bw', 'Share of the bulk you\'d waste (%)', 'num', { def: 10 })],
    v => { const a = $n(v.bap) / $n(v.ba), b = $n(v.bbp) / ($n(v.bb) * (1 - $n(v.bw) / 100)); return `<p class="big2">${b < a ? 'Bulk wins' : 'Regular wins'}</p><p class="small">Regular ${money(a * 100)}/unit · bulk ${money(b * 100)}/unit after waste. ${b < a ? 'You save ' + pct(1 - b / a) + ' per unit.' : 'Spoilage erases the bulk discount.'}</p>`; }),
  drive: () => calcCard('drive', 'Is the cheaper station worth the drive?', [F('dg', 'Gallons you\'ll buy', 'num', { def: 12 }), F('dh', 'Price here ($/gal)', 'num', { def: latestPpg(), step: '0.001' }), F('dt', 'Price there ($/gal)', 'num', { def: Math.round((latestPpg() - 0.15) * 1000) / 1000, step: '0.001' }), F('dm', 'Extra miles, round trip', 'num', { def: 6 }), F('dmpg', 'Your MPG', 'num', { def: Math.round(vehMpg()) })],
    v => { const save = $n(v.dg) * ($n(v.dh) - $n(v.dt)) - $n(v.dm) / Math.max(1, $n(v.dmpg)) * $n(v.dt); return `<p class="big2 ${save > 0 ? 'good' : 'bad'}">${save > 0 ? 'Worth it: save ' + money(save * 100) : 'Not worth it: lose ' + money(-save * 100)}</p><p class="mut small">Counts the gas burned getting there and back, not your time.</p>`; }),
  trip: () => calcCard('tripc', 'Trip cost', [F('tm', 'Miles one way', 'num', { def: 120 }), F('tr', 'Round trip', 'bool', { def: true }), F('tmpg', 'MPG', 'num', { def: Math.round(vehMpg()) }), F('tp', 'Gas price ($/gal)', 'num', { def: latestPpg(), step: '0.001' }), F('tx', 'Tolls and parking ($)', 'num', { def: 0, step: '0.01' })],
    v => { const mi = $n(v.tm) * (v.tr ? 2 : 1), c = mi / Math.max(1, $n(v.tmpg)) * $n(v.tp) + $n(v.tx); return `<p class="big2">${money(c * 100)}</p><p class="mut small">${num(mi)} miles · ${num(mi / Math.max(1, $n(v.tmpg)), 1)} gallons.</p>`; }),
  carbuy: () => calcCard('carbuy', 'New, lease or used?', [F('cy', 'Years you\'ll keep it', 'num', { def: 5 }), F('cn', 'New: price ($)', 'num', { def: 32000 }), F('cnr', 'New: APR (%)', 'num', { def: 6.5, step: '0.01' }), F('cnv', 'New: value left after those years (%)', 'num', { def: 45 }), F('cl', 'Lease: monthly ($)', 'num', { def: 389 }), F('cld', 'Lease: due at signing ($)', 'num', { def: 3000 }), F('cu', 'Used: price ($)', 'num', { def: 19000 }), F('cur', 'Used: APR (%)', 'num', { def: 8.5, step: '0.01' }), F('cuv', 'Used: value left (%)', 'num', { def: 40 }), F('cux', 'Used: extra repairs per year ($)', 'num', { def: 700 })],
    v => { const y = Math.max(1, $n(v.cy)), m = y * 12, nm = Math.min(m, 60); const newT = loanPay($n(v.cn), $n(v.cnr), nm) * nm - $n(v.cn) * $n(v.cnv) / 100, leaseT = $n(v.cl) * m + $n(v.cld) * Math.ceil(m / 36), usedT = loanPay($n(v.cu), $n(v.cur), nm) * nm - $n(v.cu) * $n(v.cuv) / 100 + $n(v.cux) * y; const rows = [['New', newT], ['Lease', leaseT], ['Used', usedT]].sort(by(r => r[1])); return `<p class="big2">${rows[0][0]} costs least</p><div class="mini">${rows.map(([n, t]) => `<div class="mrow"><span>${n}<small>${money(t / m * 100, { whole: 1 })}/mo average</small></span><b>${money(t * 100, { whole: 1 })}</b></div>`).join('')}</div><p class="mut small">Total over ${y} years after selling or returning the car. Loans over 60 months not modeled; insurance and fuel assumed equal.</p>`; }),
  subplan: () => calcCard('subplan', 'Annual or monthly plan?', [F('sm', 'Monthly price ($)', 'num', { def: 15.49, step: '0.01' }), F('sa', 'Annual price ($)', 'num', { def: 149.99, step: '0.01' }), F('su', 'Months you\'ll really use it', 'num', { def: 12 })],
    v => { const mo = $n(v.sm) * Math.min(12, $n(v.su)), an = $n(v.sa); return `<p class="big2">${an < mo ? 'Annual saves ' + money((mo - an) * 100) : 'Monthly saves ' + money((an - mo) * 100)}</p><p class="mut small">Monthly for ${num(v.su)} months: ${money(mo * 100)} · annual: ${money(an * 100)}.</p>`; }),
  transfer: () => calcCard('btx', 'Balance transfer or consolidation', [F('tb', 'Balance to move ($)', 'num', { def: Math.round(sum(all('loan').filter(l => l.type === 'credit card'), l => l.balance) / 100) || 3400 }), F('ta', 'Current APR (%)', 'num', { def: all('loan').find(l => l.type === 'credit card')?.apr || 24.99, step: '0.01' }), F('tp', 'Monthly payment ($)', 'num', { def: 250 }), F('tn', 'New APR (%)', 'num', { def: 0, step: '0.01' }), F('tpm', 'Promo months (0 if none)', 'num', { def: 15 }), F('tpa', 'APR after promo (%)', 'num', { def: 22.99, step: '0.01' }), F('tf', 'Transfer fee (%)', 'num', { def: 3 })],
    v => { const sim = (b, pay, apr1, months1, apr2) => { let m = 0, int = 0; while (b > 0 && m < 600) { const r = (m < months1 ? apr1 : apr2) / 1200, i = b * r; if (pay <= i) return { m: Infinity, int: Infinity }; b = b + i - pay; int += i; m++; } return { m, int }; }; const a = sim($n(v.tb), $n(v.tp), $n(v.ta), 0, $n(v.ta)), fee = $n(v.tb) * $n(v.tf) / 100, b = sim($n(v.tb) + fee, $n(v.tp), $n(v.tn), $n(v.tpm), $n(v.tpa)); const save = a.int - (b.int + fee); return `<p class="big2 ${save > 0 ? 'good' : 'bad'}">${isFinite(save) ? (save > 0 ? 'Saves ' + money(save * 100, { whole: 1 }) : 'Costs ' + money(-save * 100, { whole: 1 }) + ' more') : 'Payment too low'}</p><p class="small">Stay: ${isFinite(a.m) ? a.m + ' months, ' + money(a.int * 100, { whole: 1 }) + ' interest' : 'never paid off'} · Move: ${isFinite(b.m) ? b.m + ' months, ' + money((b.int + fee) * 100, { whole: 1 }) + ' interest and fees' : 'never paid off'}.</p><p class="mut small">Only works if you stop adding new charges to the old card.</p>`; }),
  mintrap: () => calcCard('mintrap', 'The minimum-payment trap', [F('mb', 'Balance ($)', 'num', { def: Math.round(sum(all('loan').filter(l => l.type === 'credit card'), l => l.balance) / 100) || 3400 }), F('ma', 'APR (%)', 'num', { def: 24.99, step: '0.01' }), F('mp', 'Minimum: % of balance + interest', 'num', { def: 1 }), F('mf', 'Minimum floor ($)', 'num', { def: 25 }), F('mx', 'Or a fixed payment of ($)', 'num', { def: 200 })],
    v => { const a = minTrap($n(v.mb) * 100, $n(v.ma), $n(v.mp), $n(v.mf) * 100), b = amortize($n(v.mb) * 100, $n(v.ma), $n(v.mx) * 100); return `<p class="big2 bad">Minimums: ${num(a.months / 12, 1)} years, ${money(a.interest, { whole: 1 })} interest</p><p class="big2 good">${money($n(v.mx) * 100, { whole: 1 })}/mo: ${b.never ? 'never paid off' : num(b.months / 12, 1) + ' years, ' + money(b.interest, { whole: 1 }) + ' interest'}</p>`; })
};
function minTrap(bal, apr, pctOf, floor) { let b = bal, m = 0, int = 0; const r = apr / 1200; while (b > 0 && m < 1200) { const i = Math.round(b * r), pay = Math.min(b + i, Math.max(floor, Math.round(b * pctOf / 100) + i)); b = b + i - pay; int += i; m++; } return { months: m, interest: int }; }
VIEWS.tools = () => Object.values(CALCS).map(f => f()).join('') + CALCS_WINDFALL();

/* ================= subscriptions extras (72–76) ================= */
ENT.sub.extra = v => {
  const out = [];
  if (v.cycle === 'monthly' && v.annualPrice) { const d = v.price * 12 - v.annualPrice; out.push(`<p class="small ${d > 0 ? 'good' : ''}">Annual plan ${d > 0 ? 'saves ' + money(d) + '/yr' : 'costs ' + money(-d) + ' more per year'}.</p>`); }
  if (v.seats) out.push(`<p class="small">Seats: ${esc(v.seatsUsed || 'not listed')} (${v.seats} on plan)</p>`);
  if (v.id) out.push(`<button type="button" class="ghost wide" data-act="howcancel" data-id="${esc(v.id)}">How to cancel</button>`);
  return out.join('');
};
ACT.howcancel = d => {
  const s = get('sub', d.id), url = /^https:\/\//i.test(s.cancelUrl || '') ? s.cancelUrl : '';
  openModal(`<h2>Cancel ${esc(s.service)}</h2>${s.cancelSteps ? `<p class="small" style="white-space:pre-line">${esc(s.cancelSteps)}</p>` : `<ol class="small"><li>Sign in on the website (cancelling in apps is often hidden).</li><li>Go to Account → Subscription or Membership → Cancel.</li><li>If you subscribed through Apple or Google, cancel in your phone's subscription settings instead.</li><li>Decline the "pause" offer unless you really want it.</li><li>Screenshot the confirmation and note the last day you have access.</li></ol>`}
  ${url ? `<a class="btn wide" href="${esc(url)}" target="_blank" rel="noopener">Open the cancel page</a>` : '<p class="mut small">Save the cancel page link on this subscription to open it from here next time.</p>'}
  <div class="actions"><span></span><button class="ghost" data-act="markcancel" data-id="${esc(s.id)}">I cancelled it</button></div>`);
};
ACT.markcancel = d => { save('sub', { id: d.id, status: 'cancelled' }); closeAllModals(); toast('Marked cancelled'); };
ACT.saverotation = () => {
  const vids = activeSubs().filter(s => s.kind === 'Video'); if (vids.length < 2) return;
  const rot = Array.from({ length: 12 }, (_, i) => { const m = addMonths(monthStart(today()), i).slice(0, 7), cur = vids[i % vids.length], prev = vids[(i - 1 + vids.length) % vids.length]; return { month: m, text: i ? `cancel ${prev.service}, start ${cur.service}` : `keep only ${cur.service}` }; });
  setCfg({ rotation: rot }); toast('Rotation saved. Add it to your calendar from Bills.'); ACT.ics();
};

/* ================= debt extras (79–85) ================= */
newEnt('med', { t: 'Medical bill', p: 'Medical bills', f: [F('provider', 'Provider', 'text', { req: 1 }), F('service', 'Date of service', 'date'), F('billed', 'Billed', 'money'), F('insPaid', 'Insurance paid', 'money'), F('owe', 'You owe', 'money', { req: 1 }), F('claim', 'Claim status', 'sel', { o: ['submitted', 'processing', 'approved', 'denied', 'appealed', 'not insured'], def: 'submitted' }), F('plan', 'Payment plan per month', 'money'), F('next', 'Next payment due', 'date'), F('paid', 'Paid so far', 'money'), F('notes', 'Notes (claim #, who you spoke to)', 'area')], label: r => r.provider, sub: r => r.claim + ' · ' + money(Math.max(0, r.owe - (r.paid || 0))) + ' left' + (r.next ? ' · next ' + fmtDate(r.next) : ''), amt: r => -Math.max(0, (r.owe || 0) - (r.paid || 0)) });
newEnt('bnpl', { t: 'Pay-later plan', p: 'Buy now, pay later', f: [F('merchant', 'What you bought', 'text', { req: 1 }), F('provider', 'Pay-later company', 'text'), F('total', 'Total', 'money', { req: 1 }), F('count', 'Number of payments', 'num', { def: 4, req: 1 }), F('paid', 'Payments made', 'num', { def: 1 }), F('each', 'Each payment', 'money', { req: 1 }), F('next', 'Next payment', 'date', { req: 1 }), F('freq', 'How often', 'sel', { o: ['biweekly', 'monthly', 'weekly'], def: 'biweekly' }), F('account', 'Paid from', 'ref', { ref: 'account' }), F('category', 'Category', 'ref', { ref: 'category' })], label: r => r.merchant, sub: r => (r.provider ? r.provider + ' · ' : '') + (r.paid || 0) + ' of ' + r.count + ' paid' + ((r.paid || 0) < r.count ? ' · next ' + fmtDate(r.next) : ''), amt: r => -Math.max(0, (r.count - (r.paid || 0))) * (r.each || 0) });
newEnt('dispute', { t: 'Collection or dispute', p: 'Collections & disputes', f: [F('creditor', 'Original creditor', 'text', { req: 1 }), F('agency', 'Collection agency', 'text'), F('amount', 'Amount claimed', 'money'), F('opened', 'First contact', 'date', { def: today }), F('status', 'Status', 'sel', { o: ['open', 'validation requested', 'disputed', 'payment plan', 'settled', 'paid', 'removed'], def: 'open' }), F('nextDate', 'Next step by', 'date'), F('log', 'Contact log (date — who — what was said)', 'area', { rows: 5 })], label: r => r.creditor + (r.agency ? ' · ' + r.agency : ''), sub: r => r.status + (r.nextDate ? ' · next step ' + fmtDate(r.nextDate) : ''), amt: r => -(r.amount || 0) });
OBL_EXT.push((push, from, to, od) => {
  for (const m of all('med')) if (m.plan && m.next && (m.paid || 0) < (m.owe || 0)) { let left = m.owe - (m.paid || 0); for (const d of occurrences(m.next, 'monthly', od ? addDays(from, -400) : from, to)) { if (left <= 0) break; push(d, m.provider + ' (medical)', Math.min(m.plan, left), catByRole('medical') || all('category').find(c => /medical/i.test(c.name))?.id || '', 'med', m.id); left -= m.plan; } }
  for (const b of all('bnpl')) if ((b.paid || 0) < b.count) { let n = b.count - (b.paid || 0); for (const d of occurrences(b.next, b.freq, od ? addDays(from, -400) : from, to)) { if (n-- <= 0) break; push(d, b.merchant + ' (pay later)', b.each, b.category, 'bnpl', b.id); } }
});
XT['loans:cards'] = () => {
  const cards = all('loan').filter(l => l.type === 'credit card'), lim = sum(cards, c => c.limit || 0), bal = sum(cards.filter(c => c.limit), c => c.balance);
  return `<section class="card"><h3>Credit utilization ${lim ? pct(bal / lim) : ''}</h3>${cards.length ? meters(cards.map(c => ({ label: c.name, val: c.balance, max: c.limit || c.balance || 1, right: c.limit ? pct(c.balance / c.limit) + ' of ' + money(c.limit, { whole: 1 }) : 'add a limit' }))) : '<p class="mut">Add credit cards as loans with type "credit card".</p>'}<p class="mut small">Under 30% helps your credit score; under 10% is best.</p></section>` +
    cards.map(c => { const a = minTrap(c.balance, c.apr, c.minPct || 1, c.minFloor || 2500), b = amortize(c.balance, c.apr, c.payment); return `<section class="card"><h3>${esc(c.name)}: minimum-payment trap</h3><p class="small bad">Paying only the minimum: ${num(a.months / 12, 1)} years and ${money(a.interest, { whole: 1 })} in interest.</p><p class="small good">Paying ${money(c.payment)}/mo: ${b.never ? 'never paid off' : num(b.months / 12, 1) + ' years and ' + money(b.interest, { whole: 1 }) + ' interest'}.</p></section>`; }).join('') + CALCS.transfer();
};
XT['loans:med'] = () => listView('meds', 'med', all('med'), { filters: [['Owed', m => (m.paid || 0) < (m.owe || 0)], ['Claims pending', m => ['submitted', 'processing', 'appealed'].includes(m.claim)], ['All', () => true]], trail: m => (m.paid || 0) < (m.owe || 0) ? `<button class="ghost sm" data-act="medpay" data-id="${esc(m.id)}">Paid</button>` : '' }) + `<p class="mut small">Ask for an itemized bill, and ask about financial assistance or a 0% plan before paying in full.</p>`;
XT['loans:bnpl'] = () => { const open = all('bnpl').filter(b => (b.paid || 0) < b.count); return `<section class="card stats3">${stat('Still owed', money(sum(open, b => (b.count - (b.paid || 0)) * b.each), { whole: 1 }), open.length ? 'warn' : '')}${stat('Open plans', open.length)}${stat('Next 30 days', money(sum(obligations(today(), addDays(today(), 30), false).filter(o => o.kind === 'bnpl'), o => o.amt), { whole: 1 }))}</section>` + listView('bnpls', 'bnpl', all('bnpl'), { filters: [['Open', b => (b.paid || 0) < b.count], ['Done', b => (b.paid || 0) >= b.count]], trail: b => (b.paid || 0) < b.count ? `<button class="ghost sm" data-act="bnplpay" data-id="${esc(b.id)}">Paid</button>` : '' }); };
XT['loans:disputes'] = () => `<p class="mut small">Log every call and letter. Ask collectors to validate the debt in writing before paying, and get any settlement in writing.</p>` + listView('disputes', 'dispute', all('dispute'), { filters: [['Open', d => !['settled', 'paid', 'removed'].includes(d.status)], ['Closed', d => ['settled', 'paid', 'removed'].includes(d.status)]] });
ACT.medpay = async d => { const m = get('med', d.id), v = await askForm('Pay ' + m.provider, [F('amount', 'Amount', 'money', { req: 1 }), F('date', 'Date', 'date', { req: 1 }), F('account', 'From', 'ref', { ref: 'account' })], { amount: Math.min(m.plan || m.owe, m.owe - (m.paid || 0)), date: today() }, { ok: 'Record' }); if (!v) return; postTx('med', m.id + ':' + uid(), { kind: 'expense', amount: v.amount, date: v.date, account: v.account, category: all('category').find(c => /medical/i.test(c.name))?.id || '', payee: m.provider }); save('med', { id: m.id, paid: (m.paid || 0) + v.amount, ...(m.next ? { next: addMonths(m.next, 1) } : {}) }); };
ACT.bnplpay = d => { const b = get('bnpl', d.id); postTx('bnpl', b.id, { kind: 'expense', amount: b.each, date: today(), account: b.account, category: b.category, payee: b.merchant + ' installment' }, String((b.paid || 0) + 1)); save('bnpl', { id: b.id, paid: (b.paid || 0) + 1, next: stepDate(b.next, b.freq, b.next) }); toast(((b.paid || 0) + 1) + ' of ' + b.count + ' paid'); };

/* ================= savings goals (86–90) ================= */
newEnt('chal', { t: 'Savings challenge', p: 'Savings challenges', f: [F('name', 'Name', 'text', { req: 1 }), F('type', 'Type', 'sel', { o: ['52-week', 'no-spend month', 'custom'], def: '52-week' }), F('start', 'Start', 'date', { def: today }), F('step', 'Weekly step ($) for 52-week', 'money', { def: 100, show: r => r.type === '52-week' }), F('goal', 'Goal', 'money', { show: r => r.type === 'custom' }), F('fund', 'Add deposits to fund', 'ref', { ref: 'fund' })], label: r => r.name, sub: r => chalProgress(r).text });
function chalProgress(c) {
  const done = c.done || [];
  if (c.type === '52-week') { const tot = sum(done, w => w * (c.step || 100)), goal = (c.step || 100) * 1378; return { tot, goal, text: done.length + ' of 52 weeks · ' + money(tot, { whole: 1 }) + ' of ' + money(goal, { whole: 1 }) }; }
  if (c.type === 'no-spend month') { const m = c.start.slice(0, 7), days = daysInMonth(pd(c.start)); return { tot: done.length, goal: days, text: done.length + ' of ' + days + ' no-spend days in ' + fmtDate(c.start, { month: 'long' }) }; }
  const tot = sum(done, x => x.amt || 0); return { tot, goal: c.goal || 0, text: money(tot, { whole: 1 }) + ' of ' + money(c.goal || 0, { whole: 1 }) };
}
function needsMonthly() { const m = today().slice(0, 7); return sum(all('category').filter(c => c.group === 'Needs'), c => monthTarget(c, m)) + sum(all('loan').filter(l => l.balance > 0), l => l.payment || 0); }
VIEWS.goals = () => {
  const tb = tab('goals', 'goals');
  const bar = tabsBar('goals', [['goals', 'Goals'], ['chal', 'Challenges'], ['emergency', 'Emergency fund'], ['roundup', 'Round-ups'], ['windfall', 'Windfall']], tb);
  if (tb === 'chal') return bar + all('chal').map(c => chalCard(c)).join('') + `<div class="listfoot">${addBtn('chal', 'Start a challenge')}</div>`;
  if (tb === 'emergency') {
    const n = prefs().efMonths || 3, need = needsMonthly(), f = all('fund').find(x => /emergenc/i.test(x.name)), have = f ? f.balance || 0 : 0;
    return bar + `<section class="card"><h3>Your emergency fund target</h3><div class="chips">${[1, 3, 4, 6].map(k => `<button class="chip${k === n ? ' on' : ''}" data-act="efm" data-n="${k}">${k} ${k === 1 ? 'month' : 'months'}</button>`).join('')}</div>
      <div class="stats3">${stat('Must-pay per month', money(need, { whole: 1 }))}${stat('Target', money(need * n, { whole: 1 }))}${stat('Saved', money(have, { whole: 1 }), have >= need * n ? 'good' : '')}</div>${meters([{ label: 'Progress', val: have, max: need * n }])}
      <p class="mut small">Needs categories plus minimum loan payments. Start with one month, then build to ${n}.</p>${f ? `<button class="ghost" data-act="efset" data-id="${esc(f.id)}" data-g="${need * n}">Set the fund's goal to ${money(need * n, { whole: 1 })}</button>` : `<button class="btn" data-act="efmake" data-g="${need * n}">Create an emergency fund</button>`}</section>`;
  }
  if (tb === 'roundup') {
    const from = addDays(today(), -90), txs = all('tx').filter(t => t.kind === 'expense' && t.date >= from && (t.amount || 0) % 100), r = sum(txs, t => 100 - t.amount % 100);
    const byM = groupBy(txs, t => t.date.slice(0, 7));
    return bar + `<section class="card"><h3>If you'd rounded up every purchase</h3><p class="big2 good">${money(r)} in 90 days</p><p class="small">That's about ${money(r / 3)}/month, or ${money(r / 90 * 365, { whole: 1 })} a year, from ${txs.length} purchases.</p><div class="mini">${Object.entries(byM).sort().map(([m, xs]) => `<div class="mrow"><span>${fmtDate(m + '-01', { month: 'long' })}</span><b>${money(sum(xs, t => 100 - t.amount % 100))}</b></div>`).join('')}</div><p class="mut small">Most banks can do this automatically. Or add the round-up amount to a fund each payday with the paycheck splitter.</p></section>`;
  }
  if (tb === 'windfall') return bar + CALCS_WINDFALL();
  const fs = all('fund');
  return bar + (fs.length ? `<div class="goalgrid">${fs.map(f => `<button class="goal" data-act="edit" data-e="fund" data-id="${esc(f.id)}">${f.photo ? `<img src="${esc(f.photo)}" alt="">` : `<div class="ph">${esc((f.name || '?').slice(0, 1))}</div>`}<span class="t">${esc(f.name)}</span><span class="s">${money(f.balance || 0, { whole: 1 })}${f.goal ? ' of ' + money(f.goal, { whole: 1 }) : ''}</span><div class="bar"><i style="width:${f.goal ? clamp((f.balance || 0) / f.goal * 100, 0, 100) : 0}%"></i></div>${f.target && f.goal ? `<small>${goalPace(f)}</small>` : ''}</button>`).join('')}</div>` : empty('Add a goal with a photo to keep it in sight.')) + `<div class="listfoot">${addBtn('fund', 'New goal')}</div>`;
};
function goalPace(f) { const months = Math.max(1, diffDays(today(), f.target) / 30.44), need = Math.max(0, f.goal - (f.balance || 0)) / months; return money(need, { whole: 1 }) + '/mo to hit it by ' + fmtDate(f.target, { month: 'short', year: 'numeric' }); }
function chalCard(c) {
  const p = chalProgress(c), done = new Set((c.done || []).map(x => typeof x === 'object' ? x.id : x));
  let grid = '';
  if (c.type === '52-week') grid = `<div class="wkgrid">${Array.from({ length: 52 }, (_, i) => i + 1).map(w => `<button class="wk${done.has(w) ? ' on' : ''}" data-act="chaltog" data-id="${esc(c.id)}" data-w="${w}" aria-pressed="${done.has(w)}" title="Week ${w}: ${money(w * (c.step || 100))}">${w}</button>`).join('')}</div>`;
  else if (c.type === 'no-spend month') { const dm = daysInMonth(pd(c.start)); grid = `<div class="wkgrid">${Array.from({ length: dm }, (_, i) => c.start.slice(0, 8) + pad(i + 1)).map(d => `<button class="wk${done.has(d) ? ' on' : ''}" data-act="chaltog" data-id="${esc(c.id)}" data-w="${d}" aria-pressed="${done.has(d)}">${+d.slice(8)}</button>`).join('')}</div>`; }
  else grid = `<button class="ghost" data-act="chaldep" data-id="${esc(c.id)}">Add a deposit</button>`;
  return `<section class="card"><h3>${esc(c.name)}</h3><p class="small">${esc(p.text)}</p>${meters([{ label: 'Progress', val: p.tot, max: p.goal || 1, right: pct(p.tot / (p.goal || 1)) }])}${grid}<button class="ghost sm" data-act="edit" data-e="chal" data-id="${esc(c.id)}">Edit</button></section>`;
}
ACT.chaltog = d => {
  const c = get('chal', d.id), w = c.type === '52-week' ? +d.w : d.w, has = (c.done || []).includes(w), done = has ? c.done.filter(x => x !== w) : [...(c.done || []), w];
  save('chal', { id: c.id, done });
  if (c.type === '52-week' && c.fund) { const f = get('fund', c.fund); if (f) save('fund', { id: f.id, balance: (f.balance || 0) + (has ? -1 : 1) * w * (c.step || 100) }, { quiet: true }); }
};
ACT.chaldep = async d => { const c = get('chal', d.id), v = await askForm('Deposit', [F('amt', 'Amount', 'money', { req: 1 })], {}); if (!v) return; save('chal', { id: c.id, done: [...(c.done || []), { id: uid(), amt: v.amt, date: today() }] }); if (c.fund) { const f = get('fund', c.fund); if (f) save('fund', { id: f.id, balance: (f.balance || 0) + v.amt }, { quiet: true }); } };
ACT.efm = d => { setPref('efMonths', +d.n); render(); };
ACT.efset = d => { save('fund', { id: d.id, goal: +d.g }); toast('Goal updated'); };
ACT.efmake = d => { save('fund', { name: 'Emergency fund', goal: +d.g, balance: 0, monthly: Math.round(+d.g / 12) }); toast('Emergency fund created'); };
function CALCS_WINDFALL() {
  return calcCard('wind', 'Windfall planner', [F('wa', 'Amount (tax refund, bonus, gift)', 'num', { def: 1500 }), F('wf', 'Keep for fun (%)', 'num', { def: 10 })], v => {
    const plan = windfallPlan(Math.round($n(v.wa) * 100), $n(v.wf));
    return `<div class="mini">${plan.map(p => `<div class="mrow"><span>${esc(p.label)}<small>${esc(p.why)}</small></span><b>${money(p.amt)}</b></div>`).join('')}</div><button class="btn wide" data-act="applywind" data-a="${Math.round($n(v.wa) * 100)}" data-f="${$n(v.wf)}">Record and apply this plan</button>`;
  }, 'A split that pays off expensive debt and builds a cushion first, with a little set aside to enjoy.');
}
function windfallPlan(amt, funPct) {
  const out = [], fun = Math.round(amt * funPct / 100); let left = amt - fun;
  const need = needsMonthly(), ef = all('fund').find(f => /emergenc/i.test(f.name)), efHave = ef ? ef.balance || 0 : 0;
  const first = Math.max(0, Math.min(left, need - efHave)); if (first) { out.push({ kind: 'fund', id: ef?.id, label: ef ? ef.name : 'Emergency fund (new)', why: 'first month of expenses', amt: first }); left -= first; }
  for (const l of all('loan').filter(l => l.balance > 0 && l.apr >= 10).sort(by(l => -l.apr))) { if (!left) break; const a = Math.min(left, l.balance); out.push({ kind: 'loan', id: l.id, label: 'Pay down ' + l.name, why: num(l.apr, 2) + '% APR', amt: a }); left -= a; }
  const efGoal = need * (prefs().efMonths || 3), more = Math.max(0, Math.min(left, efGoal - efHave - first)); if (more) { out.push({ kind: 'fund', id: ef?.id, label: ef ? ef.name : 'Emergency fund (new)', why: 'toward ' + (prefs().efMonths || 3) + ' months', amt: more }); left -= more; }
  const fs = all('fund').filter(f => !/emergenc/i.test(f.name) && f.goal && (f.balance || 0) < f.goal); for (const f of fs) { if (!left) break; const a = Math.min(left, Math.round((f.goal - (f.balance || 0)))); out.push({ kind: 'fund', id: f.id, label: f.name, why: 'sinking fund', amt: a }); left -= a; }
  if (left) out.push({ kind: 'keep', label: 'Leave in checking', why: 'everything above is covered', amt: left });
  if (fun) out.push({ kind: 'keep', label: 'Fun money', why: funPct + '% to enjoy', amt: fun });
  return out;
}
ACT.applywind = async d => {
  const amt = +d.a, plan = windfallPlan(amt, +d.f), acct = all('account').find(a => a.type === 'checking')?.id || '';
  if (!await confirmBox(`Record ${money(amt)} as income and apply the plan (fund balances and loan payments)?`, { ok: 'Apply' })) return;
  postTx('windfall', uid(), { kind: 'income', amount: amt, date: today(), account: acct, payee: 'Windfall' });
  for (const p of plan) {
    if (p.kind === 'fund') { let f = get('fund', p.id) || all('fund').find(x => /emergenc/i.test(x.name)); if (!f) f = save('fund', { name: 'Emergency fund', goal: needsMonthly() * 3, balance: 0, monthly: 0 }, { quiet: true }); save('fund', { id: f.id, balance: (f.balance || 0) + p.amt }, { quiet: true }); }
    if (p.kind === 'loan') { const l = get('loan', p.id); postTx('loan', l.id, { kind: 'expense', amount: p.amt, date: today(), account: acct, category: catByRole('debt'), payee: l.name + ' (windfall)', interest: 0 }, 'wf' + uid()); save('loan', { id: l.id, balance: Math.max(0, l.balance - p.amt) }, { quiet: true }); }
  }
  render(); toast('Windfall applied');
};

/* ================= couples & kids (8, 91–95) ================= */
newEnt('meeting', { t: 'Money meeting', p: 'Money meetings', f: [F('date', 'Date', 'date', { def: today }), F('notes', 'Notes', 'area', { rows: 4 }), F('decisions', 'Decisions', 'area', { rows: 3 })], label: r => 'Meeting ' + fmtDate(r.date), sub: r => (r.decisions || r.notes || '').split('\n')[0].slice(0, 60), sort: r => r.date, dir: -1 });
newEnt('kid', { t: 'Kid', p: 'Kids', f: [F('name', 'Name', 'text', { req: 1 }), F('allowance', 'Weekly allowance', 'money'), F('match', 'Parent match on savings (%)', 'num'), F('goal', 'Saving for', 'text'), F('goalAmt', 'Goal amount', 'money')], label: r => r.name, sub: r => money(kidBal(r.id)) + (r.goal ? ' · saving for ' + r.goal : ''), amt: r => kidBal(r.id) });
newEnt('chore', { t: 'Chore', p: 'Chores', f: [F('kid', 'Kid', 'ref', { ref: 'kid', req: 1 }), F('name', 'Chore', 'text', { req: 1 }), F('value', 'Pays', 'money')], label: r => r.name, sub: r => (get('kid', r.kid)?.name || '') + ' · ' + money(r.value) });
newEnt('kidtx', { t: 'Kid money entry', p: 'Kid money', f: [F('kid', 'Kid', 'ref', { ref: 'kid', req: 1 }), F('kind', 'Type', 'sel', { o: ['allowance', 'chore', 'gift', 'match', 'spent'], def: 'gift' }), F('amount', 'Amount', 'money', { req: 1 }), F('date', 'Date', 'date', { def: today }), F('note', 'Note', 'text')], label: r => r.note || r.kind, sub: r => (get('kid', r.kid)?.name || '') + ' · ' + fmtDate(r.date), amt: r => r.kind === 'spent' ? -r.amount : r.amount, sort: r => r.date, dir: -1 });
const kidBal = id => sum(all('kidtx').filter(t => t.kid === id), t => t.kind === 'spent' ? -t.amount : t.amount);
function owes() {
  const ms = all('member').slice(0, 2); if (ms.length < 2) return null;
  const [a, b] = ms, inc = id => sum(all('income').filter(i => i.member === id), i => i.amount * (FREQ_PER_MONTH[i.freq] || 1)), ia = inc(a.id), ib = inc(b.id), ra = ia + ib ? ia / (ia + ib) : 0.5;
  let bOwesA = 0; const rows = [];
  for (const t of all('tx').filter(t => t.kind === 'expense' && t.share && t.share !== 'not shared' && (t.member === a.id || t.member === b.id))) {
    const otherShare = t.share === '50/50' ? 0.5 : (t.member === a.id ? 1 - ra : ra), part = Math.round(t.amount * otherShare);
    bOwesA += t.member === a.id ? part : -part; rows.push({ t, part });
  }
  for (const s of all('settle')) bOwesA += s.from === b.id && s.to === a.id ? -s.amount : s.from === a.id && s.to === b.id ? s.amount : 0;
  return { a, b, bOwesA, rows, ra };
}
VIEWS.family = () => {
  const tb = tab('family', 'split');
  const bar = tabsBar('family', [['split', 'Who owes who'], ['approvals', 'Approvals'], ['meeting', 'Money meeting'], ['kids', 'Kids']], tb);
  if (tb === 'approvals') {
    const lim = cfg().approvalOver || 0;
    return bar + `<section class="card"><p class="small">${lim ? `Expenses over <b>${money(lim)}</b> ask the other person first.` : 'Set an amount in Settings → Household and big purchases will ask the other person first.'}</p></section>` +
      listView('apprs', 'appr', all('appr'), { filters: [['Pending', a => a.status === 'pending'], ['Decided', a => a.status !== 'pending']], trail: a => a.status === 'pending' && a.by !== me() ? `<button class="ghost sm" data-act="apprset" data-id="${esc(a.id)}" data-s="declined">No</button><button class="ghost sm" data-act="apprset" data-id="${esc(a.id)}" data-s="approved">OK</button>` : a.status === 'approved' && a.by === me() ? `<button class="btn sm" data-act="apprbuy" data-id="${esc(a.id)}">Buy it</button>` : '', addLabel: 'Ask for approval' });
  }
  if (tb === 'meeting') return bar + meetingAgenda() + `<h3 class="sec2">Past meetings</h3>` + listView('meetings', 'meeting', all('meeting'), { addLabel: 'Save meeting notes' });
  if (tb === 'kids') {
    const kids = all('kid');
    return bar + (kids.length ? kids.map(k => { const bal = kidBal(k.id), chores = all('chore').filter(c => c.kid === k.id); return `<section class="card"><h3>${esc(k.name)} <span class="mut">${money(bal)}</span></h3>${k.goalAmt ? meters([{ label: 'Saving for ' + (k.goal || 'a goal'), val: bal, max: k.goalAmt }]) : ''}
      <div class="mini">${chores.map(c => `<div class="mrow"><span>${esc(c.name)}<small>${money(c.value)}</small></span><button class="ghost sm" data-act="choredone" data-id="${esc(c.id)}">Done</button></div>`).join('') || '<p class="mut small">No chores yet.</p>'}</div>
      <div class="row2">${k.allowance ? `<button class="btn sm" data-act="kidallow" data-id="${esc(k.id)}">Pay ${money(k.allowance)} allowance</button>` : ''}${k.match ? `<button class="ghost sm" data-act="kidmatch" data-id="${esc(k.id)}">Add ${k.match}% match</button>` : ''}<button class="ghost sm" data-act="add" data-e="kidtx" data-def='${esc(JSON.stringify({ kid: k.id }))}'>Add or spend</button><button class="ghost sm" data-act="add" data-e="chore" data-def='${esc(JSON.stringify({ kid: k.id }))}'>Add chore</button><button class="ghost sm" data-act="edit" data-e="kid" data-id="${esc(k.id)}">Edit</button></div></section>`; }).join('') : empty('Give each kid a savings account, chores and an allowance.')) + `<div class="listfoot">${addBtn('kid', 'Add a kid')}</div>` + (kids.length ? listView('kidtx', 'kidtx', all('kidtx'), {}) : '');
  }
  const o = owes(); if (!o) return bar + empty('Add a second person in Settings → People to split shared costs.');
  const debtor = o.bOwesA > 0 ? o.b : o.a, creditor = o.bOwesA > 0 ? o.a : o.b, amt = Math.abs(o.bOwesA);
  return bar + `<section class="hero mini2"><p class="lbl">${amt ? `${esc(debtor.name)} owes ${esc(creditor.name)}` : 'All square'}</p><p class="big">${money(amt)}</p>${amt ? `<button class="btn inv" data-act="settleup" data-f="${esc(debtor.id)}" data-t="${esc(creditor.id)}" data-a="${amt}">Settle up</button>` : ''}</section>
    <p class="mut small">Mark expenses as shared (50/50 or by income) when you add them. By income uses ${esc(o.a.name)} ${pct(o.ra)} / ${esc(o.b.name)} ${pct(1 - o.ra)}.</p>
    <div class="mini">${o.rows.slice(-25).reverse().map(r => `<button class="mrow" data-act="edit" data-e="tx" data-id="${esc(r.t.id)}"><span>${esc(r.t.payee || catName(r.t.category))}<small>${esc(memberName(r.t.member))} paid ${money(r.t.amount)} · ${esc(r.t.share)} · ${fmtDate(r.t.date)}</small></span><b>${money(r.part)}</b></button>`).join('') || '<p class="mut">No shared expenses yet.</p>'}</div>` + `<h3 class="sec2">Settle-ups</h3>` + listView('settles', 'settle', all('settle'), { noAdd: 1 });
};
ACT.settleup = d => { save('settle', { from: d.f, to: d.t, amount: +d.a, date: today() }); toast('Settled'); };
ACT.choredone = d => { const c = get('chore', d.id); save('kidtx', { kid: c.kid, kind: 'chore', amount: c.value, date: today(), note: c.name }); toast('+' + money(c.value)); };
ACT.kidallow = d => { const k = get('kid', d.id); save('kidtx', { kid: k.id, kind: 'allowance', amount: k.allowance, date: today(), note: 'Weekly allowance' }); };
ACT.kidmatch = d => { const k = get('kid', d.id), m = Math.round(Math.max(0, kidBal(k.id)) * k.match / 100); if (m) save('kidtx', { kid: k.id, kind: 'match', amount: m, date: today(), note: k.match + '% parent match' }); };
function meetingAgenda() {
  const t = today(), rg = periodRange(), cats = all('category').map(c => ({ c, sp: catSpent(c.id, rg[0], rg[1]), tg: catTarget(c, rg) }));
  const wins = cats.filter(x => x.tg > 0 && x.sp < x.tg * 0.8).slice(0, 3), over = cats.filter(x => x.tg > 0 && x.sp > x.tg).sort(by(x => x.tg - x.sp)).slice(0, 3);
  const big = obligations(t, addDays(t, 30), false).filter(o => o.amt >= 10000), cc = cancelCandidates(), o = owes(), pend = all('appr').filter(a => a.status === 'pending'), reps = all('repair').filter(r => r.status !== 'Done' && r.priority !== 'Someday');
  const items = [
    ['Wins', wins.map(x => `${x.c.name}: ${money(x.sp)} of ${money(x.tg)}`)], ['Over budget', over.map(x => `${x.c.name}: ${money(x.sp - x.tg)} over`)], ['Big bills in the next 30 days', big.map(b => `${b.name} ${money(b.amt)} on ${fmtDate(b.date)}`)],
    ['Subscriptions to decide on', cc.map(x => `${x.s.service} (${x.why})`)], ['Goals', all('fund').map(f => `${f.name}: ${money(f.balance || 0, { whole: 1 })}${f.goal ? ' of ' + money(f.goal, { whole: 1 }) : ''}`)],
    ['Repairs to plan', reps.map(r => `${r.title} ~${money(repairCost(r), { whole: 1 })}`)], ['Pending approvals', pend.map(a => `${a.item} ${money(a.amount)}`)], ['Settle up', o && o.bOwesA ? [`${(o.bOwesA > 0 ? o.b : o.a).name} owes ${money(Math.abs(o.bOwesA))}`] : []]
  ].filter(([, xs]) => xs.length);
  const text = 'Money meeting — ' + fmtDateY(t) + '\n\n' + items.map(([h, xs]) => h + '\n' + xs.map(x => '• ' + x).join('\n')).join('\n\n') + '\n\nDecisions\n• ';
  AFTER.push(() => { const b = $('#copyagenda'); if (b) b.onclick = async () => { try { await navigator.clipboard.writeText(text); toast('Agenda copied'); } catch { toast('Select the text and copy'); } }; });
  return `<section class="card"><h3>This month's agenda</h3>${items.map(([h, xs]) => `<h4>${esc(h)}</h4><ul class="small">${xs.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')}<div class="row2"><button class="ghost" id="copyagenda">Copy agenda</button>${addBtn('meeting', 'Write notes & decisions')}</div></section>`;
}

/* ================= reports & taxes (96–98) ================= */
VIEWS.reports = () => {
  const tb = tab('reports', 'tax');
  const bar = tabsBar('reports', [['tax', 'Tax pack'], ['year', 'Year in review'], ['heat', 'Spending heat map']], tb);
  const y = prefs().repYear || today().slice(0, 4), yb = `<div class="chips">${[0, 1].map(i => String(+today().slice(0, 4) - i)).map(x => `<button class="chip${x === y ? ' on' : ''}" data-act="repyear" data-y="${x}">${x}</button>`).join('')}</div>`;
  if (tb === 'heat') return bar + heatMap();
  if (tb === 'year') return bar + yb + yearReview(y);
  const tp = taxPack(y);
  return bar + yb + `<section class="card"><h3>${y} tax pack</h3><div class="mini">${tp.rows.map(r => `<div class="mrow"><span>${esc(r[0])}<small>${esc(r[2] || '')}</small></span><b>${esc(r[1])}</b></div>`).join('')}</div><p class="mut small">Totals to hand to whoever does your taxes. Check what you can deduct for your situation; rates and rules change each year.</p><div class="row2"><button class="btn" data-act="taxexport" data-y="${y}">Export (CSV)</button><button class="ghost" data-act="taxhtml" data-y="${y}">Save report (HTML)</button></div></section>`;
};
ACT.repyear = d => { setPref('repYear', d.y); render(); };
function taxPack(y) {
  const inY = d => (d || '').slice(0, 4) === y, rates = cfg().rates || {}, trips = all('trip').filter(t => inY(t.date));
  const catSum = re => sum(all('tx').filter(t => t.kind === 'expense' && inY(t.date) && re.test(catName(t.category))), t => t.amount);
  const med = catSum(/medical|health|pharm/i), charity = catSum(/charit|donat|giving/i), office = cfg().officePct || 0;
  const homeCosts = catSum(/rent|mortgage|utilit|internet|phone/i), side = sum(all('tx').filter(t => t.kind === 'income' && inY(t.date) && all('income').some(i => i.id === t.srcId && i.taxPct)), t => t.amount);
  const setAside = all('fund').find(f => /tax set-aside/i.test(f.name));
  const rows = ['business', 'medical', 'charity'].map(p => { const mi = sum(trips.filter(t => t.purpose === p), tripMiles); return [p[0].toUpperCase() + p.slice(1) + ' miles', num(mi) + ' mi', 'at $' + num(rates[p] || 0, 3) + '/mi = ' + money(Math.round(mi * (rates[p] || 0) * 100))]; });
  rows.push(['Parking & tolls on trips', money(sum(trips, t => (t.parking || 0) + (t.tolls || 0)))]);
  rows.push(['Medical spending', money(med), 'categories with "medical" in the name']);
  rows.push(['Charitable giving', money(charity), 'categories with "charity" or "donation" in the name']);
  rows.push(['Home office share', money(Math.round(homeCosts * office / 100)), office ? office + '% of rent/mortgage, utilities, internet and phone (' + money(homeCosts) + ')' : 'set your office % in Settings']);
  rows.push(['Side income recorded', money(side), 'paychecks with a tax set-aside %']);
  if (setAside) rows.push(['Tax set-aside fund', money(setAside.balance || 0)]);
  return { rows };
}
ACT.taxexport = d => offerFile('tax-pack-' + d.y + '.csv', csvMake([['Item', 'Total', 'Detail'], ...taxPack(d.y).rows]), 'text/csv');
ACT.taxhtml = d => offerFile('tax-pack-' + d.y + '.html', `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Tax pack ${esc(d.y)}</title><style>body{font:14px system-ui;margin:32px}td{padding:6px;border-bottom:1px solid #ddd}</style></head><body><h1>${esc(cfg().name)} — ${esc(d.y)} tax pack</h1><table>${taxPack(d.y).rows.map(r => `<tr><td>${esc(r[0])}</td><td><b>${esc(r[1])}</b></td><td>${esc(r[2] || '')}</td></tr>`).join('')}</table><h2>Trips</h2><table>${all('trip').filter(t => t.date.slice(0, 4) === d.y).sort(by(t => t.date)).map(t => `<tr><td>${esc(t.date)}</td><td>${esc(t.purpose)}</td><td>${esc(t.notes || '')}</td><td>${num(tripMiles(t))} mi</td></tr>`).join('')}</table></body></html>`, 'text/html');
function yearReview(y) {
  const inY = d => (d || '').slice(0, 4) === y, txs = all('tx').filter(t => inY(t.date));
  const inc = sum(txs.filter(t => t.kind === 'income' && t.src !== 'adv-in'), t => t.amount), sp = sum(txs.filter(t => t.kind === 'expense'), t => t.amount) - sum(txs.filter(t => t.kind === 'refund'), t => t.amount);
  const cats = all('category').map(c => ({ c, v: catSpent(c.id, y + '-01-01', y + '-12-31') })).filter(x => x.v > 0).sort(by(x => -x.v)).slice(0, 5);
  const byM = Object.entries(groupBy(txs.filter(t => t.kind === 'expense'), t => t.date.slice(0, 7))).map(([m, xs]) => [m, sum(xs, t => t.amount)]).sort(by(x => -x[1]));
  const debtPaid = sum(txs.filter(t => t.src === 'loan'), t => t.amount - (t.interest || 0)), miles = sum(all('trip').filter(t => inY(t.date)), tripMiles);
  const fuel = all('fuel').filter(f => inY(f.date)), advs = all('adv').filter(a => inY(a.taken)), ns = (() => { const days = new Set(txs.filter(t => t.kind === 'expense').map(t => t.date)); let n = 0; for (let d = y + '-01-01'; d <= (y === today().slice(0, 4) ? today() : y + '-12-31'); d = addDays(d, 1)) if (!days.has(d)) n++; return n; })();
  return `<section class="hero mini2"><p class="lbl">${esc(y)} in one number</p><p class="big">${inc ? pct((inc - sp) / inc) : '—'}</p><p class="meta">of income kept · ${money(inc, { whole: 1 })} in, ${money(sp, { whole: 1 })} out</p></section>
  <section class="card"><h3>Where it went</h3>${meters(cats.map(x => ({ label: x.c.name, val: x.v, max: cats[0].v, right: money(x.v, { whole: 1 }) })))}</section>
  <section class="card"><div class="stats3">${stat('Debt paid off', money(debtPaid, { whole: 1 }), 'good')}${stat('No-spend days', ns)}${stat('Biggest month', byM[0] ? fmtDate(byM[0][0] + '-01', { month: 'short' }) : '—')}</div><div class="stats3">${stat('Fuel', money(sum(fuel, f => f.total), { whole: 1 }))}${stat('Miles logged', num(miles, 0))}${stat('Subscriptions', money(sum(txs.filter(t => t.src === 'sub'), t => t.amount), { whole: 1 }))}</div><div class="stats3">${stat('Advances', advs.length, advs.length ? 'warn' : 'good')}${stat('Advance fees', money(sum(advs, a => a.fee || 0)))}${stat('Food wasted', money(sum(all('waste').filter(w => inY(w.date)), w => w.cost), { whole: 1 }))}</div></section>`;
}
function heatMap() {
  const t = today(), start = addDays(weekStartOf(t), -77), fixed = new Set(['bill', 'sub', 'loan', 'util', 'adv-out', 'split', 'latefee']);
  const byD = groupBy(all('tx').filter(x => x.kind === 'expense' && x.date >= start && !fixed.has(x.src)), x => x.date), vals = {}; let max = 1;
  for (let d = start; d <= t; d = addDays(d, 1)) { vals[d] = sum(byD[d] || [], x => x.amount); max = Math.max(max, vals[d]); }
  const dow = [0, 1, 2, 3, 4, 5, 6].map(i => { const ds = Object.keys(vals).filter(d => pd(d).getDay() === (i + (cfg().weekStart || 0)) % 7); return ds.length ? sum(ds, d => vals[d]) / ds.length : 0; }), dmax = Math.max(1, ...dow);
  const names = [0, 1, 2, 3, 4, 5, 6].map(i => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][(i + (cfg().weekStart || 0)) % 7]);
  let cells = names.map(n => `<b>${n[0]}</b>`).join('');
  for (let d = start; d <= t; d = addDays(d, 1)) cells += `<i class="hm" style="--a:${(vals[d] / max).toFixed(2)}" title="${esc(fmtDate(d))}: ${esc(money(vals[d]))}"></i>`;
  return `<section class="card"><h3>Everyday spending, last 12 weeks</h3><div class="heat">${cells}</div><p class="mut small">Darker = more spent that day. Bills and loan payments left out.</p></section>
  <section class="card"><h3>Average by day of the week</h3>${meters(dow.map((v, i) => ({ label: names[i], val: v, max: dmax, right: money(v, { whole: 1 }) })))}<p class="small">${names[dow.indexOf(Math.max(...dow))]} is your biggest spending day.</p></section>`;
}

/* ================= glance (99) and voice entry (100) ================= */
VIEWS.glance = () => {
  const s = safeToSpend(), L = curList(), items = L ? all('item').filter(i => i.list === L.id && !i.checked && !i.hidden) : [], due = obligations(today(), addDays(today(), 2));
  return `<section class="hero"><p class="lbl">Safe to spend</p><p class="big">${money(s.sts, { whole: 1 })}</p><p class="meta">${money(Math.max(0, s.daily), { whole: 1 })}/day · payday ${fmtDate(s.np, { weekday: 'short' })}</p></section>
  ${due.length ? `<section class="card"><h3>Due soon</h3>${due.map(o => `<div class="mrow"><span>${esc(o.name)}<small>${relDays(o.date)}</small></span><b>${money(o.amt)}</b></div>`).join('')}</section>` : ''}
  ${L ? `<section class="card"><h3>${esc(L.name)} · ${items.length}</h3>${items.slice(0, 12).map(i => `<label class="mrow"><span>${esc(i.name)}</span><input type="checkbox" data-ch="itemchk" data-id="${esc(i.id)}"></label>`).join('')}</section>` : ''}
  <p class="mut small center">Bookmark this view (it opens at #glance) or add it to your home screen from your browser's Share menu for one-tap access. True home-screen widgets need an installed app, which a Claude page can't be.</p>`;
};
ACT.voice = () => {
  const dz = CAP.dictation; if (!dz) { toast('Voice entry works in Chrome on a computer or Android, signed in to Claude.'); return; }
  let heard = '';
  const m = openModal(`<h2>Say it</h2><p class="mut small">For example: "spent 23 at FreshWay on groceries" or "got paid 1450".</p><p class="voice" id="vtext" aria-live="polite">Listening…</p><div class="actions"><button class="ghost" data-act="close">Cancel</button><span></span><button class="btn" id="vstop">Done</button></div>`, { onClose: () => { dz.stop().catch(() => { }); offs.forEach(f => f()); } });
  const offs = [dz.onPartial(({ text }) => { $('#vtext').textContent = (heard + ' ' + text).trim() || 'Listening…'; }), dz.onFinal(({ text }) => { heard = (heard + text).trim(); $('#vtext').textContent = heard; })];
  dz.start().catch(e => { $('#vtext').textContent = e && e.code === 'not_granted' ? 'Microphone not allowed. Type it instead.' : 'Voice isn\'t available right now.'; });
  $('#vstop', m).onclick = async () => { await dz.stop().catch(() => { }); m._done = true; offs.forEach(f => f()); closeModal(); const v = parseVoice(heard); openForm('tx', {}, { defaults: v, title: 'Check what I heard' }); };
};
function parseVoice(s) {
  const t = String(s).toLowerCase(), amt = t.match(/\$?\s*(\d+(?:[.,]\d{1,2})?)\s*(?:dollars?|bucks)?(?:\s*(?:and\s*)?(\d{1,2})\s*cents?)?/);
  const out = { kind: /got paid|paycheck|income|earned|deposit/.test(t) ? 'income' : /refund/.test(t) ? 'refund' : 'expense', date: /yesterday/.test(t) ? addDays(today(), -1) : today() };
  if (amt) out.amount = Math.round(parseFloat(amt[1].replace(',', '.')) * 100) + (amt[2] ? +amt[2] : 0);
  const at = t.match(/\bat\s+(.+?)(?:\s+(?:on|for)\s+|$)/); if (at) out.payee = at[1].replace(/\b\w/g, c => c.toUpperCase()).trim();
  const forPart = (t.match(/\b(?:on|for)\s+(.+)$/) || [])[1] || t;
  const c = all('category').find(c => forPart.includes(c.name.toLowerCase())) || all('category').find(c => c.name.toLowerCase().split(/\W+/).some(w => w.length > 3 && forPart.includes(w.replace(/s$/, ''))));
  if (c) out.category = c.id;
  return out;
}
