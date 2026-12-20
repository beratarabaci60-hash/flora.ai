export interface ProcessedImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
  width: number;
  height: number;
  sharpnessScore: number;
  isBlurry: boolean;
}

/**
 * Estimates image sharpness using the variance of the discrete Laplacian operator
 * on a downscaled grayscale canvas. Lower values indicate motion/focus blur.
 */
function estimateSharpness(canvas: HTMLCanvasElement): number {
  const sampleSize = 240;
  const scale = Math.min(1, sampleSize / Math.max(canvas.width, canvas.height));
  const w = Math.max(32, Math.round(canvas.width * scale));
  const h = Math.max(32, Math.round(canvas.height * scale));

  const temp = document.createElement('canvas');
  temp.width = w;
  temp.height = h;
  const ctx = temp.getContext('2d');
  if (!ctx) return 100;
  ctx.drawImage(canvas, 0, 0, w, h);

  const pixels = ctx.getImageData(0, 0, w, h).data;
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    gray[i] = 0.299 * pixels[o] + 0.587 * pixels[o + 1] + 0.114 * pixels[o + 2];
  }

  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const lap =
        gray[idx - w] + gray[idx + w] + gray[idx - 1] + gray[idx + 1] - 4 * gray[idx];
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }
  if (count === 0) return 100;
  const mean = sum / count;
  return Math.max(0, sumSq / count - mean * mean);
}

const BLUR_THRESHOLD = 48;

export async function processImageSource(
  source: HTMLVideoElement | HTMLImageElement | Blob,
  maxDimension = 1280,
  quality = 0.84
): Promise<ProcessedImage> {
  let width = 0;
  let height = 0;
  let drawable: CanvasImageSource;
  let objectUrl: string | null = null;

  try {
    if (source instanceof Blob) {
      objectUrl = URL.createObjectURL(source);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Fotoğraf okunamadı. Lütfen farklı bir görsel seçin.'));
        el.src = objectUrl!;
      });
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
      drawable = img;
    } else if (source instanceof HTMLVideoElement) {
      width = source.videoWidth;
      height = source.videoHeight;
      drawable = source;
    } else {
      width = source.naturalWidth || source.width;
      height = source.naturalHeight || source.height;
      drawable = source;
    }

    if (!width || !height) {
      throw new Error('Görüntü boyutları geçersiz.');
    }

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetW = Math.round(width * scale);
    const targetH = Math.round(height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Görsel işleme katmanı başlatılamadı.');

    ctx.drawImage(drawable, 0, 0, targetW, targetH);
    const sharpnessScore = Math.round(estimateSharpness(canvas));
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const base64 = dataUrl.split(',')[1] || '';

    return {
      dataUrl,
      base64,
      mimeType: 'image/jpeg',
      width: targetW,
      height: targetH,
      sharpnessScore,
      isBlurry: sharpnessScore < BLUR_THRESHOLD,
    };
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

export function formatTurkishDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatShortTurkishDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}
