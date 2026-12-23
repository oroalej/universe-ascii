import { visitCollision } from '@/app/actions.ts';
import type { CollisionTime } from '@/app/CollisionTime.ts';
import { alongTrack, cometTracks, jupiterAxes, middleOfComet } from '@/app/collisions/comet.ts';
import { hitSeconds, seenFireball, strikeAt } from '@/app/collisions/cometLook.ts';
import {
  asteroids,
  dartTracks,
  didymosPlace,
  toCube,
  toDart,
  toHera,
  toMoon,
} from '@/app/collisions/dart.ts';
import { momentOf } from '@/app/collisions/index.ts';
import type { PlaceView } from '@/app/placeViews.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { arrivals, CLOSEST, type Fragment, fragments, JUPITER } from '@/core/collisions/comet.ts';
import { CUBE_LEAVES, CUBE_PASSES, HERA, SEPARATION } from '@/core/collisions/dart.ts';
import { AFTER, BEFORE, dimorphosAt } from '@/core/collisions/didymos.ts';
import { PULL } from '@/core/collisions/fireball.ts';
import { HOUR, MINUTE, SECOND } from '@/core/collisions/story.ts';
import { DAYS_PER_JULIAN_YEAR, SECONDS_PER_DAY } from '@/core/constants.ts';
import { distance as between, length, type Vec3 } from '@/core/math/vec3.ts';
import { formatUtc } from '@/core/time/index.ts';
import { Card, Chapter } from '@/ui/Card.tsx';
import { COLLISION_NOTES } from '@/ui/collisionNotes.tsx';
import { type Fact, FactList, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';
import { useLive } from '@/ui/useLive.ts';

const IMPACT = 'the impact';

const anyTime = (days: number): string => format.anyTime(days / DAYS_PER_JULIAN_YEAR);

/** "40 seconds after piece G hits" */
function near(days: number, what: string): string {
  if (Math.abs(days) < 2e-5 * SECOND)
    return what === IMPACT ? 'the moment of the impact' : `at the moment that ${what}`;
  return `${anyTime(days)} ${days < 0 ? 'before' : 'after'} ${what}`;
}

/** Events that a story tells time from while they are close: when, and for how long before and after. */
const TOLD_FROM: Readonly<
  Record<'comet' | 'dart', readonly (readonly [when: number, range: number, what: string])[]>
> = {
  comet: [
    [CLOSEST.moment, 1.5, 'it passes Jupiter'],
    ...fragments
      .filter(({ id }) => id === 'A' || id === 'G')
      .map(({ id, hit }) => [hit, 2 * HOUR, `piece ${id} hits`] as const),
  ],
  dart: [
    [SEPARATION, 0.5, 'it leaves the rocket'],
    [CUBE_LEAVES, 2 * MINUTE, 'LICIACube leaves'],
    [0, 3, IMPACT],
  ],
};

/** When it is: "73 minutes before the impact", or the date. */
export function collisionMoment({
  story,
  moment,
  tdb,
}: Pick<CollisionTime, 'story' | 'moment' | 'tdb'>): string {
  const close = TOLD_FROM[story.id].find(([when, range]) => Math.abs(moment - when) < range);
  if (close) return format.capitalised(near(moment - close[0], close[2]));
  return `${format.date(tdb)}, ${formatUtc(tdb).slice(11, 16)} UTC`;
}

/** One for each story, as the views of one card. */
const COLLISION_VIEWS: readonly PlaceView[] = [
  { id: 'comet', label: 'Comet and Jupiter' },
  { id: 'dart', label: 'DART and Dimorphos' },
].map(({ id, label }) => ({
  ...{ id, label },
  go: (simulation) => visitCollision(simulation, id as 'comet' | 'dart'),
}));

const km = (value: number): string =>
  value < 0.95 ? `${format.rough(value * 1000)} metres` : `${format.magnitude(value)} km`;

/** km/s, from two places half a step apart. */
function speedOf(place: (moment: number) => readonly number[], moment: number, step: number) {
  const [from, to] = [place(moment - step / 2), place(moment + step / 2)];
  return Math.hypot(...to.map((value, i) => value - from[i])) / (step * SECONDS_PER_DAY);
}

/** "18 Jul 1994, 07:33 UTC" */
const seenAt = ({ seen }: Fragment): string => {
  const [date, time] = seen.split('T');
  return `${Number(date.slice(8))} July 1994, ${time.slice(0, 5)} UTC`;
};

/** Density of the comet in the computation of its break-up, kg/km3, and the constant of gravity, km3/kg/s2. */
const [DENSITY, GRAVITY] = [550e9, 6.674e-20];
/** How hard Jupiter pulls a loose comet apart, in units of its own gravity at its surface. */
const pulledApart = (away: number): number =>
  (2 * JUPITER.gm!) / away ** 3 / ((4 / 3) * Math.PI * GRAVITY * DENSITY);

/** From the middle of Jupiter to its clouds below a place: less near the poles. */
function cloudsBelow(place: Readonly<Vec3>, tdb: number): number {
  const pole = jupiterAxes(tdb);
  const { equatorial, polar } = JUPITER.radius;
  const up = (place[0] * pole[2] + place[1] * pole[5] + place[2] * pole[8]) / length(place);
  return 1 / Math.sqrt((1 - up ** 2) / equatorial ** 2 + up ** 2 / polar ** 2);
}

/** From when on the first piece is followed instead of the middle of them all: days before its impact. */
const FIRST_LEADS = 70;

function cometFacts({ moment, seconds, tdb }: CollisionTime): Fact[] {
  const tracks = cometTracks();
  if (!tracks) return [];
  type Way = (at: number) => Vec3;
  const height = (way: Way) => km(length(way(moment)) - cloudsBelow(way(moment), tdb));
  const speed = (way: Way): Fact => ['Speed', `${format.rough(speedOf(way, moment, SECOND))} km/s`];
  const flightOf = (piece: Fragment): Fact[] => {
    const way: Way = (at) => alongTrack(tracks.pieces[fragments.indexOf(piece)], at);
    return [[`Piece ${piece.id}`, `${height(way)} above the clouds`], speed(way)];
  };
  const fallen = arrivals.filter(({ hit }) => hit <= moment);
  const strike = strikeAt(moment, seconds);
  if (strike && !strike.slowed && strike.since > 0) {
    const { piece, since } = strike;
    const { kelvin } = seenFireball(since);
    const rising = 12.6 * since - (PULL / 2) * since ** 2;
    const falls = since > 12.6 / PULL;
    return [
      ['Piece', piece.id],
      since < 75 && ['Fireball', `${format.magnitude(kelvin)} K`],
      since < 990 && ['Plume', `${falls ? 'falling back, ' : ''}up to ${km(rising)} high`],
      ['Light reached the Earth', seenAt(piece)],
    ];
  }
  if (fallen.length > 0) {
    const last = fallen[fallen.length - 1];
    const next = arrivals[fallen.length];
    if (next && next.hit - moment < 1.5 * HOUR) {
      return [
        ...flightOf(next),
        ['Pieces that hit', `${fallen.length} of ${arrivals.length}`],
        ['The last one', `${last.id}, ${anyTime(moment - last.hit)} ago`],
      ];
    }
    return [
      ['Pieces that hit', `${fallen.length} of ${arrivals.length}`],
      ['The last one', `${last.id}, ${anyTime(moment - last.hit)} ago`],
      ['Light reached the Earth', seenAt(last)],
      next && ['The next one', `${next.id}, in ${anyTime(next.hit - moment)}`],
    ];
  }
  const since = moment - CLOSEST.moment;
  const place = (at: number) => middleOfComet(tracks, at);
  const away = length(place(moment));
  const { pieces } = tracks;
  const ends =
    since > 40 && [pieces[0], pieces[pieces.length - 1]].map((track) => alongTrack(track, moment));
  const pulled = pulledApart(away);
  return [
    ...(moment > arrivals[0].hit - FIRST_LEADS
      ? flightOf(arrivals[0])
      : ([['Above the clouds', height(place)], speed(place)] as const)),
    pulled > 0.05 && [
      'Stretched by Jupiter',
      `${format.rough(pulled)} times its own gravity, if half as dense as water`,
    ],
    ends && ['First to last piece', km(between(ends[0], ends[1]))],
    ends && ['Until the first strike', anyTime(fragments[0].hit - moment)],
  ];
}

/** One pixel of DART's telescope, radians: 5.5 cm from 11.2 km away. */
const PIXEL = 5.5e-5 / 11.2;

function dartFacts(time: CollisionTime, simulation: Simulation): Fact[] {
  const { moment, story, seconds } = time;
  const tracks = dartTracks();
  if (!tracks || !asteroids()) return [];
  const { id: stage } = story.stageAt(seconds);
  const since = moment * SECONDS_PER_DAY;
  const moon = toMoon(moment);
  const dart = (at: number) => toDart(tracks, at);
  const left = moment < 0 ? between(dart(moment), moon) : 0;
  const slower = Math.abs(1 / time.clockRate);
  const pace: Fact = time.playing &&
    slower > 1.3 && ['Slow motion', `${format.magnitude(slower)} times slower`];
  const now = momentOf(simulation);
  const toEarth = between(now.body('earth'), didymosPlace(tracks, now));

  switch (stage) {
    case 'launch':
      return [
        ['Weight at launch', '610 kg, fuel included'],
        ['Solar arrays', '2, each 8.5 m long and 2.3 m wide'],
        ['Rocket', 'Falcon 9, from Vandenberg'],
      ];
    case 'way':
    case 'pair':
    case 'cube':
      return [
        left > 0 && ['To Didymos', km(left)],
        ['From the Earth to Didymos', km(toEarth)],
        stage === 'pair' && ['From middle to middle', `${BEFORE.away.toFixed(2)} km`],
        moment > CUBE_LEAVES && [
          'LICIACube has moved away',
          km(between(toCube(tracks, moment), dart(moment))),
        ],
        pace,
      ];
    case 'alone':
    case 'last-pictures':
      return [
        left > 0 && ['To Dimorphos', km(left)],
        ['Speed', '6.14 km/s'],
        left > 0 && ['One pixel shows', pixel(left * PIXEL * 1000)],
        ['A signal to the Earth takes', '38 seconds'],
      ];
    case 'impact':
      return [
        left > 0 && ['To the ground', km(-since * 6.1449)],
        left > 0 && ['Weight', '579 kg'],
        left > 0 && ['Speed', '6.14 km/s'],
        left > 0 && ['Way in', '73° from the ground'],
        ['Energy', '11 billion joules'],
        left === 0 && ['Dimorphos slows by', '2.6 mm per second'],
        left === 0 && ['Seen on the Earth', '38 seconds later'],
        pace,
      ];
    case 'cone': {
      const cube = between(toCube(tracks, moment), moon);
      const passes = moment - CUBE_PASSES;
      return [
        ['Dust seen by LICIACube', 'up to about 500 metres per second'],
        ['LICIACube', `${km(cube)} away`],
        ['Its closest pass', passes < 0 ? `in ${anyTime(passes)}` : `${anyTime(passes)} ago`],
        ['Seen on the Earth', '38 seconds later'],
        pace,
      ];
    }
    case 'tail':
      return [
        ['Thrown out', '6 to 64 million kg, by different studies'],
        ['Brighter than before', '8 to 10 times at the start'],
        ['Tail', moment < 3 * HOUR ? 'not yet' : moment < 2 ? 'growing' : 'over 10,000 km long'],
      ];
    case 'orbit': {
      const [here, without] = [dimorphosAt(moment), dimorphosAt(moment, false)];
      return [
        ['One orbit before', '11 h 55 min 17 s'],
        ['One orbit now', '11 h 22 min 3 s'],
        ['Apart from where it would be', km(between(here, without))],
        ['Average distance', `${AFTER.away.toFixed(2)} km, was ${BEFORE.away.toFixed(2)} km`],
      ];
    }
    case 'hera-way':
      return moment < HERA.leaves
        ? [['Hera', 'not launched yet']]
        : [
            ['Weight with full tanks', '1214 kg'],
            ['On its way for', anyTime(moment - HERA.leaves)],
          ];
    default:
      return [
        ['Planned distance of Hera', km(length(toHera(tracks, moment)))],
        ['First pictures of the crater', 'November 2026'],
        ['Depth of the crater', 'not published yet'],
        ['One turn of Dimorphos', 'not published yet'],
      ];
  }
}

/** "5.5 cm", "3.1 metres" */
const pixel = (metres: number): string =>
  metres < 1 ? `${format.rough(metres * 100)} cm` : `${format.rough(metres)} metres`;

const MARK_NAMES: readonly (readonly [size: number, name: string])[] = [
  [3, 'a mark wider than the Earth'],
  [1.5, 'a large mark'],
  [1, 'a small mark'],
  [0, 'no mark found'],
];

/** The times of these impacts come from the orbits alone. */
const CALCULATED = ['F', 'P1', 'P2', 'T', 'U'];

/** The pieces of the comet: when the light of each impact got here, and what it left. */
function Pieces({ time, simulation }: { time: CollisionTime; simulation: Simulation }) {
  const { moment } = time;
  const last = arrivals.filter(({ hit }) => hit <= moment).at(-1);
  return (
    <MomentList
      moments={arrivals.map((piece) => ({
        id: piece.id,
        title: `Piece ${piece.id}`,
        detail: `${seenAt(piece)}${CALCULATED.includes(piece.id) ? ', calculated' : ''}: ${
          MARK_NAMES.find(([size]) => piece.mark >= size)![1]
        }`,
        current: piece === last,
        go: () =>
          visitCollision(
            simulation,
            'comet',
            Math.max(0, hitSeconds[fragments.indexOf(piece)] - 0.4),
          ),
      }))}
    />
  );
}

/** What hits what, what is known about it, and what is computed or a sketch. */
export function CollisionInspector() {
  const simulation = useLive();
  const { collision } = simulation;
  const { story, seconds } = collision;
  const { id, title, stages, stageStarts } = story;
  const stage = story.stageAt(seconds);
  const { kind, more, real, sources } = COLLISION_NOTES[id];
  const facts = id === 'comet' ? cometFacts(collision) : dartFacts(collision, simulation);
  return (
    <Card title={title} kind={kind} views={COLLISION_VIEWS} view={id}>
      <h3>{stage.name}</h3>
      <p>{stage.text}</p>
      <FactList facts={facts} />
      {more}
      {id === 'comet' && (
        <Chapter title="All 21 pieces">
          <Pieces time={collision} simulation={simulation} />
          <p className="muted">
            The times are those at which light from the impacts reached the Earth. Sixteen follow
            from what was observed, and five were calculated from the orbits. Nobody reported an
            impact of F, P1, P2 or T. The letters I and O were not used. Two more pieces, J and M,
            were seen in spring 1993 and were gone in Hubble’s pictures of July.
          </p>
        </Chapter>
      )}
      <Chapter title="Stages">
        <MomentList
          moments={stages.map((one, i) => ({
            id: one.id,
            title: one.name,
            detail: collisionMoment({
              story,
              moment: one.start,
              tdb: story.dateAt(stageStarts[i]),
            }),
            current: one.id === stage.id,
            go: () => visitCollision(simulation, id, stageStarts[i]),
          }))}
        />
      </Chapter>
      <Chapter title="What is real here">
        {real}
        <Sources sources={sources} />
      </Chapter>
    </Card>
  );
}
