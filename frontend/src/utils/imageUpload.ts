export interface PreparedImagePayload {
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  thumbnailDataUrl: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected photo.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unsupported image format in browser.'));
    img.src = src;
  });
}

function renderResizedJpeg(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number
): string {
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image processor is not available.');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Compresses an uploaded monitor photo into a crisp JPEG (max 1400px) plus
 * a lightweight 320px thumbnail for fast mobile & desktop syncing with MongoDB Atlas.
 */
export async function prepareMonitorPhoto(file: File): Promise<PreparedImagePayload> {
  const rawDataUrl = await readFileAsDataUrl(file);
  try {
    const img = await loadImageElement(rawDataUrl);
    const dataUrl = renderResizedJpeg(img, 1400, 0.8);
    const thumbnailDataUrl = renderResizedJpeg(img, 320, 0.7);
    const sizeBytes = Math.round((dataUrl.length * 3) / 4);
    return {
      mimeType: 'image/jpeg',
      sizeBytes,
      dataUrl,
      thumbnailDataUrl,
    };
  } catch {
    if (file.size > 4 * 1024 * 1024) {
      throw new Error(
        'Could not compress this image format (max 4 MB raw). Please upload JPG or PNG.'
      );
    }
    const fallbackMime = file.type && file.type.startsWith('image/') ? file.type : 'image/jpeg';
    const normalized = rawDataUrl.startsWith('data:image/')
      ? rawDataUrl
      : rawDataUrl.replace(/^data:[^;]*;/, `data:${fallbackMime};`);
    return {
      mimeType: fallbackMime,
      sizeBytes: file.size,
      dataUrl: normalized,
      thumbnailDataUrl: normalized,
    };
  }
}
