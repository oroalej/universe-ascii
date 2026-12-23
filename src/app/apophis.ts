import { smootherstep, zoomAndPan } from '@/app/CameraRig.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { apexFrom, ramsesFrom } from '@/core/apophis/escorts.ts';
import { EARTH_AXIS, EARTH_KM, FLYBY, passing } from '@/core/apophis/flyby.ts';
import { ALONG, RELIEF } from '@/core/apophis/scare.ts';
import { apophisStory, type ApophisStageId } from '@/core/apophis/story.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, type Mat3, multiply } from '@/core/math/mat3.ts';
import { turnedBetween } from '@/core/math/turns.ts';
import {
  add,
  addScaled,
  cross,
  dot,
  length,
  lerp,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import { ramp } from '@/core/stories/stages.ts';

/** The point that the camera circles in the story of Apophis. */
export const APOPHIS_PATH = 'apophis-path';

/** How the camera looks at a part of the story, before the user moves it. */
export interface Shot {
  /** From Apophis to the point that the camera circles, km on ecliptic axes. */
  center: Vec3;
  /** Towards the camera, to the right and up. */
  axes: Mat3;
  distance: number;
}

/** What the camera stays with when the date jumps, and where the point that it circles is from there, km. */
export interface Anchored {
  anchor: 'apophis' | 'earth' | 'sun';
  offset: Vec3;
}

/** Where everything is at a moment: from Apophis, km on ecliptic axes. */
export interface Scenery {
  tdb: number;
  /** Days from the closest approach. */
  days: number;
  earth: Vec3;
  moon: Vec3;
  sun: Vec3;
}

const states = [createState(), createState(), createState(), createState()] as const;
const NAMES = ['apophis', 'earth', 'moon', 'sun'] as const;

/** Null without positions for the date. */
export function sceneryAt({ system }: Simulation, tdb: number): Scenery | null {
  if (!NAMES.every((id, i) => system.stateAt(id, tdb, states[i]))) return null;
  const from = (i: number): Vec3 =>
    apply([0, 0, 0], ICRF_TO_ECLIPTIC, sub([0, 0, 0], states[i].position, states[0].position));
  return { tdb, days: tdb - FLYBY.closest, earth: from(1), moon: from(2), sun: from(3) };
}

/** Axes towards the camera, to the right and up, from two angles in degrees on some other axes. */
function facing(frame: Readonly<Mat3> | null, yaw: number, pitch: number): Mat3 {
  const [a, b] = [yaw * DEG, pitch * DEG];
  const [sa, ca, sb, cb] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)];
  const own: Mat3 = [cb * ca, -sa, -sb * ca, cb * sa, ca, -sb * sa, sb, 0, cb];
  return frame ? multiply(frame, own) : own;
}

/** Axes away from the Earth, along the way of Apophis, and north from the plane in which it passes. */
function earthLine({ earth }: Scenery): Mat3 {
  const up = scale([0, 0, 0], passing.normal, -1);
  const x = scale([0, 0, 0], earth, -1);
  addScaled(x, x, up, -dot(x, up));
  normalize(x, x);
  const y = cross([0, 0, 0], up, x);
  return [x[0], y[0], up[0], x[1], y[1], up[1], x[2], y[2], up[2]];
}

/** Longitude of the Sun as seen from Apophis, degrees. */
const sunAt = ({ sun }: Scenery): number => Math.atan2(sun[1], sun[0]) / DEG;

/** A time in which the camera keeps looking at one thing. In between it flies from one to the next. */
interface Hold {
  /** Seconds of the story. */
  from: number;
  to: number;
  /** Where the point that the camera circles is, from Apophis. */
  center: (scenery: Scenery, seconds: number) => Vec3;
  distance: (seconds: number, scenery: Scenery) => number;
  axes: (scenery: Scenery, seconds: number) => Mat3;
}

const start = (id: ApophisStageId): number => apophisStory.startOf(id);
const AT_APOPHIS = (): Vec3 => [0, 0, 0];
const AT_EARTH = ({ earth }: Scenery): Vec3 => [...earth];
const AT_SUN = ({ sun }: Scenery): Vec3 => [...sun];
/** Some of the way from the Earth to Apophis. */
const between =
  (share: number) =>
  ({ earth }: Scenery): Vec3 =>
    scale([0, 0, 0], earth, 1 - share);

/** A slow change between two values during a stage, evenly for the eye. */
const course = (from: number, to: number, first: number, last: number) => {
  const way = wayThrough([
    [from, Math.log(first)],
    [to, Math.log(last)],
  ]);
  return (seconds: number): number => Math.exp(way(seconds));
};
const slide = (from: number, to: number, first: number, last: number) =>
  wayThrough([
    [from, first],
    [to, last],
  ]);

