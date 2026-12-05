/* ---------- budget engine ---------- */
const live = t => !t.deleted && t.status !== 'planned';
function txSigned(t) { const a = t.amount || 0; return t.kind === 'expense' ? -a : (t.kind === 'income' || t.kind === 'refund') ? a : 0; }
function acctBalance(id) {
  const a = get('account', id); if (!a) return 0;
  let b = a.start || 0;
  for (const t of DB.tx.values()) {
    if (!live(t)) continue;
    if (t.account === id) b += t.kind === 'transfer' ? -(t.amount || 0) : txSigned(t);
    if (t.kind === 'transfer' && t.toAccount === id) b += t.amount || 0;
  }
  return b;
}
const spendableBalance = () => sum(all('account').filter(a => a.spendable !== false), a => acctBalance(a.id));
function parseSplits(t) {
  if (!t.splits) return null;
  const out = String(t.splits).split('\n').map(l => l.trim()).filter(Boolean).map(l => { const i = l.lastIndexOf(':'); return i < 0 ? null : { name: l.slice(0, i).trim().toLowerCase(), amt: toCents(l.slice(i + 1)) }; }).filter(Boolean);
  return out.length ? out : null;
}
/* spending in a category over [from,to] (refunds reduce it) */
function catSpent(catId, from, to) {
  const c = get('category', catId); if (!c) return 0;
  const nm = c.name.toLowerCase(); let s = 0;
  for (const t of DB.tx.values()) {
    if (t.deleted || t.date < from || t.date > to || (t.kind !== 'expense' && t.kind !== 'refund')) continue;
    const sign = t.kind === 'expense' ? 1 : -1, sp = parseSplits(t);
    if (sp) s += sign * sum(sp.filter(x => x.name === nm), x => x.amt);
    else if (t.category === catId) s += sign * (t.amount || 0);
  }
  return s;
}
function nextPay(inc, after = today(), strict = false) {
  const occ = occurrences(inc.next, inc.freq, addDays(after, -7), addDays(after, 120)).map(d => adjustWeekend(d, cfg().payAdjust));
  return occ.find(d => strict ? d > after : d >= after) || inc.next;
}
function nextPayday() { const ds = all('income').map(i => nextPay(i, today(), true)); return ds.length ? ds.sort()[0] : addDays(today(), 14); }
/* income schedules are anchored on the NEXT pay date; rewind the anchor so past paydays are counted too */
function rewind(start, freq, from) {
  if (!start || start <= from || freq === 'once') return start;
  if (freq === 'weekly' || freq === 'biweekly') { const p = freq === 'weekly' ? 7 : 14; return addDays(start, -p * Math.ceil(diffDays(from, start) / p)); }
  const per = { semimonthly: 1, monthly: 1, quarterly: 3, annual: 12 }[freq] || 1, n = Math.ceil((diffDays(from, start) / 30.44) / per) + 1;
  return addMonths(start, -n * per, pd(start).getDate());
}
const incOcc = (i, from, to) => occurrences(rewind(i.next, i.freq, from), i.freq, from, to, 400, i.next);
function lastPayday(d = today()) {
  let best = null;
  for (const i of all('income')) { const occ = incOcc(i, addDays(d, -62), d).map(x => adjustWeekend(x, cfg().payAdjust)).filter(x => x <= d); const l = occ[occ.length - 1]; if (l && (!best || l > best)) best = l; }
  return best || monthStart(d);
}
function incomeBetween(from, to) { const out = []; for (const i of all('income')) for (const d of incOcc(i, addDays(from, -3), addDays(to, 3))) { const a = adjustWeekend(d, cfg().payAdjust); if (a >= from && a <= to) out.push({ date: a, amt: i.amount || 0, name: i.name, id: i.id }); } return out; }
function periodRange(d = today()) {
  if (cfg().budgetMode === 'payperiod' && all('income').length) { const s = lastPayday(d); const n = all('income').map(i => nextPay(i, d, true)).sort()[0]; return [s, addDays(n, -1)]; }
  return [monthStart(d), monthEnd(d)];
}
function catTarget(c, range) {
  const [f, t] = range, days = diffDays(f, t) + 1, pp = cfg().budgetMode === 'payperiod';
  const tg = s => pp ? Math.round(monthTarget(c, s.slice(0, 7)) * days / 30.44) : monthTarget(c, s.slice(0, 7));
  let base = tg(f);
  if (c.rollover) { const pf = pp ? addDays(f, -days) : addMonths(f, -1), pt = addDays(f, -1); base += tg(pf) - catSpent(c.id, pf, pt); }
  return base;
}
let PAY_HOOK = null;
const OBL_EXT = [], ALERT_EXT = [];
const SUB_FREQ = { monthly: 'monthly', annual: 'annual', quarterly: 'quarterly', weekly: 'weekly' };
/* everything that must be paid between from..to (plus anything overdue when includeOverdue) */
function obligations(from, to, includeOverdue = true) {
  const out = [], t0 = today();
  const push = (date, name, amt, cat, kind, id) => { if (date <= to && (date >= from || (includeOverdue && date < t0))) out.push({ date, name, amt, cat, kind, id, overdue: date < t0 }); };
  for (const b of all('bill')) { if (b.next < from && includeOverdue) push(b.next, b.name, b.amount, b.category, 'bill', b.id); occurrences(b.next, b.freq, from, to).forEach(d => d !== b.next || b.next >= from ? push(d, b.name, b.amount, b.category, 'bill', b.id) : 0); }
  for (const s of all('sub')) if (s.status === 'active' || s.status === 'trial') { if (s.renewal < from && includeOverdue) push(s.renewal, s.service, s.price, catByRole('subs'), 'sub', s.id); occurrences(s.renewal, SUB_FREQ[s.cycle] || 'monthly', from, to).forEach(d => push(d, s.service, s.price, catByRole('subs'), 'sub', s.id)); }
  for (const l of all('loan')) if ((l.balance || 0) > 0) { if (l.next < from && includeOverdue) push(l.next, l.name, l.payment, catByRole('debt'), 'loan', l.id); occurrences(l.next, 'monthly', from, to).forEach(d => push(d, l.name, Math.min(l.balance + 100000, (l.payment || 0) + (l.extra || 0)), catByRole('debt'), 'loan', l.id)); }
  for (const u of all('ubill')) if (!u.paid) { const a = get('uacct', u.uacct); push(u.due || addDays(u.end, 21), utilName(u.uacct), u.amount, a?.category || catByRole('util'), 'util', u.id); }
  for (const a of all('adv')) if (!a.repaid) push(a.repay || nextPayday(), a.provider + ' advance', (a.amount || 0) + (a.fee || 0), '', 'adv', a.id);
  for (const f of OBL_EXT) try { f(push, from, to, includeOverdue); } catch (e) { console.error(e); }
  return out.sort(by(o => o.date));
}
function variableDaily() {
  const from = addDays(today(), -60), fixed = new Set(['bill', 'sub', 'loan', 'util', 'adv-out', 'adv-in', 'repair', 'income']);
  let s = 0; for (const t of DB.tx.values()) if (!t.deleted && t.kind === 'expense' && t.date >= from && t.date < today() && !fixed.has(t.src)) s += t.amount || 0;
  const first = [...DB.tx.values()].reduce((m, t) => (!t.deleted && t.date < m ? t.date : m), today());
  const span = clamp(diffDays(first > from ? first : from, today()), 14, 60);
  return Math.round(s / span);
}
function safeToSpend() {
  const t = today(), np = nextPayday(), days = Math.max(1, diffDays(t, np));
  const bal = spendableBalance(), obl = obligations(t, addDays(np, -1)), oblSum = sum(obl, o => o.amt);
  const me0 = monthEnd(t), daysLeftMonth = diffDays(t, me0) + 1, share = Math.min(1, days / daysLeftMonth);
  const monthObl = obligations(t, me0, false);
  let needs = 0; const needRows = [];
  for (const c of all('category').filter(c => c.group === 'Needs')) {
    const rem = Math.max(0, monthTarget(c, t.slice(0, 7)) - catSpent(c.id, monthStart(t), t) - sum(monthObl.filter(o => o.cat === c.id), o => o.amt));
    const part = Math.round(rem * share); if (part > 0) { needs += part; needRows.push([c.name, part]); }
  }
  const funds = sum(all('fund').filter(f => !f.goal || (f.balance || 0) < f.goal), f => Math.round((f.monthly || 0) * days / 30.44));
  const buffer = cfg().buffer || 0;
  const sts = bal - oblSum - needs - funds - buffer;
  return { sts, days, np, bal, obl, oblSum, needs, needRows, funds, buffer, daily: Math.floor(sts / days) };
}
function forecast(n = 60, extra = 0) {
  const t = today(), daily = variableDaily() + Math.round(sum(all('fund').filter(f => !f.goal || (f.balance || 0) < f.goal), f => f.monthly || 0) * 12 / 365);
  const inc = groupBy(incomeBetween(addDays(t, 1), addDays(t, n)), x => x.date), ob = groupBy(obligations(t, addDays(t, n)), o => o.overdue ? t : o.date);
  let b = spendableBalance() - extra - sum(ob[t] || [], o => o.amt);
  const labels = [fmtDate(t)], vals = [b], days = [{ date: t, bal: b, items: ob[t] || [] }];
  for (let i = 1; i <= n; i++) {
    const d = addDays(t, i);
    b += sum(inc[d] || [], x => x.amt) - sum(ob[d] || [], o => o.amt) - daily;
    labels.push(fmtDate(d)); vals.push(b); days.push({ date: d, bal: b, items: ob[d] || [], inc: inc[d] || [] });
  }
  return { labels, vals, days, daily, min: Math.min(...vals) };
}
function afford(amount, o = {}) {
  const s = safeToSpend(), fc = forecast(60, amount), buf = cfg().buffer || 0, newSts = s.sts - amount;
  const verdict = fc.min < 0 ? 'red' : newSts >= 0 && fc.min >= buf ? 'green' : 'yellow';
  const firstNeg = fc.days.find(d => d.bal < 0);
  const unpaid = firstNeg ? (firstNeg.items.length ? firstNeg.items : fc.days.filter(d => d.date >= firstNeg.date).flatMap(d => d.items).slice(0, 3)) : [];
  const t = today(), [f] = [monthStart(t)], opts = [];
  for (const c of all('category').filter(c => c.group === 'Wants')) { const rem = monthTarget(c, t.slice(0, 7)) - catSpent(c.id, f, t); if (rem >= amount) opts.push(`Move ${money(amount)} from ${c.name} (${money(rem)} left this month)`); }
  for (const fd of all('fund')) if ((fd.balance || 0) >= amount) opts.push(`Pay it from the ${fd.name} fund (${money(fd.balance)} saved)`);
  const paydays = [...new Set(incomeBetween(addDays(t, 1), addDays(t, 59)).map(x => x.date))].sort();
  const base = forecast(60, 0);
  const wait = paydays.find(p => { const i = base.days.findIndex(d => d.date === p); return Math.min(...base.vals.slice(i)) - amount >= buf; });
  if (wait && verdict !== 'green') opts.push(`Wait until ${fmtDate(wait)} (payday) and it fits without dipping under your buffer`);
  return { s, newSts, verdict, fc, unpaid, firstNeg, opts };
}
function aprOf(amount, fee, days) { return amount > 0 && days > 0 ? (fee / amount) * (365 / days) * 100 : 0; }

