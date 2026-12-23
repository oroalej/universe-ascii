import { alongTrack, type CometTracks, middleOfComet, siteOf } from '@/app/collisions/comet.ts';
import type { CollisionMoment } from '@/app/collisions/index.ts';
import { CLOSEST, cometStory, type Fragment, fragments, JUPITER } from '@/core/collisions/comet.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import {
  addScaled,
  cross,
  distance,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';

/** How the pieces of the comet look at a moment, and what their impacts do. */

/** Radius of the cloud of dust around a piece, and length of its tail, km: Weaver et al. 1994 and Hahn & Rettig 2000. */
const CLOUD = { radius: 2000, tail: 100_000 };
/** The tail does not grow as fast as the chain: share of the length of the chain. */
const SHARES = { radius: 0.013, tail: 0.6 };
/** Two pieces that were gone by July 1993, and one that faded early in 1994. Days from the closest pass. */
const FADES: Readonly<Record<string, readonly [from: number, to: number]>> = {
  J: [285, 370],
  M: [285, 370],
  P1: [540, 660],
};

/**
 * Pieces that came off piece Q only later, in days from the closest pass: P late in December 1992, and Q2 around 12 April
 * 1993, by Sekanina 1996. When P became two is not known, only that it was before January 1994.
 */
const SPLITS: Readonly<Record<string, number>> = { P1: 175, P2: 175, Q2: 279 };
/** From when on Q has the name Q1, and from when on the 21 pieces are left that arrived. Days from the closest pass. */
export const [Q_SPLITS, TWO_GONE] = [SPLITS.Q2, FADES.J[1]];

export interface Pearl {
  piece: Fragment;
  /** From the middle of Jupiter, km on ecliptic axes. */
  at: Vec3;
  /** From there to the end of its tail. */
  tail: Vec3;
  /** Radius of its cloud, km. */
  cloud: number;
  /** 0 to 1. */
  light: number;
  /** How far Jupiter has drawn it out just before the end, 0 to 1. */
  drawn: number;
}

/** All pieces that have not hit Jupiter yet. */
export function pearlsAt({ pieces }: CometTracks, { moment, body }: CollisionMoment): Pearl[] {
  const since = moment - CLOSEST.moment;
  const places = pieces.map((track) => alongTrack(track, moment));
  const away = normalize([0, 0, 0], sub([0, 0, 0], body('jupiter'), body('sun')));
  const long = distance(places[0], places[places.length - 1]);
  const radius = Math.min(CLOUD.radius, SHARES.radius * long);
  const tail = Math.min(CLOUD.tail, SHARES.tail * long);
  return fragments.flatMap((piece, i) => {
    if (moment >= piece.hit) return [];
    const at = places[i];
    const fades = FADES[piece.id];
    const apart = SPLITS[piece.id];
    const shown = apart === undefined ? 1 : ramp(since, apart, apart + 25);
    const left = shown * (fades ? 1 - ramp(since, ...fades) : 1);
    if (left === 0) return [];
    // Shortly before the end, the pull of Jupiter draws the cloud out along the way, and it gets thin.
    const near = length(at);
    const drawn = 1 - ramp(Math.log(near), Math.log(1.2e5), Math.log(3.5e6));
    const next = alongTrack(pieces[i], moment + 1e-3);
    const back = normalize([0, 0, 0], sub([0, 0, 0], at, next));
    const mixed = addScaled([0, 0, 0], scale([0, 0, 0], away, 1 - drawn), back, drawn);
    const way = normalize(mixed, mixed);
    const slim = 1 - 0.95 * drawn;
    return {
      ...{ piece, at, drawn, cloud: radius * slim },
      tail: scale([0, 0, 0], way, tail * (1 - 0.97 * drawn)),
      light: left * (0.45 + 0.183 * (piece.light || 0.8)),
    };
  });
}

/**
 * The comet before it broke up, for a camera from which the pile of rubble is too small to see. Nobody saw it then: how
 * bright it was, and whether it had a tail, is not known.
 * @param mark size of one mark of the picture there, km
 */
export function wholeComet(
  tracks: CometTracks,
  { moment, body }: CollisionMoment,
  mark: number,
): Pearl[] {
  const light = ramp(Math.log10(mark), -0.3, 0.7);
  if (light === 0) return [];
  const away = normalize([0, 0, 0], sub([0, 0, 0], body('jupiter'), body('sun')));
  return [
    {
      ...{ piece: fragments[0], at: middleOfComet(tracks, moment), light, drawn: 0 },
      ...{ cloud: 2.6 * mark, tail: scale([0, 0, 0], away, 12 * mark) },
    },
  ];
}

