import { describe, expect, it } from 'vitest';
import { addGalleryItemSchema, formatBytes, galleryLink, updateGallerySchema } from './gallery';

describe('gallery rules', () => {
  it('accepts photos up to 100 MB and videos up to 5 GB only', () => {
    const item = (contentType: string, bytes: number) => addGalleryItemSchema.safeParse({ setId: 'a', filename: 'x', contentType, bytes }).success;
    expect(item('image/jpeg', 100 * 1024 ** 2)).toBe(true);
    expect(item('image/jpeg', 100 * 1024 ** 2 + 1)).toBe(false);
    expect(item('video/quicktime', 5 * 1024 ** 3)).toBe(true);
    expect(item('application/pdf', 10)).toBe(false);
  });

  it('checks access codes and set ids', () => {
    expect(updateGallerySchema.safeParse({ accessCode: 'KEW2026' }).success).toBe(true);
    expect(updateGallerySchema.safeParse({ accessCode: '' }).success).toBe(true);
    expect(updateGallerySchema.safeParse({ accessCode: 'no spaces' }).success).toBe(false);
    expect(updateGallerySchema.safeParse({ sets: [{ id: 'a', name: 'A' }, { id: 'a', name: 'B' }] }).success).toBe(false);
  });

  it('formats sizes and links', () => {
    expect(formatBytes(0)).toBe('0 KB');
    expect(formatBytes(1536 * 1024)).toBe('1.5 MB');
    expect(formatBytes(50 * 1024 ** 3)).toBe('50 GB');
    expect(galleryLink('https://lumora.example/', 'abc')).toBe('https://lumora.example/g/abc');
  });
});
