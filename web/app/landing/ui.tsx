'use client';

import { smoothPath, toPoints } from './chart';

export function Drop({ size = 14, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-hidden="true">
      <path d="M12 2.5c3.9 4.6 6.6 8 6.6 11.6a6.6 6.6 0 0 1-13.2 0C5.4 10.5 8.1 7.1 12 2.5z" />
    </svg>
  );
}

export function Arrow({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export function Sparkline({ values, w = 148, h = 30, color = 'currentColor', className = 'lx-spark', fill = false }: { values: number[]; w?: number; h?: number; color?: string; className?: string; fill?: boolean }) {
  const pts = toPoints(values, w, h, 3);
  const d = smoothPath(pts);
  const last = pts[pts.length - 1];
  const id = `g${Math.abs(values.reduce((a, b) => a * 31 + b, 7)).toString(36).slice(0, 8)}`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {fill && (
        <>
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity=".25" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${d} L${last[0]},${h} L${pts[0][0]},${h} Z`} fill={`url(#${id})`} className={`${className}-area`} />
        </>
      )}
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" className={className} />
      <circle cx={last[0]} cy={last[1]} r="2.6" fill={color} className={`${className}-dot`} />
    </svg>
  );
}

export const toneColor = (t: 'ok' | 'low' | 'high') => (t === 'ok' ? 'var(--mint)' : 'var(--amber)');
export const toneText = (t: 'ok' | 'low' | 'high') => (t === 'ok' ? 'In range' : t === 'low' ? 'Low' : 'High');
