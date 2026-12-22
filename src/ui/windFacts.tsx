import type { Simulation } from '@/app/Simulation.ts';
import {
  BOW_SHOCK_NOSE,
  EARTH_RADIUS_KM,
  MAGNETOPAUSE_NOSE,
  shieldAt,
} from '@/core/physics/magnetosphere.ts';
import {
  crossings,
  INTERSTELLAR_WIND,
  RIPPLE_AU,
  sizeOf,
  SOLAR_WIND,
  TAIL_SEEN_AU,
} from '@/core/physics/heliosphere.ts';
import {
  HOURLY,
  pressureIsMeasured,
  windAtEarth,
  yearlyPressure,
} from '@/core/physics/solarWind.ts';
import { type Fact, Facts } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';

const NAME = { 'voyager-1': 'Voyager 1', 'voyager-2': 'Voyager 2' } as const;

/** Both crossings of one edge, such as "94.0 au (Voyager 1), 83.7 au (Voyager 2)". */
const measured = (edge: (typeof crossings)[number]['edge']): string =>
  crossings
    .filter((crossing) => crossing.edge === edge)
    .map(({ probe, au }) => `${au.toFixed(1)} au (${NAME[probe]})`)
    .join(', ');

const SUN_FACTS: readonly Fact[] = [
  ['Speed near Earth', `${SOLAR_WIND.slowest} to ${SOLAR_WIND.fastest} km/s`],
  ['Termination shock', measured('termination-shock')],
  ['Heliopause', measured('heliopause')],
  ['Gas outside', `Comes in at ${INTERSTELLAR_WIND.speed} km/s`],
];

/** "4% larger" */
function comparedWith(size: number): string {
  const percent = Math.round(Math.abs(size - 1) * 100);
  return percent === 0 ? 'its usual size' : `${percent}% ${size > 1 ? 'larger' : 'smaller'}`;
}

export function SolarWindSection({ simulation }: { simulation: Simulation }) {
  const { tdb } = simulation.snapshot;
  const facts: readonly Fact[] = [
    ...SUN_FACTS,
    ['Wind pressure', `${yearlyPressure(tdb).toFixed(1)} nPa at the Earth`],
    ['Inner edge now', comparedWith(sizeOf('termination-shock', tdb))],
    ['Outer edge now', comparedWith(sizeOf('heliopause', tdb))],
  ];
  return (
    <>
      <Facts title="Solar wind and heliosphere" facts={facts} />
      <p>
        The edges swell and shrink with the Sun’s 11 years, one to two years after the wind changes.
        They follow{' '}
        {pressureIsMeasured(tdb)
          ? 'the pressure that spacecraft measured in those years.'
          : 'the pressure of other years here, as an example: the record covers 1964 to 2026.'}{' '}
        Sizes are compared with the average from 2009 to 2019.
      </p>
      <p>
        The two Voyagers crossed these edges, and the IBEX satellite sounded their distance in other
        directions. They are lopsided: the Sun sits near the front of the inner one, and the outer
        one is closer in the south than in the north. The shape between those directions is a fit.
      </p>
      <p>
        IBEX also found ripples on both edges, about {Math.round(RIPPLE_AU.heliopause)} to{' '}
        {RIPPLE_AU['termination-shock']} au high here. Their size is measured and their pace comes
        from a model, but where each one sits is an example. IBEX followed the tail to about{' '}
        {TAIL_SEEN_AU} au. How long it is, nobody knows.
      </p>
      <p>
        A bow shock was long expected about 230 au out. In 2012 the IBEX satellite found that the
        Sun is too slow for one, so a gentler bow wave is drawn there instead.
      </p>
    </>
  );
}

const sunward = (radii: number): string =>
  `${format.number(Math.round((radii * EARTH_RADIUS_KM) / 1000) * 1000)} km sunward`;

export function MagneticShieldSection({ simulation }: { simulation: Simulation }) {
  const { tdb } = simulation.snapshot;
  const { nose, size } = shieldAt(tdb);
  const facts: readonly Fact[] = [
    ['Wind pressure', `${windAtEarth(tdb).pressure.toFixed(1)} nPa`],
    ['Edge', sunward(nose)],
    ['Bow shock', sunward(BOW_SHOCK_NOSE * size)],
    ['Edge on a quiet day', sunward(MAGNETOPAUSE_NOSE)],
  ];
  const measured = tdb >= HOURLY.start && tdb <= HOURLY.end;
  return (
    <>
      <Facts title="Magnetic shield" facts={facts} />
      <p>
        Gusts of the solar wind push both edges in and out, and turn the whole shield like a
        windsock. {measured ? 'These are' : 'The gusts are an example for this date:'} the hours
        that spacecraft measured from 21 October to 16 November 2026
        {measured ? '.' : ', made as strong as the wind was in this year.'}
      </p>
      <p>
        The wind also raises waves along the sides, a new one about every three minutes. Their size
        is measured, but where each one sits is an example, and they are slowed down when time runs
        fast.
      </p>
    </>
  );
}
