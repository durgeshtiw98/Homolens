'use client';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { fmtDate, fmtValue } from '../lib/report/store';
import { axisLabels, type TrendPoint } from '../lib/report/trend';
import type { Pt } from "../landing/chart";
import { gsap, useGSAP, MOTION } from '../landing/gsap';

type Props = { name: string; unit: string; decimals: number; points: TrendPoint[]; onSelect: (id: string) => void };

const W = 760, H = 300, PL = 52, PR = 24, PT = 34, PB = 40;

// Straight segments between reports: simple and honest, one change per segment.
const linePath = (pts: Pt[]) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ");
const areaPath = (pts: Pt[], base: number) => `${linePath(pts)} L${pts[pts.length - 1][0].toFixed(2)},${base} L${pts[0][0].toFixed(2)},${base} Z`;

// ring gauge: a 240 degree arc, low values at the lower left, high at the lower right
const RING = 104, MID = 140;
const polar = (deg: number, radius: number): Pt => [MID + Math.sin((deg * Math.PI) / 180) * radius, MID - Math.cos((deg * Math.PI) / 180) * radius];
const arc = (from: number, to: number) => {
  const [x1, y1] = polar(from, RING), [x2, y2] = polar(to, RING);
  return `M${x1.toFixed(2)},${y1.toFixed(2)} A${RING},${RING} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${x2.toFixed(2)},${y2.toFixed(2)}`;
};

