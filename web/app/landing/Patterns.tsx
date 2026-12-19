'use client';

import { useRef, useState } from 'react';
import { PATTERNS } from './data';
import { gsap, useGSAP, MOTION } from './gsap';
import { Arrow, Sparkline } from './ui';

const DOWN = [10, 9.4, 8.1, 6.8, 5.2, 4.4];
const UP = [4.4, 5.1, 6.2, 7.6, 8.9, 10];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_');

export default function Patterns() {
  const root = useRef<HTMLElement>(null);
  const [pid, setPid] = useState(PATTERNS[0].id);
  const p = PATTERNS.find((x) => x.id === pid)!;

  // Pinned scrub: raw lab lines are scanned into readable cards, left to right.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION, () => {
        const cards = gsap.utils.toArray<HTMLElement>('.lx-pcard');
        const n = cards.length;
        gsap.set('.lx-pcard-vis', { clipPath: 'inset(0 100% 0 0)' });
        gsap.set('.lx-connector', { scale: 0 });
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: { trigger: root.current, start: 'top top', end: '+=160%', pin: true, scrub: 0.6 },
        });
        tl.from('.lx-pcard', { y: 60, autoAlpha: 0, stagger: 0.08, duration: 0.4, ease: 'power2.out' }, 0)
          .fromTo('.lx-scan', { left: '-4%', autoAlpha: 0 }, { left: '104%', autoAlpha: 1, duration: 2 }, 0.4)
          .to('.lx-scan', { autoAlpha: 0, duration: 0.15 }, 2.3);
        cards.forEach((c, i) => {
          const at = 0.4 + (i / n) * 2;
          const d = 2 / n;
          tl.to(c.querySelector('.lx-pcard-vis'), { clipPath: 'inset(0 0% 0 0)', duration: d }, at)
            .to(c.querySelector('.lx-pcard-raw'), { clipPath: 'inset(0 0 0 100%)', duration: d }, at);
          const conn = c.querySelector('.lx-connector');
          if (conn) tl.to(conn, { scale: 1, duration: 0.12, ease: 'back.out(3)' }, at + d);
        });
        tl.from('.lx-pat-sum', { y: 20, autoAlpha: 0, duration: 0.3 }, 2.3);

        // after the scan, a highlight travels through the chain like a ripple
        const pulse = gsap.timeline({ repeat: -1, repeatDelay: 1.4, paused: true });
        cards.forEach((c, i) => {
          pulse.to(c, { boxShadow: 'inset 0 0 0 1px rgba(255,77,94,.9), 0 0 40px -6px rgba(255,77,94,.55)', duration: 0.35, ease: 'power2.out' }, i * 0.45)
            .to(c, { boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.14), 0 0 0 0 rgba(255,77,94,0)', duration: 0.7, ease: 'power2.in' }, i * 0.45 + 0.4);
        });
        tl.eventCallback('onUpdate', () => {
          if (tl.progress() > 0.97) pulse.play();
          else pulse.pause(0);
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  useGSAP(
    () => {
      gsap.fromTo('.lx-pcard-anim', { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.06, ease: 'power3.out' });
      gsap.fromTo('.lx-pat-spark', { drawSVG: 0 }, { drawSVG: '100%', duration: 1, stagger: 0.15, ease: 'power2.inOut' });
    },
    { scope: root, dependencies: [pid] },
  );

  return (
    <section ref={root} id="patterns" className="lx-sec lx-patterns">
      <div className="lx-wrap">
        <div className="lx-sec-head">
          <div>
            <span className="lx-eyebrow">Patterns</span>
            <h2 className="lx-h2">One low marker<br /><span className="lx-dim">is rarely alone.</span></h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'flex-start' }}>
            <p className="lx-lead">Raw lab lines become a chain you can follow: what moved first and what tends to move with it.</p>
            <div className="lx-chips">
              {PATTERNS.map((x) => (
                <button key={x.id} className="lx-pill" aria-pressed={x.id === pid} onClick={() => setPid(x.id)}>{x.label}</button>
              ))}
            </div>
          </div>
        </div>

        <div className="lx-pat-chain" aria-live="polite">
          <div className="lx-scan" aria-hidden="true"><span className="lx-scan-dust" /></div>
          {p.steps.map((st, i) => (
            <article key={i} className="lx-pcard">
              <pre className="lx-pcard-raw" aria-hidden="true">
{`<lab.${slug(st.name)}>
  flag: ${st.dir === 'down' ? 'L' : 'H'}
  order: ${slug(st.order)}
  trend: ${st.dir === 'down' ? '-0.4/mo' : '+0.3/mo'}
  ref: lab_range
</lab.${slug(st.name)}>`}
              </pre>
              <div className="lx-pcard-vis">
                <div className="lx-pcard-head lx-pcard-anim">
                  <span>{st.name}</span>
                  <small>{st.order}</small>
                </div>
                <div>
                  <div className="lx-pcard-dir lx-pcard-anim" style={{ color: st.dir === 'down' ? 'var(--amber)' : 'var(--blood2)' }}>
                    {st.dir === 'down' ? '↓ Lower' : '↑ Higher'}
                  </div>
                  <div className="lx-pcard-cap lx-pcard-anim">{st.caption}</div>
                  <Sparkline values={st.dir === 'down' ? DOWN : UP} w={200} h={36} color={st.dir === 'down' ? 'var(--amber)' : 'var(--blood2)'} className="lx-pat-spark" fill />
                </div>
              </div>
              {i < p.steps.length - 1 && <span className="lx-connector" aria-hidden="true"><Arrow size={11} /></span>}
            </article>
          ))}
        </div>

        <div className="lx-pat-sum">
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--blood)' }} />
          <b>{p.summary}</b>
          <span>· Educational, not a diagnosis</span>
        </div>
      </div>
    </section>
  );
}
