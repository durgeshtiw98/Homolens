const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {compilerOptions:{target:ts.ScriptTarget.ES2017,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText, filename);
const { markerHistory, chartDomain } = require('../app/lib/report/trend.ts');
const marker = (overrides={}) => ({code:'VITD',name:'Vitamin D',value:22,unit:'ng/mL',low:30,high:100,rangeSource:'report',status:'low',raw:'synthetic',sure:true,...overrides});
const report = (id,date,result) => ({id,date,fileName:`demo-${id}.pdf`,savedAt:date,results:result?[result]:[]});

test('history is sorted, limited to five and excludes missing, unconfirmed or different units', () => {
 const reports = Array.from({length:7},(_,i)=>report(String(i),`2026-0${i+1}-01`,marker({value:i+10})));
 reports.push(report('other','2026-08-01',marker({unit:'nmol/L'})),report('uncertain','2026-09-01',marker({sure:false})),report('missing','2026-10-01',null));
 const points=markerHistory(reports.reverse(),marker());
 assert.deepEqual(points.map(p=>p.id),['2','3','4','5','6']);
 assert.deepEqual(points.map(p=>p.result.value),[12,13,14,15,16]);
});

test('chart domain includes the latest printed range and handles a single result', () => {
 const points=markerHistory([report('a','2026-01-01',marker())],marker());
 const d=chartDomain(points);assert.ok(d.min<22);assert.ok(d.max>100);
 const noRange=marker({low:null,high:null,rangeSource:'none'});
 const one=chartDomain(markerHistory([report('b','2026-02-01',noRange)],noRange));
 assert.ok(one.min<22);assert.ok(one.max>22);assert.deepEqual(chartDomain([]),{min:0,max:1});
});

test('an older reference range is not applied to the latest report', () => {
 const old=report('a','2026-01-01',marker({high:1000}));
 const latest=report('b','2026-02-01',marker({low:null,high:null,rangeSource:'none',value:23}));
 const range=chartDomain(markerHistory([old,latest],marker()));
 assert.ok(range.max<100);
});

test('zero-only result uses nonnegative, distinct tick labels', () => {
 const {axisLabels}=require('../app/lib/report/trend.ts');
 const r=marker({value:0,low:null,high:null,rangeSource:'none'});
 const domain=chartDomain(markerHistory([report('z','2026-01-01',r)],r));
 const labels=axisLabels(domain.min,domain.max,0);
 assert.equal(domain.min,0);assert.equal(new Set(labels).size,4);assert.ok(labels.every(label=>label!=='-0'));
});

test('fractional values are not rounded to zero by a marker display preference', () => {
 const {fmtValue}=require('../app/lib/report/store.ts');
 assert.equal(fmtValue(.4,'%',0),'0.4');
});

test('the same report saved twice draws one point, but a different value on that date is kept', () => {
 const reports=[report('a','2026-01-01',marker({value:20})),report('b','2026-02-01',marker()),report('c','2026-02-01',marker()),report('d','2026-02-01',marker({value:25}))];
 assert.deepEqual(markerHistory(reports,marker()).map(p=>p.id),['a','b','d']);
});
