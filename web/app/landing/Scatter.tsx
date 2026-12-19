'use client';

import { useEffect, useRef, useState } from 'react';
import { SOURCES } from './data';
import { gsap, SplitText, useGSAP, MOTION } from './gsap';
import { Drop, Sparkline } from './ui';

// left / top in %, rotation in deg, start offsets for the scattered state
const SPOTS = [
  { l: 7, t: 16, r: -7, fx: -160, fy: -80 },
  { l: 74, t: 12, r: 6, fx: 180, fy: -100 },
  { l: 3, t: 62, r: 5, fx: -200, fy: 60 },
  { l: 78, t: 58, r: -6, fx: 200, fy: 80 },
  { l: 41, t: 80, r: 3, fx: 0, fy: 200 },
];

export default function Scatter() {
  const root = useRef<HTMLElement>(null);
  const [size, setSize] = useState({ w: 1440, h: 900 });

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(root.current!);
    return () => ro.disconnect();
  }, []);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION, () => {
        const split = SplitText.create('.lx-scatter-copy p', { type: 'words' });
        gsap.set(split.words, { opacity: 0.14 });
        const cards = gsap.utils.toArray<HTMLElement>('.lx-src');

        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: { trigger: root.current, start: 'top top', end: '+=180%', pin: true, scrub: 0.8 },
        });
        cards.forEach((c, i) => {
          const s = SPOTS[i];
          tl.fromTo(c, { x: s.fx, y: s.fy, rotation: s.r * 2.2, autoAlpha: 0, filter: 'blur(8px)' }, { x: 0, y: 0, rotation: s.r, autoAlpha: 1, filter: 'blur(0px)', duration: 1 }, i * 0.12);
        });
        tl.fromTo('.lx-scatter-line', { drawSVG: 0 }, { drawSVG: '100%', duration: 1, stagger: 0.1 }, 0.5)
          .to(split.words, { opacity: 1, stagger: 0.05, duration: 0.3 }, 0.3)
          .to('.lx-scatter-glow', { opacity: 1, duration: 1.6 }, 0.8);
        cards.forEach((c, i) => {
          tl.to(c, { left: '50%', top: '50%', xPercent: -50, yPercent: -50, rotation: 0, scale: 0.35, autoAlpha: 0, duration: 1 }, 2.4 + i * 0.05);
        });
        tl.to('.lx-scatter-line', { drawSVG: '100% 100%', duration: 0.9 }, 2.4)
          .to('.lx-scatter-copy', { scale: 0.9, autoAlpha: 0, filter: 'blur(6px)', duration: 0.8 }, 2.5)
          .fromTo('.lx-scatter-core', { scale: 0.3, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.8, ease: 'back.out(2)' }, 3.1)
          .fromTo('.lx-scatter-core small', { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.5 }, 3.5)
          .to({}, { duration: 0.4 });

        return () => split.revert();
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className="lx-scatter" aria-label="Your results are scattered">
      <div className="lx-scatter-glow" />
      <svg className="lx-scatter-lines" viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden="true">
        {SPOTS.map((s, i) => {
          const x = ((s.l + 7) / 100) * size.w;
          const y = ((s.t + 6) / 100) * size.h;
          const cx = size.w / 2;
          const cy = size.h / 2;
          const mx = (x + cx) / 2 + (i % 2 ? 1 : -1) * size.w * 0.06;
          const my = (y + cy) / 2 + (i % 2 ? -1 : 1) * size.h * 0.08;
          return <path key={i} className="lx-scatter-line" d={`M${x},${y} Q${mx},${my} ${cx},${cy}`} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="1" />;
        })}
      </svg>
      {SOURCES.map((s, i) => (
        <div key={s.name} className="lx-src" style={{ left: `${SPOTS[i].l}%`, top: `${SPOTS[i].t}%`, transform: `rotate(${SPOTS[i].r}deg)` }}>
          <div className="lx-src-head">
            <span className="lx-src-file"><i>{s.name === 'Phone photo' ? 'IMG' : 'PDF'}</i>{s.name}</span>
            <span>{s.when}</span>
          </div>
          <div className="lx-src-val">{s.value}<small>{s.unit}</small></div>
          <div className="lx-src-label">{s.label}</div>
          <Sparkline values={s.spark} w={170} h={28} color="rgba(255,255,255,.7)" className="lx-src-spark" />
        </div>
      ))}
      <div className="lx-scatter-core" aria-hidden="true">
        <span><Drop size={30} /></span>
        <small>One connected picture</small>
      </div>
      <div className="lx-scatter-copy">
        <p>
          Your results live in five places. <span className="lx-dim">Each report shows one day.</span> Hemolens shows the whole story.
        </p>
      </div>
    </section>
  );
}