/* ---------- alerts ---------- */
function alerts() {
  const out = [], t = today(), A = (sev, key, msg, r, tabk, extra) => { if (!META.dismissed[key]) out.push({ sev, key, msg, r, tab: tabk, ...(extra || {}) }); };
  for (const o of obligations(t, addDays(t, 14))) { const b = o.kind === 'bill' ? get('bill', o.id) : null, rd = b ? (b.remind ?? 3) : 3; if (!o.overdue && diffDays(t, o.date) > rd) continue; if (o.overdue && b && b.grace && diffDays(o.date, t) <= b.grace) { A(2, 'grace:' + o.id + o.date, `${o.name} ${money(o.amt)} is past due — late fee after ${fmtDate(addDays(o.date, b.grace))}`, 'budget', 'bills'); continue; } A(o.overdue ? 3 : 2, 'due:' + o.kind + o.id + o.date, `${o.name} ${money(o.amt)} ${o.overdue ? 'was due ' + relDays(o.date) : 'due ' + relDays(o.date)}`, { bill: 'budget', sub: 'subs', loan: 'loans', util: 'utilities', med: 'loans', bnpl: 'loans' }[o.kind] || 'advances', { bill: 'bills', med: 'med', bnpl: 'bnpl' }[o.kind]); }
  for (const i of all('income')) { const occ = incOcc(i, addDays(t, -10), t).map(d => adjustWeekend(d, cfg().payAdjust)).filter(d => d <= t && (!i.lastRecorded || d > i.lastRecorded)); if (occ.length) A(2, 'pay:' + i.id + occ[occ.length - 1], `Payday: record ${i.name} (${money(i.amount)})`, 'budget', 'income', { pay: { id: i.id, d: occ[occ.length - 1] } }); }
  const fc = forecast(30); const low = fc.days.find(d => d.bal < (cfg().buffer || 0));
  if (low) A(3, 'low:' + low.date, `Balance forecast to drop to ${money(low.bal, { whole: 1 })} on ${fmtDate(low.date)}${low.items.length ? ' (' + low.items.map(i => i.name).join(', ') + ')' : ''}`, 'budget', 'overview');
  const rg = periodRange();
  for (const c of all('category')) { const tg = catTarget(c, rg), sp = catSpent(c.id, rg[0], rg[1]); if (tg > 0 && sp > tg) A(2, 'over:' + c.id + rg[0], `${c.name} is over by ${money(sp - tg)}`, 'budget', 'overview'); }
  for (const s of all('sub')) if (s.status === 'trial' && s.trialEnd && diffDays(t, s.trialEnd) <= 3 && diffDays(t, s.trialEnd) >= 0) A(2, 'trial:' + s.id, `${s.service} free trial ends ${relDays(s.trialEnd)}`, 'subs');
  for (const m of all('maint')) { const d = maintDue(m); if (d.soon) A(d.over ? 2 : 1, 'maint:' + m.id + (m.lastDate || '') + (m.lastMiles || ''), `${get('vehicle', m.vehicle)?.name || 'Vehicle'}: ${m.task} ${d.text}`, 'vehicles', 'maint'); }
  for (const v of all('vehicle')) { if (v.regDue && diffDays(t, v.regDue) <= 30) A(1, 'reg:' + v.id + v.regDue, `${v.name} registration due ${relDays(v.regDue)}`, 'vehicles'); if (v.insRenew && diffDays(t, v.insRenew) <= 30) A(1, 'ins:' + v.id + v.insRenew, `${v.name} insurance renews ${relDays(v.insRenew)}`, 'vehicles'); const mp = mpgStats(v.id); if (mp.drop) A(1, 'mpg:' + v.id + mp.lastDate, `${v.name} MPG dropped to ${num(mp.last)} (avg ${num(mp.avg)})`, 'gas'); }
  for (const u of utilSpikes()) A(1, 'spike:' + u.id, u.msg, 'utilities');
  for (const i of all('inv')) { if (i.warrantyEnd && diffDays(t, i.warrantyEnd) <= 30 && diffDays(t, i.warrantyEnd) >= 0) A(1, 'war:' + i.id, `${i.name} warranty ends ${relDays(i.warrantyEnd)}`, 'inventory'); if (i.expires && diffDays(t, i.expires) <= 3) A(1, 'exp:' + i.id + i.expires, `Use soon: ${i.name} (${relDays(i.expires)})`, 'meals', 'pantry'); }
  const advs = all('adv').filter(a => a.taken >= addDays(t, -45)); if (advs.length >= 3) A(2, 'advrep:' + advs.length + t.slice(0, 7), `${advs.length} payday advances in 45 days — see the break-the-cycle plan`, 'advances');
  const last = [prefs().lastExport, CLOUD.lastSync].filter(Boolean).sort().pop();
  if (!last || Date.now() - Date.parse(last) > 14 * 864e5) A(1, 'backup:' + t.slice(0, 7) + (t.slice(8) > '15' ? 'b' : 'a'), 'No backup or sync in 14 days — export a copy', 'settings', 'data');
  for (const f of ALERT_EXT) try { f(A, t); } catch (e) { console.error(e); }
  return out.sort(by(a => -a.sev));
}

