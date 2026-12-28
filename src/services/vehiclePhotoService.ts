import type { CarArchetype, PaintFinish } from '../game/types';

export interface VehiclePhotoDetection {
  vehicleName: string;
  archetype: CarArchetype;
  hasBooster?: boolean;
  modPrompt: string;
  paintColor: string;
  finish: PaintFinish;
  rimColor: string;
  caliperColor: string;
  hasSpoiler: boolean;
  widebody: boolean;
  carbonHood: boolean;
  racingStripes: boolean;
  underglowColor: string | null;
  confidenceNote: string;
}

const MAX_UPLOAD_DIM = 640;
const JPEG_QUALITY = 0.78;
const ALLOWED_INPUT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/avif',
]);

async function compressImageToJpeg(file: Blob): Promise<{
  imageBase64: string;
  mimeType: 'image/jpeg';
  previewDataUrl: string;
}> {
  if (file.type && !ALLOWED_INPUT_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that image. Try another photo.'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('Image dimensions could not be read.');
    }

    const scale = Math.min(1, MAX_UPLOAD_DIM / Math.max(srcW, srcH));
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas unavailable.');
    }
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, dstW, dstH);
    ctx.drawImage(img, 0, 0, dstW, dstH);

    const previewDataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    const commaIdx = previewDataUrl.indexOf(',');
    const imageBase64 = commaIdx >= 0 ? previewDataUrl.slice(commaIdx + 1) : '';
    if (!imageBase64) {
      throw new Error('Could not encode image for upload.');
    }
    return { imageBase64, mimeType: 'image/jpeg', previewDataUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function identifyVehicleFromPhoto(
  file: Blob,
): Promise<{ detection: VehiclePhotoDetection; previewDataUrl: string }> {
  const { imageBase64, mimeType, previewDataUrl } = await compressImageToJpeg(file);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20_000);
  let response: Response;
  try {
    response = await fetch('/api/identify-vehicle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64, mimeType }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Photo scan timed out. Please try again.');
    }
    throw new Error('Could not reach the server to scan this photo.');
  } finally {
    window.clearTimeout(timer);
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new Error('Server returned an unexpected response.');
  }

  if (!response.ok) {
    const errMsg =
      typeof payload.error === 'string' && payload.error.trim()
        ? payload.error.trim()
        : 'Could not identify the vehicle from this photo.';
    throw new Error(errMsg);
  }

  return {
    detection: payload.detection as VehiclePhotoDetection,
    previewDataUrl,
  };
}
