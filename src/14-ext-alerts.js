/* ================= extra alerts ================= */
ALERT_EXT.push((A, t) => {
  for (const b of all('bill')) { const h = (b.hist || []).slice(-1)[0]; if (h && h.amount < b.amount && diffDays(h.date, t) <= 45) A(1, 'billup:' + b.id + h.date, `${b.name} went up ${money(b.amount - h.amount)} (${pct(b.amount / h.amount - 1)}) — try lowering it`, 'budget', 'bills'); }
  for (const c of all('coupon')) if (!c.used && c.expires && diffDays(t, c.expires) <= 3 && diffDays(t, c.expires) >= 0) A(1, 'coupon:' + c.id, `Coupon "${c.desc}" expires ${relDays(c.expires)}`, 'shop', 'wallet');
  for (const r of all('ret')) if (r.status === 'to return' && r.returnBy && diffDays(t, r.returnBy) <= 3) A(2, 'ret:' + r.id, `Return ${r.item} by ${fmtDate(r.returnBy)} (${money(r.amount)})`, 'shop', 'returns');
  for (const ti of all('tire')) for (const [c, s] of tireStatus(ti)) A(c === 'bad' ? 2 : 1, 'tire:' + ti.id + s, `${get('vehicle', ti.vehicle)?.name || 'Car'} tires: ${s}`, 'vehicles', 'tires');
  for (const v of all('vehicle')) if (v.vin && (!v.recallChecked || diffDays(v.recallChecked, t) > 180)) A(1, 'recall:' + v.id + (v.recallChecked || ''), `Check ${v.name} for safety recalls`, 'vehicles');
  for (const h of all('hmaint')) { const d = hmDue(h); if (d.n <= 7) A(d.n < -30 ? 2 : 1, 'hm:' + h.id + (h.lastDone || ''), `Home: ${h.task} ${d.n < 0 ? 'is overdue' : 'is due'}`, 'home'); }
  for (const m of all('med')) if (['submitted', 'processing'].includes(m.claim) && m.service && diffDays(m.service, t) > 30) A(1, 'medclaim:' + m.id + m.claim, `Follow up on the ${m.provider} insurance claim (${diffDays(m.service, t)} days)`, 'loans', 'med');
  for (const d of all('dispute')) if (d.nextDate && !['settled', 'paid', 'removed'].includes(d.status) && diffDays(t, d.nextDate) <= 2) A(2, 'disp:' + d.id + d.nextDate, `${d.creditor}: next step due ${relDays(d.nextDate)}`, 'loans', 'disputes');
  for (const l of all('loan')) if (l.type === 'credit card' && l.limit && l.balance / l.limit > 0.3) A(1, 'util:' + l.id + Math.round(l.balance / l.limit * 10), `${l.name} is at ${pct(l.balance / l.limit)} of its limit — under 30% helps your credit`, 'loans', 'cards');
  for (const a of all('appr')) if (a.status === 'pending' && a.by !== me()) A(2, 'appr:' + a.id, `${M(a.by)} is asking to spend ${money(a.amount)} on ${a.item}`, 'family', 'approvals');
  for (const a of all('appr')) if (a.status !== 'pending' && a.by === me() && a.status !== 'bought' && diffDays(a.updatedAt.slice(0, 10), t) <= 3) A(1, 'apprd:' + a.id + a.status, `${a.item}: ${a.status}${a.reply ? ' — "' + a.reply + '"' : ''}`, 'family', 'approvals');
  for (const b of all('carbook')) { const c = all('carbook').find(x => x.id < b.id && x.vehicle === b.vehicle && x.date === b.date && hhmm(b.from) < hhmm(x.to) && hhmm(x.from) < hhmm(b.to)); if (c && b.date >= t) A(2, 'clash:' + b.id + c.id, `${get('vehicle', b.vehicle)?.name || 'Car'} is double-booked ${fmtDate(b.date)}`, 'vehicles', 'sched'); }
  /* stock-up: a staple or listed product well below its usual price */
  const watched = new Set(all('item').filter(i => i.product).map(i => i.product));
  for (const pid of watched) { const es = all('price').filter(e => e.product === pid); if (es.length < 3) continue; const last = es.sort(by(e => e.date, -1))[0], usual = median(es.map(e => e.price)); if (last.price < usual * 0.85 && diffDays(last.date, t) <= 7) A(1, 'stock:' + pid + last.date, `Stock up: ${prodName(pid)} is ${pct(1 - last.price / usual)} below usual at ${get('store', last.store)?.name || 'a store'}`, 'prices'); }
  const c = cfg(); if (c.allowance) { const a = allowanceWeek(); if (a.spent > c.allowance) A(2, 'allow:' + a.start, `Weekly fun money is over by ${money(a.spent - c.allowance)}`, 'budget'); }
});
