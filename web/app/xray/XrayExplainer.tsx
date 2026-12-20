'use client';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { gsap, useGSAP } from '../landing/gsap';

/**
 * Turns the model's single 4×5 grid of charts into a guided, plain-language explanation.
 * The grid layout is fixed by the model, so each chart is cropped from the image by its cell.
 */
type Props = { image: string; classification: 'Normal' | 'Pneumonia'; normal: number; pneumonia: number };

type Cell = { r: number; c: number; title: string; plain: string; kind: 'image' | 'chart' | 'text' };
const CELLS: Cell[] = [
  { r: 0, c: 0, kind: 'image', title: 'Your X-ray', plain: 'The picture the model was given.' },
  { r: 0, c: 1, kind: 'chart', title: 'The model’s lean', plain: 'How strongly the model leaned each way. Taller bar = stronger lean. Not a real probability.' },
  { r: 0, c: 2, kind: 'chart', title: 'Heat in numbers', plain: 'Average, peak and spread of the two heat maps.' },
  { r: 0, c: 3, kind: 'chart', title: 'Heat levels', plain: 'How often each heat level appears in the two maps.' },
  { r: 0, c: 4, kind: 'text', title: 'Model’s own legend', plain: 'The model’s colour key. Its claims have not been checked.' },
  { r: 1, c: 0, kind: 'image', title: '“Normal” heat map', plain: 'Where the image pushed the model towards normal. Red = strong push, blue = little.' },
  { r: 1, c: 1, kind: 'image', title: '“Pneumonia” heat map', plain: 'Where the image pushed the model towards pneumonia. Red = strong push, blue = little.' },
  { r: 1, c: 2, kind: 'chart', title: 'Top / middle / bottom', plain: 'Heat averaged over the top, middle and bottom thirds. These are not real lung outlines.' },
  { r: 1, c: 3, kind: 'image', title: 'Where the maps disagree', plain: 'Bright where the two heat maps differ most.' },
  { r: 1, c: 4, kind: 'image', title: 'Both maps together', plain: 'Red = pneumonia map, blue = normal map.' },
  { r: 2, c: 0, kind: 'image', title: '“Normal” map on your X-ray', plain: 'The normal heat map laid over the picture.' },
  { r: 2, c: 1, kind: 'image', title: '“Pneumonia” map on your X-ray', plain: 'The pneumonia heat map laid over the picture.' },
  { r: 2, c: 2, kind: 'image', title: 'Heat contour lines', plain: 'Lines join equal heat, like a weather map. They do not outline disease.' },
  { r: 2, c: 3, kind: 'image', title: 'Sharp changes', plain: 'Where the pneumonia heat changes fastest.' },
  { r: 2, c: 4, kind: 'image', title: 'Both maps on your X-ray', plain: 'Red = pneumonia map, blue = normal map, over the picture.' },
  { r: 3, c: 0, kind: 'chart', title: 'Do the maps agree?', plain: 'Whether the two maps rise and fall together. “nan” means it could not be worked out.' },
  { r: 3, c: 1, kind: 'chart', title: 'How focused', plain: 'How concentrated each heat map is.' },
  { r: 3, c: 2, kind: 'image', title: 'Decision picture', plain: 'The map difference drawn as a boundary. Not the model’s real decision rule.' },
  { r: 3, c: 3, kind: 'image', title: 'Disagreement map', plain: 'Bright where the maps disagree. Not a checked measure of certainty.' },
  { r: 3, c: 4, kind: 'text', title: 'Model’s text recap', plain: 'The model repeating its numbers. Despite its title, not a diagnosis.' },
];
const GROUPS = ['The basics', 'Heat maps', 'Heat maps on your X-ray', 'Technical extras'];
const COMPARE = [
  { key: 'p', label: 'Pneumonia map', cell: CELLS[11] },
  { key: 'n', label: 'Normal map', cell: CELLS[10] },
  { key: 'b', label: 'Both', cell: CELLS[14] },
];