const S = Object.fromEntries(apophisStory.stages.map(({ id }) => [id, start(id)])) as Record<
  ApophisStageId,
  number
>;
/** Seconds within the scare at which the camera moves in, once the danger is over. */
const MOVES_IN = { from: S.scare + RELIEF + 1, to: S.scare + RELIEF + 5.4 } as const;

/** Next to a probe, looking past it at Apophis. Turned by so many degrees, both have room next to each other. */
function besideProbe(place: Vec3, yaw: number, pitch: number): { place: Vec3; axes: Mat3 } {
  const [x, y, z] = place;
  const [lon, lat] = [Math.atan2(y, x) / DEG, Math.asin(z / length(place)) / DEG];
  return { place, axes: facing(null, lon + yaw, lat + pitch) };
}
const besideRamses = ({ sun }: Scenery) =>
  besideProbe(ramsesFrom(normalize([0, 0, 0], sun)), 15, 7);
/** OSIRIS-APEX comes down to the ground during the last stage: km from the middle of Apophis. */
const DESCENT = wayThrough([
  [S.after, 0.95],
  [apophisStory.seconds, 0.58],
]);
export const apexPlace = (toSun: Readonly<Vec3>, seconds: number): Vec3 =>
  apexFrom(toSun, DESCENT(seconds));
const besideApex = ({ sun }: Scenery, seconds: number) =>
  besideProbe(
    apexPlace(normalize([0, 0, 0], sun), seconds),
    slide(S.after, apophisStory.seconds, -19, -13)(seconds),
    7,
  );

/** The equator, with north up, and the side on which Apophis is closest in front. */
const EQUATOR: Mat3 = (() => {
  const x = addScaled([0, 0, 0], passing.near, EARTH_AXIS, -dot(passing.near, EARTH_AXIS));
  normalize(x, x);
  const y = cross([0, 0, 0], EARTH_AXIS, x);
  const z = EARTH_AXIS;
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
})();

/** How far the camera is from OSIRIS-APEX at the end, km. */
const APEX_AWAY = course(S.after + 4, apophisStory.seconds, 0.034, 0.02);

/** Puts something to the right of the middle of the picture by so many km, so that there is room on the left. */
const toTheRight = (axes: Readonly<Mat3>, km: number): Vec3 =>
  scale([0, 0, 0], [axes[1], axes[4], axes[7]], -km);
/** How the camera stands while the Earth is behind Apophis. */
const passingAxes = (scenery: Scenery, seconds: number): Mat3 =>
  facing(earthLine(scenery), PASSING.yaw(seconds), PASSING.pitch(seconds));
const PASSING = {
  yaw: wayThrough([
    [S.closest, -22.5],
    [S.closest + 13, -20],
    [S.bent, -27],
  ]),
  pitch: wayThrough([
    [S.closest, -5],
    [S.shaken, -4],
    [S.bent, 5],
  ]),
  aside: wayThrough([
    [S.closest, 0.38],
    [S.shaken, 0.34],
    [S.bent, 0.24],
  ]),
  distance: wayThrough([
    [S.closest, Math.log(1.5)],
    [S.shaken - 3, Math.log(1.36)],
    [S.shaken + 4, Math.log(1.62)],
    [S.bent, Math.log(1.7)],
  ]),
};

