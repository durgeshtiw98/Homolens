const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { runXray } = require('../app/xray/gradio.ts');

test('uploads a synthetic image and handles the Space queue result', async () => {
  const previousFetch = global.fetch, PreviousEventSource = global.EventSource;
  let source, submitted;
  global.EventSource = class { constructor(url) { this.url = url; source = this; } close() { this.closed = true; } };
  global.fetch = async (url, options) => {
    if (url.endsWith('/upload')) return Response.json(['/tmp/gradio/test/image.png']);
    submitted = JSON.parse(options.body);
    return Response.json(null);
  };
  try {
    const promise = runXray(new File(['synthetic'], 'private-name.png', { type: 'image/png' }), new AbortController().signal);
    await new Promise(resolve => setImmediate(resolve));
    source.onmessage({ data: JSON.stringify({ msg: 'send_data', event_id: 'test-event' }) });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(submitted.data[0].orig_name, 'image.png');
    source.onmessage({ data: JSON.stringify({ msg: 'process_completed', success: true, output: { data: ['result', { path: '/tmp/result.png' }] } }) });
    assert.deepEqual(await promise, ['result', { path: '/tmp/result.png' }]);
    assert.equal(source.closed, true);
  } finally { global.fetch = previousFetch; global.EventSource = PreviousEventSource; }
});

test('cancelled requests close the queue connection', async () => {
  const previousFetch = global.fetch, PreviousEventSource = global.EventSource;
  let source;
  global.EventSource = class { constructor() { source = this; } close() { this.closed = true; } };
  global.fetch = async () => Response.json(['/tmp/gradio/test/image.png']);
  try {
    const controller = new AbortController();
    const promise = runXray(new File(['synthetic'], 'image.png', { type: 'image/png' }), controller.signal);
    await new Promise(resolve => setImmediate(resolve));
    controller.abort();
    await assert.rejects(promise, /cancelled/);
    assert.equal(source.closed, true);
  } finally { global.fetch = previousFetch; global.EventSource = PreviousEventSource; }
});
