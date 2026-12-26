import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

// A minimal DOM/storage harness exercises the real event handlers without
// requiring a browser binary or a third-party library. It does not test layout.
test('app entry point: stock, quote, label, print and persistence handlers', async () => {
  class Element {
    constructor(tag='', id='') {
      this.tagName=tag; this.id=id; this.value=''; this.children=[]; this.events=new Map();
      this.hidden=false; this.disabled=false; this.textContent=''; this.checked=true; this.dataset={};
      this.className=''; this.classList={toggle:()=>{}}; this.attrs={};
    }
    append(...els){ this.children.push(...els); }
    replaceChildren(...els){ this.children=els; }
    addEventListener(name, handler){ this.events.set(name,handler); }
    setAttribute(key,value){ this.attrs[key]=value; }
    focus(){}
    reset(){ for(const id of ['ssku','sname','squantity','sprice','stax']) fields.get(id).value=''; }
    click(){ return this.dispatch('click'); }
    dispatch(name){ return this.events.get(name)?.({preventDefault(){}}); }
    get content(){ return this.textContent+this.children.map(x=>x.content).join(''); }
  }
  const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const fields=new Map(Array.from(html.matchAll(/<([a-z]+)[^>]*?\sid="([^"]+)"/g),m=>[m[2],new Element(m[1],m[2])]));
  const tabs=['quotation','stock','labels'].map(id=>{const el=new Element('button');el.dataset.tab=id;return el;});
  const values=new Map();
  globalThis.document={
    getElementById:id=>fields.get(id),
    createElement:tag=>new Element(tag),
    querySelectorAll:sel=>sel==='.tab'?tabs:['quotation','stock','labels'].map(id=>fields.get(id)),
    body:new Element('body')
  };
  globalThis.localStorage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)};
  globalThis.window={print(){}};
  globalThis.confirm=()=>true;
  await import('../src/app.mjs');
  const set=(id,value)=>fields.get(id).value=value;
  const fire=(id,evt)=>fields.get(id).dispatch(evt);
  tabs[1].click();
  assert.equal(fields.get('stock').hidden,false);
  for(const [id,v] of Object.entries({ssku:'TEST-01',sname:'Demo item',squantity:'10',sprice:'100.32',stax:'18'}))set(id,v);
  fire('stock-form','submit');
  assert.match(fields.get('stock-table').content,/TEST-01/);
  tabs[0].click();
  set('stock-picker','TEST-01');fire('stock-picker','change');
  set('qquantity','2.5');fire('quote-form','submit');
  assert.match(fields.get('grand-total').textContent,/295\.94/);
  fire('print-quote','click');
  assert.match(fields.get('printsheet').content,/295\.94/);
  tabs[2].click();
  set('label-picker','TEST-01');set('label-count','3');fire('label-count','input');
  assert.equal(fields.get('label-preview').children.length,3);
  fire('print-labels','click');
  assert.equal(fields.get('printsheet').children[0].children.length,3);
  let saved=JSON.parse(values.get('vyaparkit:v1'));
  assert.equal(saved.stock.length,1);
  assert.equal(saved.quote.length,1);
  const csv=fields.get('csv-input');
  csv.files=[{size:55,text:async()=>'sku,name,quantity,price,tax\nA,Sample,-2,3,0'}];
  await csv.dispatch('change');
  assert.equal(fields.get('notice').className,'error');
  assert.equal(JSON.parse(values.get('vyaparkit:v1')).stock[0].sku,'TEST-01');
  csv.files=[{size:55,text:async()=>'sku,name,quantity,price,tax\nB,Imported sample,2,3,0'}];
  await csv.dispatch('change');
  assert.equal(JSON.parse(values.get('vyaparkit:v1')).stock[0].sku,'B');
  const loaded=await import('../src/app.mjs?reload');
  assert.match(fields.get('grand-total').textContent,/295\.94/);
  assert.match(fields.get('stock-table').content,/Imported sample/);
});
