import { smootherstep } from '@/app/CameraRig.ts';
import {
  type Change,
  cameraWay,
  facing,
  lookingFrom,
  type ShotRow,
} from '@/app/collisions/camera.ts';
import type { CollisionCamera, CollisionMoment } from '@/app/collisions/index.ts';
import { loadedOnce } from '@/app/collisions/tracks.ts';
import { dataUrl, fetchPacked, onDemand } from '@/app/data.ts';
import { parseBreakUp } from '@/core/collisions/breakup.ts';
import {
  CLOSEST,
  cometStory,
  type Fragment,
  fragmentById,
  fragments,
  JUPITER,
} from '@/core/collisions/comet.ts';
import { parseFireball } from '@/core/collisions/fireball.ts';
import { parseTracks, placeOn, type Track } from '@/core/collisions/tracks.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, identity, type Mat3, multiply, transpose, turnBetween } from '@/core/math/mat3.ts';
import { add, cross, lerp, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodyAxes, groundNormal, groundPoint } from '@/core/orientation/index.ts';
import { ramp } from '@/core/stories/stages.ts';

/** The ways of the comet and of its pieces around Jupiter. */
export interface CometTracks {
  /** Before the break-up, and for twelve days after it. */
  whole: Track;
  /** In the order of `fragments`. */
  pieces: readonly Track[];
}
export const cometTracks = loadedOnce('comet.bin', (data): CometTracks => {
  const [whole, ...pieces] = parseTracks(data);
  return { whole, pieces };
});
export const breakUp = loadedOnce('breakup.bin', parseBreakUp);
/** The gas that a piece heats, second by second: tools/collisions/fireball.cpp. */
export const fireballFilm = onDemand('fireball.bin', async () =>
  parseFireball(await fetchPacked(dataUrl('collisions/fireball.bin'))),
);

/** From the middle of Jupiter, km on ecliptic axes. */
export const alongTrack = (track: Track, moment: number): Vec3 =>
  apply([0, 0, 0], ICRF_TO_ECLIPTIC, placeOn(track, moment, [0, 0, 0]));

const [A, G, W] = ['A', 'G', 'W'].map((id) => fragments.findIndex((one) => one.id === id));

/** From Jupiter to the comet, and later to the middle of its pieces. */
export function middleOfComet({ whole, pieces }: CometTracks, moment: number): Vec3 {
  const since = moment - CLOSEST.moment;
  const torn = ramp(since, 1.8, 10);
  const one = since < 12 ? alongTrack(whole, moment) : null;
  if (torn === 0) return one!;
  const [first, last] = [alongTrack(pieces[A], moment), alongTrack(pieces[W], moment)];
  const middle = lerp([0, 0, 0], first, last, 0.5);
  return one ? lerp([0, 0, 0], one, middle, torn) : middle;
}

/** The axes of Jupiter on a date, on ecliptic axes. */
export const jupiterAxes = (tdb: number): Mat3 => bodyAxes(JUPITER, tdb);

/** Where a piece hits, on the axes of Jupiter, km from its middle. */
export const siteOf = (piece: Fragment): Vec3 => groundPoint(JUPITER.radius, piece);
/** East, north and up there, as columns, on the axes of Jupiter. */
export function groundAxes(piece: Fragment): Mat3 {
  const up = groundNormal(JUPITER.radius, siteOf(piece));
  const east = normalize([0, 0, 0], cross([0, 0, 0], [0, 0, 1], up));
  const north = cross([0, 0, 0], up, east);
  return [east[0], north[0], up[0], east[1], north[1], up[1], east[2], north[2], up[2]];
}

const column = (axes: Readonly<Mat3>, i: 0 | 1 | 2): Vec3 => [axes[i], axes[i + 3], axes[i + 6]];
const NORTH: Readonly<Vec3> = [0, 0, 1];
const NORMAL = column(CLOSEST.axes, 2);
/** The Sun shines from this side of the orbit. */
const SUNNY_SIDE = scale([0, 0, 0], NORMAL, -1);

/** Where the camera stands around a site: degrees from north over east. The Sun is about to rise behind it. */
const SITE_VIEW = 82;

type Place = 'jupiter' | 'comet' | 'first' | 'falling' | 'piece' | 'largest';
type View =
  | 'orbit'
  | 'pass'
  | 'train'
  | 'earth'
  | 'ground'
  | 'site'
  /** From the place where piece G has hit to the whole planet, the short way. */
  | 'over';

/** Seconds of the story, told from the start of a stage. */
const at = (stage: string, seconds: number): number => cometStory.startOf(stage) + seconds;
const row = (stage: string, seconds: number, km: number, yaw: number, pitch: number): ShotRow => [
  at(stage, seconds),
  ...([km, yaw, pitch] as const),
];

