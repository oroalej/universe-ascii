import {
  asteroids,
  craftAxes,
  cubeAxes,
  dartTracks,
  didymosPlace,
  moonAxes,
  toCube,
  toDart,
  toHera,
  toMoon,
} from '@/app/collisions/dart.ts';
import { CONE, frontSpeed } from '@/app/collisions/dartLook.ts';
import type { CollisionView } from '@/app/collisions/index.ts';
import type { MarkSpot, ScaleSpot } from '@/app/collisions/marks.ts';
import { CUBE_LEAVES, CUBE_PASSES, HERA, UNROLLS } from '@/core/collisions/dart.ts';
import { ATABAQUE, BODHRAN, directionTo, orbitLine } from '@/core/collisions/didymos.ts';
import { placeOn } from '@/core/collisions/tracks.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import {
  add,
  addScaled,
  cross,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';

/** Names and scales in the story of DART. */
export const dartMarks = [
  { id: 'dart-dart', label: 'DART' },
  { id: 'dart-array', label: 'Solar array, 8.5 m' },
  { id: 'dart-camera', label: 'Telescope' },
  { id: 'dart-engine', label: 'Ion engine' },
  { id: 'dart-antenna', label: 'Antenna' },
  { id: 'dart-cube', label: 'LICIACube' },
  { id: 'dart-target', label: 'Didymos and Dimorphos' },
  { id: 'dart-didymos', label: 'Didymos' },
  { id: 'dart-dimorphos', label: 'Dimorphos' },
  { id: 'dart-didymos-wide', label: 'Didymos, 730 m' },
  { id: 'dart-dimorphos-wide', label: 'Dimorphos, 150 m' },
  { id: 'dart-apart', label: '1.2 km' },
  { id: 'dart-atabaque', label: 'Boulder Atabaque, 6.5 m' },
  { id: 'dart-bodhran', label: 'Boulder Bodhran, 6.1 m' },
  { id: 'dart-vapour', label: 'Hot vapour' },
  { id: 'dart-streams', label: 'Streams of dust' },
  { id: 'dart-cone', label: 'Cone of debris' },
  { id: 'dart-tail', label: 'Tail, pushed by sunlight' },
  { id: 'dart-100', label: '100 km' },
  { id: 'dart-1000', label: '1000 km' },
  { id: 'dart-10000', label: '10,000 km' },
  { id: 'dart-before', label: 'Before: 11 h 55 min' },
  { id: 'dart-after', label: 'After: 11 h 22 min' },
  { id: 'dart-without', label: 'Without the impact it would be here' },
  { id: 'dart-hera', label: 'Hera' },
  { id: 'dart-crater', label: 'Crater of the impact' },
  { id: 'dart-lump', label: 'Long lump' },
  { id: 'dart-boulders', label: 'Drifting boulders' },
] as const satisfies readonly { id: string; label: string }[];
type MarkId = (typeof dartMarks)[number]['id'];

const KM_PER_METRE = 1e-3;