const HOLDS: readonly Hold[] = [
  {
    ...{ from: 0, to: S.chase - 0.6, center: AT_APOPHIS },
    distance: course(0, S.chase, 1.5, 1.32),
    axes: (scenery, seconds) =>
      facing(null, sunAt(scenery) - slide(0, S.chase, 62, 48)(seconds), 14),
  },
  {
    ...{ from: S.chase + 4.6, to: S.chase + 12, center: AT_SUN },
    distance: course(S.chase, S.scare, 3.5 * AU_KM, 3.2 * AU_KM),
    axes: (_, seconds) => facing(null, slide(S.chase, S.scare, -118, -92)(seconds), 58),
  },
  {
    ...{ from: S.scare + 0.5, to: S.escort - 1 },
    // First with room for the paths on the left, where nearly all of them are.
    center: ({ earth }, seconds) =>
      addScaled([0, 0, 0], earth, ALONG, 330_000 * (1 - ramp(seconds, MOVES_IN.from, MOVES_IN.to))),
    distance: wayThrough([
      [S.chase, 1_750_000],
      [S.scare, 1_750_000],
      [MOVES_IN.from, 1_600_000],
      [MOVES_IN.to, 215_000],
      [S.escort, 190_000],
    ]),
    // From a little beside the way in, so that the paths are seen to come along.
    axes: (_, seconds) => facing(null, slide(S.chase, S.escort, -112, -124)(seconds), 12),
  },
  {
    from: S.escort + 4,
    to: S.moon - 1,
    center: (scenery, seconds) => {
      const { place } = besideRamses(scenery);
      return lerp(place, place, [0, 0, 0], 0.0016 * ramp(seconds, S.escort + 4, S.moon));
    },
    distance: course(S.escort + 3, S.moon, 0.026, 0.021),
    axes: (scenery) => besideRamses(scenery).axes,
  },
  {
    ...{ from: S.moon + 3.6, to: S.night - 1.6, center: between(0.38) },
    distance: (seconds, { earth }) =>
      Math.max(2.25 * length(earth), slide(S.moon, S.night, 1_120_000, 420_000)(seconds)),
    axes: (_, seconds) => facing(null, slide(S.moon, S.night, -96, -72)(seconds), 40),
  },
  {
    from: S.night + 1.6,
    to: S.ring - 1.2,
    center: AT_EARTH,
    distance: course(S.night, S.ring, 30_000, 34_000),
    axes: (scenery, seconds) =>
      facing(earthLine(scenery), slide(S.night, S.ring, -48, -40)(seconds), 8),
  },
  {
    ...{ from: S.ring + 2.2, to: S.closest - 2.2 },
    center: ({ earth }) => addScaled([0, 0, 0], earth, passing.near, 6000),
    distance: course(S.ring, S.closest, 158_000, 136_000),
    axes: (_, seconds) => facing(EQUATOR, slide(S.ring, S.closest, -62, -40)(seconds), 17),
  },
  {
    ...{ from: S.closest + 2, to: S.bent - 0.8 },
    center: (scenery, seconds) => toTheRight(passingAxes(scenery, seconds), PASSING.aside(seconds)),
    distance: (seconds) => Math.exp(PASSING.distance(seconds)),
    axes: passingAxes,
  },
  {
    ...{ from: S.bent + 4, to: S.orbit - 0.5, center: between(0.3) },
    distance: (_, { earth }) => 1.9 * length(earth) + 350_000,
    axes: (_, seconds) => facing(null, slide(S.bent, S.orbit, -88, -96)(seconds), 62),
  },
  {
    ...{ from: S.orbit + 4.6, to: S.after - 1.4, center: AT_SUN },
    distance: course(S.orbit, S.after, 3.9 * AU_KM, 3.6 * AU_KM),
    axes: (_, seconds) => facing(null, slide(S.orbit, S.after, -100, -80)(seconds), 62),
  },
  {
    ...{ from: S.after + 4.4, to: apophisStory.seconds },
    center: (scenery, seconds) => {
      const { place, axes } = besideApex(scenery, seconds);
      return add([0, 0, 0], place, toTheRight(axes, 0.09 * APEX_AWAY(seconds)));
    },
    distance: APEX_AWAY,
    axes: (scenery, seconds) => besideApex(scenery, seconds).axes,
  },
];

const shotOf = ({ center, distance, axes }: Hold, scenery: Scenery, seconds: number): Shot => ({
  center: center(scenery, seconds),
  distance: distance(seconds, scenery),
  axes: axes(scenery, seconds),
});

/** A share of the way from one view to another: out, across and in again, at an even pace for the eye. */
export function shotBetween(from: Shot, to: Shot, share: number): Shot {
  const way = sub([0, 0, 0], to.center, from.center);
  const apart = length(way);
  const axes = turnedBetween(from.axes, to.axes, share);
  if (apart < 1e-3 * Math.min(from.distance, to.distance)) {
    return {
      axes,
      center: lerp([0, 0, 0], from.center, to.center, share),
      distance: from.distance * (to.distance / from.distance) ** share,
    };
  }
  const { left, width, across } = zoomAndPan(from.distance, to.distance, apart, share);
  // Counted from the closer end, so that it arrives exactly.
  const center =
    across < left
      ? addScaled([0, 0, 0], from.center, way, across / apart)
      : addScaled([0, 0, 0], to.center, way, -left / apart);
  return { axes, center, distance: width };
}

/** How the camera looks at any place in the story. */
export function shotAt(scenery: Scenery, seconds: number): Shot {
  const next = HOLDS.findIndex(({ from }) => from > seconds);
  const after = HOLDS[next === -1 ? HOLDS.length - 1 : next];
  const before = HOLDS[next === -1 ? HOLDS.length - 1 : Math.max(0, next - 1)];
  if (after === before || seconds <= before.to) return shotOf(before, scenery, seconds);
  const share = smootherstep(ramp(seconds, before.to, after.from));
  return shotBetween(shotOf(before, scenery, seconds), shotOf(after, scenery, seconds), share);
}

