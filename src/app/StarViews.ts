import type { StarDrift } from '@/app/StarDrift.ts';
import { AU_KM } from '@/core/constants.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { addScaled, distance, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { type NearbyStar, placesOf, type StarPlace, stars } from '@/core/stars/catalogue.ts';
import { driftVelocity } from '@/core/stars/drift.ts';
import { habitableZone } from '@/core/stars/light.ts';
import {
  EARTH_RADIUS_KM,
  LIGHT_YEAR_KM,
  offsetInSystem,
  starPosition,
  SUN_RADIUS_KM,
  systemAxes,
} from '@/core/stars/position.ts';

/** A star or planet outside the solar system, as it is drawn this frame. Km on ecliptic axes. */
export interface StarPlaceView {
  readonly place: StarPlace;
  /** True radius. */
  readonly radius: number;
  /** Relative to the Sun. */
  position: Vec3;
  /** Relative to the camera. */
  local: Vec3;
  cameraDistance: number;
  /** Radius to draw: the true radius, or larger when that would vanish at this distance. */
  drawRadius: number;
  /** Radius on screen, in marks. */
  pixels: number;
  /** 0 when hidden, because it would merge with its star, 1 when fully shown. */
  presence: number;
  /** Position on the canvas in CSS pixels; null when off screen or behind the camera. */
  screen: { x: number; y: number } | null;
}

/** A star with what goes around it. */
export interface StarSystemView {
  readonly star: NearbyStar;
  /** The middle of the system. */
  position: Vec3;
  readonly bodies: readonly StarPlaceView[];
}

/** A star on the map, which only shows its place. */
export interface MappedStar {
  readonly star: NearbyStar;
  /** Relative to the Sun, km. On the date of the clock, and at the time that the map shows. */
  home: Vec3;
  position: Vec3;
  /** Past the Sun, km per year. */
  readonly velocity: Readonly<Vec3>;
  /** On the canvas, in CSS pixels, while the map is in view. */
  screen: { x: number; y: number } | null;
}

/** Closer than this, a star is drawn with its planets instead of as a point. */
export const SYSTEM_REACH_KM = LIGHT_YEAR_KM;
/** Planets come into view this many marks away from their star. */
const PLANET_FADE = { from: 2, to: 5 };
const MOVED_DAYS = 30;

export const radiusOf = ({ star, planet, partner }: StarPlace): number => {
  if (planet) return planet.radius * EARTH_RADIUS_KM;
  return (partner && star.double ? star.double.star.radius : star.radius) * SUN_RADIUS_KM;
};

/** Smallest drawn radius in marks. A planet never outgrows its star. */
function minimumPixels(place: StarPlace, radius: number): number {
  if (place.planet) return Math.min(3.2, 1.3 + Math.log10(radius / 3000) * 1.5);
  return radius > 40_000 ? 5 : 3;
}

/** Size of the whole system, km: the widest orbit, or a multiple of the star when it is alone. */
export function systemExtent(star: NearbyStar): number {
  const { planets, double } = star;
  if (planets) {
    // One far-off planet would shrink all the others to a point.
    const middle = Math.exp(planets.reduce((sum, p) => sum + Math.log(p.axis), 0) / planets.length);
    const usual = planets.filter(({ axis }) => axis < 5 * middle);
    const reach = Math.max(...usual.map(({ axis, eccentricity }) => axis * (1 + eccentricity)));
    const zone = habitableZone(star)?.outer ?? 0;
    return (zone < 2.5 * reach ? Math.max(zone, reach) : reach) * AU_KM;
  }
  if (double) {
    const { axis, eccentricity } = double.orbit;
    return ((axis * 1000) / star.parallax) * (1 + eccentricity) * AU_KM;
  }
  return star.radius * SUN_RADIUS_KM * 6;
}

