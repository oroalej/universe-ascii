import { cloudsAt } from '@/app/eruptions.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM } from '@/core/constants.ts';
import {
  eruptionsBetween,
  flareClass,
  isRecorded,
  prominencesAt,
} from '@/core/physics/solarEruptions.ts';
import { Chapter } from '@/ui/Card.tsx';
import { type Fact, Facts } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';

/** Days back in which the last flare is looked for. */
const LOOK_BACK = 4;

const ago = (days: number): string =>
  days < 1 / 24
    ? `${Math.max(1, Math.round(days * 1440))} min ago`
    : `${format.roughDuration(days)} ago`;

/** Flares, prominences and clouds of plasma around the moment on the clock. */
export function EruptionSection({ simulation }: { simulation: Simulation }) {
  const { tdb } = simulation.snapshot;
  if (Number.isNaN(tdb)) return null;
  const recent = eruptionsBetween(tdb - LOOK_BACK, tdb).filter(({ flare }) => flare);
  const flare = recent.at(-1)?.flare;
  const clouds = cloudsAt(tdb).filter(({ distance }) => distance < AU_KM);
  const [latest] = clouds;
  const facts: Fact[] = [
    ['Last flare', flare ? `${flareClass(flare.flux)}, ${ago(tdb - flare.start)}` : 'Days ago'],
    ['Prominences', `${prominencesAt(tdb).length} on the whole Sun`],
    ['Clouds in flight', `${clouds.length} closer than Earth`],
    latest !== undefined && ['Latest cloud', `${format.rough(latest.speed)} km/s`],
    latest !== undefined && ['Its front', `${format.rough(latest.distance)} km out`],
  ];
  return (
    <Chapter id="eruptions" title="Plasma bursts">
      <Facts facts={facts} />
      <p>
        {isRecorded(tdb)
          ? 'These flares and clouds are real. Telescopes in space recorded each one from 8 to 15 May 2024, with its time, place, strength and speed. The prominences are examples.'
          : 'There is no record in the app for this date, so these bursts are examples. They come as often, as strong and as fast as is usual in this part of the Sun’s 11 years. The bursts of 8 to 15 May 2024 are real: find them in Events, under “Past”.'}
      </p>
      <p>
        A flare is a flash over a group of sunspots, and loops of hot plasma glow there for hours
        after it. Each letter, C, M and X, is ten times as strong as the one before. A prominence is
        cooler plasma that hangs over the ground, dark in front of the Sun and bright beside it.
        Many of them tear loose in the end.
      </p>
      <p>
        The view “Plasma bursts” moves the clock to the next burst. Sizes and speeds near the Sun
        are true to scale. The colours are those of ultraviolet pictures, the threads inside are
        invented, and far from the Sun the clouds are drawn much brighter than they are.
      </p>
    </Chapter>
  );
}
