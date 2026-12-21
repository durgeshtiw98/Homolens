const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { correlations } = require('../app/lib/report/correlations.ts');
const marker = (code, value, unit='mg/dL', sure=true) => ({ code, name:code, value, unit, sure });
const report = (day, a, b) => ({ parserVersion:2, date:`2026-01-0${day}`, results:[marker('A',a), marker('B',b)] });
test('requires five comparable paired dates and computes descriptive association', () => {
  const rows = Array.from({length:5}, (_,i)=>report(i+1, i, 2*i));
  assert.equal(correlations(rows.slice(0,4)).length,0);
  assert.equal(correlations(rows)[0].r,1);
  assert.equal(correlations(rows)[0].n,5);
});
test('excludes duplicate dates, old parsers, unconfirmed or incompatible units and constant series', () => {
  let rows = Array.from({length:5}, (_,i)=>report(i+1, i, 2*i));
  assert.equal(correlations([...rows, rows[0]]).length,0);
  assert.equal(correlations(rows.map((r,i)=>i===0 ? {...r,parserVersion:1}:r)).length,0);
  assert.equal(correlations(rows.map((r,i)=>i===0 ? {...r,results:[marker('A',0,'mg/dL',false),marker('B',0)]}:r)).length,0);
  assert.equal(correlations(rows.map((r,i)=>i===0 ? {...r,results:[marker('A',0,'other'),marker('B',0)]}:r)).length,0);
  assert.equal(correlations(rows.map((r,i)=>report(i+1,1,i))).length,0);
});
