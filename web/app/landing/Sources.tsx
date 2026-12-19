'use client';

import { useRef, useState } from 'react';
import { gsap, useGSAP, MOTION } from './gsap';

// Generic report formats (no third-party brands). h = pillar height in px.
const PILLARS = [
  { h: 150, k: 'PDF', label: 'Lab PDF', c: '#FF4D5E' },
  { h: 110, k: 'IMG', label: 'Phone photo', c: '#7C6CFF' },
  { h: 190, k: '@', label: 'Email attachment', c: '#2BB673' },
  { h: 90, k: 'P', label: 'Patient portal', c: '#3B82F6' },
  null, // centre pedestal
  { h: 120, k: 'CSV', label: 'CSV export', c: '#E08A00' },
  { h: 175, k: 'PR', label: 'Paper printout', c: '#0E1013' },
  { h: 100, k: 'KIT', label: 'Home test kit', c: '#E25CA8' },
  { h: 140, k: 'HL7', label: 'Clinic system', c: '#14B8A6' },
];

export default function Sources() {
  const root = useRef<HTMLElement>(null);
  const [hover, setHover] = useState<string | null>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION, () => {
        const tl = gsap.timeline({ scrollTrigger: { trigger: '.lx-pillars', start: 'top 90%', end: 'bottom 70%', scrub: 0.8 } });
        tl.from('.lx-pillar', { scaleY: 0, transformOrigin: '50% 100%', stagger: { each: 0.06, from: 'center' }, duration: 1, ease: 'power3.out' })
          .from('.lx-pillar-badge', { y: 30, scale: 0.4, autoAlpha: 0, stagger: { each: 0.06, from: 'center' }, duration: 0.6 }, 0.4)
          .from('.lx-pedestal', { scaleY: 0.2, autoAlpha: 0, transformOrigin: '50% 100%', duration: 0.8 }, 0)
          .from('.lx-glassdrop', { y: 120, rotation: -20, autoAlpha: 0, duration: 1, ease: 'power3.out' }, 0.2);
        gsap.to('.lx-glassdrop', { y: -14, rotation: 4, duration: 2.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className="lx-sec lx-light lx-sources" aria-label="Supported report formats">
      <div className="lx-wrap">
        <div className="lx-sec-head">
          <div>
            <span className="lx-eyebrow">Any report</span>
            <h2 className="lx-h2">Works with the reports<br />you already have.</h2>
          </div>
          <p className="lx-lead">PDFs, phone photos, portal exports or a paper printout. Hemolens reads the markers and lines them up.</p>
        </div>
      </div>

      <div className="lx-pillars">
        {PILLARS.map((p, i) =>
          p ? (
            <div key={p.k} className="lx-pillar" style={{ height: p.h }}>
              <button
                className="lx-pillar-badge"
                style={{ color: p.c }}
                onMouseEnter={() => setHover(p.label)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(p.label)}
                onBlur={() => setHover(null)}
                aria-label={p.label}
              >
                {p.k}
              </button>
            </div>
          ) : (
            <div key={i} className="lx-pedestal">
              <svg className="lx-glassdrop" viewBox="0 0 120 150" aria-hidden="true">
                <defs>
                  <radialGradient id="gdBody" cx="35%" cy="40%" r="75%">
                    <stop offset="0" stopColor="#5a5f68" />
                    <stop offset=".55" stopColor="#1a1c20" />
                    <stop offset="1" stopColor="#050506" />
                  </radialGradient>
                  <linearGradient id="gdBlood" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" stopColor="#FF8A94" />
                    <stop offset="1" stopColor="#C81E33" />
                  </linearGradient>
                  <clipPath id="gdClip"><path d="M60 6c22 26 46 52 46 82a46 46 0 0 1-92 0C14 58 38 32 60 6z" /></clipPath>
                </defs>
                <path d="M60 6c22 26 46 52 46 82a46 46 0 0 1-92 0C14 58 38 32 60 6z" fill="url(#gdBody)" />
                <g clipPath="url(#gdClip)">
                  <path d="M0 92 Q30 82 60 92 T120 90 V150 H0z" fill="url(#gdBlood)" opacity=".92" />
                </g>
                <path d="M60 6c22 26 46 52 46 82a46 46 0 0 1-92 0C14 58 38 32 60 6z" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1.2" />
                <ellipse cx="40" cy="62" rx="8" ry="18" fill="rgba(255,255,255,.4)" transform="rotate(20 40 62)" />
              </svg>
            </div>
          ),
        )}
      </div>
      <p className="lx-sources-cap" aria-live="polite">
        <i />
        {hover ? <b>{hover}</b> : <><b>8</b>&nbsp;report formats</>}
        <span>&nbsp;· read in seconds · hover a source</span>
      </p>
    </section>
  );
}
