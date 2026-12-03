'use client';

import { SERVICE_CATEGORIES, SERVICE_CATEGORY_IDS } from '@lumora/shared';
import Link from 'next/link';
import { serviceImage } from './EventServices';

const CARD = 170;
const n = SERVICE_CATEGORY_IDS.length;
/** Distance from the ring's centre to each card, so the cards just touch. */
const RADIUS = Math.round(CARD / (2 * Math.tan(Math.PI / n))) + 16;

/** Event services on a slowly turning 3D ring; it stops while you hover, and lies flat for reduced motion. */
export function ServiceRing() {
  return (
    <div className="ring-stage" style={{ ['--ring-r' as string]: `${RADIUS}px`, ['--ring-w' as string]: `${CARD}px` }}>
      <div className="ring">
        {SERVICE_CATEGORY_IDS.map((c, i) => (
          <Link key={c} href={`/services/?category=${c}`} className="ring-card" style={{ ['--i' as string]: i, ['--n' as string]: n }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={serviceImage(c)} alt="" loading="lazy" />
            <span>{SERVICE_CATEGORIES[c].name}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
