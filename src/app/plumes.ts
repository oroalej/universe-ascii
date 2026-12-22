import type { CameraPose } from '@/app/CameraRig.ts';
import { groundAxes } from '@/app/landings.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { TAU } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { apply, applyTranspose } from '@/core/math/mat3.ts';
import { addScaled, cross, distance, dot, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { groundNormal, groundPoint, subsolarPoint } from '@/core/orientation/index.ts';
import { sunlitFraction } from '@/core/physics/sunlight.ts';
import { geyserActivity } from '@/core/plumes/enceladus.ts';
import { activePlumes } from '@/core/plumes/io.ts';

/** Moons that throw something up. */
export const activeMoons = ['io', 'enceladus', 'triton'] as const;
export type ActiveMoon = (typeof activeMoons)[number];
export const isActiveMoon = (id: string): id is ActiveMoon =>
  (activeMoons as readonly string[]).includes(id);

/** Distances of the camera, in radii of the moon, over which each becomes too small to see. */
const FADES: Record<ActiveMoon, readonly number[]> = {
  io: [40, 110],
  enceladus: [60, 160],
  triton: [6, 14],
};

/** How strongly the plumes of a moon are drawn from where the camera is, 0 to 1. */
export function plumeStrength({ views }: Simulation, id: ActiveMoon): number {
  const view = views.get(id);
  if (!view?.available) return 0;
  return view.presence * (1 - ramp(view.cameraDistance / view.body.radius.mean, FADES[id]));
}

/** Direction to the Sun on axes that turn with a body. */
export function sunFrom({ views, snapshot }: Simulation, id: string): Vec3 {
  const view = views.get(id);
  const sun = views.get('sun');
  if (!view || !sun) return [1, 0, 0];
  const toSun = sub([0, 0, 0], sun.position, view.position);
  applyTranspose(toSun, groundAxes(view.body, snapshot.tdb), toSun);
  return normalize(toSun, toSun);
}

/** Sunlight that gets past the planet, 0 to 1. Io is in the shadow of Jupiter for hours on every orbit. */
export function pastPlanet({ views }: Simulation, id: string): number {
  const view = views.get(id);
  const sun = views.get('sun');
  const planet = view?.body.parent && views.get(view.body.parent);
  if (!view || !sun || !planet) return 1;
  const { radius } = planet.body;
  return sunlitFraction(
    view.position,
    sun.position,
    sun.body.radius.mean,
    planet.position,
    radius.mean,
  );
}

/** Days for one orbit of Enceladus, from its rotation, which keeps step. */
const ORBIT_DAYS = 360 / 262.7318996;
const lastClosest = new WeakMap<Simulation, number>();

/** Distance of Enceladus from Saturn, km. */
function separation({ system }: Simulation, tdb: number): number | null {
  const [own, planet] = [createState(), createState()];
  if (!system.stateAt('enceladus', tdb, own) || !system.stateAt('saturn', tdb, planet)) return null;
  return distance(own.position, planet.position);
}

/**
 * Angle that Enceladus has travelled since it was closest to Saturn, radians. Read off the distances
 * themselves: the bulge of Saturn makes an ellipse through a single place and speed point the wrong way.
 */
export function enceladusAnomaly(simulation: Simulation, tdb = simulation.snapshot.tdb): number {
  let closest = lastClosest.get(simulation);
  // The nearest point itself moves around the orbit within years.
  if (closest === undefined || !(Math.abs(tdb - closest) < 3 * ORBIT_DAYS)) {
    const steps = 48;
    let nearest = Infinity;
    let found = tdb;
    const at = (i: number) => tdb + ((i / steps) * 1.1 - 0.55) * ORBIT_DAYS;
    const track = Array.from({ length: steps + 1 }, (_, i) => separation(simulation, at(i)));
    track.forEach((value, i) => {
      const [before, after] = [track[i - 1], track[i + 1]];
      if (value === null || before == null || after == null || value >= nearest) return;
      if (value > before || value > after) return;
      nearest = value;
      // The lowest point of a parabola through three values.
      const offset = (before - after) / (2 * (before - 2 * value + after));
      found = at(i) + (offset * 1.1 * ORBIT_DAYS) / steps;
    });
    // While the data for a date is loading there is nothing to go by.
    if (nearest === Infinity) return 0;
    closest = found;
    lastClosest.set(simulation, closest);
  }
  const turns = (tdb - closest) / ORBIT_DAYS;
  return (turns - Math.floor(turns)) * TAU;
}

/** Output of the geysers on Enceladus compared with the most, 0 to 1. */
export const enceladusActivity = (simulation: Simulation): number =>
  geyserActivity(enceladusAnomaly(simulation));

/** Where on Triton the Sun is overhead, degrees north. */
export function tritonSunLatitude({ snapshot }: Simulation): number {
  const own = snapshot.get('triton');
  const sun = snapshot.get('sun');
  const rotation = bodyById('triton')?.rotation;
  if (!own || !sun || !rotation) return 0;
  return subsolarPoint(rotation, snapshot.tdb, sub([0, 0, 0], sun.position, own.position)).lat;
}

const poseFrom = ([x, y, z]: Readonly<Vec3>): Pick<CameraPose, 'yaw' | 'pitch'> => ({
  yaw: Math.atan2(y, x),
  pitch: Math.atan2(z, Math.hypot(x, y)),
});

/** A direction at right angles to `axis`, turned as far as it can be towards `wanted`. */
function across(axis: Readonly<Vec3>, wanted: Readonly<Vec3>): Vec3 {
  const out = addScaled([0, 0, 0], wanted, axis, -dot(wanted, axis));
  return normalize(out, out);
}

/** Angles between the Sun and the camera, seen from the moon: part of the night side is in view. */
const IO_PHASE = 1.75;
const ENCELADUS_PHASE = 2.45;

/**
 * Where to look at Io from: the tallest plume that the Sun shines on stands at the edge, against the
 * dark sky, and the lava glows on the night side.
 */
export function ioPose(simulation: Simulation): Partial<CameraPose> {
  const { snapshot } = simulation;
  const io = bodyById('io')!;
  const axes = groundAxes(io, snapshot.tdb);
  const sun = sunFrom(simulation, 'io');
  const standing = activePlumes(snapshot.tdb).map(({ plume, height }) => ({
    height,
    up: groundNormal(io.radius, groundPoint(io.radius, plume)),
  }));
  // The top of a tall one is in the light for a while after sunset.
  const lit = standing.filter(({ up, height }) => dot(up, sun) > -Math.sqrt(height / 1821));
  const [best] = lit.length > 0 ? lit : standing;
  if (!best) return {};
  const aside = across(best.up, sun);
  const side = normalize([0, 0, 0], cross([0, 0, 0], best.up, aside));
  // Both ways round show the same share of the night. Take the one closer to the equator.
  const views = [1, -1].map((sign) =>
    [0, 1, 2].map((i) => aside[i] * Math.cos(IO_PHASE) + sign * side[i] * Math.sin(IO_PHASE)),
  ) as Vec3[];
  const [from] = views.sort((a, b) => Math.abs(a[2]) - Math.abs(b[2]));
  return poseFrom(apply([0, 0, 0], axes, from));
}

/** Against the light, as Cassini saw the geysers best, with the south pole at the lower edge. */
export function enceladusPose(simulation: Simulation): Partial<CameraPose> {
  const { snapshot } = simulation;
  const sun = sunFrom(simulation, 'enceladus');
  const toward = Math.atan2(sun[1], sun[0]) + ENCELADUS_PHASE;
  const from: Vec3 = [Math.cos(toward), Math.sin(toward), -0.12];
  return poseFrom(apply(from, groundAxes(bodyById('enceladus')!, snapshot.tdb), from));
}

/** Straight above both dark plumes. */
export function tritonPose({ snapshot }: Simulation): Partial<CameraPose> {
  const triton = bodyById('triton')!;
  const above = groundPoint(triton.radius, { lat: -53.5, lon: 11 });
  return poseFrom(apply(above, groundAxes(triton, snapshot.tdb), above));
}
