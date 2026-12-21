const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { createSpeechQueue } = require('../app/lib/voice/speech-queue.ts');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

test('stopping before playback prevents a queued utterance from speaking', async () => {
  const spoken = [];
  const queue = createSpeechQueue({ cancel() {}, speak(value) { spoken.push(value); } }, 5);
  queue.speak('old response'); queue.stop();
  await wait(20);
  assert.deepEqual(spoken, []);
});

test('a new response replaces the previous one and is spoken only once', async () => {
  const spoken = [];
  const queue = createSpeechQueue({ cancel() {}, speak(value) { spoken.push(value); } }, 5);
  queue.speak('old response'); queue.speak('new response');
  await wait(20);
  assert.deepEqual(spoken, ['new response']);
  await wait(20);
  assert.deepEqual(spoken, ['new response']);
});
