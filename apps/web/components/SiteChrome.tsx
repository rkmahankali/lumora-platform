'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/** Marketplace header and footer, left off client gallery pages, which belong to the creator. */
export function SiteChrome({ children }: { children: ReactNode }) {
  const path = usePathname();
  return path === '/g' || path.startsWith('/g/') ? null : <>{children}</>;
}
