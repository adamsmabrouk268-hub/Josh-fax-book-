export interface CompressedImageResult {
  dataUrl: string;
  base64: string;
  mimeType: string;
}

export async function compressImageFile(
  file: File,
  maxWidth = 1280,
  maxCharLength = 300000
): Promise<CompressedImageResult> {
  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const [, base64 = ''] = rawDataUrl.split(',');
    return {
      dataUrl: rawDataUrl,
      base64,
      mimeType: file.type || 'image/jpeg',
    };
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let quality = 0.84;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > maxCharLength && quality > 0.35) {
    quality -= 0.12;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  // If still large, downscale dimensions further
  if (dataUrl.length > maxCharLength) {
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.round(targetWidth * 0.7);
    smallCanvas.height = Math.round(targetHeight * 0.7);
    const smallCtx = smallCanvas.getContext('2d');
    if (smallCtx) {
      smallCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
      dataUrl = smallCanvas.toDataURL('image/jpeg', 0.72);
    }
  }

  const [, base64 = ''] = dataUrl.split(',');
  return {
    dataUrl,
    base64,
    mimeType: 'image/jpeg',
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    img.src = src;
  });
}
