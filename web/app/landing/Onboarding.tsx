'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { gsap, useGSAP } from './gsap';
import { fmtDate, useReports } from '../lib/report/store';
import { Arrow, Drop } from './ui';

const STEP_NAMES = ['You', 'Focus', 'Reading', 'Summary'];
const WHO = [
  ['Me', 'My own report'],
  ['A parent', 'Helping family'],
  ['My child', 'Paediatric report'],
  ['Someone else', 'Caring for another'],
];
const FOCUS = [
  ['Energy & iron', 'Hemoglobin, ferritin'],
  ['Vitamins', 'D, B12, calcium'],
  ['Heart & lipids', 'LDL, HDL, triglycerides'],
  ['Blood sugar', 'Glucose, HbA1c'],
];
const CHIPS = ['HGB', 'B12', 'VTD', 'LDL', 'A1C', 'TSH'];
const CHECKS = ['Markers found', 'Ranges checked', 'Trends linked', 'Notes written'];

export default function Onboarding({ onClose }: { onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [who, setWho] = useState(0);
  const [focus, setFocus] = useState(1);
  const [pct, setPct] = useState(0);

  // focus handling + Esc
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    root.current?.querySelector<HTMLElement>('input,button')?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && root.current) {
        const items = root.current.querySelectorAll<HTMLElement>('button:not([disabled]),input,a[href]');
        const a = items[0], b = items[items.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
        else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
      }
    };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); prev?.focus(); };
  }, [onClose]);

  // open animation
  useGSAP(() => {
    gsap.from('.lx-modal', { y: 30, scale: 0.96, autoAlpha: 0, duration: 0.6, ease: 'expo.out' });
    gsap.from(root.current, { autoAlpha: 0, duration: 0.3 });
  }, { scope: root });

  // step transition
  useGSAP(() => {
    gsap.fromTo(body.current!.children, { x: 24, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.5, stagger: 0.05, ease: 'power3.out' });
  }, { scope: root, dependencies: [step] });

  // "reading" step: progress ring, orbiting chips, checks
  useGSAP(() => {
    if (step !== 2) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const p = { v: 0 };
    const tl = gsap.timeline();
    tl.to(p, { v: 100, duration: reduce ? 0 : 2.8, ease: 'power1.inOut', onUpdate: () => setPct(Math.round(p.v)) })
      .fromTo('.lx-build-ring', { drawSVG: 0 }, { drawSVG: '100%', duration: reduce ? 0 : 2.8, ease: 'power1.inOut' }, 0)
      .from('.lx-build-chip', { scale: 0, autoAlpha: 0, stagger: 0.35, duration: 0.5, ease: 'back.out(3)' }, 0.2)
      .from('.lx-build-link', { drawSVG: 0, stagger: 0.35, duration: 0.5 }, 0.3);
    return () => tl.kill();
  }, { scope: root, dependencies: [step], revertOnUpdate: true });

  const done = pct >= 100;
  const reports = useReports();
  const latest = reports && reports.length ? reports[reports.length - 1] : null;
  const outside = latest ? latest.results.filter((r) => r.status === 'low' || r.status === 'high').length : 0;
  const who0 = name.trim() ? `${name.trim()}'s` : WHO[who][0] === 'Me' ? 'Your' : `${WHO[who][0]}'s`;

  return (
    <div ref={root} className="lx-modal-bg" onMouseDown={onClose}>
      <div className="lx-modal" role="dialog" aria-modal="true" aria-labelledby="ob-title" onMouseDown={(e) => e.stopPropagation()}>
        <div className="lx-modal-top">
          <span className="lx-logo"><span className="lx-logo-mark"><Drop size={13} /></span>Hemolens</span>
          <div>
            <button className="lx-icon-btn" onClick={() => { setStep(0); setPct(0); }}>Reset</button>
            <button className="lx-icon-btn" onClick={onClose} aria-label="Close">✕</button>
          </div>
        </div>
        <div className="lx-steps" aria-hidden="true">
          {STEP_NAMES.map((n, i) => <span key={n} className={i <= step ? 'done' : ''}>{n}</span>)}
        </div>

        <div ref={body} className="lx-modal-body">
          {step === 0 && (
            <>
              <span className="lx-eyebrow">01 · About you</span>
              <h3 id="ob-title">Let’s set up your report view.</h3>
              <p>Nothing you type leaves this page.</p>
              <label className="lx-field">
                Name (optional)
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Asha" maxLength={30} />
              </label>
              <div className="lx-options">
                {WHO.map(([t, s], i) => (
                  <button key={t} className="lx-option" aria-pressed={i === who} onClick={() => setWho(i)}>{t}<small>{s}</small></button>
                ))}
              </div>
              <div className="lx-modal-actions">
                <button className="lx-btn lx-btn-primary" onClick={() => setStep(1)}>Continue</button>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <span className="lx-eyebrow">02 · Focus</span>
              <h3 id="ob-title">What should we look at first?</h3>
              <p>Pick the area you most want explained.</p>
              <div className="lx-options">
                {FOCUS.map(([t, s], i) => (
                  <button key={t} className="lx-option" aria-pressed={i === focus} onClick={() => setFocus(i)}>{t}<small>{s}</small></button>
                ))}
              </div>
              <div className="lx-modal-actions">
                <button className="lx-btn lx-btn-ghost" onClick={() => setStep(0)}>Back</button>
                <button className="lx-btn lx-btn-primary" onClick={() => { setPct(0); setStep(2); }}>Set up my view</button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <span className="lx-eyebrow" style={{ alignSelf: 'center' }}>03 · Reading</span>
              <div className="lx-build">
                <svg viewBox="0 0 200 200" aria-hidden="true">
                  <circle cx="100" cy="100" r="44" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="3" />
                  <circle className="lx-build-ring" cx="100" cy="100" r="44" fill="none" stroke="#FF4D5E" strokeWidth="3" strokeLinecap="round" transform="rotate(-90 100 100)" />
                  {CHIPS.map((_, i) => {
                    const a = (i / CHIPS.length) * Math.PI * 2 - Math.PI / 2;
                    return <line key={i} className="lx-build-link" x1={100 + Math.cos(a) * 46} y1={100 + Math.sin(a) * 46} x2={100 + Math.cos(a) * 84} y2={100 + Math.sin(a) * 84} stroke="rgba(255,255,255,.25)" />;
                  })}
                </svg>
                <div className="lx-build-core"><Drop size={24} /></div>
                {CHIPS.map((c, i) => {
                  const a = (i / CHIPS.length) * Math.PI * 2 - Math.PI / 2;
                  return <span key={c} className="lx-build-chip" style={{ left: 100 + Math.cos(a) * 88, top: 100 + Math.sin(a) * 88 }}>{c}</span>;
                })}
                <span className="lx-build-pct">{pct}%</span>
              </div>
              <h3 id="ob-title" style={{ textAlign: 'center' }}>{done ? 'Your view is ready' : 'Setting up your view'}</h3>
              <div className="lx-checks" aria-live="polite">
                {CHECKS.map((c, i) => <span key={c} className={pct >= (i + 1) * 25 ? 'on' : ''}>{c}</span>)}
              </div>
              <div className="lx-modal-actions" style={{ justifyContent: 'center' }}>
                <button className="lx-btn lx-btn-primary" disabled={!done} style={{ opacity: done ? 1 : 0.4 }} onClick={() => setStep(3)}>See my summary</button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <span className="lx-eyebrow">04 · Your report</span>
              <h3 id="ob-title">{who0} results, explained.</h3>
              <p>Focus: {FOCUS[focus][0]}.</p>
              {latest ? (
                <div className="lx-summary">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted)' }}>
                    <span>Latest report · {fmtDate(latest.date)}</span>
                    <span className={`lx-tag ${outside ? 'tone-low' : 'tone-ok'}`}>{outside ? `${outside} outside range` : 'All in range'}</span>
                  </div>
                  <div className="lx-summary-row">
                    <div><small>Markers</small><strong>{latest.results.length}</strong></div>
                    <div><small>In range</small><strong className="tone-ok">{latest.results.filter((r) => r.status === 'in').length}</strong></div>
                    <div><small>To discuss</small><strong className="tone-low">{outside}</strong></div>
                  </div>
                </div>
              ) : (
                <div className="lx-summary">
                  <p style={{ color: 'var(--text)' }}>No report yet.</p>
                  <p style={{ marginTop: 6 }}>Upload a PDF or a photo of your blood report. It is read in your browser and saved only on this device.</p>
                </div>
              )}
              <div className="lx-modal-actions">
                <button className="lx-btn lx-btn-ghost" onClick={() => { setStep(0); setPct(0); }}>Start over</button>
                {latest ? (
                  <Link href="/dashboard" className="lx-btn lx-btn-primary">See my results <span className="lx-btn-ic"><Arrow size={14} /></span></Link>
                ) : (
                  <Link href="/upload" className="lx-btn lx-btn-primary">Upload a report <span className="lx-btn-ic"><Arrow size={14} /></span></Link>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
