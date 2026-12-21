'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';

const LINKS = [
  { href: '/', label: 'Home' },
  { href: '/dashboard', label: 'My results' },
  { href: '/overview', label: 'Health overview' },
  { href: '/upload', label: 'Upload report' },
  { href: '/xray', label: 'X-ray analysis' },
  { href: '/mri', label: 'MRI research' },
  { href: '/ct', label: 'CT research' },
  { href: '/#compare', label: 'Compare reports' },
  { href: '/#trends', label: 'Trends' },
];

export default function MobileMenu() {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); toggle.current?.focus(); } };
    const onPointer = (event: PointerEvent) => { if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onPointer); };
  }, [open]);

  return <div className="lx-mobile-menu" ref={container}>
    <button ref={toggle} type="button" className="lx-mobile-toggle" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}>
      <span aria-hidden="true">{open ? '×' : '☰'}</span>
    </button>
    <div id={id} className="lx-mobile-panel" hidden={!open}>
      <span className="lx-mobile-label">EXPLORE HEMOLENS</span>
      {LINKS.map(link => <Link key={link.href} href={link.href} onClick={() => setOpen(false)}>{link.label}<span aria-hidden="true">↗</span></Link>)}
    </div>
  </div>;
}
