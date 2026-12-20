'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../landing/landing.css';
import '../landing/app.css';
import AppNav from '../landing/AppNav';
import { gsap, SplitText, useGSAP, MOTION } from '../landing/gsap';
import { Arrow, Drop } from '../landing/ui';
import TrendChart from '../components/TrendChart';
import ReportLine from '../components/ReportLine';
import ReportModelPanel from '../components/ReportModelPanel';
import { markerHistory } from '../lib/report/trend';
import { META, CATEGORIES, type Category } from '../lib/report/meta';
import type { Result } from '../lib/report/parse';
import { clearReports, deleteReport, fmtDate, fmtValue, useReports, type StoredReport } from '../lib/report/store';
import { loadReportFile } from '../lib/report/files';

type Filter = 'all' | 'outside' | Category;

const outside = (r: Result) => r.status === 'low' || r.status === 'high';
const dec = (r: Result) => META[r.code]?.dec ?? 1;
const statusLabel = (r: Result) => (r.status === 'in' ? 'In range' : r.status === 'low' ? 'Below range' : r.status === 'high' ? 'Above range' : 'No range');

/** Where a value sits on a track that shows the range with some room either side (0..100). */
function scale(r: Result) {
  const lo = r.low ?? (r.high !== null ? 0 : r.value * 0.5);
  const hi = r.high ?? (r.low !== null ? r.low * 2 : r.value * 1.5);
  const span = Math.max(hi - lo, Math.abs(hi) * 0.01, 1e-6);
  const min = Math.min(lo - span * 0.35, r.value - span * 0.1);
  const max = Math.max(hi + span * 0.35, r.value + span * 0.1);
  const at = (v: number) => ((v - min) / (max - min)) * 100;
  return { at, band: r.low !== null || r.high !== null ? [at(r.low ?? min), at(r.high ?? max)] : null, min, max };
}

function questions(r: Result): string[] {
  if (!outside(r)) return [];
  const dir = r.status === 'high' ? 'higher' : 'lower';
  const q = [`My ${r.name} was ${dir} than the range. What could explain that for me?`, `Should my ${r.name} be checked again, and when?`];
  if (['GLU_F', 'GLU_R', 'TG', 'CHOL', 'LDL'].includes(r.code)) q.push('Does it matter whether I was fasting before this test?');
  return q;
}

