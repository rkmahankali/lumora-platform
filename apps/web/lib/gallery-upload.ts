import { galleryKindOf, GALLERY_THUMB_EDGE, GALLERY_WEB_EDGE, type GalleryItemView, type LumoraApi } from '@lumora/shared';

export interface UploadProgress {
  /** Bytes sent so far across every file in the batch. */
  sent: number;
  total: number;
  done: number;
  failed: { name: string; error: string }[];
  current: string[];
}

interface Previews {
  web: Blob;
  thumb: Blob;
  width?: number;
  height?: number;
}

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make a preview'))), 'image/jpeg', quality));

/** Draws `source` scaled so its longest edge is at most `edge`. */
function scaled(source: CanvasImageSource, w: number, h: number, edge: number) {
  const k = Math.min(1, edge / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function photoPreviews(file: File): Promise<Previews> {
  // Respect the camera's EXIF rotation so portrait shots don't come out sideways.
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const web = await toJpeg(scaled(bmp, bmp.width, bmp.height, GALLERY_WEB_EDGE), 0.86);
    const thumb = await toJpeg(scaled(bmp, bmp.width, bmp.height, GALLERY_THUMB_EDGE), 0.8);
    return { web, thumb, width: bmp.width, height: bmp.height };
  } finally {
    bmp.close();
  }
}

/** A poster frame from about a second into the video, or a plain card when the browser can't decode it. */
async function videoPreviews(file: File): Promise<Previews> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error('Unsupported video'));
      setTimeout(() => reject(new Error('Timed out')), 15_000);
    });
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
      video.currentTime = Math.min(1, (video.duration || 2) / 2);
      setTimeout(resolve, 5000);
    });
    const { videoWidth: w, videoHeight: h } = video;
    if (!w || !h) throw new Error('No frame');
    return {
      web: await toJpeg(scaled(video, w, h, GALLERY_WEB_EDGE), 0.84),
      thumb: await toJpeg(scaled(video, w, h, GALLERY_THUMB_EDGE), 0.8),
      width: w,
      height: h,
    };
  } catch {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#15110d';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#e9b84a';
    ctx.beginPath();
    ctx.moveTo(590, 300);
    ctx.lineTo(700, 360);
    ctx.lineTo(590, 420);
    ctx.fill();
    ctx.fillStyle = '#fbf8f3';
    ctx.font = '28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(file.name.slice(0, 60), 640, 500);
    const blob = await toJpeg(canvas, 0.8);
    return { web: blob, thumb: blob };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** PUTs a file to a signed link, reporting bytes sent. */
function put(url: string, body: Blob, contentType: string, onBytes: (sent: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.upload.onprogress = (e) => onBytes(e.loaded);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error('Network error while uploading'));
    xhr.send(body);
  });
}

/** Browsers sometimes leave the type blank (e.g. .mov on Windows); fill it from the extension. */
function typeOf(file: File) {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase();
  return ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' } as Record<string, string>)[ext ?? ''] ?? '';
}

/**
 * Uploads files into a gallery set, three at a time. Each file goes straight to storage with
 * its web-size image and thumbnail; then the API checks it arrived and marks it ready.
 */
export async function uploadToGallery(
  api: LumoraApi,
  galleryId: string,
  setId: string,
  files: File[],
  onProgress: (p: UploadProgress) => void,
  onItem: (item: GalleryItemView) => void,
) {
  const p: UploadProgress = { sent: 0, total: files.reduce((s, f) => s + f.size, 0), done: 0, failed: [], current: [] };
  const sentPer = new Map<File, number>();
  const report = () => onProgress({ ...p, sent: [...sentPer.values()].reduce((a, b) => a + b, 0), current: [...p.current], failed: [...p.failed] });
  const queue = [...files];

  async function one(file: File) {
    p.current.push(file.name);
    report();
    try {
      const contentType = typeOf(file);
      const kind = galleryKindOf(contentType);
      if (!kind) throw new Error('Only JPEG, PNG, WebP photos and MP4, MOV, WebM videos');
      const previews = kind === 'photo' ? await photoPreviews(file) : await videoPreviews(file);
      const { item, upload } = await api.startGalleryUpload(galleryId, {
        setId,
        filename: file.name,
        contentType,
        bytes: file.size,
        ...(previews.width ? { width: previews.width, height: previews.height } : {}),
      });
      await Promise.all([
        put(upload.web, previews.web, 'image/jpeg', () => undefined),
        put(upload.thumb, previews.thumb, 'image/jpeg', () => undefined),
      ]);
      await put(upload.original, file, contentType, (sent) => {
        sentPer.set(file, sent);
        report();
      });
      sentPer.set(file, file.size);
      onItem((await api.completeGalleryUpload(galleryId, item.id)).item);
    } catch (e) {
      sentPer.set(file, file.size);
      p.failed.push({ name: file.name, error: (e as Error).message });
    } finally {
      p.done++;
      p.current = p.current.filter((n) => n !== file.name);
      report();
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(3, files.length) }, async () => {
      for (let f = queue.shift(); f; f = queue.shift()) await one(f);
    }),
  );
  return p;
}
