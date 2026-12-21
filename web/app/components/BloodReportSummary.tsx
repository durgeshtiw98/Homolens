'use client';

import { useMemo } from 'react';
import type { StoredReport } from '../lib/report/store';
import { buildReportResult } from '../lib/report/result-summary';

/** A conservative, local summary. Values remain available for review in the report table. */
export default function BloodReportSummary({ report, reports }: { report: StoredReport; reports: StoredReport[] }) {
  const result = useMemo(() => buildReportResult(report, reports), [report, reports]);
  return <section className="db-reveal" aria-labelledby="blood-summary-title" style={{ marginBlock: '2rem' }}>
    <span className="lx-eyebrow">Blood report overview</span>
    <h2 id="blood-summary-title">Your report, together</h2>
    <p>{result.confidence.note} This overview is under development and does not assess urgency.</p>
    {report.parserVersion !== 2 && <p role="status">This report was saved before the unit-reader fixes. Re-upload the original and review its values to use this overview.</p>}
    {result.patterns.length > 0 && <div><h3>Values to discuss together</h3>
      {result.patterns.map(p => <p key={p.id}><strong>{p.title}.</strong> {p.note}</p>)}
    </div>}
    <div><h3>Calculations</h3>{result.clinical_scores.map(score => <p key={score.id}>
      <strong>{score.id === 'hba1c' ? 'HbA1c' : score.id === 'egfr' ? 'eGFR' : score.id === 'fib4' ? 'FIB-4' : score.id.replaceAll('_', ' ')}:</strong>{' '}
      {score.status === 'available' ? `${score.value} · ${score.band}. ` : ''}{score.note}
    </p>)}</div>
    <details><summary>View report summary JSON</summary>
      <p>Contains your report values. Share it only if you intend to share that information.</p>
      <pre style={{ overflowX: 'auto', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{JSON.stringify(result, null, 2)}</pre>
    </details>
  </section>;
}
