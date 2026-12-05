/* ================= sample household (fictional) ================= */
function loadSample() {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, ri = (a, b) => Math.round(a + rnd() * (b - a)), pick = a => a[Math.floor(rnd() * a.length)];
  const t = today(), q = { quiet: true }, S = (e, d) => save(e, d, q), D = n => addDays(t, n);
  const jordan = S('member', { name: 'Jordan', color: COLORS[1] }), casey = S('member', { name: 'Casey', color: COLORS[2] }); setPref('me', jordan.id);
  const chk = S('account', { name: 'Joint checking', type: 'checking', start: 210000, spendable: true });
  S('account', { name: 'Savings', type: 'savings', start: 240000, spendable: false });
  const cat = {}; DEFAULT_CATS.forEach(([name, group, target]) => cat[name] = S('category', { name, group, target, rollover: name === 'Groceries' }).id);
  S('cfg', { id: 'cfg', ...DEFAULT_CFG, name: 'Sample household', hid: uid(), sample: true, buffer: 15000 });
  /* income + paycheck history */
  let nf = t; while (pd(nf).getDay() !== 5) nf = addDays(nf, 1);
  const semiNext = pd(t).getDate() < 15 ? t.slice(0, 8) + '15' : addMonths(monthStart(t), 1);
  const inc1 = S('income', { name: "Jordan's paycheck", member: jordan.id, amount: 145000, freq: 'biweekly', next: nf, account: chk.id });
  const inc2 = S('income', { name: "Casey's paycheck", member: casey.id, amount: 105000, freq: 'semimonthly', next: semiNext, account: chk.id });
  for (const inc of [inc1, inc2]) {
    const start = inc.freq === 'biweekly' ? addDays(inc.next, -14 * 6) : addMonths(monthStart(t), -3);
    const past = occurrences(start, inc.freq, D(-62), t).map(d => adjustWeekend(d, 'early')).filter(d => d <= t && d < inc.next);
    past.forEach(d => postTx('income', inc.id, { kind: 'income', amount: inc.amount, date: d, account: chk.id, payee: inc.name, member: inc.member }, d));
    if (past.length) S('income', { id: inc.id, lastRecorded: past[past.length - 1] });
  }
  /* bills + history */
  const firstNext = pd(t).getDate() === 1 ? t : addMonths(monthStart(t), 1);
  const bills = [['Rent', 145000, firstNext, cat['Rent / mortgage']], ['Phone', 8500, dayThisOrNext(18), cat['Phone & internet']], ['Internet', 6500, dayThisOrNext(10), cat['Phone & internet']], ['Car insurance', 13200, dayThisOrNext(22), cat['Insurance']]];
  for (const [name, amount, next, category] of bills) {
    const b = S('bill', { name, amount, next, freq: 'monthly', category, account: chk.id, autopay: name !== 'Rent' });
    [1, 2].forEach(k => { const d = addMonths(next, -k); if (d >= D(-62)) postTx('bill', b.id, { kind: 'expense', amount, date: d, account: chk.id, category, payee: name }, d); });
  }
  function dayThisOrNext(day) { const d = t.slice(0, 8) + pad(day); return d > t ? d : addMonths(d, 1); }
  /* funds */
  const fHome = S('fund', { name: 'Home repairs', goal: 100000, balance: 32000, monthly: 10000 });
  S('fund', { name: 'Car repairs', goal: 150000, balance: 61000, monthly: 15000 }); S('fund', { name: 'Holidays', goal: 80000, balance: 20000, monthly: 10000, target: addMonths(t, 10) });
  /* stores, products, prices */
  const st = ['FreshWay Market', 'Budget Basket', 'BigBox Warehouse'].map((n, i) => S('store', { name: n, kind: i === 2 ? 'Warehouse' : 'Grocery', area: ['Main St', 'Oak Ave', 'Route 9'][i] }));
  const hw = S('store', { name: 'HomeFix Hardware', kind: 'Hardware' }); setPref('curStore', st[0].id);
  const P = {}, prod = (key, name, brand, size, unit, group, section, prices) => { const p = S('product', { name, brand, size, unit, group, section }); P[key] = p; prices.forEach((pr, i) => { if (pr) { S('price', { product: p.id, store: st[i].id, price: pr, date: D(-ri(1, 20)), src: 'manual' }); S('price', { product: p.id, store: st[i].id, price: Math.round(pr * (0.94 + rnd() * 0.1)), date: D(-ri(25, 50)), src: 'receipt' }); } }); };
  prod('milk', 'Whole milk', 'Meadow Farms', 128, 'fl oz', 'milk', 'Dairy', [489, 0, 0]); prod('milk2', 'Whole milk', 'Store brand', 128, 'fl oz', 'milk', 'Dairy', [389, 349, 0]);
  prod('milk3', 'Whole milk half gallon', 'Store brand', 64, 'fl oz', 'milk', 'Dairy', [249, 229, 0]);
  prod('eggs', 'Eggs', 'Store brand', 12, 'ct', 'eggs', 'Dairy', [329, 289, 0]); prod('eggs18', 'Eggs 18-pack', 'Sunny Hen', 18, 'ct', 'eggs', 'Dairy', [499, 0, 0]); prod('eggs60', 'Eggs 5 dozen', 'Store brand', 60, 'ct', 'eggs', 'Dairy', [0, 0, 1199]);
  prod('chicken', 'Chicken thighs', 'Store brand', 3, 'lb', 'chicken', 'Meat', [899, 849, 0]); prod('chicken2', 'Chicken thighs family pack', 'Store brand', 6, 'lb', 'chicken', 'Meat', [0, 0, 1499]);
  prod('rice', 'Long grain rice', 'Store brand', 32, 'oz', 'rice', 'Pantry', [279, 249, 0]); prod('rice2', 'Jasmine rice', 'Golden Lotus', 80, 'oz', 'rice', 'Pantry', [0, 0, 1099]);
  prod('pasta', 'Spaghetti', 'Store brand', 16, 'oz', 'pasta', 'Pantry', [129, 99, 0]); prod('sauce', 'Pasta sauce', 'Nonna\'s', 24, 'oz', 'pasta sauce', 'Pantry', [349, 299, 0]);
  prod('beef', 'Ground beef', 'Store brand', 1, 'lb', 'ground beef', 'Meat', [549, 499, 0]); prod('beans', 'Black beans', 'Store brand', 15, 'oz', 'black beans', 'Pantry', [99, 89, 0]);
  prod('tort', 'Flour tortillas', 'Store brand', 10, 'ct', 'tortillas', 'Bakery', [279, 249, 0]); prod('cheese', 'Shredded cheese', 'Store brand', 8, 'oz', 'cheese', 'Dairy', [299, 269, 0]); prod('cheese2', 'Shredded cheese', 'Store brand', 32, 'oz', 'cheese', 'Dairy', [0, 0, 899]);
  prod('onion', 'Yellow onions', '', 3, 'lb', 'onions', 'Produce', [349, 299, 0]); prod('garlic', 'Garlic', '', 3, 'ct', 'garlic', 'Produce', [149, 129, 0]); prod('banana', 'Bananas', '', 2, 'lb', 'bananas', 'Produce', [118, 98, 0]);
  prod('bread', 'Sandwich bread', 'Store brand', 20, 'oz', 'bread', 'Bakery', [229, 199, 0]); prod('coffee', 'Ground coffee', 'Morning Ridge', 12, 'oz', 'coffee', 'Pantry', [899, 0, 0]); prod('coffee2', 'Ground coffee', 'Store brand', 30, 'oz', 'coffee', 'Pantry', [0, 0, 1349]);
  prod('towels', 'Paper towels', 'Store brand', 6, 'ct', 'paper towels', 'Household', [799, 699, 0]); prod('towels2', 'Paper towels', 'Store brand', 12, 'ct', 'paper towels', 'Household', [0, 0, 1899]);
  /* shopping lists */
  const gl = S('list', { name: 'Groceries', store: st[0].id, category: cat.Groceries });
  [['Whole milk', 1, 'milk2'], ['Eggs', 1, 'eggs'], ['Sandwich bread', 1, 'bread'], ['Bananas', 1, 'banana'], ['Ground coffee', 1, 'coffee', 'week']].forEach(([n, qty, k, rec]) => S('item', { list: gl.id, name: n, qty, product: P[k].id, est: latestPrice(P[k].id, st[0].id)?.price || 0, section: P[k].section, member: pick([jordan.id, casey.id]), checked: false, recurring: rec || 'never' }));
  const hl = S('list', { name: 'Hardware', store: hw.id, category: cat['Home & car repairs'] });
  S('item', { list: hl.id, name: 'Furnace filter 16x25', qty: 2, est: 1299, section: 'HVAC', member: jordan.id, recurring: 'never' }); S('item', { list: hl.id, name: 'Faucet cartridge', qty: 1, est: 2499, section: 'Plumbing', member: casey.id, recurring: 'never' });
  setPref('curList', gl.id);
  /* recipes + this week's plan */
  const R = [['Chicken & rice bowls', 4, '2 lb chicken thighs\n2 cup rice\n1 onions\n3 cloves garlic', 'quick'], ['Spaghetti night', 4, '16 oz spaghetti\n24 oz pasta sauce\n1 lb ground beef\n1 onions', 'family'], ['Bean & cheese tacos', 4, '30 oz black beans\n10 ct tortillas\n8 oz cheese\n1 onions', 'meatless'], ['Eggs & toast', 2, '4 ct eggs\n6 oz bread', 'breakfast']].map(([name, servings, ingredients, tags]) => S('recipe', { name, servings, ingredients, steps: 'Prep, cook, enjoy.', tags }));
  const ws = weekStartOf(t);[[1, 'dinner', 0], [2, 'dinner', 1], [3, 'dinner', 2], [4, 'dinner', 0], [5, 'dinner', 1], [6, 'breakfast', 3], [0, 'breakfast', 3]].forEach(([d, slot, r]) => S('meal', { date: addDays(ws, d), slot, recipe: R[r].id, servings: R[r].servings }));
  /* vehicles, fuel, trips, maintenance */
  const civic = S('vehicle', { name: 'Blue Civic', year: 2017, make: 'Honda', model: 'Civic', odometer: 82300, value: 1250000, insurer: 'Harbor Mutual', premium: 98000, insRenew: D(40), regDue: D(24) });
  const van = S('vehicle', { name: 'Family van', year: 2014, make: 'Toyota', model: 'Sienna', odometer: 130600, value: 900000, insurer: 'Harbor Mutual', premium: 86000, insRenew: D(40), regDue: D(150) });
  const stations = ['QuickFuel Main St', 'Corner Gas', 'BigBox Fuel'];
  [[civic, 82300, 10, 34], [van, 130600, 13, 21]].forEach(([v, o, every, mpg]) => { let od = o, d = D(-63); let i = 0; while (d <= t) { const miles = ri(every * 26, every * 34), m = i === 5 && v === civic ? mpg * 0.8 : mpg * (0.95 + rnd() * 0.1), gal = Math.round(miles / m * 1000) / 1000, ppg = [3.199, 3.289, 3.049][i % 3] + ri(-5, 8) / 100; od += miles; if (i) S('fuel', { vehicle: v.id, date: d, odometer: od, gallons: gal, ppg: Math.round(ppg * 1000) / 1000, total: Math.round(gal * ppg * 100), station: stations[i % 3], full: true, account: chk.id }); else S('fuel', { vehicle: v.id, date: d, odometer: od, gallons: 10, ppg: 3.199, total: 3199, station: stations[0], full: true, account: chk.id }); i++; d = addDays(d, every + ri(-2, 2)); } });
  [['business', 'Client site visit', 42], ['business', 'Supplier meeting', 28], ['business', 'Conference', 96], ['medical', 'Dentist', 18], ['charity', 'Food bank volunteering', 24], ['business', 'Training day', 55], ['personal', 'Lake day', 70]].forEach(([purpose, notes, miles], i) => S('trip', { vehicle: civic.id, date: D(-ri(2, 55)), purpose, notes, miles }));
  const co = odo(civic.id), vo = odo(van.id);
  S('maint', { vehicle: civic.id, task: 'Oil change', everyMiles: 5000, everyMonths: 6, lastMiles: co - 4620, lastDate: D(-150) });
  S('maint', { vehicle: civic.id, task: 'Tire rotation', everyMiles: 7500, lastMiles: co - 3100, lastDate: D(-90) });
  S('maint', { vehicle: van.id, task: 'Oil change', everyMiles: 5000, everyMonths: 6, lastMiles: vo - 5400, lastDate: D(-170) });
  S('maint', { vehicle: van.id, task: 'State inspection', everyMonths: 12, lastDate: addMonths(t, -12) > D(-360) ? D(-355) : D(-355) });
  /* repairs */
  const faucet = S('inv', { name: 'Kitchen faucet', room: 'Kitchen', category: 'Fixture', qty: 1, unit: 'ct', purchased: addMonths(t, -20), price: 18900, value: 12000, warrantyEnd: addMonths(t, 4) });
  S('repair', { title: 'Leaky kitchen faucet', target: 'Home', area: 'Kitchen', item: faucet.id, priority: 'Soon', status: 'Getting quotes', est: 30000, quotes: 'Ace Plumbing | 340 | can come Friday\nHandyPro | 275 | next week', fund: fHome.id, due: D(14) });
  S('repair', { title: 'Brakes squeal', target: 'Vehicle', vehicle: van.id, priority: 'Urgent', status: 'Scheduled', est: 45000, quotes: 'Main St Auto | 450 | pads + rotors', due: D(5) });
  S('repair', { title: 'Dryer vent cleaning', target: 'Home', area: 'Laundry', priority: 'Someday', status: 'Idea', est: 12000 });
  S('repair', { title: 'New battery', target: 'Vehicle', vehicle: civic.id, priority: 'Urgent', status: 'Done', est: 18900, actual: 18900, doneDate: D(-20), account: chk.id });
  /* inventory incl. pantry */
  [['55" TV', 'Living room', 'Electronics', 54900, 42000, addMonths(t, -11), D(20), 'TV55-88213'], ['Refrigerator', 'Kitchen', 'Appliance', 129900, 95000, addMonths(t, -30), addMonths(t, 6), 'RF-2219-K'], ['Washer', 'Laundry', 'Appliance', 79900, 50000, addMonths(t, -40), '', 'WM-55102'], ['Laptop', 'Office', 'Electronics', 89900, 60000, addMonths(t, -14), addMonths(t, 10), 'C02XL0AB'], ['Mountain bike', 'Garage', 'Sports', 45000, 30000, addMonths(t, -26), '', '']]
    .forEach(([name, room, category, price, value, purchased, warrantyEnd, serial]) => S('inv', { name, room, category, price, value, purchased, warrantyEnd, serial, qty: 1, unit: 'ct' }));
  [['Long grain rice', 'Pantry', 24, 'oz', D(200)], ['Spaghetti', 'Pantry', 16, 'oz', D(300)], ['Chicken thighs', 'Freezer', 1, 'lb', D(2)], ['Eggs', 'Fridge', 6, 'ct', D(9)], ['Whole milk', 'Fridge', 32, 'fl oz', D(3)], ['Yellow onions', 'Pantry', 1, 'lb', D(12)]]
    .forEach(([name, room, qty, unit, expires]) => S('inv', { name, room, category: 'Food', qty, unit, expires }));
  /* utilities: 13 months */
  const pw = S('uacct', { provider: 'City Electric', type: 'Power', unit: 'kWh', account: chk.id, category: cat.Utilities });
  const wa = S('uacct', { provider: 'City Water', type: 'Water', unit: 'gal', account: chk.id, category: cat.Utilities });
  const se = S('uacct', { provider: 'City Water', type: 'Sewer', unit: 'none', account: chk.id, category: cat.Utilities });
  for (let k = 13; k >= 0; k--) {
    const end = addDays(addMonths(monthStart(t), -k), -3), start = addMonths(end, -1), mo = pd(end).getMonth(), season = [1.35, 1.25, 1, 0.85, 0.9, 1.15, 1.4, 1.45, 1.1, 0.9, 1, 1.25][mo];
    if (end > t) continue;
    const kwh = Math.round(720 * season * (k === 0 ? 1.4 : 0.95 + rnd() * 0.1)), gal = Math.round(4800 * (mo > 4 && mo < 9 ? 1.3 : 1) * (0.92 + rnd() * 0.16));
    const unpaid = k === 0, due = addDays(end, 18);
    S('ubill', { uacct: pw.id, start, end, usage: kwh, amount: Math.round(kwh * 15.5), due, paid: !unpaid, paidDate: unpaid ? '' : addDays(end, 12) });
    S('ubill', { uacct: wa.id, start, end, usage: gal, amount: Math.round(gal * 0.65 + 1200), due, paid: !unpaid, paidDate: unpaid ? '' : addDays(end, 12) });
    S('ubill', { uacct: se.id, start, end, usage: 0, amount: Math.round(gal * 0.5 + 1500), due, paid: !unpaid, paidDate: unpaid ? '' : addDays(end, 12) });
  }
  /* subscriptions */
  [['StreamMax', 'Standard', 'Video', 1549, 6, D(-3)], ['FlixPlus', 'With ads', 'Video', 799, 14, D(-48)], ['ToonVault', 'Monthly', 'Video', 1399, 23, D(-61)], ['TuneBox Family', 'Family', 'Music', 1999, 2, D(-1)], ['CloudKeep 200 GB', '', 'Software', 299, 17, D(-5)], ['FitClub', 'Basic', 'Fitness', 2499, 9, '']]
    .forEach(([service, plan, kind, price, day, lastUsed]) => { const s = S('sub', { service, plan, kind, price, cycle: 'monthly', renewal: dayThisOrNext(day), status: 'active', account: chk.id, lastUsed, uses: lastUsed ? [lastUsed] : [] }); postTx('sub', s.id, { kind: 'expense', amount: price, date: addMonths(dayThisOrNext(day), -1), account: chk.id, category: cat['Streaming & subscriptions'], payee: service }, addMonths(dayThisOrNext(day), -1)); });
  S('sub', { service: 'NewsDaily', plan: 'Digital', kind: 'News', price: 499, cycle: 'monthly', renewal: D(9), status: 'trial', trialEnd: D(2), account: chk.id });
  /* advances */
  S('adv', { provider: 'PayNow app', amount: 10000, fee: 800, taken: D(-40), repay: D(-33), repaid: true, repaidDate: D(-33), member: casey.id, account: chk.id });
  S('adv', { provider: 'PayNow app', amount: 15000, fee: 1000, taken: D(-9), repay: nextPayday(), repaid: false, member: casey.id, account: chk.id });
  /* loans */
  S('loan', { name: 'Civic loan', lender: 'Riverside Credit Union', type: 'auto', principal: 1800000, balance: 912000, apr: 6.9, payment: 35500, next: dayThisOrNext(5), termMonths: 60, vehicle: civic.id, account: chk.id });
  S('loan', { name: 'Credit card', lender: 'Card issuer', type: 'credit card', principal: 400000, balance: 342000, apr: 24.99, payment: 12000, next: dayThisOrNext(25), account: chk.id });
  S('loan', { name: 'Student loan', lender: 'Loan servicer', type: 'student', principal: 2600000, balance: 1450000, apr: 5.5, payment: 16500, next: dayThisOrNext(15), termMonths: 120, account: chk.id });
  /* loan payment history */
  for (const l of all('loan')) [1, 2].forEach(k => { const d = addMonths(l.next, -k); if (d < t) { const it = Math.round(l.balance * l.apr / 1200); postTx('loan', l.id, { kind: 'expense', amount: l.payment, date: d, account: chk.id, category: cat['Loan payments'], payee: l.name, interest: it, splits: `Interest & fees: ${(it / 100).toFixed(2)}\nLoan payments: ${((l.payment - it) / 100).toFixed(2)}` }, d); } });
  /* monthly transfer to savings */
  [0, 1].forEach(k => { const d = addMonths(monthStart(t), -k); S('tx', { kind: 'transfer', amount: 35000, date: d, account: chk.id, toAccount: all('account').find(a => a.type === 'savings').id, payee: 'Savings transfer', status: 'cleared' }); });
  /* everyday spending, last 60 days */
  for (let i = 60; i >= 1; i--) {
    const d = D(-i);
    if (i % 4 === 0) S('tx', { kind: 'expense', amount: ri(5200, 13800), date: d, account: chk.id, category: cat.Groceries, payee: pick(st).name, member: pick([jordan.id, casey.id]), status: 'cleared', src: 'shop' });
    if (rnd() < 0.3) S('tx', { kind: 'expense', amount: ri(1400, 4800), date: d, account: chk.id, category: cat['Dining out'], payee: pick(['Taco Spot', 'Pho House', 'Pizza Corner', 'Bean Bar Coffee']), member: pick([jordan.id, casey.id]), status: 'cleared' });
    if (rnd() < 0.1) S('tx', { kind: 'expense', amount: ri(1800, 7500), date: d, account: chk.id, category: cat.Shopping, payee: pick(['Home goods store', 'Online order', 'Pharmacy']), member: pick([jordan.id, casey.id]), status: 'cleared' });
    if (rnd() < 0.08) S('tx', { kind: 'expense', amount: ri(1200, 4000), date: d, account: chk.id, category: cat.Fun, payee: pick(['Movie night', 'Mini golf', 'Bowling']), member: pick([jordan.id, casey.id]), status: 'cleared' });
  }
  S('tx', { kind: 'expense', amount: 6420, date: D(-1), account: chk.id, category: cat.Groceries, payee: 'FreshWay Market', member: casey.id, status: 'pending' });
  S('rule', { contains: 'QUICKFUEL', category: cat['Gas & transport'], rename: 'QuickFuel' }); S('rule', { contains: 'FRESHWAY', category: cat.Groceries, rename: 'FreshWay Market' });
  /* set the starting balance so checking lands at a realistic $1,100 today */
  loadSampleExtras();
  const now = acctBalance(chk.id); S('account', { id: chk.id, start: chk.start + (110000 - now) });
  queueRender(); toast('Sample household loaded');
}
/* sample records for the newer features */
function loadSampleExtras() {
  const t = today(), q = { quiet: true }, S = (e, d) => save(e, d, q), D = n => addDays(t, n);
  const [jordan, casey] = all('member'), civic = all('vehicle')[0], van = all('vehicle')[1], chk = all('account').find(a => a.type === 'checking'), st = all('store');
  if (!jordan || !civic) return;
  setCfg({ allowance: 7500, allowanceDay: '1', approvalOver: 25000, householdSize: 2, officePct: 8 });
  S('member', { id: jordan.id, pocket: 10000 }); S('member', { id: casey.id, pocket: 10000 });
  const txs = all('tx').filter(x => x.kind === 'expense' && !x.src).slice(0, 6); txs.forEach((x, i) => S('tx', { id: x.id, share: i % 2 ? '50/50' : 'by income' }));
  S('tire', { vehicle: civic.id, name: 'All-seasons', installed: addMonths(t, -30), installedMiles: 61000, tread: 4, dotYear: +t.slice(0, 4) - 3, treadChecked: D(-20) });
  S('tire', { vehicle: van.id, name: 'All-terrain', installed: addMonths(t, -10), installedMiles: 124000, tread: 8, dotYear: +t.slice(0, 4) - 1 });
  S('coupon', { desc: '$2 off ground coffee', store: st[0]?.id, product: all('product').find(p => p.group === 'coffee')?.id, value: 200, expires: D(2) });
  S('loyal', { store: 'FreshWay Rewards', number: '6012345678901', member: jordan.id });
  S('wish', { item: 'Air fryer', price: 8999, store: 'Online', note: 'saw it on sale', status: 'waiting' });
  S('ret', { item: 'Rain jacket', store: 'Outdoor shop', amount: 6499, purchased: D(-20), returnBy: D(10), status: 'to return', account: chk.id });
  S('skip', { item: 'Concert tickets', amount: 12000, date: D(-12) });
  S('annual', { name: 'Holiday gifts', amount: 60000, month: 12, category: all('category').find(c => c.name === 'Fun')?.id });
  S('annual', { name: 'Amazon-style membership', amount: 13900, month: 3 });
  S('cashenv', { name: 'Farmers market cash', category: all('category').find(c => c.name === 'Groceries')?.id, budget: 8000, balance: 3500 });
  S('pro', { name: 'Ace Plumbing', trade: 'Plumber', phone: '555-0142', rating: 4 }); S('pro', { name: 'Main St Auto', trade: 'Mechanic', phone: '555-0199', rating: 5 });
  HM_PRESET.slice(0, 8).forEach(([task, month, everyMonths], i) => S('hmaint', { task, month, everyMonths, lastDone: i % 3 ? addMonths(t, -everyMonths + 1) : '' }));
  S('asset', { name: 'Apartment deposit', kind: 'Rental deposit', value: 150000, paidDate: addMonths(t, -14), landlord: 'Oak Ridge Apartments' });
  CHECK_PRESETS['Renter move-in'].forEach((title, i) => S('check', { list: 'Renter move-in', title, done: i < 5 }));
  S('med', { provider: 'Urgent care clinic', service: D(-45), billed: 42000, insPaid: 27000, owe: 15000, claim: 'processing', plan: 5000, next: D(12), paid: 5000 });
  S('bnpl', { merchant: 'Kids\' bikes', provider: 'Pay-in-4', total: 32000, count: 4, paid: 2, each: 8000, next: D(6), freq: 'biweekly', account: chk.id, category: all('category').find(c => c.name === 'Shopping')?.id });
  S('chal', { name: '52-week challenge', type: '52-week', start: addMonths(t, -2), step: 100, done: [1, 2, 3, 4, 5, 6, 7, 8], fund: all('fund').find(f => f.name === 'Holidays')?.id });
  S('commute', { member: jordan.id, vehicle: civic.id, miles: 14, days: 5, parking: 600 });
  S('carbook', { vehicle: van.id, member: casey.id, date: D(1), from: '08:00', to: '12:00', note: 'Soccer practice' }); S('carbook', { vehicle: civic.id, member: jordan.id, date: D(1), from: '07:30', to: '18:00', note: 'Work' });
  const kid = S('kid', { name: 'Riley', allowance: 500, match: 10, goal: 'a video game', goalAmt: 6000 });
  S('chore', { kid: kid.id, name: 'Empty dishwasher', value: 100 }); S('chore', { kid: kid.id, name: 'Walk the dog', value: 150 });
  [[1500, 'gift', 'Birthday money'], [500, 'allowance', 'Weekly allowance'], [500, 'allowance', 'Weekly allowance'], [800, 'spent', 'Trading cards']].forEach(([amount, kind, note], i) => S('kidtx', { kid: kid.id, kind, amount, note, date: D(-20 + i * 6) }));
  const water = all('uacct').find(a => a.type === 'Water'), lastW = all('ubill').filter(b => b.uacct === water?.id).sort(by(b => b.end)).pop();
  if (water && lastW) { S('meter', { uacct: water.id, date: lastW.end, reading: 48210 }); S('meter', { uacct: water.id, date: t, reading: 48210 + Math.round(diffDays(lastW.end, t) * 260) }); }
  S('appr', { item: 'New phone', amount: 59900, by: casey.id, status: 'pending' });
}
