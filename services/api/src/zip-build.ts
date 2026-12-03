import { ZipArchive } from 'archiver';
import type { Readable, Writable } from 'node:stream';
import type { ZipEntry } from './galleries';

/**
 * Streams `entries` into a zip written to `out`. Photos and videos are already compressed,
 * so files are stored as they are: faster, and the zip is no bigger.
 */
export async function buildZip(entries: ZipEntry[], open: (key: string) => Promise<Readable>, out: Writable) {
  const zip = new ZipArchive({ store: true });
  const done = new Promise<void>((resolve, reject) => {
    out.on('finish', resolve).on('close', resolve).on('error', reject);
    zip.on('error', reject);
  });
  zip.pipe(out);
  for (const e of entries) {
    zip.append(await open(e.key), { name: e.name });
    // Wait for each file to be written before opening the next, so only one S3 stream is open at a time.
    await new Promise<void>((resolve, reject) => {
      zip.once('entry', () => resolve());
      zip.once('error', reject);
    });
  }
  await zip.finalize();
  await done;
}
