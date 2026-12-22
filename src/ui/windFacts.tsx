import {
  BOW_SHOCK_NOSE,
  EARTH_RADIUS_KM,
  MAGNETOPAUSE_NOSE,
} from '@/core/physics/magnetosphere.ts';
import {
  crossings,
  INTERSTELLAR_WIND,
  RIPPLE_AU,
  SOLAR_WIND,
  TAIL_SEEN_AU,
} from '@/core/physics/heliosphere.ts';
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

const EARTH_FACTS: readonly Fact[] = [
  ['Edge', `about ${format.rough(MAGNETOPAUSE_NOSE * EARTH_RADIUS_KM)} km sunward`],
  ['Bow shock', `about ${format.rough(BOW_SHOCK_NOSE * EARTH_RADIUS_KM)} km sunward`],
];

export function SolarWindSection() {
  return (
    <>
      <Facts title="Solar wind and heliosphere" facts={SUN_FACTS} />
      <p>
        The two Voyagers crossed these edges, and the IBEX satellite sounded their distance in other
        directions. They are lopsided: the Sun sits near the front of the inner one, and the outer
        one is closer in the south than in the north. The shape between those directions is a fit.
      </p>
      <p>
        IBEX also found ripples of about {RIPPLE_AU} au. Their size is measured, but where each one
        sits is an example. IBEX followed the tail to about {TAIL_SEEN_AU} au. How long it is,
        nobody knows.
      </p>
      <p>
        A bow shock was long expected about 230 au out. In 2012 the IBEX satellite found that the
        Sun is too slow for one, so a gentler bow wave is drawn there instead.
      </p>
    </>
  );
}

export function MagneticShieldSection() {
  return (
    <>
      <Facts title="Magnetic shield" facts={EARTH_FACTS} />
      <p>
        The Earth does have a real bow shock, where the solar wind slows down abruptly. Both edges
        are drawn for an ordinary day. A solar storm pushes them much closer.
      </p>
    </>
  );
}
