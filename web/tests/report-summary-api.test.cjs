const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, filename);
const { POST } = require('../app/api/report-summary/route.ts');
const request = (body, origin = 'http://localhost:3000') => new Request('http://localhost:3000/api/report-summary', { method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('sends only validated report measurements to OpenAI and keeps the key on the server', async () => {
  const oldFetch = global.fetch, oldKey = process.env.OPENAI_API_KEY, oldModel = process.env.OPENAI_SUMMARY_MODEL;
  process.env.OPENAI_API_KEY = 'test-secret'; process.env.OPENAI_SUMMARY_MODEL = 'test-model';
  let sent;
  global.fetch = async (url, init) => { assert.equal(url, 'https://api.openai.com/v1/responses'); assert.equal(init.headers.Authorization, 'Bearer test-secret'); sent = JSON.parse(init.body); return new Response(JSON.stringify({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'Review your result with a clinician.' }] }] }), { status: 200 }); };
  try {
    const response = await POST(request({ name: 'Private Name', question: 'What does hemoglobin show?', models: [{ model: 'iron', status: 'research_prediction', probability: 0.044, reason: 'private details' }, { model: 'kidney', status: 'insufficient_data' }], results: [{ code: 'HGB', value: 12, low: 11, high: 16, raw: 'private line' }] }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { summary: 'Review your result with a clinician.' });
    assert.equal(sent.store, false); assert.equal(sent.model, 'test-model');
    assert.doesNotMatch(sent.input, /Private Name|private line|private details/);
    assert.match(sent.input, /Hemoglobin/);
    assert.match(sent.input, /What does hemoglobin show/);
    assert.match(sent.input, /iron studies/);
    assert.match(sent.input, /0\.044/);
    assert.match(sent.input, /insufficient_data/);
  } finally { global.fetch = oldFetch; if (oldKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = oldKey; if (oldModel === undefined) delete process.env.OPENAI_SUMMARY_MODEL; else process.env.OPENAI_SUMMARY_MODEL = oldModel; }
});

test('rejects cross-origin, invalid inputs and reports without a configured key', async () => {
  const oldKey = process.env.OPENAI_API_KEY; delete process.env.OPENAI_API_KEY;
  try {
    const valid = { results: [{ code: 'HGB', value: 12, low: null, high: null }] };
    assert.equal((await POST(request(valid, 'https://untrusted.example'))).status, 403);
    assert.equal((await POST(request({ results: [{ code: 'HGB', value: '12', low: null, high: null }] }))).status, 400);
    assert.equal((await POST(request({ ...valid, question: 'x'.repeat(501) }))).status, 400);
    assert.equal((await POST(request({ ...valid, models: [{ model: 'iron', status: 'research_prediction', probability: 1.5 }] }))).status, 400);
    assert.equal((await POST(request(valid))).status, 503);
  } finally { if (oldKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = oldKey; }
});
