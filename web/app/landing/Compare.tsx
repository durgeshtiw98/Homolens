'use client';

import { useRef } from 'react';
import { gsap, useGSAP, MOTION } from './gsap';
import { Sparkline } from './ui';

const REPORTS = [
  { id: 'A', tag: 'First report', when: 'Jan', inRange: 18, spark: [12, 13, 12.4, 13.2, 12.8, 13.6], rows: [['Vitamin D', '12.1', 0.2], ['Ferritin', '14', 0.25]], flags: 6, level: 3, best: false },
  { id: 'B', tag: 'Mid-year', when: 'Jun', inRange: 24, spark: [13, 14.2, 15, 16.4, 17.6, 18.5], rows: [['Vitamin D', '18.5', 0.45], ['Ferritin', '31', 0.55]], flags: 3, level: 2, best: false },
  { id: 'C', tag: 'Latest', when: 'Dec', inRange: 28, spark: [18, 20.5, 22, 25.2, 28, 31], rows: [['Vitamin D', '31.0', 0.82], ['Ferritin', '48', 0.8]], flags: 2, level: 1, best: true },
];

export default function Compare() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION, () => {
        gsap.timeline({ scrollTrigger: { trigger: '.lx-glass', start: 'top 85%', end: 'bottom 30%', scrub: 0.8 } })
          .fromTo('.lx-glass-a', { xPercent: -60, rotation: -18 }, { xPercent: 0, rotation: 0, ease: 'none' }, 0)
          .fromTo('.lx-glass-b', { xPercent: 60, rotation: 18 }, { xPercent: 0, rotation: 0, ease: 'none' }, 0);
        const tl = gsap.timeline({ scrollTrigger: { trigger: '.lx-cmp-grid', start: 'top 80%' } });
        tl.from('.lx-cmp', { y: 80, autoAlpha: 0, rotationX: -14, transformPerspective: 900, stagger: 0.12, duration: 1.1, ease: 'expo.out' })
          .from('.lx-cmp .lx-cmp-spark', { drawSVG: 0, duration: 1.2, stagger: 0.12, ease: 'power2.inOut' }, 0.3)
          .from('.lx-cmp-bar i', { scaleX: 0, transformOrigin: 'left', duration: 1, stagger: 0.05, ease: 'power3.out' }, 0.4);
        gsap.utils.toArray<HTMLElement>('.lx-cmp-big b').forEach((el) => {
          const end = Number(el.dataset.v);
          const o = { v: 0 };
          gsap.to(o, { v: end, duration: 1.4, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%' }, onUpdate: () => { el.textContent = String(Math.round(o.v)); } });
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} id="compare" className="lx-sec lx-compare">
      <div className="lx-wrap">
        <div className="lx-sec-head">
          <div>
            <span className="lx-eyebrow">Compare</span>
            <h2 className="lx-h2">Don’t guess. Compare.</h2>
          </div>
          <p className="lx-lead">Put reports side by side. See what moved, what settled and what is still worth asking about.</p>
        </div>

        <div className="lx-glass" aria-hidden="true">
          <div className="lx-glass-a" />
          <div className="lx-glass-b" />
        </div>

        <div className="lx-cmp-grid">
          {REPORTS.map((r) => (
            <article key={r.id} className={`lx-cmp${r.best ? ' is-best' : ''}`}>
              <div className="lx-cmp-head">
                <span>Report {r.id} · {r.when}</span>
                <span className={`lx-cmp-tag${r.best ? ' on' : ''}`}>{r.tag}</span>
              </div>
              <h3>{r.when} blood panel</h3>
              <div className="lx-cmp-big"><b data-v={r.inRange}>{r.inRange}</b><span>/30 in range</span></div>
              <small className="lx-cmp-sub">markers inside the lab reference range</small>
              <Sparkline values={r.spark} w={300} h={44} color={r.best ? 'var(--blood)' : 'rgba(255,255,255,.6)'} className="lx-cmp-spark" fill />
              {r.rows.map(([n, v, f]) => (
                <div key={n as string} className="lx-cmp-row">
                  <span>{n}</span><span>{v}</span>
                  <div className="lx-cmp-bar"><i style={{ transform: `scaleX(${f})` }} className={r.best ? 'hot' : ''} /></div>
                </div>
              ))}
              <div className="lx-cmp-flags">
                <span>To discuss</span>
                <span className="lx-cmp-lv">{[0, 1, 2].map((k) => <i key={k} className={k < r.level ? 'on' : ''} />)}</span>
                <b>{r.flags}</b>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
