const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {compilerOptions:{target:ts.ScriptTarget.ES2017,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText, filename);
const data = new Map();
global.localStorage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
global.window = Object.assign(new EventTarget(), {});
const { loadReports, replaceReport } = require('../app/lib/report/store.ts');
const hgb = (value) => ({ code: 'HGB', name: 'Hemoglobin', value, unit: 'g/dL', low: 11, high: 15, rangeSource: 'report', status: 'in', sure: true });
const seed = () => data.set('hemolens.reports.v1', JSON.stringify([
  { id: 'a', fileName: 'a.pdf', date: '2026-01-01', savedAt: 's', results: [hgb(12)], analysis: { output: { results: [] }, savedAt: 's' } },
  { id: 'b', fileName: 'b.pdf', date: '2026-02-01', savedAt: 's', results: [hgb(13)] },
]));

test('checking a report again updates it in place and keeps scores when values match', () => {
  seed();
  replaceReport('a', { date: '2026-01-01', results: [hgb(12)], parserVersion: 2 });
  const [a, b] = loadReports();
  assert.equal(loadReports().length, 2);
  assert.equal(a.parserVersion, 2); assert.equal(a.fileName, 'a.pdf'); assert.ok(a.analysis);
  assert.equal(b.parserVersion, undefined);
});

test('changed values drop scores made from the old values, and an unknown report is refused', () => {
  seed();
  replaceReport('a', { date: '2026-01-02', results: [hgb(12.5)], parserVersion: 2 });
  assert.equal(loadReports()[0].analysis, undefined);
  assert.throws(() => replaceReport('missing', { date: '2026-01-01', results: [], parserVersion: 2 }));
  assert.equal(loadReports().length, 2);
});
