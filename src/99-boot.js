/* ================= boot ================= */
const _dash = VIEWS.dashboard;
VIEWS.dashboard = () => {
  let top = '';
  if (!me() && all('member').length) top += `<section class="card who"><h3>Who's using this phone?</h3><div class="chips">${all('member').map(m => `<button class="chip" data-act="setme" data-id="${esc(m.id)}">${esc(m.name)}</button>`).join('')}<button class="chip add" data-act="add" data-e="member">Someone else</button></div></section>`;
  const nc = Object.keys(META.conflicts).length;
  if (nc) top += `<button class="banner" data-act="nav" data-r="settings" data-tab="conflicts">${nc} sync ${nc === 1 ? 'conflict needs' : 'conflicts need'} a decision</button>`;
  const body = _dash();
  return top + body + (cfg().sample ? `<p class="mut small center">This is a fictional sample household. Delete it from Settings when you're ready to add your own.</p>` : '');
};
(async () => {
  idb = await idbOpen();
  const recs = await idbAll('recs');
  for (const r of recs) if (r && r._e && DB[r._e]) DB[r._e].set(r.id, r);
  const meta = await idbAll('meta');
  for (const k of Object.keys(META)) if (meta[k] !== undefined) META[k] = meta[k];
  if (!META.deviceId) { META.deviceId = uid(); saveMeta('deviceId'); }
  CUR = cfg().currency || 'USD';
  if (prefs().pinHash) LOCKED = true;
  const h = location.hash.slice(1); ROUTE = VIEWS[h] ? h : 'dashboard';
  render();
  restockStaples(); weeklySnapshot();
  setInterval(restockStaples, 3600000);
  initCloud();
})();