export function dartSpots(view: CollisionView): { marks: MarkSpot[]; scales: ScaleSpot[] } {
  const marks: MarkSpot[] = [];
  const scales: ScaleSpot[] = [];
  const spots = { marks, scales };
  const tracks = dartTracks();
  const known = asteroids();
  if (!tracks || !known) return spots;
  const { moment, seconds, story, seen, body } = view;
  const { id: stage } = story.stageAt(seconds);
  const into = seconds - story.startOf(stage);
  const since = moment * SECONDS_PER_DAY;
  const pair = didymosPlace(tracks, view);
  const world = (from: Readonly<Vec3>) => add([0, 0, 0], pair, from);
  const mark = (id: MarkId, at: Vec3, radius = 0, above = false) =>
    marks.push({ id, at, radius, above });
  const moon = toMoon(moment);
  const away = { pair: length(seen(pair)), moon: length(seen(world(moon))) };

  const dart = toDart(tracks, moment);
  /** A place on DART, m from its middle on its own axes. */
  const onDart = (...spot: Vec3): Vec3 => {
    const toSun = normalize([0, 0, 0], sub([0, 0, 0], body('sun'), world(dart)));
    const at = apply(spot, craftAxes(toSun), spot);
    return world(addScaled(at, dart, at, KM_PER_METRE));
  };
  /** A place on Dimorphos, m from its middle on its own axes. */
  const onMoon = (spot: Readonly<Vec3>): Vec3 =>
    world(addScaled([0, 0, 0], moon, apply([0, 0, 0], moonAxes(moment), spot), KM_PER_METRE));
  /** Names of both asteroids, while they are neither points nor fill the picture. */
  const nameBoth = () => {
    if (away.moon > 0.35 && away.moon < 12) mark('dart-dimorphos', world(moon), 0.09);
    if (away.pair > 1 && away.pair < 12) mark('dart-didymos', pair, 0.42);
  };

  switch (stage) {
    case 'launch':
      if (moment > UNROLLS[1] && into < 14.2) {
        mark('dart-array', onDart(0, 5.4, 0), 0.0016);
        mark('dart-camera', onDart(0, 0, -1.2), 0.0006);
        mark('dart-engine', onDart(0, 0, 1.1), 0.0006);
      } else if (into > 1.5 && into < 5) mark('dart-dart', onDart(0, 0, 0), 0.0021);
      break;
    case 'way':
      if (into < 10) mark('dart-dart', world(dart));
      if (into > 2) mark('dart-target', pair);
      break;
    case 'pair':
      if (away.pair > 12) mark('dart-target', pair);
      if (into > 1 && into < 14.6) {
        mark('dart-didymos-wide', pair, 0.42);
        mark('dart-dimorphos-wide', world(moon), 0.1);
        // From middle to middle.
        const drop: Vec3 = [0, 0, -0.5];
        const [from, to] = [world(drop), world(add([0, 0, 0], moon, drop))];
        scales.push({
          ...{ from, to, strength: ramp(into, 4, 5.5) * (1 - ramp(into, 13, 14.5)) },
          ticks: [{ id: 'dart-apart', at: to }],
        });
      }
      break;
    case 'cube':
      if (into < 3) mark('dart-target', pair);
      if (into > 3 && into < 6.4) {
        mark('dart-antenna', onDart(-0.2, 0.8, 0.1), 0.0004);
        mark('dart-camera', onDart(0.05, 0.12, -1.2), 0.0004);
        mark('dart-engine', onDart(0, 0, 1.05), 0.0004);
      }
      if (moment > CUBE_LEAVES) mark('dart-cube', world(toCube(tracks, moment)), 0.0005);
      break;
    case 'alone':
      if (into < 13.5) {
        mark('dart-camera', onDart(0.05, 0.12, -1.2), 0.0005);
        mark('dart-engine', onDart(0, 0, 1.05), 0.0005);
        if (moment > -0.17) mark('dart-target', pair);
      }
      break;
    case 'last-pictures':
      if (away.pair > 12 && into < 6) mark('dart-target', pair);
      else nameBoth();
      break;
    case 'impact': {
      if (since > -0.02 && since < -0.0002) mark('dart-dart', onDart(0, 0, 0.8), 0.0013);
      if (into > 1 && since < -0.0009) {
        for (const [id, { lat, lon, wide }] of [
          ['dart-atabaque', ATABAQUE],
          ['dart-bodhran', BODHRAN],
        ] as const) {
          const place = scale([0, 0, 0], directionTo(lat, lon), length(known.site.at) + wide / 2);
          mark(id, onMoon(place), 0.4 * wide * KM_PER_METRE, true);
        }
      }
      if (since > 0.0006 && since < 0.06) {
        const up = addScaled([0, 0, 0], known.site.at, known.site.up, 3 + 300 * since);
        mark('dart-vapour', onMoon(up));
      }
      if (since > 0.1 && away.moon > 0.35) {
        mark('dart-dimorphos', world(moon), 0.09);
        mark('dart-didymos', pair, 0.4, true);
      }
      break;
    }
    case 'cone': {
      const ground = add([0, 0, 0], moon, [0, 0, 0]);
      const front = Math.min(0.5 * away.moon, frontSpeed(since) * since * KM_PER_METRE);
      if (since < 45 && since > 8)
        mark('dart-cone', world(addScaled([0, 0, 0], ground, CONE.axis, 0.7 * front)));
      const passes = Math.abs(since - CUBE_PASSES * SECONDS_PER_DAY);
      if (passes < 22) mark('dart-cube', world(toCube(tracks, moment)), 0.0007);
      if (passes < 26) {
        const up = cubeAxes(tracks, moment);
        const above: Vec3 = [up[2], up[5], up[8]];
        mark('dart-streams', world(addScaled([0, 0, 0], ground, above, 0.6 * front)));
      }
      if (since > 24 && since < 400 && passes > 26) mark('dart-dimorphos', world(ground));
      break;
    }
    case 'tail':
      if (into < 16.5) nameTail(view, pair, spots, away.pair, into);
      break;
    case 'orbit':
      if (away.pair > 12) mark('dart-target', pair);
      if (into > 3.5 && into < 16) {
        mark('dart-dimorphos', world(moon), 0.1);
        if (into > 7) mark('dart-without', world(toMoon(moment, false)), 0.1);
        // The old orbit is named on its far side from outside, the new one on its near side from inside.
        const line = (hit: boolean, size: number) =>
          orbitLine(73, moment, hit)
            .map((spot) => world(scale(spot, apply(spot, ICRF_TO_ECLIPTIC, spot), size)))
            .sort((a, b) => length(seen(b)) - length(seen(a)));
        mark('dart-before', line(false, 1)[0], 0.035, true);
        mark('dart-after', line(true, 0.88)[72], 0, true);
      }
      break;
    case 'hera-way':
      if (moment > HERA.leaves) {
        const trip = placeOn(tracks.hera, moment, [0, 0, 0]);
        apply(trip, ICRF_TO_ECLIPTIC, trip);
        // Close by, the way next to the asteroids is the better known one.
        const near = into > 9;
        mark('dart-hera', near ? world(toHera(tracks, moment)) : add(trip, trip, body('sun')));
      }
      mark('dart-target', pair);
      break;
    case 'hera': {
      if (into < 4.8) mark('dart-hera', world(toHera(tracks, moment)), 0.0022);
      if (away.pair > 12) {
        mark('dart-target', pair, 0.6);
        break;
      }
      const way = normalize([0, 0, 0], known.site.at);
      if (away.moon < 0.75 && into > 8) {
        mark('dart-lump', onMoon(scale([0, 0, 0], way, 56)), 0.026);
        mark('dart-crater', world(moon), 0.082, true);
      } else nameBoth();
      if (into > 17) mark('dart-boulders', world([0, 0, -1.5]));
      break;
    }
  }
  return spots;
}

