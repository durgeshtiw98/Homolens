'use client';

import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import AppNav from '../landing/AppNav';
import { gsap, useGSAP, MOTION } from '../landing/gsap';
import { runXray } from './gradio';
import XrayExplainer from './XrayExplainer';
import Pulse from '../components/Pulse';
import ConfirmDialog from '../components/ConfirmDialog';
import { deleteXray, listXrays, saveXray } from './storage';
import type { XrayStored } from './storage';
import '../landing/landing.css';
import '../landing/app.css';
import './xray.css';

const SPACE = 'https://devil66-chest-xray-pneumonia-detector.hf.space';
const MAX_SIZE = 10 * 1024 * 1024;
type Result = { classification: 'Normal' | 'Pneumonia'; normal: number; pneumonia: number; image: string | null };


function parseResult(data: unknown): Result {
  if (!Array.isArray(data) || typeof data[0] !== 'string') throw new Error('The model returned an unexpected result.');
  const text = data[0];
  const classification = /\*\*Prediction:\*\*\s*(Normal|Pneumonia)\b/i.exec(text)?.[1];
  const normal = /\*\*Normal:\*\*\s*([\d.]+)%/i.exec(text)?.[1];
  const pneumonia = /\*\*Pneumonia:\*\*\s*([\d.]+)%/i.exec(text)?.[1];
  if (!classification || normal === undefined || pneumonia === undefined) throw new Error('The model could not process this image. Please try another image.');
  const normalScore = Number(normal), pneumoniaScore = Number(pneumonia);
  if (![normalScore, pneumoniaScore].every(n => Number.isFinite(n) && n >= 0 && n <= 100)) throw new Error('The model returned an unexpected result.');
  let image: string | null = null;
  const item = data[1] as { url?: unknown; path?: unknown } | undefined;
  if (item && typeof item === 'object') {
    const url = typeof item.url === 'string' ? item.url : typeof item.path === 'string' ? `${SPACE}/file=${item.path}` : '';
    try { const parsed = new URL(url, SPACE); if (parsed.origin === SPACE) image = parsed.href; } catch { /* No visualization available. */ }
  }
  return { classification: classification.toLowerCase() === 'normal' ? 'Normal' : 'Pneumonia', normal: normalScore, pneumonia: pneumoniaScore, image };
}

