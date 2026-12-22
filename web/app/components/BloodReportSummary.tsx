'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { StoredReport } from '../lib/report/store';
import { buildReportResult } from '../lib/report/result-summary';

const TITLES: Record<string, string> = { hba1c: 'HbA1c', egfr: 'Kidney filtration (eGFR)', fib4: 'Liver fibrosis score (FIB-4)' };
const NEEDS: Record<string, string[]> = { hba1c: ['HBA1C'], egfr: ['CREA'], fib4: ['AST', 'ALT', 'PLT'] };
const NAMES: Record<string, string> = { HBA1C: 'HbA1c', CREA: 'creatinine', AST: 'AST', ALT: 'ALT', PLT: 'platelets' };

/** What can be worked out from this report. Shows only what applies; the rest is one tap away. */
export default function BloodReportSummary({ report, reports, hasFile }: { report: StoredReport; reports: StoredReport[]; hasFile: boolean }) {
  const result = useMemo(() => buildReportResult(report, reports), [report, reports]);
  const [copied, setCopied] = useState(false);
  const old = report.parserVersion !== 2;
  const ready = result.clinical_scores.filter((s) => s.status === 'available');
  const missing = result.clinical_scores.filter((s) => s.status !== 'available' && NEEDS[s.id]).map((s) => {
    const absent = NEEDS[s.id].filter((code) => !report.results.some((r) => r.code === code)).map((code) => NAMES[code]);
    return { id: s.id, why: s.id === 'hba1c' && absent.length ? 'This test is not on this report.' : absent.length ? `Needs ${absent.join(' and ')}, not on this report.` : old ? 'Needs this report to be checked again first.' : 'Needs details this app does not collect yet, such as your age on the report date.' };
  });

  async function copy() {
    try { await navigator.clipboard.writeText(JSON.stringify(result, null, 2)); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    catch { /* clipboard can be blocked */ }
  }

  return (
    <section className="rs" aria-label="Report check and calculations">
      {old && (
        <div className="rs-notice" role="status">
          <div>
            <b>Check this report once more</b>
            <p>It was saved before a fix to how units are read. Your numbers are still shown, but patterns and calculations stay off until you confirm them.</p>
          </div>
          {hasFile
            ? <Link href={`/upload?reread=${encodeURIComponent(report.id)}`} className="lx-btn lx-btn-primary">Read again</Link>
            : <Link href="/upload" className="lx-btn lx-btn-ghost">Upload it again</Link>}
        </div>
      )}
      {(ready.length > 0 || result.patterns.length > 0) && (
        <div className="rs-grid">
          {ready.map((s) => <article key={s.id}><span>{TITLES[s.id] ?? s.id}</span><strong>{s.value}{s.id === 'hba1c' ? '%' : ''}</strong><b>{s.band}</b><p>{s.note}</p></article>)}
          {result.patterns.map((p) => <article key={p.id}><span>Seen together</span><b>{p.title}</b><p>{p.note}</p></article>)}
        </div>
      )}
      {missing.length > 0 && (
        <details className="rs-more">
          <summary>Calculations not available for this report <span>{missing.length}</span></summary>
          <dl>{missing.map((m) => <div key={m.id}><dt>{TITLES[m.id]}</dt><dd>{m.why}</dd></div>)}</dl>
          <p>For information only, not a diagnosis. <button type="button" className="lx-linkbtn" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy report data'}</button></p>
        </details>
      )}
    </section>
  );
}
