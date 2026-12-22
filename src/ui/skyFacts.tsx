import { activeShowers } from '@/app/meteors.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { auroraReach, stormName } from '@/core/physics/aurora.ts';
import { solarLongitude, worldwideRate } from '@/core/physics/meteors.ts';
import { Chapter } from '@/ui/Card.tsx';
import { type Fact, Facts } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';

const THIRDS = ['', '⅓', '⅔'];
/** Kp the way it is published, in thirds: "8⅔". */
function kpText(kp: number): string {
  const thirds = Math.round(kp * 3);
  const whole = Math.floor(thirds / 3);
  return `${whole === 0 && thirds > 0 ? '' : whole}${THIRDS[thirds % 3]}`;
}

/** How disturbed the Earth's magnetic field is, and how far the auroras reach. */
export function AuroraSection({ simulation }: { simulation: Simulation }) {
  const { kp, measured } = simulation.aurora.activityAt(simulation.snapshot.tdb);
  const facts: Fact[] = [
    ['Magnetic activity', `Kp ${kpText(kp)}, ${measured ? stormName(kp) : 'typical'}`],
    ['Reach at midnight', `${auroraReach(kp).toFixed(0)}° magnetic latitude`],
  ];
  return (
    <Chapter title="Auroras">
      <Facts facts={facts} />
      <p>
        {measured
          ? 'The activity is what observatories measured in these three hours.'
          : 'There is no measurement for this date, so an ordinary level is assumed. The record runs from October 1957 to July 2025.'}{' '}
        The rings follow the Earth’s real magnetic field. The folds of the curtains are invented,
        and daylight hides them.
      </p>
    </Chapter>
  );
}

/** Showers that are active on the date of the clock. */
export function MeteorSection({ simulation }: { simulation: Simulation }) {
  const { tdb } = simulation.snapshot;
  const active = activeShowers(tdb);
  const longitude = solarLongitude(tdb);
  const perSecond = active.reduce((sum, { shower }) => sum + worldwideRate(shower, longitude), 0);
  return (
    <Chapter id="shower" title="Meteor showers">
      <Facts
        facts={
          active.length > 0
            ? active.map(({ shower, rate }) => [
                shower.name,
                `${rate < 1.5 ? 'about 1' : format.rough(rate)} per hour`,
              ])
            : [['Now', 'None active']]
        }
      />
      {active.length > 0 && (
        <p>
          Seen by one person under a perfect sky. Over the whole Earth that makes about{' '}
          {format.rough(perSecond)} every second. From afar their streaks are drawn longer than they
          are, so that you can see them.
        </p>
      )}
    </Chapter>
  );
}
