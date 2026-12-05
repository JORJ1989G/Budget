/* ---------- schema: every entity, its fields, and how it lists ---------- */
const F = (k, l, t = 'text', x = {}) => ({ k, l, t, ...x });
const COLORS = ['#0b0b0b', '#2f6fde', '#d6127e', '#0a7a3c', '#a15c00', '#6b46c1'];
const ENT = {
  member: { t: 'Member', p: 'Members', f: [F('name', 'Name', 'text', { req: 1 }), F('color', 'Color', 'sel', { o: COLORS, def: COLORS[1] })], label: r => r.name, sub: () => '' },
  account: {
    t: 'Account', p: 'Accounts', f: [F('name', 'Name', 'text', { req: 1 }), F('type', 'Type', 'sel', { o: ['checking', 'savings', 'credit card', 'cash'], def: 'checking' }),
      F('start', 'Starting balance', 'money', { hint: 'Balance on the day you start tracking. Credit cards: enter what you owe as a negative.' }), F('spendable', 'Counts toward Safe to Spend', 'bool', { def: true })],
    label: r => r.name, sub: r => r.type, amt: r => acctBalance(r.id)
  },
  income: {
    t: 'Income source', p: 'Income', f: [F('name', 'Name', 'text', { req: 1, ph: 'Paycheck' }), F('member', 'Whose', 'member'), F('amount', 'Take-home per paycheck', 'money', { req: 1 }),
      F('freq', 'How often', 'sel', { o: FREQS.slice(1), def: 'biweekly' }), F('next', 'Next pay date', 'date', { req: 1 }), F('account', 'Deposits to', 'ref', { ref: 'account' })],
    label: r => r.name, sub: r => r.freq + ' · next ' + fmtDate(nextPay(r)), amt: r => r.amount
  },
  category: {
    t: 'Category', p: 'Categories', f: [F('name', 'Name', 'text', { req: 1 }), F('group', 'Group', 'sel', { o: ['Needs', 'Wants', 'Savings', 'Debt'], def: 'Needs' }),
      F('target', 'Monthly target', 'money'), F('rollover', 'Roll over leftovers', 'bool')],
    label: r => r.name, sub: r => r.group, amt: r => r.target
  },
  fund: {
    t: 'Sinking fund', p: 'Sinking funds', f: [F('name', 'Name', 'text', { req: 1, ph: 'Car repairs' }), F('goal', 'Goal', 'money'), F('balance', 'Saved so far', 'money'), F('monthly', 'Monthly contribution', 'money'), F('target', 'Target date', 'date')],
    label: r => r.name, sub: r => money(r.balance) + ' of ' + money(r.goal), amt: r => r.balance
  },
  tx: {
    t: 'Transaction', p: 'Transactions', f: [
      F('kind', 'Type', 'sel', { o: ['expense', 'income', 'refund', 'transfer'], def: 'expense' }), F('amount', 'Amount', 'money', { req: 1 }), F('date', 'Date', 'date', { def: today, req: 1 }),
      F('payee', 'Payee', 'text'), F('category', 'Category', 'ref', { ref: 'category', show: r => r.kind !== 'transfer' && r.kind !== 'income' }),
      F('account', 'Account', 'ref', { ref: 'account', remember: 1 }), F('toAccount', 'To account', 'ref', { ref: 'account', show: r => r.kind === 'transfer' }),
      F('member', 'Who', 'member'), F('status', 'Status', 'sel', { o: ['cleared', 'pending', 'planned'], def: 'cleared' }),
      F('splits', 'Split (optional)', 'area', { ph: 'One per line, e.g.\nGroceries: 40.00\nHousehold: 12.50', hint: 'Splits must add up to the amount.' }), F('memo', 'Memo', 'text')],
    label: r => r.payee || catName(r.category) || r.kind, sub: r => fmtDate(r.date) + ' · ' + (r.kind === 'transfer' ? 'Transfer' : catName(r.category) || 'Uncategorized') + (r.status !== 'cleared' ? ' · ' + r.status : ''),
    amt: r => txSigned(r), sort: r => r.date + r.createdAt, dir: -1
  },
  bill: {
    t: 'Bill', p: 'Bills', f: [F('name', 'Name', 'text', { req: 1 }), F('amount', 'Amount', 'money', { req: 1 }), F('next', 'Next due', 'date', { req: 1 }), F('freq', 'Repeats', 'sel', { o: FREQS, def: 'monthly' }),
      F('category', 'Category', 'ref', { ref: 'category' }), F('account', 'Paid from', 'ref', { ref: 'account' }), F('autopay', 'Autopay', 'bool')],
    label: r => r.name, sub: r => 'due ' + fmtDate(r.next) + ' · ' + r.freq + (r.autopay ? ' · autopay' : ''), amt: r => -r.amount, sort: r => r.next
  },
  rule: { t: 'Auto-category rule', p: 'Rules', f: [F('contains', 'Payee contains', 'text', { req: 1, ph: 'SHELL' }), F('category', 'Set category', 'ref', { ref: 'category', req: 1 }), F('rename', 'Rename payee to', 'text')], label: r => '"' + r.contains + '" → ' + catName(r.category), sub: r => r.rename || '' },
  store: { t: 'Store', p: 'Stores', f: [F('name', 'Name', 'text', { req: 1 }), F('kind', 'Type', 'sel', { o: ['Grocery', 'Warehouse', 'Hardware', 'Pharmacy', 'Gas station', 'Other'], def: 'Grocery' }), F('area', 'Area or address', 'text')], label: r => r.name, sub: r => r.kind },
  product: {
    t: 'Product', p: 'Products', f: [F('name', 'Name', 'text', { req: 1, ph: 'Whole milk' }), F('brand', 'Brand', 'text', { ph: 'Store brand' }), F('size', 'Package size', 'num'), F('unit', 'Unit', 'sel', { o: UNIT_LIST, def: 'oz' }),
      F('group', 'Generic group', 'text', { ph: 'milk', hint: 'Products in the same group are compared as alternatives.' }), F('section', 'Store section', 'text', { ph: 'Dairy' }), F('barcode', 'Barcode', 'text')],
    label: r => r.name + (r.brand ? ' · ' + r.brand : ''), sub: r => (r.size ? num(r.size, 2) + ' ' + r.unit : '') + (r.group ? ' · ' + r.group : '')
  },
  price: {
    t: 'Price', p: 'Price entries', f: [F('product', 'Product', 'ref', { ref: 'product', req: 1 }), F('store', 'Store', 'ref', { ref: 'store', req: 1, remember: 1 }), F('price', 'Shelf price', 'money', { req: 1 }), F('date', 'Seen on', 'date', { def: today }),
      F('sale', 'On sale', 'bool'), F('src', 'Source', 'sel', { o: ['manual', 'receipt', 'checkout'], def: 'manual' })],
    label: r => prodName(r.product), sub: r => (get('store', r.store)?.name || '') + ' · ' + fmtDate(r.date) + (r.sale ? ' · sale' : ''), amt: r => r.price, sort: r => r.date, dir: -1
  },
  list: { t: 'Shopping list', p: 'Shopping lists', f: [F('name', 'Name', 'text', { req: 1 }), F('store', 'Store', 'ref', { ref: 'store' }), F('category', 'Budget category', 'ref', { ref: 'category' })], label: r => r.name, sub: r => get('store', r.store)?.name || 'Any store' },
  item: {
    t: 'List item', p: 'List items', f: [F('name', 'Item', 'text', { req: 1 }), F('qty', 'Quantity', 'num', { def: 1 }), F('product', 'Product (for prices)', 'ref', { ref: 'product' }), F('est', 'Price each', 'money'),
      F('section', 'Section', 'text'), F('list', 'List', 'ref', { ref: 'list', req: 1 }), F('recurring', 'Staple: re-add every', 'sel', { o: ['never', 'week', '2 weeks', 'month'], def: 'never' }), F('member', 'Added by', 'member')],
    label: r => r.name, sub: r => (r.qty > 1 ? r.qty + ' × ' : '') + money(r.est), amt: r => -(r.est || 0) * (r.qty || 1)
  },
  recipe: {
    t: 'Recipe', p: 'Recipes', f: [F('name', 'Name', 'text', { req: 1 }), F('servings', 'Servings', 'num', { def: 4 }), F('ingredients', 'Ingredients', 'area', { ph: 'One per line:\n2 lb chicken thighs\n1 cup rice\n3 cloves garlic', rows: 6 }),
      F('steps', 'Steps', 'area', { rows: 5 }), F('tags', 'Tags', 'text', { ph: 'quick, freezer' })],
    label: r => r.name, sub: r => r.servings + ' servings · ' + money(recipeCost(r) / Math.max(1, r.servings || 1)) + '/serving'
  },
  meal: { t: 'Planned meal', p: 'Meal plan', f: [F('date', 'Date', 'date', { req: 1 }), F('slot', 'Meal', 'sel', { o: ['breakfast', 'lunch', 'dinner', 'snack'], def: 'dinner' }), F('recipe', 'Recipe', 'ref', { ref: 'recipe', req: 1 }), F('servings', 'Servings', 'num', { def: 4 })], label: r => get('recipe', r.recipe)?.name || 'Meal', sub: r => fmtDate(r.date) + ' ' + r.slot },
  vehicle: {
    t: 'Vehicle', p: 'Vehicles', f: [F('name', 'Nickname', 'text', { req: 1 }), F('year', 'Year', 'num'), F('make', 'Make', 'text'), F('model', 'Model', 'text'), F('odometer', 'Odometer', 'num'), F('value', 'Estimated value', 'money'),
      F('vin', 'VIN', 'text'), F('plate', 'Plate', 'text'), F('insurer', 'Insurance company', 'text'), F('premium', 'Insurance per year', 'money'), F('insRenew', 'Insurance renews', 'date'), F('regDue', 'Registration due', 'date'), F('photo', 'Photo', 'photo')],
    label: r => r.name, sub: r => [r.year, r.make, r.model].filter(Boolean).join(' ') + ' · ' + num(odo(r.id), 0) + ' mi'
  },
  maint: {
    t: 'Maintenance item', p: 'Maintenance', f: [F('vehicle', 'Vehicle', 'ref', { ref: 'vehicle', req: 1, remember: 1 }), F('task', 'Task', 'text', { req: 1, ph: 'Oil change' }), F('everyMiles', 'Every (miles)', 'num'), F('everyMonths', 'Every (months)', 'num'),
      F('lastMiles', 'Last done at (miles)', 'num'), F('lastDate', 'Last done on', 'date')],
    label: r => r.task, sub: r => maintDueText(r)
  },
  fuel: {
    t: 'Fill-up', p: 'Fuel log', f: [F('vehicle', 'Vehicle', 'ref', { ref: 'vehicle', req: 1, remember: 1 }), F('date', 'Date', 'date', { def: today }), F('odometer', 'Odometer', 'num', { req: 1 }), F('gallons', 'Gallons', 'num'),
      F('ppg', 'Price per gallon', 'num', { step: '0.001' }), F('total', 'Total paid', 'money'), F('station', 'Station', 'text', { remember: 1 }), F('full', 'Filled the tank', 'bool', { def: true }), F('account', 'Paid from', 'ref', { ref: 'account', remember: 1 })],
    label: r => (get('vehicle', r.vehicle)?.name || 'Fill-up') + (r.station ? ' · ' + r.station : ''), sub: r => fmtDate(r.date) + ' · ' + num(r.gallons, 2) + ' gal @ $' + num(r.ppg, 3), amt: r => -r.total, sort: r => r.date + pad(r.odometer), dir: -1
  },
  trip: {
    t: 'Trip', p: 'Trips', f: [F('vehicle', 'Vehicle', 'ref', { ref: 'vehicle', remember: 1 }), F('date', 'Date', 'date', { def: today }), F('purpose', 'Purpose', 'sel', { o: ['business', 'medical', 'charity', 'personal'], def: 'business', remember: 1 }),
      F('startOdo', 'Start odometer', 'num'), F('endOdo', 'End odometer', 'num'), F('miles', 'Miles', 'num', { hint: 'Filled in from the odometer readings if left blank.' }), F('notes', 'Where / why', 'text')],
    label: r => r.notes || r.purpose, sub: r => fmtDate(r.date) + ' · ' + r.purpose, amt: r => tripMiles(r), amtFmt: v => num(v) + ' mi', sort: r => r.date, dir: -1
  },
  repair: {
    t: 'Repair', p: 'Repairs', f: [F('title', 'What needs fixing', 'text', { req: 1 }), F('target', 'For', 'sel', { o: ['Home', 'Vehicle'], def: 'Home' }), F('vehicle', 'Vehicle', 'ref', { ref: 'vehicle', show: r => r.target === 'Vehicle' }),
      F('area', 'Room or area', 'text', { show: r => r.target !== 'Vehicle' }), F('item', 'Inventory item', 'ref', { ref: 'inv' }), F('priority', 'Priority', 'sel', { o: ['Urgent', 'Soon', 'Someday'], def: 'Soon' }),
      F('status', 'Status', 'sel', { o: ['Idea', 'Getting quotes', 'Scheduled', 'Done'], def: 'Idea' }), F('due', 'Do by', 'date'), F('est', 'Estimated cost', 'money'),
      F('quotes', 'Quotes', 'area', { ph: 'One per line: Vendor | amount | note\nAce Plumbing | 340 | can come Friday' }), F('actual', 'Actual cost', 'money', { show: r => r.status === 'Done' }),
      F('fund', 'Pay from sinking fund', 'ref', { ref: 'fund' }), F('account', 'Paid from account', 'ref', { ref: 'account', show: r => r.status === 'Done' }), F('notes', 'Notes', 'area')],
    label: r => r.title, sub: r => r.priority + ' · ' + r.status + (r.due ? ' · by ' + fmtDate(r.due) : ''), amt: r => -(r.status === 'Done' ? r.actual : repairCost(r))
  },
  inv: {
    t: 'Inventory item', p: 'Home inventory', f: [F('name', 'Item', 'text', { req: 1 }), F('room', 'Room', 'text', { req: 1, remember: 1, ph: 'Kitchen, Garage, Pantry…' }), F('category', 'Category', 'text', { ph: 'Appliance' }),
      F('qty', 'Quantity', 'num', { def: 1 }), F('unit', 'Unit', 'sel', { o: UNIT_LIST, def: 'ct' }), F('expires', 'Use by (food)', 'date', { show: r => /pantry|fridge|freezer/i.test(r.room || '') }),
      F('purchased', 'Purchase date', 'date'), F('price', 'Purchase price', 'money'), F('value', 'Current value', 'money'), F('serial', 'Serial number', 'text'), F('warrantyEnd', 'Warranty ends', 'date'), F('photo', 'Photo', 'photo'), F('receipt', 'Receipt photo', 'photo'), F('notes', 'Notes', 'area')],
    label: r => r.name, sub: r => r.room + (r.qty && r.qty !== 1 ? ' · ' + num(r.qty, 2) + ' ' + r.unit : '') + (r.warrantyEnd ? ' · warranty to ' + fmtDate(r.warrantyEnd) : ''), amt: r => r.value || r.price
  },
  uacct: {
    t: 'Utility account', p: 'Utility accounts', f: [F('provider', 'Provider', 'text', { req: 1 }), F('type', 'Utility', 'sel', { o: ['Water', 'Sewer', 'Power', 'Natural gas', 'Trash', 'Internet', 'Phone'], def: 'Power' }),
      F('unit', 'Usage unit', 'sel', { o: ['kWh', 'gal', 'CCF', 'therms', 'GB', 'none'], def: 'kWh' }), F('account', 'Paid from', 'ref', { ref: 'account' }), F('category', 'Category', 'ref', { ref: 'category' })],
    label: r => r.type + ' · ' + r.provider, sub: r => 'usage in ' + r.unit
  },
  ubill: {
    t: 'Utility bill', p: 'Utility bills', f: [F('uacct', 'Utility', 'ref', { ref: 'uacct', req: 1, remember: 1 }), F('start', 'Service from', 'date'), F('end', 'Service to', 'date', { req: 1 }), F('usage', 'Usage', 'num'),
      F('amount', 'Amount', 'money', { req: 1 }), F('due', 'Due date', 'date'), F('paid', 'Paid', 'bool'), F('paidDate', 'Paid on', 'date', { show: r => r.paid })],
    label: r => utilName(r.uacct), sub: r => fmtDate(r.end, { month: 'short', year: 'numeric' }) + (r.usage ? ' · ' + num(r.usage) + ' ' + (get('uacct', r.uacct)?.unit || '') : '') + (r.paid ? ' · paid' : r.due ? ' · due ' + fmtDate(r.due) : ''), amt: r => -r.amount, sort: r => r.end, dir: -1
  },
  sub: {
    t: 'Subscription', p: 'Subscriptions', f: [F('service', 'Service', 'text', { req: 1 }), F('plan', 'Plan', 'text'), F('kind', 'Type', 'sel', { o: ['Video', 'Music', 'Gaming', 'News', 'Software', 'Fitness', 'Shopping', 'Other'], def: 'Video' }),
      F('price', 'Price', 'money', { req: 1 }), F('cycle', 'Billed', 'sel', { o: ['monthly', 'annual', 'quarterly', 'weekly'], def: 'monthly' }), F('renewal', 'Next charge', 'date', { req: 1 }),
      F('status', 'Status', 'sel', { o: ['active', 'trial', 'paused', 'cancelled'], def: 'active' }), F('trialEnd', 'Trial ends', 'date', { show: r => r.status === 'trial' }),
      F('users', 'Who uses it', 'text'), F('account', 'Charged to', 'ref', { ref: 'account' }), F('lastUsed', 'Last used', 'date')],
    label: r => r.service, sub: r => (r.status === 'active' ? 'renews ' + fmtDate(r.renewal) : r.status) + (r.plan ? ' · ' + r.plan : ''), amt: r => -r.price
  },
  adv: {
    t: 'Payday advance', p: 'Payday advances', f: [F('provider', 'Provider', 'text', { req: 1, ph: 'App, employer, or lender' }), F('amount', 'Amount received', 'money', { req: 1 }), F('fee', 'Fee, tip, or interest', 'money'),
      F('taken', 'Date taken', 'date', { def: today }), F('repay', 'Repayment date', 'date', { hint: 'Defaults to your next payday.' }), F('member', 'Who', 'member'), F('account', 'Account', 'ref', { ref: 'account' }), F('repaid', 'Repaid', 'bool')],
    label: r => r.provider, sub: r => money(r.amount) + ' + ' + money(r.fee) + ' fee · ' + (r.repaid ? 'repaid' : 'due ' + fmtDate(r.repay)), amt: r => -(r.amount + (r.fee || 0)), sort: r => r.taken, dir: -1
  },
  loan: {
    t: 'Loan', p: 'Loans', f: [F('name', 'Name', 'text', { req: 1, ph: 'Car loan' }), F('lender', 'Lender', 'text'), F('type', 'Type', 'sel', { o: ['auto', 'mortgage', 'student', 'personal', 'credit card', 'medical', 'other'], def: 'auto' }),
      F('principal', 'Original amount', 'money'), F('balance', 'Current balance', 'money', { req: 1 }), F('apr', 'APR %', 'num', { req: 1, step: '0.01' }), F('payment', 'Monthly payment', 'money', { req: 1 }),
      F('next', 'Next payment due', 'date', { req: 1 }), F('termMonths', 'Term (months)', 'num'), F('extra', 'Planned extra per month', 'money'), F('vehicle', 'Vehicle (auto loans)', 'ref', { ref: 'vehicle', show: r => r.type === 'auto' }),
      F('account', 'Paid from', 'ref', { ref: 'account' })],
    label: r => r.name, sub: r => num(r.apr, 2) + '% APR · ' + money(r.payment) + '/mo · due ' + fmtDate(r.next), amt: r => -r.balance
  }
};
const MODULES = [
  { id: 'dashboard', t: 'Home' }, { id: 'budget', t: 'Budget' }, { id: 'shop', t: 'Shopping' }, { id: 'prices', t: 'Price check' }, { id: 'meals', t: 'Meals' },
  { id: 'vehicles', t: 'Cars' }, { id: 'gas', t: 'Gas' }, { id: 'mileage', t: 'Mileage' }, { id: 'repairs', t: 'Repairs' }, { id: 'inventory', t: 'Home inventory' },
  { id: 'utilities', t: 'Utilities' }, { id: 'subs', t: 'Subscriptions' }, { id: 'advances', t: 'Payday advances' }, { id: 'loans', t: 'Loans' }, { id: 'review', t: 'Monthly review' }, { id: 'settings', t: 'Settings & data' }
];
const DEFAULT_CFG = {
  name: 'Our household', currency: 'USD', buffer: 10000, budgetMode: 'month', payAdjust: 'early', weekStart: 0,
  rates: { business: 0.70, medical: 0.21, charity: 0.14, personal: 0 }, subCap: 6000, cats: {}, off: [], csvMaps: {}
};
const DEFAULT_CATS = [
  ['Rent / mortgage', 'Needs', 145000], ['Groceries', 'Needs', 60000], ['Utilities', 'Needs', 25000], ['Gas & transport', 'Needs', 20000], ['Insurance', 'Needs', 18000], ['Phone & internet', 'Needs', 12000],
  ['Home & car repairs', 'Needs', 10000], ['Medical', 'Needs', 5000], ['Dining out', 'Wants', 15000], ['Streaming & subscriptions', 'Wants', 5000], ['Shopping', 'Wants', 10000], ['Fun', 'Wants', 8000],
  ['Emergency fund', 'Savings', 10000], ['Loan payments', 'Debt', 40000], ['Interest & fees', 'Debt', 0]
];
/* which category each module posts to, by role */
const LEGACY_ENTS = new Set([...Object.keys(ENT), 'cfg']);
const CAT_ROLES = { grocery: 'Groceries', gas: 'Gas & transport', util: 'Utilities', subs: 'Streaming & subscriptions', repair: 'Home & car repairs', debt: 'Loan payments', fees: 'Interest & fees', insurance: 'Insurance' };
