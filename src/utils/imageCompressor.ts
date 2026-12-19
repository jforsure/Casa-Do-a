/**
 * Resizes and compresses a user-uploaded photo file to a compact WebP/JPEG Data URL
 * guaranteed to fit well within Firestore's 1MB document limit (max ~240KB).
 */
export async function compressImageToDataUrl(
  file: File,
  maxWidth = 1280,
  maxChars = 320000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const bitmapUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not decode selected image.'));
      image.src = bitmapUrl;
    });

    let targetWidth = img.naturalWidth;
    let targetHeight = img.naturalHeight;
    if (targetWidth > maxWidth) {
      const ratio = maxWidth / targetWidth;
      targetWidth = maxWidth;
      targetHeight = Math.round(targetHeight * ratio);
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas image processing is unavailable in this browser.');
    }

    const attemptEncode = (w: number, h: number, quality: number, mime: string): string => {
      canvas.width = w;
      canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL(mime, quality);
    };

    const qualities = [0.82, 0.72, 0.6, 0.48];
    for (const q of qualities) {
      const webp = attemptEncode(targetWidth, targetHeight, q, 'image/webp');
      if (webp.length <= maxChars) return webp;
      const jpeg = attemptEncode(targetWidth, targetHeight, q, 'image/jpeg');
      if (jpeg.length <= maxChars) return jpeg;
    }

    // Final downscale fallback for very large photos
    const smallerW = Math.round(targetWidth * 0.7);
    const smallerH = Math.round(targetHeight * 0.7);
    const fallback = attemptEncode(smallerW, smallerH, 0.6, 'image/jpeg');
    if (fallback.length > maxChars) {
      throw new Error('Image remains too large after compression. Please use a smaller photo or paste an image URL.');
    }
    return fallback;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