/* ---------- dashboard ---------- */
VIEWS.dashboard = () => {
  const s = safeToSpend(), al = alerts(), c = cfg(), t = today();
  const up = obligations(t, addDays(t, 7));
  const fc = forecast(60);
  const chart = lineChart('fc', { labels: fc.labels, series: [{ name: 'Projected balance', vals: fc.vals.map(v => Math.round(v / 100)) }], ref: Math.round((c.buffer || 0) / 100), refLabel: 'buffer', yfmt: (v, full) => full ? money(v * 100, { whole: 1 }) : '$' + num(v / 1000, 1) + 'k', area: 1, h: 180, title: 'Projected balance, next 60 days' });
  const lows = fc.days.filter(d => d.bal < (c.buffer || 0));
  const rg = periodRange();
  const cats = all('category').filter(x => (x.target || 0) > 0 && (x.group === 'Needs' || x.group === 'Wants')).map(x => ({ label: x.name, val: catSpent(x.id, rg[0], rg[1]), max: catTarget(x, rg) })).sort(by(m => m.val / (m.max || 1), -1)).slice(0, 6);
  const sm = summaries();
  return `
  <section class="hero ${s.sts < 0 ? 'negv' : ''}">
    <p class="lbl">Safe to spend until payday</p>
    <p class="big">${money(s.sts, { whole: 1 })}</p>
    <p class="meta">${fmtDate(s.np, { weekday: 'short', month: 'short', day: 'numeric' })} · ${s.days} ${s.days === 1 ? 'day' : 'days'} · <b>${money(Math.max(0, s.daily), { whole: 1 })}/day</b></p>
    <div class="row2"><button class="btn inv" data-act="afford">Can I afford this?</button><button class="ghost inv" data-act="ststell">How it's figured</button></div>
  </section>
  ${al.length ? `<section class="card"><h3>Needs attention <span class="count">${al.length}</span></h3>${alertList(al.slice(0, 5))}${al.length > 5 ? `<button class="ghost wide" data-act="allalerts">See all ${al.length}</button>` : ''}</section>` : ''}
  ${DASH_EXT.map(f => { try { return f(); } catch (e) { console.error(e); return ''; } }).join('')}
  <section class="card"><h3>Due in the next 7 days</h3>${up.length ? `<div class="mini">${up.map(o => `<div class="mrow${o.overdue ? ' bad' : ''}"><span>${esc(o.name)}<small>${o.overdue ? 'overdue' : fmtDate(o.date, { weekday: 'short', month: 'short', day: 'numeric' })}</small></span><b>${money(o.amt)}</b></div>`).join('')}</div>` : '<p class="mut">Nothing due this week.</p>'}</section>
  <section class="card">${chart}<p class="mut small">${lows.length ? `Dips under your buffer on ${fmtDate(lows[0].date)}${lows[0].items.length ? ' when ' + esc(lows[0].items.map(i => i.name).join(', ')) + ' come out' : ''}.` : 'Stays above your buffer for the next 60 days.'} Assumes ${money(fc.daily, { whole: 1 })}/day of everyday spending and fund saving.</p></section>
  ${cats.length ? `<section class="card"><h3>Spending this ${c.budgetMode === 'payperiod' ? 'pay period' : 'month'}</h3>${meters(cats)}<button class="ghost wide" data-act="nav" data-r="budget">Open budget</button></section>` : ''}
  <section class="sums">${sm.map(x => `<button class="sum" data-act="nav" data-r="${x.r}"><span>${esc(x.t)}</span><b>${x.v}</b><small>${esc(x.s || '')}</small></button>`).join('')}</section>`;
};
function alertList(al) {
  return `<div class="alerts">${al.map(a => `<div class="al s${a.sev}"><button class="rowmain" data-act="nav" data-r="${a.r}"${a.tab ? ` data-tab="${a.tab}"` : ''}><span class="t">${esc(a.msg)}</span></button>${a.pay ? `<button class="ghost sm" data-act="recpay" data-id="${esc(a.pay.id)}" data-d="${esc(a.pay.d)}">Record</button>` : ''}<button class="ghost sm" data-act="dismiss" data-k="${esc(a.key)}" aria-label="Dismiss">×</button></div>`).join('')}</div>`;
}
ACT.dismiss = d => { META.dismissed[d.k] = Date.now(); saveMeta('dismissed'); render(); };
ACT.allalerts = () => openModal(`<h2>Everything that needs attention</h2>${alertList(alerts())}`);
ACT.recpay = d => recordPaycheck(d.id, d.d);
function recordPaycheck(id, date) {
  const i = get('income', id); if (!i) return;
  const acct = i.account || all('account').find(a => a.type === 'checking')?.id || '';
  postTx('income', i.id, { kind: 'income', amount: i.amount, date, account: acct, payee: i.name, member: i.member, category: '' }, date);
  save('income', { id: i.id, lastRecorded: date }); toast('Paycheck recorded');
  if (PAY_HOOK) PAY_HOOK(i, date);
}
ACT.ststell = () => {
  const s = safeToSpend();
  openModal(`<h2>How Safe to Spend is figured</h2><div class="mini calc">
    <div class="mrow"><span>Money in spendable accounts</span><b>${money(s.bal)}</b></div>
    <div class="mrow"><span>Bills, subscriptions, loans, utilities and advances due before ${fmtDate(s.np)}</span><b>−${money(s.oblSum)}</b></div>
    ${s.obl.map(o => `<div class="mrow sub"><span>${esc(o.name)} · ${o.overdue ? 'overdue' : fmtDate(o.date)}</span><b>${money(o.amt)}</b></div>`).join('')}
    <div class="mrow"><span>Still-needed share of Needs categories</span><b>−${money(s.needs)}</b></div>
    ${s.needRows.map(([n, v]) => `<div class="mrow sub"><span>${esc(n)}</span><b>${money(v)}</b></div>`).join('')}
    <div class="mrow"><span>Sinking fund contributions</span><b>−${money(s.funds)}</b></div>
    <div class="mrow"><span>Safety buffer (Settings)</span><b>−${money(s.buffer)}</b></div>
    <div class="mrow tot"><span>Safe to spend</span><b>${money(s.sts)}</b></div></div>
    <p class="mut">Daily allowance = Safe to Spend ÷ ${s.days} days until payday. Everyday spending averages ${money(variableDaily())}/day over the last 60 days.</p>`);
};
/* "Can I afford this?" */
ACT.afford = d => openAfford({ amount: d.amt ? +d.amt : '', ctx: d.ctx || '', ref: d.ref || '', label: d.label || '' });
function openAfford(o = {}) {
  const m = openModal(`<h2>Can I afford this?</h2>${o.label ? `<p class="mut">${esc(o.label)}</p>` : ''}
    <div class="field"><label for="afamt">Amount</label><div class="pre"><span>$</span><input id="afamt" inputmode="decimal" value="${o.amount ? centsToInput(o.amount) : ''}" placeholder="0.00"></div></div>
    <div class="field"><label for="afctx">What is it?</label><select id="afctx">${[['', 'A purchase'], ['repair', 'A vehicle repair quote'], ['advance', 'A payday advance'], ['loan', 'An extra loan payment'], ['subs', 'Keeping my subscriptions']].map(([k, l]) => `<option value="${k}"${k === o.ctx ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    <div id="afextra"></div><div id="afout" aria-live="polite"></div>`);
  const upd = () => {
    const amt = toCents($('#afamt', m).value), ctx = $('#afctx', m).value, ex = $('#afextra', m);
    if (!ex.dataset.ctx || ex.dataset.ctx !== ctx) {
      ex.dataset.ctx = ctx;
      ex.innerHTML = ctx === 'repair' ? `<div class="field"><label for="afveh">Vehicle</label><select id="afveh">${all('vehicle').map(v => `<option value="${esc(v.id)}"${v.id === o.ref ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div>`
        : ctx === 'advance' ? `<div class="field"><label for="affee">Fee or tip</label><div class="pre"><span>$</span><input id="affee" inputmode="decimal" placeholder="5.00"></div></div><div class="field"><label for="afdays">Days until repaid</label><input id="afdays" type="number" value="${Math.max(1, diffDays(today(), nextPayday()))}"></div>`
          : ctx === 'loan' ? `<div class="field"><label for="afloan">Loan</label><select id="afloan">${all('loan').map(l => `<option value="${esc(l.id)}"${l.id === o.ref ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select></div>` : '';
    }
    const r = afford(ctx === 'subs' || ctx === 'advance' ? 0 : amt);
    let extra = '';
    if (ctx === 'repair') { const v = get('vehicle', $('#afveh', m)?.value); if (v) { const past = sum(all('repair').filter(x => x.vehicle === v.id && x.status === 'Done' && (x.updatedAt || '').slice(0, 10) >= addDays(today(), -365)), x => x.actual || 0); const tot = amt + past; extra = `<p><b>Repair or replace?</b> This quote plus ${money(past)} of repairs in the last 12 months is ${money(tot)}, ${v.value ? pct(tot / v.value) + ' of the car\'s estimated ' + money(v.value) + ' value' : 'and the car has no value estimate yet'}. ${v.value && tot > v.value * 0.5 ? 'That is more than half its value: price a replacement before you commit.' : 'Repairing is usually the cheaper choice at this level.'}</p>`; } }
    if (ctx === 'advance') { const fee = toCents($('#affee', m)?.value), days = +($('#afdays', m)?.value || 14); const apr = aprOf(amt, fee, days); const nxt = all('income').map(i => ({ i, d: nextPay(i, today(), true) })).sort(by(x => x.d))[0]; extra = `<p class="apr">${num(apr, 0)}% APR</p><p>Repaying ${money(amt + fee)} ${nxt ? `leaves ${money(nxt.i.amount - amt - fee)} of your ${fmtDate(nxt.d)} paycheck` : 'comes out of your next paycheck'}. Try first: ${cancelCandidates().length ? 'cancel ' + cancelCandidates().slice(0, 2).map(x => x.s.service).join(' and ') + ', ' : ''}move money out of a Wants category, or ask the biller for a due-date extension.</p>`; }
    if (ctx === 'loan') { const l = get('loan', $('#afloan', m)?.value); if (l && amt) { const a = amortize(l.balance, l.apr, l.payment), b = amortize(Math.max(0, l.balance - amt), l.apr, l.payment); extra = `<p><b>Extra loan payment.</b> Paying ${money(amt)} now saves about ${money(a.interest - b.interest)} in interest and finishes ${Math.max(0, a.months - b.months)} months sooner. Keeping it as buffer instead leaves Safe to Spend at ${money(r.s.sts)}.</p>`; } }
    if (ctx === 'subs') { const cc = cancelCandidates(); extra = cc.length ? `<p><b>Cancelling ${cc.length} unused or duplicate ${cc.length === 1 ? 'subscription' : 'subscriptions'}</b> frees ${money(sum(cc, x => x.monthly))}/month (${money(sum(cc, x => x.monthly) * 12)}/year): ${cc.map(x => esc(x.s.service)).join(', ')}.</p>` : '<p>No unused or duplicate subscriptions found.</p>'; }
    const vt = { green: 'Yes — it fits', yellow: 'Only if you move money', red: 'Not right now' }[r.verdict];
    $('#afout', m).innerHTML = (ctx === 'subs' || ctx === 'advance' ? '' : `<div class="verdict ${r.verdict}"><b>${vt}</b><span>Safe to Spend goes from ${money(r.s.sts)} to ${money(r.newSts)}</span></div>
      ${r.firstNeg ? `<p class="bad">Your balance would go negative on ${fmtDate(r.firstNeg.date)}${r.unpaid.length ? ', leaving ' + r.unpaid.map(u => esc(u.name)).join(', ') + ' unpaid' : ''}.</p>` : `<p class="mut">Lowest projected balance in 60 days: ${money(r.fc.min)}.</p>`}
      ${r.opts.length && r.verdict !== 'green' ? `<p><b>Ways to cover it</b></p><ul>${r.opts.slice(0, 4).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${amt && !ctx ? `<div class="row2"><button class="ghost" data-act="wishit" data-amt="${amt}" data-label="${esc(o.label || 'Purchase')}">Wait 24 hours</button><button class="ghost" data-act="skipit" data-amt="${amt}" data-label="${esc(o.label || 'Purchase')}">I'll skip it</button></div>` : ''}`) + extra;
  };
  m.addEventListener('input', upd); m.addEventListener('change', upd); upd();
  setTimeout(() => $('#afamt', m).focus(), 60);
}

/* module summary cards */
function summaries() {
  const off = cfg().off, out = [], t = today(), add = (r, tt, v, s) => { if (!off.includes(r)) out.push({ r, t: tt, v, s }); };
  const open = all('item').filter(i => !i.checked && !i.hidden); add('shop', 'Shopping lists', open.length + ' items', 'about ' + money(sum(open, i => (i.est || 0) * (i.qty || 1)), { whole: 1 }));
  const wk = weekStartOf(t), meals = all('meal').filter(m => m.date >= wk && m.date <= addDays(wk, 6)); add('meals', 'Meals this week', meals.length + ' planned', money(sum(meals, m => mealCost(m)), { whole: 1 }) + ' est.');
  const v = all('vehicle')[0]; if (v) { const mp = mpgStats(v.id); add('gas', 'Gas', mp.avg ? num(mp.avg) + ' MPG' : '—', money(sum(all('fuel').filter(f => f.date >= monthStart(t)), f => f.total), { whole: 1 }) + ' this month'); }
  add('mileage', 'Mileage', num(sum(all('trip').filter(x => x.date.slice(0, 4) === t.slice(0, 4) && x.purpose !== 'personal'), tripMiles), 0) + ' mi', 'deductible this year');
  const rep = all('repair').filter(r => r.status !== 'Done'); add('repairs', 'Repairs', rep.length + ' open', money(sum(rep, repairCost), { whole: 1 }) + ' estimated');
  add('inventory', 'Home inventory', all('inv').length + ' items', money(sum(all('inv'), i => (i.value || i.price || 0) * (i.qty && i.unit === 'ct' ? 1 : 1)), { whole: 1 }) + ' value');
  const ub = all('ubill').filter(b => b.end >= addDays(t, -35)); add('utilities', 'Utilities', money(sum(ub, b => b.amount), { whole: 1 }), 'last 35 days');
  add('subs', 'Subscriptions', money(sum(activeSubs(), s => subMonthly(s)), { whole: 1 }) + '/mo', activeSubs().length + ' active');
  const ad = all('adv').filter(a => !a.repaid); add('advances', 'Payday advances', money(sum(ad, a => a.amount + (a.fee || 0)), { whole: 1 }), ad.length + ' outstanding');
  add('loans', 'Loans', money(sum(all('loan'), l => l.balance), { whole: 1 }), all('loan').length + ' loans');
  add('review', 'Monthly review', fmtDate(t, { month: 'long' }), 'top changes & progress');
  return out;
}

/* ---------- budget screen ---------- */
VIEWS.budget = () => {
  const tb = tab('budget', 'overview');
  const bar = tabsBar('budget', [['overview', 'Plan'], ['tx', 'Transactions'], ['bills', 'Bills'], ['income', 'Income'], ['accounts', 'Accounts'], ['funds', 'Funds'], ['year', 'Year'], ['cash', 'Cash'], ['pocket', 'My money'], ['tmpl', 'Templates'], ['reports', 'Reports'], ['import', 'Import']], tb);
  return bar + (BUDGET_TABS[tb] || BUDGET_TABS.overview)();
};
let budgetOffset = 0;
const BUDGET_TABS = {
  overview() {
    const base = cfg().budgetMode === 'payperiod' ? addDays(today(), budgetOffset * 14) : addMonths(monthStart(today()), budgetOffset);
    const rg = periodRange(base), [f, t] = rg;
    const irr = cfg().irregular ? irregularBaseline() : null, exp = irr != null ? irr : sum(incomeBetween(f, t), x => x.amt), cats = all('category');
    const assigned = sum(cats, c => catTarget(c, rg)) + sum(all('fund'), fd => cfg().budgetMode === 'payperiod' ? Math.round((fd.monthly || 0) * (diffDays(f, t) + 1) / 30.44) : (fd.monthly || 0));
    const left = exp - assigned;
    const groups = ['Needs', 'Wants', 'Savings', 'Debt'].map(g => {
      const cs = cats.filter(c => c.group === g).sort(by(c => c.name));
      if (!cs.length) return '';
      const items = cs.map(c => ({ label: c.name, val: catSpent(c.id, f, t), max: catTarget(c, rg), act: `data-act="catdetail" data-id="${esc(c.id)}" data-f="${f}" data-t="${t}" role="button" tabindex="0"` }));
      return `<section class="card"><h3>${g} <span class="mut">${money(sum(items, i => i.val), { whole: 1 })} of ${money(sum(items, i => i.max), { whole: 1 })}</span></h3>${meters(items)}</section>`;
    }).join('');
    return `<div class="period"><button class="ghost" data-act="bper" data-d="-1" aria-label="Previous">‹</button><b>${fmtDate(f)} – ${fmtDate(t)}</b><button class="ghost" data-act="bper" data-d="1" aria-label="Next">›</button></div>
    <section class="card stats3">${stat(irr != null ? 'Income (low-month baseline)' : 'Expected income', money(exp, { whole: 1 }))}${stat('Assigned', money(assigned, { whole: 1 }))}${stat('Left to assign', money(left, { whole: 1 }), left === 0 ? 'good' : left < 0 ? 'bad' : 'warn')}</section>
    <p class="mut small">${left > 0 ? 'Give every dollar a job: raise a target or a fund contribution until Left to assign is $0.' : left < 0 ? 'You have assigned more than you expect to earn. Lower some targets.' : 'Every dollar has a job.'}</p>
    <div class="row2"><button class="ghost" data-act="movemoney" data-m="${f.slice(0, 7)}">Move money</button><button class="ghost" data-act="copyfwd" data-m="${f.slice(0, 7)}">Copy last month</button><button class="ghost" data-act="tab" data-r="budget" data-t="tmpl">Templates</button></div>
    ${groups || empty('No categories yet.')}
    ${(() => { const mv = all('move').filter(x => x.month === f.slice(0, 7)); return mv.length ? `<section class="card"><h3>Money moved this month</h3><div class="mini">${mv.map(x => `<button class="mrow" data-act="edit" data-e="move" data-id="${esc(x.id)}"><span>${esc(catName(x.from))} → ${esc(catName(x.to))}<small>${esc(x.note || fmtDate(x.createdAt.slice(0, 10)))}</small></span><b>${money(x.amount)}</b></button>`).join('')}</div></section>` : ''; })()}
    <div class="listfoot">${addBtn('category')}<button class="ghost" data-act="tab" data-r="budget" data-t="rules">Auto-category rules</button></div>`;
  },
  tx() { return listView('tx', 'tx', all('tx'), { filters: [['All', () => true], ['Spending', t => t.kind === 'expense'], ['Income', t => t.kind === 'income' || t.kind === 'refund'], ['Pending', t => t.status !== 'cleared'], ['This month', t => t.date >= monthStart(today())]], addLabel: 'Add transaction', badge: t => t.member && memberName(t.member) ? `<i class="who" style="--c:${esc(get('member', t.member)?.color || '#888')}">${esc(memberName(t.member).slice(0, 1))}</i>` : '' }); },
  bills() {
    const mo = addMonths(monthStart(today()), budgetOffset), first = pd(mo), startW = (first.getDay() - (cfg().weekStart || 0) + 7) % 7, dim = daysInMonth(first);
    const ob = groupBy(obligations(mo, monthEnd(mo), false), o => o.date);
    let cells = ''; for (let i = 0; i < startW; i++) cells += '<i></i>';
    for (let d = 1; d <= dim; d++) { const ds = mo.slice(0, 8) + pad(d), its = ob[ds] || []; cells += `<button class="day${ds === today() ? ' now' : ''}${its.length ? ' has' : ''}" data-act="billday" data-d="${ds}"><span>${d}</span>${its.length ? `<small>${money(sum(its, o => o.amt), { whole: 1 }).replace(/\.00$/, '')}</small>` : ''}</button>`; }
    const wd = [0, 1, 2, 3, 4, 5, 6].map(i => ['S', 'M', 'T', 'W', 'T', 'F', 'S'][(i + (cfg().weekStart || 0)) % 7]);
    return `<div class="period"><button class="ghost" data-act="bper" data-d="-1" aria-label="Previous month">‹</button><b>${fmtDate(mo, { month: 'long', year: 'numeric' })}</b><button class="ghost" data-act="bper" data-d="1" aria-label="Next month">›</button></div>
    <section class="card"><div class="cal">${wd.map(w => `<b>${w}</b>`).join('')}${cells}</div><p class="mut small">Bills, subscriptions, loan payments, unpaid utilities and advance repayments. ${money(sum(Object.values(ob).flat(), o => o.amt), { whole: 1 })} this month.</p></section>
    ${listView('bills', 'bill', all('bill'), { filters: [['All', () => true], ['Mine', b => b.owner === me()], ['Autopay', b => b.autopay]], sorts: [['Due date', r => r.next, 1], ['Amount', r => r.amount, -1], ['Name', r => r.name.toLowerCase(), 1]], badge: b => { const h = (b.hist || []).slice(-1)[0]; return h && h.amount < b.amount && diffDays(h.date, today()) < 120 ? ` <span class="pill bad">up ${pct(b.amount / h.amount - 1)}</span>` : ''; }, trail: b => `<button class="ghost sm" data-act="billpaid" data-id="${esc(b.id)}">Paid</button><button class="ghost sm" data-act="billmore" data-id="${esc(b.id)}" aria-label="More">⋯</button>` })}${billsExtras()}`;
  },
  income() { return `<p class="mut small">Paychecks drive your pay periods, Safe to Spend and the forecast. Tap Record on payday to add the deposit.</p>` + listView('income', 'income', all('income'), { trail: i => `<button class="ghost sm" data-act="splitplan" data-id="${esc(i.id)}">Split</button><button class="ghost sm" data-act="recpay" data-id="${esc(i.id)}" data-d="${today()}">Record</button>` }) + `<label class="tog card"><input type="checkbox" data-ch="irregular"${cfg().irregular ? ' checked' : ''}><span>My income is irregular (gig, tips, commission): plan from my lowest recent month</span></label>`; },
  accounts() {
    const nw = netWorth();
    return `<section class="card stats3">${stat('Spendable', money(spendableBalance(), { whole: 1 }))}${stat('Net worth', money(nw.total, { whole: 1 }))}${stat('Debts', money(nw.debts, { whole: 1 }))}</section>` +
      listView('accounts', 'account', all('account'), { trail: a => `<button class="ghost sm" data-act="reconcile" data-id="${esc(a.id)}">Reconcile</button>`, noColor: 0 }) +
      `<div class="listfoot"><button class="ghost" data-act="add" data-e="tx" data-def='{"kind":"transfer"}'>Transfer between accounts</button></div>`;
  },
  funds() { return `<p class="mut small">Sinking funds save a little each month for big known costs. Repairs can be paid from a fund.</p>` + listView('funds', 'fund', all('fund'), { badge: f => f.goal ? `<span class="pill">${pct((f.balance || 0) / f.goal)}</span>` : '' }); },
  rules() { return `<p class="mut small">Rules auto-categorize imported bank transactions by payee.</p>` + listView('rules', 'rule', all('rule'), {}); },
  reports() {
    const t = today(), months = [5, 4, 3, 2, 1, 0].map(i => addMonths(monthStart(t), -i));
    const spend = months.map(m => sum(all('tx').filter(x => x.kind === 'expense' && x.date >= m && x.date <= monthEnd(m)), x => x.amount) - sum(all('tx').filter(x => x.kind === 'refund' && x.date >= m && x.date <= monthEnd(m)), x => x.amount));
    const inc = months.map(m => sum(all('tx').filter(x => x.kind === 'income' && x.date >= m && x.date <= monthEnd(m)), x => x.amount));
    const rg = [monthStart(t), monthEnd(t)];
    const byCat = all('category').map(c => ({ label: c.name, val: catSpent(c.id, rg[0], rg[1]), max: c.target || 0 })).filter(x => x.val > 0).sort(by(x => x.val, -1));
    const nw = netWorth();
    return `<section class="card">${lineChart('rep1', { labels: months.map(monthLabel), series: [{ name: 'Income', vals: inc.map(v => v / 100) }, { name: 'Spending', vals: spend.map(v => v / 100) }], yfmt: (v, full) => full ? money(v * 100, { whole: 1 }) : '$' + num(v / 1000, 1) + 'k', dots: 1, h: 190, title: 'Income vs spending, last 6 months' })}</section>
    <section class="card"><h3>Spending by category, ${fmtDate(t, { month: 'long' })}</h3>${byCat.length ? meters(byCat) : '<p class="mut">No spending yet this month.</p>'}</section>
    <section class="card"><h3>Net worth</h3><div class="mini">
      <div class="mrow"><span>Accounts</span><b>${money(nw.accounts)}</b></div><div class="mrow"><span>Home inventory, home value and deposits</span><b>${money(nw.inv)}</b></div><div class="mrow"><span>Vehicle values</span><b>${money(nw.cars)}</b></div>
      <div class="mrow"><span>Loan balances</span><b>−${money(nw.debts)}</b></div><div class="mrow tot"><span>Net worth</span><b>${money(nw.total)}</b></div></div></section>`;
  },
  import() { return csvImportView(); }
};
ACT.bper = d => { budgetOffset += +d.d; render(); };
ACT.catdetail = d => {
  const c = get('category', d.id), nm = c.name.toLowerCase();
  const txs = all('tx').filter(t => t.date >= d.f && t.date <= d.t && (t.category === c.id || (parseSplits(t) || []).some(s => s.name === nm))).sort(by(t => t.date, -1));
  openModal(`<h2>${esc(c.name)}</h2><p class="mut">${fmtDate(d.f)} – ${fmtDate(d.t)} · ${money(catSpent(c.id, d.f, d.t))} of ${money(catTarget(c, [d.f, d.t]))}</p>
    <div class="mini">${txs.map(t => `<button class="mrow" data-act="edit" data-e="tx" data-id="${esc(t.id)}"><span>${esc(t.payee || t.kind)}<small>${fmtDate(t.date)}</small></span><b>${money(txSigned(t))}</b></button>`).join('') || '<p class="mut">No transactions.</p>'}</div>
    <div class="actions"><button class="ghost" data-act="edit" data-e="category" data-id="${esc(c.id)}">Edit category</button><span></span><button class="btn" data-act="add" data-e="tx" data-def='${esc(JSON.stringify({ category: c.id }))}'>Add expense</button></div>`);
};
ACT.billday = d => { const its = obligations(d.d, d.d, false); openModal(`<h2>${fmtDate(d.d, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>${its.length ? `<div class="mini">${its.map(o => `<div class="mrow"><span>${esc(o.name)}<small>${o.kind}</small></span><b>${money(o.amt)}</b></div>`).join('')}</div>` : '<p class="mut">Nothing due.</p>'}`); };
ACT.billpaid = async d => {
  const b = get('bill', d.id); if (!b) return;
  const v = await askForm('Mark ' + b.name + ' paid', [F('amount', 'Amount paid', 'money', { req: 1 }), F('date', 'Paid on', 'date', { req: 1 }), F('account', 'From account', 'ref', { ref: 'account' })], { amount: b.amount, date: today(), account: b.account }, { ok: 'Mark paid' });
  if (!v) return;
  postTx('bill', b.id, { kind: 'expense', amount: v.amount, date: v.date, account: v.account, category: b.category, payee: b.name }, b.next);
  save('bill', { id: b.id, next: b.freq === 'once' ? addDays(b.next, 36500) : stepDate(b.next, b.freq, b.next), lastPaid: v.date, ...(b.freq === 'once' ? { deleted: true } : {}) });
  toast(b.name + ' paid; next due ' + fmtDate(stepDate(b.next, b.freq, b.next) || ''));
};
ACT.reconcile = async d => {
  const a = get('account', d.id), cur = acctBalance(a.id);
  const v = await askForm('Reconcile ' + a.name, [F('bank', 'Balance your bank shows', 'money', { req: 1 })], { bank: cur }, { intro: `<p class="mut">The app shows ${money(cur)}. Pending items: ${all('tx').filter(t => t.account === a.id && t.status === 'pending').length}.</p>`, ok: 'Reconcile' });
  if (!v) return;
  all('tx').filter(t => t.account === a.id && t.status === 'pending').forEach(t => save('tx', { id: t.id, status: 'cleared' }, { quiet: true }));
  const diff = v.bank - acctBalance(a.id);
  if (diff !== 0) postTx('reconcile', a.id + ':' + uid(), { kind: diff > 0 ? 'income' : 'expense', amount: Math.abs(diff), date: today(), account: a.id, payee: 'Balance adjustment', memo: 'Reconciliation' });
  save('account', { id: a.id, reconciledAt: today() }); toast(diff ? 'Adjusted by ' + money(diff) : 'Balanced to the cent');
};
function netWorth() {
  const accounts = sum(all('account'), a => acctBalance(a.id)), inv = sum(all('inv'), i => i.value || i.price || 0) + sum(all('asset'), a => a.value || 0), cars = sum(all('vehicle'), v => v.value || 0), debts = sum(all('loan'), l => l.balance || 0) + sum(all('med'), m => Math.max(0, (m.owe || 0) - (m.paid || 0))) + sum(all('bnpl'), b => Math.max(0, b.count - (b.paid || 0)) * (b.each || 0));
  return { accounts, inv, cars, debts, total: accounts + inv + cars - debts };
}

/* ---------- CSV bank import ---------- */
let CSVSTATE = null;
function csvImportView() {
  if (!CSVSTATE) return `<section class="card"><h3>Import bank transactions (CSV)</h3><p class="mut">Download a CSV from your bank's website, then choose it here. You'll match its columns once; the app remembers the layout.</p>
    <label class="btn file">Choose CSV file<input type="file" accept=".csv,text/csv" data-ch="csvfile" hidden></label>
    <details><summary>Or paste CSV text</summary><textarea id="csvpaste" rows="6" class="mono"></textarea><button class="ghost" data-act="csvpaste">Use pasted text</button></details></section>`;
  const { rows, map } = CSVSTATE, head = rows[0], opts = sel => `<option value="">—</option>` + head.map((h, i) => `<option value="${i}"${String(sel) === String(i) ? ' selected' : ''}>${esc(h || 'Column ' + (i + 1))}</option>`).join('');
  const prev = csvPreview();
  return `<section class="card"><h3>Match columns</h3><p class="mut">${rows.length - 1} rows found.</p>
    ${[['date', 'Date'], ['amount', 'Amount (one column)'], ['debit', 'Or: money out'], ['credit', 'Or: money in'], ['payee', 'Payee / description'], ['memo', 'Memo']].map(([k, l]) => `<div class="field"><label>${l}</label><select data-ch="csvmap" data-k="${k}">${opts(map[k])}</select></div>`).join('')}
    <div class="field"><label>In the amount column, spending is</label><select data-ch="csvmap" data-k="sign"><option value="neg"${map.sign !== 'pos' ? ' selected' : ''}>negative (−25.00)</option><option value="pos"${map.sign === 'pos' ? ' selected' : ''}>positive (25.00)</option></select></div>
    <div class="field"><label>Into account</label><select data-ch="csvmap" data-k="account">${all('account').map(a => `<option value="${esc(a.id)}"${a.id === map.account ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div></section>
    <section class="card"><h3>Preview</h3><p class="mut">${prev.add.length} new · ${prev.dup} already in the app (skipped) · ${prev.bad} unreadable</p>
    <div class="mini">${prev.add.slice(0, 8).map(t => `<div class="mrow"><span>${esc(t.payee)}<small>${fmtDate(t.date)} · ${esc(catName(t.category) || 'Uncategorized')}</small></span><b class="${amtCls(txSigned(t))}">${money(txSigned(t))}</b></div>`).join('')}</div>
    <div class="actions"><button class="ghost" data-act="csvcancel">Cancel</button><span></span><button class="btn" data-act="csvgo"${prev.add.length ? '' : ' disabled'}>Import ${prev.add.length}</button></div></section>`;
}
function parseLooseDate(s) {
  s = String(s || '').trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/))) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + pad(m[1]) + '-' + pad(m[2]);
  const d = new Date(s); return isNaN(d) ? null : ymd(d);
}
function applyRules(payee) { const p = String(payee).toLowerCase(); const r = all('rule').find(r => r.contains && p.includes(r.contains.toLowerCase())); return r ? { category: r.category, payee: r.rename || payee } : { category: '', payee }; }
function csvPreview() {
  const { rows, map } = CSVSTATE, out = [], seen = new Set(all('tx').map(t => t.account + t.date + t.amount + t.kind + String(t.payeeRaw || t.payee).toLowerCase()));
  let dup = 0, bad = 0;
  for (const r of rows.slice(1)) {
    const date = parseLooseDate(r[map.date]); let amt;
    if (map.amount !== '' && map.amount != null) { amt = toCents(r[map.amount]); if (map.sign === 'pos') amt = -amt; }
    else amt = toCents(r[map.credit]) - Math.abs(toCents(r[map.debit]));
    if (!date || !amt) { bad++; continue; }
    const raw = String(r[map.payee] ?? '').trim(), ru = applyRules(raw), kind = amt < 0 ? 'expense' : 'income';
    const t = { kind, amount: Math.abs(amt), date, payee: ru.payee || raw, payeeRaw: raw, category: kind === 'expense' ? ru.category : '', memo: String(r[map.memo] ?? ''), account: map.account, status: 'cleared', src: 'csv' };
    const key = t.account + t.date + t.amount + t.kind + raw.toLowerCase();
    if (seen.has(key)) { dup++; continue; } seen.add(key); out.push(t);
  }
  return { add: out, dup, bad };
}
function startCsv(text) {
  const rows = csvParse(text); if (rows.length < 2) { toast('That file has no rows'); return; }
  const sig = rows[0].map(h => h.trim().toLowerCase()).join('|'), saved = cfg().csvMaps?.[sig];
  const find = re => { const i = rows[0].findIndex(h => re.test(h)); return i < 0 ? '' : i; };
  CSVSTATE = { rows, sig, map: saved || { date: find(/date/i), amount: find(/^amount$|amount/i), debit: find(/debit|withdraw|out/i), credit: find(/credit|deposit|in$/i), payee: find(/desc|payee|name|merchant/i), memo: find(/memo|note/i), sign: 'neg', account: all('account')[0]?.id || '' } };
  if (CSVSTATE.map.amount !== '' && (CSVSTATE.map.debit !== '' || CSVSTATE.map.credit !== '')) { CSVSTATE.map.debit = ''; CSVSTATE.map.credit = ''; }
  render();
}
ON.csvfile = async (d, el) => { const f = el.files?.[0]; if (f) startCsv(await readFileText(f)); };
ACT.csvpaste = () => startCsv($('#csvpaste').value);
ON.csvmap = (d, el) => { CSVSTATE.map[d.k] = el.value; render(); };
ACT.csvcancel = () => { CSVSTATE = null; render(); };
ACT.csvgo = () => {
  const p = csvPreview(); makeSnapshot('before CSV import');
  p.add.forEach(t => save('tx', t, { quiet: true }));
  setCfg({ csvMaps: { ...(cfg().csvMaps || {}), [CSVSTATE.sig]: CSVSTATE.map } });
  CSVSTATE = null; TABS.budget = 'tx'; render(); toast(p.add.length + ' transactions imported');
};

/* ---------- monthly review ---------- */
VIEWS.review = () => {
  const t = today(), m0 = monthStart(t), m1 = addMonths(m0, -1), e1 = monthEnd(m1), dayN = pd(t).getDate();
  const cats = all('category').map(c => ({ c, now: catSpent(c.id, m0, t), prev: catSpent(c.id, m1, e1), prevSame: catSpent(c.id, m1, addDays(m1, dayN - 1)) }));
  const over = cats.map(x => ({ ...x, over: x.now - monthTarget(x.c, m0.slice(0, 7)) })).filter(x => x.over > 0).sort(by(x => x.over, -1)).slice(0, 3);
  const changes = cats.map(x => ({ ...x, d: x.now - x.prevSame })).filter(x => x.d !== 0).sort(by(x => Math.abs(x.d), -1)).slice(0, 4);
  const cc = cancelCandidates(), loans = all('loan');
  const paidThis = sum(all('tx').filter(x => x.src === 'loan' && x.date >= m0), x => x.amount);
  return `<section class="card"><h3>Top overspent categories</h3>${over.length ? `<div class="mini">${over.map(x => `<div class="mrow bad"><span>${esc(x.c.name)}<small>${money(x.now)} of ${money(monthTarget(x.c, m0.slice(0, 7)))}</small></span><b>+${money(x.over)}</b></div>`).join('')}</div>` : '<p class="mut">Nothing over budget this month.</p>'}</section>
  <section class="card"><h3>Biggest changes vs the same point last month</h3>${changes.length ? `<div class="mini">${changes.map(x => `<div class="mrow"><span>${esc(x.c.name)}<small>${money(x.prevSame)} → ${money(x.now)}</small></span><b class="${x.d > 0 ? 'neg' : 'pos'}">${x.d > 0 ? '+' : ''}${money(x.d)}</b></div>`).join('')}</div>` : '<p class="mut">Not enough history yet.</p>'}</section>
  <section class="card"><h3>Subscriptions to review</h3>${cc.length ? `<div class="mini">${cc.map(x => `<div class="mrow"><span>${esc(x.s.service)}<small>${esc(x.why)}</small></span><b>${money(x.monthly * 12)}/yr</b></div>`).join('')}</div>` : '<p class="mut">All subscriptions look used.</p>'}</section>
  <section class="card"><h3>Debt payoff</h3>${loans.length ? meters(loans.map(l => ({ label: l.name, val: Math.max(0, (l.principal || l.balance) - l.balance), max: l.principal || l.balance, right: money(l.balance, { whole: 1 }) + ' left' }))) + `<p class="mut small">${money(paidThis)} paid toward loans this month.</p>` : '<p class="mut">No loans tracked.</p>'}</section>
  <section class="card"><h3>Sinking funds</h3>${all('fund').length ? meters(all('fund').map(f => ({ label: f.name, val: f.balance || 0, max: f.goal || f.balance || 1 }))) : '<p class="mut">No funds yet.</p>'}</section>`;
};