/** Seconds into the story at which each piece hits. */
export const hitSeconds: readonly number[] = fragments.map(({ hit }) => {
  let [low, high] = [0, cometStory.seconds];
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (cometStory.valueAt(middle) < hit) low = middle;
    else high = middle;
  }
  return low;
});

/** Seconds of the story that the explosion of a piece takes where days fly by: longer than in reality. */
const SHOWN = 1.1;
/** After so many seconds everything has fallen back. */
export const FALLEN = 1500;
/** These two are told at length. */
const TOLD = ['A', 'G'];

export interface Strike {
  piece: Fragment;
  /** Seconds since it hit, as they are drawn. Negative just before. */
  since: number;
  /** Whether it is drawn slower than the clock runs. */
  slowed: boolean;
  /** On the axes of Jupiter, km from its middle. */
  site: Vec3;
}

/** The impact that is under way, if there is one. */
export function strikeAt(moment: number, seconds: number): Strike | null {
  for (let i = fragments.length - 1; i >= 0; i--) {
    const piece = fragments[i];
    const told = TOLD.includes(piece.id);
    // Hubble found no trace of these, and J and M had vanished long before.
    if (!told && piece.mark === 0) continue;
    const past = seconds - hitSeconds[i];
    const since = told ? (moment - piece.hit) * SECONDS_PER_DAY : (past / SHOWN) ** 1.6 * 1100;
    if (told ? since < -60 || since > FALLEN : past < 0 || past > SHOWN) continue;
    return { piece, since, slowed: !told, site: siteOf(piece) };
  }
  return null;
}

/** Straight up from the ground where a piece hits, and back along its way. On axes east, north and up. */
export const thrownBack = ({ from: [x, y] }: Fragment): Vec3 => {
  // The plume leaned back by about 30 degrees: Boslough et al. 1995.
  const side = Math.hypot(x, y);
  return normalize([0, 0, 0], [(0.5 * x) / side, (0.5 * y) / side, 0.866]);
};

/**
 * How hot the fireball is, K, and how wide, km, seconds after the impact: what Galileo saw of piece G, Carlson et al.
 * 1997.
 */
const FIREBALL: readonly (readonly [seconds: number, kelvin: number, km: number])[] = [
  [0, 7800, 6.5],
  [5, 5500, 7],
  [10, 3000, 25],
  [20, 2200, 40],
  [35, 1500, 80],
  [75, 900, 190],
  [180, 600, 420],
];
export function fireballAt(seconds: number): { kelvin: number; km: number } {
  const after = FIREBALL.findIndex(([at]) => at > seconds);
  if (after === 0) return { kelvin: FIREBALL[0][1], km: FIREBALL[0][2] };
  const [to, from] = [FIREBALL.at(after)!, FIREBALL.at(after === -1 ? -1 : after - 1)!];
  const share = ramp(seconds, from[0], to[0] === from[0] ? from[0] + 1 : to[0]);
  const between = (a: number, b: number) => a * (b / a) ** share;
  return { kelvin: between(from[1], to[1]), km: between(from[2], to[2]) };
}

/** Pull of Jupiter at the clouds near 44 degrees south, km/s2: NASA fact sheet, 24.8 m/s2 at the equator. */
export const PULL = 0.0255;
/** Radius of the ground around an impact, km. */
export const GROUND = JUPITER.radius.mean;
/** How far out the plume can be after so many seconds, km. */
export function plumeEdge(seconds: number): number {
  const side = 14 * seconds;
  const high = 14 * seconds - 0.5 * PULL * seconds ** 2;
  return Math.hypot(0.92 * side, Math.max(high, 0.35 * side, 0)) + 40;
}

/** East of a place on Jupiter at an equal latitude, for scales: km along the ground from a site. */
export function onGround(site: Readonly<Vec3>, east: number, north: number): Vec3 {
  const up = normalize([0, 0, 0], site);
  const e = normalize([0, 0, 0], cross([0, 0, 0], [0, 0, 1], up));
  const n = cross([0, 0, 0], up, e);
  const out = addScaled([0, 0, 0], site, e, east);
  addScaled(out, out, n, north);
  return scale(out, out, length(site) / length(out));
}
