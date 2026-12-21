'use client';
import { useEffect, useRef } from 'react';

/** Heartbeat (ECG) path across a 1000×80 box: flat baseline with a beat every `gap` units. */
export function ecgPath(width = 1000, gap = 160, mid = 40) {
  let d = `M0 ${mid}`;
  for (let x = 40; x + 90 < width; x += gap) {
    d += ` H${x} l10 -6 l8 6 h14 l6 10 l9 -44 l9 52 l7 -18 h16 l12 -8 l12 8`;
  }
  return `${d} H${width}`;
}

type Props = {
  /** 0..1 draws the trace up to that point; leave out for a looping "working" trace. */
  progress?: number;
  className?: string;
  label?: string;
};

/** Heartbeat line used by every loading screen. */
export default function Pulse({ progress, className = '', label }: Props) {
  const path = useRef<SVGPathElement>(null);
  const head = useRef<HTMLSpanElement>(null);
  const d = ecgPath();

  useEffect(() => {
    const p = path.current, h = head.current;
    if (!p || !h || progress === undefined) return;
    const len = p.getTotalLength();
    const t = Math.max(0, Math.min(1, progress));
    // dash units follow pathLength (1000), which stays correct with non-scaling strokes
    p.style.strokeDasharray = '1000';
    p.style.strokeDashoffset = `${1000 * (1 - t)}`;
    const pt = p.getPointAtLength(len * t);
    h.style.left = `${pt.x / 10}%`;
    h.style.top = `${(pt.y / 80) * 100}%`;
  }, [progress]);

  const looping = progress === undefined;
  return (
    <div className={`pulse${looping ? ' is-loop' : ''} ${className}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <svg viewBox="0 0 1000 80" preserveAspectRatio="none">
        <defs>
          <linearGradient id="pulseFade" x1="0" x2="1">
            <stop offset="0" stopColor="#FF4D5E" stopOpacity="0" />
            <stop offset=".6" stopColor="#FF4D5E" stopOpacity=".9" />
            <stop offset="1" stopColor="#FF8A94" />
          </linearGradient>
        </defs>
        <path className="pulse-base" d={d} />
        <path ref={path} className="pulse-line" d={d} pathLength={1000} />
      </svg>
      {!looping && <span ref={head} className="pulse-head" />}
    </div>
  );
}
