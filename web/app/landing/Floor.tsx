'use client';

import { useEffect, useRef } from 'react';

/** Perspective dot floor with a slow wave, drawn on canvas. */
export default function Floor() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let w = 0, h = 0, raf = 0, visible = true;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      const rows = 34;
      for (let r = 0; r < rows; r++) {
        const d = r / (rows - 1); // 0 far → 1 near
        const y0 = h * (0.04 + 0.96 * d * d);
        const gap = 10 + 34 * d;
        const cols = Math.ceil(w / gap) + 2;
        const off = (w % gap) / 2;
        const size = 0.6 + 1.7 * d;
        for (let c = -1; c < cols; c++) {
          const x = off + c * gap;
          const wave = Math.sin(x * 0.012 + t * 0.0009 + r * 0.35) * (1 + 5 * d);
          const centre = 1 - Math.min(1, Math.abs(x - w / 2) / (w * 0.6));
          const a = (0.06 + 0.32 * d) * (0.45 + 0.55 * centre);
          ctx.fillStyle = `rgba(236,238,241,${a.toFixed(3)})`;
          ctx.fillRect(x, y0 + wave, size, size);
        }
      }
    };

    const loop = (t: number) => {
      if (visible) draw(t);
      raf = requestAnimationFrame(loop);
    };

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (reduce.matches) draw(0);
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);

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
      reduce.removeEventListener('change', start);
    };
  }, []);

  return <canvas ref={ref} className="lx-floor" aria-hidden="true" />;
}
