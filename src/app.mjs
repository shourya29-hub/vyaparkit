import { lineTotals, quoteTotals, formatMoney, cleanText, validateStock, exportStock, importStock } from './core.mjs';

const $ = id => document.getElementById(id);
const make = (tag, content, cls) => {
  const el = document.createElement(tag);
  if (content !== undefined) el.textContent = content;
  if (cls) el.className = cls;
  return el;
};
const key = 'vyaparkit:v1';
const today = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
};
const defaults = () => ({ stock: [], quote: [], issuer: '', customer: '', reference: '', 'quote-date': today() });

let storageIssue = false;
let state = defaults();
try {
  const raw = localStorage.getItem(key);
  if (raw) {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.stock) || !Array.isArray(parsed.quote)) throw new Error('Invalid storage');
    const next = { ...defaults() };
    next.stock = parsed.stock.map(validateStock);
    next.quote = parsed.quote.map(item => ({ name: cleanText(item.name, 'Description'), quantity: item.quantity, price: item.price, tax: item.tax }));
    quoteTotals(next.quote);
    if (next.stock.length > 1000 || next.quote.length > 1000 || new Set(next.stock.map(s=>s.sku.toLowerCase())).size !== next.stock.length) throw new Error('Invalid storage');
    for (const field of ['issuer','customer','reference','quote-date']) next[field] = typeof parsed[field] === 'string' ? parsed[field] : next[field];
    state = next;
  }
} catch { storageIssue = true; }

function notice(message, error = false) {
  const el = $('notice'); el.textContent = message; el.className = error ? 'error' : ''; el.hidden = false;
}
function save() {
  try { localStorage.setItem(key, JSON.stringify(state)); return true; }
  catch { storageIssue = true; return false; }
}
function success(msg) {
  const saved = save();
  notice(msg + (saved ? '' : ' Browser storage unavailable; export or copy before closing.'), !saved);
}
function onError(error) { notice(error?.message || String(error), true); }
function guard(fn) { try { return fn(); } catch (error) { onError(error); } }

for (const el of document.querySelectorAll('.tab')) {
  el.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => {
      const active = t === el;
      t.classList.toggle('active', active); t.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('.workspace').forEach(p => { p.hidden = p.id !== el.dataset.tab; });
    $('notice').hidden = true;
  });
}

for (const field of ['issuer','customer','reference','quote-date']) {
  $(field).value = state[field];
  $(field).addEventListener('input', () => {
    state[field] = $(field).value; if (!save()) onError(new Error('Browser storage unavailable; copy or print before closing.'));
  });
}
const num = text => make('td', text, 'number');
function table(headers) {
  const t = make('table'); const head = make('thead'); const tr = make('tr');
  headers.forEach(([label, numeric]) => { const th=make('th', label, numeric?'number':''); th.scope='col'; tr.append(th); });
  head.append(tr); const body=make('tbody'); t.append(head,body); return [t,body];
}
function button(label, action, aria) {
  const b = make('button', label); b.type='button';
  if (aria) b.setAttribute('aria-label', aria);
  b.addEventListener('click', action); return b;
}
function empty(container, text) { container.replaceChildren(make('p', text, 'empty')); }

function renderQuote() {
  const c = $('quote-lines');
  if (!state.quote.length) empty(c, 'Your quotation is empty. Add your first item above.');
  else {
    const [t, body] = table([['Description'],['Qty',true],['Unit price',true],['GST',true],['Total',true],['Action']]);
    state.quote.forEach((item, i) => {
      const row=make('tr'); const amt=lineTotals(item);
      row.append(make('td',item.name),num(item.quantity),num(formatMoney(Math.round(Number(item.price)*100))),num(item.tax+'%'),num(formatMoney(amt.total)));
      const action=make('td');
      action.append(button('Remove',()=> { state.quote.splice(i,1); renderQuote(); success('Item removed.'); }, 'Remove '+item.name));
      row.append(action);body.append(row);
    });c.replaceChildren(t);
  }
  const total = quoteTotals(state.quote);
  $('subtotal').textContent = formatMoney(total.base); $('tax-total').textContent = formatMoney(total.tax); $('grand-total').textContent = formatMoney(total.total);
  $('print-quote').disabled = $('copy-quote').disabled = !state.quote.length;
}
$('stock-picker').addEventListener('change', () => {
  const item=state.stock.find(s=>s.sku===$('stock-picker').value);
  if (item) { $('qname').value=item.name; $('qprice').value=item.price; $('qtax').value=item.tax; }
});
$('quote-form').addEventListener('submit', event => {
  event.preventDefault();
  guard(()=> {
    if (state.quote.length >= 1000) throw new Error('A quotation supports at most 1,000 line items.');
    const item = { name: cleanText($('qname').value, 'Description'), quantity: $('qquantity').value, price: $('qprice').value, tax: $('qtax').value };
    quoteTotals([...state.quote, item]); state.quote.push(item); renderQuote();
    $('stock-picker').value=''; $('qname').value=''; $('qquantity').value='1'; $('qprice').value=''; $('qtax').value='0'; success('Item added.'); $('qname').focus();
  });
});
$('clear-quote').addEventListener('click', () => {
  if (!state.quote.length || confirm('Clear all quotation lines?')) {
    state.quote=[]; renderQuote(); success('Quotation items cleared.');
  }
});

