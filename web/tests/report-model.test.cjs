const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2017,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,filename);
const {modelInputs}=require('../app/lib/report/model-input.ts');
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
