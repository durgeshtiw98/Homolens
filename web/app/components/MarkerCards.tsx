'use client';

import type { Result } from '../lib/report/parse';
import { META } from '../lib/report/meta';
import { fmtValue, type StoredReport } from '../lib/report/store';
import { markerHistory } from '../lib/report/trend';

type Props = { results: Result[]; reports: StoredReport[]; report: StoredReport; active: string; onSelect: (code: string) => void };

const label = (item: Result) => item.status === 'in' ? 'In range' : item.status === 'low' ? 'Below range' : item.status === 'high' ? 'Above range' : 'No range';
const isOut = (item: Result) => item.status === 'low' || item.status === 'high';

/** Out-of-range results get a big card; everything else is a quiet chip. One picker for the page. */
export default function MarkerCards({ results, reports, report, active, onSelect }: Props) {
  const reportIndex = reports.findIndex(item => item.id === report.id);
  const availableReports = reportIndex >= 0 ? reports.slice(0, reportIndex + 1) : [report];
  const all = results.filter(item => item.sure && Number.isFinite(item.value));
  if (!all.length) return null;
  const flagged = all.filter(isOut);
  const rest = all.filter(item => !isOut(item));
  const value = (item: Result) => fmtValue(item.value, item.unit, META[item.code]?.dec ?? 1);

  return <section className="lx-marker-overview" aria-labelledby="marker-overview-title">
    <div className="lx-marker-overview-heading"><div><span className="lx-eyebrow">YOUR MARKERS</span><h2 id="marker-overview-title">{flagged.length ? 'Start here.' : 'Pick a marker.'}</h2></div></div>

    {flagged.length > 0 && <div className="lx-marker-cards mk-flagged">{flagged.map((item, index) => {
      const values = markerHistory(availableReports, item).map(point => point.result.value);
      const min = Math.min(...values), max = Math.max(...values);
      const yy = (v: number) => 45 - (max === min ? 20 : ((v - min) / (max - min)) * 35);
      const points = values.map((v, i) => `${5 + (i / (values.length - 1)) * 190},${yy(v)}`).join(' ');
      return <button key={item.code} type="button" className={`lx-marker-card ${item.status}${active === item.code ? ' is-selected' : ''}`} aria-pressed={active === item.code} onClick={() => onSelect(item.code)} style={{ animationDelay: `${index * 90}ms` }}>
        <span className="lx-marker-card-top"><span>{item.name}</span><span className={`lx-chip ${item.status}`}>{label(item)}</span></span>
        <span className="lx-marker-card-value">{value(item)} <small>{item.unit}</small></span>
        {values.length >= 2 && <svg className="lx-marker-spark" viewBox="0 0 200 50" preserveAspectRatio="none" aria-hidden="true"><polyline points={points} /><circle cx="195" cy={yy(values[values.length - 1])} r="3" /></svg>}
      </button>;
    })}</div>}

    {rest.length > 0 && <>
      {flagged.length > 0 && <p className="mk-rest-label">The rest{rest.every(item => item.status === 'in') ? ' · all in range' : ''}</p>}
      <div className="mk-chips" role="group" aria-label="Other markers">{rest.map((item, index) => (
        <button key={item.code} type="button" className={`mk-chip ${item.status}${active === item.code ? ' is-selected' : ''}`} aria-pressed={active === item.code} onClick={() => onSelect(item.code)} style={{ animationDelay: `${(flagged.length + index) * 40}ms` }}>
          <i aria-hidden="true" />
          <span>{item.name}</span>
          <b>{value(item)}<small> {item.unit}</small></b>
          <span className="lx-sr-only">{label(item)}</span>
        </button>
      ))}</div>
    </>}
  </section>;
}