function print(content) {
  $('printsheet').replaceChildren(content);
  window.print();
}
function headingText() {
  const arr = [];
  for (const [label, field] of [['Issuer','issuer'],['Customer','customer'],['Reference','reference'],['Date','quote-date']]) {
    if (state[field].trim()) arr.push(label + ': ' + state[field].trim());
  }
  return arr;
}
$('print-quote').addEventListener('click', () => guard(() => {
  if (!state.quote.length) return;
  const page = make('article'); page.append(make('h1','Quotation'));
  headingText().forEach(line=>page.append(make('p',line)));
  const [t, body] = table([['Description'],['Qty',true],['Unit price',true],['GST',true],['Total',true]]);
  state.quote.forEach(item=>{
    const row=make('tr'), amount=lineTotals(item);
    row.append(make('td',item.name),num(item.quantity),num(formatMoney(Math.round(Number(item.price)*100))),num(item.tax+'%'),num(formatMoney(amount.total)));
    body.append(row);
  });
  page.append(t);
  const totals=quoteTotals(state.quote), dl=make('dl',undefined,'totals');
  for(const [label, value] of [['Subtotal',totals.base],['GST',totals.tax],['Quotation total',totals.total]]) {
    const div=make('div',undefined,label==='Quotation total'?'grand':'');div.append(make('dt',label),make('dd',formatMoney(value)));dl.append(div);
  }
  page.append(dl,make('p','Estimate only. Not a tax invoice.')); print(page);
}));
$('copy-quote').addEventListener('click', async () => {
  try {
    const total=quoteTotals(state.quote);
    const text=['QUOTATION',...headingText(),'',...state.quote.map(item=>item.name+' · Qty '+item.quantity+' · '+formatMoney(Math.round(Number(item.price)*100))+' each · GST '+item.tax+'% · '+formatMoney(lineTotals(item).total)),'','Subtotal: '+formatMoney(total.base),'GST: '+formatMoney(total.tax),'Total: '+formatMoney(total.total),'Estimate only. Not a tax invoice.'].join('\n');
    await navigator.clipboard.writeText(text);
    notice('Quotation copied.');
  } catch { onError(new Error('Clipboard access unavailable. Use Print / save PDF instead.')); }
});

