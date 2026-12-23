import {
  ClampToEdgeWrapping,
  ImageBitmapLoader,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  Texture,
} from 'three';
import { dataUrl } from '@/app/data.ts';
import { TAU } from '@/core/constants.ts';

export interface SurfaceMap {
  texture: Texture;
  width: number;
  /** Brings all maps to a similar mean brightness, so every body uses the full range of characters. */
  gain: number;
  /** Mean colour level before the gain, 0..1. */
  mean: number;
  /** Spreads pale maps such as the Moon's around their mean, so features survive a few steps. */
  contrast: number;
  /** Mean colour cast, as the difference from grey per unit of brightness. */
  tint: [number, number, number];
  /** Spreads faint colour differences, as published "enhanced colour" pictures do. */
  chroma: number;
}

/**
 * Unpacks pictures on the side. As usual elements of a page, they would hold up the first frame that
 * draws them. The options do what three.js asks the graphics card to do with those.
 */
const loader = new ImageBitmapLoader().setOptions({
  imageOrientation: 'flipY',
  premultiplyAlpha: 'none',
});

/** Loads a picture into a texture whose first row is at the bottom. */
export function loadPicture(url: string, done: (texture: Texture) => void, fail: () => void): void {
  loader.load(
    url,
    (image) => {
      const texture = new Texture(image);
      texture.flipY = false;
      texture.needsUpdate = true;
      done(texture);
    },
    undefined,
    fail,
  );
}

/**
 * How blurred a map should be on a sphere, so that a pixel of it is about as large as one on the screen.
 * @param radius of the sphere, in samples of the picture
 */
export const levelOf = ({ width }: SurfaceMap, radius: number): number =>
  Math.max(0, Math.log2(width / (TAU * radius)));

const cache = new Map<string, SurfaceMap | 'loading' | 'failed'>();

/** Returns the map once it has loaded. Starts loading on the first call; later calls are cheap. */
export function surfaceMap(file: string): SurfaceMap | null {
  const cached = cache.get(file);
  if (cached) return typeof cached === 'string' ? null : cached;
  cache.set(file, 'loading');
  loadPicture(
    dataUrl(`textures/${file}`),
    (texture) => {
      texture.wrapS = RepeatWrapping;
      texture.wrapT = ClampToEdgeWrapping;
      texture.minFilter = LinearMipmapLinearFilter;
      texture.magFilter = LinearFilter;
      const image = texture.image as ImageBitmap;
      cache.set(file, { texture, width: image.width, ...measure(image) });
    },
    () => {
      cache.set(file, 'failed');
      console.warn(`Could not load ${file}; using a plain surface`);
    },
  );
  return null;
}

function measure(image: ImageBitmap): Omit<SurfaceMap, 'texture' | 'width'> {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 32;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return { gain: 1, mean: 0.5, contrast: 1, tint: [0, 0, 0], chroma: 1 };
  // Shrunk so far, it would otherwise leave most pixels out.
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, 64, 32);
  const { data } = context.getImageData(0, 0, 64, 32);
  const count = data.length / 4;
  let sum = 0;
  let squares = 0;
  let grey = 0;
  const tint = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    const level = Math.max(data[i], data[i + 1], data[i + 2]) / 255;
    sum += level;
    squares += level * level;
    const average = (data[i] + data[i + 1] + data[i + 2]) / 765;
    grey += average;
    for (let c = 0; c < 3; c++) tint[c] += data[i + c] / 255 - average;
  }
  const mean = sum / count;
  const casts = tint.map((v) => v / Math.max(grey, 1e-6)) as [number, number, number];
  let spread = 0;
  for (let i = 0; i < data.length; i += 4) {
    const level = (data[i] + data[i + 1] + data[i + 2]) / 765;
    for (let c = 0; c < 3; c++) spread += (data[i + c] / 255 - level - casts[c] * level) ** 2;
  }
  const colourfulness = Math.sqrt(spread / count);
  const deviation = Math.sqrt(Math.max(0, squares / count - mean * mean));
  return {
    mean,
    gain: Math.min(2, Math.max(0.55, 0.54 / Math.max(mean, 0.01))),
    tint: casts,
    chroma: Math.min(2.6, Math.max(1.15, 0.075 / Math.max(colourfulness, 0.005))),
    contrast: Math.min(2.4, Math.max(1, 0.19 / Math.max(deviation, 0.01))),
  };
}
