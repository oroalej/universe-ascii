import { DEG } from '@/core/constants.ts';
import { apply, applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { cross, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import type { BodyAppearance } from '@/core/bodies/types.ts';
import { ramp } from '@/core/stories/stages.ts';
import { GROUND_REPEATS } from '@/render/shaders/body.ts';
import { LiveGeometry } from '@/scene/parts/geometry.ts';

const AROUND = 72;
const RINGS = 56;
/** Heights of the camera, in radii of the body, below which the flat sides of a sphere would show. */
const NEAR = 0.03;
/** The first ring around the point below the camera, in heights. */
const FIRST_RING = 0.08;
/** How far past the horizon it goes, as a share of the way there. */
const BEYOND = 1.12;

/** The map of the waves starts anew after this many km. */
const WATER_REPEATS = 50;
/** Where the land around a place is lower than the map says, that ends between these distances, km. */
const LOWER = { near: 20, far: 60 };

/** East, north and up at a place on a ball, as columns. */
export function uprightAt(latitude: number, longitude: number): Mat3 {
  const [sinLat, cosLat] = [Math.sin(latitude), Math.cos(latitude)];
  const [sinLon, cosLon] = [Math.sin(longitude), Math.cos(longitude)];
  return [
    ...[-sinLon, -sinLat * cosLon, cosLat * cosLon],
    ...[cosLon, -sinLat * sinLon, cosLat * sinLon],
    ...[0, cosLat, sinLat],
  ] as unknown as Mat3;
}

/**
 * The ground around the camera, when that is so close that a sphere of flat triangles would be kilometres off. Its
 * points are worked out in doubles, relative to the camera.
 */
export class GroundPatch extends LiveGeometry<
  'position' | 'aLocal' | 'aGround' | 'aSite' | 'aWater'
> {
  private readonly site: Mat3 | null;
  private readonly lower: number;

  /** @param site a place whose surroundings are known better */
  constructor(radii: Readonly<Vec3>, site?: BodyAppearance['site']) {
    const corners: number[] = [];
    for (let ring = 0; ring < RINGS; ring++) {
      for (let i = 0; i < AROUND; i++) {
        const next = (i + 1) % AROUND;
        const [a, b] = [ring * AROUND + i, ring * AROUND + next];
        corners.push(a, a + AROUND, b, b, a + AROUND, b + AROUND);
      }
    }
    const count = (RINGS + 1) * AROUND;
    const room = (size: number) => [new Float32Array(count * size), size] as const;
    super(
      { position: room(3), aLocal: room(3), aGround: room(3), aSite: room(3), aWater: room(2) },
      corners,
    );
    // Latitudes on maps follow the slope of the flattened ground, and those here do not.
    const latitude = site ? Math.atan((radii[2] / radii[0]) * Math.tan(site.latitude * DEG)) : 0;
    this.site = site ? uprightAt(latitude, site.longitude * DEG) : null;
    this.lower = site?.lower ?? 0;
  }

  /** Whether the camera is close enough for it. `local` is the middle of the body, relative to the camera. */
  static fits(local: Readonly<Vec3>, axes: Mat3, radii: Readonly<Vec3>): boolean {
    const place = applyTranspose([0, 0, 0], axes, local);
    return Math.hypot(...place.map((value, i) => value / radii[i])) < 1 + NEAR;
  }

  /** Lays it out below the camera. */
  follow(local: Readonly<Vec3>, axes: Mat3, radii: Readonly<Vec3>): void {
    // The camera on the axes of the body, where the body is a ball of radius 1.
    const camera = scale([0, 0, 0], applyTranspose([0, 0, 0], axes, local), -1);
    const inside = camera.map((value, i) => value / radii[i]) as Vec3;
    const away = Math.hypot(...inside);
    const up = scale([0, 0, 0], inside, 1 / away);
    const height = Math.max(1e-9, away - 1);
    const east = normalize([0, 0, 0], cross([0, 0, 0], [0, 0, 1], up));
    const north = cross([0, 0, 0], up, east);
    const horizon = Math.acos(1 / (1 + height)) * BEYOND + height;
    const first = height * FIRST_RING;
    const { position, aLocal, aGround, aSite, aWater } = this.attributes;
    const [unit, near, ground, fromSite] = [position, aLocal, aGround, aSite].map(
      ({ array }) => array,
    );
    const cosine = Math.hypot(up[0], up[1]);
    const corner = [Math.atan2(up[1], up[0]) * cosine, Math.asin(up[2])].map(
      (value) => Math.round((value * radii[0]) / WATER_REPEATS) * WATER_REPEATS,
    );
    const point: Vec3 = [0, 0, 0];
    const place: Vec3 = [0, 0, 0];
    for (let ring = 0; ring <= RINGS; ring++) {
      const angle = ring === 0 ? 0 : first * (horizon / first) ** ((ring - 1) / (RINGS - 1));
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      for (let i = 0; i < AROUND; i++) {
        const turn = (2 * Math.PI * i) / AROUND;
        const [x, y] = [sin * Math.cos(turn), sin * Math.sin(turn)];
        const at = (ring * AROUND + i) * 3;
        for (let k = 0; k < 3; k++) {
          point[k] = cos * up[k] + x * east[k] + y * north[k];
          place[k] = point[k] * radii[k];
          const cell = place[k] / GROUND_REPEATS;
          // One point of a triangle must not lie in another cell than the rest, so the cell is that of the camera.
          ground[at + k] = (cell - Math.floor(camera[k] / GROUND_REPEATS)) * GROUND_REPEATS;
          unit[at + k] = point[k];
        }
        // Waves need a flat map: along the sides of a cylinder, from a corner that rarely changes.
        aWater.array[(ring * AROUND + i) * 2] =
          Math.atan2(point[1], point[0]) * radii[0] * cosine - corner[0];
        aWater.array[(ring * AROUND + i) * 2 + 1] = Math.asin(point[2]) * radii[0] - corner[1];
        if (this.site) {
          applyTranspose(place, this.site, point);
          for (let k = 0; k < 3; k++) fromSite[at + k] = (place[k] - (k === 2 ? 1 : 0)) * radii[0];
          const far = Math.hypot(fromSite[at], fromSite[at + 1]);
          const lower = this.lower * (1 - ramp(far, LOWER.near, LOWER.far));
          for (let k = 0; k < 3; k++) place[k] = point[k] * (radii[k] - lower);
        }
        sub(place, place, camera);
        apply(place, axes, place);
        for (let k = 0; k < 3; k++) near[at + k] = place[k];
      }
    }
    this.send();
  }
}
