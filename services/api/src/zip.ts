import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { PassThrough, type Readable } from 'node:stream';
import type { ZipEntry } from './galleries';
import { buildZip } from './zip-build';

const s3 = new S3Client({});
const bucket = process.env.GALLERY_BUCKET!;

/** Builds a gallery or set zip from the manifest the API wrote, streaming from S3 to S3. */
export async function handler(event: { manifest: string }) {
  const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: event.manifest }));
  const { key, entries, filename } = JSON.parse(await res.Body!.transformToString()) as { key: string; entries: ZipEntry[]; filename: string };
  // S3 only shows the object once the upload completes, so the API can poll for `key`.
  const body = new PassThrough();
  const upload = new Upload({
    client: s3,
    params: { Bucket: bucket, Key: key, Body: body, ContentType: 'application/zip', ContentDisposition: `attachment; filename="${filename}"` },
    partSize: 16 * 1024 * 1024,
    queueSize: 4,
  });
  const uploaded = upload.done();
  await buildZip(entries, async (k) => (await s3.send(new GetObjectCommand({ Bucket: bucket, Key: k }))).Body as Readable, body);
  await uploaded;
  return { key };
}
