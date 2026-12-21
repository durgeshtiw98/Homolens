const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { buildReportResult } = require('../app/lib/report/result-summary.ts');
const result = (code, value, unit, status='in', extra={}) => ({ code, name: code, value, unit, status, sure:true, low:1, high:10, rangeSource:'report', raw:'synthetic', ...extra });
const report = (results, id='one', date='2026-01-01') => ({ id, date, results, parserVersion:2, fileName:'synthetic', savedAt:'2026-01-01' });

for (const [value, band] of [[5.6,'below prediabetes range'],[5.7,'prediabetes range'],[6.49,'prediabetes range'],[6.5,'diabetes range']]) {
  test(`HbA1c ${value} has its own test range`, () => assert.equal(buildReportResult(report([result('HBA1C',value,'%')])).clinical_scores[0].band, band));
}

const patterns = [
  ['iron_pattern', [['HGB',10,'g/dL','low'], ['MCV',70,'fL','low'], ['FERR',8,'ng/mL','low']]],
  ['b12_pattern', [['HGB',10,'g/dL','low'], ['MCV',110,'fL','high'], ['B12',100,'pg/mL','low']]],
  ['kidney_values', [['CREA',2,'mg/dL','high'], ['UREA',80,'mg/dL','high']]],
  ['thyroid_lipid_values', [['TSH',10,'uIU/mL','high'], ['CHOL',250,'mg/dL','high']]],
  ['metabolic_values', [['GLU_F',120,'mg/dL','high'], ['TG',200,'mg/dL','high'], ['HDL',30,'mg/dL','low']]],
];
for (const [id, values] of patterns) {
  test(`${id} requires all confirmed abnormal values`, () => {
    assert.ok(buildReportResult(report(values.map(v => result(...v)))).patterns.some(p => p.id === id));
  });
  test(`${id} does not fire for an incomplete report`, () => {
    assert.ok(!buildReportResult(report(values.slice(0, 1).map(v => result(...v)))).patterns.some(p => p.id === id));
  });
}

test('eGFR needs the age at the report and sex', () => {
  const r=report([result('CREA',1,'mg/dL')]);
  assert.equal(buildReportResult(r).clinical_scores.find(s=>s.id==='egfr').status,'unavailable');
  assert.equal(buildReportResult(r,[],{ageAtReport:40,sex:'female'}).clinical_scores.find(s=>s.id==='egfr').status,'available');
});
test('FIB-4 requires eligibility, age and all three values', () => {
  const r=report([result('AST',40,'U/L'),result('ALT',40,'U/L'),result('PLT',200000,'/uL')]);
  assert.equal(buildReportResult(r,[],{ageAtReport:40}).clinical_scores.find(s=>s.id==='fib4').status,'unavailable');
  assert.equal(buildReportResult(r,[],{ageAtReport:40,fib4Eligible:true}).clinical_scores.find(s=>s.id==='fib4').status,'available');
});
test('unconfirmed units are excluded from scores and disclosed', () => {
  const data=buildReportResult(report([result('HBA1C',6.5,'%', 'high',{sure:false})]));
  assert.equal(data.clinical_scores[0].status,'unavailable');
  assert.deepEqual(data.confidence.unconfirmed_units,['HBA1C']);
});
test('trends require a previous comparable confirmed measurement', () => {
  const current=report([result('HGB',12,'g/dL')]);
  const old=report([result('HGB',11,'g/dL')],'old','2025-01-01');
  assert.equal(buildReportResult(current,[old]).trends[0].change,1);
  assert.deepEqual(buildReportResult(current).trends,[]);
});
test('the summary excludes urine ACR and does not invent a kidney risk score', () => {
  const data=buildReportResult(report([result('UACR',40,'mg/g')]));
  assert.deepEqual(data.values,[]);
  assert.equal(data.model_risk.find(r=>r.model==='kidney').probability,null);
});
test('a result without a printed reference range is not labelled normal', () => {
  assert.equal(buildReportResult(report([result('HGB',13,'g/dL','in',{rangeSource:'none'})])).values[0].status,'unknown');
});
test('legacy saved reports do not silently reuse uncertain parsed results', () => {
  const legacy = { ...report([result('HBA1C', 6.5, '%')]), parserVersion: undefined };
  const data = buildReportResult(legacy);
  assert.equal(data.clinical_scores[0].status, 'unavailable');
  assert.equal(data.values[0].status, 'unknown');
  assert.match(data.confidence.missing[0], /re-upload/i);
});
