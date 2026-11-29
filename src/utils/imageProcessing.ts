export interface ProcessedPhoto {
  photoFull: string;
  thumbBlurred: string;
  base64Data: string;
  mimeType: 'image/jpeg';
}

const MAX_DIMENSION = 800;
const THUMB_WIDTH = 160;
const PIXELATE_WIDTH = 16;

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read that image file. Please try another photo.'));
    };
    img.src = objectUrl;
  });
}

export async function processImageBlob(blob: Blob): Promise<ProcessedPhoto> {
  const img = await loadImageFromBlob(blob);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  if (!srcWidth || !srcHeight) {
    throw new Error('The selected image appears to be empty.');
  }

  // 1. Resize to max 800px JPEG for photoFull
  const scale = Math.min(1, MAX_DIMENSION / Math.max(srcWidth, srcHeight));
  const fullWidth = Math.max(1, Math.round(srcWidth * scale));
  const fullHeight = Math.max(1, Math.round(srcHeight * scale));

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = fullWidth;
  fullCanvas.height = fullHeight;
  const fullCtx = fullCanvas.getContext('2d');
  if (!fullCtx) {
    throw new Error('Your browser could not initialize image processing.');
  }
  fullCtx.fillStyle = '#FFFFFF';
  fullCtx.fillRect(0, 0, fullWidth, fullHeight);
  fullCtx.drawImage(img, 0, 0, fullWidth, fullHeight);

  const photoFull = fullCanvas.toDataURL('image/jpeg', 0.82);
  const base64Data = photoFull.split(',')[1] ?? '';

  // 2. Create a tiny, heavily blurred privacy thumbnail (double-pass downsample + blur so
  //    fine text/IDs are completely unreadable across every browser including Safari)
  const aspect = srcHeight / srcWidth;
  const tinyWidth = PIXELATE_WIDTH;
  const tinyHeight = Math.max(12, Math.round(tinyWidth * aspect));

  const tinyCanvas = document.createElement('canvas');
  tinyCanvas.width = tinyWidth;
  tinyCanvas.height = tinyHeight;
  const tinyCtx = tinyCanvas.getContext('2d');
  if (tinyCtx) {
    tinyCtx.imageSmoothingEnabled = true;
    tinyCtx.drawImage(fullCanvas, 0, 0, tinyWidth, tinyHeight);
  }

  const thumbWidth = THUMB_WIDTH;
  const thumbHeight = Math.max(96, Math.round(thumbWidth * aspect));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = thumbWidth;
  thumbCanvas.height = thumbHeight;
  const thumbCtx = thumbCanvas.getContext('2d');
  if (!thumbCtx) {
    throw new Error('Your browser could not generate a blurred preview.');
  }

  thumbCtx.fillStyle = '#E2E8F0';
  thumbCtx.fillRect(0, 0, thumbWidth, thumbHeight);
  if ('filter' in thumbCtx) {
    thumbCtx.filter = 'blur(14px)';
  }
  // Draw slightly oversized to avoid transparent blurred edges
  thumbCtx.drawImage(
    tinyCanvas,
    -16,
    -16,
    thumbWidth + 32,
    thumbHeight + 32
  );
  if ('filter' in thumbCtx) {
    thumbCtx.filter = 'none';
  }

  const thumbBlurred = thumbCanvas.toDataURL('image/jpeg', 0.65);

  return {
    photoFull,
    thumbBlurred,
    base64Data,
    mimeType: 'image/jpeg',
  };
}

export async function fetchSampleImageAsBlob(samplePath: string): Promise<Blob> {
  const response = await fetch(samplePath, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`Could not load sample photo (${samplePath}).`);
  }
  const blob = await response.blob();
  if (!blob.type.startsWith('image/')) {
    throw new Error(`Sample file at ${samplePath} is not a valid image.`);
  }
  return blob;
}