const largest = fragmentById('G');
const first = fragmentById('A');
/** Longitude from which the camera looks at the southern half of Jupiter. */
const SOUTH = largest.lon + 15;

/** Seconds in which the camera goes from the site of piece G to the whole planet. */
const OVER = 3.5;

const SHOTS: readonly ShotRow[] = [
  row('captured', 0, 6.5e7, 12, 4),
  row('captured', 4.5, 3.6e7, 6, 6),
  row('captured', 8, 2.2e6, -4, 44),
  row('captured', 10.4, 8e2, -40, 74),
  row('torn-apart', 0.8, 4.4, -80, 66),
  row('torn-apart', 3.5, 4.3, -100, 42),
  row('torn-apart', 5.4, 5, -98, 32),
  row('torn-apart', 8, 8, -52, 32),
  row('torn-apart', 11, 16, -8, 22),
  row('torn-apart', 15.5, 48, -6, 12),
  row('torn-apart', 19.5, 130, -8, 10),
  row('pearls', 0, 420, -6, 12),
  row('pearls', 3.5, 4.2e3, 0, 20),
  row('pearls', 8, 9.8e4, 14, 34),
  row('pearls', 11.5, 2.1e5, 24, 40),
  row('pearls', 15, 2.1e5, 34, 42),
  row('falling-back', 2.5, 4e7, 20, 20),
  row('falling-back', 6, 3.2e7, 8, 8),
  row('falling-back', 10, 6.5e6, 0, 0),
  row('first-strike', 0, 6e5, 0, 0),
  row('first-strike', 3.8, 4.2e4, 0, 3),
  row('first-strike', 8.6, 1.7e4, -2, 5),
  row('first-strike', 13, 2.4e4, 0, 6),
  row('first-strike', 14.8, 1.2e5, 0, 3),
  row('first-strike', 16, 1.9e5, 0, 0),
  row('largest', 2, 2.5e5, 0, 0),
  row('largest', 4.2, 2.2e5, 0, 8),
  row('largest', 5.8, 1.6e4, -4, 10),
  row('largest', 7.6, 5, -14, 14),
  row('largest', 9.6, 3.6, -24, 18),
  row('largest', 11.3, 5, -16, 22),
  row('largest', 12.6, 26, -8, 20),
  row('largest', 14.2, 120, 0, 20),
  row('largest', 15.4, 150, 2, 21),
  row('largest', 17.4, 175, 4, 18),
  row('largest', 20, 235, 5, 13),
  row('largest', 23, 520, 7, 9),
  row('largest', 25, 1.0e3, 8, 7),
  row('largest', 27, 1.9e3, 9, 6),
  row('largest', 31, 6.6e3, 10, 7),
  row('largest', 36, 1.2e4, 6, 10),
  row('largest', 40, 1.7e4, 0, 18),
  row('bullseye', 4, 4e4, -10, 62),
  row('bullseye', 11, 4.6e4, -14, 66),
  row('six-days', 0, 4.8e4, -14, 66),
  row('six-days', OVER - 0.5, 2.2e5, SOUTH, -56),
  row('six-days', OVER, 2.2e5, SOUTH, -56),
  row('six-days', 15, 2.1e5, SOUTH + 40, -56),
  row('fading', 3, 1.7e5, SOUTH + 60, -36),
  row('fading', 16, 2.2e5, SOUTH + 90, -30),
];
const PLACES: readonly Change<Place>[] = [
  [0, 0, 'jupiter'],
  [at('captured', 3.5), 4.5, 'comet'],
  [at('falling-back', 1), 5, 'jupiter'],
  [at('falling-back', 9.5), 5, 'first'],
  [at('first-strike', 13.5), 4, 'jupiter'],
  [at('largest', 2.6), 2, 'falling'],
  [at('largest', 4.2), 2.2, 'piece'],
  [at('largest', 13.4), 1.6, 'largest'],
  [at('six-days', 0), 3, 'jupiter'],
];
const VIEWS: readonly Change<View>[] = [
  [0, 0, 'orbit'],
  [at('captured', 5.4), 4, 'pass'],
  [at('torn-apart', 8), 7, 'train'],
  [at('falling-back', 1), 5, 'orbit'],
  [at('falling-back', 8), 5, 'earth'],
  [at('first-strike', 13.2), 3.4, 'ground'],
  [at('largest', 1.2), 4, 'site'],
  [at('six-days', 0), 0, 'over'],
  [at('six-days', OVER), 0, 'ground'],
];

