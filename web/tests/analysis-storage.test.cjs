const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, filename);
require('fake-indexeddb/auto');
const { listXrays, saveXray, deleteXray } = require('../app/xray/storage.ts');
const { saveReport, loadReports, saveReportAnalysis, clearReportAnalysis, deleteReport } = require('../app/lib/report/store.ts');
const { saveReportFile, loadReportFile } = require('../app/lib/report/files.ts');

test('X-ray storage retains multiple image-backed analyses and deletes the selected one', async () => {
  const make = id => ({ id, savedAt: `2026-12-${id === 'a' ? '01' : '02'}T00:00:00Z`, fileName: `${id}.png`, file: new Blob(['image'], { type: 'image/png' }), result: { classification: 'Normal', normal: 80, pneumonia: 20 }, visualization: new Blob(['visual'], { type: 'image/png' }) });
  await saveXray(make('a')); await saveXray(make('b'));
  const rows = await listXrays();
  assert.deepEqual(rows.map(row => row.id), ['b', 'a']);
  assert.equal(await rows[0].file.text(), 'image');
  assert.equal(await rows[0].visualization.text(), 'visual');
  await deleteXray('a');
  assert.deepEqual((await listXrays()).map(row => row.id), ['b']);
  await deleteXray('b');
});

test('blood report files and model results persist with their report and are removed with it', async () => {
  const previousLocalStorage = global.localStorage, previousWindow = global.window;
  const values = new Map();
  global.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  global.window = { dispatchEvent: () => true };
  try {
    const report = saveReport({ fileName: 'synthetic.pdf', date: '2026-12-01', results: [] });
    await saveReportFile(report.id, new Blob(['synthetic report'], { type: 'application/pdf' }));
    const output = { results: [{ model: 'iron', test: 'ferritin', status: 'research_prediction', probability: 0.2 }], disclaimers: ['Research only'] };
    saveReportAnalysis(report.id, output);
    assert.deepEqual(loadReports()[0].analysis.output, output);
    assert.equal(await (await loadReportFile(report.id)).text(), 'synthetic report');
    clearReportAnalysis(report.id);
    assert.equal(loadReports()[0].analysis, undefined);
    saveReportAnalysis(report.id, output);
    await deleteReport(report.id);
    assert.deepEqual(loadReports(), []);
    assert.equal(await loadReportFile(report.id), null);
  } finally { global.localStorage = previousLocalStorage; global.window = previousWindow; }
});
