'use strict';
/* ---------- utilities ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sum = (arr, f = x => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const by = (f, dir = 1) => (a, b) => { const x = f(a), y = f(b); return (x > y ? 1 : x < y ? -1 : 0) * dir; };
const groupBy = (arr, f) => arr.reduce((m, x) => { const k = f(x); (m[k] = m[k] || []).push(x); return m; }, {});
const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

/* money: integer cents everywhere */
/* tiny calculator so "12.50+3.25" works in amount fields */
function evalMath(src) {
  const t = String(src).replace(/[$,\s]/g, '').match(/\d*\.?\d+|[-+*/()x×÷]/g); if (!t) return NaN; let i = 0;
  const peek = () => t[i], take = () => t[i++];
  const num = () => { const c = take(); if (c === '(') { const v = expr(); take(); return v; } if (c === '-') return -num(); return parseFloat(c); };
  const term = () => { let v = num(); while (['*', '/', 'x', '×', '÷'].includes(peek())) { const op = take(), r = num(); v = op === '/' || op === '÷' ? v / r : v * r; } return v; };
  const expr = () => { let v = term(); while (peek() === '+' || peek() === '-') { const op = take(), r = term(); v = op === '+' ? v + r : v - r; } return v; };
  try { const v = expr(); return i === t.length ? v : NaN; } catch { return NaN; }
}
const toCents = v => {
  if (v === '' || v == null) return 0;
  if (typeof v === 'number') return Math.round(v * 100);
  if (/\d\s*[-+*/x×÷]\s*[\d(]/.test(String(v))) { const r = evalMath(v); if (isFinite(r)) return Math.round(r * 100); }
  const s = String(v).replace(/[^0-9.\-()]/g, '');
  const neg = /^\(.*\)$/.test(s) || s.startsWith('-');
  const n = parseFloat(s.replace(/[()\-]/g, ''));
  return isNaN(n) ? 0 : Math.round(n * 100) * (neg ? -1 : 1);
};
const centsToInput = c => (c == null || c === '' ? '' : (c / 100).toFixed(2));
let CUR = 'USD';
const money = (c, opt = {}) => {
  const n = (Number(c) || 0) / 100;
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: CUR, maximumFractionDigits: opt.whole ? 0 : 2, minimumFractionDigits: opt.whole ? 0 : 2 }).format(n); }
  catch { return '$' + n.toFixed(2); }
};
const num = (n, d = 1) => (Number(n) || 0).toLocaleString(undefined, { maximumFractionDigits: d });
const pct = n => (isFinite(n) ? Math.round(n * 100) : 0) + '%';

