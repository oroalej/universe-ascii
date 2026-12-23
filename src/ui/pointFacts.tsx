import { focusBody, visitPoints } from '@/app/actions.ts';
import {
  hasPoints,
  lapDays,
  massShare,
  pairFrame,
  type PointBody,
  pointsOf,
  pointSystem,
  type PointView,
} from '@/app/lagrange.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodies, bodyById } from '@/core/bodies/index.ts';
import { DAYS_PER_JULIAN_YEAR, TAU } from '@/core/constants.ts';
import { driftTime } from '@/core/gravity/lagrange.ts';
import { useSettings } from '@/state/settings.ts';
import { Chapter } from '@/ui/Card.tsx';
import { type Fact, Facts, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';
import { MomentList } from '@/ui/MomentList.tsx';

const VIEW_NAMES: Partial<Record<PointView, string>> = { all: 'All five', near: 'Next to it' };

/** What was found there, and what is only an example. */
const NOTES: Record<PointBody, readonly string[]> = {
  earth: [
    'Nothing stays at L1 or L2 by itself, so the craft circle the points on wide loops and fire their engines a little every few weeks or months. The light blue grains show what happens without engines: they are examples, let go at rest next to the points and then left to the pull of the Sun and the Earth.',
    'L1 always has the Sun in front of it and the whole day side of the Earth behind. From L2 the Sun, the Earth and the Moon are all on the same side, so one sunshield keeps a telescope cold. L3 hides behind the Sun, and no spacecraft has ever used it.',
    'Two asteroids swing around L4. No Trojan is known around L5, where the spacecraft Hayabusa2 looked for some in April 2018. OSIRIS-REx had searched around L4 in February 2017.',
  ],
  moon: [
    'The Moon is light enough for things to stay around L4 and L5, if only it and the Earth pulled. The orange grains there are examples of that. In truth the Sun disturbs them. Faint clouds of dust were reported there in 1961 and again in 2018, but not everybody is convinced: the spacecraft Hiten passed through both places and counted no extra dust.',
    'The green loop is a halo orbit around L2. From one of this kind the Chinese relay satellite Queqiao has seen the far side of the Moon and the Earth at the same time since June 2018. The yellow one brings a craft close to one pole of the Moon every 6.6 days. The small satellite CAPSTONE tried out an orbit of this kind from November 2022 on. Both loops come from a list of ideal orbits by JPL, and show no real spacecraft.',
  ],
  mars: [
    'Most of the known Trojans of Mars follow behind it, around L5. The largest is Eureka, and most of the others seem to be pieces of it. The loops are the real paths of these asteroids over one Martian year, as they look when you turn with the planet.',
  ],
  jupiter: [
    'More than 15,000 asteroids are known here, more than at all other planets together. This view has the 491 with the best known orbits, and four with a card of their own. Those ahead are named after the Greeks of the Trojan War, those behind after the Trojans, apart from Hektor and Patroclus, who were named too early.',
    'Turning with the planet, each asteroid draws a loop in one lap of Jupiter, because its orbit is tilted and a little oval. The loops of the brightest ones are drawn. The whole loop drifts slowly around the point and is back after about 150 years. Speed the clock up to see it.',
    'Lucy arrives at the Greek camp in August 2027. It is on its real path here.',
  ],
  saturn: [
    'Only one Trojan of Saturn is known, 2019 UO14. The pull of Jupiter does not let them stay for long. Two of its moons, Tethys and Dione, have small moons as Trojans of their own, which are not shown here.',
  ],
  uranus: [
    'Two Trojans of Uranus are known, 2011 QF99 and 2014 YX49. The second is only a guest that will leave again.',
  ],
  neptune: [
    'Few Trojans of Neptune are known because they are so far away and faint. By estimates, the large ones outnumber those of Jupiter. They are named after the Amazons of Greek myths.',
  ],
};

/** Who was there before, or is there without a path that is public. */
const VISITORS: readonly Fact[] = [
  ['ISEE-3', 'First at L1, 1978 to 1982'],
  ['WMAP', 'First telescope to work at L2, 2001 to 2010'],
  ['Genesis', 'Caught solar wind at L1, 2001 to 2004'],
  ['Herschel and Planck', 'At L2, 2009 to 2013'],
  ['LISA Pathfinder', 'At L1, 2016 and 2017'],
  ['Gaia', 'At L2, left in March 2025'],
  ['Spektr-RG', 'At L2 since 2019, not drawn'],
  ['Aditya-L1', 'At L1 since January 2024, not drawn'],
  ['SOLAR-1', 'At L1 since January 2026, not drawn'],
];

const SOURCES: Record<'all' | 'earth' | 'moon' | 'trojans', readonly string[]> = {
  all: [
    'Points and gravity map: Murray & Dermott 1999, Solar System Dynamics, chapter 3',
    'Masses: JPL DE440 (Park et al. 2021)',
  ],
  earth: [
    'Paths of the spacecraft: JPL Horizons',
    'Earlier and other visitors: Wikipedia, List of objects at Lagrange points',
  ],
  moon: [
    'Halo orbits: JPL Three-Body Periodic Orbit Catalog',
    'Dust: Slíz-Balogh et al. 2019, MNRAS 482, 762; Wikipedia, Kordylewski cloud',
    'Queqiao, CAPSTONE: Wikipedia, List of objects at Lagrange points, CAPSTONE',
  ],
  trojans: [
    'Orbits: JPL Small-Body Database, followed from 1800 to 2200 with ASSIST',
    'Numbers and names: Wikipedia, Jupiter trojan, Neptune trojan, Mars trojan, Trojan (celestial body)',
  ],
};
const sourcesOf = (id: PointBody): readonly string[] => [
  ...SOURCES.all,
  ...(id === 'moon' ? SOURCES.moon : SOURCES.trojans),
  ...(id === 'earth' ? SOURCES.earth : []),
];

/** Days in which something near an unstable point gets e times further away from it. */
const driftDays = (simulation: Simulation, id: PointBody, point: 'L1' | 'L2' | 'L3'): number =>
  (driftTime(massShare(id), point) / TAU) * lapDays(simulation, id);

function distanceFacts(simulation: Simulation, id: PointBody): Fact[] {
  const frame = pairFrame(simulation, id, simulation.snapshot.tdb);
  if (!frame) return [];
  const { L1, L2 } = pointsOf(id);
  const name = bodyById(id)!.name;
  const from = id === 'moon' ? 'the Moon' : id === 'earth' ? 'the Earth' : name;
  const third = id === 'moon' ? 'the Earth' : 'the Sun';
  const drift = driftDays(simulation, id, 'L2');
  const group = simulation.trojans.data?.groups.find(({ planet }) => planet === id);
  const named = pointSystem(id).named.length;
  return [
    ['L1', `${format.distance((1 - L1[0]) * frame.distance)} from ${from}, towards ${third}`],
    ['L2', `${format.distance((L2[0] - 1) * frame.distance)} from ${from}, on the far side`],
    ['L3', `Behind ${third}`],
    ['L4 and L5', `${format.distance(frame.distance)} away, 60° ahead and behind`],
    [
      'Errors grow threefold',
      `in ${drift < 1000 ? format.roughDuration(drift * 1.1) : `${format.rough((drift * 1.1) / DAYS_PER_JULIAN_YEAR)} years`} at L1 and L2`,
    ],
    group !== undefined && [
      'Trojans shown',
      `${group.ahead + group.behind + named}, with ${group.ahead} ahead and ${group.behind} behind`,
    ],
  ];
}

/** Craft that are at L1 or L2 on the date. */
function CraftThere({ simulation }: { simulation: Simulation }) {
  const there = bodies.filter(
    ({ id, spacecraft }) => spacecraft?.lagrangePoint && simulation.snapshot.get(id),
  );
  const earth = simulation.snapshot.get('earth');
  if (there.length === 0 || !earth) return null;
  return (
    <section>
      <h4>There on this date</h4>
      <MomentList
        moments={there.map(({ id, name, spacecraft, summary }) => ({
          id,
          title: name,
          aside: spacecraft!.lagrangePoint,
          detail: summary,
          go: () => focusBody(simulation, id),
        }))}
      />
    </section>
  );
}

/** The Lagrange points of a body; nothing for bodies without any worth a visit. */
export function PointSection({ simulation, id }: { simulation: Simulation; id: string }) {
  const chosen = useSettings(({ points }) => points);
  if (!hasPoints(id)) return null;
  const { views } = pointSystem(id);
  const offered = Object.keys(views) as PointView[];
  const big = id === 'moon' ? 'the Earth' : 'the Sun';
  const small = id === 'moon' ? 'the Moon' : id === 'earth' ? 'the Earth' : bodyById(id)!.name;
  return (
    <Chapter id="points" title="Lagrange points">
      {offered.length > 1 && (
        <div className="button-row" role="group" aria-label="Which points">
          {offered.map((view) => (
            <button
              key={view}
              type="button"
              className="button"
              aria-pressed={view === chosen}
              onClick={() => visitPoints(simulation, id, view)}
            >
              {VIEW_NAMES[view] ?? view}
            </button>
          ))}
        </div>
      )}
      <Facts facts={distanceFacts(simulation, id)} />
      <p>
        At five places the pull of {big}, the pull of {small} and the swing of the orbit cancel out.
        Something put there goes around {big} in step with {small} and seems to stand still.
      </p>
      <p>
        The picture turns with {small}. The lines are a map, like the lines of height on a map for
        hikers: orange is high, blue is low. L1, L2 and L3 are passes between two valleys, and
        whatever is there rolls off sooner or later. L4 and L5 are hilltops, and yet things stay:
        the turning bends the way of whatever starts to roll, and leads it around the top.
      </p>
      {NOTES[id].map((text) => (
        <p key={text}>{text}</p>
      ))}
      {id === 'earth' && (
        <>
          <CraftThere simulation={simulation} />
          <Facts title="Others" facts={VISITORS} />
          <p className="muted">
            JPL plans some of these paths only a few days ahead. So the view next to the Earth may
            start up to half a year back, to show whole loops.
          </p>
        </>
      )}
      <Sources sources={sourcesOf(id)} />
    </Chapter>
  );
}
