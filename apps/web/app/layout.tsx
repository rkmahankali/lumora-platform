import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono, Instrument_Serif } from 'next/font/google';
import { Announcement } from '@/components/Announcement';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { SiteChrome } from '@/components/SiteChrome';
import { RuntimeProvider } from '@/lib/runtime';
import './globals.css';

const sans = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono', display: 'swap' });
const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-serif', display: 'swap' });

export const metadata: Metadata = {
  title: 'Lumora — Book photographers and videographers near you',
  description: 'Vetted photographers, videographers and drone pilots with upfront prices. Book one creator or a crew of five and track them to your door.',
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#15110D',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${sans.variable} ${mono.variable} ${serif.variable}`}>
      <body>
        <RuntimeProvider>
          <SiteChrome>
            <Announcement />
            <Header />
          </SiteChrome>
          {children}
          <SiteChrome>
            <Footer />
          </SiteChrome>
        </RuntimeProvider>
      </body>
    </html>
  );
}