/* dates: local YYYY-MM-DD strings */
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const pd = s => { if (!s) return null; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
const addMonths = (s, n, keepDay) => { const d = pd(s), day = keepDay || d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, daysInMonth(d))); return ymd(d); };
const daysInMonth = d => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
const diffDays = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
const monthStart = s => s.slice(0, 7) + '-01';
const monthEnd = s => { const d = pd(s); return ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
const fmtDate = (s, o = { month: 'short', day: 'numeric' }) => s ? pd(s).toLocaleDateString(undefined, o) : '';
const fmtDateY = s => fmtDate(s, { month: 'short', day: 'numeric', year: 'numeric' });
const monthLabel = s => pd(s).toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
const relDays = s => { const n = diffDays(today(), s); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n < 0 ? (-n) + ' days ago' : 'in ' + n + ' days'; };

/* frequencies */
const FREQS = ['once', 'weekly', 'biweekly', 'semimonthly', 'monthly', 'quarterly', 'annual'];
const FREQ_PER_MONTH = { once: 0, weekly: 52 / 12, biweekly: 26 / 12, semimonthly: 2, monthly: 1, quarterly: 1 / 3, annual: 1 / 12 };
function stepDate(s, freq, base) {
  switch (freq) {
    case 'weekly': return addDays(s, 7);
    case 'biweekly': return addDays(s, 14);
    case 'semimonthly': {
      const d = pd(s), day = d.getDate(), last = daysInMonth(d);
      const [a, b] = semiDays(base || s), bb = Math.min(b, last);
      if (day < bb) return s.slice(0, 8) + pad(bb);
      const nm = addMonths(monthStart(s), 1); return nm.slice(0, 8) + pad(Math.min(a, daysInMonth(pd(nm))));
    }
    case 'monthly': return addMonths(s, 1, base ? pd(base).getDate() : 0);
    case 'quarterly': return addMonths(s, 3, base ? pd(base).getDate() : 0);
    case 'annual': return addMonths(s, 12, base ? pd(base).getDate() : 0);
    default: return null;
  }
}
function semiDays(s) { const d = pd(s).getDate(); if (d === 1 || d === 15) return [1, 15]; if (d >= 28) return [15, 31]; return d <= 15 ? [d, d + 15] : [d - 15, d]; }
/* all occurrences of a schedule between from..to inclusive */
function occurrences(start, freq, from, to, max = 400, base) {
  const out = []; if (!start) return out;
  let s = start, i = 0; base = base || start;
  if (freq === 'once' || !freq) return (s >= from && s <= to) ? [s] : [];
  while (s && s < from && i++ < 2000) s = stepDate(s, freq, base);
  while (s && s <= to && out.length < max) { out.push(s); s = stepDate(s, freq, base); }
  return out;
}
function adjustWeekend(s, rule) {
  if (!rule || rule === 'none') return s;
  const w = pd(s).getDay();
  if (w === 6) return addDays(s, rule === 'early' ? -1 : 2);
  if (w === 0) return addDays(s, rule === 'early' ? -2 : 1);
  return s;
}

/* units for price & recipe math */
const UNITS = {
  oz: ['w', 1], lb: ['w', 16], g: ['w', 0.035274], kg: ['w', 35.274],
  floz: ['v', 1], 'fl oz': ['v', 1], cup: ['v', 8], cups: ['v', 8], tbsp: ['v', 0.5], tsp: ['v', 1 / 6], pt: ['v', 16], qt: ['v', 32], gal: ['v', 128], ml: ['v', 0.033814], l: ['v', 33.814],
  ct: ['c', 1], ea: ['c', 1], each: ['c', 1], dozen: ['c', 12], pk: ['c', 1], can: ['c', 1], cans: ['c', 1], clove: ['c', 1], cloves: ['c', 1]
};
const UNIT_LIST = ['oz', 'lb', 'g', 'kg', 'fl oz', 'cup', 'tbsp', 'tsp', 'pt', 'qt', 'gal', 'ml', 'l', 'ct', 'dozen'];
const BASE_LABEL = { w: 'oz', v: 'fl oz', c: 'ct' };
function toBase(qty, unit) { const u = UNITS[String(unit || 'ct').toLowerCase()]; if (!u) return { dim: 'c', q: Number(qty) || 0 }; return { dim: u[0], q: (Number(qty) || 0) * u[1] }; }
/* "2 1/2 lb chicken breast" -> {qty, unit, name} */
function parseIngredient(line) {
  const m = String(line).trim().match(/^((?:\d+\s+)?\d+(?:[./]\d+)?)?\s*([a-zA-Z]+(?:\s?oz)?)?\.?\s+(.*)$/);
  if (!m) return { qty: 1, unit: 'ct', name: String(line).trim() };
  let q = 1;
  if (m[1]) q = m[1].trim().split(/\s+/).reduce((a, p) => a + (p.includes('/') ? (+p.split('/')[0] / +p.split('/')[1]) : +p), 0);
  let unit = (m[2] || '').toLowerCase(), name = m[3];
  if (unit && !UNITS[unit]) { name = m[2] + ' ' + name; unit = 'ct'; }
  return { qty: q || 1, unit: unit || 'ct', name: name.trim() };
}

/* CSV */
function csvParse(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim() !== ''));
}
const csvCell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const csvMake = rows => rows.map(r => r.map(csvCell).join(',')).join('\n');

/* hashing / crypto for exports and PIN */
const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function sha256(s) { return b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); }
async function deriveKey(pass, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encryptText(text, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass, salt);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
  return JSON.stringify({ hfhEncrypted: 1, alg: 'AES-GCM/PBKDF2-SHA256-310000', salt: b64(salt), iv: b64(iv), data: b64(ct) });
}
async function decryptText(obj, pass) {
  const key = await deriveKey(pass, unb64(obj.salt));
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(obj.iv) }, key, unb64(obj.data));
  return new TextDecoder().decode(pt);
}

/* image compression for photos (keeps docs small) */
function compressImage(file, max = 360, q = 0.6) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', q));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not read that image')); };
    img.src = url;
  });
}
