import type { Result } from './parse';
import type { StoredReport } from './store';
import { RESULT_RULES as rules } from './result-rules';

type ReportContext = { ageAtReport?: number; sex?: 'female' | 'male'; fib4Eligible?: boolean };

/** Derived only from reviewed results; it never edits or resubmits a saved report. */
export function buildReportResult(report: StoredReport, history: StoredReport[] = [], context: ReportContext = {}) {
  const results = report.results.filter(r => r.code !== 'UACR'); // Blood only.
  const parserCurrent = report.parserVersion === 2;
  const confirmed = (code: string, unit: string) => parserCurrent ? results.find(r => r.code === code && r.unit === unit && r.sure && Number.isFinite(r.value)) : undefined;
  const values = results.map(r => ({
    code: r.code, name: r.name, value: r.value, unit: r.unit,
    reference_range: r.rangeSource === 'report' && r.sure ? { low: r.low, high: r.high, source: 'report' } : null,
    status: !parserCurrent || !r.sure || r.rangeSource !== 'report' ? 'unknown' : r.status === 'in' ? 'normal' : r.status,
    explanation: parserCurrent && r.sure ? 'Compare this measurement with the range printed on the report.' : 'The unit or value needs review.',
  }));
  const a1c = confirmed('HBA1C', '%');
  const clinical_scores: { id: string; status: string; value?: number; band?: string; note: string; source?: string }[] = [];
  if (a1c) clinical_scores.push({ id: 'hba1c', status: 'available', value: a1c.value,
    band: a1c.value < rules.hba1c.prediabetes ? 'below prediabetes range' : a1c.value < rules.hba1c.diabetes ? 'prediabetes range' : 'diabetes range',
    note: 'This is a test range, not a diagnosis; a clinician may need to confirm it.', source: rules.hba1c.url });
  else clinical_scores.push({ id: 'hba1c', status: 'unavailable', note: 'A confirmed HbA1c result is needed.' });

  const creatinine = confirmed('CREA', 'mg/dL');
  const age = context.ageAtReport;
  if (creatinine && creatinine.value > 0 && Number.isInteger(age) && age! >= rules.egfr.adultAge && age! <= rules.egfr.maximumAge && context.sex) {
    const params = rules.egfr[context.sex];
    const ratio = creatinine.value / params.k;
    const egfr = rules.egfr.coefficient * Math.min(ratio, 1) ** params.exponent * Math.max(ratio, 1) ** rules.egfr.highExponent * rules.egfr.ageFactor ** age! * params.factor;
    clinical_scores.push({ id: 'egfr', status: 'available', value: Math.round(egfr * 10) / 10,
      band: rules.egfr.bands.find(b => egfr >= b.min)?.label,
      note: 'An eGFR category alone does not diagnose or stage chronic kidney disease.', source: rules.egfr.url });
  } else clinical_scores.push({ id: 'egfr', status: 'unavailable', note: 'Confirmed creatinine, sex and age at the report date are needed.' });

  const ast = confirmed('AST', 'U/L'), alt = confirmed('ALT', 'U/L'), platelets = confirmed('PLT', '/uL');
  if (context.fib4Eligible && age !== undefined && age >= rules.fib4.minAge && age <= rules.fib4.maxAge && ast && alt && alt.value > 0 && platelets && platelets.value > 0) {
    const fib4 = age * ast.value / ((platelets.value / 1000) * Math.sqrt(alt.value));
    clinical_scores.push({ id: 'fib4', status: 'available', value: Math.round(fib4 * 100) / 100,
      band: fib4 < rules.fib4.low ? 'lower' : fib4 < rules.fib4.high ? 'indeterminate' : 'higher',
      note: 'FIB-4 requires the appropriate clinical context and is not a diagnosis.', source: rules.fib4.url });
  } else clinical_scores.push({ id: 'fib4', status: 'unavailable', note: 'Confirmed inputs and clinician-verified eligibility are needed.' });
  clinical_scores.push({ id: 'lipid_targets', status: 'unavailable', note: 'A guideline target depends on the person’s cardiovascular risk category.' });
  clinical_scores.push({ id: 'who_south_asia', status: 'unavailable', note: 'WHO risk charts need additional clinical inputs and eligibility checks.' });
  clinical_scores.push({ id: 'anemia_type', status: 'unavailable', note: 'Anemia classification requires clinical context and verified reference ranges.' });

  const patterns = rules.patterns.flatMap(rule => {
    const triggers = rule.required.map(([code, status]) => results.find(r => r.code === code && r.sure && r.rangeSource === 'report' && r.status === status));
    if (!parserCurrent || triggers.length < 2 || triggers.some(r => !r)) return [];
    return [{ id: rule.id, title: rule.title, values: triggers.map(r => ({ code: r!.code, value: r!.value, unit: r!.unit })),
      note: 'These findings can occur together for different reasons; they do not establish a diagnosis.', source: rule.url }];
  });
  const previous = history.filter(r => r.id !== report.id && r.date < report.date).sort((a,b) => b.date.localeCompare(a.date))[0];
  const trends = previous ? results.flatMap(r => {
    const p = previous.results.find(x => x.code === r.code && x.unit === r.unit && x.sure && Number.isFinite(x.value));
    if (!parserCurrent || previous?.parserVersion !== 2 || !p || !r.sure || !Number.isFinite(r.value)) return [];
    const delta = r.value - p.value;
    const crossedOut = p.rangeSource === 'report' && r.rangeSource === 'report' && p.status === 'in' && (r.status === 'high' || r.status === 'low');
    return [{ code: r.code, previous: p.value, current: r.value, unit: r.unit, change: delta,
      direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'unchanged',
      warning: crossedOut ? 'This result moved outside the range printed on the newer report.' : null,
      note: 'Changes require review alongside both reports and their reference ranges.' }];
  }) : [];
  const model_risk = ['sugar', 'iron', 'kidney'].map(model => {
    const prediction = parserCurrent ? report.analysis?.output.results.find(r => r.model === model) : undefined;
    return { model, status: prediction?.status ?? 'unavailable', probability: prediction?.probability ?? null,
      band: null, limited: true, drivers: (prediction?.feature_contributions ?? []).slice(0,3).map(c => ({ feature: rules.featureNames[c.feature] ?? c.feature, value: c.value, direction: c.log_odds_contribution > 0 ? 'increases model score' : c.log_odds_contribution < 0 ? 'decreases model score' : 'no change to model score' })),
      note: model === 'kidney' && prediction?.model_version === 'kidney_experimental_v1' ? 'Experimental kidney model; its accuracy on partial reports has not been established.' : model === 'kidney' ? 'The saved result may use the older kidney model or its version is unknown.' : 'Research output; calibration and bands for partial reports are not established.' };
  });
  return { values, clinical_scores, patterns, model_risk, trends,
    next_steps: [{ urgency: 'not_assessed', text: 'Discuss the report and any concerns with a qualified clinician.' }],
    confidence: { missing: [...(!parserCurrent ? ['This report predates the unit-reader fixes; re-upload and review it.'] : []), 'Report-specific clinical context and other tests may be missing.'], unconfirmed_units: results.filter(r => !r.sure || !parserCurrent).map(r => r.code),
      note: 'Wellness information, not a diagnosis. Discuss with a doctor.' } };
}
