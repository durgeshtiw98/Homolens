'use client';

import Link from 'next/link';
import { useMemo, useRef } from 'react';
import { gsap, useGSAP, MOTION } from './gsap';
import { comparisonReports } from '../lib/report/compare';
import { fmtDate, fmtValue, useReports } from '../lib/report/store';
import { META } from '../lib/report/meta';

export default function Compare() {
  const root = useRef<HTMLElement>(null);
  const reports = useReports();
  const cards = useMemo(() => comparisonReports(reports ?? []), [reports]);

  useGSAP(() => {
    const motion = gsap.matchMedia();
    motion.add(MOTION, () => {
      gsap.timeline({ scrollTrigger: { trigger: '.lx-glass', start: 'top 85%', end: 'bottom 30%', scrub: .8 } })
        .fromTo('.lx-glass-a', { xPercent: -60, rotation: -18 }, { xPercent: 0, rotation: 0, ease: 'none' }, 0)
        .fromTo('.lx-glass-b', { xPercent: 60, rotation: 18 }, { xPercent: 0, rotation: 0, ease: 'none' }, 0);
    });
    return () => motion.revert();
  }, { scope: root });

  useGSAP(() => {
    if (reports === null) return;
    const motion = gsap.matchMedia();
    motion.add(MOTION, () => {
      gsap.from('.lx-cmp', { y: 50, autoAlpha: 0, stagger: .12, duration: .9, ease: 'expo.out', clearProps: 'transform,opacity,visibility', scrollTrigger: { trigger: '.lx-cmp-grid', start: 'top 80%' } });
    });
    return () => motion.revert();
  }, { scope: root, dependencies: [reports], revertOnUpdate: true });

  return <section ref={root} id="compare" className="lx-sec lx-compare">
    <div className="lx-wrap">
      <div className="lx-sec-head"><div><span className="lx-eyebrow">Compare</span><h2 className="lx-h2">Don’t guess. Compare.</h2></div><p className="lx-lead">Your confirmed reports, side by side. Select a report to explore its values and trends.</p></div>
      <div className="lx-glass" aria-hidden="true"><div className="lx-glass-a" /><div className="lx-glass-b" /></div>
      <div className="lx-cmp-grid" aria-live="polite">
        {reports === null ? <div className="lx-cmp lx-cmp-empty"><h3>Loading saved reports…</h3></div> : cards.length === 0 ? <div className="lx-cmp lx-cmp-empty"><span className="lx-cmp-tag">Your reports</span><h3>No saved reports yet.</h3><p>Upload and confirm a report to see it here.</p><Link href="/upload" className="lx-cmp-link">Upload a report ↗</Link></div> : <>
          {cards.map(({ report, markers, inRange, assessed, outside, unknown, latest, shared }) => <article key={report.id} className={`lx-cmp${latest ? ' is-best' : ''}`}>
            <div className="lx-cmp-head"><span>{fmtDate(report.date)}</span><span className={`lx-cmp-tag${latest ? ' on' : ''}`}>{latest ? 'Latest' : 'Saved report'}</span></div>
            <h3>{report.fileName}</h3>
            <div className="lx-cmp-big"><b>{assessed ? inRange : '—'}</b><span>{assessed ? ` / ${assessed} assessed in range` : 'no range status'}</span></div>
            <small className="lx-cmp-sub">{unknown ? `${unknown} confirmed marker${unknown === 1 ? '' : 's'} without a range status` : 'confirmed markers with a range status'}</small>
            <div className="lx-cmp-markers"><span className="lx-cmp-marker-label">{shared && cards.length > 1 ? 'SHARED MARKERS' : 'SAVED MARKERS'}</span>
              {markers.length ? markers.map(marker => <div key={marker.code} className="lx-cmp-row"><span>{marker.name}</span><span>{fmtValue(marker.value, marker.unit, META[marker.code]?.dec ?? 1)} {marker.unit}</span><small className={`lx-cmp-marker-status ${marker.status}`}>{marker.status === 'in' ? 'In range' : marker.status === 'low' ? 'Below range' : marker.status === 'high' ? 'Above range' : 'No range status'}</small></div>) : <p>No confirmed numeric markers available.</p>}
            </div>
            <div className="lx-cmp-flags"><span>Outside range or flagged</span><b>{outside}</b></div>
            <Link href={`/dashboard?report=${encodeURIComponent(report.id)}`} className="lx-cmp-link">View report <span aria-hidden="true">↗</span></Link>
          </article>)}
          {cards.length < 3 && <div className="lx-cmp lx-cmp-empty"><span className="lx-cmp-tag">Add a report</span><h3>Keep your history together.</h3><p>Confirm another report to compare it with the ones saved in this browser.</p><Link href="/upload" className="lx-cmp-link">Upload a report ↗</Link></div>}
        </>}
      </div>
      {cards.length > 0 && <p className="lx-cmp-note">Reports are saved in this browser. Counts reflect each report’s assessed markers; the panels and ranges may differ.</p>}
    </div>
  </section>;
}
