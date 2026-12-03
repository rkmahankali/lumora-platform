import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { GalleryFiles, ZipEntry } from './galleries';

const HOUR = 3600 * 1000;

/** Gallery files in a private S3 bucket; zips are built by a separate Lambda. */
export class S3GalleryFiles implements GalleryFiles {
  private s3 = new S3Client({});
  private lambda = new LambdaClient({});

  constructor(
    private bucket: string,
    private zipFunction: string,
  ) {}

  uploadUrl(key: string, contentType: string, bytes?: number) {
    const cmd = new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType, ...(bytes ? { ContentLength: bytes } : {}) });
    return getSignedUrl(this.s3, cmd, { expiresIn: 6 * 3600 });
  }

  viewUrl(key: string, downloadAs?: string) {
    const cmd = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ...(downloadAs ? { ResponseContentDisposition: `attachment; filename="${downloadAs}"` } : {}),
    });
    // Signed as of the start of the hour, so the same photo keeps the same link (and stays in
    // the browser's cache) for an hour; each link lasts at least another hour after that.
    const signingDate = new Date(Math.floor(Date.now() / HOUR) * HOUR);
    return getSignedUrl(this.s3, cmd, { expiresIn: 3 * 3600, signingDate });
  }

  async size(key: string) {
    try {
      const head = await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return head.ContentLength ?? 0;
    } catch (e) {
      if ((e as { name?: string }).name === 'NotFound' || (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
      throw e;
    }
  }

  async removePrefix(prefix: string) {
    let token: string | undefined;
    do {
      const page = await this.s3.send(new ListObjectsV2Command({ Bucket: this.bucket, Prefix: prefix, ContinuationToken: token }));
      const objects = (page.Contents ?? []).map((o) => ({ Key: o.Key! }));
      if (objects.length) await this.s3.send(new DeleteObjectsCommand({ Bucket: this.bucket, Delete: { Objects: objects, Quiet: true } }));
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
  }

  async startZip(key: string, entries: ZipEntry[], filename: string) {
    // The list can be long, so it goes in the bucket and the zip Lambda gets only its key.
    const manifest = `${key}.json`;
    await this.s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: manifest, ContentType: 'application/json', Body: JSON.stringify({ key, entries, filename }) }));
    await this.lambda.send(new InvokeCommand({ FunctionName: this.zipFunction, InvocationType: 'Event', Payload: JSON.stringify({ manifest }) }));
  }
}
