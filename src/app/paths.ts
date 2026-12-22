import type { Simulation } from '@/app/Simulation.ts';
import { bodyById, childrenOf, systemGm } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { AU_KM, DAYS_PER_JULIAN_YEAR, GM_SUN, SECONDS_PER_DAY } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { add, distance, length, scale, type Vec3 } from '@/core/math/vec3.ts';
import { type MotionFrame, type MotionFrameId, motionFrames } from '@/core/physics/solarMotion.ts';

/**
 * Nothing in space moves in a straight line, but at true length it can look that way: in the time
 * Earth takes to circle the Sun, the Sun covers 52 times that circle's radius. So the way forward is
 * drawn shorter, by the same factor for everything in view. The motion across it stays to scale.
 */

/** What the trails show: the planets, the Sun's own small loops, or the moons of a planet. */
export type PathSubject = 'planets' | 'wobble' | { system: string };

export interface PathView {
  frame: MotionFrame;
  subject: PathSubject;
  /** Velocity of the solar system through space, ecliptic axes, km per day. */
  drift: Vec3;
  /** Velocity through space of whatever the trails belong to, ecliptic axes, km/s. */
  velocity: Vec3;
  /** Length of the way forward as drawn: 1 is true, 0.1 is ten times shorter. */
  shortening: number;
  /** Time covered by the trails. */
  spanDays: number;
}

/** Forward speed as drawn, compared with the speed of a circular orbit a quarter of the way out. */
const FORWARD = { planets: 0.4, moons: 0.24 };
/** The Sun's speed around the solar system's centre of mass, mostly due to Jupiter, km/s. */
const WOBBLE_SPEED = 0.0125;
/** Closer to the Sun than this, only its own loops are in view; further out, the planets are. */
const WOBBLE_VIEW_KM = 0.15 * AU_KM;
const PLANET_VIEW_KM = 1.2 * AU_KM;
/** Moons fill the view up to this many times the distance of the outermost large one. */
const MOON_VIEW = 12;
const MIN_SPAN_YEARS = 1 / 256;
const MAX_SPAN_YEARS = 256;

/** The outermost of a planet's large moons, which decides how wide a view of the system must be. */
export function outerMoon(planetId: string): BodyDefinition | null {
  const moons = childrenOf(planetId).filter((body) => body.kind === 'moon');
  const largest = Math.max(...moons.map((moon) => moon.radius.mean));
  let best: BodyDefinition | null = null;
  // The catalogue lists moons from the inside out.
  for (const moon of moons) if (moon.radius.mean > largest * 0.3) best = moon;
  return best;
}

/** Distance from a planet to its outermost large moon now, km. Zero without moons or positions. */
export function moonReach(simulation: Simulation, planetId: string): number {
  const moon = outerMoon(planetId);
  const planet = simulation.snapshot.get(planetId);
  const state = moon && simulation.snapshot.get(moon.id);
  return planet && state ? distance(planet.position, state.position) : 0;
}

/** The planet whose moons the camera is looking at, if any. */
function systemInView(simulation: Simulation): string | null {
  const focus = bodyById(simulation.rig.focusId);
  if (!focus) return null;
  const planet = focus.kind === 'moon' ? focus.parent : focus.id;
  if (!planet || !outerMoon(planet)) return null;
  return simulation.rig.distance < moonReach(simulation, planet) * MOON_VIEW ? planet : null;
}

/** Typical speed across the direction of travel, km/s, for whatever fills the view. */
function sidewaysSpeed(simulation: Simulation, system: string | null): number {
  const { rig, views } = simulation;
  const center = views.get(system ?? 'sun')?.position ?? [0, 0, 0];
  const focus = views.get(rig.focusId)?.position ?? center;
  const radius = Math.max(rig.distance / 4, distance(focus, center));
  const orbital = Math.sqrt((system ? systemGm(system) : GM_SUN) / radius);
  if (system || rig.focusId !== 'sun') return orbital;
  const t = Math.log(rig.distance / WOBBLE_VIEW_KM) / Math.log(PLANET_VIEW_KM / WOBBLE_VIEW_KM);
  return WOBBLE_SPEED * (orbital / WOBBLE_SPEED) ** Math.min(1, Math.max(0, t));
}

/** Time for the trails to reach a few screen widths back, snapped to powers of two. */
function trailSpanDays(cameraDistanceKm: number, speedKmS: number): number {
  const days = (cameraDistanceKm * 2.6) / (speedKmS * SECONDS_PER_DAY);
  const years = 2 ** Math.ceil(Math.log2(days / DAYS_PER_JULIAN_YEAR));
  return Math.min(MAX_SPAN_YEARS, Math.max(MIN_SPAN_YEARS, years)) * DAYS_PER_JULIAN_YEAR;
}

/** @param trueLength draws the way forward at its real length */
export function describePaths(
  simulation: Simulation,
  motion: MotionFrameId | null,
  trueLength: boolean,
): PathView | null {
  const frame = motionFrames.find((candidate) => candidate.id === motion);
  if (!frame) return null;
  const { rig, snapshot, system: solarSystem } = simulation;
  const system = systemInView(simulation);
  const velocity = apply([0, 0, 0], ICRF_TO_ECLIPTIC, frame.velocity);
  const drift = scale([0, 0, 0], velocity, SECONDS_PER_DAY);
  if (system) {
    const state = createState();
    if (solarSystem.barycenterStateAt(system, snapshot.tdb, state)) {
      add(velocity, velocity, apply([0, 0, 0], ICRF_TO_ECLIPTIC, state.velocity));
    }
  }

  const speed = length(velocity);
  const shortening = trueLength
    ? 1
    : Math.min(
        1,
        ((system ? FORWARD.moons : FORWARD.planets) * sidewaysSpeed(simulation, system)) / speed,
      );
  const wobble = rig.focusId === 'sun' && rig.distance < WOBBLE_VIEW_KM;
  return {
    frame,
    subject: system ? { system } : wobble ? 'wobble' : 'planets',
    drift,
    velocity,
    shortening,
    spanDays: trailSpanDays(rig.distance, speed * shortening),
  };
}
