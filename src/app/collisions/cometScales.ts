import {
  cometTracks,
  groundAxes,
  jupiterAxes,
  middleOfComet,
  siteOf,
} from '@/app/collisions/comet.ts';
import {
  onGround,
  pearlsAt,
  Q_SPLITS,
  strikeAt,
  thrownBack,
  TWO_GONE,
} from '@/app/collisions/cometLook.ts';
import { PULL } from '@/core/collisions/fireball.ts';
import type { CollisionView } from '@/app/collisions/index.ts';
import type { MarkSpot, ScaleSpot } from '@/app/collisions/marks.ts';
import {
  arrivals,
  CLOSEST,
  cometStory,
  type Fragment,
  fragmentById,
  fragments,
} from '@/core/collisions/comet.ts';
import { HOUR, MINUTE } from '@/core/collisions/story.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { apply } from '@/core/math/mat3.ts';
import { add, dot, length, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';

/** The Earth is 12,756 km wide at its equator. */
const EARTH_WIDE = 12_756;
const G = fragmentById('G');

/** Names and scales in the story of the comet. */
export const cometMarks = [
  { id: 'crash-comet', label: 'The comet' },
  { id: 'crash-stream', label: 'Stream of rubble' },
  { id: 'crash-chain', label: 'Pieces of the comet' },
  { id: 'crash-pieces', label: '21 pieces' },
  { id: 'crash-plume', label: 'Plume' },
  { id: 'crash-lands', label: 'The gas falls back here' },
  { id: 'crash-spot', label: 'Here piece G hit' },
  { id: 'crash-dust', label: 'Dust from the plume' },
  { id: 'crash-wave', label: 'Wave in the air' },
  { id: 'crash-belt', label: 'Dark belt of dust' },
  { id: 'crash-earth-wide', label: 'As wide as the Earth' },
  { id: 'crash-1000', label: '1000 km' },
  { id: 'crash-2000', label: '2000 km' },
  { id: 'crash-3000', label: '3000 km' },
  { id: 'crash-piece-Q', label: 'Q' },
  ...fragments.map(({ id }) => ({ id: `crash-piece-${id}`, label: id })),
];

/** Second of the story within a stage, or null in the others. */
function into(stage: string, seconds: number): number | null {
  const { id } = cometStory.stageAt(seconds);
  return id === stage ? seconds - cometStory.startOf(stage) : null;
}

/** Whether the camera sees a place on Jupiter: not over its edge. */
function faces(view: CollisionView, place: Readonly<Vec3>): boolean {
  const up = normalize([0, 0, 0], sub([0, 0, 0], place, view.body('jupiter')));
  const at = view.seen(place);
  return dot(up, at) < -0.12 * length(at);
}

export function cometSpots(view: CollisionView): { marks: MarkSpot[]; scales: ScaleSpot[] } {
  const marks: MarkSpot[] = [];
  const scales: ScaleSpot[] = [];
  const tracks = cometTracks();
  if (!tracks) return { marks, scales };
  const { moment, seconds, seen, markAngle, tdb } = view;
  const jupiter = view.body('jupiter');
  const world = (place: Readonly<Vec3>) => add([0, 0, 0], jupiter, place);
  const days = moment - CLOSEST.moment;
  const since = days / HOUR;
  const axes = jupiterAxes(tdb);
  const onJupiter = (place: Readonly<Vec3>) => world(apply([0, 0, 0], axes, place));

  if (since < 400) {
    const middle = world(middleOfComet(tracks, moment));
    const away = length(seen(middle));
    if (since < 1.5) marks.push({ id: 'crash-comet', at: middle, radius: away > 60 ? 0 : 1 });
    else if (since < 85) marks.push({ id: 'crash-stream', at: middle, radius: 0.07 * away });
  }
  if (since > 85 && moment < fragments[fragments.length - 1].hit) {
    const pearls = pearlsAt(tracks, view);
    const places = pearls.map(({ at }) => world(at));
    const [first, last] = [places[0], places[places.length - 1]].map(seen);
    const apart = Math.acos(
      Math.min(1, dot(normalize([0, 0, 0], first), normalize([0, 0, 0], last))),
    );
    // Letters when there is room for them.
    const room = apart / markAngle / Math.max(1, pearls.length);
    const told = moment > G.hit - 45 * MINUTE;
    if (room > 4) {
      pearls.forEach(({ piece, cloud }, i) =>
        marks.push({
          id: `crash-piece-${piece.id === 'Q1' && days < Q_SPLITS ? 'Q' : piece.id}`,
          at: places[i],
          radius: 0.4 * cloud,
          above: true,
        }),
      );
    } else if (!told && moment < fragments[0].hit - 0.3) {
      const id = days < TWO_GONE ? 'crash-chain' : 'crash-pieces';
      marks.push({ id, at: places[places.length >> 1], radius: 0 });
    } else {
      // Only the next one that comes.
      const next = arrivals.find(({ hit }) => hit > moment);
      const at = pearls.findIndex(({ piece }) => piece === next);
      if (at >= 0 && !told)
        marks.push({ id: `crash-piece-${next!.id}`, at: places[at], radius: 0 });
    }
  }

  const strike = strikeAt(moment, seconds);
  if (strike && !strike.slowed && strike.since > 40 && strike.since < 1000) {
    const { piece, since: flown, site } = strike;
    const local = groundAxes(piece);
    const raised = (east: number, north: number, up: number) =>
      onJupiter(add([0, 0, 0], site, apply([0, 0, 0], local, [east, north, up])));
    const [x, y] = thrownBack(piece);
    const top = Math.max(200, 12.6 * flown - (PULL / 2) * flown ** 2);
    const aside = Math.min(1500, 5 * flown);
    // Piece A hits behind the edge of Jupiter. Its plume leans away on the picture, and the name stands beyond it.
    const behind = piece !== G;
    if (!behind || (flown > 200 && flown < 960)) {
      marks.push({
        id: 'crash-plume',
        at: raised(x * aside, y * aside, top + (behind ? 1500 : 0)),
        ...{ radius: 0, above: true },
      });
    }
    if (piece === G && flown > 100) {
      // A ruler that stands next to it, on the far side as seen by the camera.
      const foot = [-900, 2600] as const;
      scales.push({
        from: raised(...foot, 0),
        to: raised(...foot, 3000),
        strength: Math.min(1, (flown - 100) / 60) * Math.min(1, (1000 - flown) / 120),
        ticks: [1000, 2000, 3000].map((high) => ({
          id: `crash-${high}`,
          at: raised(...foot, high),
        })),
      });
    }
    if (piece === G && flown > 560 && flown < 960) {
      marks.push({ id: 'crash-lands', at: raised(2600, -3600, 0), radius: 0 });
    }
  }

  const site = (piece: Fragment, east = 0, north = 0) =>
    onJupiter(onGround(siteOf(piece), east, north));
  const bullseye = into('bullseye', seconds);
  if (bullseye !== null && bullseye > 3) {
    const wave = 586 + 0.454 * (moment - G.hit) * SECONDS_PER_DAY;
    marks.push({ id: 'crash-spot', at: site(G), radius: 1300 });
    marks.push({ id: 'crash-dust', at: site(G, 6200, -7600), radius: 400 });
    marks.push({ id: 'crash-wave', at: site(G, -0.97 * wave, 0.24 * wave), radius: 200 });
    const [from, to] = [site(G, -EARTH_WIDE / 2, 10_500), site(G, EARTH_WIDE / 2, 10_500)];
    scales.push({
      ...{ from, to, strength: Math.min(1, (bullseye - 3) / 1.5) },
      ticks: [{ id: 'crash-earth-wide', at: to }],
    });
  }
  const last = fragments[fragments.length - 1].hit;
  if (moment > G.hit + 0.15 && moment < last + 14) {
    for (const piece of fragments) {
      if (piece.mark === 0 || piece.hit > moment) continue;
      const at = site(piece, 0, 1500 + 1300 * piece.mark);
      if (faces(view, at))
        marks.push({ id: `crash-piece-${piece.id}`, at, radius: 0, above: true });
    }
  }
  if (moment > last + 50 && moment < last + 230) {
    const facing = [0, 90, 180, 270]
      .map((lon) => onJupiter(siteOf({ ...G, lon, lat: -45 })))
      .sort((a, b) => length(seen(a)) - length(seen(b)))[0];
    marks.push({ id: 'crash-belt', at: facing, radius: 0 });
  }
  return { marks, scales };
}
