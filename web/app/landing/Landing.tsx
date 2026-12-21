'use client';

import Link from 'next/link';
import Lenis from 'lenis';
import { useCallback, useEffect, useRef, useState } from 'react';
import './landing.css';
import { gsap, ScrollTrigger, SplitText, useGSAP, MOTION } from './gsap';
import Loader from './Loader';
import Hero from './Hero';
import Scatter from './Scatter';
import Graph from './Graph';
import Scrub from './Scrub';
import Patterns from './Patterns';
import Memory from './Memory';
import Particles from './Particles';
import Sources from './Sources';
import Compare from './Compare';
import Insight from './Insight';
import Onboarding from './Onboarding';
import { Arrow, Drop } from './ui';
import MobileMenu from './MobileMenu';

export default function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [modal, setModal] = useState(false);
  const lenis = useRef<Lenis | null>(null);
  const done = useCallback(() => setReady(true), []);

  // Smooth scroll driven by GSAP's ticker so ScrollTrigger stays in sync.
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const l = new Lenis({ lerp: 0.09, smoothWheel: true });
    lenis.current = l;
    l.on('scroll', ScrollTrigger.update);
    const tick = (t: number) => l.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
      if (!a) return;
      const el = document.querySelector(a.getAttribute('href')!);
      if (el) { e.preventDefault(); l.scrollTo(el as HTMLElement, { offset: -20 }); }
    };
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('click', onClick);
      gsap.ticker.remove(tick);
      l.destroy();
      lenis.current = null;
    };
  }, []);

  useEffect(() => {
    if (modal) lenis.current?.stop();
    else lenis.current?.start();
  }, [modal]);

  // CTA reveal
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION, () => {
        const split = SplitText.create('.lx-cta-h', { type: 'lines', mask: 'lines' });
        gsap.from(split.lines, { yPercent: 110, stagger: 0.1, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.lx-cta', start: 'top 70%' } });
        gsap.from('.lx-cta-sub, .lx-cta .lx-btn', { y: 20, autoAlpha: 0, stagger: 0.1, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.lx-cta', start: 'top 65%' } });
        gsap.from('.lx-particles', { scale: 0.7, autoAlpha: 0, duration: 1.6, ease: 'expo.out', scrollTrigger: { trigger: '.lx-cta', start: 'top 70%' } });
        if (ready) gsap.from('.lx-nav', { yPercent: -150, autoAlpha: 0, duration: 1, ease: 'expo.out' });
        else gsap.set('.lx-nav', { autoAlpha: 0 });
        return () => split.revert();
      });
      return () => mm.revert();
    },
    { scope: root, dependencies: [ready], revertOnUpdate: true },
  );

  return (
    <div ref={root} className="lx">
      <Loader onDone={done} />

      <nav className="lx-nav" aria-label="Main">
        <Link href="/" className="lx-logo"><span className="lx-logo-mark"><Drop size={13} /></span>Hemolens</Link>
        <div className="lx-nav-links">
          <a href="#connect">How it works</a>
          <a href="#trends">Trends</a>
          <a href="#patterns">Patterns</a>
          <a href="#compare">Compare</a>
          <a href="#insight">Smart checks</a>
          <a href="#memory">History</a>
        </div>
        <div className="lx-nav-right">
          <Link href="/overview" className="lx-nav-login">Health overview</Link>
          <Link href="/dashboard" className="lx-nav-login">My results</Link>
          <Link href="/upload" className="lx-btn lx-btn-light">Upload report <span aria-hidden="true">»</span></Link>
          <MobileMenu />
        </div>
      </nav>

      <main>
        <Hero ready={ready} onStart={() => setModal(true)} />
        <Scatter />
        <Graph />
        <Sources />
        <Scrub />
        <Patterns />
        <Compare />
        <Insight />
        <Memory />

        <section className="lx-cta">
          <div className="lx-wrap">
            <div className="lx-cta-grid">
              <div>
                <span className="lx-eyebrow">Get started</span>
                <h2 className="lx-h2 lx-cta-h">Walk into your next<br /><span className="lx-dim">appointment with clarity.</span></h2>
                <p className="lx-lead lx-cta-sub" style={{ marginTop: 18 }}>Read your markers, follow your trends and bring better questions.</p>
                <div className="lx-hero-ctas">
                  <button className="lx-btn lx-btn-primary" onClick={() => setModal(true)}>Read my report <span className="lx-btn-ic"><Arrow /></span></button>
                  <Link href="/upload" className="lx-btn lx-btn-ghost">Upload a report</Link>
                </div>
              </div>
              <Particles />
            </div>

            <footer className="lx-footer">
              <div>
                <span className="lx-logo"><span className="lx-logo-mark"><Drop size={13} /></span>Hemolens</span>
                <p>Know your blood<br />before the appointment.</p>
              </div>
              <div>
                <h4>Product</h4>
                <ul><li><a href="#connect">Connected markers</a></li><li><a href="#trends">Trends</a></li><li><a href="#compare">Compare</a></li><li><a href="#memory">Report history</a></li></ul>
              </div>
              <div>
                <h4>Try it</h4>
                <ul><li><Link href="/upload">Upload report</Link></li><li><Link href="/dashboard">My results</Link></li><li><Link href="/overview">Health overview</Link></li><li><Link href="/xray">X-ray analysis</Link></li><li><Link href="/mri">MRI research</Link></li><li><Link href="/ct">CT research</Link></li><li><Link href="/classic">Classic page</Link></li></ul>
              </div>
              <div>
                <h4>Learn</h4>
                <ul><li><a href="#patterns">Patterns</a></li><li><a href="#insight">Smart checks</a></li></ul>
              </div>
              <div>
                <h4>Legal</h4>
                <ul><li><span>Privacy [ADD POLICY]</span></li><li><span>Terms [ADD TERMS]</span></li></ul>
              </div>
            </footer>
            <div className="lx-footbar"><span>© 2026 Hemolens · reports stay on your device</span><span>Read · Track · Compare · Ask</span></div>
            <p className="lx-disclaimer">For information only. Not a medical diagnosis. Numbers in the illustrations on this page are examples; your results page shows only the reports you upload.</p>
          </div>
        </section>
      </main>

      {modal && <Onboarding onClose={() => setModal(false)} />}
    </div>
  );
}
