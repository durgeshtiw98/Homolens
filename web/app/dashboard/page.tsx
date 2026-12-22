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
import MarkerCards from '../components/MarkerCards';
import ResearchResultCard from '../components/ResearchResultCard';
import ReportModelPanel from '../components/ReportModelPanel';
import VoiceSummary from "../components/VoiceSummary";
import ConfirmDialog from '../components/ConfirmDialog';
import BloodReportSummary from '../components/BloodReportSummary';
import { buildSummary } from "../lib/report/summary";
import { useProfile } from "../lib/report/profile";
import { markerHistory } from '../lib/report/trend';
import { META, CATEGORIES } from '../lib/report/meta';
import type { Result } from '../lib/report/parse';
import { clearReports, deleteReport, fmtDate, fmtValue, useReports, type StoredReport } from '../lib/report/store';
import { loadReportFile } from '../lib/report/files';

const outside = (r: Result) => r.status === 'low' || r.status === 'high';
const dec = (r: Result) => META[r.code]?.dec ?? 1;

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
  const [sel, setSel] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showModels, setShowModels] = useState(false);
  const [analysisUnavailable, setAnalysisUnavailable] = useState(false);
  const [originalFile, setOriginalFile] = useState<{ id: string; url: string } | null>(null);
  const [storageError, setStorageError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ kind: 'one'; id: string; date: string } | { kind: 'all' } | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const closeModels = useCallback(() => setShowModels(false), []);

  useEffect(() => { const params = new URLSearchParams(window.location.search); const id = params.get('report'); if (id) setRid(id); setAnalysisUnavailable(params.get('analysis') === 'unavailable'); }, []);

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

  const active = sorted.find((r) => r.code === sel) ?? (sorted.find(outside) ?? sorted.find((r) => r.code === 'HGB') ?? sorted[0]) ?? null;
  const outCount = sorted.filter(outside).length;
  const inCount = sorted.filter((r) => r.status === 'in').length;
  const changed = prev
    ? sorted.filter((r) => {
        const p = prev.results.find((x) => x.code === r.code);
        return p && p.status !== r.status;
      }).length
    : null;
  const [profile] = useProfile();
  const summary = useMemo(() => (report && reports ? buildSummary(report, reports, profile) : null), [report, reports, profile]);
  const allQs = summary?.questions ?? [];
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
          .from(split.lines, { yPercent: 110, stagger: 0.12, duration: 1.2 }, 0.1)
          .from('.db-summary > *', { y: 18, autoAlpha: 0, stagger: 0.06, duration: 0.8 }, 0.35)
          .from('.db-bar > *', { y: 14, autoAlpha: 0, stagger: 0.05, duration: 0.7 }, 0.5);
        gsap.utils.toArray<HTMLElement>('.db-count').forEach((el) => {
          const end = Number(el.dataset.v);
          if (!isFinite(end)) return;
          const o = { v: 0 };
          gsap.to(o, { v: end, duration: 1.4, delay: 0.5, ease: 'power3.out', onUpdate: () => { el.textContent = String(Math.round(o.v)); } });
        });
        gsap.utils.toArray<HTMLElement>('.db-reveal').forEach((el) => {
          gsap.from(el, { y: 60, autoAlpha: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%' } });
        });
        return () => split.revert();
      });
      return () => mm.revert();
    },
    { scope: root, dependencies: [!!report, report?.id] },
  );

  // about panel swap
  useGSAP(
    () => {
      if (!active || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      gsap.from('.db-about > *', { y: 12, autoAlpha: 0, stagger: 0.06, duration: 0.5, ease: 'power3.out' });
    },
    { scope: root, dependencies: [active?.code] },
  );

  async function copyQs() {
    const text = allQs.map((q) => `• ${q}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard can be blocked; the list stays visible */
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || deleting) return;
    setDeleting(true); setStorageError(''); setDeleteError('');
    try {
      if (pendingDelete.kind === 'all') await clearReports();
      else await deleteReport(pendingDelete.id);
      setRid(null); setPendingDelete(null);
    }
    catch { setDeleteError('Could not remove the saved report. Please try again.'); }
    finally { setDeleting(false); }
  }

  if (reports === null) return <div className="lx lx-app"><div className="lx-app-bg" /></div>;

  const m = active ? META[active.code] : undefined;
  const activeQs = active ? questions(active) : [];

  return (
    <div ref={root} className="lx lx-app db">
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
              <Link href="/overview" className="lx-btn lx-btn-ghost" style={{ marginTop: 10 }}>Open health overview</Link>
            </div>
          ) : (
            <>
              {/* 1 — headline */}
              <section className="db-hero">
                <span className="lx-eyebrow">My results · {fmtDate(report.date)}</span>
                <h1 className="lx-app-h1 db-h1">
                  {outCount ? `${outCount} ${outCount === 1 ? 'result' : 'results'} to talk about.` : 'Everything in range.'}
                  <br /><span className="lx-dim">{inCount} of {sorted.length} markers look normal.</span>
                </h1>
                <div className="db-summary">
                  <span><b className="db-count" data-v={sorted.length}>{sorted.length}</b> markers read</span>
                  <span className="db-dot" />
                  <span className={outCount ? 'db-hot' : ''}><b className="db-count" data-v={outCount}>{outCount}</b> outside range</span>
                  <span className="db-dot" />
                  <span>{changed === null ? 'First report' : <><b className="db-count" data-v={changed}>{changed}</b> changed since {fmtDate(prev!.date)}</>}</span>
                </div>
                <div className="db-bar">
                  {reports.length > 1 && (
                    <div className="db-reports" role="tablist" aria-label="Saved reports">
                      {reports.map((r) => (
                        <button key={r.id} role="tab" aria-selected={r.id === report.id} className="lx-pill" aria-pressed={r.id === report.id} onClick={() => setRid(r.id)}>{fmtDate(r.date)}</button>
                      ))}
                    </div>
                  )}
                  <div className="db-actions">
                    <Link href="/overview" className="lx-btn lx-btn-ghost">Health overview</Link>
                    <details className="db-more">
                      <summary className="lx-btn lx-btn-ghost">More</summary>
                      <div className="db-menu">
                        <span className="db-menu-file">{report.fileName}</span>
                        {originalUrl && <a href={originalUrl} download={report.fileName}>Download original</a>}
                        <button onClick={() => setShowModels(true)}>Run research models</button>
                        <button className="danger" onClick={() => { setDeleteError(''); setPendingDelete({ kind: 'one', id: report.id, date: report.date }); }} disabled={deleting}>Delete this report</button>
                        {reports.length > 1 && <button className="danger" onClick={() => { setDeleteError(''); setPendingDelete({ kind: 'all' }); }} disabled={deleting}>Delete all reports</button>}
                      </div>
                    </details>
                    <Link href="/upload" className="lx-btn lx-btn-primary">Add report <span className="lx-btn-ic"><Arrow size={14} /></span></Link>
                  </div>
                </div>
                {storageError && <div className="lx-err" role="alert">{storageError}</div>}
                {analysisUnavailable && !report.analysis && <div className="lx-err lx-auto-model-message" role="status">Your report was saved, but the research models are unavailable right now. <button type="button" className="lx-linkbtn" onClick={() => { setAnalysisUnavailable(false); setShowModels(true); }}>Try again</button></div>}
              </section>

              <BloodReportSummary report={report} reports={reports} hasFile={!!originalUrl} />

              {/* voice assistant */}
              <div className="db-reveal"><VoiceSummary report={report} reports={reports} onSelect={setSel} /></div>

              {/* 2 — pick a marker (the only picker) */}
              <div className="db-reveal">
                <MarkerCards results={sorted} reports={reports} report={report} active={active.code} onSelect={setSel} />
              </div>

              {/* 3 — the selected marker */}
              <div className="db-reveal">
                {history.length < 2
                  ? <ReportLine key={report.id} results={sorted} active={active.code} onSelect={setSel} />
                  : <TrendChart key={history.length} name={active.name} unit={active.unit} decimals={dec(active)} points={history} onSelect={setRid} />}
              </div>

              <section className="db-about" aria-live="polite">
                <div>
                  <span className="lx-eyebrow">About {active.name}</span>
                  <p>{m?.about ?? 'No description available for this marker.'}</p>
                  <small>{active.rangeSource === 'report' ? 'Range printed on your report.' : active.rangeSource === 'typical' ? 'Your report did not print a range, so a typical adult range is used. Your lab’s range may differ.' : 'No range available for this marker.'}</small>
                </div>
                {activeQs.length > 0 && (
                  <div>
                    <span className="lx-eyebrow">Ask your doctor</span>
                    <ul className="lx-qs">{activeQs.map((q) => <li key={q}>{q}</li>)}</ul>
                  </div>
                )}
              </section>

              {/* full results table */}
              <ResultsTable rows={sorted} prev={prev} active={active.code} onSelect={setSel} />

              {/* 4 — appointment questions */}
              {allQs.length > 0 && (
                <section className="db-qs db-reveal">
                  <header>
                    <div>
                      <span className="lx-eyebrow">For your appointment</span>
                      <h2>Questions to bring.</h2>
                    </div>
                    <button className="lx-btn lx-btn-ghost" onClick={copyQs}>{copied ? 'Copied' : 'Copy questions'}</button>
                  </header>
                  <ol>{allQs.map((q) => <li key={q}>{q}</li>)}</ol>
                </section>
              )}

              {/* 5 — research, tucked away */}
              {report.analysis && (
                <details className="db-research db-reveal">
                  <summary><span className="lx-eyebrow">Research only</span><b>Research model analysis</b><i>Show</i></summary>
                  <p>Research demonstration only. These models are unvalidated for patient care; scores are not diagnoses and may be unreliable on incomplete reports.</p>
                  <div className="lx-model-results">{report.analysis.output.results.map(item => <ResearchResultCard key={item.model} item={item} />)}</div>
                  <div className="lx-model-disclaimer"><strong>About these outputs</strong><ul>{report.analysis.output.disclaimers.map(text => <li key={text}>{text}</li>)}<li>Feature contributions describe model output, not medical causes.</li></ul></div>
                  <button type="button" className="lx-linkbtn" onClick={() => setShowModels(true)}>View or rerun analysis</button>
                </details>
              )}
            </>
          )}

          <div className="lx-app-foot">
            <span>For information only. Not a medical diagnosis. Results are read from your file and may contain reading errors; check them against your report.</span>
            <span>Saved only in this browser</span>
          </div>
        </div>
      </main>
      {showModels && report && <ReportModelPanel key={report.id} report={report} close={closeModels}/>}
      {pendingDelete && <ConfirmDialog title={pendingDelete.kind === 'all' ? 'Remove all reports?' : 'Remove this report?'} description={pendingDelete.kind === 'all' ? 'This removes all saved blood reports, their original files and saved analyses from this browser.' : 'This removes the saved blood report, its original file and saved analysis from this browser.'} detail={pendingDelete.kind === 'one' ? `Report from ${fmtDate(pendingDelete.date)}` : undefined} busy={deleting} error={deleteError} onCancel={() => setPendingDelete(null)} onConfirm={() => void confirmDelete()} />}
    </div>
  );
}

function ResultsTable({ rows, prev, active, onSelect }: { rows: Result[]; prev: StoredReport | null; active: string; onSelect: (code: string) => void }) {
  const label = (r: Result) => (r.status === 'in' ? 'In range' : r.status === 'low' ? 'Below range' : r.status === 'high' ? 'Above range' : 'No range');
  const range = (r: Result) => {
    const d = dec(r);
    if (r.low !== null && r.high !== null) return `${fmtValue(r.low, r.unit, d)} – ${fmtValue(r.high, r.unit, d)}`;
    if (r.high !== null) return `below ${fmtValue(r.high, r.unit, d)}`;
    if (r.low !== null) return `above ${fmtValue(r.low, r.unit, d)}`;
    return '—';
  };
  return (
    <section className="db-table db-reveal" aria-labelledby="db-table-title">
      <div className="db-table-head">
        <div><span className="lx-eyebrow">All results</span><h2 id="db-table-title">Every marker on this report.</h2></div>
        <p>Tap a row to see its chart.</p>
      </div>
      <div className="db-table-scroll">
        <table>
          <thead><tr><th>Marker</th><th>Your result</th><th>Range</th><th>Status</th>{prev && <th>Since {fmtDate(prev.date)}</th>}</tr></thead>
          <tbody>
            {rows.map((r) => {
              const p = prev?.results.find((x) => x.code === r.code && x.unit === r.unit && x.sure);
              const diff = p ? r.value - p.value : null;
              return (
                <tr key={r.code} className={r.code === active ? 'is-on' : ''} onClick={() => onSelect(r.code)} tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(r.code); } }} aria-selected={r.code === active}>
                  <td><b>{r.name}</b><small>{META[r.code]?.cat}</small></td>
                  <td className="num">{fmtValue(r.value, r.unit, dec(r))} <small>{r.unit}</small></td>
                  <td className="num dim">{range(r)}</td>
                  <td><span className={`lx-chip ${r.status}`}>{label(r)}</span></td>
                  {prev && <td className={`num ${diff === null ? 'dim' : diff > 0 ? 'up' : diff < 0 ? 'down' : 'dim'}`}>{diff === null ? '—' : diff === 0 ? 'No change' : `${diff > 0 ? '▲ +' : '▼ −'}${fmtValue(Math.abs(diff), r.unit, dec(r))}`}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
