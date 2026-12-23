import { geocentric } from '@/core/birthday/journeys.ts';
import { bodyById } from '@/core/bodies/index.ts';
import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { DEG } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import {
  add,
  addScaled,
  cross,
  dot,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { bodyAxes, groundPoint } from '@/core/orientation/index.ts';
import { afterLaunch, glideBetween, LAUNCH_DATA, lastOfLaunch } from '@/core/trip/launch.ts';
import type { Machine, MachineId, Site } from '@/core/trip/machines.ts';

/** Where the machines were when they set their records, and how they were turned. */

/** Tracks of the spacecraft in this app. */
export const TRACKS: Partial<Record<MachineId, string>> = {
  parker: 'parker',
  voyager: 'voyager-1',
  'new-horizons': 'new-horizons',
  station: 'iss',
};

/** What set its record in the air or on the ground is lifted up this far, to be seen above its place, km. */
export const LIFTED = 1500;

/** The middle of the Sun, or that of the Earth. */
export type Anchor = 'sun' | 'earth';

export interface Craft {
  /** What the places here are measured from. */
  anchor: Anchor;
  /** On ecliptic axes, km. */
  place: Vec3;
  /** Unit vectors: the way that its front points, and up. */
  ahead: Vec3;
  up: Vec3;
  /** For machines near the Earth: the place on the ground below, km. */
  ground: Vec3 | null;
}

const earth = bodyById('earth')!;
const NORTH: Readonly<Vec3> = [0, 0, 1];

/** The part of `up` that is across a direction. */
export function across(up: Readonly<Vec3>, ahead: Readonly<Vec3>): Vec3 {
  const out = addScaled([0, 0, 0], up, ahead, -dot(up, ahead));
  return normalize(out, out);
}

/** A place on the ground, from the middle of the Earth on ecliptic axes, km. */
export const groundOf = ({ lon, lat }: Site, tdb: number): Vec3 =>
  apply([0, 0, 0], bodyAxes(earth, tdb), groundPoint(earth.radius, geocentric({ lon, lat })));

/** This far above the ground nothing on it hides a line, km. */
const CLEAR = 25;

/** A place on the way over the ground from one site to another, rising a little in between. Share: 0 to 1. */
export function overGround(from: Readonly<Vec3>, to: Readonly<Vec3>, share: number): Vec3 {
  const [a, b] = [from, to].map((place) => normalize([0, 0, 0], place));
  const angle = Math.acos(Math.min(1, dot(a, b)));
  const out = scale([0, 0, 0], a, Math.sin((1 - share) * angle) / Math.sin(angle));
  addScaled(out, out, b, Math.sin(share * angle) / Math.sin(angle));
  const rise = 0.2 * angle * share * (1 - share);
  return scale(out, out, earth.radius.mean * (1 + rise) + CLEAR);
}

/** A place on the ground, high enough that hills do not hide it. */
export const above = (ground: Readonly<Vec3>): Vec3 =>
  scale([0, 0, 0], ground, 1 + CLEAR / length(ground));

const ecliptic = ({ position, velocity }: StateVector, sun: StateVector): StateVector => ({
  position: apply([0, 0, 0], ICRF_TO_ECLIPTIC, sub([0, 0, 0], position, sun.position)),
  velocity: apply([0, 0, 0], ICRF_TO_ECLIPTIC, sub([0, 0, 0], velocity, sun.velocity)),
});

/** A state from the Sun on ecliptic axes. */
export function fromSun(system: SolarSystem, id: string, tdb: number): StateVector | null {
  const [sun, own] = [createState(), createState()];
  if (!system.stateAt('sun', tdb, sun) || !system.stateAt(id, tdb, own)) return null;
  return ecliptic(own, sun);
}

/** The data of New Horizons in this app begins two days after its launch. A smooth way leads there. */
function newHorizons(system: SolarSystem, tdb: number): StateVector | null {
  const track = system.store.ownTrack('new-horizons');
  if (!track) return null;
  const joined = track.start + 0.05;
  if (tdb >= joined) return fromSun(system, 'new-horizons', tdb);
  const home = fromSun(system, 'earth', Math.min(tdb, LAUNCH_DATA.to));
  if (!home) return null;
  const moved = ({ position, velocity }: StateVector): StateVector => ({
    position: add([0, 0, 0], position, home.position),
    velocity: add([0, 0, 0], velocity, home.velocity),
  });
  const out = createState();
  if (tdb <= LAUNCH_DATA.to) {
    afterLaunch(tdb, out);
    return moved(out);
  }
  const later = fromSun(system, 'new-horizons', joined);
  if (!later) return null;
  glideBetween([LAUNCH_DATA.to, moved(lastOfLaunch())], [joined, later], tdb, out);
  return out;
}

/** The state of a spacecraft from the Sun on ecliptic axes. Null for the others, and without data. */
export function craftState(system: SolarSystem, id: MachineId, tdb: number): StateVector | null {
  if (id === 'new-horizons') return newHorizons(system, tdb);
  const track = TRACKS[id];
  return track ? fromSun(system, track, tdb) : null;
}

/** Null without data for the date. */
export function craftAt(system: SolarSystem, machine: Machine, tdb: number): Craft | null {
  const { id, site, heading = 0 } = machine;
  const home = fromSun(system, 'earth', tdb);
  if (!home) return null;
  if (site) {
    const ground = groundOf(site, tdb);
    const up = normalize([0, 0, 0], ground);
    const north = across(poleOf(tdb), up);
    const east = cross([0, 0, 0], north, up);
    const ahead = scale([0, 0, 0], north, Math.cos(heading * DEG));
    addScaled(ahead, ahead, east, Math.sin(heading * DEG));
    return { anchor: 'earth', place: addScaled([0, 0, 0], ground, up, LIFTED), ground, ahead, up };
  }
  const state = craftState(system, id, tdb);
  if (!state) return null;
  const { position, velocity } = state;
  const out = sub([0, 0, 0], position, home.position);
  if (id === 'station') {
    const up = normalize([0, 0, 0], out);
    const ahead = across(sub([0, 0, 0], velocity, home.velocity), up);
    const ground = scale([0, 0, 0], up, earth.radius.mean);
    return { anchor: 'earth', place: out, ground, ahead, up };
  }
  // The shield of Parker faces the Sun. The dishes of the others point back at the Earth and at the Sun.
  const ahead =
    id === 'parker' ? scale([0, 0, 0], position, -1 / length(position)) : normalize([0, 0, 0], out);
  const near = length(out) < CLOSE_BY;
  return {
    ...{ anchor: near ? 'earth' : 'sun', place: near ? out : position },
    ...{ ground: null, ahead, up: across(NORTH, ahead) },
  };
}

/** Up to here a craft counts as being near the Earth, km. */
const CLOSE_BY = 1.2e6;

/** The north pole of the Earth, on ecliptic axes. */
export const poleOf = (tdb: number): Vec3 => apply([0, 0, 0], bodyAxes(earth, tdb), NORTH);
