import type { CSSProperties, ReactNode } from 'react';

export const INK = '#15132B';

const PAGE_BG =
  'radial-gradient(circle at 1px 1px, rgba(90,80,160,.2) 1.2px, transparent 1.7px) 0 0/28px 28px, linear-gradient(115deg,#F4F3F9 0%,#E8E7F1 45%,#F6F5FA 100%)';

export function Page({ minHeight, reduceAll = false, children }: { minHeight: number; reduceAll?: boolean; children: ReactNode }) {
  return (
    <div
      className={reduceAll ? 'reduce-motion' : undefined}
      style={{
        position: 'relative',
        width: '100%',
        minHeight: `max(${minHeight}px, 100vh)`,
        boxSizing: 'border-box',
        overflow: 'hidden',
        fontFamily: "'Inter',system-ui,sans-serif",
        color: INK,
        background: PAGE_BG,
      }}
    >
      {children}
    </div>
  );
}

export function Beam({ left, width, alpha, blur, height = 1800 }: { left: string; width: number; alpha: number; blur: number; height?: number }) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        top: -200,
        left,
        width,
        height,
        transform: 'rotate(26deg)',
        background: `linear-gradient(90deg,transparent,rgba(255,255,255,${alpha}),transparent)`,
        filter: `blur(${blur}px)`,
        pointerEvents: 'none',
      }}
    />
  );
}

export function DropIcon({ size = 20, stroke = '#FFFFFF', width = 2 }: { size?: number; stroke?: string; width?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3c3.5 4.2 6 7.2 6 10.5a6 6 0 0 1-12 0C6 10.2 8.5 7.2 12 3z" />
    </svg>
  );
}

export function LogoMark() {
  return (
    <span style={{ width: 38, height: 38, borderRadius: 12, background: INK, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <DropIcon />
    </span>
  );
}

export function Wordmark() {
  return <span style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-0.01em' }}>Hemolens</span>;
}

/** Dark split-flap tile used for codes and counters. */
export function flipTile(w: number, h: number, radius: number, fontSize: number, animation?: string): CSSProperties {
  return {
    width: w,
    height: h,
    borderRadius: radius,
    background: 'linear-gradient(180deg,#3A3A40 0%,#1B1B1F 50%,#2A2A2F 51%,#111114 100%)',
    color: '#FFFFFF',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize,
    fontWeight: 700,
    animation,
  };
}

export function flipCase(padding: number, gap: number, radius: number, shadow: string): CSSProperties {
  return { display: 'flex', gap, padding, borderRadius: radius, background: 'linear-gradient(145deg,#4A4A52,#17171B)', boxShadow: shadow };
}

export const darkPill: CSSProperties = {
  textDecoration: 'none',
  background: INK,
  color: '#FFFFFF',
  fontWeight: 600,
  fontSize: 16,
  padding: '16px 28px',
  borderRadius: 999,
  boxShadow: '0 10px 24px rgba(21,19,43,.25)',
};

export const eyebrow: CSSProperties = { fontSize: 13, fontWeight: 600, color: '#4A3AB5', textTransform: 'uppercase', letterSpacing: '.1em' };

export const h2Style: CSSProperties = { margin: 0, fontSize: 42, lineHeight: 1.1, fontWeight: 600, letterSpacing: '-0.03em' };

export const CHIP = {
  Normal: ['#D6F1E1', '#14532D', '#2E9E6B'],
  Low: ['#FCE3BD', '#7A3300', '#E58A00'],
  High: ['#F9D5D2', '#7A1C14', '#D0453A'],
} as const;
export type Status = keyof typeof CHIP;
