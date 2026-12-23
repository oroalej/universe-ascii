import type { BufferGeometry } from 'three';
import { COMES, fromSun, PLACES } from '@/core/missions/moonBase.ts';
import {
  BLACK,
  clamp,
  COLD,
  DARK,
  ease,
  FOIL,
  GREY,
  lamp,
  mix,
  NAVY,
  PALE,
  type Thing,
  bar,
} from '@/scene/moonBaseParts.ts';
import { shell } from '@/scene/moonBaseShips.ts';
import { trackLayer } from '@/scene/moonBaseVehicles.ts';
import { both, box, build, crumpled, type Triple } from '@/scene/parts/craft.ts';

/**
 * The electromagnetic mass driver, in m along the track: x up, and z ahead.
 *
 * SpaceX writes that it intends to build "a launch system" on the Moon "that will be designed to use electromagnetic
 * acceleration" (sec.gov, SpaceX's Form S-1 of 2026). It has not published any sizes, so all of them are made up here, and
 * so is the look: rails on supports and rings of coils, like in drawings of other mass drivers. A real track would be
 * several to dozens of kilometres long (interestingengineering.com, "Musk Proposes Cannon-Like Mass Drivers on Moon"),
 * so this is only its beginning, and what it throws away is much slower than the 2.38 km/s that it takes to leave the
 * Moon (nssdc.gsfc.nasa.gov, "Moon Fact Sheet").
 */

const [START, END] = PLACES.driver.map(fromSun);
const LONG = Math.hypot(END[0] - START[0], END[1] - START[1]);
const HEADING = Math.atan2(END[0] - START[0], END[1] - START[1]);
/** Metres between two rings, how high the middle of the track is, and how wide the rings are. */
const [EVERY, AXIS, RADIUS] = [16, 5.4, 3.1];
const COUNT = Math.floor(LONG / EVERY);

/** A ring of coils around the track, as a square band with ten sides. */
function coil(z: number, out: number, long: number, color: Triple): BufferGeometry[] {
  const sides = 8;
  const inner = RADIUS + out;
  return [
    shell(
      [z - long / 2, z + long / 2],
      [inner + 0.55, inner + 0.55],
      [0, 2 * Math.PI],
      sides,
      color,
    ),
    shell([z - long / 2, z + long / 2], [inner, inner], [0, 2 * Math.PI], sides, DARK),
    ...[-1, 1].map((end) =>
      shell(
        [z + (end * long) / 2 - 0.01, z + (end * long) / 2 + 0.01],
        end < 0 ? [inner, inner + 0.55] : [inner + 0.55, inner],
        [0, 2 * Math.PI],
        sides,
        GREY,
      ),
    ),
  ].map((part) => part.rotateY(-Math.PI / 2).translate(AXIS, 0, 0));
}

/** One length of the track: a ring, its foot, and the rails to the next one. */
function piece(i: number): BufferGeometry[] {
  const z = i * EVERY;
  return [
    ...coil(z, 0, 1.7, i % 5 ? PALE : FOIL),
    ...both((side) => [
      bar([AXIS - 2.6, side * 1.9, z], [-2, side * 3.4, z], 0.6, GREY),
      bar([AXIS - 1.7, side * 1.1, z], [AXIS - 1.7, side * 1.1, z + EVERY], 0.5, [0.8, 0.81, 0.85]),
      // Cables to all of the coils.
      bar(
        [AXIS + 0.6, side * 3.95, z],
        [AXIS + 0.6, side * 3.95, z + EVERY],
        0.32,
        i % 2 ? DARK : NAVY,
        3,
      ),
    ]),
    box([0.4, 0.4, 0.8], [AXIS + RADIUS + 0.85, 0, z], i % 2 ? COLD : lamp(1.3, 0.5, 0.2)),
  ];
}

/** Metres along the track, before and after a payload leaves it. */
const placed = (z: number): [number, number] => [
  START[0] + Math.sin(HEADING) * z,
  START[1] + Math.cos(HEADING) * z,
];

/** Seconds from one shot to the next, for one to run along the track, and until it can no longer be seen. */
const SHOT = { every: 90, runs: 56, flies: 30 } as const;

export function massDriver(): Thing[] {
  const pieces = Array.from({ length: COUNT }, (_, i) => piece(i));
  const track = build(pieces.flat()).hull;
  const each = track.getAttribute('position').count / COUNT;
  const laid = (seconds: number) => LONG * ease(seconds, ...COMES.driver);
  const shot = (seconds: number) => {
    const since = seconds - COMES.shots;
    return since < 0 ? null : since % SHOT.every;
  };
  /** Faster all the time, and straight on after the end. */
  const along = (since: number) =>
    since < SHOT.runs
      ? LONG * (since / SHOT.runs) ** 2
      : LONG * (1 + (2 * (since - SHOT.runs)) / SHOT.runs);
  return [
    {
      geometry: track,
      casts: true,
      move: (mesh, seconds) => {
        const made = Math.min(COUNT, Math.floor(laid(seconds) / EVERY));
        track.setDrawRange(0, made * each);
        mesh.position.set(0, ...START);
        mesh.rotation.set(-HEADING, 0, 0);
        return made > 0;
      },
    },
    {
      geometry: build(trackLayer()).hull,
      casts: true,
      move: (mesh, seconds) => {
        const z = laid(seconds);
        mesh.position.set(0, ...placed(z));
        mesh.rotation.set(-HEADING, 0, 0);
        return seconds > COMES.driver[0];
      },
    },
    {
      geometry: build(payload()).hull,
      move: (mesh, seconds) => {
        const since = shot(seconds);
        if (since === null || since > SHOT.runs + SHOT.flies) return false;
        const z = along(since);
        const [east, north] = placed(z);
        mesh.position.set(AXIS, east, north);
        mesh.rotation.set(-HEADING, 0, 0);
        return true;
      },
    },
    {
      // The coils that push at that moment glow.
      geometry: build([-1, 0, 1].flatMap((i) => coil(i * EVERY, 0.12, 2.1, lamp(0.55, 0.85, 1.5))))
        .hull,
      move: (mesh, seconds) => {
        const since = shot(seconds);
        if (since === null || since > SHOT.runs) return false;
        const z = Math.round(along(since) / EVERY) * EVERY;
        const [east, north] = placed(clamp(z / LONG) * (COUNT - 2) * EVERY + EVERY);
        mesh.position.set(0, east, north);
        mesh.rotation.set(-HEADING, 0, 0);
        mesh.scale.setScalar(1);
        return true;
      },
    },
  ];
}

/** A satellite, folded up on its sled. */
function payload(): BufferGeometry[] {
  return [
    crumpled(box([2.2, 2.2, 5], [0, 0, 0], FOIL), 0.8, 0.2, 0.12),
    box([2.3, 2.3, 0.5], [0, 0, 2.6], lamp(1.3, 1.1, 0.7)),
    box([2.3, 2.3, 0.5], [0, 0, -2.6], lamp(0.7, 0.95, 1.5)),
    ...both((side) => [box([1.8, 0.16, 4.4], [0, side * 1.2, 0], NAVY)]),
    box([0.5, 2.6, 5.6], [-1.4, 0, 0], BLACK),
    bar([0, 0, 2.6], [0, 0, 3.6], 0.5, mixed()),
  ];
}
const mixed = (): Triple => [mix(0.6, 0.8, 0.5), 0.7, 0.75];
