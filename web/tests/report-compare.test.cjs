const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { comparisonReports } = require('../app/lib/report/compare.ts');
const marker = (code, value, status = 'in', unit = 'mg/dL', sure = true) => ({ code, name: code, value, status, unit, sure });
const report = (id, date, results) => ({ id, date, savedAt: `${date}T00:00:00Z`, fileName: `${id}.pdf`, results });

test('compares real saved values and labels unassessed markers without fabricating history', () => {
  const rows = comparisonReports([
    report('new', '2026-06-01', [marker('HGB', 12, 'in', 'g/dL'), marker('TSH', 3, 'unknown')]),
    report('old', '2026-01-01', [marker('HGB', 11, 'low', 'g/dL'), marker('TSH', 4, 'unknown')]),
  ]);
  assert.deepEqual(rows.map(row => row.report.id), ['old', 'new']);
  assert.deepEqual(rows.map(row => row.markers.find(m => m.code === 'HGB').value), [11, 12]);
  assert.equal(rows[0].outside, 1); assert.equal(rows[0].assessed, 1); assert.equal(rows[0].unknown, 1);
  assert.equal(rows[1].latest, true);
});

test('only treats markers as shared when units are the same and values are confirmed', () => {
  const rows = comparisonReports([report('a', '2026-01-01', [marker('HGB', 11, 'in', 'g/dL')]), report('b', '2026-02-01', [marker('HGB', 110, 'in', 'g/L')])]);
  assert.equal(rows[0].shared, false);
  assert.deepEqual(comparisonReports([]), []);
  assert.equal(comparisonReports([report('x', '2026-01-01', [marker('HGB', 11, 'in', 'g/dL', false)])])[0].markers.length, 0);
});
