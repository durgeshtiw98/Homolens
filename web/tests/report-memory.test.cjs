const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { memorySeries } = require('../app/lib/report/memory.ts');
const marker = (code, value, unit, sure = true) => ({ code, name: code, value, unit, sure });
const report = (id, date, results) => ({ id, date, results });

test('memory contains only confirmed real results, grouped by marker and matching unit', () => {
  const reports = [
    report('a', '2026-01-01', [marker('VITD', 12, 'ng/mL'), marker('HGB', 12, 'g/dL')]),
    report('b', '2026-02-01', [marker('VITD', 18, 'ng/mL'), marker('HGB', 13, 'g/dL', false)]),
    report('c', '2026-03-01', [marker('VITD', 70, 'nmol/L')]),
  ];
  const series = memorySeries(reports);
  assert.equal(series[0].marker.code, 'VITD');
  assert.equal(series[0].marker.unit, 'ng/mL');
  assert.deepEqual(series[0].points.map(p => p.result.value), [12, 18]);
  assert.deepEqual(series.find(item => item.marker.unit === 'nmol/L').points.map(p => p.result.value), [70]);
  assert.deepEqual(series.find(item => item.marker.code === 'HGB').points.map(p => p.result.value), [12]);
});

test('empty or unconfirmed reports do not produce sample history', () => {
  assert.deepEqual(memorySeries([]), []);
  assert.deepEqual(memorySeries([report('a', '2026-01-01', [marker('HGB', 12, 'g/dL', false)])]), []);
});
