const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { runAutomaticAnalysis } = require('../app/lib/report/auto-analysis.ts');

test('automatic analysis sends only supported confirmed features and demographic inputs', async () => {
  const originalFetch = global.fetch;
  let payload;
  global.fetch = async (url, init) => { assert.equal(url, '/api/research-predict'); payload = JSON.parse(init.body); return { ok: true, json: async () => ({ results: [], disclaimers: [] }) }; };
  try {
    const output = await runAutomaticAnalysis([{ code: 'HGB', name: 'Hemoglobin', value: 12, unit: 'g/dL', sure: true }, { code: 'UNKNOWN', name: 'Private text', value: 1, unit: '', sure: true }], 30, 'female', 'unknown', new AbortController().signal);
    assert.deepEqual(output.results, []);
    assert.deepEqual(payload, { age: 30, sex: 'female', pregnant: null, features: { hemoglobin: 12 }, recent_tests: [] });
  } finally { global.fetch = originalFetch; }
});

test('invalid inputs and unavailable or malformed responses fail instead of generating results', async () => {
  const originalFetch = global.fetch;
  const results = [{ code: 'HGB', name: 'Hemoglobin', value: 12, unit: 'g/dL', sure: true }];
  try {
    global.fetch = async () => { throw new Error('must not send invalid inputs'); };
    await assert.rejects(runAutomaticAnalysis(results, 10, 'female', 'no', new AbortController().signal), /Invalid research model inputs/);
    global.fetch = async () => ({ ok: false });
    await assert.rejects(runAutomaticAnalysis(results, 30, 'female', 'no', new AbortController().signal), /Model unavailable/);
    global.fetch = async () => ({ ok: true, json: async () => ({ results: [] }) });
    await assert.rejects(runAutomaticAnalysis(results, 30, 'female', 'no', new AbortController().signal), /Unexpected model response/);
  } finally { global.fetch = originalFetch; }
});
