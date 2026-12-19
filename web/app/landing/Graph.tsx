'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GRAPH_NODES } from './data';
import { Draggable, gsap, useGSAP, MOTION } from './gsap';
import { Drop, toneText } from './ui';

type Size = { w: number; h: number };

function curve(ax: number, ay: number, bx: number, by: number, bend = 0.18) {
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const dx = bx - ax;
  const dy = by - ay;
  return `M${ax.toFixed(1)},${ay.toFixed(1)} Q${(mx - dy * bend).toFixed(1)},${(my + dx * bend).toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}`;
}

export default function Graph() {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const nodeEls = useRef<Record<string, HTMLButtonElement | null>>({});
  const edgeEls = useRef<Record<string, SVGPathElement | null>>({});
  const [size, setSize] = useState<Size>({ w: 800, h: 540 });
  const [active, setActive] = useState('vitd');
  const node = GRAPH_NODES.find((n) => n.id === active)!;

  const cross = useMemo(() => GRAPH_NODES.flatMap((n) => n.links.map((l) => [n.id, l] as const)), []);
  const related = useMemo(
    () => GRAPH_NODES.filter((n) => node.links.includes(n.id) || n.links.includes(node.id)),
    [node],
  );

  const pos = useCallback(
    (id: string) => {
      const n = GRAPH_NODES.find((g) => g.id === id)!;
      const el = nodeEls.current[id];
      const x = (n.x / 100) * size.w + (el ? Number(gsap.getProperty(el, 'x')) : 0);
      const y = (n.y / 100) * size.h + (el ? Number(gsap.getProperty(el, 'y')) : 0);
      return [x, y] as const;
    },
    [size],
  );

  const redraw = useCallback(() => {
    const cx = size.w / 2;
    const cy = size.h / 2;
    GRAPH_NODES.forEach((n) => {
      const [x, y] = pos(n.id);
      edgeEls.current[`c-${n.id}`]?.setAttribute('d', curve(cx, cy, x, y));
    });
    cross.forEach(([a, b]) => {
      const [ax, ay] = pos(a);
      const [bx, by] = pos(b);
      edgeEls.current[`x-${a}-${b}`]?.setAttribute('d', curve(ax, ay, bx, by, -0.12));
    });
  }, [size, pos, cross]);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(stage.current!);
    return () => ro.disconnect();
  }, []);

  useEffect(redraw, [redraw]);

  // Draggable nodes
  useGSAP(
    () => {
      const els = GRAPH_NODES.map((n) => nodeEls.current[n.id]!).filter(Boolean);
      gsap.set(els, { xPercent: -50, yPercent: -50 });
      const ds = Draggable.create(els, {
        type: 'x,y',
        bounds: stage.current!,
        inertia: true,
        dragClickables: true,
        onDrag: redraw,
        onThrowUpdate: redraw,
        onPress() {
          setActive((this.target as HTMLElement).dataset.id!);
        },
      });
      return () => ds.forEach((d) => d.kill());
    },
    { scope: root, dependencies: [redraw], revertOnUpdate: true },
  );

  // Scroll entrance
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION, () => {
        const tl = gsap.timeline({ scrollTrigger: { trigger: '.lx-stage', start: 'top 75%' } });
        tl.from('.lx-core', { scale: 0, rotation: -40, duration: 0.9, ease: 'back.out(2)' })
          .from('.lx-ring', { scale: 0.4, autoAlpha: 0, transformOrigin: '50% 50%', duration: 1.2, stagger: 0.1, ease: 'expo.out' }, '<')
          .from('.lx-node', { scale: 0, autoAlpha: 0, duration: 0.7, stagger: 0.06, ease: 'back.out(2)' }, '<0.2')
          .from('.lx-edge, .lx-edge-x', { drawSVG: 0, duration: 1.2, stagger: 0.04, ease: 'power2.inOut' }, '<0.1')
          .from('.lx-inspector', { x: -30, autoAlpha: 0, duration: 1, ease: 'expo.out' }, '<');
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  // Inspector value swap
  useGSAP(
    () => {
      gsap.fromTo('.lx-insp-anim', { y: 12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.04, ease: 'power3.out' });
    },
    { scope: root, dependencies: [active] },
  );

  const reset = () => {
    const els = GRAPH_NODES.map((n) => nodeEls.current[n.id]!);
    gsap.to(els, { x: 0, y: 0, duration: 0.9, ease: 'expo.out', onUpdate: redraw });
  };

  return (
    <section ref={root} id="connect" className="lx-sec lx-light">
      <div className="lx-wrap">
        <div className="lx-sec-head">
          <div>
            <span className="lx-eyebrow">Connected markers</span>
            <h2 className="lx-h2">Every marker.<br /><span className="lx-dim">One connected picture.</span></h2>
          </div>
          <p className="lx-lead">Markers are rarely read alone. Drag any marker to see what it is usually read with.</p>
        </div>

        <div className="lx-graph">
          <aside className="lx-inspector" aria-live="polite">
            <div className="lx-insp-head"><span>Inspector</span><span className="lx-insp-live">Sample report</span></div>
            <div className="lx-insp-name lx-insp-anim"><i><Drop size={12} /></i>{node.name}<span className={`lx-tag tone-${node.tone}`} style={{ marginLeft: 'auto' }}>{toneText(node.tone)}</span></div>
            <div className="lx-insp-val lx-insp-anim">{node.value}<small>{node.unit}</small></div>
            <p className="lx-insp-reads lx-insp-anim">{node.reads}</p>
            <div className="lx-insp-head" style={{ marginTop: 4 }}><span>Read with</span></div>
            <div className="lx-insp-list">
              {related.length ? related.map((r) => (
                <div key={r.id} className="lx-insp-anim"><span>{r.name}</span><span className={`tone-${r.tone}`} style={{ color: r.tone === 'ok' ? '#11643E' : '#8A4B00' }}>{r.value} {r.unit}</span></div>
              )) : <div className="lx-insp-anim"><span>Read on its own here</span><span /></div>}
            </div>
          </aside>

          <div>
            <div ref={stage} className="lx-stage">
              <svg viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden="true">
                <circle className="lx-ring" cx={size.w / 2} cy={size.h / 2} r={Math.min(size.w, size.h) * 0.22} />
                <circle className="lx-ring" cx={size.w / 2} cy={size.h / 2} r={Math.min(size.w, size.h) * 0.42} />
                {cross.map(([a, b]) => (
                  <path key={`${a}-${b}`} ref={(el) => { edgeEls.current[`x-${a}-${b}`] = el; }} className="lx-edge-x" />
                ))}
                {GRAPH_NODES.map((n) => (
                  <path key={n.id} ref={(el) => { edgeEls.current[`c-${n.id}`] = el; }} className={`lx-edge${n.id === active ? ' is-hot' : ''}`} />
                ))}
              </svg>
              <div className="lx-core" aria-hidden="true"><Drop size={30} /></div>
              {GRAPH_NODES.map((n) => (
                <button
                  key={n.id}
                  data-id={n.id}
                  ref={(el) => { nodeEls.current[n.id] = el; }}
                  className={`lx-node${n.id === active ? ' is-active' : ''}`}
                  style={{ left: `${n.x}%`, top: `${n.y}%` }}
                  onClick={() => setActive(n.id)}
                  aria-pressed={n.id === active}
                >
                  <i aria-hidden="true">{n.name.slice(0, 2)}</i>
                  <span>{n.name}<small>{n.value} {n.unit}</small></span>
                  <span className={`lx-node-flag${n.tone !== 'ok' ? ' low' : ''}`} aria-label={toneText(n.tone)} />
                </button>
              ))}
            </div>
            <div className="lx-hint" style={{ justifyContent: 'space-between' }}>
              <span>Drag any marker · click to inspect</span>
              <button className="lx-pill" onClick={reset}>Reset layout</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
