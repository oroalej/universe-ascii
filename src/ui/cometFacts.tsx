import { cometNow } from '@/app/comets.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM, DEG, SECONDS_PER_DAY } from '@/core/constants.ts';
import {
  type CometActivity,
  cometActivity,
  type CometId,
  gasPlace,
  lagAngle,
  nearestPerihelion,
  WIND_SPEED,
} from '@/core/physics/cometTails.ts';
import { formatUtc } from '@/core/time/index.ts';
import { Chapter } from '@/ui/Card.tsx';
import { type Fact, Facts } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';

/** What is known about the tails of each one. */
const NOTES: Record<CometId, string> = {
  halley: 'In 1986 it had both tails. The one of gas tore off again and again, and grew back.',
  encke: 'Observers saw a thin tail of gas in 2013, and none of dust in 2017.',
  'churyumov-gerasimenko':
    'Its tail of dust was up to 1.5 million km long in 2021. Observers searched for one of gas in 2015 and found none.',
  'hale-bopp':
    'In spring 1997 both tails were about 150 million km long, as far as from the Sun to the Earth.',
  borisov:
    'On 24 November 2019 its tail looked about 160,000 km long in a picture of the Keck Observatory. We saw it at a slant, so it was longer than that.',
  'atlas-3i':
    'In November 2025 the camera of Juice saw a tail of about 6 million km. From the Earth a thin tail of gas was at least 0.7 degrees long.',
};

const long = (km: number): string =>
  km > 0.1 * AU_KM ? `${format.rough(km / AU_KM)} au` : `${format.rough(km)} km`;
const tail = (km: number): string => (km >= 1 ? `about ${long(km)}` : 'None now');
const flow = (kg: number): string =>
  kg < 1000 ? `${format.rough(kg)} kg/s` : `${format.rough(kg / 1000)} tons/s`;

/** How long the tails of a comet are, and where they point. */
export function CometSection({ simulation, id }: { simulation: Simulation; id: CometId }) {
  const comet = cometNow(simulation, id);
  if (!comet) return null;
  const { tdb } = simulation.snapshot;
  const { now, orbit } = comet;
  const activity: CometActivity = cometActivity[id];
  const perihelion = nearestPerihelion(activity, tdb);
  const lag = now.gasTail
    ? lagAngle(orbit, gasPlace(orbit, tdb, now.gasTail / WIND_SPEED / SECONDS_PER_DAY)) / DEG
    : null;
  const awake = now.awake > 0;
  const facts: Fact[] = [
    activity.gasTail && ['Gas tail', tail(now.gasTail)],
    activity.dustTail && ['Dust tail', tail(now.dustTail)],
    awake && ['Glow', `about ${long(now.coma)} wide`],
    awake && ['Water lost', `about ${flow(now.water)}`],
    awake && lag !== null && ['Gas tail lags by', format.degrees(lag)],
    [
      perihelion < tdb ? 'Was closest to Sun' : 'Closest to Sun',
      formatUtc(perihelion).slice(0, 10),
    ],
  ];
  return (
    <Chapter id="tails" title="Tails">
      <Facts facts={facts} />
      <p>
        {NOTES[id]} {!awake && 'This far from the Sun its ice stays frozen.'}{' '}
        {!awake && !simulation.visitors.active && 'The view “Tails” shows it awake.'}
      </p>
      <p>
        Near the Sun, ice turns to gas and takes dust along. The solar wind sweeps the gas away into
        a straight blue tail. Sunlight pushes the dust more gently, so each grain falls behind on an
        orbit of its own, and the tail bends.
      </p>
      <p>
        The path of the dust is computed for grains from half a thousandth to a tenth of a
        millimetre in radius. Lengths follow from how bright observers saw this comet
        {activity.longer && ', scaled to a tail that was measured'}, and are often off by a third or
        more. The strands and waves in the gas are examples, and both tails are drawn much brighter
        than they are.
      </p>
    </Chapter>
  );
}
