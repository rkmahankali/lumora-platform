import { S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import type { MediaStore } from './app';

/** Presigned POST uploads: S3 itself enforces the content type and size limit. */
export class S3MediaStore implements MediaStore {
  private s3 = new S3Client({});

  constructor(
    private bucket: string,
    private publicBaseUrl: string,
  ) {}

  async createUpload(key: string, contentType: string, maxBytes: number) {
    const { url, fields } = await createPresignedPost(this.s3, {
      Bucket: this.bucket,
      Key: key,
      Fields: { 'Content-Type': contentType },
      Conditions: [
        ['content-length-range', 1, maxBytes],
        ['eq', '$Content-Type', contentType],
      ],
      Expires: 300,
    });
    return { url, fields, publicUrl: `${this.publicBaseUrl.replace(/\/$/, '')}/${key}` };
  }
}
