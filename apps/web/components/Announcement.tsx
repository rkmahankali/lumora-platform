'use client';

import Link from 'next/link';
import { useRuntime } from '@/lib/runtime';

/** Admin-controlled strip above the header (Admin → Content → Announcement bar). */
export function Announcement() {
  const { content } = useRuntime();
  const a = content.announcement;
  if (!a.enabled || !a.text) return null;
  return (
    <div className="announce">
      <span>{a.text}</span>
      {a.linkLabel && a.href && <Link href={a.href}>{a.linkLabel} →</Link>}
    </div>
  );
}
