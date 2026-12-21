'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { memorySeries } from '../lib/report/memory';
import { chartDomain } from '../lib/report/trend';
import { fmtDate, fmtValue, useReports } from '../lib/report/store';
import { META } from '../lib/report/meta';

export default function Memory() {
  const reports = useReports();
  const [selected, setSelected] = useState('');
  const series = useMemo(() => memorySeries(reports ?? []), [reports]);
  const current = series.find(item => item.key === selected) ?? series[0];
  const points = current?.points ?? [];
  const first = points[0];
  const latest = points[points.length - 1];
  const unit = current?.marker.unit ?? '';
  const decimals = current ? META[current.marker.code]?.dec ?? 1 : 1;
  const format = (value: number) => fmtValue(value, unit, decimals);
  const domain = chartDomain(points);
  const x = (i: number) => points.length === 1 ? 390 : 32 + (i / (points.length - 1)) * 736;
  const y = (value: number) => 24 + ((domain.max - value) / (domain.max - domain.min)) * 188;
  const positions = points.map((point, i) => [x(i), y(point.result.value)] as const);
  const latestResult = latest?.result;
  const hasRange = latestResult?.rangeSource === 'report' && latestResult.low !== null && latestResult.high !== null && latestResult.high > latestResult.low;
  const delta = first && latest ? latest.result.value - first.result.value : 0;
  const path = positions.map(([px, py], i) => `${i ? 'L' : 'M'}${px},${py}`).join(' ');

  return <section id="memory" className="lx-memory hm-memory" aria-labelledby="memory-title">
    <div className="lx-wrap">
      <div className="hm-head"><div><span className="lx-eyebrow">Report memory</span><h2 id="memory-title" className="lx-h2">Every report makes<br /><span className="lx-dim">your history sharper.</span></h2><p className="lx-lead">Follow confirmed results from reports saved in this browser and discuss changes with your doctor.</p></div>
        {series.length > 0 && <label className="hm-select">Choose a marker<select className="lx-input" value={current.key} onChange={event => setSelected(event.target.value)}>{series.map(item => <option key={item.key} value={item.key}>{item.marker.name} · {item.marker.unit}</option>)}</select></label>}
      </div>
      {reports === null ? <p className="hm-empty" role="status">Loading saved reports…</p> : !current ? <div className="hm-empty"><h3>No confirmed results yet.</h3><p>Upload and review a blood report to see its values here.</p><Link href="/upload" className="lx-btn lx-btn-ghost">Upload a report ↗</Link></div> : <>
        <div className="hm-layout">
          <div className="hm-chart"><div className="hm-chart-head"><div><span className="lx-eyebrow">CONFIRMED REPORT HISTORY</span><h3>{current.marker.name} <span>· last {points.length} {points.length === 1 ? 'report' : 'reports'}</span></h3></div><Link href={`/dashboard?report=${encodeURIComponent(latest.id)}`}>Open latest report ↗</Link></div>
            <p>Results in {unit}. Reports are equally spaced; dates show when each result was recorded.</p>
            <svg className="hm-svg" viewBox="0 0 800 240" role="img" aria-label={`${current.marker.name}: ${points.map(point => `${fmtDate(point.date)}, ${format(point.result.value)} ${unit}`).join('; ')}`}>
              <defs><linearGradient id="memory-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#6bf0b0" stopOpacity=".2"/><stop offset="1" stopColor="#6bf0b0" stopOpacity="0"/></linearGradient></defs>
              {[0, 1, 2].map(i => <line key={i} x1="32" x2="768" y1={24 + i * 94} y2={24 + i * 94} stroke="rgba(255,255,255,.09)"/>)}
              {hasRange && <rect x="32" width="736" y={y(latestResult.high!)} height={y(latestResult.low!) - y(latestResult.high!)} fill="rgba(107,240,176,.08)"/>}
              {positions.length > 1 && <><path d={`${path} L${positions[positions.length - 1][0]},212 L${positions[0][0]},212 Z`} fill="url(#memory-area)"/><path d={path} fill="none" stroke="#6bf0b0" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/></>}
              {positions.map(([px, py], i) => <circle key={points[i].id} cx={px} cy={py} r="6" fill="#0b0c0e" stroke="#6bf0b0" strokeWidth="3"/>)}
            </svg>
            <div className="hm-points">{points.map(point => <Link key={point.id} href={`/dashboard?report=${encodeURIComponent(point.id)}`}><span>{fmtDate(point.date)}</span><strong>{format(point.result.value)} <small>{unit}</small></strong></Link>)}</div>
            <p className="hm-foot">{hasRange ? 'Shaded area shows the latest report’s printed reference range; ranges can differ between labs.' : 'No complete reference range was printed on the latest report.'} Verify values and dates against each report.</p>
          </div>
          <div className="hm-cards"><div className="lx-mcard"><div className="lx-mcard-label">{current.marker.name} · latest</div><div className="lx-mcard-val">{format(latest.result.value)} <small>{unit}</small></div><p>{fmtDate(latest.date)}</p></div><div className="lx-mcard"><div className="lx-mcard-label">Change across {points.length} {points.length === 1 ? 'report' : 'reports'}</div>{points.length > 1 ? <><div className="lx-mcard-val">{delta > 0 ? '+' : delta < 0 ? '−' : ''}{format(Math.abs(delta))} <small>{unit}</small></div><p>Since {fmtDate(first.date)}</p></> : <p>Add another report with this marker to see a change.</p>}</div><div className="lx-mcard"><div className="lx-mcard-label">About this view</div><p>Only confirmed results with matching units are compared. Values shown are not a diagnosis.</p></div></div>
        </div>
      </>}
    </div>
  </section>;
}