/** The tail points away from the Sun. A line next to it shows how long it is. */
function nameTail(
  view: CollisionView,
  pair: Vec3,
  { marks, scales }: { marks: MarkSpot[]; scales: ScaleSpot[] },
  away: number,
  into: number,
): void {
  const behind = normalize([0, 0, 0], sub([0, 0, 0], pair, view.body('sun')));
  const look = view.seen(pair);
  // Across the view, on the side of the tail.
  const across = addScaled([0, 0, 0], behind, look, -dotOver(behind, look));
  normalize(across, across);
  const below = normalize([0, 0, 0], cross([0, 0, 0], look, across));
  if (below[2] > 0) scale(below, below, -1);
  marks.push({ id: 'dart-target', at: pair, radius: 0.02 * away });
  if (into > 8)
    marks.push({
      id: 'dart-tail',
      at: addScaled([0, 0, 0], pair, across, 0.22 * away),
      radius: 0,
      above: true,
    });
  for (const km of [100, 1000, 10_000]) {
    const share = km / away;
    const strength = ramp(share, 0.05, 0.09) * (1 - ramp(share, 0.42, 0.55));
    if (strength <= 0) continue;
    const from = addScaled([0, 0, 0], pair, below, 0.2 * away);
    const to = addScaled([0, 0, 0], from, across, km);
    scales.push({ from, to, strength, ticks: [{ id: `dart-${km}`, at: to }] });
  }
}
/** Part of one vector along another, as a share of the other. */
const dotOver = (v: Readonly<Vec3>, along: Readonly<Vec3>): number =>
  (v[0] * along[0] + v[1] * along[1] + v[2] * along[2]) / length(along) ** 2;
