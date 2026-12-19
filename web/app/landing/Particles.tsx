'use client';

import { useEffect, useRef } from 'react';

/**
 * A dot-matrix "history" chart: columns of dots rising under a smooth line,
 * like many reports stacked into one trend. Dots lift near the pointer.
 */
export default function Particles() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0, h = 0, raf = 0, visible = false, born = 0;
    const mouse = { x: -9999, y: -9999 };
    const GAP = 9;

    // smooth multi-peak profile 0..1
    const profile = (t: number) => {
      const a = Math.exp(-((t - 0.55) ** 2) / 0.02) * 0.95;
      const b = Math.exp(-((t - 0.82) ** 2) / 0.012) * 0.75;
      const c = Math.exp(-((t - 0.3) ** 2) / 0.03) * 0.4;
      return Math.min(1, 0.04 + Math.max(a, b, c) + t * 0.15);
    };
    // fixed per-dot sparkle so the matrix does not flicker
    const sparkle = (i: number, j: number) => ((Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1 + 1) % 1;

    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, w, h);
      const grow = reduce.matches ? 1 : Math.min(1, (now - born) / 1600);
      const ease = 1 - Math.pow(1 - grow, 3);
      const cols = Math.floor(w / GAP);
      for (let i = 0; i < cols; i++) {
        const t = i / cols;
        const wave = reduce.matches ? 0 : Math.sin(now * 0.0012 + t * 9) * 0.03;
        const top = h - (profile(t) + wave) * h * 0.92 * ease;
        const x = i * GAP + GAP / 2;
        let j = 0;
        for (let y = h - GAP / 2; y > top; y -= GAP, j++) {
          const dx = x - mouse.x, dy = y - mouse.y;
          const d = Math.sqrt(dx * dx + dy * dy);
          const lift = d < 90 ? (1 - d / 90) * 10 : 0;
          const depth = (h - y) / h;
          const edge = y - top < GAP * 1.5;
          const s = sparkle(i, j);
          if (!edge && s < 0.12) continue; // a few gaps make it read as dots, not a block
          const a = edge ? 0.95 : 0.22 + depth * 0.35 + (s > 0.94 ? 0.35 : 0);
          ctx.fillStyle = edge ? `rgba(255,138,148,${a})` : `rgba(255,77,94,${a})`;
          ctx.fillRect(x - 1.2, y - lift - 1.2, 2.4, 2.4);
        }
      }
    };

    const loop = (t: number) => {
      if (visible) draw(t);
      raf = requestAnimationFrame(loop);
    };

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    };
    const onLeave = () => { mouse.x = mouse.y = -9999; };

    resize();
    const ro = new ResizeObserver(() => { resize(); if (reduce.matches) draw(0); });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !visible) born = performance.now();
      visible = e.isIntersecting;
    }, { threshold: 0.25 });
    io.observe(canvas);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);

    const start = () => {
      cancelAnimationFrame(raf);
      if (reduce.matches) draw(0);
      else raf = requestAnimationFrame(loop);
    };
    start();
    reduce.addEventListener('change', start);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      reduce.removeEventListener('change', start);
    };
  }, []);

  return <canvas ref={ref} className="lx-particles" aria-hidden="true" />;
}
