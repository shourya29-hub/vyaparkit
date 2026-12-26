// Pure domain logic, shared between browser and tests.
export const LIMITS = Object.freeze({ price: 1e9, quantity: 100000, tax: 100 });

export function scaled(value, places, name, max, min = 0) {
  const str = String(value).trim();
  if (!new RegExp('^\\d+(?:\\.\\d{1,' + places + '})?$').test(str)) {
    throw new Error(name + ' requires a non-negative number with at most ' + places + ' decimals.');
  }
  const [whole, fraction = ''] = str.split('.');
  const n = Number(whole) * 10 ** places + Number(fraction.padEnd(places, '0'));
  if (!Number.isSafeInteger(n) || n < min * 10 ** places || n > max * 10 ** places) {
    throw new Error(name + ' must be between ' + min + ' and ' + max + '.');
  }
  return n;
}

function roundRatio(n, d) { return (n + d / 2n) / d; }

export function lineTotals(item) {
  const qty = BigInt(scaled(item.quantity, 3, 'Quantity', LIMITS.quantity, 0.001));
  const rate = BigInt(scaled(item.price, 2, 'Unit price', LIMITS.price));
  const bps = BigInt(scaled(item.tax, 2, 'GST rate', LIMITS.tax));
  const base = roundRatio(qty * rate, 1000n);
  const tax = roundRatio(base * bps, 10000n);
  const total = base + tax;
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Line total is too large.');
  return { base: Number(base), tax: Number(tax), total: Number(total) };
}

export function quoteTotals(items) {
  const out = { base: 0, tax: 0, total: 0 };
  for (const item of items) {
    const line = lineTotals(item);
    for (const k in out) {
      out[k] += line[k];
      if (!Number.isSafeInteger(out[k])) throw new Error('Quotation total is too large.');
    }
  }
  return out;
}

export const formatMoney = paise => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 2
}).format(paise / 100);

export function cleanText(value, name, limit = 140) {
  const str = String(value ?? '').trim();
  if (!str || str.length > limit) throw new Error(name + ' must contain 1–' + limit + ' characters.');
  if (/[\u0000-\u001f\u007f]/.test(str)) throw new Error(name + ' must be a single text line.');
  return str;
}

export function validateStock(input) {
  const sku = cleanText(input.sku, 'SKU', 48);
  if (!/^[A-Za-z0-9][A-Za-z0-9_.\/-]*$/.test(sku)) throw new Error('SKU must begin with a letter or digit and contain only letters, digits, dots, hyphens, underscores or slashes.');
  return {
    sku, name: cleanText(input.name, 'Product'),
    quantity: scaled(input.quantity, 3, 'Stock quantity', LIMITS.quantity) / 1000,
    price: scaled(input.price, 2, 'Unit price', LIMITS.price) / 100,
    tax: scaled(input.tax, 2, 'GST rate', LIMITS.tax) / 100
  };
}

export const COLUMNS = ['sku', 'name', 'quantity', 'price', 'tax'];

export function parseCSV(csv) {
  const s = String(csv).replace(/^\uFEFF/, '');
  if (s.length > 1_000_000) throw new Error('CSV is larger than 1 MB.');
  const rows = []; let fields = []; let cell = ''; let state = 'start';
  function push() { fields.push(cell); cell = ''; state = 'start'; }
  function row() { push(); if (fields.some(v => v !== '')) rows.push(fields); fields = []; }
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (state === 'quoted') {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') { cell += '"'; i++; }
      else state = 'closed';
      continue;
    }
    if (c === ',') { push(); continue; }
    if (c === '\r' || c === '\n') { if (c === '\r' && s[i + 1] === '\n') i++; row(); continue; }
    if (state === 'closed') throw new Error('Unexpected content following a quoted CSV field.');
    if (c === '"') {
      if (state !== 'start') throw new Error('Unexpected quote inside CSV field.');
      state = 'quoted';
    } else { cell += c; state = 'plain'; }
  }
  if (state === 'quoted') throw new Error('Unclosed CSV quote.');
  if (fields.length || cell || state !== 'start') row();
  return rows;
}

const protect = s => /^\s*(?:'\s*)*[=+\-@]/.test(s) ? "'" + s : s;
const unprotect = s => /^'\s*(?:'\s*)*[=+\-@]/.test(s) ? s.slice(1) : s;
const encode = s => '"' + String(s).replaceAll('"', '""') + '"';

export function exportStock(items) {
  const rows = items.map(item => {
    const validated = validateStock(item);
    return COLUMNS.map(k => encode(typeof validated[k] === 'string' ? protect(validated[k]) : validated[k])).join(',');
  });
  return COLUMNS.join(',') + '\r\n' + rows.join('\r\n') + (rows.length ? '\r\n' : '');
}

export function importStock(csv) {
  const rows = parseCSV(csv);
  const header = rows.shift()?.map(v => v.trim().toLowerCase());
  if (!header || header.length !== COLUMNS.length || new Set(header).size !== COLUMNS.length || !COLUMNS.every(c => header.includes(c))) {
    throw new Error('CSV header must contain sku,name,quantity,price,tax.');
  }
  if (rows.length > 1000) throw new Error('At most 1,000 stock items can be imported.');
  const seen = new Set();
  return rows.map((cells, idx) => {
    try {
      if (cells.length !== header.length) throw new Error('Incorrect number of columns.');
      const input = Object.fromEntries(header.map((key, i) => [key, key === 'name' ? unprotect(cells[i]) : cells[i]]));
      const stock = validateStock(input);
      const canonical = stock.sku.toLowerCase();
      if (seen.has(canonical)) throw new Error('Duplicate SKU: ' + stock.sku);
      seen.add(canonical);
      return stock;
    } catch (error) { throw new Error('Row ' + (idx + 2) + ': ' + error.message); }
  });
}
