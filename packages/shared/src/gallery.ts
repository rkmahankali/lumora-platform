import { z } from 'zod';

/**
 * Client galleries: every creator gets space to deliver photos and videos to their clients
 * through one live link, whether the shoot was booked on Lumora or not.
 */

export const GALLERY_QUOTA_BYTES = 50 * 1024 ** 3;
export const GALLERY_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const GALLERY_VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'] as const;
export const GALLERY_PHOTO_MAX_BYTES = 100 * 1024 ** 2;
/** The most a single browser upload to S3 can carry. */
export const GALLERY_VIDEO_MAX_BYTES = 5 * 1024 ** 3;
/** Web-size image and thumbnail the browser makes before uploading. */
export const GALLERY_PREVIEW_MAX_BYTES = 8 * 1024 ** 2;
export const GALLERY_WEB_EDGE = 2048;
export const GALLERY_THUMB_EDGE = 640;

export type GalleryItemKind = 'photo' | 'video';

export function galleryKindOf(contentType: string): GalleryItemKind | null {
  if ((GALLERY_PHOTO_TYPES as readonly string[]).includes(contentType)) return 'photo';
  if ((GALLERY_VIDEO_TYPES as readonly string[]).includes(contentType)) return 'video';
  return null;
}

export interface GallerySet {
  id: string;
  name: string;
}

export interface Gallery {
  id: string;
  creatorId: string;
  title: string;
  clientName: string;
  clientEmail?: string;
  /** YYYY-MM-DD */
  eventDate?: string;
  /** Set when the gallery delivers a Lumora booking; the client then sees it in their bookings. */
  bookingId?: string;
  /** Secret part of the share link. */
  token: string;
  /** Optional code guests must enter before the gallery opens. */
  accessCode?: string;
  /** YYYY-MM-DD; the link stops working after this day. */
  expiresAt?: string;
  published: boolean;
  allowDownloads: boolean;
  sets: GallerySet[];
  coverItemId?: string;
  itemCount: number;
  bytes: number;
  views: number;
  downloads: number;
  createdAt: string;
  updatedAt: string;
}

export interface GalleryItem {
  galleryId: string;
  id: string;
  setId: string;
  kind: GalleryItemKind;
  filename: string;
  contentType: string;
  bytes: number;
  width?: number;
  height?: number;
  status: 'uploading' | 'ready';
  createdAt: string;
}

/** An item with short-lived links to its thumbnail, web-size image and (for video) the file to play. */
export interface GalleryItemView extends GalleryItem {
  thumbUrl: string;
  webUrl: string;
  videoUrl?: string;
}

export interface GalleryVisitorFavourites {
  visitorId: string;
  name: string;
  email: string;
  itemIds: string[];
  updatedAt: string;
}

/** What a client sees at the share link. */
export interface PublicGallery {
  title: string;
  clientName: string;
  eventDate?: string;
  creator: { id: string; name: string };
  sets: GallerySet[];
  cover?: GalleryItemView;
  items: GalleryItemView[];
  allowDownloads: boolean;
  expiresAt?: string;
}

export interface GalleryStorage {
  usedBytes: number;
  quotaBytes: number;
}

const date = z.iso.date();
const name = (max: number) => z.string().trim().min(1).max(max);

export const createGallerySchema = z.object({
  title: name(80),
  clientName: name(80),
  clientEmail: z.email().or(z.literal('')).optional(),
  eventDate: date.or(z.literal('')).optional(),
  bookingId: z.string().max(40).optional(),
});
export type CreateGalleryInput = z.input<typeof createGallerySchema>;

export const updateGallerySchema = z.object({
  title: name(80).optional(),
  clientName: name(80).optional(),
  clientEmail: z.email().or(z.literal('')).optional(),
  eventDate: date.or(z.literal('')).optional(),
  accessCode: z.string().trim().regex(/^[A-Za-z0-9]{4,20}$/, 'Use 4 to 20 letters or numbers').or(z.literal('')).optional(),
  expiresAt: date.or(z.literal('')).optional(),
  published: z.boolean().optional(),
  allowDownloads: z.boolean().optional(),
  coverItemId: z.string().max(40).optional(),
  sets: z
    .array(z.object({ id: z.string().regex(/^[a-z0-9]{1,12}$/), name: name(40) }))
    .min(1)
    .max(20)
    .refine((s) => new Set(s.map((x) => x.id)).size === s.length, 'Each set needs its own id')
    .optional(),
});
export type UpdateGalleryInput = z.input<typeof updateGallerySchema>;

export const addGalleryItemSchema = z
  .object({
    setId: z.string().min(1).max(12),
    filename: z.string().trim().min(1).max(200),
    contentType: z.string().max(60),
    bytes: z.number().int().min(1),
    width: z.number().int().min(1).max(100_000).optional(),
    height: z.number().int().min(1).max(100_000).optional(),
  })
  .superRefine((v, ctx) => {
    const kind = galleryKindOf(v.contentType);
    if (!kind) ctx.addIssue({ code: 'custom', message: 'Upload JPEG, PNG or WebP photos, or MP4, MOV or WebM videos', path: ['contentType'] });
    else if (v.bytes > (kind === 'photo' ? GALLERY_PHOTO_MAX_BYTES : GALLERY_VIDEO_MAX_BYTES))
      ctx.addIssue({ code: 'custom', message: kind === 'photo' ? 'Photos must be under 100 MB' : 'Videos must be under 5 GB', path: ['bytes'] });
  });
export type AddGalleryItemInput = z.input<typeof addGalleryItemSchema>;

export const moveGalleryItemSchema = z.object({ setId: z.string().min(1).max(12) });

export const galleryFavouriteSchema = z.object({
  name: name(80),
  email: z.email(),
  itemId: z.string().min(1).max(40),
  on: z.boolean(),
});

export const galleryZipSchema = z.object({ setId: z.string().max(12).optional() });

/** The live share link for a gallery on the website. */
export const galleryLink = (webUrl: string, token: string) => `${webUrl.replace(/\/$/, '')}/g/${token}`;

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 ** 2) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  const gb = bytes / 1024 ** 3;
  return `${Number.isInteger(gb) ? gb : gb.toFixed(1)} GB`;
}
