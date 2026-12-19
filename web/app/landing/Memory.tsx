'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MEMORY_POINTS } from './data';
import { areaPath, smoothPath, type Pt } from './chart';
import { gsap, useGSAP, MOTION } from './gsap';

export default function Memory() {
  const root = useRef<HTMLElement>(null);
  const svgBox = useRef<SVGSVGElement>(null);
  const valRef = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState({ w: 1440, h: 520 });

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(svgBox.current!);
    return () => ro.disconnect();
  }, []);

  const geo = useMemo(() => {
    const { w, h } = size;
    const lo = 5, hi = 40;
    const x = (i: number) => w * 0.04 + (i / (MEMORY_POINTS.length - 1)) * w * 0.64;
    const y = (v: number) => h * 0.12 + (1 - (v - lo) / (hi - lo)) * h * 0.72;
    const pts: Pt[] = MEMORY_POINTS.map((p, i) => [x(i), y(p.value)]);
    // continue the line toward the right edge as a faint forecast
    const tail: Pt[] = [pts[pts.length - 1], [w * 0.84, y(33.5)], [w * 1.02, y(35)]];
    return { pts, tail, y };
  }, [size]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION, () => {
        const counter = { v: MEMORY_POINTS[0].value };
        const n = MEMORY_POINTS.length;
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: { trigger: root.current, start: 'top top', end: '+=220%', pin: true, scrub: 0.7 },
        });
        tl.fromTo('.lx-mline', { drawSVG: 0 }, { drawSVG: '100%', duration: 4 })
          .fromTo('.lx-marea', { autoAlpha: 0 }, { autoAlpha: 1, duration: 4 }, 0)
          .to(counter, { v: MEMORY_POINTS[n - 1].value, duration: 4, onUpdate: () => { if (valRef.current) valRef.current.textContent = counter.v.toFixed(1); } }, 0)
          .from('.lx-mbar', { scaleX: 0, duration: 4 }, 0)
          .fromTo('.lx-mtail', { drawSVG: 0 }, { drawSVG: '100%', duration: 1 }, 4)
          .from('.lx-mcard', { x: 60, autoAlpha: 0, stagger: 0.6, duration: 0.8, ease: 'power2.out' }, 0.2);
        gsap.utils.toArray<SVGGElement>('.lx-mpt').forEach((g, i) => {
          tl.from(g, { autoAlpha: 0, scale: 0.4, transformOrigin: '0px 0px', duration: 0.3, ease: 'back.out(3)' }, (i / (n - 1)) * 4 - 0.05);
        });
      });
      return () => mm.revert();
    },
    { scope: root, dependencies: [geo], revertOnUpdate: true },
  );

  const { pts, tail, y } = geo;
  const refY = y(30);

  return (
    <section ref={root} id="memory" className="lx-memory" aria-label="Your history">
      <div className="lx-mem-head">
        <div className="lx-wrap">
          <span className="lx-eyebrow">Report memory</span>
          <h2 className="lx-h2">Every report makes<br /><span className="lx-dim">your history sharper.</span></h2>
          <p className="lx-lead" style={{ marginTop: 18 }}>Each new report is added to your timeline, so a single number becomes a direction you can talk through with your doctor.</p>
        </div>
      </div>

      <svg ref={svgBox} className="lx-mem-svg" viewBox={`0 0 ${size.w} ${size.h}`} role="img" aria-label="Vitamin D rose from 12.1 to 31.0 ng/mL across five reports">
        <defs>
          <linearGradient id="lxMemArea" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#6BF0B0" stopOpacity=".22" />
            <stop offset="1" stopColor="#6BF0B0" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="0" x2={size.w} y1={refY} y2={refY} stroke="rgba(255,255,255,.18)" strokeDasharray="5 6" />
        <text x={size.w * 0.04} y={refY - 8} fontSize="11" fill="#5E646D">Range starts · 30 ng/mL</text>
        <path className="lx-marea" d={areaPath(pts, size.h)} fill="url(#lxMemArea)" />
        <path className="lx-mline" d={smoothPath(pts)} fill="none" stroke="#6BF0B0" strokeWidth="2.4" strokeLinecap="round" />
        <path className="lx-mtail" d={smoothPath(tail)} fill="none" stroke="rgba(107,240,176,.4)" strokeWidth="1.6" strokeDasharray="4 6" />
        {pts.map((p, i) => (
          <g key={i} className="lx-mpt" transform={`translate(${p[0]},${p[1]})`}>
            <line y1="0" y2={size.h - p[1]} stroke="rgba(255,255,255,.08)" strokeDasharray="2 4" />
            <circle r="5" fill="#0B0C0E" stroke="#6BF0B0" strokeWidth="2" />
            <g transform="translate(-50,-34)">
              <rect width="100" height="22" rx="11" fill="rgba(30,33,38,.95)" stroke="rgba(255,255,255,.12)" />
              <text x="50" y="15" textAnchor="middle" fontSize="11" fill="#ECEEF1">{MEMORY_POINTS[i].at} · {MEMORY_POINTS[i].label}</text>
            </g>
          </g>
        ))}
      </svg>

      <div className="lx-mem-cards">
        <div className="lx-mcard">
          <div className="lx-mcard-label">Vitamin D · latest</div>
          <div className="lx-mcard-val"><span ref={valRef}>31.0</span> <small style={{ fontSize: 13, color: 'var(--muted)' }}>ng/mL</small></div>
          <div className="lx-mcard-row"><span>Jan</span><div><i className="lx-mbar" style={{ transform: 'scaleX(.39)' }} /></div><span>12.1</span></div>
          <div className="lx-mcard-row"><span>Dec</span><div><i className="lx-mbar mint" style={{ transform: 'scaleX(1)' }} /></div><span>31.0</span></div>
        </div>
        <div className="lx-mcard">
          <div className="lx-mcard-label">Change across 5 reports</div>
          <div className="lx-mcard-val" style={{ color: 'var(--mint)' }}>+18.9</div>
          <p style={{ color: 'var(--muted)', fontSize: 12 }}>ng/mL since January</p>
        </div>
        <div className="lx-mcard">
          <div className="lx-mcard-label">Noticed</div>
          <p>Levels rose after the March visit and kept climbing until they entered the range.</p>
          <p style={{ color: 'var(--dim)', fontSize: 11, marginTop: 10 }}>Sample data · not medical advice</p>
        </div>
      </div>
    </section>
  );
}
