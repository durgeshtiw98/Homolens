import type { Result } from './parse';

type RecentTest = 'hba1c'|'ferritin'|'lipid_panel'|'uacr';
const mappings:Record<string,{key:string;unit:string;factor?:number}> = {
 HGB:{key:'hemoglobin',unit:'g/dL'}, RBC:{key:'rbc',unit:'million/uL'}, HCT:{key:'hematocrit',unit:'%'},
 MCV:{key:'mcv',unit:'fL'}, MCH:{key:'mch',unit:'pg'}, MCHC:{key:'mchc',unit:'g/dL'}, RDW:{key:'rdw',unit:'%'},
 PLT:{key:'platelets',unit:'/uL',factor:.001}, WBC:{key:'wbc',unit:'/uL',factor:.001},
 GLU_F:{key:'glucose_fasting',unit:'mg/dL'}, GLU_R:{key:'glucose',unit:'mg/dL'}, HBA1C:{key:'hba1c',unit:'%'},
 TG:{key:'triglycerides',unit:'mg/dL'}, HDL:{key:'hdl',unit:'mg/dL'}, ALT:{key:'alt',unit:'U/L'}, AST:{key:'ast',unit:'U/L'},
 URIC:{key:'uric_acid',unit:'mg/dL'}, CREA:{key:'creatinine',unit:'mg/dL'}, ALB:{key:'albumin',unit:'g/dL'},
};

/** Map only reviewed, recognized canonical units; do not pass raw report text or identity. */
export function modelInputs(results:Result[]) {
 const features:Record<string,number>={}, recent=new Set<RecentTest>(), omitted:string[]=[];
 for(const result of results){
  if(result.code==='HBA1C')recent.add('hba1c');
  if(result.code==='FERR')recent.add('ferritin');
  if(result.code==='UACR')recent.add('uacr');
  if(['CHOL','HDL','LDL','TG','VLDL'].includes(result.code))recent.add('lipid_panel');
  const m=mappings[result.code]; if(!m)continue;
  if(!result.sure||result.unit!==m.unit||!Number.isFinite(result.value)){omitted.push(result.name);continue}
  features[m.key]=result.value*(m.factor??1);
 }
 return {features,recent_tests:Array.from(recent),omitted};
}
