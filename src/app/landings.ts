import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { longestRadius } from '@/core/bodies/shape.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { landingSites, type LandingSite, touchdownTdb } from '@/core/landings/index.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, identity, type Mat3, multiply } from '@/core/math/mat3.ts';
import { add, dot, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { altitudeAt, bodyToIcrf, groundNormal, groundPoint } from '@/core/orientation/index.ts';
import { useSettings } from '@/state/settings.ts';

/** Sites come into view between these camera distances, in radii of their body. */
const SEEN_FROM = { start: 4.7, end: 4 };

interface Landing {
  site: LandingSite;
  body: BodyDefinition;
  touchdown: number;
  /** Place and way up on body-fixed axes, km. */
  ground: Vec3;
  up: Vec3;
}

const landings: readonly Landing[] = landingSites.map((site) => {
  const body = bodyById(site.body)!;
  const ground = groundPoint(body.radius, site);
  if (site.fromCentre) scale(ground, normalize([0, 0, 0], ground), site.fromCentre);
  return {
    site,
    body,
    touchdown: touchdownTdb(site),
    ground,
    up: groundNormal(body.radius, ground),
  };
});

export interface LandingMark {
  site: LandingSite;
  /** Relative to the camera, km on ecliptic axes. */
  place: Vec3;
  /** 0 to 1: sites fade in on the way to their body. */
  strength: number;
}

/** Axes that turn with a body, as columns on ecliptic axes. */
export const groundAxes = ({ rotation }: BodyDefinition, tdb: number): Mat3 =>
  rotation ? multiply(ICRF_TO_ECLIPTIC, bodyToIcrf(rotation, tdb, identity())) : identity();

/** The landings that have happened by the date on the clock, on the side that faces the camera. */
export function landingMarks(simulation: Simulation): LandingMark[] {
  const { toggles, motion, galaxy } = useSettings.getState();
  if (!toggles.satellites || motion !== null || galaxy) return [];
  const { tdb } = simulation.snapshot;
  const axesOf = new Map<string, Mat3>();
  return landings.flatMap(({ site, body, touchdown, ground, up }) => {
    const view = simulation.views.get(body.id);
    if (!view?.available || tdb < touchdown) return [];
    const radii = view.cameraDistance / simulation.fitDistance(longestRadius(body.radius));
    const near = (SEEN_FROM.start - radii) / (SEEN_FROM.start - SEEN_FROM.end);
    const strength = Math.min(1, near) * view.presence;
    if (strength <= 0) return [];

    let axes = axesOf.get(body.id);
    if (!axes) axesOf.set(body.id, (axes = groundAxes(body, tdb)));
    const place = apply([0, 0, 0], axes, ground);
    add(place, scale(place, place, view.enlargement), view.local);
    if (dot(apply([0, 0, 0], axes, up), place) >= 0) return [];
    return [{ site, place, strength }];
  });
}

/**
 * Height of the Sun over a landing site at the moment shown, degrees. Null on a lumpy body too, where
 * nothing is level.
 */
export function sunAltitude(simulation: Simulation, site: LandingSite): number | null {
  if (site.fromCentre) return null;
  const { snapshot } = simulation;
  const { radius, rotation } = bodyById(site.body) ?? {};
  const own = snapshot.get(site.body);
  const sun = snapshot.get('sun');
  if (!radius || !rotation || !own || !sun) return null;
  const toSun = sub([0, 0, 0], sun.position, own.position);
  return altitudeAt({ radius, rotation }, site, snapshot.tdb, toSun);
}