export default function TrendChart({ name, unit, decimals, points, onSelect }: Props) {
  const root = useRef<HTMLElement>(null);
  const faceRef = useRef<SVGTextElement>(null);
  const placed = useRef(false);
  const shownVal = useRef<number | null>(null);
  const lineRef = useRef<SVGPathElement>(null);
  const tipRef = useRef<SVGTextElement>(null);
  const lens = useRef<number[] | null>(null);
  const prog = useRef<{ L: number } | null>(null);
  const lensGeo = useRef<unknown>(null);
  const prevGeo = useRef<{ d: string; area: string; pts: Pt[]; top: number; bot: number; firstY: number } | null>(null);
  const n = points.length;
  const [at, setAt] = useState(Math.max(0, n - 1));
  const idx = Math.min(at, Math.max(0, n - 1));
  const [playing, setPlaying] = useState(false);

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
  const pick = (i: number) => { setPlaying(false); setAt(Math.max(0, Math.min(n - 1, i))); };

  // play history: step through the reports, oldest to newest, then stop
  useEffect(() => {
    if (!playing) return;
    if (idx >= n - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setAt(idx + 1), 1700);
    return () => clearTimeout(t);
  }, [playing, idx, n]);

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
          if (faceRef.current) faceRef.current.textContent = t;
          if (tipRef.current) tipRef.current.textContent = t;
        },
      });
      if (!reduce) {
        gsap.fromTo('.tc-halo', { attr: { r: 8 }, autoAlpha: 0.6 }, { attr: { r: 26 }, autoAlpha: 0, duration: 0.9, ease: 'expo.out' });

        gsap.fromTo('.tc-ring-trail', { drawSVG: '0% 0%' }, { drawSVG: '0% 100%', duration: 0.9, ease: 'power2.inOut' });

        // explain the step: strip reads left to right, then the segment draws on the chart
        const cs = gsap.timeline({ defaults: { ease: 'power3.out' } });
        cs.from('.tc-cs', { autoAlpha: 0, y: 10, duration: 0.35 })
          .from('.tc-cs-date', { autoAlpha: 0, x: -12, duration: 0.35 }, 0.05)
          .from('.tc-cs-from', { autoAlpha: 0, y: 14, duration: 0.4 }, 0.12)
          .fromTo('.tc-cs-arrow-line', { drawSVG: 0 }, { drawSVG: '100%', duration: 0.45, ease: 'power2.inOut' }, 0.3)
          .from('.tc-cs-arrow-head', { autoAlpha: 0, x: -10, duration: 0.25 }, 0.65)
          .from('.tc-cs-to', { autoAlpha: 0, scale: 0.6, transformOrigin: '0% 50%', duration: 0.5, ease: 'back.out(2.2)' }, 0.7)
          .from('.tc-cs-badge', { autoAlpha: 0, scale: 0.4, duration: 0.45, ease: 'back.out(3)' }, 0.95)
          .from('.tc-cs-verdict', { autoAlpha: 0, x: 16, duration: 0.5 }, 1.1);
        const seg = gsap.timeline({ delay: v.duration ? 0.55 : 0.3 });
        seg.fromTo('.tc-seg', { drawSVG: 0 }, { drawSVG: '100%', duration: 0.6, ease: 'power2.inOut' })
          .from('.tc-seg-head', { autoAlpha: 0, scale: 0.3, transformOrigin: '50% 50%', duration: 0.3, ease: 'back.out(3)' }, 0.5)
          .from('.tc-seg-badge', { autoAlpha: 0, scale: 0.4, transformOrigin: '50% 50%', duration: 0.45, ease: 'back.out(3)' }, 0.55)
          .to('.tc-seg', { attr: { 'stroke-width': 8 }, opacity: 0.35, duration: 0.5, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 0.7);
      }
    },
    { scope: root, dependencies: [idx, geo] },
  );

  // marker switch: morph the line, area, points and range band into the new marker's shape
  useGSAP(
    () => {
      if (!geo) return;
      const snap = {
        d: n > 1 ? linePath(geo.pts) : '', area: n > 1 ? areaPath(geo.pts, H - PB) : '',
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

  // first reveal: draw line, grow band, pop points, fill the gauge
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
          .from('.tc-ring-track, .tc-ring-zone', { drawSVG: 0, duration: 1, stagger: 0.15, ease: 'power2.inOut' }, 0)
          .from('.tc-ring-dot', { scale: 0, transformOrigin: '50% 50%', stagger: 0.08, duration: 0.4, ease: 'back.out(3)' }, 0.4);
        gsap.fromTo('.tc-pulse', { attr: { r: 8 }, autoAlpha: 0.55 }, { attr: { r: 24 }, autoAlpha: 0, duration: 1.6, ease: 'power2.out', repeat: -1, delay: 1.5 });
        gsap.to('.tc-line-glow', { attr: { 'stroke-opacity': 0.55 }, duration: 1.2, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      });
      return () => mm.revert();
    },
    { scope: root, dependencies: [], revertOnUpdate: true },
  );

  if (!geo || !cur) {
    return <section className="lx-trend-chart"><h2>{name} over time</h2><p>No confirmed, comparable values are available for this marker.</p></section>;
  }

  const onKey = (e: KeyboardEvent) => {
    const to = { ArrowRight: idx + 1, ArrowUp: idx + 1, ArrowLeft: idx - 1, ArrowDown: idx - 1, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    pick(to);
  };
  // press or drag anywhere on the chart to go to the nearest report
  const scrub = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getScreenCTM();
    if (!box) return;
    const x = (e.clientX - box.e) / box.a;
    let near = 0;
    geo.pts.forEach(([px], i) => { if (Math.abs(px - x) < Math.abs(geo.pts[near][0] - x)) near = i; });
    if (near !== idx || playing) pick(near);
  };
  const p = points[idx];
  const { ref, hasRange } = geo;
  const mobilePoint = ([x, y]: Pt): Pt => [38 + ((x - PL) / (W - PL - PR)) * 302, 18 + ((y - PT) / (H - PT - PB)) * 140];
  const mobilePoints = geo.pts.map(mobilePoint);
  const mobileBandTop = mobilePoint([PL, geo.bandTop])[1], mobileBandBottom = mobilePoint([PL, geo.bandBot])[1];
  const rangeText = hasRange
    ? `${ref.low === null ? `below ${f(ref.high!)}` : ref.high === null ? `above ${f(ref.low)}` : `${f(ref.low)} to ${f(ref.high)}`} ${unit}`
    : 'No range printed';
  // Plain-language verdict for the step from the previous report to this one.
  const prevRes = idx > 0 ? points[idx - 1].result : null;
  const isOut = (r: typeof cur) => r!.status === 'low' || r!.status === 'high';
  const distOut = (r: NonNullable<typeof cur>) => (r.status === 'low' && r.low !== null ? r.low - r.value : r.status === 'high' && r.high !== null ? r.value - r.high : 0);
  const change = (() => {
    if (!prevRes || sincePrev === null) return null;
    const dir = sincePrev > 0 ? 'up' : sincePrev < 0 ? 'down' : 'flat';
    let tone: 'good' | 'warn' | 'bad' | 'none' = 'none', verdict = 'No reference range to compare against.';
    if (cur.status !== 'unknown' && prevRes.status !== 'unknown') {
      if (!isOut(cur) && !isOut(prevRes)) { tone = 'good'; verdict = 'Still inside the normal range.'; }
      else if (!isOut(cur)) { tone = 'good'; verdict = 'Moved back into the normal range.'; }
      else if (!isOut(prevRes)) { tone = 'bad'; verdict = `Moved ${cur.status === 'high' ? 'above' : 'below'} the normal range.`; }
      else if (distOut(cur) < distOut(prevRes)) { tone = 'warn'; verdict = `Still ${cur.status === 'high' ? 'above' : 'below'} range, but closer to it.`; }
      else if (distOut(cur) > distOut(prevRes)) { tone = 'bad'; verdict = `Still ${cur.status === 'high' ? 'above' : 'below'} range, and further from it.`; }
      else { tone = 'warn'; verdict = `Still ${cur.status === 'high' ? 'above' : 'below'} range.`; }
    }
    const color = { good: "#6BF0B0", warn: "#FFB547", bad: "#FF4D5E", none: "#ECEEF1" }[tone];
    const word = dir === 'up' ? `up ${f(Math.abs(sincePrev))}` : dir === 'down' ? `down ${f(Math.abs(sincePrev))}` : 'no change';
    const icon = dir === 'up' ? '▲' : dir === 'down' ? '▼' : '=';
    return { dir, color, verdict, word, icon };
  })();

  const headline = change
    ? change.dir === 'flat' ? `${name} stayed the same` : `${name} went ${change.dir} ${f(Math.abs(sincePrev!))} ${unit}`
    : `${name}: ${f(cur.value)} ${unit}`;

  // gauge scale: the printed range plus every result, with a little room at both ends
  const scale = points.map((pt) => pt.result.value).concat(hasRange ? [ref.low, ref.high].filter((v): v is number => v !== null) : []);
  const sLo = Math.min(...scale), sHi = Math.max(...scale);
  const room = (sHi - sLo || Math.abs(sHi) * 0.1 || 1) * 0.18;
  const deg = (v: number) => -120 + ((v - (sLo - room)) / (sHi - sLo + room * 2)) * 240;
  const zoneLo = hasRange && ref.low !== null ? deg(ref.low) : -120;
  const zoneHi = hasRange && ref.high !== null ? deg(ref.high) : 120;
  const now = deg(cur.value);
  const was = prevRes ? deg(prevRes.value) : now;
  // drag around the ring: the handle snaps to the closest saved result
  const turn = (e: PointerEvent<SVGSVGElement>, start: boolean) => {
    const m = e.currentTarget.getScreenCTM();
    if (!m) return false;
    const dx = (e.clientX - m.e) / m.a - MID, dy = (e.clientY - m.f) / m.d - MID;
    if (start && Math.abs(Math.hypot(dx, dy) - RING) > 26) return false;
    const at = (Math.atan2(dx, -dy) * 180) / Math.PI;
    const gap = (k: number) => Math.abs(deg(points[k].result.value) - at);
    let near = idx;
    points.forEach((_, k) => { if (gap(k) < gap(near) - 0.01) near = k; });
    if (near !== idx || playing) pick(near);
    return true;
  };

  return (
    <section ref={root} className="lx-trend-chart tc" aria-labelledby="trend-title">
      <div className="lx-trend-header">
        <div>
          <span className="lx-trend-kicker">YOUR TREND</span>
          <h2 id="trend-title"><span className="tc-title-name" style={{ display: 'inline-block' }}>{headline}</span></h2>
          {n > 1 && <><p className="tc-desktop-hint">Drag the ring or the chart to move between reports.</p><p className="tc-mobile-hint">Drag the ring or tap a date.</p></>}
        </div>
        {n > 1 && (
          <button type="button" className="tc-play" onClick={() => { if (playing) setPlaying(false); else { setAt(0); setPlaying(true); } }}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">{playing ? <path d="M2 1h3v10H2zM7 1h3v10H7z" fill="currentColor" /> : <path d="M2 1l9 5-9 5z" fill="currentColor" />}</svg>
            {playing ? 'Pause' : 'Play history'}
          </button>
        )}
      </div>

      <div className="tc-body">
        <div className={`tc-side is-${cur.status}`}>
          <svg className="tc-ring" viewBox="0 0 280 236" role="img" aria-label={`${f(cur.value)} ${unit}, ${state}. ${hasRange ? `Normal range ${rangeText}` : 'No range printed'}.`}
            onPointerDown={(e) => { if (n > 1 && turn(e, true)) e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) turn(e, false); }}>
            <path className="tc-ring-track" d={arc(-120, 120)} />
            {hasRange && zoneHi > zoneLo && <path className="tc-ring-zone" d={arc(zoneLo, zoneHi)} />}
            {change && Math.abs(now - was) > 0.5 && <path key={`${name}-${idx}`} className="tc-ring-trail" d={arc(was, now)} stroke={change.color} />}
            {hasRange && [ref.low, ref.high].map((v, k) => {
              if (v === null) return null;
              const [x, y] = polar(deg(v), RING + 21);
              return <text key={k} className="tc-ring-limit" x={x} y={y + 4} textAnchor={deg(v) < -8 ? 'end' : deg(v) > 8 ? 'start' : 'middle'}>{Math.abs(v) >= 10000 ? `${Number((v / 1000).toFixed(1))}k` : f(v)}</text>;
            })}
            {points.map((pt, k) => { const [x, y] = polar(deg(pt.result.value), RING); return k !== idx && <circle key={pt.id} className="tc-ring-dot" cx={x} cy={y} r="3.5" />; })}
            <g className="tc-ring-hand" style={{ transform: `rotate(${now}deg)` }}><circle cx={MID} cy={MID - RING} r="13" /></g>
            <text className="tc-ring-date" x={MID} y={MID - 34} textAnchor="middle">{fmtDate(p.date)}</text>
            <text ref={faceRef} className="tc-ring-value" x={MID} y={MID + 12} textAnchor="middle" style={{ fontSize: f(cur.value).length > 5 ? 34 : 48 }}>{f(cur.value)}</text>
            <text className="tc-ring-date" x={MID} y={MID + 34} textAnchor="middle">{unit}</text>
            <text className="tc-ring-state" x={MID} y={MID + 72} textAnchor="middle">{state}</text>
          </svg>
          <p className="tc-ring-key">{hasRange && <span><i className="zone" />Normal range</span>}{n > 1 && <span><i className="dot" />Your other results</span>}</p>
        </div>

        <div>
          <div className="tc-cs" key={`cs-${name}-${idx}`} aria-live="polite"
            style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 14px', margin: "0 0 6px", padding: '12px 16px', borderRadius: 14, background: 'rgba(255,255,255,.04)', overflow: 'hidden' }}>
            {change && prevRes ? (
              <>
                <span className="tc-cs-date" style={{ fontSize: 12, color: "#9097A0", width: '100%' }}>{fmtDate(points[idx - 1].date)} → {fmtDate(p.date)}</span>
                <span className="tc-cs-from" style={{ fontSize: 24, fontWeight: 600, color: "#9097A0" }}>{f(prevRes.value)}</span>
                <svg className="tc-cs-arrow" width="54" height="16" viewBox="0 0 54 16" aria-hidden="true">
                  <path className="tc-cs-arrow-line" d="M2 8 H48" stroke={change.color} strokeWidth="2.5" strokeLinecap="round" fill="none" />
                  <path className="tc-cs-arrow-head" d="M42 2 L50 8 L42 14" stroke={change.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </svg>
                <span className="tc-cs-to" style={{ fontSize: 24, fontWeight: 700 }}>{f(cur.value)} <small style={{ fontSize: 13, fontWeight: 500, opacity: .6 }}>{unit}</small></span>
                <span className="tc-cs-badge" style={{ padding: '4px 10px', borderRadius: 999, background: change.color, color: "#0E1013", fontSize: 13, fontWeight: 600 }}>{change.icon} {change.word}</span>
                <span className="tc-cs-verdict" style={{ fontSize: 14, fontWeight: 500, color: change.color }}>{change.verdict}</span>
              </>
            ) : (
              <>
                <span className="tc-cs-date" style={{ fontSize: 12, color: "#9097A0", width: '100%' }}>{fmtDate(p.date)} · starting point</span>
                <span className="tc-cs-to" style={{ fontSize: 24, fontWeight: 700 }}>{f(cur.value)} <small style={{ fontSize: 13, fontWeight: 500, opacity: .6 }}>{unit}</small></span>
                <span className="tc-cs-verdict" style={{ fontSize: 14, color: "#9097A0" }}>{n > 1 ? 'Your first result. Pick a later date to see what changed next.' : 'Your only result so far. Add another report to see a change.'}</span>
              </>
            )}
          </div>

          <div className="lx-trend-scroll tc-slider" role="slider" tabIndex={n > 1 ? 0 : -1} onKeyDown={onKey}
            aria-label={`${name} chart, report date. ${points.map(pt => `${fmtDate(pt.date)}: ${f(pt.result.value)} ${unit}`).join('; ')}.`}
            aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={idx} aria-disabled={n < 2} aria-valuetext={`${fmtDate(p.date)}: ${f(cur.value)} ${unit}, ${state}`}>
            <svg className="lx-chart" viewBox={`0 0 ${W} ${H}`} aria-hidden="true"
              onPointerDown={(e) => { if (n < 2) return; e.currentTarget.setPointerCapture(e.pointerId); scrub(e); }}
              onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e); }}>
              <defs>
                <linearGradient id="tcStroke" gradientUnits="userSpaceOnUse" x1={PL} x2={W - PR} y1="0" y2="0">
                  <stop offset="0" stopColor="#9097A0" />
                  <stop offset=".6" stopColor="#ECEEF1" />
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
                  <line className="tc-grid" x1={PL} x2={W - PR} y1={t.y} y2={t.y} stroke="rgba(255,255,255,.07)" />
                  <text className="tc-ylabel" x={PL - 10} y={t.y + 4} textAnchor="end" fontSize="10" fill="#5E646D">{t.label}</text>
                </g>
              ))}
              {hasRange && geo.bandBot > geo.bandTop && (
                <g className="tc-band">
                  <rect className="tc-band-rect" x={PL} width={W - PL - PR} y={geo.bandTop} height={geo.bandBot - geo.bandTop} fill="rgba(107,240,176,.09)" />
                  <text x={W - PR - 6} y={geo.bandTop + 13} textAnchor="end" fontSize="10" fill="#6BF0B0">Range</text>
                </g>
              )}
              <line className="tc-first" x1={PL} x2={W - PR} y1={geo.pts[0][1]} y2={geo.pts[0][1]} stroke="#5E646D" strokeDasharray="4 5" />
              {n > 1 && (
                <>
                  <path className="tc-line-faint" d={linePath(geo.pts)} fill="none" stroke="rgba(255,255,255,.2)" strokeWidth="2" strokeLinecap="round" />
                  <g clipPath="url(#tcClip)">
                    <path className="tc-area" d={areaPath(geo.pts, H - PB)} fill="url(#tcArea)" />
                    <path className="tc-line-glow" d={linePath(geo.pts)} fill="none" stroke="#FF4D5E" strokeOpacity="0.15" strokeWidth="10" strokeLinecap="round" />
                    <path ref={lineRef} className="tc-line" d={linePath(geo.pts)} fill="none" stroke="url(#tcStroke)" strokeWidth="2.8" strokeLinecap="round" />
                  </g>
                </>
              )}
              <line className="tc-guide" x1={geo.pts[idx][0]} x2={geo.pts[idx][0]} y1={geo.pts[idx][1]} y2={H - PB} stroke="rgba(255,77,94,.5)" strokeDasharray="3 4" />
              <line className="tc-hline" x1={PL} x2={geo.pts[idx][0]} y1={geo.pts[idx][1]} y2={geo.pts[idx][1]} stroke="rgba(255,77,94,.25)" strokeDasharray="2 4" />
              {geo.pts.map((pt, i) => (
                <g key={points[i].id}>
                  <circle cx={pt[0]} cy={pt[1]} r="16" fill="transparent" />
                  <circle className="tc-pt" cx={pt[0]} cy={pt[1]} r="4.5" fill={i <= idx ? "#ECEEF1" : "#131518"} stroke="#ECEEF1" strokeWidth="1.6" style={{ transition: 'fill .3s' }} />
                  <text x={n > 1 && i === n - 1 ? W - 2 : pt[0]} y={H - 14} textAnchor={n > 1 && i === n - 1 ? "end" : "middle"} fontSize="11" fill={i === idx ? "#ECEEF1" : "#5E646D"} fontWeight={i === idx ? 600 : 400}>{fmtDate(points[i].date)}</text>
                </g>
              ))}
              {change && (() => {
                const [ax, ay] = geo.pts[idx - 1], [bx, by] = geo.pts[idx];
                const ang = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
                const mx = (ax + bx) / 2, my = (ay + by) / 2;
                const label = `${change.icon} ${sincePrev! === 0 ? '0' : signed(sincePrev!)}`;
                const bw = Math.max(54, label.length * 7 + 16);
                return (
                  <g className="tc-change" key={`seg-${name}-${idx}`} pointerEvents="none">
                    <line className="tc-seg" x1={ax} y1={ay} x2={bx} y2={by} stroke={change.color} strokeWidth="5" strokeLinecap="round" opacity=".9" />
                    <path className="tc-seg-head" d="M-9,-6 L0,0 L-9,6" transform={`translate(${bx - Math.cos((ang * Math.PI) / 180) * 12},${by - Math.sin((ang * Math.PI) / 180) * 12}) rotate(${ang})`}
                      stroke={change.color} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                    <g className="tc-seg-badge" transform={`translate(${mx},${my + 24})`}>
                      <rect x={-bw / 2} y="-12" width={bw} height="24" rx="12" fill="#131518" stroke={change.color} strokeWidth="1.5" />
                      <text y="4.5" textAnchor="middle" fontSize="12" fontWeight="700" fill={change.color}>{label}</text>
                    </g>
                  </g>
                );
              })()}
              <circle className="tc-comet"cx={PL} cy={geo.pts[0][1]} r="11" fill="url(#tcComet)" opacity="0" pointerEvents="none" />
              <circle className="tc-pulse" cx={geo.pts[idx][0]} cy={geo.pts[idx][1]} r="8" fill="rgba(255,77,94,.25)" opacity="0" pointerEvents="none" />
              <circle className="tc-halo" cx={geo.pts[idx][0]} cy={geo.pts[idx][1]} r="8" fill="none" stroke="#FF4D5E" strokeWidth="2" opacity="0" />
              <circle className="tc-active" cx={geo.pts[idx][0]} cy={geo.pts[idx][1]} r="7.5" fill="#FF4D5E" stroke="#0B0C0E" strokeWidth="3" />
              <g className="tc-tip" pointerEvents="none">
                <rect x="-38" y="-24" width="76" height="24" rx="12" fill="#ECEEF1" />
                <text ref={tipRef} y="-8" textAnchor="middle" fontSize="12" fontWeight="600" fill="#0E1013">{f(cur.value)}</text>
              </g>
            </svg>
          </div>

          <div className="tc-mobile-chart">
            <svg viewBox="0 0 360 180" role="img" aria-label={`${name} chart. ${points.map(pt => `${fmtDate(pt.date)}: ${f(pt.result.value)} ${unit}`).join('; ')}.`}>
              {[0, 1, 2].map(i => <line key={i} x1="38" x2="340" y1={18 + i * 70} y2={18 + i * 70} stroke="rgba(255,255,255,.08)" />)}
              {hasRange && mobileBandBottom > mobileBandTop && <rect x="38" y={mobileBandTop} width="302" height={mobileBandBottom - mobileBandTop} fill="rgba(107,240,176,.1)" />}
              <text x="30" y="22" textAnchor="end" className="tc-mobile-axis">{geo.ticks[0].label}</text>
              <text x="30" y="162" textAnchor="end" className="tc-mobile-axis">{geo.ticks[3].label}</text>
              {mobilePoints.length > 1 && <polyline points={mobilePoints.map(point => point.join(',')).join(' ')} fill="none" stroke="#ECEEF1" strokeWidth="2.5" strokeLinejoin="round" />}
              {mobilePoints.map(([x, y], i) => <circle key={points[i].id} cx={x} cy={y} r={i === idx ? 6 : 4} fill={i === idx ? "#ff4d5e" : "#131518"} stroke={i === idx ? "#ff4d5e" : "#ECEEF1"} strokeWidth="2" />)}
            </svg>
            <div className="tc-mobile-dates" role="group" aria-label={`Select ${name} report`}>
              {points.map((point, i) => <button type="button" key={point.id} aria-pressed={i === idx} onClick={() => pick(i)}><span>{fmtDate(point.date)}</span><strong>{f(point.result.value)} <small>{unit}</small></strong></button>)}
            </div>
          </div>
          <p className="lx-trend-reference">
            {hasRange ? `Green band: normal range, ${rangeText}.` : "No range printed on the latest report."} <button className="lx-linkbtn" onClick={() => onSelect(p.id)}>Open {fmtDate(p.date)} report</button>
          </p>
        </div>
      </div>
    </section>
  );
}