export default function XrayPage() {
  const root = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const current = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewObject, setPreviewObject] = useState<{ file: File; url: string } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [saved, setSaved] = useState<XrayStored[]>([]);
  const [activeSaved, setActiveSaved] = useState<string | null>(null);
  const [savedVisualization, setSavedVisualization] = useState<Blob | null>(null);
  const [visualizationObject, setVisualizationObject] = useState<{ blob: Blob; url: string } | null>(null);
  const [storageMessage, setStorageMessage] = useState('');
  const [pendingDelete, setPendingDelete] = useState<XrayStored | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!busy) return;
    setElapsed(0);
    const t0 = Date.now();
    const t = window.setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 250);
    return () => window.clearInterval(t);
  }, [busy]);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (!file) { setPreviewObject(null); return; } const url = URL.createObjectURL(file); setPreviewObject({ file, url }); return () => URL.revokeObjectURL(url); }, [file]);
  useEffect(() => { if (!savedVisualization) { setVisualizationObject(null); return; } const url = URL.createObjectURL(savedVisualization); setVisualizationObject({ blob: savedVisualization, url }); return () => URL.revokeObjectURL(url); }, [savedVisualization]);
  useEffect(() => () => { current.current++; controller.current?.abort(); }, []);
  useEffect(() => {
    let mounted = true;
    void listXrays().then(rows => {
      if (!mounted) return;
      setSaved(rows);
      if (rows.length && current.current === 0) showSaved(rows[0]);
    }).catch(() => { if (mounted) setStorageMessage('Saved analyses are unavailable in this browser.'); });
    return () => { mounted = false; };
  }, []);

  useGSAP(() => {
    const motion = gsap.matchMedia();
    motion.add(MOTION, () => {
      gsap.timeline({ defaults: { ease: 'expo.out' } })
        .from('.xr-heading .lx-eyebrow', { y: 14, autoAlpha: 0, duration: .65 })
        .from('.xr-heading h1', { y: 30, autoAlpha: 0, duration: .95 }, .1)
        .from('.xr-heading p', { y: 15, autoAlpha: 0, duration: .7 }, .24)
        .from('.xr-panel', { y: 35, autoAlpha: 0, duration: 1, stagger: .12, clearProps: 'transform,opacity,visibility' }, .25)
        .from('.xr-disclaimer', { y: 10, autoAlpha: 0, duration: .6 }, .5);
    });
    return () => motion.revert();
  }, { scope: root });

  useGSAP(() => {
    if (!result) return;
    const motion = gsap.matchMedia();
    motion.add(MOTION, () => {
      gsap.timeline({ defaults: { ease: 'power3.out' } })
        .from('.xr-results > *', { y: 18, autoAlpha: 0, duration: .6, stagger: .1, clearProps: 'transform,opacity,visibility' })
        .from('.xr-track i', { scaleX: 0, transformOrigin: 'left center', duration: .8, stagger: .12, clearProps: 'transform' }, .18);
    });
    return () => motion.revert();
  }, { scope: root, dependencies: [result], revertOnUpdate: true });

  function select(next?: File) {
    if (!next) return;
    setError('');
    if (!['image/jpeg', 'image/png'].includes(next.type)) { setError('Choose a JPG or PNG image.'); return; }
    if (next.size > MAX_SIZE) { setError('Choose an image smaller than 10 MB.'); return; }
    current.current++; controller.current?.abort(); setFile(next); setResult(null); setSavedVisualization(null); setActiveSaved(null); setStorageMessage(''); setBusy(false);
  }
  function onDrop(event: DragEvent<HTMLDivElement>) { event.preventDefault(); setDragging(false); if (!busy) select(event.dataTransfer.files[0]); }
  async function analyze() {
    if (!file || busy) return;
    const id = ++current.current; const request = new AbortController(); controller.current = request; setBusy(true); setSlow(false); setError(''); setResult(null); setSavedVisualization(null); setActiveSaved(null);
    const slowTimer = window.setTimeout(() => { if (id === current.current) setSlow(true); }, 5000);
    let timeout = 0;
    try {
      const work = runXray(file, request.signal).then(parseResult);
      const deadline = new Promise<never>((_, reject) => { timeout = window.setTimeout(() => { request.abort(); reject(new Error('The analysis service is taking longer than expected. Please try again shortly.')); }, 90000); });
      const output = await Promise.race([work, deadline]);
      if (id === current.current) {
        setResult(output);
        setStorageMessage('Saving analysis in this browser…');
        try {
          let visualization: Blob | null = null;
          if (output.image) {
            try { const imageResponse = await fetch(output.image, { signal: request.signal, cache: 'no-store', referrerPolicy: 'no-referrer' }); if (imageResponse.ok) { const blob = await imageResponse.blob(); if (blob.type.startsWith('image/') && blob.size <= 25 * 1024 * 1024) visualization = blob; } } catch { /* Save the scores even if the visualization cannot be stored. */ }
          }
          if (id !== current.current) return;
          const row: XrayStored = { id: crypto.randomUUID(), savedAt: new Date().toISOString(), fileName: file.name, file, result: { classification: output.classification, normal: output.normal, pneumonia: output.pneumonia }, visualization };
          await saveXray(row);
          if (id !== current.current) return;
          setActiveSaved(row.id); setSavedVisualization(visualization); setSaved(previous => [row, ...previous.filter(item => item.id !== row.id)]);
          setStorageMessage(output.image && !visualization ? 'Saved in this browser. The visualization could not be saved.' : 'Analysis and images saved in this browser.');
        } catch { if (id === current.current) setStorageMessage('Could not save this analysis in the browser.'); }
      }
    } catch (err) {
      if (id === current.current) setError(err instanceof Error && /model|image|longer/i.test(err.message) ? err.message : 'Analysis is unavailable right now. The service may be starting; please try again.');
    } finally { window.clearTimeout(slowTimer); window.clearTimeout(timeout); if (id === current.current) setBusy(false); }
  }
  function clear() { current.current++; controller.current?.abort(); setFile(null); setResult(null); setSavedVisualization(null); setActiveSaved(null); setStorageMessage(''); setError(''); setBusy(false); if (picker.current) picker.current.value = ''; }
  function showSaved(row: XrayStored) {
    current.current++; controller.current?.abort(); setFile(new File([row.file], row.fileName, { type: row.file.type }));
    setResult({ ...row.result, image: null }); setSavedVisualization(row.visualization); setActiveSaved(row.id); setError(''); setBusy(false);
    setStorageMessage(row.visualization ? 'Showing analysis saved in this browser.' : 'Showing saved scores; the visualization was not saved.');
  }
  async function removeSaved() {
    const row = pendingDelete;
    if (!row || removing) return;
    setRemoving(true); setRemoveError('');
    try { await deleteXray(row.id); setSaved(previous => previous.filter(item => item.id !== row.id)); if (activeSaved === row.id) clear(); setStorageMessage('Saved analysis removed from this browser.'); setPendingDelete(null); }
    catch { setRemoveError('Could not remove the saved analysis. Please try again.'); }
    finally { setRemoving(false); }
  }
  const preview = previewObject?.file === file ? previewObject.url : '';
  const resultImage = (savedVisualization && visualizationObject?.blob === savedVisualization ? visualizationObject.url : '') || result?.image || null;

  return <div className="lx lx-app" ref={root}>
    <div className="lx-app-bg" aria-hidden="true" /><AppNav />
    <main className="lx-xray-page">
      <div className="xr-heading"><div><span className="lx-eyebrow">IMAGE ANALYSIS <span> / </span> CHEST X-RAY</span><h1 className="lx-app-h1">A clearer look<br />at your X-ray<span>.</span></h1><p>Upload an image to explore a model score and a visual explanation, all in one place.</p></div></div>
      <div className="xr-layout">
        <section className="xr-panel xr-upload-panel" aria-labelledby="upload-title">
          <div className="xr-panel-heading"><div><span className="xr-step">01 / INPUT</span><h2 id="upload-title">Your X-ray</h2><p>Choose an image to get started.</p></div><span className="xr-icon" aria-hidden="true">↗</span></div>
          <input ref={picker} className="xr-file" id="xray-file" type="file" accept="image/png,image/jpeg" onChange={(e: ChangeEvent<HTMLInputElement>) => select(e.target.files?.[0])} disabled={busy} />
          <div className={`xr-drop ${dragging ? 'is-over' : ''} ${preview ? 'has-image' : ''}`} onDragOver={e => { e.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
            {preview ? <><img src={preview} alt="Selected image preview" />{busy && <div className="xr-scanning" aria-hidden="true"><i className="xr-scan-grid" /><i className="xr-scan-beam" /><b className="tl" /><b className="tr" /><b className="bl" /><b className="br" /></div>}<div className="xr-file-label"><span>{file?.name}</span><button type="button" onClick={clear} disabled={busy}>Remove</button></div></> : <><div className="xr-upload-icon" aria-hidden="true">↑</div><strong>Drop your image here</strong><span>or choose a file from your device</span><button type="button" className="xr-browse" onClick={() => picker.current?.click()} disabled={busy}>Choose image <span>↗</span></button></>}
          </div>
          <div className="xr-file-meta"><span><i /> JPG or PNG</span><span>Up to 10 MB</span></div>
          <button className="xr-analyze" type="button" onClick={analyze} disabled={!file || busy}><span>{busy ? 'Analyzing image…' : 'Analyze X-ray'}</span><span aria-hidden="true">↗</span></button>
          <p className="xr-privacy">Images are sent to Hugging Face for processing. Use synthetic or publicly shareable images only.</p>
          <p className="xr-privacy">Completed analyses and their images are saved in this browser until removed. Browser storage may be cleared or unavailable.</p>
          {storageMessage && <p className="xr-storage-message" role="status">{storageMessage}</p>}
          {saved.length > 0 && <div className="xr-history"><div className="xr-history-heading"><strong>Saved analyses</strong><span>{saved.length} on this device</span></div>{saved.map(row => <div className={`xr-history-row ${activeSaved === row.id ? 'is-active' : ''}`} key={row.id}><button type="button" className="xr-history-open" onClick={() => showSaved(row)} disabled={busy}><strong>{row.fileName}</strong><span>{new Date(row.savedAt).toLocaleString()} · {row.result.classification}</span></button><button type="button" className="xr-history-delete" onClick={() => { setRemoveError(''); setPendingDelete(row); }} disabled={busy} aria-label={`Delete saved analysis ${row.fileName}`}>Remove</button></div>)}</div>}
          <div aria-live="polite">{busy && <p className="xr-progress" role="status"><span className="xr-spinner" />{slow ? 'The service may be starting. Please keep this page open.' : 'Uploading and analyzing your image…'}</p>}{error && <p className="xr-error" role="alert">{error}</p>}</div>
        </section>
        <section className="xr-panel xr-result-panel" aria-labelledby="result-title">
          <div className="xr-panel-heading"><div><span className="xr-step">02 / RESULTS</span><h2 id="result-title">Analysis overview</h2><p>Model output and visual explanation.</p></div><span className={`xr-status ${result ? 'ready' : busy ? 'busy' : ''}`}><i />{result ? 'Complete' : busy ? 'Analyzing' : 'Awaiting image'}</span></div>
          {!result && busy ? <div className="xr-working" role="status" aria-live="polite">
            <div className="xr-working-top"><span className="xr-overline">ANALYZING</span><span className="xr-working-time">{elapsed}s</span></div>
            <h3>{elapsed < 2 ? 'Sending your image…' : slow ? 'Waking up the model…' : 'The model is reading your X-ray…'}</h3>
            <Pulse className="xr-working-pulse" />
            <ol className="xr-working-steps">
              {[['Send image', elapsed >= 2], ['Model reads the X-ray', false], ['Draw heat maps', false], ['Save in this browser', false]].map(([label, ok], k) => {
                const now = !ok && (k === 0 || (k === 1 && elapsed >= 2));
                return <li key={String(label)} className={ok ? 'on' : now ? 'now' : ''}><i aria-hidden="true" />{label as string}</li>;
              })}
            </ol>
            <p className="xr-working-note">{slow ? 'The model server sleeps when unused and can take up to a minute to start. Keep this page open.' : 'This usually takes a few seconds.'}</p>
          </div> : !result ? <div className="xr-empty"><h3>Your results will appear here</h3><p>Choose an image and start the analysis to see the model output.</p></div> : <div className="xr-results">
            <div className="xr-result-summary"><div><span className="xr-overline">MODEL CLASSIFICATION</span><h3>{result.classification}</h3><p>Research model output</p></div></div>
            <div className="xr-scores"><div className="xr-score-heading"><span>Model scores</span><span>Not diagnostic</span></div><div className="xr-score-row"><span>Normal</span><strong>{result.normal.toFixed(1)}%</strong></div><div className="xr-track"><i style={{ width: `${result.normal}%` }} /></div><div className="xr-score-row"><span>Pneumonia</span><strong>{result.pneumonia.toFixed(1)}%</strong></div><div className="xr-track coral"><i style={{ width: `${result.pneumonia}%` }} /></div><p>Scores are model outputs and may not reflect real-world probabilities.</p></div>
            <div className="xr-visual">
              <span className="xr-overline">UNDERSTANDING THE RESULT</span>
              <h3>What did the model look at?</h3>
              <div className="xr-explanation"><p>The model creates a visual map of image regions that influenced its output. The map can be incomplete or misleading and does not identify disease.</p></div>
              {resultImage ? <>
                <a className="xr-jump" href="#xe-title">See the step-by-step explanation below <span aria-hidden="true">↓</span></a>
              </> : <div className="xr-visual-missing">The model did not return a visualization for this image.</div>}
            </div>
          </div>}
        </section>
      </div>
      {result && resultImage && <XrayExplainer image={resultImage} classification={result.classification} normal={result.normal} pneumonia={result.pneumonia} />}
      <p className="xr-disclaimer">Research use only. This model has not been independently validated for diagnosis. Discuss medical questions with a qualified clinician.</p>
    </main>
    {pendingDelete && <ConfirmDialog title="Remove this analysis?" description="This removes the saved X-ray analysis and its images from this browser." detail={pendingDelete.fileName} busy={removing} error={removeError} onCancel={() => setPendingDelete(null)} onConfirm={() => void removeSaved()} />}
  </div>;
}
