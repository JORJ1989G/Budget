/* =====================================================================
   WORKBOOK IMPORT / EXPORT (.xlsx) — no external library
   One sheet per kind of record. Row 1 = column names (the field labels).
   ===================================================================== */
const WB_ENTS = ['member', 'account', 'income', 'category', 'fund', 'tx', 'bill', 'rule', 'store', 'product', 'price', 'list', 'item', 'coupon', 'loyal', 'wish', 'ret', 'skip', 'receipt', 'recipe', 'meal', 'lunch', 'waste', 'vehicle', 'maint', 'fuel', 'trip', 'tire', 'commute', 'carbook', 'repair', 'pro', 'hmaint', 'check', 'asset', 'inv', 'doc', 'uacct', 'ubill', 'meter', 'sub', 'adv', 'loan', 'med', 'bnpl', 'dispute', 'annual', 'cashenv', 'chal', 'kid', 'chore', 'kidtx'];
const WB_AUTOCREATE = { category: n => ({ name: n, group: 'Needs', target: 0 }), account: n => ({ name: n, type: /sav/i.test(n) ? 'savings' : /card|visa|master|amex/i.test(n) ? 'credit card' : /cash/i.test(n) ? 'cash' : 'checking', start: 0, spendable: !/sav/i.test(n) }), store: n => ({ name: n, kind: 'Grocery' }), list: n => ({ name: n }), product: n => ({ name: n, unit: 'ct' }), vehicle: n => ({ name: n }), recipe: n => ({ name: n, servings: 4 }), fund: n => ({ name: n, goal: 0, balance: 0, monthly: 0 }), kid: n => ({ name: n }), pro: n => ({ name: n }) };
const wbFields = e => ENT[e].f.filter(f => f.t !== 'photo');
const sheetName = e => ENT[e].p.slice(0, 31);
const nameOf = (e, r) => r.name ?? r.title ?? r.service ?? r.provider ?? r.task ?? r.item ?? r.desc ?? r.merchant ?? r.creditor ?? r.store ?? ENT[e].label(r);