const shotAt = cameraWay(SHOTS);
const siteAxes = groundAxes(largest);

/** How far above the ground the camera looks while the fireball rises, km. */
const raised = (seconds: number): number => {
  const share = (from: number, to: number) => smootherstep(ramp(seconds, from, to));
  if (seconds < at('largest', 0))
    return 2500 * share(at('first-strike', 5), at('first-strike', 10));
  const rises =
    share(at('largest', 18), at('largest', 23)) - share(at('largest', 37), at('bullseye', 1.5));
  return 0.4 * shotAt(seconds).distance * rises;
};

/** From the middle of Jupiter, km on ecliptic axes. */
function placeOf(place: Place, { tdb, moment, seconds }: CollisionMoment): Vec3 | null {
  if (place === 'jupiter') return [0, 0, 0];
  if (place === 'comet') {
    const tracks = cometTracks();
    return tracks && middleOfComet(tracks, moment);
  }
  const site = apply([0, 0, 0], jupiterAxes(tdb), siteOf(place === 'first' ? first : largest));
  const rises = raised(seconds);
  if (rises > 0) {
    // The fireball is in the middle of the picture, and not the ground below it.
    const piece = place === 'first' ? first : largest;
    const [east, north, up] = scale([0, 0, 0], piece.from, rises);
    const over = apply([0, 0, 0], groundAxes(piece), [east, north, up]);
    return add(site, site, apply(over, jupiterAxes(tdb), over));
  }
  if (!['falling', 'piece'].includes(place) || moment > largest.hit) return site;
  const tracks = cometTracks();
  // At first halfway between the piece and the place that it falls to.
  const share = place === 'falling' ? 0.5 : 0;
  return tracks && lerp(site, alongTrack(tracks.pieces[G], moment), site, share);
}

function axesOf(view: View, now: CollisionMoment): Mat3 | null {
  const { tdb, moment, seconds, body } = now;
  const jupiter = body('jupiter');
  const pole = column(jupiterAxes(tdb), 2);
  switch (view) {
    case 'orbit':
      return lookingFrom(SUNNY_SIDE, NORTH);
    case 'pass': {
      // Jupiter is always below the comet in the picture.
      const from = placeOf('comet', now);
      return from && lookingFrom(SUNNY_SIDE, from);
    }
    case 'ground':
      return jupiterAxes(tdb);
    case 'earth':
      return lookingFrom(sub([0, 0, 0], body('earth'), jupiter), pole);
    case 'site': {
      const angle = (SITE_VIEW * Math.PI) / 180;
      const local = lookingFrom([Math.sin(angle), Math.cos(angle), 0], [0, 0, 1]);
      return multiply(multiply(jupiterAxes(tdb), siteAxes), local);
    }
    case 'over': {
      const start = at('six-days', 0);
      const [from, to] = [
        facing(axesOf('site', now)!, shotAt(start)),
        facing(jupiterAxes(tdb), shotAt(start + OVER)),
      ];
      const share = smootherstep(ramp(seconds, start, start + OVER));
      // The angles of the moment are in here already.
      return multiply(turnBetween(from, to, share), transpose(facing(identity(), shotAt(seconds))));
    }
    case 'train': {
      const tracks = cometTracks();
      if (!tracks) return null;
      const [head, tail] = [A, W].map((i) =>
        alongTrack(tracks.pieces[i], Math.max(moment, CLOSEST.moment + 1)),
      );
      const along = normalize([0, 0, 0], sub([0, 0, 0], tail, head));
      const toEarth = normalize([0, 0, 0], sub([0, 0, 0], body('earth'), jupiter));
      // The line of the pieces lies level, with the first one on the left.
      return lookingFrom(toEarth, cross([0, 0, 0], toEarth, along));
    }
  }
}

export const cometCamera: CollisionCamera = {
  shotAt,
  direction: { places: PLACES, axes: VIEWS },
  locate: (place, now) => {
    const from = placeOf(place as Place, now);
    return from && add(from, from, now.body('jupiter'));
  },
  axes: (view, now) => axesOf(view as View, now),
  closest: (seconds) => (seconds < at('pearls', 0) ? 2.2 : seconds < at('bullseye', 0) ? 3 : 400),
  farthest: 3e8,
  ready: (seconds) =>
    [cometTracks(), breakUp(), fireballFilm() || seconds < at('falling-back', 6)].every(Boolean),
  ridesOn: (seconds) => (seconds > at('first-strike', 13.2) ? 'jupiter' : null),
};

/** Turns something from the axes of the world to those of Jupiter. */
export const toJupiter = (tdb: number): Mat3 => transpose(jupiterAxes(tdb));
