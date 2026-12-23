import type { Vec3 } from '@/core/math/vec3.ts';

/**
 * What Armstrong and Aldrin did next to Eagle. Places are in m from the middle of the lander: up, north and west, which
 * is where the ladder points. Times are in seconds since the hatch opened.
 *
 * The two experiments are at the places that the Lunar Reconnaissance Orbiter measured. The television camera follows
 * from its distances to them and to Eagle, and the flag stood 8.2 m from Eagle in a direction that is estimated, like the
 * place of the foil that caught the solar wind, and the walks between the known places.
 */

/** Mission time at which the hatch opened. */
export const HATCH_OPENS = '109:07:33';

const seconds = (elapsed: string): number =>
  elapsed.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
/** From a mission time to seconds since the hatch opened. */
export const sinceHatch = (elapsed: string): number => seconds(elapsed) - seconds(HATCH_OPENS);

/** The upper half of Eagle leaves. */
export const LEAVES = sinceHatch('124:22:00.79');

export type ThingId = 'flag' | 'television' | 'foil' | 'seismometer' | 'reflector';

/** Something that they put up. */
interface Thing {
  id: ThingId;
  name: string;
  /** m to the north and to the west. */
  place: readonly [north: number, west: number];
  from: number;
  to: number;
}

export const things: readonly Thing[] = [
  {
    ...{ id: 'television', name: 'TV camera', place: [17, 12.5] },
    ...{ from: sinceHatch('110:02:53'), to: Infinity },
  },
  {
    ...{ id: 'foil', name: 'Solar wind foil', place: [8.5, 4] },
    ...{ from: sinceHatch('110:03:20'), to: sinceHatch('111:20:00') },
  },
  {
    ...{ id: 'flag', name: 'Flag', place: [3.5, 7.4] },
    ...{ from: sinceHatch('110:09:43'), to: Infinity },
  },
  {
    ...{ id: 'seismometer', name: 'Seismometer', place: [-28.5, -0.3] },
    ...{ from: sinceHatch('110:55:42'), to: Infinity },
  },
  {
    ...{ id: 'reflector', name: 'Mirror for lasers', place: [-21.8, 2] },
    ...{ from: sinceHatch('111:03:57'), to: Infinity },
  },
];

/** A place where one of them is by some time, and what he then looks at, both as m to the north and to the west. */
interface Stop {
  at: number;
  place: readonly [north: number, west: number];
  up?: number;
  towards: readonly [north: number, west: number];
}

export interface Walker {
  id: 'armstrong' | 'aldrin';
  name: string;
  stops: readonly Stop[];
}

const LADDER = [0, 4.7] as const;
const PORCH = [0, 3.4] as const;
const FAR_WEST = [0, 100] as const;

const stop = (
  elapsed: string,
  place: Stop['place'],
  towards: Stop['towards'],
  up?: number,
): Stop => ({ at: sinceHatch(elapsed), place, towards, up });

/** Times: NASA SP-4029, Apollo by the Numbers. */
export const walkers: readonly Walker[] = [
  {
    id: 'armstrong',
    name: 'Armstrong',
    stops: [
      stop('109:19:16', PORCH, [0, 0], 3),
      stop('109:23:28', LADDER, [0, 0], 0.4),
      stop('109:24:15', [0.4, 5.6], [0, 0]),
      stop('109:30:53', [2.6, 7.2], [0, 0]),
      stop('109:35:30', [-1.6, 9], FAR_WEST),
      stop('109:43:16', [-2.2, 8], LADDER),
      stop('109:52:19', [-0.8, 5.8], [0, 0]),
      stop('109:56:00', [2.4, 6], [17, 12.5]),
      stop('110:02:53', [17.6, 13.2], [0, 0]),
      stop('110:09:43', [4.6, 7.9], [3.5, 7.4]),
      stop('110:16:30', [4.8, 8.6], [17, 12.5]),
      stop('110:18:21', [4.8, 8.6], [17, 12.5]),
      stop('110:27:00', [-4.5, 10.5], [-6, 12]),
      stop('110:35:36', [-3, 7], [0, 3]),
      stop('110:46:36', [-6.5, 2], [0, 0]),
      stop('110:53:38', [-5.2, -5.6], [0, -1]),
      stop('110:59:00', [-19, -3], [-28.5, -0.3]),
      stop('111:03:57', [-20.8, 2.6], [-21.8, 2]),
      stop('111:12:00', [-9, 6], [-9, 9]),
      stop('111:24:00', [-1.4, 8.6], FAR_WEST),
      stop('111:33:00', [0.7, 5.9], [0, 0]),
      stop('111:35:51', LADDER, [0, 0], 0.4),
      stop('111:37:32', PORCH, [0, 0], 3),
    ],
  },
  {
    id: 'aldrin',
    name: 'Aldrin',
    stops: [
      stop('109:39:57', PORCH, [0, 0], 3),
      stop('109:41:56', PORCH, [0, 0], 2.8),
      stop('109:43:16', LADDER, [0, 0], 0.4),
      stop('109:47:00', [1.6, 6.6], FAR_WEST),
      stop('109:52:40', [0.9, 6], [0, 0]),
      stop('110:03:20', [8.7, 4.8], [8.5, 4]),
      stop('110:09:43', [2.6, 8], [3.5, 7.4]),
      stop('110:13:15', [3.2, 9.4], [17, 12.5]),
      stop('110:14:40', [10, 10.8], [17, 12.5]),
      stop('110:16:30', [2.6, 9], [17, 12.5]),
      stop('110:18:21', [2.6, 9], [17, 12.5]),
      stop('110:20:06', [9, 11], [14, 11]),
      stop('110:28:22', [7.5, 6.5], FAR_WEST),
      stop('110:34:13', [6.3, 0.8], [4.4, 0]),
      stop('110:43:00', [5.6, -4.6], [0, 0]),
      stop('110:51:00', [-3.2, -6.2], [0, 0]),
      stop('110:53:38', [-4, -4.8], [0, -1]),
      stop('110:55:42', [-27.4, -0.8], [-28.5, -0.3]),
      stop('111:04:00', [-27.4, -0.8], [-28.5, -0.3]),
      stop('111:11:00', [-7, 5.2], [-7, 8]),
      stop('111:20:00', [8.6, 4.9], [8.5, 4]),
      stop('111:27:00', [0.7, 6], [0, 0]),
      stop('111:28:00', LADDER, [0, 0], 0.4),
      stop('111:29:39', PORCH, [0, 0], 3),
    ],
  },
];

