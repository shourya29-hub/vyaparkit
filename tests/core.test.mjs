import test from 'node:test';
import assert from 'node:assert/strict';
import { scaled, lineTotals, quoteTotals, parseCSV, importStock, exportStock, validateStock } from '../src/core.mjs';

test('pre-tax quantity and GST use paise and sum accurately',()=>{
  assert.deepEqual(lineTotals({quantity:'2.5',price:'100.32',tax:'18'}),{base:25080,tax:4514,total:29594});
  assert.deepEqual(quoteTotals([{quantity:1,price:'0.05',tax:10},{quantity:1,price:2,tax:0}]),{base:205,tax:1,total:206});
});
test('rounds fractional quantity half up',()=>{
  assert.deepEqual(lineTotals({quantity:'0.005',price:'1',tax:0}),{base:1,tax:0,total:1});
});
test('validates decimal places and limits',()=>{
  for(const value of ['-1','1e3','3.456','NaN','Infinity','']) assert.throws(()=>scaled(value,2,'Test',100));
  assert.throws(()=>lineTotals({quantity:0,price:1,tax:0}));
  assert.throws(()=>lineTotals({quantity:1,price:1,tax:101}));
  assert.throws(()=>lineTotals({quantity:100000,price:1000000000,tax:18}));
});
test('CSV handles BOM, escapes, quoted commas, newlines, trailing empty columns',()=>{
  assert.deepEqual(parseCSV('\uFEFFx,y,z\r\na,"b,c","""quoted"""\r\n"line\n2",x,\r\n'),[['x','y','z'],['a','b,c','"quoted"'],['line\n2','x','']]);
});
test('CSV rejects malformed quotes',()=>{
  for(const s of ['a,"b','a,"b"x','a,b"c']) assert.throws(()=>parseCSV(s));
});
test('stock export and import round trip formula-like names and quoted punctuation',()=>{
  const items=[{sku:'TEST-01',name:'Box, 5" size',quantity:3.25,price:15.51,tax:18},{sku:'TEST-02',name:'=DEMO()',quantity:0,price:0,tax:0},{sku:'TEST-03',name:"'=literal",quantity:0,price:0,tax:0}];
  const csv=exportStock(items);
  assert.ok(csv.includes('"\'=DEMO()"'));
  assert.deepEqual(importStock(csv),items);
});
test('stock import supports re-ordered header and reports invalid row',()=>{
  assert.deepEqual(importStock('tax,name,sku,price,quantity\n18,Item,TEST-1,2.5,3\n'),[{sku:'TEST-1',name:'Item',quantity:3,price:2.5,tax:18}]);
  assert.throws(()=>importStock('sku,name,quantity,price,tax\nA,Sample,2,3,0\na,Other,1,2,0'),/Row 3: Duplicate SKU/);
  assert.throws(()=>importStock('sku,name,quantity,price,tax\nA,Sample,-2,3,0'),/Row 2/);
  assert.throws(()=>importStock('sku,name\nA,Sample'));
  assert.throws(()=>validateStock({sku:'=PAYLOAD',name:'x',quantity:0,price:1,tax:0}));
});
