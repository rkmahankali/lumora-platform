import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';
import { handle } from 'hono/aws-lambda';
import { createApp } from './app';
import { groupsFromClaim } from './claims';
import { DynamoRepo } from './dynamo-repo';
import { S3GalleryFiles } from './s3-gallery';
import { S3MediaStore } from './s3-media';

const app = createApp({
  repo: new DynamoRepo(process.env.TABLE_NAME!),
  galleryFiles: process.env.GALLERY_BUCKET ? new S3GalleryFiles(process.env.GALLERY_BUCKET, process.env.ZIP_FUNCTION!) : undefined,
  media: process.env.MEDIA_BUCKET ? new S3MediaStore(process.env.MEDIA_BUCKET, process.env.MEDIA_BASE_URL!) : undefined,
  // API Gateway's JWT authorizer has already verified the Cognito ID token on protected routes.
  authenticate: (c) => {
    const event = (c.env as { event?: Partial<APIGatewayProxyEventV2WithJWTAuthorizer> }).event;
    const claims = event?.requestContext?.authorizer?.jwt?.claims;
    if (!claims?.sub) return null;
    return {
      id: String(claims.sub),
      email: String(claims.email ?? ''),
      name: String(claims.name ?? claims.email ?? ''),
      groups: groupsFromClaim(claims['cognito:groups']),
    };
  },
});

export const handler = handle(app);