export default function ResultsPage() {
  const reports = useReports();
  const root = useRef<HTMLDivElement>(null);
  const [rid, setRid] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [sel, setSel] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showModels, setShowModels] = useState(false);
  const [originalFile, setOriginalFile] = useState<{ id: string; url: string } | null>(null);
  const [storageError, setStorageError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const closeModels = useCallback(() => setShowModels(false), []);

  useEffect(() => { const id = new URLSearchParams(window.location.search).get('report'); if (id) setRid(id); }, []);

  const report: StoredReport | null = useMemo(() => {
    if (!reports?.length) return null;
    return reports.find((r) => r.id === rid) ?? reports[reports.length - 1];
  }, [reports, rid]);
  const originalUrl = report && originalFile?.id === report.id ? originalFile.url : '';

  useEffect(() => {
    let cancelled = false; let url = '';
    setOriginalFile(null); setStorageError('');
    if (report) void loadReportFile(report.id).then(file => {
      if (!cancelled && file) { url = URL.createObjectURL(file); setOriginalFile({ id: report.id, url }); }
    }).catch(() => { if (!cancelled) setStorageError('Could not access the original file in this browser.'); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [report?.id]);

  const prev = useMemo(() => {
    if (!reports || !report) return null;
    const i = reports.findIndex((r) => r.id === report.id);
    return i > 0 ? reports[i - 1] : null;
  }, [reports, report]);

  const sorted = useMemo(() => {
    if (!report) return [];
    const order = (r: Result) => (outside(r) ? 0 : r.status === 'unknown' ? 1 : 2);
    return [...report.results].sort((a, b) => order(a) - order(b) || CATEGORIES.indexOf(META[a.code]?.cat) - CATEGORIES.indexOf(META[b.code]?.cat));
  }, [report]);

  const cats = useMemo(() => CATEGORIES.filter((c) => sorted.some((r) => META[r.code]?.cat === c)), [sorted]);
  const shown = sorted.filter((r) => (filter === 'all' ? true : filter === 'outside' ? outside(r) : META[r.code]?.cat === filter));
  const active = sorted.find((r) => r.code === sel) ?? sorted.find((r) => r.code === 'HGB') ?? sorted[0] ?? null;

  useEffect(() => { setFilter('all'); }, [report?.id]);

  const outCount = sorted.filter(outside).length;
  const inCount = sorted.filter((r) => r.status === 'in').length;
  const changed = prev
    ? sorted.filter((r) => {
        const p = prev.results.find((x) => x.code === r.code);
        return p && p.status !== r.status;
      }).length
    : null;
  const allQs = sorted.flatMap((r) => questions(r).slice(0, 1));

  // Confirmed values only, in comparable canonical units, from the most recent reports.
  const history = useMemo(() => reports && active ? markerHistory(reports, active) : [], [reports, active]);

  // page entrance
  useGSAP(
    () => {
      if (!report) {
        gsap.from('.lx-empty > *', { y: 24, autoAlpha: 0, stagger: 0.08, duration: 0.9, ease: 'expo.out' });
        return;
      }
      const mm = gsap.matchMedia();
      mm.add(MOTION, () => {
        const split = SplitText.create('.lx-app-h1', { type: 'lines', mask: 'lines' });
        gsap.timeline({ defaults: { ease: 'expo.out' } })
          .from('.lx-nav', { yPercent: -150, autoAlpha: 0, duration: 1 })
          .from(split.lines, { yPercent: 110, stagger: 0.1, duration: 1.1 }, 0.1)
          .from('.lx-res-sub, .lx-res-reports', { y: 16, autoAlpha: 0, stagger: 0.08, duration: 0.8 }, 0.3)
          .from('.lx-rkpi', { y: 40, autoAlpha: 0, stagger: 0.08, duration: 1 }, 0.35)
          .from('.lx-res-list, .lx-detail', { y: 50, autoAlpha: 0, stagger: 0.1, duration: 1.1 }, 0.5);
        gsap.utils.toArray<HTMLElement>('.lx-rkpi b').forEach((el) => {
          const end = Number(el.dataset.v);
          if (!isFinite(end)) return;
          const o = { v: 0 };
          gsap.to(o, { v: end, duration: 1.4, delay: 0.5, ease: 'power3.out', onUpdate: () => { el.textContent = String(Math.round(o.v)); } });
        });
        return () => split.revert();
      });
      return () => mm.revert();
    },
    { scope: root, dependencies: [!!report] },
  );

  // list rows + range dots whenever the visible list changes
  useGSAP(
    () => {
      if (!report) return;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce) return;
      gsap.from('.lx-mrow', { x: -16, autoAlpha: 0, stagger: 0.025, duration: 0.5, ease: 'power3.out', clearProps: 'transform,opacity,visibility' });
      gsap.utils.toArray<HTMLElement>('.lx-mrow .lx-track-dot').forEach((d) => {
        gsap.from(d, { left: '0%', duration: 1, ease: 'expo.out', delay: 0.2 });
      });
    },
    { scope: root, dependencies: [report?.id, filter] },
  );

  // detail panel swap
  useGSAP(
    () => {
      if (!active) return;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce) return;
      gsap.from('.lx-detail-anim', { y: 12, autoAlpha: 0, stagger: 0.05, duration: 0.5, ease: 'power3.out' });
      gsap.from('.lx-detail .lx-track-dot', { left: '0%', duration: 1.1, ease: 'expo.out' });
    },
    { scope: root, dependencies: [active?.code, report?.id] },
  );

  async function copyQs() {
    const text = sorted.flatMap(questions).map((q) => `• ${q}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard can be blocked; the list stays visible */
    }
  }

  async function remove() {
    if (!report) return;
    if (confirm(`Delete the report from ${fmtDate(report.date)} from this browser? This cannot be undone.`)) {
      setDeleting(true); setStorageError('');
      try { await deleteReport(report.id); setRid(null); }
      catch { setStorageError('Could not delete the saved report. Please try again.'); }
      finally { setDeleting(false); }
    }
  }

  async function removeAll() {
    if (!confirm('Delete every saved report and its original file from this browser? This cannot be undone.')) return;
    setDeleting(true); setStorageError('');
    try { await clearReports(); setRid(null); }
    catch { setStorageError('Could not delete the saved reports. Please try again.'); }
    finally { setDeleting(false); }
  }

  if (reports === null) return <div className="lx lx-app"><div className="lx-app-bg" /></div>;

  return (
    <div ref={root} className="lx lx-app">
      <div className="lx-app-bg" aria-hidden="true" />
      <AppNav />
      <main>
        <div className="lx-wrap">
          {!report || !active ? (
            <div className="lx-empty">
              <span className="lx-drop-icon"><Drop size={34} /></span>
              <span className="lx-eyebrow" style={{ marginTop: 20 }}>My results</span>
              <h1 className="lx-app-h1" style={{ fontSize: 'clamp(36px,4.4vw,56px)' }}>No results yet.</h1>
              <p>Upload a blood report and this page will explain only what is in it: each marker, its range and how it changes between your reports.</p>
              <Link href="/upload" className="lx-btn lx-btn-primary" style={{ marginTop: 10 }}>Upload a report <span className="lx-btn-ic"><Arrow size={14} /></span></Link>
            </div>
          ) : (
            <>
              <div className="lx-res-head">
                <div>
                  <span className="lx-eyebrow">My results</span>
                  <h1 className="lx-app-h1">{fmtDate(report.date)}<br /><span className="lx-dim">{outCount ? `${outCount} to talk about.` : 'No results outside range.'}</span></h1>
                  <div className="lx-res-sub">
                    <span>{report.fileName}</span>
                    {originalUrl && <a className="lx-linkbtn" href={originalUrl} download={report.fileName}>Download original</a>}
                    <button className="lx-linkbtn danger" onClick={() => void remove()} disabled={deleting}>Delete this report</button>
                    {reports.length > 1 && <button className="lx-linkbtn danger" onClick={() => void removeAll()} disabled={deleting}>Delete all</button>}
                  </div>
                  {storageError && <div className="lx-err" role="alert">{storageError}</div>}
                </div>
                <div className="lx-report-actions"><button className="lx-btn lx-btn-ghost" onClick={() => setShowModels(true)}>Run research models <span className="lx-btn-ic"><Arrow size={14}/></span></button><Link href="/upload" className="lx-btn lx-btn-primary">Add another report <span className="lx-btn-ic"><Arrow size={14} /></span></Link></div>
              </div>

              {reports.length > 1 && (
                <div className="lx-res-reports" role="tablist" aria-label="Saved reports">
                  {reports.map((r) => (
                    <button key={r.id} role="tab" aria-selected={r.id === report.id} className="lx-pill" aria-pressed={r.id === report.id} onClick={() => setRid(r.id)}>
                      {fmtDate(r.date)}
                    </button>
                  ))}
                </div>
              )}

              <div className="lx-res-kpis">
                <div className="lx-rkpi"><span>Markers read</span><b data-v={sorted.length}>{sorted.length}</b><small>from this report</small></div>
                <div className="lx-rkpi"><span>In range</span><b data-v={inCount}>{inCount}</b><small>inside the range shown</small></div>
                <div className={`lx-rkpi${outCount ? ' hot' : ''}`}><span>Outside range</span><b data-v={outCount}>{outCount}</b><small>worth asking about</small></div>
                <div className="lx-rkpi">
                  <span>Since last report</span>
                  {changed === null ? <b style={{ fontSize: 26 }}>First report</b> : <b data-v={changed}>{changed}</b>}
                  <small>{changed === null ? 'add another to see changes' : `changed status since ${fmtDate(prev!.date)}`}</small>
                </div>
              </div>

              <div className="lx-chart-selector"><div><span className="lx-eyebrow">YOUR REPORT VALUES</span><h2>Choose a marker to see its chart</h2><p>All {sorted.length} markers in this report are listed here and in the results table below.</p></div><label>Marker <select className="lx-input" value={active.code} onChange={(event) => setSel(event.target.value)} aria-label="Choose a marker to see its chart">{sorted.map((item) => <option key={item.code} value={item.code}>{item.name} · {fmtValue(item.value, item.unit, dec(item))} {item.unit}</option>)}</select></label></div>
              <div className="lx-chart-marker-strip" role="group" aria-label="Choose a result to chart">{sorted.map((item) => <button key={item.code} className={item.code === active.code ? 'is-active' : ''} aria-pressed={item.code === active.code} onClick={() => setSel(item.code)}><span>{item.name}</span><strong>{fmtValue(item.value, item.unit, dec(item))} <small>{item.unit}</small></strong></button>)}</div>
              {history.length < 2 && <ReportLine key={report.id} results={sorted} active={active.code} onSelect={setSel} />}
              {history.length >= 2 && <TrendChart key={history.length} name={active.name} unit={active.unit} decimals={dec(active)} points={history} onSelect={setRid} />}

              <div className="lx-res-grid">
                <div className="lx-card lx-res-list">
                  <div className="lx-res-filters">
                    <button className="lx-pill" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All {sorted.length}</button>
                    {outCount > 0 && <button className="lx-pill" aria-pressed={filter === 'outside'} onClick={() => setFilter('outside')}>Outside range {outCount}</button>}
                    {cats.length > 1 && cats.map((c) => <button key={c} className="lx-pill" aria-pressed={filter === c} onClick={() => setFilter(c)}>{c}</button>)}
                  </div>
                  {shown.length === 0 && <div className="lx-empty-row">Nothing in this group.</div>}
                  {shown.map((r) => {
                    const sc = scale(r);
                    return (
                      <button key={r.code} className={`lx-mrow${r.code === active.code ? ' is-on' : ''}`} onClick={() => setSel(r.code)} aria-pressed={r.code === active.code}>
                        <span><b>{r.name}</b><small>{META[r.code]?.cat}</small></span>
                        <span className="lx-mrow-val">{fmtValue(r.value, r.unit, dec(r))}<small>{r.unit}</small></span>
                        <span className="lx-track" aria-hidden="true">
                          {sc.band && <span className="lx-track-band" style={{ left: `${sc.band[0]}%`, width: `${sc.band[1] - sc.band[0]}%` }} />}
                          <span className={`lx-track-dot ${r.status}`} style={{ left: `${sc.at(r.value)}%` }} />
                        </span>
                        <span className={`lx-chip ${r.status}`}>{statusLabel(r)}</span>
                      </button>
                    );
                  })}
                </div>

                <Detail r={active} />
              </div>

              <div className="lx-card lx-qs-card">
                <header>
                  <div>
                    <span className="lx-eyebrow">For your appointment</span>
                    <h3>{allQs.length ? 'Questions to bring' : 'Nothing outside the range'}</h3>
                  </div>
                  {allQs.length > 0 && <button className="lx-btn lx-btn-ghost" style={{ height: 38 }} onClick={copyQs}>{copied ? 'Copied' : 'Copy questions'}</button>}
                </header>
                {allQs.length ? (
                  <ul className="lx-qs">{allQs.map((q) => <li key={q}>{q}</li>)}</ul>
                ) : (
                  <p style={{ color: 'var(--muted)', margin: 0, fontSize: 14 }}>No values are marked outside the available ranges. Some results may not have a reference range; discuss your report with your doctor.</p>
                )}
              </div>
            </>
          )}

          <div className="lx-app-foot">
            <span>For information only. Not a medical diagnosis. Results are read from your file and may contain reading errors; check them against your report.</span>
            <span>Saved only in this browser</span>
          </div>
        </div>
      </main>
      {showModels && report && <ReportModelPanel key={report.id} report={report} close={closeModels}/>}
    </div>
  );
}

function Detail({ r }: { r: Result }) {
  const sc = scale(r);
  const m = META[r.code];
  const qs = questions(r);

  return (
    <aside className="lx-card lx-detail" aria-live="polite">
      <div className="lx-detail-top lx-detail-anim">
        <span>{m?.cat}</span>
        <span className={`lx-chip ${r.status}`}>{statusLabel(r)}</span>
      </div>
      <h2 className="lx-detail-anim">{r.name}</h2>
      <div className="lx-detail-val lx-detail-anim">{fmtValue(r.value, r.unit, m?.dec ?? 1)}<small>{r.unit}</small></div>
      <div className="lx-track" aria-hidden="true">
        {sc.band && <span className="lx-track-band" style={{ left: `${sc.band[0]}%`, width: `${sc.band[1] - sc.band[0]}%` }} />}
        <span className={`lx-track-dot ${r.status}`} style={{ left: `${sc.at(r.value)}%` }} />
      </div>
      <div className="lx-detail-scale">
        <span>{r.low !== null ? `Low ${fmtValue(r.low, r.unit, m?.dec ?? 1)}` : ''}</span>
        <span>{r.high !== null ? `High ${fmtValue(r.high, r.unit, m?.dec ?? 1)}` : ''}</span>
      </div>
      <p className="lx-detail-src lx-detail-anim">
        {r.rangeSource === 'report' ? 'Range printed on your report.' : r.rangeSource === 'typical' ? 'Your report did not print a range, so a typical adult range is shown. Your lab’s range may differ.' : 'No range available for this marker.'}
      </p>
      {m && <p className="lx-detail-about lx-detail-anim">{m.about}</p>}

      <div className="lx-detail-h lx-detail-anim">Across your reports</div>
      <p className="lx-detail-note lx-detail-anim">See the chart above for confirmed results from your saved reports.</p>

      {qs.length > 0 && (
        <>
          <div className="lx-detail-h">Ask your doctor</div>
          <ul className="lx-qs">{qs.map((q) => <li key={q}>{q}</li>)}</ul>
        </>
      )}
    </aside>
  );
}