/** Where a chart sits in the model's image, as fractions. Measured from the model's fixed 4×5 layout. */
const ASPECT = 2946 / 2351;
function region(cell: { r: number; c: number; kind: Cell['kind'] }) {
  const left = 0.0414 + 0.2009 * cell.c;
  if (cell.kind === 'image') return { x: left, y: 0.25 * cell.r + 0.038, w: 0.15, h: 0.152 };
  const x = Math.max(0, Math.min(0.8, left - 0.035));
  return { x, y: 0.25 * cell.r, w: 0.2, h: 0.25 };
}
/** CSS that shows one chart cropped out of the model's image. */
function crop(src: string, r: number, c: number, kind: Cell['kind'] = 'image'): CSSProperties {
  const g = region({ r, c, kind });
  return {
    backgroundImage: `url("${src}")`,
    backgroundSize: `${100 / g.w}% ${100 / g.h}%`,
    backgroundPosition: `${(g.x / (1 - g.w)) * 100}% ${(g.y / (1 - g.h)) * 100}%`,
    backgroundRepeat: 'no-repeat',
    aspectRatio: `${(g.w * ASPECT) / g.h}`,
  };
}

export default function XrayExplainer({ image, classification, normal, pneumonia }: Props) {
  const root = useRef<HTMLElement>(null);
  const [blank, setBlank] = useState<Set<string>>(new Set());
  const [cmp, setCmp] = useState(COMPARE[0]);
  const [pos, setPos] = useState(50);
  const [open, setOpen] = useState<number | null>(null);
  const [showTech, setShowTech] = useState(false);
  const dragging = useRef(false);

  // Find heat maps that are a single flat colour: they carry no information.
  useEffect(() => {
    let alive = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const W = 500, H = Math.round((W * img.naturalHeight) / img.naturalWidth);
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        const ctx = cv.getContext('2d', { willReadFrequently: true }); if (!ctx) return;
        ctx.drawImage(img, 0, 0, W, H);
        const flat = new Set<string>();
        for (const cell of CELLS.filter((x) => x.kind === 'image' && !(x.r === 0 && x.c === 0))) {
          const g = region(cell);
          // inner 60% of the tile, away from labels and edges
          const d = ctx.getImageData(Math.round((g.x + g.w * 0.2) * W), Math.round((g.y + g.h * 0.2) * H), Math.round(g.w * 0.6 * W), Math.round(g.h * 0.6 * H)).data;
          let sum = 0, sq = 0, n = 0;
          for (let i = 0; i < d.length; i += 4) { const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; sum += l; sq += l * l; n++; }
          const sd = Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2));
          if (sd < 3) flat.add(`${cell.r}-${cell.c}`);
        }
        if (alive) setBlank(flat);
      } catch { /* image from another site: skip the check */ }
    };
    img.src = image;
    return () => { alive = false; };
  }, [image]);

  const lean = classification === 'Pneumonia' ? pneumonia : normal;
  const strength = lean >= 85 ? 'strongly' : lean >= 65 ? 'moderately' : 'only slightly';
  const pBlank = blank.has('1-1'), nBlank = blank.has('1-0');
  const blankList = useMemo(() => CELLS.filter((x) => blank.has(`${x.r}-${x.c}`)), [blank]);

  // reveal + slider hint
  useGSAP(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.utils.toArray<HTMLElement>('.xe-step').forEach((el) => {
      gsap.from(el, { y: 50, autoAlpha: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 85%' } });
    });
    gsap.fromTo('.xe-bar i', { scaleX: 0 }, { scaleX: 1, transformOrigin: '0 50%', duration: 1.4, ease: 'power3.out', stagger: 0.15, scrollTrigger: { trigger: '.xe-bars', start: 'top 85%' } });
    const o = { v: 50 };
    gsap.timeline({ scrollTrigger: { trigger: '.xe-compare', start: 'top 75%' }, delay: 0.4 })
      .to(o, { v: 78, duration: 0.8, ease: 'power2.inOut', onUpdate: () => setPos(o.v) })
      .to(o, { v: 22, duration: 1.1, ease: 'power2.inOut', onUpdate: () => setPos(o.v) })
      .to(o, { v: 50, duration: 0.8, ease: 'power2.inOut', onUpdate: () => setPos(o.v) });
    gsap.from('.xe-card', { y: 24, autoAlpha: 0, stagger: 0.04, duration: 0.6, ease: 'power3.out', scrollTrigger: { trigger: '.xe-gallery', start: 'top 85%' } });
  }, { scope: root, dependencies: [image] });

  useGSAP(() => {
    if (open === null || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.fromTo('.xe-lightbox-card', { scale: 0.92, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.45, ease: 'expo.out' });
  }, { scope: root, dependencies: [open] });

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
      if (e.key === 'ArrowRight') setOpen((i) => (i === null ? i : (i + 1) % CELLS.length));
      if (e.key === 'ArrowLeft') setOpen((i) => (i === null ? i : (i + CELLS.length - 1) % CELLS.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const move = (e: RPointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    const b = e.currentTarget.getBoundingClientRect();
    setPos(Math.max(0, Math.min(100, ((e.clientX - b.left) / b.width) * 100)));
  };

  return (
    <section ref={root} className="xe" aria-labelledby="xe-title">
      <div className="xe-head">
        <span className="lx-eyebrow">Understanding the result</span>
        <h2 id="xe-title">What the model saw,<br /><span className="lx-dim">in plain words.</span></h2>
      </div>

      {/* 1 — decision */}
      <div className="xe-step xe-decision">
        <span className="xe-num">1</span>
        <div className="xe-copy">
          <h3>What the model decided</h3>
          <p>The model leaned <b className={classification === 'Pneumonia' ? 'hot' : 'ok'}>{strength} towards “{classification}”</b>. It gave {lean.toFixed(0)} points out of 100 to that answer and {(100 - lean).toFixed(0)} to the other.</p>
          <div className="xe-bars">
            <div className="xe-bar"><span>Normal</span><b>{normal.toFixed(1)}</b><em><i style={{ width: `${normal}%` }} className="ok" /></em></div>
            <div className="xe-bar"><span>Pneumonia</span><b>{pneumonia.toFixed(1)}</b><em><i style={{ width: `${pneumonia}%` }} className="hot" /></em></div>
          </div>
          <p className="xe-small">Think of this as a lean, not a diagnosis. The model is a research tool and has not been checked for patient care.</p>
        </div>
        <div className="xe-pair">
          <figure><div className="xe-crop" style={crop(image, 0, 0)} role="img" aria-label="Your X-ray as the model received it" /><figcaption>Your X-ray</figcaption></figure>
          <figure><div className="xe-crop light" style={crop(image, 0, 1, 'chart')} role="img" aria-label="The model's score chart" /><figcaption>The model’s own score chart</figcaption></figure>
        </div>
      </div>

      {/* 2 — where it looked */}
      <div className="xe-step xe-where">
        <span className="xe-num">2</span>
        <div className="xe-copy">
          <h3>Where it looked</h3>
          <p>A <b>heat map</b> colours the parts of the picture that pushed the model’s answer. <span className="xe-key"><i className="r" />Red = strong push</span> <span className="xe-key"><i className="b" />Blue = little or none</span></p>
          <p className="xe-small">Drag the line to compare your X-ray with the heat map laid over it.</p>
          <div className="xe-tabs" role="tablist" aria-label="Choose heat map">
            {COMPARE.map((x) => <button key={x.key} role="tab" type="button" className="lx-pill" aria-pressed={cmp.key === x.key} aria-selected={cmp.key === x.key} onClick={() => setCmp(x)}>{x.label}</button>)}
          </div>
          {cmp.key === 'p' && pBlank && <p className="xe-warn">This pneumonia map is one flat colour, so it shows nothing about where the model looked.</p>}
          {cmp.key === 'n' && nBlank && <p className="xe-warn">This normal map is one flat colour, so it shows nothing about where the model looked.</p>}
        </div>
        <div className="xe-compare" onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={() => { dragging.current = false; }}
          role="slider" tabIndex={0} aria-label="Compare X-ray with heat map" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos)}
          onKeyDown={(e) => { if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - 5)); if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + 5)); }}>
          <div className="xe-crop" style={crop(image, 0, 0)} />
          <div className="xe-crop xe-top" style={{ ...crop(image, cmp.cell.r, cmp.cell.c), clipPath: `inset(0 0 0 ${pos}%)` }} />
          <div className="xe-handle" style={{ left: `${pos}%` }}><span>‹ ›</span></div>
          <em className="xe-tag l">X-ray</em><em className="xe-tag r">{cmp.label}</em>
        </div>
      </div>

      {/* 3 — trust */}
      <div className="xe-step xe-trust">
        <span className="xe-num">3</span>
        <div className="xe-copy">
          <h3>How much to trust these pictures</h3>
          <ul>
            <li>Heat maps show what <i>influenced the model</i>, not where disease is.</li>
            <li>“Top / middle / bottom” are thirds of the picture, not real lung outlines.</li>
            <li>Words like “confidence”, “uncertainty” and “diagnostic” come from the model itself and have not been checked.</li>
            {blankList.length > 0
              ? <li className="warn">{blankList.length} {blankList.length === 1 ? 'picture is' : 'pictures are'} one flat colour and carry no information: {blankList.map((x) => x.title).join(', ')}.</li>
              : <li>No blank heat maps were found in this result.</li>}
          </ul>
        </div>
      </div>

      {/* 4 — everything */}
      <div className="xe-step xe-all">
        <span className="xe-num">4</span>
        <div className="xe-copy">
          <h3>All 20 charts, explained</h3>
          <p className="xe-small">Tap any chart to enlarge it. Use ← → to move between them.</p>
        </div>
        <div className="xe-gallery">
          {GROUPS.map((g, r) => (r === 3 && !showTech ? (
            <button key={g} type="button" className="xe-more" onClick={() => setShowTech(true)}>Show the technical extras (5 charts)</button>
          ) : (
            <div key={g} className="xe-group">
              <h4>{g}</h4>
              <div className="xe-grid">
                {CELLS.filter((x) => x.r === r).map((x) => {
                  const i = CELLS.indexOf(x), isBlank = blank.has(`${x.r}-${x.c}`);
                  return (
                    <button key={i} type="button" className={`xe-card${isBlank ? ' is-blank' : ''}`} onClick={() => setOpen(i)}>
                      <div className={`xe-crop${x.kind !== 'image' ? ' light' : ''}`} style={crop(image, x.r, x.c, x.kind)} />
                      <b>{x.title}{isBlank && <small> · blank</small>}</b>
                      <span>{x.plain}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )))}
        </div>
        <a className="xe-raw" href={image} target="_blank" rel="noopener noreferrer">Open the original full image ↗</a>
      </div>

      {open !== null && (
        <div className="xe-lightbox" role="dialog" aria-modal="true" aria-label={CELLS[open].title} onClick={() => setOpen(null)}>
          <div className="xe-lightbox-card" onClick={(e) => e.stopPropagation()}>
            <div className={`xe-crop${CELLS[open].kind !== 'image' ? ' light' : ''}`} style={crop(image, CELLS[open].r, CELLS[open].c, CELLS[open].kind)} />
            <div className="xe-lightbox-text">
              <span className="lx-eyebrow">{GROUPS[CELLS[open].r]} · {open + 1} of 20</span>
              <h4>{CELLS[open].title}</h4>
              <p>{CELLS[open].plain}</p>
              {blank.has(`${CELLS[open].r}-${CELLS[open].c}`) && <p className="xe-warn">This picture is one flat colour and carries no information.</p>}
              <div className="xe-lightbox-nav">
                <button type="button" className="lx-pill" onClick={() => setOpen((open + 19) % 20)}>← Previous</button>
                <button type="button" className="lx-pill" onClick={() => setOpen((open + 1) % 20)}>Next →</button>
                <button type="button" className="lx-pill" onClick={() => setOpen(null)}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
