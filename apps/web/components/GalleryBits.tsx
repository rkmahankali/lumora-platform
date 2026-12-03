'use client';

import { formatBytes } from '@lumora/shared';

/** How much of the creator's gallery storage is used. */
export function StorageMeter({ used, quota }: { used: number; quota: number }) {
  const pct = Math.min(100, (used / quota) * 100);
  return (
    <div className="gm-meter" title={`${formatBytes(used)} of ${formatBytes(quota)} used`}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="faint">Gallery storage</span>
        <strong style={{ fontSize: 14 }}>{formatBytes(used)} <span className="faint">of {formatBytes(quota)}</span></strong>
      </div>
      <div className="gm-bar"><b style={{ width: `${Math.max(pct, used ? 1 : 0)}%` }} className={pct > 90 ? 'full' : ''} /></div>
    </div>
  );
}

