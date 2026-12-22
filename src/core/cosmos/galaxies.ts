import { DEG } from '@/core/constants.ts';
import type { GalaxyLook } from '@/core/cosmos/galaxyMaps.ts';
import { type KnownGalaxy, knownGalaxies } from '@/core/cosmos/galaxyLooks.ts';
import type { DiscPose } from '@/core/cosmos/sky.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/** How the distance of a galaxy was found. */
export type DistanceMethod = 'measured' | 'group' | 'redshift';
const METHODS: readonly DistanceMethod[] = ['measured', 'group', 'redshift'];

export interface Galaxy {
  id: string;
  name: string;
  /** All of its names, the first one from the catalogue. */
  names: readonly string[];
  index: number;
  /** Mpc from the Sun on ecliptic axes. */
  position: Vec3;
  /** Diameter, kpc. */
  width: number;
  /** Absolute magnitude in blue light. */
  magnitude: number;
  /** Short axis over long axis on our sky. */
  ratio: number;
  positionAngle: number;
  /** Hubble stage: -5 for round galaxies, 0 for lenses, 1 to 9 for spirals, 10 for irregular ones. */
  stage: number;
  /** 0 without a bar, 1 with a weak one, 2 with a strong one. */
  bar: number;
  method: DistanceMethod;
  /** Whether the type is known, and the tilt. */
  typed: boolean;
  tilted: boolean;
  known: KnownGalaxy | null;
}

/** Bytes per galaxy, as written by `tools/cosmos/build_galaxies.py`. */
const STRIDE = 24;

export const idOf = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-$/, '');

/** A name in words, or the number in Messier's list, which more people know than the others. */
const properName = (names: readonly string[]): string | undefined =>
  names.find((name) => /[a-z]{3}/.test(name) && !name.startsWith('ESO')) ??
  names.find((name) => /^M ?\d+$/.test(name));

/** Reads the list of galaxies. The one with the most light comes first. */
export function decodeGalaxies(data: ArrayBuffer, names: string): Galaxy[] {
  const view = new DataView(data);
  return names.split('\n').map((line, index) => {
    const at = index * STRIDE;
    const icrf = [0, 4, 8].map((offset) => view.getFloat32(at + offset, true)) as Vec3;
    const flags = view.getUint8(at + 23);
    const all = line.split('|');
    const known = knownGalaxies[all[0]] ?? null;
    return {
      id: idOf(all[0]),
      name: known?.name ?? properName(all) ?? all[0],
      names: all,
      index,
      position: apply([0, 0, 0], ICRF_TO_ECLIPTIC, icrf),
      width: view.getFloat32(at + 12, true),
      magnitude: view.getFloat32(at + 16, true),
      ratio: view.getUint8(at + 20) / 255,
      positionAngle: view.getUint8(at + 21),
      stage: view.getInt8(at + 22),
      bar: flags & 3,
      method: METHODS[(flags >> 2) & 3],
      typed: (flags & 16) !== 0,
      tilted: (flags & 32) !== 0,
      known,
    };
  });
}

/** A number from 0 to 1 that is always the same for a galaxy. */
export function chance(index: number, salt: number): number {
  let h = Math.imul(index + 1, 374761393) + Math.imul(salt, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const isDisc = ({ stage }: Galaxy): boolean => stage > -4;

/** Thickness of a disc over its width: Hubble 1926, ApJ 64, 321, and most lists since. */
const DISC_THICKNESS = 0.2;

/**
 * How a galaxy faces us. The tilt follows from its outline. Which of its sides is nearer, and which way
 * the arms wind, was looked up for the Andromeda Galaxy and the Large Magellanic Cloud only.
 */
export function poseOf(galaxy: Galaxy): DiscPose {
  const { ratio, positionAngle, index, known } = galaxy;
  const flat = Math.max(0, ratio ** 2 - DISC_THICKNESS ** 2) / (1 - DISC_THICKNESS ** 2);
  return {
    inclination: Math.acos(Math.min(1, Math.sqrt(flat))) / DEG,
    positionAngle,
    nearSide: chance(index, 1) < 0.5,
    winding: chance(index, 2) < 0.5 ? 'S' : 'Z',
    ...known?.pose,
  };
}

/** Examples to pick from for galaxies whose arms nobody has measured, for each type. */
export const VARIANTS = 2;

/** What the disc of a galaxy looks like from above, after its type. */
export function lookOf({ stage, bar, index, known }: Galaxy): GalaxyLook {
  const variant = Math.floor(chance(index, 3) * VARIANTS);
  // Later types have more open arms, more gas and more young stars: Hubble 1936.
  const grade = Math.min(9, Math.max(0, Math.round(stage / 2) * 2));
  const spiral = stage > 0 && stage < 9;
  const irregular = stage >= 9;
  return {
    seed: known ? 20 + chance(index, 4) * 60 : 1 + grade + variant * 11 + bar * 23,
    arms: spiral ? (variant === 0 ? 2 : grade > 3 ? 5 : 4) : 0,
    pitch: 9 + 1.9 * grade,
    bar: bar === 0 ? 0 : bar === 1 ? 0.18 : 0.34,
    ring: 0,
    ragged: irregular ? 0.95 : Math.max(0, grade - 3) * 0.08,
    young: irregular ? 1.4 : spiral ? 0.55 + 0.14 * grade : 0.05,
    dust: irregular ? 0.4 : spiral ? 1 : 0.25,
    ...known?.look,
  };
}

/** How bright the round middle is, and the radius of its brightest part as a share of the galaxy's. */
export function bulgeOf({ stage, known }: Galaxy): { light: number; radius: number } {
  if (known === knownGalaxies['NGC 4594']) return { light: 5, radius: 0.1 };
  if (known === knownGalaxies['NGC 5128']) return { light: 5, radius: 0.09 };
  if (stage <= -4) return { light: 5, radius: 0.07 };
  if (stage >= 8) return { light: 0, radius: 0.02 };
  const early = 1 - (Math.max(-3, stage) + 3) / 11;
  return { light: 1 + 3.2 * early, radius: 0.028 + 0.028 * early };
}
