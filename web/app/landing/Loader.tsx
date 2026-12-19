'use client';

import { useMemo, useRef } from 'react';
import { gsap, useGSAP, REDUCED, MOTION } from './gsap';
import { Drop } from './ui';

const STAGES = ['Reading markers', 'Checking ranges', 'Linking reports', 'Building your trends'];
const N = 26; // grid size of the dot-matrix drop

/** Cells inside a drop silhouette, sorted bottom-up so the drop "fills" like a vial. */
function dropCells() {
  const cells: { x: number; y: number }[] = [];
  for (let gy = 0; gy < N; gy++) {
    for (let gx = 0; gx < N; gx++) {
      const x = (gx + 0.5) / N * 2 - 1; // -1..1
      const y = (gy + 0.5) / N * 2 - 1;
      let half: number;
      if (y < 0.15) half = 0.7 * Math.pow((y + 1) / 1.15, 1.4);
      else half = 0.7 * Math.sqrt(Math.max(0, 1 - ((y - 0.15) / 0.85) ** 2));
      if (Math.abs(x) <= half) cells.push({ x: gx, y: gy });
    }
  }
  return cells.sort((a, b) => b.y - a.y || a.x - b.x);
}

export default function Loader({ onDone }: { onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const cells = useMemo(dropCells, []);

  useGSAP(
    () => {
      const seen = sessionStorage.getItem('hl-intro') === '1';
      const mm = gsap.matchMedia();
      mm.add(REDUCED, () => {
        gsap.set(root.current, { autoAlpha: 0 });
        onDone();
      });
      mm.add(MOTION, () => {
        if (seen) {
          gsap.set(root.current, { autoAlpha: 0 });
          onDone();
          return;
        }
        const num = root.current!.querySelector('.lx-loader-count')!;
        const stage = root.current!.querySelector('.lx-loader-stage')!;
        const rects = root.current!.querySelectorAll<SVGRectElement>('.lx-mx rect');
        const p = { v: 0 };
        let lit = 0;
        const tl = gsap.timeline({ onComplete: () => sessionStorage.setItem('hl-intro', '1') });
        tl.from(rects, { scale: 0, transformOrigin: '50% 50%', duration: 0.5, stagger: { each: 0.0015, from: 'random' }, ease: 'back.out(2)' })
          .to(p, {
            v: 100,
            duration: 2.4,
            ease: 'power2.inOut',
            onUpdate: () => {
              num.textContent = String(Math.round(p.v));
              stage.textContent = STAGES[Math.min(STAGES.length - 1, Math.floor(p.v / 26))];
              const target = Math.round((p.v / 100) * rects.length);
              while (lit < target) rects[lit++].classList.add('on');
            },
          }, 0.2)
          .to('.lx-loader-bar', { scaleX: 1, duration: 2.4, ease: 'power2.inOut' }, 0.2)
          .to('.lx-mx', { scale: 0.6, autoAlpha: 0, duration: 0.5, ease: 'power2.in' }, '+=0.1')
          .to(root.current, { yPercent: -100, duration: 0.9, ease: 'expo.inOut' }, '-=0.15')
          .add(onDone, '-=0.55')
          .set(root.current, { autoAlpha: 0 });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <div ref={root} className="lx-loader" aria-hidden="true">
      <svg className="lx-mx" viewBox={`0 0 ${N} ${N}`}>
        {cells.map((c, i) => (
          <rect key={i} x={c.x + 0.12} y={c.y + 0.12} width="0.76" height="0.76" rx="0.12" />
        ))}
      </svg>
      <div className="lx-loader-row">
        <div>
          <span className="lx-logo"><span className="lx-logo-mark"><Drop size={13} /></span>Hemolens</span>
          <span className="lx-loader-stage">Reading markers</span>
        </div>
        <div className="lx-loader-num">
          <span className="lx-loader-count">0</span>
          <small>%</small>
        </div>
      </div>
      <div className="lx-loader-line"><div className="lx-loader-bar" /></div>
    </div>
  );
}
