import type { Simulation } from '@/app/Simulation.ts';
import { isShielded, shieldNow } from '@/app/winds.ts';
import { bodyById } from '@/core/bodies/index.ts';
import {
  crossings,
  INTERSTELLAR_WIND,
  RIPPLE_AU,
  sizeOf,
  SOLAR_WIND,
  TAIL_SEEN_AU,
} from '@/core/physics/heliosphere.ts';
import { isBare } from '@/core/physics/planetFields.ts';
import { type ShieldedPlanet, usualShields } from '@/core/physics/planetShields.ts';
import { HOURLY, pressureIsMeasured, yearlyPressure } from '@/core/physics/solarWind.ts';
import { Chapter } from '@/ui/Card.tsx';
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
    <Chapter id="heliosphere" title="Solar wind and heliosphere">
      <Facts facts={facts} />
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
        A bow shock was long expected about 230 au out. In 2012 the team of the IBEX satellite found
        that the Sun is too slow for one, so a gentler bow wave is drawn there instead. Others still
        expect a shock, so this is not settled.
      </p>
    </Chapter>
  );
}

/** On the side of the Sun, such as "65,000 km from the centre". */
const standoff = (id: ShieldedPlanet, radii: number): string => {
  const km = radii * bodyById(id)!.radius.equatorial;
  const steps = km > 1e6 ? 1e5 : km > 20_000 ? 1000 : 100;
  return `${format.number(Math.round(km / steps) * steps)} km from the centre`;
};

/** What moves the shield of each planet apart from the gusts. */
const RHYTHMS: Record<Exclude<ShieldedPlanet, 'earth'>, string> = {
  mercury:
    'Close to the Sun the wind is strongest, and the orbit is so stretched that the shield also shrinks and grows once in 88 days. Waves run down its evening side, one every 10 to 40 seconds. Their height is an estimate, and they are slowed down when time runs fast.',
  venus:
    'The upper air stops the wind here, not a magnetic field. Gusts hardly move this shock. It turns with the wind like a windsock, and in the years when the Sun is active it stands up to 12% further out.',
  mars: 'The upper air stops the wind here, not a magnetic field. Sunlight matters more than gusts: it makes the air swell, so the shock stands about 11% further out when Mars is closest to the Sun, and a little further in active years.',
  jupiter:
    'This shield is so large that the wind needs about three hours to pass its front, so it only follows slower changes. The real edge is often some 25 radii off from what the wind alone would do, in part because of what goes on inside. That is not shown.',
  saturn:
    'It also beats like a heart: once per turn of 10.75 hours the edge moves out and back by a tenth of its distance. When it does so is an example. Waves run down its sides, one every three to five hours.',
  uranus:
    'The field is tilted so far that the sides of the shield open and close once per turn of 17 hours. How far comes from a computer model. Voyager 2 came past on a day when the wind had squeezed it to 17 radii.',
  neptune:
    'Voyager 2 saw the bow shock move in from 38.5 to 34.5 radii as a magnetic pole turned towards the Sun, so the shield shrinks and grows with each turn of 16 hours. A later computer model finds the opposite, so this is not settled.',
};

/** The magnetic edge and the bow shock of a planet, in the wind of the moment. */
export function ShieldSection({ simulation, id }: { simulation: Simulation; id: string }) {
  const { tdb } = simulation.snapshot;
  const now = isShielded(id) && shieldNow(simulation, id);
  if (!isShielded(id) || !now) return null;
  const usual = usualShields[id];
  const facts: readonly Fact[] = [
    [
      'Wind pressure',
      `${id === 'earth' ? '' : 'about '}${Number(now.wind.pressure.toPrecision(2))} nPa`,
    ],
    now.edge && ['Edge', standoff(id, now.edge.nose)],
    ['Bow shock', standoff(id, now.shock)],
    usual.edge
      ? [id === 'earth' ? 'Edge on a quiet day' : 'Edge, usually', standoff(id, usual.edge.nose)]
      : ['Bow shock, usually', standoff(id, usual.shock)],
  ];
  const measured = tdb >= HOURLY.start && tdb <= HOURLY.end;
  const title = isBare(id) ? 'Bow shock' : 'Magnetic shield';
  if (id !== 'earth') {
    return (
      <Chapter id="shield" title={title}>
        <Facts facts={facts} />
        <p>{RHYTHMS[id]}</p>
        <p>
          Nobody measures the wind here all the time. It is an estimate from the hours that
          spacecraft measured at the Earth from 21 October to 16 November 2026: when the same stream
          gets here, and how far it has thinned out by then. On other dates those hours repeat as an
          example.
        </p>
      </Chapter>
    );
  }
  return (
    <Chapter id="shield" title={title}>
      <Facts facts={facts} />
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
    </Chapter>
  );
}
