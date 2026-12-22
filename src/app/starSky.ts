import { direction, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { heatColor, starColor } from '@/core/math/starColor.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { stars } from '@/core/stars/catalogue.ts';
import { magnitudeFrom, sunMagnitude } from '@/core/stars/light.ts';
import { LIGHT_YEAR_KM, starDistanceKm } from '@/core/stars/position.ts';

/** Faintest magnitude in the list of naked-eye stars. */
const FAINTEST_LISTED = 6;
/** Marks a star that is not shown. */
const HIDDEN = 99;
/** Nearer than this to the system that is drawn, a star is part of it. Light-years. */
const SAME_PLACE = 0.03;
/** Colour index of the Sun: Ramirez et al. 2012, ApJ 752, 5. */
const SUN_BV = 0.653;
/** Within this distance the sky does not change visibly: 0.03 degrees for the nearest star. */
const SAME_SKY = 0.002;

/**
 * Every star that could be seen by eye, from anywhere in the neighbourhood of the Sun. Stars whose
 * distance is not known stay where they are.
 */
export class StarSky {
  readonly colors: Float32Array;
  /** Unit vectors from the camera, on ecliptic axes. */
  readonly directions: Float32Array;
  readonly magnitudes: Float32Array;
  private readonly fromSun: Float64Array;
  /** Light-years, or 0. */
  private readonly distances: Float64Array;
  private readonly fromEarth: Float64Array;
  private eye: Vec3 = [Infinity, 0, 0];
  private hidden: Vec3 | null = null;

  /**
   * @param listed right ascension, declination, magnitude and B-V of naked-eye stars
   * @param distances of the same stars, light-years
   */
  constructor(listed: Float32Array, distances: Float32Array) {
    const faint = stars.filter(
      ({ magnitude }) => magnitude !== null && magnitude > FAINTEST_LISTED,
    );
    const count = distances.length + faint.length + 1;
    this.colors = new Float32Array(count * 3);
    this.directions = new Float32Array(count * 3);
    this.magnitudes = new Float32Array(count);
    this.fromSun = new Float64Array(count * 3);
    this.distances = new Float64Array(count);
    this.fromEarth = new Float64Array(count);
    let index = 0;
    const add = (
      [ra, dec]: readonly [number, number],
      magnitude: number,
      color: readonly number[],
      distance: number,
    ) => {
      this.fromSun.set(apply([0, 0, 0], ICRF_TO_ECLIPTIC, direction(ra, dec)), index * 3);
      this.colors.set(color, index * 3);
      this.fromEarth[index] = magnitude;
      this.distances[index++] = distance;
    };
    for (let i = 0; i < distances.length; i++) {
      const [ra, dec, magnitude, color] = listed.subarray(i * 4, i * 4 + 4);
      add([ra, dec], magnitude, starColor(color), distances[i]);
    }
    for (const star of faint) {
      const distance = starDistanceKm(star) / LIGHT_YEAR_KM;
      add([star.ra, star.dec], star.magnitude!, heatColor(star.temperature), distance);
    }
    // The Sun itself, a star like any other from far away.
    add([0, 0], 0, starColor(SUN_BV), 0);
    this.fromSun.fill(0, count * 3 - 3);
    this.update([0, 0, 0], [0, 0, 0]);
  }

  /**
   * Works the sky out for a place, km from the Sun. Returns false when nothing changed.
   * @param drawn the system that is drawn in full, whose stars must not show a second time
   */
  update(place: Readonly<Vec3>, drawn: Readonly<Vec3> | null): boolean {
    const eye = place.map((km) => km / LIGHT_YEAR_KM) as Vec3;
    const moved = Math.hypot(eye[0] - this.eye[0], eye[1] - this.eye[1], eye[2] - this.eye[2]);
    if (moved < SAME_SKY && (drawn === null) === (this.hidden === null)) return false;
    this.eye = eye;
    this.hidden = drawn && (drawn.map((km) => km / LIGHT_YEAR_KM) as Vec3);
    const last = this.magnitudes.length - 1;
    for (let i = 0; i <= last; i++) this.updateStar(i, i === last);
    return true;
  }

  private updateStar(i: number, sun: boolean): void {
    const { fromSun, directions, magnitudes, eye, hidden } = this;
    const reach = this.distances[i];
    const at = i * 3;
    if (reach === 0 && !sun) {
      for (let k = 0; k < 3; k++) directions[at + k] = fromSun[at + k];
      magnitudes[i] = this.fromEarth[i];
      return;
    }
    const place = [0, 1, 2].map((k) => fromSun[at + k] * reach);
    const ray = place.map((value, k) => value - eye[k]);
    const distance = Math.hypot(...ray);
    for (let k = 0; k < 3; k++) directions[at + k] = ray[k] / (distance || 1);
    const drawn = hidden !== null && Math.hypot(...place.map((v, k) => v - hidden[k])) < SAME_PLACE;
    if (drawn) magnitudes[i] = HIDDEN;
    else if (sun) magnitudes[i] = sunMagnitude(distance);
    else magnitudes[i] = magnitudeFrom(this.fromEarth[i], reach, distance);
  }
}
