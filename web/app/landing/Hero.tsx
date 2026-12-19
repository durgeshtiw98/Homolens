'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { HERO_SETS } from './data';
import Floor from './Floor';
import { gsap, SplitText, useGSAP, MOTION } from './gsap';
import { Arrow, Sparkline, toneColor, toneText } from './ui';

export default function Hero({ ready, onStart }: { ready: boolean; onStart: () => void }) {
  const root = useRef<HTMLElement>(null);
  const typed = useRef<HTMLSpanElement>(null);
  const [idx, setIdx] = useState(0);
  const [auto, setAuto] = useState(true);
  const first = useRef(true);
  const set = HERO_SETS[idx];

  // Intro, idle float, pointer tilt and scroll-out.
  useGSAP(
    () => {
      if (!ready) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION, () => {
        const split = SplitText.create('.lx-hero-h1', { type: 'lines', mask: 'lines' });
        const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
        tl.from('.lx-prompt', { y: -20, autoAlpha: 0, duration: 1 })
          .from('.lx-chips > *', { y: -10, autoAlpha: 0, stagger: 0.06, duration: 0.8 }, '<0.15')
          .from('.lx-stem', { scaleY: 0, duration: 1.1, stagger: 0.08 }, '<0.1')
          .from('.lx-stem-dot', { scale: 0, duration: 0.6, stagger: 0.08, ease: 'back.out(3)' }, '<0.5')
          .from('.lx-hcard', { y: 40, rotationX: -50, autoAlpha: 0, duration: 1.2, stagger: 0.09, transformPerspective: 600 }, '<-0.6')
          .from('.lx-spark', { drawSVG: 0, duration: 1.4, stagger: 0.09, ease: 'power2.inOut' }, '<0.3')
          .from('.lx-spark-dot', { scale: 0, transformOrigin: 'center', stagger: 0.09, duration: 0.4 }, '<1')
          .from(split.lines, { yPercent: 110, duration: 1.2, stagger: 0.08 }, 0.25)
          .from('.lx-hero-ctas > *, .lx-hero-eyebrow, .lx-hero-side', { y: 16, autoAlpha: 0, stagger: 0.07, duration: 1 }, 0.6);

        gsap.utils.toArray<HTMLElement>('.lx-hcard-col').forEach((el, i) => {
          gsap.to(el, { y: i % 2 ? 9 : -9, duration: 2.6 + i * 0.35, repeat: -1, yoyo: true, ease: 'sine.inOut', delay: i * 0.2 });
        });

        const row = root.current!.querySelector<HTMLElement>('.lx-cards')!;
        const rx = gsap.quickTo(row, 'rotationX', { duration: 0.9, ease: 'power3' });
        const ry = gsap.quickTo(row, 'rotationY', { duration: 0.9, ease: 'power3' });
        gsap.set(row, { transformPerspective: 1200 });
        const move = (e: PointerEvent) => {
          rx(((e.clientY / innerHeight) - 0.5) * -8);
          ry(((e.clientX / innerWidth) - 0.5) * 10);
        };
        addEventListener('pointermove', move);

        gsap.to('.lx-hero-top', { yPercent: -30, autoAlpha: 0, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true } });
        gsap.to('.lx-floor', { yPercent: 18, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true } });

        return () => {
          removeEventListener('pointermove', move);
          split.revert();
        };
      });
      return () => mm.revert();
    },
    { scope: root, dependencies: [ready], revertOnUpdate: true },
  );

  // Typewriter + card swap whenever the question changes.
  useGSAP(
    () => {
      if (!ready) return;
      if (first.current) {
        first.current = false; // intro timeline already animates the first set
        return;
      }
      const text = set.question;
      const el = typed.current!;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce) {
        el.textContent = text;
        return;
      }
      const p = { n: 0 };
      gsap.to(p, { n: text.length, duration: text.length * 0.035, ease: 'none', onUpdate: () => (el.textContent = text.slice(0, Math.round(p.n))) });
      gsap.fromTo('.lx-hcard', { rotationX: -70, autoAlpha: 0.2, transformPerspective: 600 }, { rotationX: 0, autoAlpha: 1, duration: 0.9, stagger: 0.07, ease: 'expo.out', overwrite: 'auto' });
      gsap.fromTo('.lx-spark', { drawSVG: 0 }, { drawSVG: '100%', duration: 1.1, stagger: 0.07, ease: 'power2.inOut', delay: 0.15 });
    },
    { scope: root, dependencies: [idx, ready] },
  );

  useEffect(() => {
    if (!ready || !auto) return;
    const t = setTimeout(() => setIdx((i) => (i + 1) % HERO_SETS.length), 6500);
    return () => clearTimeout(t);
  }, [idx, auto, ready]);

  return (
    <section ref={root} className="lx-hero" aria-labelledby="hero-title">
      <div className="lx-hero-glow" />
      <Floor />

      <div className="lx-hero-top">
        <div className="lx-prompt" role="group" aria-label="Example question">
          <span className="lx-prompt-dot" />
          <span className="lx-prompt-text" aria-live="polite">
            <span ref={typed}>{set.question}</span>
            <span className="lx-caret" />
          </span>
          <Link href="/dashboard" className="lx-btn lx-btn-primary">Explain</Link>
        </div>
        <div className="lx-chips">
          {HERO_SETS.map((s, i) => (
            <button key={s.chip} className="lx-pill" aria-pressed={i === idx} onClick={() => { setAuto(false); setIdx(i); }}>
              {s.chip}
            </button>
          ))}
        </div>

        <div className="lx-cards">
          {set.cards.map((c, i) => (
            <div className="lx-hcard-col" key={i}>
              <div className="lx-hcard">
                <div className="lx-hcard-label">
                  <span>{c.label}</span>
                  <span className={`lx-tag tone-${c.tone}`}>{toneText(c.tone)}</span>
                </div>
                <div className={`lx-hcard-val tone-${c.tone}`}>
                  {c.value}
                  <small>{c.unit}</small>
                </div>
                <Sparkline values={c.spark} color={toneColor(c.tone)} />
              </div>
              <div className="lx-stem" />
              <div className="lx-stem-dot" />
            </div>
          ))}
        </div>
      </div>

      <div className="lx-wrap lx-hero-bottom" style={{ width: '100%' }}>
        <div>
          <span className="lx-eyebrow lx-hero-eyebrow">Blood report explainer</span>
          <h1 id="hero-title" className="lx-h1 lx-hero-h1" style={{ marginTop: 18 }}>
            Know your blood
            <br />
            <span className="lx-dim">before the appointment.</span>
          </h1>
          <div className="lx-hero-ctas">
            <button className="lx-btn lx-btn-primary" onClick={onStart}>
              Read my report
              <span className="lx-btn-ic"><Arrow /></span>
            </button>
            <a href="#connect" className="lx-btn lx-btn-ghost">See how it works</a>
          </div>
        </div>
        <p className="lx-hero-side">
          Every marker, its range and its trend in one place, <b>so you walk in with better questions.</b>
        </p>
      </div>
    </section>
  );
}
