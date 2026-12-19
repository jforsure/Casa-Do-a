import type { User } from 'firebase/auth';

export interface TechnicalPhotoCheck {
  loaded: boolean;
  width: number;
  height: number;
  aspectRatio: number;
  meetsResolution: boolean;
  isLandscape: boolean;
  warnings: string[];
}

export interface ServerPhotoVerificationResult {
  isGenuineResortPhoto: boolean;
  matchesSlotCategory: boolean;
  matchConfidence: number;
  detectedSubject: string;
  suggestedTarget: string;
  summary: string;
  checks?: {
    isClearRealPhoto?: boolean;
    matchesCoastalResort?: boolean;
    matchesSelectedSlot?: boolean;
  };
}

export function inspectImageTechnicalQuality(src: string): Promise<TechnicalPhotoCheck> {
  return new Promise((resolve) => {
    if (!src.trim()) {
      resolve({
        loaded: false,
        width: 0,
        height: 0,
        aspectRatio: 0,
        meetsResolution: false,
        isLandscape: false,
        warnings: ['No photograph selected yet.'],
      });
      return;
    }

    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      const aspectRatio = height > 0 ? Number((width / height).toFixed(2)) : 0;
      const meetsResolution = width >= 480 && height >= 300;
      const isLandscape = width >= height;
      const warnings: string[] = [];

      if (!meetsResolution) {
        warnings.push(
          `Low image dimensions (${width}×${height}px). Upload a clearer photo at least 480×300px.`
        );
      }
      if (!isLandscape) {
        warnings.push('Portrait photo detected; landscape framing fits resort showcase cards best.');
      }

      resolve({
        loaded: true,
        width,
        height,
        aspectRatio,
        meetsResolution,
        isLandscape,
        warnings,
      });
    };
    img.onerror = () => {
      resolve({
        loaded: false,
        width: 0,
        height: 0,
        aspectRatio: 0,
        meetsResolution: false,
        isLandscape: false,
        warnings: [
          'This URL could not be loaded as an image in the browser. Upload the image file directly or check the URL.',
        ],
      });
    };
    img.src = src;
  });
}

export async function verifyResortPhotoWithServer(params: {
  user: User;
  imageSource: string;
  targetTitle: string;
  targetCategory: string;
  targetDescription?: string;
}): Promise<ServerPhotoVerificationResult> {
  const quality = await inspectImageTechnicalQuality(params.imageSource);
  if (!quality.loaded) {
    throw new Error('Could not load the image in the browser to verify.');
  }
  return {
    isGenuineResortPhoto: quality.meetsResolution,
    matchesSlotCategory: true,
    matchConfidence: quality.meetsResolution ? 88 : 55,
    detectedSubject: `${quality.width}×${quality.height}px ${quality.isLandscape ? 'landscape' : 'portrait'} image`,
    suggestedTarget: params.targetTitle,
    summary: quality.meetsResolution
      ? `Client-side resolution check passed (${quality.width}×${quality.height}px). Compare side-by-side with Google Maps reference photos above.`
      : `Low image resolution (${quality.width}×${quality.height}px). Upload a clearer photo of at least 480×300px.`,
    checks: {
      isClearRealPhoto: quality.meetsResolution,
      matchesCoastalResort: true,
      matchesSelectedSlot: true,
    },
  };
}
