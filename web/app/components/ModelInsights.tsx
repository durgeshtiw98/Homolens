'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import sample from '../data/sample-report.json';

type Contribution = { feature: string; value: number; log_odds_contribution: number };
type Prediction = { model: string; test: string; status: 'research_prediction'|'skipped'|'insufficient_data'; probability?: number; reason?: string; feature_contributions?: Contribution[] };
type Response = { disclaimers: string[]; results: Prediction[] };
const url = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';
const names: Record<string,string> = { sugar:'Blood sugar', iron:'Blood & iron', cholesterol:'Heart & cholesterol', kidney:'Kidney' };
const labels: Record<string,string> = { age:'Age', female:'Sex input', bmi:'BMI', waist:'Waist', glucose_fasting:'Fasting glucose', glucose:'Glucose', hba1c:'HbA1c', triglycerides:'Triglycerides', hdl:'HDL', alt:'ALT', ast:'AST', uric_acid:'Uric acid', hemoglobin:'Hemoglobin', rbc:'RBC', hematocrit:'Hematocrit', mcv:'MCV', mch:'MCH', mchc:'MCHC', rdw:'RDW', platelets:'Platelets', wbc:'White blood cells', creatinine:'Creatinine', albumin:'Albumin', egfr:'eGFR' };
const units: Record<string,string> = { age:'years', waist:'cm', glucose_fasting:'mg/dL', glucose:'mg/dL', hba1c:'%', triglycerides:'mg/dL', hdl:'mg/dL', alt:'U/L', ast:'U/L', uric_acid:'mg/dL', hemoglobin:'g/dL', rbc:'million/µL', hematocrit:'%', mcv:'fL', mch:'pg', mchc:'g/dL', rdw:'%', platelets:'thousand/µL', wbc:'thousand/µL', creatinine:'mg/dL', albumin:'g/dL', egfr:'mL/min/1.73 m²' };

export default function ModelInsights({close}:{close:()=>void}) {
 const [data,setData]=useState<Response|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[omitLipids,setOmitLipids]=useState(false),[retry,setRetry]=useState(0);
 const dialog=useRef<HTMLDivElement>(null);
 const load = useCallback(async (signal:AbortSignal) => {
  setLoading(true);setError('');setData(null);
  const featureCodes:Record<string,string>={HGB:'hemoglobin',MCV:'mcv',RDW:'rdw',PLT:'platelets',GLU_F:'glucose_fasting',TG:'triglycerides',HDL:'hdl',ALT:'alt',CREA:'creatinine'};
  const features:Record<string,number>={};
  for(const result of sample.results){const feature=featureCodes[result.code];if(feature)features[feature]=result.code==='PLT'?result.value/1000:result.value}
  if(omitLipids){delete features.hdl;delete features.triglycerides}
  try {
   const response=await fetch(`${url.replace(/\/$/,'')}/v1/predict`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({age:sample.demo_patient.age,sex:sample.demo_patient.sex,features,recent_tests:[]}),signal,cache:'no-store'});
   if(!response.ok) throw new Error(`API returned ${response.status}`);
   const result:Response=await response.json();
   if(!Array.isArray(result.results)||!Array.isArray(result.disclaimers)) throw new Error('Invalid API response');
   setData(result);
  } catch(e) { if(!signal.aborted) setError(e instanceof Error?e.message:'Unable to reach the API'); }
  finally { if(!signal.aborted) setLoading(false) }
 },[omitLipids]);
 useEffect(()=>{const controller=new AbortController();void load(controller.signal);return()=>controller.abort()},[load,retry]);
 useEffect(()=>{const old=document.activeElement as HTMLElement|null;dialog.current?.focus();const key=(e:KeyboardEvent)=>{if(e.key==='Escape')close();if(e.key==='Tab'&&dialog.current){const items=dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),[href]');if(!items.length)return;const first=items[0],last=items[items.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current)){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}};window.addEventListener('keydown',key);return()=>{window.removeEventListener('keydown',key);old?.focus()}},[close]);
 return <motion.div className="modal-overlay" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onMouseDown={close}>
  <motion.div ref={dialog} className="model-modal" role="dialog" aria-modal="true" aria-labelledby="model-title" tabIndex={-1} onMouseDown={e=>e.stopPropagation()} initial={{opacity:0,scale:.95,y:20}} animate={{opacity:1,scale:1,y:0}} exit={{opacity:0,scale:.96,y:10}} transition={{duration:.25}}>
   <div className="model-header"><div><span className="model-kicker">HEALTHCHAIN RESEARCH · SYNTHETIC DEMO</span><h2 id="model-title">Model insights<span>.</span></h2></div><button className="model-close" aria-label="Close model insights" onClick={close}>×</button></div>
   <p className="model-intro">Live model outputs for Asha’s <strong>synthetic</strong> report. Research demonstration only—not a diagnosis, medical advice, or a clinical decision tool.</p>
   <label className="model-toggle"><input type="checkbox" checked={omitLipids} onChange={e=>setOmitLipids(e.target.checked)}/><span><strong>Simulate a report without lipid results</strong><small>Shows how the lipid model responds when those results are missing.</small></span></label>
   <div aria-live="polite" className="model-body">
    {loading&&<div className="model-state"><span className="model-spinner"/> Running the research models…</div>}
    {error&&<div className="model-state model-error"><strong>Models unavailable</strong><p>Couldn’t reach the research API ({error}). Start the API on <code>{url}</code>, then try again.</p><button onClick={()=>setRetry(n=>n+1)}>Try again</button></div>}
    {data&&<><div className="prediction-list">{data.results.map(r=><article className="prediction-card" key={r.model}><div className="prediction-title"><div><span>{names[r.model]||r.model}</span><h3>{r.test}</h3></div>{r.status==='research_prediction'&&typeof r.probability==='number'?<div className="prediction-score"><strong>{(r.probability*100).toFixed(1)}%</strong><small>model score</small></div>:<span className="prediction-skipped">{r.status==='skipped'?'Skipped':'Insufficient data'}</span>}</div>{r.status==='research_prediction'?<><p>Estimated likelihood of the model’s defined abnormal test result, not a diagnosis.</p>{r.feature_contributions&&r.feature_contributions.length>0&&<div className="prediction-reasons"><span>MODEL INPUTS WITH THE LARGEST CONTRIBUTIONS</span>{r.feature_contributions.map(c=><div key={c.feature}><strong>{labels[c.feature]||c.feature}</strong><span>{c.feature==='female'?(c.value===1?'female':'male'):`${Number(c.value.toFixed(2))}${units[c.feature]?` ${units[c.feature]}`:''}`}</span><small>{c.log_odds_contribution>=0?'↑':'↓'} model score</small></div>)}</div>}</>:<p>{r.reason}</p>}</article>)}</div><div className="model-disclaimers"><strong>About these outputs</strong><ul>{data.disclaimers.map(d=><li key={d}>{d}</li>)}<li>Feature contributions reflect the model, not causes. Scores for incomplete reports may be unreliable.</li></ul></div></>}
   </div>
  </motion.div>
 </motion.div>;
}