let editing = null;
function clearStockForm() {
  editing=null; $('stock-form').reset(); $('stock-form-title').textContent='Add a product'; $('ssku').disabled=false; $('save-stock').textContent='+ Add product'; $('cancel-stock').hidden=true;
}
$('cancel-stock').addEventListener('click',clearStockForm);
$('stock-form').addEventListener('submit', event => {
  event.preventDefault();
  guard(()=>{
    const product=validateStock({sku:$('ssku').value,name:$('sname').value,quantity:$('squantity').value,price:$('sprice').value,tax:$('stax').value});
    if(editing===null && state.stock.length>=1000) throw new Error('The stock list supports up to 1,000 products.');
    if(state.stock.some(s=>s.sku.toLowerCase()===product.sku.toLowerCase()&&s.sku!==editing)) throw new Error('SKU already exists.');
    if(editing===null) state.stock.push(product); else {
      const i=state.stock.findIndex(s=>s.sku===editing);
      if(i<0) throw new Error('Product no longer exists.');
      state.stock[i]=product;
    }
    clearStockForm();renderStock();success('Product saved.');
  });
});
function editStock(item) {
  editing=item.sku; $('ssku').value=item.sku; $('ssku').disabled=true; $('sname').value=item.name; $('squantity').value=item.quantity; $('sprice').value=item.price; $('stax').value=item.tax;
  $('stock-form-title').textContent='Edit '+item.sku;$('save-stock').textContent='Save changes';$('cancel-stock').hidden=false;$('sname').focus();
}
function renderStockTable() {
  const c=$('stock-table'), q=$('filter-stock').value.trim().toLowerCase();
  const list=state.stock.filter(s=>!q||s.name.toLowerCase().includes(q)||s.sku.toLowerCase().includes(q));
  $('stock-count').textContent=state.stock.length+' '+(state.stock.length===1?'product':'products');
  if(!list.length) {empty(c,q?'No matching products.':'No products yet. Add one or import a CSV.');return;}
  const [t,body]=table([['SKU'],['Product'],['Qty',true],['Price',true],['GST',true],['Actions']]);
  list.forEach(item=>{
    const row=make('tr');row.append(make('td',item.sku),make('td',item.name),num(item.quantity),num(formatMoney(Math.round(item.price*100))),num(item.tax+'%'));
    const td=make('td');
    td.append(button('Edit',()=>editStock(item),'Edit '+item.sku),button('Delete',()=>{
      if(!confirm('Delete '+item.sku+' from stock?'))return;
      state.stock=state.stock.filter(s=>s.sku!==item.sku);
      if(editing===item.sku)clearStockForm();renderStock();success('Product deleted. Existing quotations were not changed.');
    },'Delete '+item.sku));
    row.append(td);body.append(row);
  });c.replaceChildren(t);
}
function renderStock() {
  renderStockTable();
  for(const [id,placeholder] of [['stock-picker','Enter manually'],['label-picker','Select product']]) {
    const sel=$(id), old=sel.value;
    const opt=make('option',placeholder);opt.value='';sel.replaceChildren(opt);
    [...state.stock].sort((a,b)=>a.name.localeCompare(b.name)).forEach(item=>{
      const o=make('option',item.sku+' · '+item.name);o.value=item.sku;sel.append(o);
    });if(state.stock.some(s=>s.sku===old))sel.value=old;
  }
  renderLabels();
}
$('filter-stock').addEventListener('input',renderStockTable);
$('export-stock').addEventListener('click',()=>guard(()=>{
  const blob=new Blob([exportStock(state.stock)],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob), a=make('a');a.href=url;a.download='vyaparkit-stock.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);notice('Stock CSV exported.');
}));
$('import-stock').addEventListener('click',()=> $('csv-input').click());
$('csv-input').addEventListener('change',async()=>{
  const input=$('csv-input'), file=input.files[0];
  try {
    if(!file)return;
    if(file.size>1_000_000)throw new Error('CSV is larger than 1 MB.');
    const items=importStock(await file.text());
    if(!confirm('Replace current stock list of '+state.stock.length+' product(s) with '+items.length+' imported product(s)?'))return;
    state.stock=items;clearStockForm();renderStock();success('Imported '+items.length+' product(s).');
  } catch(error){onError(error);}finally{input.value='';}
});

function currentLabel() {return state.stock.find(s=>s.sku===$('label-picker').value);}
function labels() {
  const item=currentLabel();
  if(!item)throw new Error('Select a product first.');
  const count=Number($('label-count').value);
  if(!Number.isInteger(count)||count<1||count>60)throw new Error('Choose 1–60 copies.');
  return Array.from({length:count},()=>{
    const el=make('div',undefined,'label');el.append(make('div',item.sku,'sku'),make('div',item.name,'product'));
    if($('label-price').checked)el.append(make('div',formatMoney(Math.round(item.price*100)),'price'));
    return el;
  });
}
function renderLabels() {
  const c=$('label-preview');
  try {c.replaceChildren(...labels());$('print-labels').disabled=false;}
  catch {empty(c,'Select a stock product and 1–60 copies to preview labels.');$('print-labels').disabled=true;}
}
for(const id of ['label-picker','label-count','label-price'])$(id).addEventListener('input',renderLabels);
$('print-labels').addEventListener('click',()=>guard(()=>{const grid=make('div',undefined,'labelgrid');grid.append(...labels());print(grid);}));

renderQuote();renderStock();
if(storageIssue)notice('Saved data could not be loaded or browser storage is unavailable. Check the browser settings; export your work before closing.',true);