/* ---- tiny zip reader/writer ---- */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
async function unzip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf); let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('This isn\'t an .xlsx workbook (it may be an older .xls file — save it as .xlsx).');
  const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const files = {};
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)); files[name] = { method, csize, off }; p += 46 + nl + xl + cl;
  }
  const read = async name => {
    const f = files[name] || files[Object.keys(files).find(k => k.toLowerCase() === name.toLowerCase())]; if (!f) return null;
    const lnl = dv.getUint16(f.off + 26, true), lxl = dv.getUint16(f.off + 28, true), data = u8.subarray(f.off + 30 + lnl + lxl, f.off + 30 + lnl + lxl + f.csize);
    if (f.method === 0) return new TextDecoder().decode(data);
    if (f.method !== 8) throw new Error('Unsupported compression in workbook');
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old to read workbooks. Update it, or export each sheet as CSV.');
    const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new TextDecoder().decode(await new Response(ds).arrayBuffer());
  };
  return { read, names: Object.keys(files) };
}
function zipStore(entries) { /* entries: [{name, text}] -> Uint8Array (stored, no compression) */
  const enc = new TextEncoder(), parts = [], cent = []; let off = 0;
  for (const e of entries) {
    const name = enc.encode(e.name), data = enc.encode(e.text), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    cent.push(new Uint8Array(ch.buffer), name); off += 30 + name.length + data.length;
  }
  const csize = cent.reduce((a, x) => a + x.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
  const all = [...parts, ...cent, new Uint8Array(end.buffer)], out = new Uint8Array(all.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of all) { out.set(x, i); i += x.length; }
  return out;
}

/* ---- xlsx -> { sheetName: [[cell, ...], ...] } ---- */
const xmlDoc = s => new DOMParser().parseFromString(s, 'application/xml');
const tags = (node, name) => [...node.getElementsByTagNameNS('*', name)];
const colIdx = ref => { const m = String(ref).match(/^([A-Z]+)/i); if (!m) return -1; let n = 0; for (const ch of m[1].toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
function serialToYmd(v, d1904) { const ms = Math.round((Number(v) + (d1904 ? 1462 : 0)) * 864e5) + Date.UTC(1899, 11, 30); const d = new Date(ms); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
async function readXlsx(buf) {
  const z = await unzip(buf), wbx = await z.read('xl/workbook.xml'); if (!wbx) throw new Error('No workbook inside this file.');
  const wb = xmlDoc(wbx), rels = xmlDoc(await z.read('xl/_rels/workbook.xml.rels') || '<r/>'), relMap = {};
  tags(rels, 'Relationship').forEach(r => relMap[r.getAttribute('Id')] = r.getAttribute('Target'));
  const d1904 = tags(wb, 'workbookPr').some(n => /^(1|true)$/i.test(n.getAttribute('date1904') || ''));
  const ssx = await z.read('xl/sharedStrings.xml'), ss = ssx ? tags(xmlDoc(ssx), 'si').map(si => tags(si, 't').map(t => t.textContent).join('')) : [];
  const stx = await z.read('xl/styles.xml'), dateStyle = [];
  if (stx) {
    const st = xmlDoc(stx), custom = {};
    tags(st, 'numFmt').forEach(n => custom[n.getAttribute('numFmtId')] = n.getAttribute('formatCode') || '');
    const xfs = tags(st, 'cellXfs')[0]; if (xfs) [...xfs.children].forEach((x, i) => { const id = +x.getAttribute('numFmtId'); const code = (custom[id] || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''); dateStyle[i] = DATE_IDS.has(id) || (!!custom[id] && /[dy]/i.test(code) && !/^[#0.,\s$%]+$/.test(code)); });
  }
  const out = {};
  for (const s of tags(wb, 'sheet')) {
    const rid = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id');
    let target = relMap[rid] || ''; if (!target) continue; target = target.replace(/^\//, ''); if (!target.startsWith('xl/')) target = 'xl/' + target;
    const sx = await z.read(target); if (!sx) continue;
    const rows = [];
    for (const row of tags(xmlDoc(sx), 'row')) {
      const ri = (+row.getAttribute('r') || rows.length + 1) - 1, arr = [];
      tags(row, 'c').forEach((c, k) => {
        const ci = c.getAttribute('r') ? colIdx(c.getAttribute('r')) : k, t = c.getAttribute('t'), vEl = tags(c, 'v')[0], v = vEl ? vEl.textContent : null; let val = null;
        if (t === 's') val = ss[+v] ?? ''; else if (t === 'inlineStr') val = tags(c, 't').map(x => x.textContent).join(''); else if (t === 'str') val = v ?? ''; else if (t === 'b') val = v === '1'; else if (t === 'e') val = null;
        else if (v != null && v !== '') { const n = Number(v); val = dateStyle[+c.getAttribute('s') || 0] && isFinite(n) ? serialToYmd(n, d1904) : n; }
        arr[ci] = val;
      });
      rows[ri] = arr;
    }
    out[s.getAttribute('name')] = Array.from(rows, r => r || []);
  }
  return out;
}

/* ---- turning sheets into records ---- */
function wbEntityForSheet(name) { const n = name.trim().toLowerCase(); return WB_ENTS.find(e => sheetName(e).toLowerCase() === n || ENT[e].p.toLowerCase() === n || ENT[e].t.toLowerCase() === n || e === n) || null; }
const isBlank = v => v == null || (typeof v === 'string' && !v.trim());
function wbConvert(f, v, ctx) {
  if (isBlank(v)) return { skip: true };
  const s = typeof v === 'string' ? v.trim() : v;
  switch (f.t) {
    case 'money': { const c = typeof s === 'number' ? Math.round(s * 100) : toCents(s); return isFinite(c) ? { v: c } : { err: 'isn\'t an amount' }; }
    case 'num': { const n = typeof s === 'number' ? s : Number(String(s).replace(/[,$%]/g, '')); return isFinite(n) ? { v: n } : { err: 'isn\'t a number' }; }
    case 'date': { if (typeof s === 'number') return s > 20000 && s < 80000 ? { v: serialToYmd(s, false) } : { err: 'isn\'t a date' }; const d = parseLooseDate(s); return d ? { v: d } : { err: 'isn\'t a date (use YYYY-MM-DD)' }; }
    case 'bool': return { v: typeof s === 'boolean' ? s : /^(y|yes|true|1|x|✓|on)$/i.test(String(s)) };
    case 'sel': { const o = f.o.find(o => String(o).toLowerCase() === String(s).toLowerCase()); return o != null ? { v: o } : { err: `should be one of: ${f.o.join(', ')}` }; }
    case 'member': return { v: ctx.member(String(s)) };
    case 'ref': { const id = ctx.ref(f.ref, String(s)); return id ? { v: id } : { err: `"${s}" doesn't match any ${ENT[f.ref].t.toLowerCase()}` }; }
    default: return { v: String(s) };
  }
}
function wbPlan(sheets) {
  const created = {}, plan = [], unknownSheets = [], lookup = {};
  const keyOf = s => String(s).trim().toLowerCase();
  const getL = e => lookup[e] = lookup[e] || (() => { const m = new Map(); for (const r of all(e)) { [nameOf(e, r), ENT[e].label(r), e === 'uacct' ? r.type : null, e === 'uacct' ? r.provider : null].filter(Boolean).forEach(x => { if (!m.has(keyOf(x))) m.set(keyOf(x), r.id); }); } return m; })();
  const findRef = (e, txt) => {
    const k = keyOf(txt); if (!k) return '';
    const L = getL(e);
    if (L.has(k)) return L.get(k);
    if (WB_AUTOCREATE[e]) { const id = uid(); L.set(k, id); (created[e] = created[e] || []).push({ id, ...WB_AUTOCREATE[e](String(txt).trim()) }); return id; }
    return '';
  };
  const ctx = { ref: findRef, member: txt => { const k = keyOf(txt), L = getL('member'); if (L.has(k)) return L.get(k); const id = uid(); L.set(k, id); (created.member = created.member || []).push({ id, name: String(txt).trim(), color: COLORS[(all('member').length + (created.member || []).length + 1) % COLORS.length] }); return id; } };
  /* referenced sheets first, so later sheets can point at rows added earlier in the same workbook */
  const order = Object.keys(sheets).map(n => ({ n, e: wbEntityForSheet(n) })).sort(by(x => x.e ? WB_ENTS.indexOf(x.e) : 999));
  for (const { n, e } of order) {
    const rows = sheets[n]; if (!e) { if (rows.some(r => r && r.some(c => !isBlank(c))) && !/start here|read me|readme|lists|options/i.test(n)) unknownSheets.push(n); continue; }
    const head = (rows[0] || []).map(h => String(h ?? '').trim().replace(/\s*\*$/, '').toLowerCase()), fields = wbFields(e);
    const cols = head.map(h => h === 'id' ? 'ID' : fields.find(f => f.l.toLowerCase() === h || f.k.toLowerCase() === h) || null);
    const ignored = head.filter((h, i) => h && !cols[i]);
    const res = { sheet: n, e, add: [], upd: [], skipped: 0, errors: [], ignored };
    const seenTx = e === 'tx' ? new Set(all('tx').map(t => t.date + '|' + t.amount + '|' + (t.payee || '').toLowerCase() + '|' + t.kind)) : null;
    rows.slice(1).forEach((r, i) => {
      if (!r || r.every(isBlank)) return;
      const rowNo = i + 2, idCell = cols.indexOf('ID') >= 0 ? r[cols.indexOf('ID')] : null;
      if (idCell && /^example$/i.test(String(idCell).trim())) return;
      const id = idCell && String(idCell).trim().length <= 64 ? String(idCell).trim() : '';
      const exist = id ? get(e, id) : null, rec = exist ? {} : { ...defaultsFor(e, fields) }, errs = [];
      cols.forEach((f, ci) => { if (!f || f === 'ID') return; const c = wbConvert(f, r[ci], ctx); if (c.skip) return; if (c.err) errs.push(`${f.l} ${c.err}`); else rec[f.k] = c.v; });
      if (!exist) fields.filter(f => f.req && isBlank(rec[f.k]) && rec[f.k] !== 0).forEach(f => errs.push(`${f.l} is required`));
      if (errs.length) { res.errors.push(`Row ${rowNo}: ${errs.join('; ')}`); return; }
      if (ENT[e].prep) Object.assign(rec, ENT[e].prep({ ...(exist || {}), ...rec }, exist || {}) || {});
      if (seenTx && !exist) { const k = rec.date + '|' + rec.amount + '|' + (rec.payee || '').toLowerCase() + '|' + rec.kind; if (seenTx.has(k)) { res.skipped++; return; } seenTx.add(k); }
      if (exist) res.upd.push({ id, ...rec }); else res.add.push({ ...(id ? { id } : {}), ...rec });
      if (!exist) { const nm = nameOf(e, { ...rec }); const add = res.add[res.add.length - 1]; add.id = add.id || uid(); const L = getL(e); if (nm && typeof nm === 'string') { const k = keyOf(nm), prior = L.get(k), auto = prior && (created[e] || []).find(x => x.id === prior); if (auto) { created[e] = created[e].filter(x => x !== auto); add.id = prior; } else if (!prior) L.set(k, add.id); } }
    });
    plan.push(res);
  }
  return { plan, created, unknownSheets };
}
async function importWorkbook(file) {
  let sheets;
  try { sheets = await readXlsx(await file.arrayBuffer()); } catch (e) { toast(e.message || 'Could not read that workbook'); return; }
  const { plan, created, unknownSheets } = wbPlan(sheets), used = plan.filter(p => p.add.length || p.upd.length || p.errors.length || p.skipped);
  const newRefs = Object.entries(created).filter(([, xs]) => xs.length);
  const total = sum(plan, p => p.add.length + p.upd.length);
  const m = openModal(`<h2>Import workbook</h2><p class="mut small">${esc(file.name)} · ${Object.keys(sheets).length} sheets read</p>
    ${used.length ? `<div class="scroll"><table class="cmp"><thead><tr><th>Sheet</th><th>New</th><th>Updated</th><th>Skipped</th><th>Problems</th></tr></thead><tbody>${used.map(p => `<tr><td>${esc(p.sheet)}</td><td class="r">${p.add.length}</td><td class="r">${p.upd.length}</td><td class="r">${p.skipped}</td><td class="r${p.errors.length ? ' bad' : ''}">${p.errors.length}</td></tr>`).join('')}</tbody></table></div>` : '<p>No rows to import. Fill in rows under the column names on each sheet.</p>'}
    ${newRefs.length ? `<p class="small">Will also add: ${newRefs.map(([e, xs]) => `${xs.length} ${esc((xs.length === 1 ? ENT[e].t : ENT[e].p).toLowerCase())} (${esc(xs.slice(0, 4).map(x => x.name).join(', '))}${xs.length > 4 ? '…' : ''})`).join('; ')}. Check them afterwards.</p>` : ''}
    ${plan.some(p => p.errors.length) ? `<details open><summary>Rows that will be skipped</summary><ul class="small">${plan.flatMap(p => p.errors.slice(0, 6).map(x => `<li>${esc(p.sheet)} — ${esc(x)}</li>`)).slice(0, 25).join('')}</ul></details>` : ''}
    ${plan.some(p => p.ignored.length) ? `<p class="mut small">Columns not recognized (ignored): ${esc([...new Set(plan.flatMap(p => p.ignored))].slice(0, 12).join(', '))}</p>` : ''}
    ${unknownSheets.length ? `<p class="mut small">Sheets not recognized (ignored): ${esc(unknownSheets.join(', '))}</p>` : ''}
    <p class="mut small">Rows marked EXAMPLE and transactions already in the app are skipped. A snapshot is saved first, so you can undo from Settings → Data & sync.</p>
    <div class="actions sticky"><button class="ghost" data-act="close">Cancel</button><span></span><button class="btn" id="wbgo"${total ? '' : ' disabled'}>Import ${total} ${total === 1 ? 'record' : 'records'}</button></div>`);
  $('#wbgo', m).onclick = () => {
    if (!get('cfg', 'cfg')) {
      save('cfg', { id: 'cfg', ...DEFAULT_CFG, hid: uid() }, { quiet: true });
      const names = new Set([...(created.category || []), ...(plan.find(p => p.e === 'category')?.add || [])].map(c => String(c.name).toLowerCase()));
      if (!all('category').length) DEFAULT_CATS.forEach(([name, group, target]) => { if (!names.has(name.toLowerCase())) save('category', { name, group, target, rollover: false }, { quiet: true }); });
    }
    makeSnapshot('before workbook import');
    for (const [e, xs] of Object.entries(created)) for (const x of xs) save(e, x, { quiet: true });
    for (const p of plan) { for (const r of p.add) save(p.e, r, { quiet: true }); for (const r of p.upd) save(p.e, r, { quiet: true }); }
    if (!me() && all('member').length === 1) setPref('me', all('member')[0].id);
    m._done = true; closeModal(); render(); toast(total + ' records imported');
  };
}
ON.wbfile = async (d, el) => { const f = el.files?.[0]; el.value = ''; if (f) importWorkbook(f); };

/* ---- records -> .xlsx ---- */
const xesc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
const colName = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
function sheetXml(rows, widths) {
  const cell = (v, ri, ci, style) => { const ref = colName(ci) + (ri + 1); if (v == null || v === '') return ''; if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${style ? ` s="${style}"` : ''}><v>${v}</v></c>`; return `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${xesc(v)}</t></is></c>`; };
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => cell(v, ri, ci, ri === 0 ? 1 : (typeof v === 'number' && r._money && r._money[ci] ? 2 : 0))).join('')}</row>`).join('')}</sheetData></worksheet>`;
}
function buildXlsx(sheets) { /* sheets: [{name, rows, widths}] */
  const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const wb = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xesc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  const wbr = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFB8F5D0"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return zipStore([{ name: '[Content_Types].xml', text: ct }, { name: '_rels/.rels', text: rels }, { name: 'xl/workbook.xml', text: wb }, { name: 'xl/_rels/workbook.xml.rels', text: wbr }, { name: 'xl/styles.xml', text: styles }, ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, text: sheetXml(s.rows, s.widths) }))]);
}
function wbCell(f, v) {
  if (v == null || v === '') return '';
  if (f.t === 'money') return Math.round(v) / 100;
  if (f.t === 'num') return typeof v === 'number' ? v : '';
  if (f.t === 'bool') return v ? 'yes' : 'no';
  if (f.t === 'ref') { const r = get(f.ref, v); return r ? nameOf(f.ref, r) : ''; }
  if (f.t === 'member') return memberName(v);
  return String(v);
}
ACT.wbexport = async () => {
  const sheets = [{ name: 'Start here', rows: [['0h $hit data export'], ['Exported ' + fmtDateY(today()) + ' from ' + cfg().name], [''], ['Edit any sheet and import this file again. Keep the ID column to update a record; leave ID blank to add a new one.'], ['Amounts are in dollars. Dates are YYYY-MM-DD. Yes/no columns take yes or no.']], widths: [110] }];
  for (const e of WB_ENTS) {
    const fs = wbFields(e), rs = all(e); if (!rs.length) continue;
    const rows = [['ID', ...fs.map(f => f.l)], ...rs.map(r => { const row = [r.id, ...fs.map(f => wbCell(f, r[f.k]))]; row._money = [false, ...fs.map(f => f.t === 'money')]; return row; })];
    sheets.push({ name: sheetName(e), rows, widths: [14, ...fs.map(f => Math.min(40, Math.max(12, f.l.length + 2)))] });
  }
  const bytes = buildXlsx(sheets), name = '0h-shit-data-' + today() + '.xlsx', mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (plainDownload(name, new Blob([bytes], { type: mime }))) { setPref('lastExport', new Date().toISOString()); toast('Saved ' + name); return; }
  const dl = CAP.downloads;
  if (dl) { try { await dl.save({ filename: name, data: new Blob([bytes], { type: mime }) }); setPref('lastExport', new Date().toISOString()); toast('Saved ' + name); return; } catch { } }
  toast('Downloads aren\'t available here. Use Export backup instead.');
};
function templateBlob() {
  try { if (typeof WB_TEMPLATE_B64 === 'string' && WB_TEMPLATE_B64) { const bin = atob(WB_TEMPLATE_B64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new Blob([u8], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); } } catch { }
  return null;
}
ACT.wbtemplate = async () => {
  const blob = templateBlob(), name = '0h-shit-import-template.xlsx';
  if (!blob) { toast('The template isn\'t included in this copy of the app.'); return; }
  if (plainDownload(name, blob)) { toast('Template saved to your downloads'); return; }
  const dl = CAP.downloads;
  if (dl) { try { await dl.save({ filename: name, data: blob }); toast('Template saved'); return; } catch (e) { if (e && e.code === 'cancelled') return; } }
  toast('Downloads aren\'t available in this view. Open the app in your browser, or ask Claude in the chat for the template.');
};
const WB_CARD = () => `<section class="card"><h3>Import from a workbook (.xlsx)</h3><p class="small">Fill in the 0h $hit workbook in Excel, Google Sheets or Numbers, one sheet per kind of record, then import the whole file at once. Categories, stores, accounts and other names you mention are created for you.</p>
  <div class="row2"><label class="btn file">Import workbook<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-ch="wbfile" hidden></label><button class="ghost" data-act="wbtemplate">Download blank template (.xlsx)</button><button class="ghost" data-act="wbexport">Export my data as a workbook</button></div>
  <p class="mut small">Edit the exported workbook and import it again to update records in bulk (the ID column links each row to its record).</p></section>`;
const _setData0 = SETTINGS_TABS.data;
SETTINGS_TABS.data = () => _setData0().replace('<section class="card"><h3>Spreadsheets (CSV)</h3>', WB_CARD() + '<section class="card"><h3>Spreadsheets (CSV)</h3>');
const _setup0 = setupScreen;
setupScreen = function () { const h = _setup0(); return h.includes('id="setupf"') ? h.replace('</form>', '</form><section class="card"><h3>Have it in a spreadsheet?</h3><p class="small">Import the 0h $hit workbook to load everything at once and skip this setup.</p><div class="row2"><label class="btn file">Import workbook<input type="file" accept=".xlsx" data-ch="wbfile" hidden></label><button class="ghost" data-act="wbtemplate">Download blank template (.xlsx)</button></div></section>') : h; };
