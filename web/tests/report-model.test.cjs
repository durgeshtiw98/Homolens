const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2017,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,filename);
const {modelInputs}=require('../app/lib/report/model-input.ts');
const {parseLine}=require('../app/lib/report/parse.ts');
const result=(code,value,unit,extra={})=>({code,name:code,value,unit,sure:true,...extra});
test('maps only confirmed canonical values with count conversions and skips existing tests',()=>{
 const value=modelInputs([result('HGB',11.6,'g/dL'),result('PLT',298000,'/uL'),result('WBC',6190,'/uL'),result('MCV',79,'fL'),result('HBA1C',5.9,'%'),result('FERR',12,'ng/mL'),result('LDL',130,'mg/dL'),result('UACR',15,'mg/g'),result('CREA',1,'µmol/L'),result('RDW',15,'%',{sure:false})]);
 assert.deepEqual(value.features,{hemoglobin:11.6,platelets:298,wbc:6.19,mcv:79,hba1c:5.9});
 assert.deepEqual(new Set(value.recent_tests),new Set(['hba1c','ferritin','lipid_panel','uacr']));
 assert.deepEqual(value.omitted,['CREA','RDW']);
});
test('no unknown marker or report text is sent as a feature',()=>{
 assert.deepEqual(modelInputs([result('TSH',3,'uIU/mL'),result('VITD',22,'ng/mL')]).features,{});
});

test('Indian and SI report units become the units used for NHANES model inference',()=>{
 const lines=['Hemoglobin 11.6 g/dL','WBC 7350 cells/cumm','Platelets 2.5 lakh/cumm',
  'Creatinine 88.4 umol/L','Glucose 5 mmol/L','Triglycerides 1 mmol/L','Albumin 40 g/L'];
 const parsed=lines.map(parseLine);
 assert.ok(parsed.every(r=>r && r.sure));
 const f=modelInputs(parsed).features;
 assert.equal(f.hemoglobin,11.6);
 assert.ok(Math.abs(f.wbc-7.35)<1e-9);
 assert.equal(f.platelets,250);
 assert.equal(f.creatinine,1);
 assert.ok(Math.abs(f.glucose-90.091)<0.001);
 assert.equal(f.triglycerides,88.57);
 assert.equal(f.albumin,4);
});

test('count formats require an unambiguous volume and missing units do not enter inference',()=>{
 assert.equal(parseLine('Platelets 2.5 lakh/mL'),null);
 assert.equal(parseLine('Platelets 2.5 lakh'),null);
 assert.equal(modelInputs([parseLine('Hemoglobin 11.6')]).features.hemoglobin,undefined);
 const parsed=parseLine('WBC 7.35 1000 cells/uL');
 assert.equal(parsed?.value,7350);
 assert.ok(Math.abs(modelInputs([parsed]).features.wbc-7.35)<1e-9);
 const afterRange=parseLine('WBC 7.35 4 - 11 1000 cells/uL');
 assert.equal(afterRange?.value,7350);
 assert.equal(afterRange?.low,4000);
 assert.equal(afterRange?.high,11000);
 assert.equal(parseLine('Creatinine <0.1 mg/dL'),null);
});
