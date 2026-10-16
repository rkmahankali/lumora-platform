import type { Metadata, Viewport } from 'next';
import { Header } from '@/components/Header';
import { RuntimeProvider } from '@/lib/runtime';
import './globals.css';

export const metadata: Metadata = {
  title: 'Lumora — Your moments of glory, captured by the best',
  description: 'Book vetted photographers and videographers near you — one creator or a whole crew.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body>
        <RuntimeProvider>
          <Header />
          {children}
        </RuntimeProvider>
      </body>
    </html>
  );
}
