'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type DragEvent } from 'react';
import '../landing/landing.css';
import '../landing/app.css';
import AppNav from '../landing/AppNav';
import { gsap, SplitText, useGSAP, MOTION } from '../landing/gsap';
import { Arrow, Drop } from '../landing/ui';
import { extractText } from '../lib/report/extract';
import { BY_CODE, manualResult, parseReport, withStatus, type Result } from '../lib/report/parse';
import { META } from '../lib/report/meta';
import { saveReport } from '../lib/report/store';
import { saveReportFile, deleteReportFile } from '../lib/report/files';

type Phase = 'idle' | 'working' | 'review';
const STEPS = ['Read file', 'Find markers', 'Check ranges'];
const today = () => new Date().toISOString().slice(0, 10);
const kind = (f: File) => (/\.pdf$/i.test(f.name) ? 'PDF' : /\.(csv|tsv|txt)$/i.test(f.name) ? 'TXT' : 'IMG');
const CODES = Object.keys(BY_CODE).sort((a, b) => (META[a]?.short ?? a).localeCompare(META[b]?.short ?? b));

export default function UploadPage() {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [over, setOver] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState('');
  const [pct, setPct] = useState(0);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [rows, setRows] = useState<Result[]>([]);
  const [date, setDate] = useState(today());
  const [dateFound, setDateFound] = useState(false);
  const [addCode, setAddCode] = useState('HGB');
  const [addVal, setAddVal] = useState('');
  const [invalidValues, setInvalidValues] = useState<Set<string>>(new Set());

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION, () => {
        const split = SplitText.create('.lx-app-h1', { type: 'lines', mask: 'lines' });
        gsap.timeline({ defaults: { ease: 'expo.out' } })
          .from('.lx-nav', { yPercent: -150, autoAlpha: 0, duration: 1 })
          .from(split.lines, { yPercent: 110, stagger: 0.1, duration: 1.1 }, 0.1)
          .from('.lx-up-intro > *:not(.lx-app-h1)', { y: 20, autoAlpha: 0, stagger: 0.08, duration: 0.9 }, 0.3)
          .from('.lx-drop', { y: 40, scale: 0.97, autoAlpha: 0, duration: 1.1 }, 0.25);
        return () => split.revert();
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  useGSAP(
    () => {
      if (phase === 'review') {
        gsap.from('.lx-review-head > *, .lx-row', { y: 18, autoAlpha: 0, stagger: 0.03, duration: 0.6, ease: 'power3.out', clearProps: 'all' });
        document.querySelector('.lx-review')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      if (phase === 'working') gsap.from('.lx-proc', { scale: 0.97, autoAlpha: 0, duration: 0.6, ease: 'expo.out' });
    },
    { scope: root, dependencies: [phase] },
  );

  async function handle(f: File | undefined) {
    if (!f) return;
    if (f.size > 25 * 1024 * 1024) {
      setError('This file is larger than 25 MB. Try a smaller PDF or photo.');
      return;
    }
    setError('');
    setWarnings([]);
    setInvalidValues(new Set());
    setFile(f);
    setPhase('working');
    setPct(2);
    setStage('Starting');
    try {
      const extraction = await extractText(f, (s, p) => { setStage(s); setPct(Math.round(p)); });
      setWarnings(extraction.warnings);
      setStage('Finding markers');
      setPct(88);
      const { results, date: found } = parseReport(extraction.text);
      setPct(96);
      setStage('Checking ranges');
      await new Promise((r) => setTimeout(r, 350));
      setPct(100);
      setRows(results);
      setDate(found ?? today());
      setDateFound(!!found);
      await new Promise((r) => setTimeout(r, 300));
      setPhase('review');
    } catch (e) {
      setPhase('idle');
      setError(e instanceof Error ? e.message : 'We could not read this file.');
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    handle(e.dataTransfer.files?.[0]);
  };

  const update = (i: number, patch: Partial<Result>) =>
    setRows((rs) => rs.map((r, k) => (k === i ? withStatus({ ...r, ...patch, rangeSource: 'low' in patch || 'high' in patch ? 'report' : r.rangeSource }) : r)));
  const num = (s: string) => (s.trim() === '' ? null : Number(s));

  function addRow() {
    const v = Number(addVal);
    if (!addVal.trim() || !isFinite(v)) return;
    setRows((rs) => [...rs.filter((r) => r.code !== addCode), manualResult(addCode, v)]);
    setInvalidValues((old) => { const next = new Set(old); for (const key of next) if (key === addCode || key.startsWith(`${addCode}.`)) next.delete(key); return next; });
    setAddVal('');
  }

  async function save() {
    const clean = rows.filter((r) => isFinite(r.value));
    if (saving || !clean.length || rows.some((r) => !r.sure || (r.low !== null && r.high !== null && r.low > r.high)) || invalidValues.size || !date || date > today()) return;
    const id = crypto.randomUUID(); let fileSaved = false;
    setSaving(true); setSaveError('');
    try {
      if (file) { await saveReportFile(id, file); fileSaved = true; }
      saveReport({ fileName: file?.name ?? 'Entered by hand', date, results: clean }, id);
      router.push('/dashboard');
    } catch {
      if (fileSaved) { try { await deleteReportFile(id); } catch { /* The browser may have disabled storage. */ } }
      setSaveError('Could not save the report in this browser. Check available storage and try again.');
      setSaving(false);
    }
  }

  function reset() {
    setPhase('idle');
    setRows([]);
    setFile(null);
    setPct(0);
    setError('');
    setSaveError('');
    setWarnings([]);
    setInvalidValues(new Set());
  }

  const done = (k: number) => (k === 0 ? pct >= 80 : k === 1 ? pct >= 92 : pct >= 100);
  const canSave = rows.length > 0 && rows.every((r) => r.sure && (r.low === null || r.high === null || r.low <= r.high)) && !invalidValues.size && !!date && date <= today();

  return (
    <div ref={root} className="lx lx-app">
      <div className="lx-app-bg" aria-hidden="true" />
      <AppNav />
      <main>
        <div className="lx-wrap">
          <div className="lx-up-grid">
            <div className="lx-up-intro">
              <span className="lx-eyebrow">Upload</span>
              <h1 className="lx-app-h1">Read your report.<br /><span className="lx-dim">Only yours.</span></h1>
              <p className="lx-lead" style={{ marginTop: 20 }}>
                Add a blood report and Hemolens lists each marker, its range and what it means. Your results page shows only the reports you upload.
              </p>
              <div className="lx-up-points">
                <div><i>1</i><span><b>Read in your browser</b>The file is not uploaded to a server.</span></div>
                <div><i>2</i><span><b>You check every value</b>Fix anything the reader got wrong before saving.</span></div>
                <div><i>3</i><span><b>Saved on this device</b>Kept in this browser until you delete it.</span></div>
              </div>
              {error && <div className="lx-err" role="alert">{error}</div>}
            </div>

            {phase === 'working' && file ? (
              <div className="lx-card lx-proc" aria-live="polite">
                <div className="lx-proc-file">
                  <i>{kind(file)}</i>
                  <span>{file.name}<small>{(file.size / 1024).toFixed(0)} KB</small></span>
                </div>
                <div>
                  <div className="lx-proc-num">{pct}<small>%</small></div>
                  <div className="lx-proc-line"><i style={{ transform: `scaleX(${pct / 100})` }} /></div>
                  <div className="lx-proc-stage">{stage}…</div>
                  <div className="lx-proc-steps">{STEPS.map((s, k) => <span key={s} className={done(k) ? 'on' : ''}>{s}</span>)}</div>
                </div>
              </div>
            ) : (
              <label
                className={`lx-drop${over ? ' is-over' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setOver(true); }}
                onDragLeave={() => setOver(false)}
                onDrop={onDrop}
              >
                <input
                  type="file"
                  accept=".pdf,image/*,.csv,.tsv,.txt"
                  aria-label="Choose a blood report file"
                  onChange={(e) => { handle(e.target.files?.[0]); e.target.value = ''; }}
                />
                <span className="lx-drop-icon"><Drop size={34} /></span>
                <h2>{phase === 'review' ? 'Add a different file' : 'Drop your report here'}</h2>
                <p>or click to choose a file</p>
                <span className="lx-btn lx-btn-primary">Choose file <span className="lx-btn-ic"><Arrow size={14} /></span></span>
                <div className="lx-formats"><span>PDF</span><span>JPG</span><span>PNG</span><span>CSV</span><span>TXT</span></div>
                <p style={{ fontSize: 12, color: 'var(--dim)', maxWidth: 340 }}>Photos and scanned PDF pages use on-device text recognition. The first use downloads the reader and language data.</p>
              </label>
            )}
          </div>

          {phase === 'review' && (
            <section className="lx-review" aria-label="Check the values">
              {warnings.map((warning) => <div className="lx-err" role="alert" key={warning}>{warning}</div>)}
              {saveError && <div className="lx-err" role="alert">{saveError}</div>}
              <div className="lx-review-head">
                <div>
                  <span className="lx-eyebrow">Check before saving</span>
                  <h2>{rows.length ? `We found ${rows.length} marker${rows.length === 1 ? '' : 's'}.` : 'We could not find any results.'}</h2>
                  <p>
                    {rows.length
                      ? 'Compare each value with your report and fix anything that looks wrong. The original file and confirmed values will be saved in this browser until removed.'
                      : 'The file may be a scan with low contrast, or use names we do not know yet. You can add values by hand below.'}
                  </p>
                </div>
                <div className="lx-review-actions">
                  <label>
                    Report date{!dateFound && ' (not found, please check)'}
                    <input className="lx-input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
                  </label>
                  <button className="lx-btn lx-btn-ghost" onClick={reset} disabled={saving}>Start over</button>
                  <button className="lx-btn lx-btn-primary" onClick={() => void save()} disabled={!canSave || saving} style={{ opacity: canSave && !saving ? 1 : 0.4 }}>
                    {saving ? 'Saving…' : 'Save and see results'} <span className="lx-btn-ic"><Arrow size={14} /></span>
                  </button>
                </div>
              </div>

              {!canSave && rows.length > 0 && <p className="lx-warn" role="status">Before saving, check unconfirmed units, numeric fields, reference ranges and the report date.</p>}

              <div className="lx-card lx-table">
                <div className="lx-row lx-row-head"><span>Marker</span><span>Value</span><span>Unit</span><span>Range</span><span>Status</span><span /></div>
                {rows.map((r, i) => (
                  <div key={r.code} className="lx-row">
                    <div className="lx-row-name">
                      <b>{r.name}</b>
                      <small title={r.raw}>{r.raw}</small>
                      {!r.sure && <span className="lx-warn">Unit not recognized. Check the value and unit on your report. <button type="button" onClick={() => update(i, { sure: true })}>Confirm {r.unit}</button></span>}
                    </div>
                    <input className="lx-input val" inputMode="decimal" aria-label={`${r.name} value`} defaultValue={String(r.value)} onChange={(e) => { const v = num(e.target.value); setInvalidValues((old) => { const next = new Set(old); if (v === null || !isFinite(v)) next.add(r.code); else next.delete(r.code); return next; }); if (v !== null && isFinite(v)) update(i, { value: v }); }} />
                    <span className="lx-row-unit">{r.unit}</span>
                    <div className="lx-row-range">
                      <input className="lx-input" inputMode="decimal" aria-label={`${r.name} range low`} placeholder="low" defaultValue={r.low ?? ''} onChange={(e) => { const v = num(e.target.value); setInvalidValues((old) => { const next = new Set(old); if (v !== null && !isFinite(v)) next.add(`${r.code}.low`); else next.delete(`${r.code}.low`); return next; }); if (v === null || isFinite(v)) update(i, { low: v }); }} />
                      <span>–</span>
                      <input className="lx-input" inputMode="decimal" aria-label={`${r.name} range high`} placeholder="high" defaultValue={r.high ?? ''} onChange={(e) => { const v = num(e.target.value); setInvalidValues((old) => { const next = new Set(old); if (v !== null && !isFinite(v)) next.add(`${r.code}.high`); else next.delete(`${r.code}.high`); return next; }); if (v === null || isFinite(v)) update(i, { high: v }); }} />
                    </div>
                    <span className={`lx-chip ${r.status}`}>{r.status === 'in' ? 'In range' : r.status === 'low' ? 'Below' : r.status === 'high' ? 'Above' : 'No range'}</span>
                    <button className="lx-x" aria-label={`Remove ${r.name}`} onClick={() => { setRows((rs) => rs.filter((_, k) => k !== i)); setInvalidValues((old) => { const next = new Set(old); for (const key of next) if (key === r.code || key.startsWith(`${r.code}.`)) next.delete(key); return next; }); }}>✕</button>
                  </div>
                ))}
                <div className="lx-add">
                  <span style={{ fontSize: 13, color: 'var(--muted)' }}>Add a marker</span>
                  <select className="lx-input" value={addCode} onChange={(e) => setAddCode(e.target.value)} aria-label="Marker to add">
                    {CODES.map((c) => <option key={c} value={c}>{META[c]?.short ?? BY_CODE[c].name}</option>)}
                  </select>
                  <input className="lx-input" style={{ width: 110 }} inputMode="decimal" placeholder="Value" aria-label="Value to add" value={addVal} onChange={(e) => setAddVal(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addRow()} />
                  <span style={{ fontSize: 13, color: 'var(--dim)' }}>{BY_CODE[addCode].canonical_unit}</span>
                  <button className="lx-btn lx-btn-ghost" style={{ height: 36 }} onClick={addRow}>Add</button>
                </div>
              </div>
            </section>
          )}

          <div className="lx-app-foot">
            <span>For information only. Not a medical diagnosis. Talk to your doctor about your results.</span>
            <Link href="/dashboard" className="lx-linkbtn">Go to my results</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
