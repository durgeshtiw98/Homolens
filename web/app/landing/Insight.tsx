'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { gsap, useGSAP, MOTION } from './gsap';
import { Arrow, Drop } from './ui';

const TABS = [
  {
    name: 'Flags odd results', icon: '!', sub: 'Spots values that break from your history',
    tag: 'Unusual result', tone: 'amber', title: 'This glucose result is higher than your last four reports.',
    row: ['Last 4 reports', '88–94 mg/dL'], lo: 60, hi: 130, band: [70, 99], value: 112, unit: 'mg/dL',
    action: 'Add to doctor questions', prompt: 'Was I fasting before this test?',
  },
  {
    name: 'Shows the range', icon: '↔', sub: 'Every value placed on its reference range',
    tag: 'In range', tone: 'mint', title: 'Hemoglobin sits near the middle of the range.',
    row: ['Reference range', '13.0–17.0 g/dL'], lo: 11, hi: 19, band: [13, 17], value: 14, unit: 'g/dL',
    action: 'See the trend', prompt: 'How has my hemoglobin changed this year?',
  },
  {
    name: 'Suggests questions', icon: '?', sub: 'Turns changes into questions for your visit',
    tag: 'Question ready', tone: 'blood', title: 'Vitamin D rose 18.9 ng/mL in eleven months.',
    row: ['Since January', '+18.9 ng/mL'], lo: 0, hi: 60, band: [30, 100], value: 31, unit: 'ng/mL',
    action: 'Save question', prompt: 'Should I keep the same supplement dose?',
  },
];
const DWELL = 5;

export default function Insight() {
  const root = useRef<HTMLElement>(null);
  const typed = useRef<HTMLSpanElement>(null);
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  const t = TABS[i];
  const pos = (v: number) => `${Math.max(0, Math.min(100, ((v - t.lo) / (t.hi - t.lo)) * 100))}%`;

  useEffect(() => {
    if (!auto) return;
    const id = setTimeout(() => setI((x) => (x + 1) % TABS.length), DWELL * 1000);
    return () => clearTimeout(id);
  }, [i, auto]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION, () => {
        gsap.from('.lx-ins-frame', { y: 80, rotationX: 12, transformPerspective: 1000, autoAlpha: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.lx-ins', start: 'top 75%' } });
        gsap.from('.lx-ins-tab', { y: 24, autoAlpha: 0, stagger: 0.08, duration: 0.8, ease: 'expo.out', scrollTrigger: { trigger: '.lx-ins-tabs', start: 'top 90%' } });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  useGSAP(
    () => {
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      gsap.fromTo('.lx-ins-card > *', { y: 12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.06, duration: reduce ? 0 : 0.5, ease: 'power3.out' });
      gsap.fromTo('.lx-ins-knob', { left: pos(t.lo) }, { left: pos(t.value), duration: reduce ? 0 : 1.1, ease: 'expo.out', delay: 0.2 });
      if (auto) gsap.fromTo(`.lx-ins-tab:nth-child(${i + 1}) .lx-ins-prog`, { scaleX: 0 }, { scaleX: 1, duration: DWELL, ease: 'none' });
      // typewriter in the ask bar
      const el = typed.current!;
      const o = { n: 0 };
      el.textContent = '';
      gsap.to(o, { n: t.prompt.length, duration: reduce ? 0 : t.prompt.length * 0.035, delay: 0.5, ease: 'none', onUpdate: () => { el.textContent = t.prompt.slice(0, Math.round(o.n)); } });
    },
    { scope: root, dependencies: [i, auto], revertOnUpdate: true },
  );

  return (
    <section ref={root} id="insight" className="lx-sec lx-light lx-ins">
      <div className="lx-wrap lx-ins-grid">
        <div>
          <span className="lx-eyebrow">Smart checks</span>
          <h2 className="lx-h2">Explanations that<br /><span className="lx-dim">ask better questions.</span></h2>
          <p className="lx-lead" style={{ marginTop: 18 }}>Hemolens compares each value with your history and its range, then helps you write down what to ask.</p>
          <Link href="/upload" className="lx-btn lx-btn-dark" style={{ marginTop: 28 }}>Upload a report <span className="lx-btn-ic"><Arrow size={14} /></span></Link>
          <div className="lx-ins-tabs" role="tablist" aria-label="Smart check examples">
            {TABS.map((x, k) => (
              <button key={x.name} role="tab" aria-selected={k === i} className="lx-ins-tab" onClick={() => { setAuto(false); setI(k); }}>
                <i>{x.icon}</i>
                <b>{x.name}</b>
                <small>{x.sub}</small>
                <span className="lx-ins-prog" />
              </button>
            ))}
          </div>
        </div>

        <div className="lx-ins-frame">
          <div className="lx-ins-card" role="tabpanel" aria-live="polite">
            <div className="lx-ins-top">
              <span className="lx-logo"><span className="lx-logo-mark"><Drop size={12} /></span><span>Hemolens<small>Check mode</small></span></span>
              <span className={`lx-ins-tag ${t.tone}`}>{t.tag}</span>
            </div>
            <h3>{t.title}</h3>
            <div className="lx-ins-row"><span>{t.row[0]}</span><b>{t.row[1]}</b></div>
            <div className="lx-ins-track">
              <div className="lx-ins-band" style={{ left: pos(t.band[0]), right: `calc(100% - ${pos(t.band[1])})` }} />
              <div className="lx-ins-knob"><span>{t.value}</span></div>
            </div>
            <div className="lx-ins-scale"><span>{t.lo}</span><span>Range {t.band[0]}–{t.band[1]} {t.unit}</span><span>{t.hi}</span></div>
            <button className="lx-ins-act">{t.action}</button>
          </div>
          <div className="lx-ins-ask">
            <span>+</span>
            <span className="lx-ins-typed"><span ref={typed} /><i className="lx-caret" /></span>
            <span className="lx-ins-go"><Arrow size={14} /></span>
          </div>
        </div>
      </div>
    </section>
  );
}
