import {
  ClampToEdgeWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  type Texture,
  TextureLoader,
} from 'three';
import { dataUrl } from '@/app/data.ts';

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

const loader = new TextureLoader();
const cache = new Map<string, SurfaceMap | 'loading' | 'failed'>();

/** Returns the map once it has loaded. Starts loading on the first call; later calls are cheap. */
export function surfaceMap(file: string): SurfaceMap | null {
  const cached = cache.get(file);
  if (cached) return typeof cached === 'string' ? null : cached;
  cache.set(file, 'loading');
  loader.load(
    dataUrl(`textures/${file}`),
    (texture) => {
      texture.wrapS = RepeatWrapping;
      texture.wrapT = ClampToEdgeWrapping;
      texture.minFilter = LinearMipmapLinearFilter;
      texture.magFilter = LinearFilter;
      const image = texture.image as HTMLImageElement;
      cache.set(file, { texture, width: image.width, ...measure(image) });
    },
    undefined,
    () => {
      cache.set(file, 'failed');
      console.warn(`Could not load ${file}; using a plain surface`);
    },
  );
  return null;
}

function measure(image: HTMLImageElement): Omit<SurfaceMap, 'texture' | 'width'> {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 32;
  const context = canvas.getContext('2d');
  if (!context) return { gain: 1, mean: 0.5, contrast: 1, tint: [0, 0, 0], chroma: 1 };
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
