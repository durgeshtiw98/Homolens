'use client';

import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { REPORT_DATES, SERIES } from './data';
import { areaPath, fmt, smoothPath, type Pt } from './chart';
import { Draggable, gsap, useGSAP, MOTION } from './gsap';

const W = 760, H = 300, PL = 44, PR = 20, PT = 20, PB = 34;
const STEP = 60; // degrees between report positions
const MIN = -120;

export default function Scrub() {
  const root = useRef<HTMLElement>(null);
  const knob = useRef<HTMLButtonElement>(null);
  const placed = useRef(false);
  const [sIdx, setSIdx] = useState(0);
  const [at, setAt] = useState(REPORT_DATES.length - 1);
  const s = SERIES[sIdx];

  const geo = useMemo(() => {
    const lo = Math.min(...s.values, s.low || Infinity);
    const hi = Math.max(...s.values, s.low);
    const pad = (hi - lo) * 0.25 || 1;
    const dMin = Math.max(0, lo - pad);
    const dMax = hi + pad;
    const y = (v: number) => PT + (1 - (v - dMin) / (dMax - dMin)) * (H - PT - PB);
    const x = (i: number) => PL + (i / (s.values.length - 1)) * (W - PL - PR);
    const pts: Pt[] = s.values.map((v, i) => [x(i), y(v)]);
    const bandTop = y(Math.min(s.high, dMax));
    const bandBot = y(Math.max(s.low, dMin));
    const ticks = Array.from({ length: 4 }, (_, i) => dMin + ((dMax - dMin) * i) / 3);
    return { pts, y, x, bandTop, bandBot, ticks, dMin };
  }, [s]);

  const first = s.values[0];
  const cur = s.values[at];
  const delta = cur - first;
  const inRange = cur >= s.low && cur <= s.high;

  // dial: rotation ↔ report index
  useGSAP(
    () => {
      const rotFor = (i: number) => MIN + i * STEP;
      gsap.set(knob.current, { rotation: rotFor(at) });
      const [d] = Draggable.create(knob.current, {
        type: 'rotation',
        bounds: { minRotation: MIN, maxRotation: MIN + STEP * (REPORT_DATES.length - 1) },
        inertia: true,
        snap: (v: number) => Math.round((v - MIN) / STEP) * STEP + MIN,
        onDrag() { setAt(Math.round((this.rotation - MIN) / STEP)); },
        onThrowUpdate() { setAt(Math.round((this.rotation - MIN) / STEP)); },
      });
      return () => d.kill();
    },
    { scope: root },
  );

  // keep knob in sync with keyboard / tabs
  useGSAP(() => {
    const v = { duration: placed.current ? 0.5 : 0, ease: 'power3.out' };
    placed.current = true;
    if (!Draggable.get(knob.current)?.isDragging) gsap.to(knob.current, { rotation: MIN + at * STEP, ...v });
    gsap.to('.lx-active-pt', { attr: { cx: geo.pts[at][0], cy: geo.pts[at][1] }, ...v });
    gsap.to('.lx-guide', { attr: { x1: geo.pts[at][0], x2: geo.pts[at][0] }, ...v });
    gsap.to('.lx-tip', { x: geo.pts[at][0], y: geo.pts[at][1] - 18, ...v });
    gsap.fromTo('.lx-kpi-val', { y: 8, autoAlpha: 0.3 }, { y: 0, autoAlpha: 1, duration: 0.4, stagger: 0.05 });
  }, { scope: root, dependencies: [at, geo] });

  // redraw line when series changes, and on first reveal
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION, () => {
      gsap.fromTo('.lx-sline', { drawSVG: 0 }, { drawSVG: '100%', duration: 1.4, ease: 'power2.inOut', scrollTrigger: { trigger: '.lx-chart', start: 'top 80%' } });
      gsap.fromTo('.lx-sarea', { autoAlpha: 0 }, { autoAlpha: 1, duration: 1, delay: 0.6, scrollTrigger: { trigger: '.lx-chart', start: 'top 80%' } });
      gsap.fromTo('.lx-spt', { scale: 0, transformOrigin: 'center' }, { scale: 1, stagger: 0.12, duration: 0.4, ease: 'back.out(3)', delay: 0.4, scrollTrigger: { trigger: '.lx-chart', start: 'top 80%' } });
    });
    return () => mm.revert();
  }, { scope: root, dependencies: [sIdx], revertOnUpdate: true });

  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION, () => {
      gsap.from('.lx-dial-tick', { scaleY: 0, transformOrigin: '50% 100%', stagger: 0.012, duration: 0.5, scrollTrigger: { trigger: '.lx-dial', start: 'top 80%' } });
      gsap.from('.lx-kpi', { y: 30, autoAlpha: 0, stagger: 0.08, duration: 0.9, ease: 'expo.out', scrollTrigger: { trigger: '.lx-kpis', start: 'top 85%' } });
    });
    return () => mm.revert();
  }, { scope: root });

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setAt((a) => Math.min(REPORT_DATES.length - 1, a + 1)); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); }
  };

  const ticks = 41;
  const activeTicks = Math.round((at / (REPORT_DATES.length - 1)) * (ticks - 1));

  return (
    <section ref={root} id="trends" className="lx-sec lx-light" style={{ paddingTop: 40 }}>
      <div className="lx-wrap">
        <div className="lx-sec-head">
          <div>
            <span className="lx-eyebrow">Your trends</span>
            <h2 className="lx-h2">Turn the dial.<br /><span className="lx-dim">See every marker move.</span></h2>
          </div>
          <p className="lx-lead">Scrub through five reports. The range band, your line and the change since your first test update together.</p>
        </div>

        <div className="lx-scrub">
          <div className="lx-dial-box">
            <div className="lx-chips" style={{ justifyContent: 'center' }}>
              {SERIES.map((x, i) => (
                <button key={x.key} className="lx-pill" aria-pressed={i === sIdx} onClick={() => setSIdx(i)}>{x.name}</button>
              ))}
            </div>
            <div className="lx-dial">
              <svg viewBox="0 0 260 260" aria-hidden="true">
                {Array.from({ length: ticks }, (_, i) => {
                  const a = ((MIN + (i / (ticks - 1)) * 240) * Math.PI) / 180;
                  const r1 = 116, r2 = i % 10 === 0 ? 102 : 108;
                  return (
                    <line key={i} className="lx-dial-tick" x1={130 + Math.sin(a) * r1} y1={130 - Math.cos(a) * r1} x2={130 + Math.sin(a) * r2} y2={130 - Math.cos(a) * r2}
                      stroke={i <= activeTicks ? '#FF4D5E' : 'rgba(14,16,19,.22)'} strokeWidth={i % 10 === 0 ? 2 : 1.2} strokeLinecap="round" />
                  );
                })}
              </svg>
              <div className="lx-dial-face">
                <span>{REPORT_DATES[at]} report</span>
                <strong>{fmt(cur, s.dec)}</strong>
                <em>{s.unit}</em>
              </div>
              <button
                ref={knob}
                className="lx-knob"
                role="slider"
                aria-label="Report date"
                aria-valuemin={0}
                aria-valuemax={REPORT_DATES.length - 1}
                aria-valuenow={at}
                aria-valuetext={`${REPORT_DATES[at]} report`}
                onKeyDown={onKey}
              />
            </div>
            <span className="lx-dial-hint">Drag the handle</span>
            <div className="lx-chips">
              {REPORT_DATES.map((d, i) => (
                <button key={d} className="lx-pill" aria-pressed={i === at} onClick={() => setAt(i)}>{d}</button>
              ))}
            </div>
          </div>

          <div>
            <div className="lx-kpis">
              <div className="lx-kpi is-on">
                <span className="lx-kpi-label">{s.name} · {REPORT_DATES[at]}</span>
                <span className="lx-kpi-val">{fmt(cur, s.dec)}</span>
                <span className="lx-kpi-sub">{s.unit}</span>
              </div>
              <div className="lx-kpi">
                <span className="lx-kpi-label">Since {REPORT_DATES[0]}</span>
                <span className="lx-kpi-val">{delta >= 0 ? '+' : '−'}{fmt(Math.abs(delta), s.dec)}</span>
                <span className="lx-kpi-sub">{s.unit} change</span>
              </div>
              <div className="lx-kpi">
                <span className="lx-kpi-label">Reference range</span>
                <span className="lx-kpi-val" style={{ fontSize: 26 }}>{inRange ? 'In range' : cur < s.low ? 'Below' : 'Above'}</span>
                <span className="lx-kpi-sub">{s.low === 0 ? `below ${s.high}` : `${s.low} to ${s.high}`} {s.unit}</span>
              </div>
            </div>

            <div className="lx-chart-head">
              <span>{s.name} · last 5 reports</span>
              <span className="lx-legend">
                <span><i className="band" />Range</span>
                <span><i className="dash" />First result</span>
                <span><i />Your line</span>
              </span>
            </div>

            <svg className="lx-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${s.name} rose from ${fmt(first, s.dec)} to ${fmt(s.values[s.values.length - 1], s.dec)} ${s.unit} across five reports`}>
              <defs>
                <linearGradient id="lxArea" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="#0E1013" stopOpacity=".14" />
                  <stop offset="1" stopColor="#0E1013" stopOpacity="0" />
                </linearGradient>
              </defs>
              {geo.ticks.map((t) => (
                <g key={t}>
                  <line x1={PL} x2={W - PR} y1={geo.y(t)} y2={geo.y(t)} stroke="rgba(14,16,19,.07)" />
                  <text x={PL - 10} y={geo.y(t) + 4} textAnchor="end" fontSize="10" fill="#8A8F97">{fmt(t, s.dec ? 0 : 0)}</text>
                </g>
              ))}
              <rect x={PL} width={W - PL - PR} y={geo.bandTop} height={Math.max(0, geo.bandBot - geo.bandTop)} fill="rgba(43,182,115,.12)" />
              <line x1={PL} x2={W - PR} y1={geo.y(first)} y2={geo.y(first)} stroke="#A2A6AD" strokeDasharray="4 5" />
              <path className="lx-sarea" d={areaPath(geo.pts, H - PB)} fill="url(#lxArea)" />
              <path className="lx-sline" d={smoothPath(geo.pts)} fill="none" stroke="#0E1013" strokeWidth="2.2" strokeLinecap="round" />
              <line className="lx-guide" y1={PT} y2={H - PB} stroke="rgba(255,77,94,.45)" strokeDasharray="3 4" />
              {geo.pts.map((p, i) => (
                <g key={i}>
                  <circle className="lx-spt" cx={p[0]} cy={p[1]} r="4" fill="#fff" stroke="#0E1013" strokeWidth="1.6" />
                  <text x={p[0]} y={H - 10} textAnchor="middle" fontSize="11" fill={i === at ? '#0E1013' : '#8A8F97'} fontWeight={i === at ? 600 : 400}>{REPORT_DATES[i]}</text>
                </g>
              ))}
              <circle className="lx-active-pt" r="7" fill="#FF4D5E" stroke="#fff" strokeWidth="3" />
              <g className="lx-tip">
                <rect x="-30" y="-22" width="60" height="22" rx="11" fill="#0E1013" />
                <text y="-7" textAnchor="middle" fontSize="11" fontWeight="600" fill="#fff">{fmt(cur, s.dec)}</text>
              </g>
            </svg>

            <div className="lx-note">
              <span>{s.note}</span>
              <b>Sample data</b>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
