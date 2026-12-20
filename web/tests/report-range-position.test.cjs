const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { rangePosition } = require('../app/lib/report/range-position.ts');
const result = { value: 12, low: 10, high: 20, rangeSource: 'report', sure: true };

test('normalizes only confirmed measurements against their printed two-sided ranges', () => {
  assert.equal(rangePosition(result), 0.2);
  assert.equal(rangePosition({ ...result, value: 22 }), 1.2);
  assert.equal(rangePosition({ ...result, low: null }), null);
  assert.equal(rangePosition({ ...result, high: null }), null);
  assert.equal(rangePosition({ ...result, high: 10 }), null);
  assert.equal(rangePosition({ ...result, rangeSource: 'typical' }), null);
  assert.equal(rangePosition({ ...result, sure: false }), null);
});
