const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, filename);
const { converse, isStop, isEcho, findMarker } = require('../app/lib/voice/converse.ts');
const { buildSummary } = require('../app/lib/report/summary.ts');
const { createEars } = require('../app/lib/voice/ears.ts');

const row = (code, name, value, low, high, unit = '%') => ({ code, name, value, unit, low, high, rangeSource: 'report', sure: true, status: low === null ? 'unknown' : value < low ? 'low' : value > high ? 'high' : 'in' });
const older = { id: 'a', fileName: 'a', date: '2026-08-04', savedAt: '', results: [row('HGB', 'Hemoglobin', 12.2, 11, 15, 'g/dL'), row('NEUT', 'Neutrophils', 48, 50, 70)] };
const newer = { id: 'b', fileName: 'b', date: '2026-12-07', savedAt: '', results: [row('HGB', 'Hemoglobin', 11.6, 11, 15, 'g/dL'), row('NEUT', 'Neutrophils', 55, 50, 70), row('PLT', 'Platelets', 215000, 150000, 450000, '/uL')] };
const reports = [older, newer];
const ctx = (last = null, report = newer) => ({ report, reports, summary: buildSummary(report, reports, {}), last });
const ask = (q, last, report) => converse(q, ctx(last, report));
const words = (s) => s.split(/\s+/).length;

test('a greeting gets a greeting, not a report', () => {
  for (const q of ['hello', 'Hi!', 'hey there', 'Hello Hemolens', 'good morning']) {
    const r = ask(q);
    assert.ok(words(r.text) <= 8, r.text);
    assert.doesNotMatch(r.text, /\d/);
  }
  assert.ok(words(ask('thank you').text) <= 3);
});

test('a greeting followed by a question answers the question', () => assert.match(ask('hey what about hemoglobin').text, /^Hemoglobin is 11\.6/));

test('every reply stays short', () => {
  for (const q of ['what about hemoglobin', 'is anything out of range', 'what changed', 'what should i watch', 'what should i ask my doctor', 'help', 'why is my hemoglobin low', 'what does hemoglobin mean', 'is my report ok', 'blah blah']) {
    for (const report of reports) { const r = ask(q, null, report); assert.ok(r.text && words(r.text) <= 36, `${q}: ${r.text}`); }
  }
});

test('follow-up questions remember the last marker', () => {
  const first = ask('tell me about hemoglobin');
  assert.equal(first.code, 'HGB');
  assert.match(ask('has it changed', first.code).text, /went down from 12\.2 to 11\.6/);
  assert.match(ask('why is it like that', first.code).text, /doctor/);
});

test('markers are matched by whole name, everyday word or small mishearing, never by stray letters', () => {
  assert.equal(findMarker('what about my haemoglobin', newer), 'HGB');
  assert.equal(findMarker('how is the platelet', newer), 'PLT');
  assert.equal(findMarker('hemoglobine please', newer), 'HGB');
  assert.equal(findMarker('hello can you talk to me', newer), null);
  assert.equal(findMarker('is it almost fast enough', newer), null);
  assert.match(ask('what is my vitamin d').text, /isn’t on this report/);
});

test('out of range and change answers come from the report', () => {
  assert.match(ask('is anything out of range').text, /Nothing is out of range/);
  assert.match(ask('is anything out of range', null, older).text, /Neutrophils at 48%, low/);
  assert.match(ask('what changed').text, /Neutrophils moved back into range/);
});

test('stop words stop, but ordinary questions containing them do not', () => {
  for (const q of ['stop', 'Stop!', 'okay stop', 'please stop talking', 'be quiet', 'wait']) assert.ok(isStop(q), q);
  for (const q of ['should i stop my tablets', 'what can wait until next time']) assert.ok(!isStop(q), q);
  assert.equal(ask('stop').action, 'stop');
  assert.equal(ask('stop listening').action, 'end');
});

test('advice and emergencies are handed on, not answered', () => {
  assert.match(ask('what medicine should i take').text, /can’t advise/);
  assert.match(ask('i have chest pain').text, /emergency/);
});

test('the assistant does not answer its own voice', () => {
  const speaking = 'Hemoglobin is 11.6, in range. The range is 11 to 15.';
  assert.ok(isEcho('hemoglobin is 11.6 in range', speaking));
  assert.ok(!isEcho('what about platelets', speaking));
});

class FakeMic {
  constructor() { FakeMic.all.push(this); }
  start() { this.running = true; }
  stop() { this.running = false; }
  hear(text, isFinal = true) { this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal })] }); }
}
FakeMic.all = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ears = (options) => {
  FakeMic.all = []; const log = [];
  const e = createEars(FakeMic, { onReady() {}, onInterim: (t) => log.push(['interim', t]), onFinal: (t) => log.push(['final', t]), onOff: (r) => log.push(['off', r]) }, { lang: 'en-US', settle: 10, idle: 200, restart: 5, ...options });
  return { e, log, mic: () => FakeMic.all.at(-1), finals: () => log.filter((x) => x[0] === 'final').map((x) => x[1]) };
};

test('the microphone stays open for the next question, even when the browser closes it', async () => {
  const { e, mic, finals } = ears();
  e.start(); mic().hear('hello'); await wait(25);
  mic().onend(); await wait(15);
  assert.equal(FakeMic.all.length, 2);
  mic().hear('what changed'); await wait(25);
  assert.deepEqual(finals(), ['hello', 'what changed']);
  e.stop();
});

test('a sentence split by a breath arrives as one question', async () => {
  const { e, mic, finals } = ears();
  e.start(); mic().hear('what about'); mic().hear('hemoglobin'); await wait(25);
  assert.deepEqual(finals(), ['what about hemoglobin']);
  e.stop();
});

test('the microphone turns off when asked, when blocked and after long silence', async () => {
  let s = ears(); s.e.start(); s.e.stop();
  assert.deepEqual(s.log.at(-1), ['off', 'user']); assert.equal(s.e.on, false);
  s = ears(); s.e.start(); s.mic().onerror({ error: 'not-allowed' });
  assert.deepEqual(s.log.at(-1), ['off', 'blocked']);
  s = ears({ idle: 20 }); s.e.start(); await wait(35);
  assert.deepEqual(s.log.at(-1), ['off', 'idle']);
});

test('plural test names read naturally', () => {
  const r = ask('what about platelets');
  assert.match(r.text, /^Platelets are 215,000/);
  assert.ok(r.chips.includes('What do Platelets do?'));
  assert.match(ask('what about hemoglobin').text, /^Hemoglobin is/);
});
