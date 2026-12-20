const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { POST } = require('../app/api/research-predict/route.ts');
const request = (body = '{}', origin = 'https://example.com') => new Request('https://example.com/api/research-predict', { method: 'POST', headers: { 'content-type': 'application/json', origin }, body });

test('proxy forwards synthetic inputs and keeps token out of the response', async () => {
  const oldFetch = global.fetch;
  process.env.HEALTHCHAIN_API_URL = 'https://model.example.com';
  process.env.HEALTHCHAIN_API_TOKEN = 'private-test-token';
  try {
    global.fetch = async (url, options) => {
      assert.equal(url.href, 'https://model.example.com/v1/predict');
      assert.equal(options.headers.Authorization, 'Bearer private-test-token');
      return Response.json({ results: [], disclaimers: [] });
    };
    const result = await POST(request('{"age":38}'));
    assert.equal(result.status, 200);
    assert.equal((await result.text()).includes('private-test-token'), false);
  } finally { global.fetch = oldFetch; delete process.env.HEALTHCHAIN_API_URL; delete process.env.HEALTHCHAIN_API_TOKEN; }
});

test('proxy returns an actionable message when inference is unavailable', async () => {
  const oldFetch = global.fetch;
  try {
    global.fetch = async () => { throw new Error('network failed'); };
    const result = await POST(request());
    assert.equal(result.status, 503);
    assert.match((await result.json()).message, /server may be starting/i);
  } finally { global.fetch = oldFetch; }
});

test('proxy rejects cross-origin and oversized requests', async () => {
  assert.equal((await POST(request('{}', 'https://other.example'))).status, 403);
  assert.equal((await POST(request(JSON.stringify({ input: 'x'.repeat(17_000) })))).status, 413);
});

test('proxy accepts the public host when Next.js normalizes its internal request URL', async () => {
  const oldFetch = global.fetch;
  try {
    global.fetch = async () => Response.json({ results: [], disclaimers: [] });
    const req = new Request('http://localhost:3012/api/research-predict', {
      method: 'POST', headers: { 'content-type': 'application/json', host: '127.0.0.1:3012', origin: 'http://127.0.0.1:3012' }, body: '{}',
    });
    assert.equal((await POST(req)).status, 200);
  } finally { global.fetch = oldFetch; }
});
