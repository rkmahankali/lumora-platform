import { Readable, Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { buildZip } from './zip-build';

describe('buildZip', () => {
  it('writes every file into one zip, one at a time', async () => {
    const chunks: Buffer[] = [];
    const out = new Writable({ write: (c, _e, cb) => (chunks.push(c), cb()) });
    let open = 0;
    let maxOpen = 0;
    await buildZip(
      [{ key: 'a', name: 'Highlights/a.jpg' }, { key: 'b', name: 'Party/b.jpg' }],
      async (key) => {
        maxOpen = Math.max(maxOpen, ++open);
        const r = Readable.from([Buffer.from(`file ${key}`)]);
        r.on('end', () => open--);
        return r;
      },
      out,
    );
    const zip = Buffer.concat(chunks);
    expect(zip.subarray(0, 2).toString()).toBe('PK');
    expect(zip.includes('Highlights/a.jpg')).toBe(true);
    expect(zip.includes('Party/b.jpg')).toBe(true);
    expect(zip.includes('file b')).toBe(true);
    expect(maxOpen).toBe(1);
  });
});