/** Closest that somebody can zoom in, km: to the ground of Apophis, or of the Earth. */
function closestFor({ center, distance }: Shot, { earth }: Scenery): number {
  if (length(center) < 0.3) return 0.62;
  if (length(sub([0, 0, 0], center, earth)) < 20) return 1.15 * EARTH_KM;
  return Math.min(distance, Math.max(0.012, 0.05 * distance));
}
/** All of both orbits, and much more, km. */
const FARTHEST = 40 * AU_KM;
/** Seconds of a flight from one part of the story to another. */
const LEAP = 2.4;

/** A jump in the story that is longer than this makes the camera fly, seconds. */
const JUMP = 1.5;

const placeOf = (scenery: Scenery, id: Anchored['anchor']): Vec3 =>
  id === 'apophis' ? [0, 0, 0] : scenery[id];

/** Holds a view to whatever is nearest to the point that the camera circles. */
function anchored(shot: Shot, scenery: Scenery): Shot & Anchored {
  const [anchor] = (['apophis', 'earth', 'sun'] as const)
    .map((id) => ({ id, offset: sub([0, 0, 0], shot.center, placeOf(scenery, id)) }))
    .sort((a, b) => length(a.offset) - length(b.offset));
  return { ...shot, anchor: anchor.id, offset: anchor.offset };
}

/** Moves the story, the clock and the camera on by one frame. */
export function advanceApophis(simulation: Simulation, seconds: number): void {
  const { apophis, rig, clock, store, navigator } = simulation;
  if (!apophis.active) return;
  if (apophis.view && Math.abs(apophis.seconds - apophis.filmed) > JUMP) {
    apophis.leap = { from: apophis.view, elapsed: 0 };
  }
  if (!rig.flying && !apophis.leap && store.hasPlanets(apophis.tdb)) apophis.advance(seconds);
  apophis.filmed = apophis.seconds;
  clock.set(apophis.tdb);
  const scenery = sceneryAt(simulation, apophis.tdb);
  if (!scenery) return;
  const wanted = shotAt(scenery, apophis.seconds);
  wanted.distance = simulation.fitDistance(wanted.distance);
  if (rig.focusId !== APOPHIS_PATH) {
    apophis.view = anchored(wanted, scenery);
    apophis.leap = null;
    apophis.shot = wanted.distance;
    navigator.flyToApophis(wanted.axes, wanted.distance, {
      min: closestFor(wanted, scenery),
      max: FARTHEST,
    });
    return;
  }
  let shot = wanted;
  const { leap } = apophis;
  if (leap) {
    leap.elapsed += seconds;
    const share = smootherstep(Math.min(1, leap.elapsed / LEAP));
    if (share >= 1) apophis.leap = null;
    else {
      const { anchor, offset, axes, distance } = leap.from;
      const center = add([0, 0, 0], offset, placeOf(scenery, anchor));
      shot = shotBetween({ center, axes, distance }, wanted, share);
    }
  }
  rig.followAxes(shot.axes);
  rig.carry(shot.distance / apophis.shot, closestFor(shot, scenery));
  apophis.shot = shot.distance;
  apophis.view = anchored(shot, scenery);
}

/**
 * Where the point that the camera circles is. It stays with whatever is next to it, so that the camera leaves from
 * there when the story ends and the clock goes back to another year.
 */
export function locateApophisPath({ views, apophis }: Simulation, out: Vec3): boolean {
  const { anchor, offset } = apophis.view ?? { anchor: 'apophis', offset: [0, 0, 0] as Vec3 };
  const next = views.get(anchor);
  if (!next?.available) return false;
  add(out, next.position, offset);
  return true;
}

/** The bodies that the story is about, for whose names there is room. */
export const APOPHIS_SUBJECTS: Readonly<Record<ApophisStageId, readonly string[]>> = {
  rock: ['apophis'],
  chase: ['sun', 'mercury', 'venus', 'earth', 'mars', 'apophis'],
  scare: ['earth', 'moon'],
  escort: ['apophis'],
  moon: ['earth', 'moon', 'apophis'],
  night: ['apophis'],
  ring: ['earth', 'apophis'],
  closest: ['earth', 'moon'],
  shaken: ['earth', 'moon'],
  bent: ['earth', 'moon', 'apophis'],
  orbit: ['sun', 'mercury', 'venus', 'earth', 'mars', 'apophis'],
  after: ['apophis'],
};
/** The orbits that are drawn as everywhere else. The story draws that of Apophis itself. */
export const APOPHIS_ORBITS: Readonly<Record<ApophisStageId, readonly string[]>> = {
  ...{ rock: [], scare: ['moon'], escort: [], moon: ['moon'], night: [], ring: [] },
  ...{ closest: [], shaken: [], bent: ['moon'], after: [] },
  chase: ['mercury', 'venus', 'earth', 'mars'],
  orbit: ['mercury', 'venus', 'earth', 'mars'],
};
