import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Hemolens blood report analyzer', description: 'A synthetic blood report demo.' };
export default function RootLayout({children}:{children: React.ReactNode}) {
  // Browser extensions may add attributes to body before React hydrates.
  return <html lang="en"><body suppressHydrationWarning>{children}</body></html>;
}
