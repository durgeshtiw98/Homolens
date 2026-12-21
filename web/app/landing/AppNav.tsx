'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Drop } from './ui';
import MobileMenu from './MobileMenu';

const LINKS = [
  { href: '/', label: 'Home' },
  { href: '/upload', label: 'Upload' },
  { href: '/dashboard', label: 'My results' },
  { href: '/overview', label: 'Health overview' },
  { href: '/mri', label: 'MRI research' },
  { href: '/ct', label: 'CT research' },
];

/** The landing page's glass pill nav, for the app pages. */
export default function AppNav() {
  const path = usePathname();
  return (
    <nav className="lx-nav" aria-label="Main">
      <Link href="/" className="lx-logo"><span className="lx-logo-mark"><Drop size={13} /></span>Hemolens</Link>
      <div className="lx-nav-links">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} aria-current={path === l.href ? 'page' : undefined} className={path === l.href ? 'is-on' : ''}>
            {l.label}
          </Link>
        ))}
      </div>
      <div className="lx-nav-right">
        <Link href="/xray" className="lx-xray-nav" aria-current={path === '/xray' ? 'page' : undefined}>X-ray analysis</Link>
        <Link href="/upload" className="lx-btn lx-btn-light">Upload report <span aria-hidden="true">»</span></Link>
        <MobileMenu />
      </div>
    </nav>
  );
}
