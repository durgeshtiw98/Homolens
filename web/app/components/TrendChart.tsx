'use client';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { fmtDate, fmtValue } from '../lib/report/store';
import { axisLabels, type TrendPoint } from '../lib/report/trend';
import { areaPath, smoothPath, type Pt } from '../landing/chart';
import { Draggable, gsap, useGSAP, MOTION } from '../landing/gsap';

type Props = { name: string; unit: string; decimals: number; points: TrendPoint[]; onSelect: (id: string) => void };

const W = 760, H = 300, PL = 52, PR = 24, PT = 34, PB = 40;
const SWEEP = 240; // degrees the dial covers
const MIN = -120;
const TICKS = 41;

export default function TrendChart({ name, unit, decimals, points, onSelect }: Props) {
  const root = useRef<HTMLElement>(null);
  const knob = useRef<HTMLButtonElement>(null);
  const valRef = useRef<HTMLElement>(null);
  const faceRef = useRef<HTMLElement>(null);
  const placed = useRef(false);
  const shownVal = useRef<number | null>(null);
  const lineRef = useRef<SVGPathElement>(null);
  const tipRef = useRef<SVGTextElement>(null);
  const lens = useRef<number[] | null>(null);
  const prog = useRef<{ L: number } | null>(null);
  const lensGeo = useRef<unknown>(null);
  const prevGeo = useRef<{ d: string; area: string; pts: Pt[]; top: number; bot: number; firstY: number } | null>(null);
  const auto = useRef<gsap.core.Tween | null>(null);
  const [isAuto, setAuto] = useState(false);
  const stopAuto = () => { if (auto.current) { auto.current.kill(); auto.current = null; setAuto(false); } };
  const n = points.length;
  const [at, setAt] = useState(Math.max(0, n - 1));
  const idx = Math.min(at, Math.max(0, n - 1));
  const step = n > 1 ? SWEEP / (n - 1) : 0;
  const rotFor = (i: number) => (n > 1 ? MIN + i * step : 0);

  const geo = useMemo(() => {
    if (!n) return null;
    // Fit the axis to your values (not the whole range) so real changes show as a curve.
    const vals = points.map((p) => p.result.value);
    const vLo = Math.min(...vals), vHi = Math.max(...vals);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const span = Math.max(vHi - vLo, Math.abs(mean) * 0.08, 4 * 10 ** -Math.max(0, decimals));
    const pad = span * 0.45;
    const min = vLo >= 0 ? Math.max(0, vLo - pad) : vLo - pad;
    const max = vHi + pad;
    const y = (v: number) => PT + ((max - v) / (max - min)) * (H - PT - PB);
    const x = (i: number) => (n === 1 ? (PL + W - PR) / 2 : PL + (i * (W - PL - PR)) / (n - 1));
    const pts: Pt[] = points.map((p, i) => [x(i), y(p.result.value)]);
    const ref = points[n - 1].result;
    const hasRange = ref.rangeSource === 'report' && (ref.low !== null || ref.high !== null);
    const lo = ref.low === null ? min : Math.min(max, Math.max(min, ref.low));
    const hi = ref.high === null ? max : Math.max(min, Math.min(max, ref.high));
    const ticks = axisLabels(min, max, decimals).map((label, i) => ({ label, y: y(max - ((max - min) * i) / 3) }));
    return { pts, y, ref, hasRange, bandTop: y(hi), bandBot: y(lo), ticks };
  }, [points, n, decimals]);

  const cur = n ? points[idx].result : null;
  const first = n ? points[0].result.value : 0;
  const prevVal = idx > 0 ? points[idx - 1].result.value : null;
  const sinceFirst = cur ? cur.value - first : 0;
  const sincePrev = cur && prevVal !== null ? cur.value - prevVal : null;
  const f = (v: number) => fmtValue(v, unit, decimals);
  const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${f(Math.abs(v))}`;
  const state = cur ? (cur.status === 'in' ? 'In range' : cur.status === 'low' ? 'Below range' : cur.status === 'high' ? 'Above range' : 'No range') : '';

  // dial drag: rotation ↔ report index
  useGSAP(
    () => {
      if (n < 2 || !knob.current) return;
      gsap.set(knob.current, { rotation: rotFor(idx) });
      const toIdx = (r: number) => Math.max(0, Math.min(n - 1, Math.round((r - MIN) / step)));
      const [d] = Draggable.create(knob.current, {
        type: 'rotation',
        bounds: { minRotation: MIN, maxRotation: MIN + SWEEP },
        inertia: true,
        snap: (v: number) => MIN + toIdx(v) * step,
        onDrag() { setAt(toIdx(this.rotation)); },
        onThrowUpdate() { setAt(toIdx(this.rotation)); },
      });
      return () => d.kill();
    },
    { scope: root, dependencies: [n] },
  );

  // move everything to the selected report
  useGSAP(
    () => {
      if (!geo || !cur) return;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const v = { duration: placed.current && !reduce ? 0.6 : 0, ease: 'power3.out' };
      placed.current = true;
      const [px, py] = geo.pts[idx];
      const el = root.current!;
      const q = (s: string) => el.querySelectorAll<SVGElement>(s);
      const setA = (s: string, a: Record<string, number>) => q(s).forEach((e) => Object.entries(a).forEach(([k, val]) => e.setAttribute(k, String(val))));
      // place every moving piece at (x, y)
      const place = (x: number, yy: number) => {
        setA('.tc-active, .tc-halo, .tc-pulse', { cx: x, cy: yy });
        setA('.tc-guide', { x1: x, x2: x, y1: yy });
        setA('.tc-hline', { y1: yy, y2: yy, x2: x });
        setA('.tc-reveal', { width: Math.max(0, x - PL + 1) });
        gsap.set(q('.tc-tip'), { x: Math.max(PL + 40, Math.min(W - PR - 40, x)), y: yy - 18 });
      };
      if (n > 1 && !Draggable.get(knob.current)?.isDragging) gsap.to(knob.current, { rotation: rotFor(idx), duration: v.duration ? 0.9 : 0, ease: 'power2.inOut' });

      // ride along the curve itself, not a straight jump
      const path = lineRef.current;
      const geoChanged = lensGeo.current !== null && lensGeo.current !== geo;
      if (path && n > 1) {
        if (!lens.current || lensGeo.current !== geo) {
          lensGeo.current = geo;
          const total = path.getTotalLength();
          lens.current = geo.pts.map(([tx]) => {
            let a = 0, b = total;
            for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (path.getPointAtLength(m).x < tx) a = m; else b = m; }
            return (a + b) / 2;
          });
        }
        const target = lens.current[idx];
        if (!prog.current) prog.current = { L: target };
        gsap.killTweensOf(prog.current);
        if (geoChanged && v.duration) {
          // marker switched: the line is morphing, so glide the dot with it
          const dot = el.querySelector('.tc-active')!;
          const o = { x: +dot.getAttribute('cx')!, y: +dot.getAttribute('cy')! };
          prog.current.L = target;
          gsap.to(o, { x: px, y: py, duration: 1, ease: 'power3.inOut', onUpdate: () => place(o.x, o.y) });
        } else gsap.to(prog.current, {
          L: target, duration: v.duration ? 0.9 : 0, ease: 'power2.inOut',
          onUpdate: () => { const P = path.getPointAtLength(prog.current!.L); place(P.x, P.y); },
          onComplete: () => place(px, py),
        });
      } else {
        place(px, py);
      }

      // count the value up/down instead of jumping
      const from = shownVal.current ?? cur.value;
      const o = { v: from };
      shownVal.current = cur.value;
      gsap.to(o, {
        v: cur.value, duration: v.duration ? 0.9 : 0, ease: 'power2.inOut',
        onUpdate: () => {
          const t = f(Number(o.v.toFixed(Math.max(0, decimals))));
          if (valRef.current) valRef.current.textContent = t;
          if (faceRef.current) faceRef.current.textContent = t;
          if (tipRef.current) tipRef.current.textContent = t;
        },
      });
      if (!reduce) {
        gsap.fromTo('.tc-kpi-val', { y: 8, autoAlpha: 0.3 }, { y: 0, autoAlpha: 1, duration: 0.45, stagger: 0.06, ease: 'power3.out' });
        gsap.fromTo('.tc-halo', { attr: { r: 8 }, autoAlpha: 0.6 }, { attr: { r: 26 }, autoAlpha: 0, duration: 0.9, ease: 'expo.out' });
      }
    },
    { scope: root, dependencies: [idx, geo] },
  );

  // marker switch: morph the line, area, points and range band into the new marker's shape
  useGSAP(
    () => {
      if (!geo) return;
      const snap = {
        d: n > 1 ? smoothPath(geo.pts) : '', area: n > 1 ? areaPath(geo.pts, H - PB) : '',
        pts: geo.pts, top: geo.bandTop, bot: geo.bandBot, firstY: geo.pts[0][1],
      };
      const p = prevGeo.current;
      prevGeo.current = snap;
      if (!p || p.pts.length !== snap.pts.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const m = { duration: 1, ease: 'power3.inOut' };
      if (snap.d) {
        gsap.fromTo('.tc-line, .tc-line-glow, .tc-line-faint', { attr: { d: p.d } }, { attr: { d: snap.d }, ...m });
        gsap.fromTo('.tc-area', { attr: { d: p.area } }, { attr: { d: snap.area }, ...m });
      }
      gsap.utils.toArray<SVGCircleElement>('.tc-pt').forEach((c, i) => {
        gsap.fromTo(c, { attr: { cx: p.pts[i][0], cy: p.pts[i][1] } }, { attr: { cx: snap.pts[i][0], cy: snap.pts[i][1] }, ...m, delay: i * 0.04 });
      });
      gsap.fromTo('.tc-band-rect', { attr: { y: p.top, height: Math.max(0, p.bot - p.top) } }, { attr: { y: snap.top, height: Math.max(0, snap.bot - snap.top) }, ...m });
      gsap.fromTo('.tc-first', { attr: { y1: p.firstY, y2: p.firstY } }, { attr: { y1: snap.firstY, y2: snap.firstY }, ...m });
      gsap.fromTo('.tc-ylabel', { autoAlpha: 0, y: -8 }, { autoAlpha: 1, y: 0, stagger: 0.05, duration: 0.5, ease: 'power2.out', delay: 0.3 });
      gsap.fromTo('.tc-title-name', { yPercent: 60, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.6, ease: 'expo.out' });
    },
    { scope: root, dependencies: [geo] },
  );

  // first reveal: draw line, grow band, pop points, sweep dial ticks
  useGSAP(
    () => {
      if (!geo) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION, () => {
        const st = { trigger: root.current, start: 'top 85%' };
        const tl = gsap.timeline({ scrollTrigger: st, defaults: { ease: 'power3.out' } });
        tl.from('.tc-grid', { scaleX: 0, transformOrigin: '0% 50%', stagger: 0.06, duration: 0.7 })
          .from('.tc-band', { scaleY: 0, transformOrigin: '50% 50%', duration: 0.8 }, 0.1)
          .fromTo('.tc-line, .tc-line-glow, .tc-line-faint', { drawSVG: 0 }, {
            drawSVG: '100%', duration: 1.4, ease: 'power2.inOut',
            onComplete: () => root.current?.querySelectorAll<SVGPathElement>('.tc-line, .tc-line-glow, .tc-line-faint').forEach((p) => { p.style.removeProperty('stroke-dasharray'); p.style.removeProperty('stroke-dashoffset'); }),
          }, 0.2)
          .fromTo('.tc-comet', { autoAlpha: 1 }, {
            duration: 1.4, ease: 'power2.inOut',
            onUpdate() {
              const path = lineRef.current, c = root.current?.querySelector('.tc-comet');
              if (!path || !c) return;
              const P = path.getPointAtLength(this.progress() * path.getTotalLength());
              c.setAttribute('cx', String(P.x)); c.setAttribute('cy', String(P.y));
            },
          }, 0.2)
          .to('.tc-comet', { autoAlpha: 0, attr: { r: 18 }, duration: 0.5 }, 1.6)
          .from('.tc-area', { autoAlpha: 0, duration: 1 }, 0.8)
          .from('.tc-pt', { scale: 0, transformOrigin: 'center', stagger: 0.12, duration: 0.45, ease: 'back.out(3)' }, 0.5)
          .from('.tc-active, .tc-tip', { scale: 0, transformOrigin: 'center', autoAlpha: 0, duration: 0.5, ease: 'back.out(2.5)' }, 1.2)
          .from('.tc-dial-tick', { scaleY: 0, transformOrigin: '50% 100%', stagger: 0.01, duration: 0.4 }, 0)
          .from('.tc-kpi', { y: 24, autoAlpha: 0, stagger: 0.08, duration: 0.8, ease: 'expo.out' }, 0.2);
        // keep turning the dial back and forth through your reports until you take over
        if (n > 1) {
          const seq = [...Array(n).keys(), ...Array.from({ length: n - 2 }, (_, i) => n - 2 - i)];
          let k = 0;
          const tick = () => { setAt(seq[k % seq.length]); k++; auto.current = gsap.delayedCall(1.6, tick); };
          tl.call(() => setAt(0), [], 0);
          tl.call(() => { auto.current = gsap.delayedCall(0, () => { k = 1; tick(); }); setAuto(true); }, [], 1.8);
        }
        gsap.fromTo('.tc-pulse', { attr: { r: 8 }, autoAlpha: 0.55 }, { attr: { r: 24 }, autoAlpha: 0, duration: 1.6, ease: 'power2.out', repeat: -1, delay: 1.5 });
        gsap.to('.tc-line-glow', { attr: { 'stroke-opacity': 0.55 }, duration: 1.2, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      });
      return () => { auto.current?.kill(); mm.revert(); };
    },
    { scope: root, dependencies: [], revertOnUpdate: true },
  );

  if (!geo || !cur) {
    return <section className="lx-trend-chart"><h2>{name} over time</h2><p>No confirmed, comparable values are available for this marker.</p></section>;
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.min(n - 1, idx + 1)); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.max(0, idx - 1)); }
    if (e.key === 'Home') { e.preventDefault(); setAt(0); }
    if (e.key === 'End') { e.preventDefault(); setAt(n - 1); }
  };
  const activeTicks = n > 1 ? Math.round((idx / (n - 1)) * (TICKS - 1)) : TICKS - 1;
  const p = points[idx];
  const { ref, hasRange } = geo;
  const rangeText = hasRange
    ? `${ref.low === null ? `below ${f(ref.high!)}` : ref.high === null ? `above ${f(ref.low)}` : `${f(ref.low)} to ${f(ref.high)}`} ${unit}`
    : 'No range printed';
  const story = n === 1
    ? `One confirmed ${name} result so far. Add another report and the dial will let you move between them.`
    : sincePrev === null
      ? `This is your first saved ${name} result: ${f(cur.value)} ${unit}. Turn the dial to see how it moved.`
      : `${name} ${sincePrev === 0 ? 'stayed the same' : sincePrev > 0 ? 'went up' : 'went down'}${sincePrev === 0 ? '' : ` by ${f(Math.abs(sincePrev))} ${unit}`} since ${fmtDate(points[idx - 1].date)}, and is ${sinceFirst === 0 ? 'level with' : sinceFirst > 0 ? `${f(sinceFirst)} ${unit} above` : `${f(-sinceFirst)} ${unit} below`} your first result.`;

  return (
    <section ref={root} className="lx-trend-chart tc" aria-labelledby="trend-title" onPointerDown={stopAuto} onKeyDown={stopAuto}>
      <div className="lx-trend-header">
        <div>
          <span className="lx-trend-kicker">YOUR TREND</span>
          <h2 id="trend-title">Turn the dial. <span style={{ display: "inline-block", overflow: "hidden", verticalAlign: "bottom" }}><span className="tc-title-name" style={{ display: "inline-block" }}>See {name} move.</span></span></h2>
          <p>Each step is one of your saved reports, in {unit}. Drag the handle, use arrow keys, or tap a date.</p>
        </div>
        <div className="lx-trend-legend">
          {hasRange && <span><i className="legend-band" /> Latest report range</span>}
          <span><i className="legend-first" /> First result</span>
          <span><i className="legend-line" /> Your results</span>
        </div>
      </div>

      <div className="lx-scrub tc-scrub">
        <div className="lx-dial-box">
          <div className="lx-dial">
            <svg viewBox="0 0 260 260" aria-hidden="true">
              {Array.from({ length: TICKS }, (_, i) => {
                const a = ((MIN + (i / (TICKS - 1)) * SWEEP) * Math.PI) / 180;
                const r1 = 116, r2 = i % 10 === 0 ? 102 : 108;
                return (
                  <line key={i} className="tc-dial-tick" x1={130 + Math.sin(a) * r1} y1={130 - Math.cos(a) * r1} x2={130 + Math.sin(a) * r2} y2={130 - Math.cos(a) * r2}
                    stroke={i <= activeTicks ? '#FF4D5E' : 'rgba(14,16,19,.22)'} strokeWidth={i % 10 === 0 ? 2 : 1.2} strokeLinecap="round"
                    style={{ transition: 'stroke .25s' }} />
                );
              })}
            </svg>
            <div className="lx-dial-face">
              <span>{fmtDate(p.date)}</span>
              <strong ref={faceRef}>{f(cur.value)}</strong>
              <em>{unit}</em>
            </div>
            <button
              ref={knob}
              className="lx-knob"
              role="slider"
              aria-label={`${name} report date`}
              aria-valuemin={0}
              aria-valuemax={n - 1}
              aria-valuenow={idx}
              aria-valuetext={`${fmtDate(p.date)}: ${f(cur.value)} ${unit}`}
              aria-disabled={n < 2}
              onKeyDown={onKey}
              style={n < 2 ? { opacity: 0.4, cursor: 'default' } : undefined}
            />
          </div>
          <span className="lx-dial-hint">{n < 2 ? 'Add a report to unlock the dial' : isAuto ? 'Playing · tap to take control' : 'Drag the handle'}</span>
          <div className="lx-chips">
            {points.map((pt, i) => (
              <button key={pt.id} className="lx-pill" aria-pressed={i === idx} onClick={() => setAt(i)}>{fmtDate(pt.date)}</button>
            ))}
          </div>
        </div>

        <div>
          <div className="lx-kpis">
            <div className="lx-kpi tc-kpi is-on">
              <span className="lx-kpi-label">{name} · {fmtDate(p.date)}</span>
              <span className="lx-kpi-val tc-kpi-val" ref={valRef}>{f(cur.value)}</span>
              <span className="lx-kpi-sub">{unit}</span>
            </div>
            <div className="lx-kpi tc-kpi">
              <span className="lx-kpi-label">{sincePrev === null ? 'Since first result' : `Since ${fmtDate(points[idx - 1].date)}`}</span>
              <span className="lx-kpi-val tc-kpi-val">{sincePrev === null ? (n > 1 ? 'Start' : '—') : signed(sincePrev)}</span>
              <span className="lx-kpi-sub">{sincePrev === null ? 'first point on the line' : `${unit} change · ${signed(sinceFirst)} overall`}</span>
            </div>
            <div className="lx-kpi tc-kpi">
              <span className="lx-kpi-label">Reference range</span>
              <span className="lx-kpi-val tc-kpi-val" style={{ fontSize: 26, color: cur.status === 'low' || cur.status === 'high' ? '#E5484D' : undefined }}>{state}</span>
              <span className="lx-kpi-sub">{rangeText}</span>
            </div>
          </div>

          <div className="lx-trend-scroll">
            <svg className="lx-chart" viewBox={`0 0 ${W} ${H}`} role="img"
              aria-label={`${name} chart. ${points.map(pt => `${fmtDate(pt.date)}: ${f(pt.result.value)} ${unit}`).join('; ')}.`}>
              <defs>
                <linearGradient id="tcStroke" gradientUnits="userSpaceOnUse" x1={PL} x2={W - PR} y1="0" y2="0">
                  <stop offset="0" stopColor="#0E1013" />
                  <stop offset=".6" stopColor="#3A1F25" />
                  <stop offset="1" stopColor="#FF4D5E" />
                </linearGradient>
                <radialGradient id="tcComet"><stop offset="0" stopColor="#fff" /><stop offset=".35" stopColor="#FF4D5E" /><stop offset="1" stopColor="#FF4D5E" stopOpacity="0" /></radialGradient>
                <linearGradient id="tcArea" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="#FF4D5E" stopOpacity=".22" />
                  <stop offset="1" stopColor="#FF4D5E" stopOpacity="0" />
                </linearGradient>
                <clipPath id="tcClip"><rect className="tc-reveal" x={PL} y={0} height={H} width={geo.pts[idx][0] - PL + 1} /></clipPath>
              </defs>
              {geo.ticks.map((t) => (
                <g key={t.label}>
                  <line className="tc-grid" x1={PL} x2={W - PR} y1={t.y} y2={t.y} stroke="rgba(14,16,19,.08)" />
                  <text className="tc-ylabel" x={PL - 10} y={t.y + 4} textAnchor="end" fontSize="10" fill="#8A8F97">{t.label}</text>
                </g>
              ))}
              {hasRange && geo.bandBot > geo.bandTop && (
                <g className="tc-band">
                  <rect className="tc-band-rect" x={PL} width={W - PL - PR} y={geo.bandTop} height={geo.bandBot - geo.bandTop} fill="rgba(43,182,115,.13)" />
                  <text x={W - PR - 6} y={geo.bandTop + 13} textAnchor="end" fontSize="10" fill="#2B8A5E">Range</text>
                </g>
              )}
              <line className="tc-first" x1={PL} x2={W - PR} y1={geo.pts[0][1]} y2={geo.pts[0][1]} stroke="#A2A6AD" strokeDasharray="4 5" />
              {n > 1 && (
                <>
                  <path className="tc-line-faint" d={smoothPath(geo.pts)} fill="none" stroke="rgba(14,16,19,.18)" strokeWidth="2" strokeLinecap="round" />
                  <g clipPath="url(#tcClip)">
                    <path className="tc-area" d={areaPath(geo.pts, H - PB)} fill="url(#tcArea)" />
                    <path className="tc-line-glow" d={smoothPath(geo.pts)} fill="none" stroke="#FF4D5E" strokeOpacity="0.15" strokeWidth="10" strokeLinecap="round" />
                    <path ref={lineRef} className="tc-line" d={smoothPath(geo.pts)} fill="none" stroke="url(#tcStroke)" strokeWidth="2.8" strokeLinecap="round" />
                  </g>
                </>
              )}
              <line className="tc-guide" x1={geo.pts[idx][0]} x2={geo.pts[idx][0]} y1={geo.pts[idx][1]} y2={H - PB} stroke="rgba(255,77,94,.5)" strokeDasharray="3 4" />
              <line className="tc-hline" x1={PL} x2={geo.pts[idx][0]} y1={geo.pts[idx][1]} y2={geo.pts[idx][1]} stroke="rgba(255,77,94,.25)" strokeDasharray="2 4" />
              {geo.pts.map((pt, i) => (
                <g key={points[i].id} onClick={() => setAt(i)} style={{ cursor: 'pointer' }}>
                  <circle cx={pt[0]} cy={pt[1]} r="16" fill="transparent" />
                  <circle className="tc-pt" cx={pt[0]} cy={pt[1]} r="4.5" fill={i <= idx ? '#0E1013' : '#fff'} stroke="#0E1013" strokeWidth="1.6" style={{ transition: 'fill .3s' }} />
                  <text x={pt[0]} y={H - 14} textAnchor="middle" fontSize="11" fill={i === idx ? '#0E1013' : '#8A8F97'} fontWeight={i === idx ? 600 : 400}>{fmtDate(points[i].date)}</text>
                </g>
              ))}
              <circle className="tc-comet" cx={PL} cy={geo.pts[0][1]} r="11" fill="url(#tcComet)" opacity="0" pointerEvents="none" />
              <circle className="tc-pulse" cx={geo.pts[idx][0]} cy={geo.pts[idx][1]} r="8" fill="rgba(255,77,94,.25)" opacity="0" pointerEvents="none" />
              <circle className="tc-halo" cx={geo.pts[idx][0]} cy={geo.pts[idx][1]} r="8" fill="none" stroke="#FF4D5E" strokeWidth="2" opacity="0" />
              <circle className="tc-active" cx={geo.pts[idx][0]} cy={geo.pts[idx][1]} r="7.5" fill="#FF4D5E" stroke="#fff" strokeWidth="3" />
              <g className="tc-tip" pointerEvents="none">
                <rect x="-38" y="-24" width="76" height="24" rx="12" fill="#0E1013" />
                <text ref={tipRef} y="-8" textAnchor="middle" fontSize="12" fontWeight="600" fill="#fff">{f(cur.value)}</text>
              </g>
            </svg>
          </div>

          <div className="lx-trend-summary">
            <span>{story}</span>
            <button className="lx-linkbtn" onClick={() => onSelect(p.id)}>Open {fmtDate(p.date)} report</button>
          </div>
          <p className="lx-trend-reference">
            {hasRange ? `Shaded range: ${rangeText}, from the latest report. Lab ranges can differ between reports.` : 'No verified reference range is available in the latest report.'} Values and dates must be verified against each report.
          </p>
        </div>
      </div>
    </section>
  );
}
