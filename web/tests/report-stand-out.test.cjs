const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {compilerOptions:{target:ts.ScriptTarget.ES2017,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText, filename);
const { standOut } = require('../app/lib/report/stand-out.ts');
const marker = (code, value, overrides = {}) => ({ code, name: code, value, unit: 'u', low: 0, high: 100, rangeSource: 'report', status: value < 0 ? 'low' : value > 100 ? 'high' : 'in', sure: true, ...overrides });
const report = (...results) => ({ id: 'x', fileName: 'x.pdf', date: '2026-01-01', savedAt: '', results });

test('out of range comes before near a limit, then the biggest move', () => {
  const now = report(marker('MOVED', 50), marker('EDGE', 90), marker('CALM', 50), marker('OUT', 120));
  const before = report(marker('MOVED', 20), marker('CALM', 48));
  const items = standOut(now, before);
  assert.deepEqual(items.map((i) => [i.result.code, i.kind]), [['OUT', 'out'], ['EDGE', 'edge'], ['MOVED', 'moved']]);
  assert.equal(items[2].before, 20);
  assert.match(items[1].reason, /high end/);
});

test('unconfirmed values, missing ranges and typical ranges never count as near a limit', () => {
  const now = report(marker('A', 120, { sure: false }), marker('B', 5, { low: null, high: null, rangeSource: 'none', status: 'unknown' }), marker('C', 5, { rangeSource: 'typical' }));
  assert.deepEqual(standOut(now, null), []);
});

test('a different unit is not compared, and the direction of a move is named', () => {
  assert.deepEqual(standOut(report(marker('A', 50)), report(marker('A', 10, { unit: 'other' }))), []);
  const items = standOut(report(marker('A', 50), marker('B', 50)), report(marker('A', 10), marker('B', 90)));
  assert.deepEqual(items.map((i) => i.reason), ['Normal, up since last report', 'Normal, down since last report']);
});