/** The stars near the Sun: all of them as points on a map, and the closest one with its planets. */
export class StarViews {
  readonly map: readonly MappedStar[] = stars.map((star) => ({
    star,
    home: starPosition(star, 0),
    position: starPosition(star, 0),
    velocity: driftVelocity(star),
    screen: null,
  }));
  /** The star next to the Sun at the time that the map shows. */
  closest: MappedStar = this.map[0];
  /** The system that the camera is in, if any. */
  current: StarSystemView | null = null;
  private mappedTdb = 0;
  private mappedYears = 0;
  private readonly systems = new Map<string, StarSystemView>();

  /** Position of anything outside the solar system, km from the Sun. */
  locate({ star, ...place }: StarPlace, tdb: number, out: Vec3): Vec3 {
    const center = starPosition(star, tdb);
    const offset = offsetInSystem({ star, ...place }, tdb);
    for (let i = 0; i < 3; i++) out[i] = center[i] + offset[i];
    return out;
  }

  /** @param markAngle angle covered by one mark at the centre of the view, radians */
  update(
    camera: Readonly<Vec3>,
    markAngle: number,
    tdb: number,
    { years, active }: Pick<StarDrift, 'years' | 'active'> = { years: 0, active: false },
  ): void {
    this.placeMap(tdb, years);
    if (active && years !== 0) {
      // Thousands of years from the clock, a system would not be where its star is on the map.
      this.current = null;
      return;
    }
    let closest = SYSTEM_REACH_KM;
    let near: NearbyStar | null = null;
    for (const { star, home } of this.map) {
      const gap = distance(home, camera);
      if (gap >= closest) continue;
      closest = gap;
      near = star;
    }
    this.current = near && this.systemOf(near);
    if (this.current) updateSystem(this.current, camera, markAngle, tdb);
  }

  private placeMap(tdb: number, years: number): void {
    // Over a month the fastest star moves by less than a pixel on the map.
    const dated = Math.abs(tdb - this.mappedTdb) > MOVED_DAYS;
    if (!dated && years === this.mappedYears) return;
    let closest = Infinity;
    for (const mapped of this.map) {
      if (dated) mapped.home = starPosition(mapped.star, tdb);
      addScaled(mapped.position, mapped.home, mapped.velocity, years);
      const away = length(mapped.position);
      if (away >= closest) continue;
      closest = away;
      this.closest = mapped;
    }
    if (dated) this.mappedTdb = tdb;
    this.mappedYears = years;
  }

  private systemOf(star: NearbyStar): StarSystemView {
    let system = this.systems.get(star.id);
    if (!system) {
      const bodies = placesOf(star).map((place) => ({
        ...{ place, radius: radiusOf(place), drawRadius: 1, pixels: 0, presence: 0 },
        position: [0, 0, 0] as Vec3,
        local: [0, 0, 0] as Vec3,
        cameraDistance: 1,
        screen: null,
      }));
      system = { star, position: [0, 0, 0], bodies };
      this.systems.set(star.id, system);
    }
    return system;
  }
}

function updateSystem(
  system: StarSystemView,
  camera: Readonly<Vec3>,
  markAngle: number,
  tdb: number,
): void {
  system.position = starPosition(system.star, tdb);
  const [main] = system.bodies;
  for (const view of system.bodies) {
    const offset = offsetInSystem(view.place, tdb);
    for (let i = 0; i < 3; i++) view.position[i] = system.position[i] + offset[i];
    sub(view.local, view.position, camera);
    view.cameraDistance = Math.max(1e-6, length(view.local));
    const mark = markAngle * view.cameraDistance;
    view.drawRadius = Math.max(view.radius, minimumPixels(view.place, view.radius) * mark);
    view.pixels = view.drawRadius / mark;
    view.presence = 1;
    if (view === main) continue;
    const gap = distance(view.position, main.position) / mark - main.pixels;
    view.presence = Math.min(
      1,
      Math.max(0, (gap - PLANET_FADE.from) / (PLANET_FADE.to - PLANET_FADE.from)),
    );
  }
}

const axesOf = new Map<string, Mat3 | null>();
/** Axes that the camera uses around a star. They stay the same while the planets move. */
export function starAxes(star: NearbyStar): Mat3 | null {
  if (!axesOf.has(star.id)) axesOf.set(star.id, systemAxes(star));
  return axesOf.get(star.id)!;
}
