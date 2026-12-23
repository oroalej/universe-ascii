import { Points } from 'three';
import { dataUrl, fetchBinary } from '@/app/data.ts';
import { placeFrom } from '@/core/cosmos/sky.ts';
import { direction } from '@/core/math/frames.ts';
import { heatColor, starColor } from '@/core/math/starColor.ts';
import { dot, scale } from '@/core/math/vec3.ts';
import { brightStars } from '@/core/reach/brightStars.ts';
import { stars } from '@/core/stars/catalogue.ts';
import { LIGHT_YEAR_KM, starDistanceKm, starPosition } from '@/core/stars/position.ts';
import { reachedVertex } from '@/render/shaders/reach.ts';
import { galaxyFragment } from '@/render/shaders/galaxy.ts';
import { SizedPoints } from '@/scene/GlowingPoints.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';

/** Light-years. Further away, the distances of single stars are only guesses. */
const FARTHEST = 3000;
/** Magnitude of the Sun from ten parsecs away, and how many light-years those are. */
const SUN = { magnitude: 4.83, from: 32.616 };
/** Cosine of the angle within which two entries are the same star: a third of a degree. */
const SAME = Math.cos(0.006);
/** For stars whose colour the list does not say. */
const WHITE = 0.2;

/** How many times brighter than the Sun a star is. */
const lightOf = (magnitude: number, distance: number): number =>
  10 ** (0.4 * (SUN.magnitude - magnitude)) * (distance / SUN.from) ** 2;
const sizeOf = (light: number): number => Math.min(5, Math.max(1.4, 2.1 + 0.6 * Math.log10(light)));

interface Dots {
  position: number[];
  aColor: number[];
  aSize: number[];
  aAway: number[];
}

function pushDot(
  dots: Dots,
  place: readonly number[],
  color: readonly number[],
  size: number,
  away: number,
): void {
  dots.position.push(...place);
  dots.aColor.push(...color);
  dots.aSize.push(size);
  dots.aAway.push(away);
}

/** All stars that can be seen by eye, and those of the map, each at its distance in light-years. */
function gather(listed: Float32Array, distances: Float32Array): Dots {
  const dots: Dots = { position: [], aColor: [], aSize: [], aAway: [] };
  const known = [
    ...stars.map(({ ra, dec }) => direction(ra, dec)),
    ...brightStars.map(({ ra, dec }) => direction(ra, dec)),
  ];
  for (const star of stars) {
    const away = starDistanceKm(star) / LIGHT_YEAR_KM;
    const place = scale([0, 0, 0], starPosition(star, 0), 1 / LIGHT_YEAR_KM);
    pushDot(dots, place, heatColor(star.temperature), sizeOf(star.luminosity), away);
  }
  for (const { ra, dec, distance, magnitude } of brightStars) {
    const size = sizeOf(lightOf(magnitude, distance)) + 0.8;
    pushDot(dots, placeFrom(ra, dec, distance), starColor(WHITE), size, distance);
  }
  distances.forEach((distance, i) => {
    if (distance <= 0 || distance > FARTHEST) return;
    const [ra, dec, magnitude, color] = listed.subarray(i * 4, i * 4 + 4);
    const towards = direction(ra, dec);
    if (known.some((other) => dot(other, towards) > SAME)) return;
    const size = sizeOf(lightOf(magnitude, distance)) - 0.4;
    pushDot(dots, placeFrom(ra, dec, distance), starColor(color), size, distance);
  });
  return dots;
}

const createMaterial = () =>
  new OverlayMaterial({
    vertexShader: reachedVertex,
    fragmentShader: galaxyFragment,
    uniforms: { uStrength: 1, uLarger: 1, uReach: 0 },
  });
export type ReachStars = SizedPoints<
  ReturnType<typeof geometryOf>,
  { uStrength: number; uLarger: number; uReach: number }
>;

/** The stars around us, which light up when the light gets to them. One unit is a light-year. */
export async function loadReachStars(): Promise<Points & ReachStars> {
  const [listed, distances] = await Promise.all(
    ['sky/stars.bin', 'sky/star-distances.bin'].map(
      async (path) => new Float32Array(await fetchBinary(dataUrl(path))),
    ),
  );
  const { position, aColor, aSize, aAway } = gather(listed, distances);
  const geometry = geometryOf({
    ...{ position: [position, 3], aColor: [aColor, 3] },
    ...{ aSize: [aSize, 1], aAway: [aAway, 1] },
  });
  return alwaysDrawn(new SizedPoints(geometry, createMaterial()), 21);
}
