'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Result } from '../lib/report/parse';
import { fmtValue } from '../lib/report/store';
import { META } from '../lib/report/meta';
import { areaPath, smoothPath, type Pt } from '../landing/chart';
import { gsap, useGSAP, MOTION } from '../landing/gsap';
import { rangePosition as position } from '../lib/report/range-position';

/**
 * One report, every marker: a line through where each result sits inside its own range
 * (0% = low limit, 100% = high limit). Used when there is no history to draw over time.
 */
type Props = { results: Result[]; active: string; onSelect: (code: string) => void };

const W = 900, H = 320, PL = 56, PR = 24, PT = 30, PB = 70;
const CLAMP = [-0.6, 1.6];

export default function ReportLine({ results, active, onSelect }: Props) {
  const root = useRef<HTMLElement>(null);
  const lineRef = useRef<SVGPathElement>(null);
  const auto = useRef<gsap.core.Tween | null>(null);
  const [isAuto, setAuto] = useState(false);
  const stopAuto = () => { if (auto.current) { auto.current.kill(); auto.current = null; setAuto(false); } };
  useEffect(() => { const media = matchMedia('(max-width: 720px)'); const stopOnMobile = () => { if (media.matches && auto.current) { auto.current.kill(); auto.current = null; setAuto(false); } }; media.addEventListener('change', stopOnMobile); return () => media.removeEventListener('change', stopOnMobile); }, []);
  const prog = useRef<{ L: number } | null>(null);
  const [showAllMobile, setShowAllMobile] = useState(false);

  const rows = useMemo(() => results.filter((r) => position(r) !== null), [results]);
  const n = rows.length;
  const selectedIndex = rows.findIndex((r) => r.code === active);
  const at = Math.max(0, selectedIndex);

  const geo = useMemo(() => {
    const y = (t: number) => PT + ((CLAMP[1] - t) / (CLAMP[1] - CLAMP[0])) * (H - PT - PB);
    const x = (i: number) => (n === 1 ? (PL + W - PR) / 2 : PL + (i * (W - PL - PR)) / (n - 1));
    const pts: Pt[] = rows.map((r, i) => [x(i), y(Math.min(CLAMP[1], Math.max(CLAMP[0], position(r)!)))]);
    return { pts, y };
  }, [rows, n]);

  // move the marker along the line to the selected result
  useGSAP(() => {
    if (!n || selectedIndex < 0) { if (prog.current) gsap.killTweensOf(prog.current); return; }
    const el = root.current!;
    const [px, py] = geo.pts[at];
    const place = (x: number, yy: number) => {
      el.querySelectorAll('.rl-active, .rl-pulse').forEach((c) => { c.setAttribute('cx', String(x)); c.setAttribute('cy', String(yy)); });
      const g = el.querySelector('.rl-guide');
      g?.setAttribute('x1', String(x)); g?.setAttribute('x2', String(x)); g?.setAttribute('y1', String(yy));
      el.querySelector('.rl-reveal')?.setAttribute('width', String(Math.max(0, x - PL + 1)));
      gsap.set(el.querySelector('.rl-tip'), { x: Math.max(PL + 60, Math.min(W - PR - 60, x)), y: yy - 18 });
    };
    const path = lineRef.current;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!path || n < 2) { place(px, py); return; }
    const total = path.getTotalLength();
    let a = 0, b = total;
    for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (path.getPointAtLength(m).x < px) a = m; else b = m; }
    const target = (a + b) / 2;
    if (!prog.current) prog.current = { L: target };
    gsap.killTweensOf(prog.current);
    gsap.to(prog.current, {
      L: target, duration: reduce ? 0 : 0.9, ease: 'power2.inOut',
      onUpdate: () => { const P = path.getPointAtLength(prog.current!.L); place(P.x, P.y); },
      onComplete: () => place(px, py),
    });
    if (!reduce) gsap.fromTo(el.querySelectorAll('.rl-read > *'), { y: 10, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.05, duration: 0.45, ease: 'power3.out' });
  }, { scope: root, dependencies: [at, geo, selectedIndex] });

  // reveal + autoplay through every marker
  useGSAP(() => {
    if (!n) return;
    const mm = gsap.matchMedia();
    mm.add(MOTION, () => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: root.current, start: 'top 85%' }, defaults: { ease: 'power3.out' } });
      tl.from('.rl-grid', { scaleX: 0, transformOrigin: '0% 50%', stagger: 0.06, duration: 0.7 })
        .from('.rl-band', { scaleY: 0, transformOrigin: '50% 50%', duration: 0.8 }, 0.1)
        .fromTo('.rl-line, .rl-glow, .rl-faint', { drawSVG: 0 }, { drawSVG: '100%', duration: 1.6, ease: 'power2.inOut' }, 0.2)
        .from('.rl-area', { autoAlpha: 0, duration: 1 }, 0.9)
        .from('.rl-pt', { scale: 0, transformOrigin: 'center', stagger: 0.07, duration: 0.4, ease: 'back.out(3)' }, 0.4)
        .from('.rl-label', { autoAlpha: 0, stagger: 0.04, duration: 0.4 }, 0.5);
      if (n > 1 && matchMedia('(min-width: 721px)').matches) {
        let k = Math.max(0, rows.findIndex((r) => r.code === active));
        const tick = () => { k = (k + 1) % n; onSelect(rows[k].code); auto.current = gsap.delayedCall(1.8, tick); };
        tl.call(() => { auto.current = gsap.delayedCall(0.6, tick); setAuto(true); }, [], 1.8);
      }
      gsap.fromTo('.rl-pulse', { attr: { r: 8 }, autoAlpha: 0.55 }, { attr: { r: 24 }, autoAlpha: 0, duration: 1.6, repeat: -1, ease: 'power2.out', delay: 1.5 });
      gsap.to('.rl-glow', { attr: { 'stroke-opacity': 0.5 }, duration: 1.2, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    });
    return () => { auto.current?.kill(); mm.revert(); };
  }, { scope: root, dependencies: [] });

  if (!n) return null;
  const r = rows[at];
  const dec = META[r.code]?.dec ?? 1;
  const pct = Math.round(position(r)! * 100);
  const where = r.status === 'low' ? 'below its range' : r.status === 'high' ? 'above its range' : 'inside its range';
  const outside = rows.filter((x) => x.status === 'low' || x.status === 'high').length;

  return (
    <section ref={root} className="lx-trend-chart" aria-labelledby="rl-title" onPointerDown={stopAuto} onKeyDown={stopAuto}>
      <div className="lx-trend-header">
        <div>
          <span className="lx-trend-kicker">THIS REPORT · EVERY MARKER</span>
          <h2 id="rl-title">See every marker move. <span>{n} results against their ranges.</span></h2>
          <p>Each point compares a marker to its own two-sided report range; the connecting line is not a trend. One-sided and unverified ranges are omitted. {isAuto ? 'Playing · tap to take control.' : 'Select a marker to read it.'} Values beyond the chart are clipped. Add another report to see changes over time.</p>
        </div>
        <div className="lx-trend-legend">
          <span><i className="legend-band" /> Normal range</span>
          <span><i className="legend-line" /> This report</span>
        </div>
      </div>

      {selectedIndex < 0 && <p role="status">The selected marker has no confirmed two-sided reference range, so it is not plotted here. Select another marker to see its position.</p>}
      {selectedIndex >= 0 && <div className="rl-read" style={{ display: 'flex', gap: 28, alignItems: 'baseline', flexWrap: 'wrap', margin: '6px 0 4px' }}>
        <strong style={{ fontSize: 34, letterSpacing: '-.02em' }}>{r.name} {fmtValue(r.value, r.unit, dec)} <small style={{ fontSize: 15, opacity: .6 }}>{r.unit}</small></strong>
        <span style={{ color: r.status === 'low' || r.status === 'high' ? "#FF8A94" : "#6BF0B0", fontWeight: 600 }}>{where} · {pct}% of the way from low to high</span>
        <span style={{ opacity: .6 }}>{outside} of {n} outside range</span>
      </div>}

      <div className="lx-trend-scroll">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Where each result in this report sits in its range. ${rows.map((x) => `${x.name} ${Math.round(position(x)! * 100)}%`).join('; ')}`}>
          <defs>
            <linearGradient id="rlArea" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#FF4D5E" stopOpacity=".22" />
              <stop offset="1" stopColor="#FF4D5E" stopOpacity="0" />
            </linearGradient>
            <clipPath id="rlClip"><rect className="rl-reveal" x={PL} y={0} height={H} width={selectedIndex < 0 ? 0 : geo.pts[at][0] - PL + 1} /></clipPath>
          </defs>
          {[1.5, 1, 0.5, 0, -0.5].map((t) => (
            <g key={t}>
              <line className="rl-grid" x1={PL} x2={W - PR} y1={geo.y(t)} y2={geo.y(t)} stroke="rgba(255,255,255,.07)" />
              <text x={PL - 10} y={geo.y(t) + 4} textAnchor="end" fontSize="10" fill="#5E646D">{t === 1 ? 'High' : t === 0 ? 'Low' : `${Math.round(t * 100)}%`}</text>
            </g>
          ))}
          <rect className="rl-band" x={PL} width={W - PL - PR} y={geo.y(1)} height={geo.y(0) - geo.y(1)} fill="rgba(107,240,176,.09)" />
          {n > 1 && (
            <>
              <path className="rl-faint" d={smoothPath(geo.pts, 0.35)} fill="none" stroke="rgba(255,255,255,.2)" strokeWidth="2" />
              <g clipPath="url(#rlClip)">
                <path className="rl-area" d={areaPath(geo.pts, H - PB)} fill="url(#rlArea)" />
                <path className="rl-glow" d={smoothPath(geo.pts, 0.35)} fill="none" stroke="#FF4D5E" strokeOpacity="0.15" strokeWidth="10" strokeLinecap="round" />
                <path ref={lineRef} className="rl-line" d={smoothPath(geo.pts, 0.35)} fill="none" stroke="#ECEEF1" strokeWidth="2.8" strokeLinecap="round" />
              </g>
            </>
          )}
          {selectedIndex >= 0 && <line className="rl-guide" x1={geo.pts[at][0]} x2={geo.pts[at][0]} y1={geo.pts[at][1]} y2={H - PB} stroke="rgba(255,77,94,.5)" strokeDasharray="3 4" />}
          {rows.map((x, i) => {
            const [cx, cy] = geo.pts[i];
            const off = x.status === 'low' || x.status === 'high';
            return (
                <g key={x.code} onClick={() => { stopAuto(); onSelect(x.code); }} style={{ cursor: 'pointer' }}>
                <circle cx={cx} cy={cy} r="16" fill="transparent" />
                <circle className="rl-pt" cx={cx} cy={cy} r="5" fill={off ? "#FFB547" : "#131518"} stroke="#ECEEF1" strokeWidth="1.6" />
                <text className="rl-label" x={cx} y={H - PB + 18} fontSize="10.5" textAnchor="end" fill={i === selectedIndex ? "#ECEEF1" : "#5E646D"} fontWeight={i === selectedIndex ? 600 : 400}
                  transform={`rotate(-35 ${cx} ${H - PB + 18})`}>{x.name.length > 16 ? `${x.name.slice(0, 15)}…` : x.name}</text>
              </g>
            );
          })}
          {selectedIndex >= 0 && <circle className="rl-pulse" cx={geo.pts[at][0]} cy={geo.pts[at][1]} r="8" fill="rgba(255,77,94,.25)" opacity="0" pointerEvents="none" />}
          {selectedIndex >= 0 && <circle className="rl-active" cx={geo.pts[at][0]} cy={geo.pts[at][1]} r="7.5" fill="#FF4D5E" stroke="#0B0C0E" strokeWidth="3" pointerEvents="none" />}
          <g className="rl-tip" pointerEvents="none" visibility={selectedIndex < 0 ? 'hidden' : 'visible'}>
            <rect x="-56" y="-24" width="112" height="24" rx="12" fill="#ECEEF1" />
            <text y="-8" textAnchor="middle" fontSize="12" fontWeight="600" fill="#0E1013">{r.name.length > 14 ? `${r.name.slice(0, 13)}…` : r.name} · {fmtValue(r.value, r.unit, dec)}</text>
          </g>
        </svg>
      </div>
      <div className="rl-mobile-list" role="group" aria-label="Results compared with their report ranges">
        {rows.filter((item, index) => showAllMobile || index < 5 || item.code === active).map(item => {
          const itemPosition = Math.round(position(item)! * 100);
          const label = item.status === 'low' ? 'Below range' : item.status === 'high' ? 'Above range' : item.status === 'in' ? 'In range' : 'No range status';
          return <button type="button" key={item.code} aria-pressed={item.code === active} onClick={() => { stopAuto(); onSelect(item.code); }}><span><strong>{item.name}</strong><small>{label} · {itemPosition}% of range</small></span><b>{fmtValue(item.value, item.unit, META[item.code]?.dec ?? 1)} <small>{item.unit}</small></b></button>;
        })}
        {rows.length > 5 && <button type="button" className="rl-mobile-more" aria-expanded={showAllMobile} onClick={() => setShowAllMobile(value => !value)}>{showAllMobile ? 'Show fewer markers' : `Show all ${rows.length} markers`}</button>}
      </div>
      <p className="lx-trend-reference">Each point is one result from this report, placed by where it falls between its low and high limit. Points are clipped at −60% and 160%. Verify values against your report.</p>
    </section>
  );
}
