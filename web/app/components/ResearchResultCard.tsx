'use client';

import type { ResearchPrediction } from '../lib/report/store';

const labels: Record<string, string> = { age:'Age', female:'Sex input', bmi:'BMI', systolic_bp:'Systolic blood pressure', diastolic_bp:'Diastolic blood pressure', diabetes:'Diabetes status', hemoglobin:'Hemoglobin', rbc:'Red blood cells', hematocrit:'Hematocrit', mcv:'MCV', mch:'MCH', mchc:'MCHC', rdw:'RDW', platelets:'Platelets', wbc:'White blood cells', glucose_fasting:'Fasting glucose', glucose:'Glucose', hba1c:'HbA1c', triglycerides:'Triglycerides', hdl:'HDL', alt:'ALT', ast:'AST', uric_acid:'Uric acid', creatinine:'Creatinine', albumin:'Albumin', egfr:'eGFR' };
const units: Record<string, string> = { age:'years', hemoglobin:'g/dL', rbc:'million/µL', hematocrit:'%', mcv:'fL', mch:'pg', mchc:'g/dL', rdw:'%', platelets:'thousand/µL', wbc:'thousand/µL', glucose_fasting:'mg/dL', glucose:'mg/dL', hba1c:'%', triglycerides:'mg/dL', hdl:'mg/dL', alt:'U/L', ast:'U/L', uric_acid:'mg/dL', creatinine:'mg/dL', albumin:'g/dL', egfr:'mL/min/1.73 m²' };

export default function ResearchResultCard({ item }: { item: ResearchPrediction }) {
  const probability = item.probability;
  const valid = item.status === 'research_prediction' && typeof probability === 'number' && Number.isFinite(probability) && probability >= 0 && probability <= 1;
  const contributions = (item.feature_contributions ?? []).filter(c => Number.isFinite(c.value) && Number.isFinite(c.log_odds_contribution));
  const maxContribution = Math.max(0, ...contributions.map(c => Math.abs(c.log_odds_contribution)));
  return <article className="lx-model-result-card">
    <div><span>{item.model.toUpperCase()}</span><h3>{item.test}</h3></div>
    {valid ? <>
      <strong>{(probability * 100).toFixed(1)}% <small>research model score</small></strong>
      <div className="lx-model-score-chart" role="img" aria-label={`Research model score ${(probability * 100).toFixed(1)} percent on a scale from 0 to 100`}><span style={{ width: `${probability * 100}%` }} /></div>
      <div className="lx-model-score-scale" aria-hidden="true"><span>0%</span><span>100%</span></div>
      <p>Model estimate for its defined abnormal test result. Not a diagnosis; accuracy on incomplete reports is unverified.</p>
      {item.limited && <p>Limited result: missing {item.missing_inputs?.map(name => labels[name] ?? name).join(', ') || 'model inputs'}. Performance with these missing inputs has not been established.</p>}
      {contributions.length > 0 && <div className="lx-model-factors"><h4>Inputs affecting this score</h4><p>Bars compare the magnitude of these displayed contributions to this model’s output. They do not show medical causes.</p><ul>{contributions.map(c => {
        const direction = c.log_odds_contribution > 0 ? 'Increases' : c.log_odds_contribution < 0 ? 'Decreases' : 'No change to';
        const displayValue = c.feature === 'female' ? (c.value === 1 ? 'female' : 'male') : `${Number(c.value.toFixed(2))}${units[c.feature] ? ` ${units[c.feature]}` : ''}`;
        return <li key={c.feature}><div className="lx-model-factor-label"><span>{labels[c.feature] ?? c.feature}: {displayValue}</span><small>{direction} score</small></div><div className="lx-model-factor-track" aria-hidden="true"><span className={c.log_odds_contribution < 0 ? 'is-down' : 'is-up'} style={{ width: `${maxContribution ? Math.abs(c.log_odds_contribution) / maxContribution * 100 : 0}%` }} /></div></li>;
      })}</ul></div>}
    </> : <p><strong>{item.status === 'skipped' ? 'Skipped' : item.status === 'insufficient_data' ? 'Insufficient data' : 'Score unavailable'}</strong>{item.reason && ` · ${item.reason}`}</p>}
  </article>;
}
