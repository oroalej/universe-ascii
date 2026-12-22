import {
  Data3DTexture,
  HalfFloatType,
  LinearFilter,
  type PixelFormat,
  RepeatWrapping,
  RGBAFormat,
  RedFormat,
  RGFormat,
  UnsignedByteType,
} from 'three';
import { inBackground } from '@/app/background.ts';
import { firstPicture } from '@/app/firstPicture.ts';
import { halfFloats } from '@/core/math/halfFloat.ts';
import { drawRandom, NOISE_SIZE } from '@/core/math/noiseVolumes.ts';

const REPEATS = {
  minFilter: LinearFilter,
  magFilter: LinearFilter,
  wrapS: RepeatWrapping,
  wrapT: RepeatWrapping,
  wrapR: RepeatWrapping,
  unpackAlignment: 1,
  needsUpdate: true,
} as const;

/** An even grey until the volume has been worked out. */
function repeating(job: 'noise' | 'grain', format: PixelFormat, channels: number): Data3DTexture {
  const volume = new Data3DTexture(new Uint8Array(channels).fill(128), 1, 1, 1);
  Object.assign(volume, { format, type: UnsignedByteType, ...REPEATS });
  void firstPicture.then(async () => {
    const data = await inBackground(job, null);
    // The graphics card cannot change the size of a texture, so it gets a new one.
    volume.dispose();
    const size = NOISE_SIZE;
    volume.image = { data, width: size, height: size, depth: size };
    volume.needsUpdate = true;
  });
  return volume;
}

let noise: Data3DTexture | null = null;
let grain: Data3DTexture | null = null;
let random: Data3DTexture | null = null;

/**
 * Clouds in red, thin threads in green, the distance from the edge of a bubble in blue and a number for each
 * bubble in alpha, all from 0 to 1. Looking them up takes a graphics card far less time than working them
 * out for every pixel or at every step along a line of sight.
 */
export const noiseVolume = (): Data3DTexture => (noise ??= repeating('noise', RGBAFormat, 4));

/**
 * Noise that repeats without a seam, for detail below the size of the cells of a volume: thin threads in
 * red, and clouds in green.
 */
export const grainVolume = (): Data3DTexture => (grain ??= repeating('grain', RGFormat, 2));

/** Random numbers for shaders with `quickNoiseGlsl`. */
export function randomVolume(): Data3DTexture {
  random ??= Object.assign(
    new Data3DTexture(halfFloats(drawRandom()), NOISE_SIZE, NOISE_SIZE, NOISE_SIZE),
    { format: RedFormat, type: HalfFloatType, ...REPEATS },
  );
  return random;
}