/** A walk takes no longer than this, and the rest of the time he stands where he works. */
const LONGEST_WALK = 600;
/** Share of a walk in which he turns to where he goes, and at its end to what he does there. */
const TURNS = 0.15;
/** They hopped along rather than walked: how far, and how high, m. Drawn a little longer than they were. */
const HOP = { length: 2.4, height: 0.16 };

export interface Pace {
  /** m up, to the north and to the west. */
  place: Vec3;
  /** Where he looks, as an angle from west to north, radians. */
  heading: number;
  /** Half turns of his legs since the walk began, radians: he lands on a foot whenever this is a multiple of pi. */
  stride: number;
  /** How much of a full stride he makes, 0 while he stands to 1 in the middle of a walk. */
  effort: number;
  /** Height above the ground of the rung on which he stands, m. */
  rung: number;
}

const headingTo = (from: Stop['place'], to: Stop['place']): number =>
  Math.atan2(to[0] - from[0], to[1] - from[1]);

/** From one angle to another the short way. */
const turnBy = (from: number, to: number, share: number): number => {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + gap * Math.min(1, Math.max(0, share));
};

const walkLength = (from: Stop, to: Stop): number =>
  Math.hypot(to.place[0] - from.place[0], to.place[1] - from.place[1]);

/** How far he is on the way to each next stop, 0 to 1. */
function shareOf(from: Stop, to: Stop, at: number): number {
  const time = Math.min(LONGEST_WALK, to.at - from.at);
  const s = Math.min(1, Math.max(0, 1 - (to.at - at) / time));
  return s * s * (3 - 2 * s);
}

/** Where one of them is, or null while he is inside. */
export function paceAt({ stops }: Walker, at: number): Pace | null {
  const next = stops.findIndex((one) => one.at > at);
  if (next <= 0) return null;
  const [from, to] = [stops[next - 1], stops[next]];
  const share = shareOf(from, to, at);
  const way = walkLength(from, to);
  const [a, b] = [headingTo(from.place, from.towards), headingTo(to.place, to.towards)];
  // On the ladder they went backwards, facing the lander.
  const walks = way > 0.6 && !from.up && !to.up;
  const along = walks ? headingTo(from.place, to.place) : b;
  const heading =
    share < 1 - TURNS
      ? turnBy(a, along, share / TURNS)
      : turnBy(along, b, (share - 1 + TURNS) / TURNS);
  // Whole hops, so that he stands on the ground at both ends.
  const hops = Math.max(1, Math.round(way / HOP.length));
  const stride = Math.PI * hops * share;
  // He gets going and comes to a halt within a hop.
  const effort = walks ? Math.min(1, 2.5 * way * share * (1 - share)) : 0;
  const hop = HOP.height * effort * Math.abs(Math.sin(stride));
  const mix = (p: number, q: number) => p + (q - p) * share;
  const rung = mix(from.up ?? 0, to.up ?? 0);
  return {
    place: [rung + hop, mix(from.place[0], to.place[0]), mix(from.place[1], to.place[1])],
    ...{ heading, stride, effort, rung },
  };
}

/** m between two footprints. */
const STEP = 0.7;

interface Print {
  /** When he left it. */
  at: number;
  /** m to the north and to the west. */
  place: readonly [north: number, west: number];
  heading: number;
}

/** The prints of his boots, in the order in which he left them. */
export function footprints({ stops }: Walker): Print[] {
  const prints: Print[] = [];
  let left = true;
  stops.slice(1).forEach((to, i) => {
    const from = stops[i];
    if (from.up || to.up) return;
    const way = walkLength(from, to);
    const count = Math.floor(way / STEP);
    const heading = headingTo(from.place, to.place);
    const time = Math.min(LONGEST_WALK, to.at - from.at);
    for (let k = 0; k < count; k++) {
      const share = k / count;
      const side = left ? 0.14 : -0.14;
      left = !left;
      prints.push({
        // The way of `shareOf` turned around, which is close to even in the middle.
        at: to.at - time * (1 - inverseSmooth(share)),
        place: [
          from.place[0] + share * (to.place[0] - from.place[0]) + side * Math.cos(heading),
          from.place[1] + share * (to.place[1] - from.place[1]) - side * Math.sin(heading),
        ],
        heading,
      });
    }
  });
  return prints;
}

/** Where s * s * (3 - 2 * s) is `value`. */
const inverseSmooth = (value: number): number => 0.5 - Math.sin(Math.asin(1 - 2 * value) / 3);
