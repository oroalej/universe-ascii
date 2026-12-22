import { threeFigures, timesSun, widthInSuns } from '@/app/sizes.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, SECONDS_PER_DAY, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import {
  horizonRadius,
  lapSeconds,
  SHADOW_TO_HORIZON,
  type SizeEntry,
  swallows,
} from '@/core/sizes/index.ts';
import { SUN_RADIUS_KM } from '@/core/stars/position.ts';
import { Card, Chapter, KeyFacts } from '@/ui/Card.tsx';
import { type Fact, Sources } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';

/** "6.5 billion Suns" */
function suns(value: number): string {
  if (value >= 1e9) return `${threeFigures(value / 1e9)} billion Suns`;
  if (value >= 1e6) return `${threeFigures(value / 1e6)} million Suns`;
  return `${threeFigures(value)} Suns`;
}

/** From thousandths of a second to months. */
function crossing(seconds: number): string {
  if (seconds < 1) return `${threeFigures(seconds * 1000)} ms`;
  if (seconds < 100) return `${threeFigures(seconds)} s`;
  if (seconds < 6000) return `${threeFigures(seconds / 60)} min`;
  if (seconds < 2 * SECONDS_PER_DAY) return `${threeFigures(seconds / 3600)} hours`;
  return `${threeFigures(seconds / SECONDS_PER_DAY)} days`;
}

const span = ([low, high]: readonly [number, number], show: (value: number) => string): string =>
  `${show(low)} and ${show(high)}`;

function sizeFacts(entry: SizeEntry): Fact[] {
  const { kind, radius, range, mass } = entry;
  const ratio = widthInSuns(entry);
  const width = 2 * radius;
  const hole = kind === 'black-hole';
  const spread =
    range &&
    span(
      hole ? (range.map((m) => horizonRadius(m) / SUN_RADIUS_KM) as [number, number]) : range,
      (value) => (value < 0.5 ? `1/${threeFigures(1 / value)}` : threeFigures(value)),
    );
  const inside = kind === 'star' && ratio > 1 ? ratio ** 3 : null;
  const engulfed = kind === 'planet' ? null : swallows(radius);
  return [
    [hole ? 'Point of no return' : 'Width', entry.id === 'size-sun' ? null : timesSun(ratio)],
    [
      entry.id === 'size-sun' ? 'Width' : 'That is',
      width > AU_KM
        ? `${threeFigures(width / AU_KM)} au`
        : `${Number(width.toPrecision(4)).toLocaleString('en-US')} km`,
    ],
    spread ? ['Between', `${spread} Suns`] : null,
    inside ? ['Suns to fill it', format.magnitude(inside)] : null,
    ['Light crosses it in', crossing(width / SPEED_OF_LIGHT_KMS)],
    hole && ['Dark disc', timesSun(ratio * SHADOW_TO_HORIZON)],
    hole && mass ? ['Gas laps it in', crossing(lapSeconds(mass))] : null,
    engulfed && kind !== 'orbits'
      ? ['In the Sun’s place', `past ${bodyById(engulfed)!.name}`]
      : null,
  ].filter((fact) => fact && fact[1] !== null) as Fact[];
}

function otherFacts(entry: SizeEntry): Fact[] {
  const { kind, mass, masses, temperature, lightYears, lightAge } = entry;
  const heavy =
    kind === 'planet' && mass
      ? `1/${format.rough(1 / mass)} of the Sun`
      : masses
        ? `${masses[0]} to ${masses[1]} Suns`
        : mass && suns(mass);
  return [
    heavy && entry.id !== 'size-sun' ? ['Mass', heavy] : null,
    temperature ? ['Surface', `${temperature.toLocaleString('en-US')} K`] : null,
    lightYears ? ['From us', `${format.magnitude(lightYears)} light-years`] : null,
    lightAge ? ['Its light left', `${threeFigures(lightAge / 1e9)} billion years ago`] : null,
  ];
}

/** One entry of the line-up of sizes. */
export function SizeInspector({ entry }: { entry: SizeEntry }) {
  return (
    <Card title={entry.name} kind={entry.type}>
      <p>{entry.text}</p>
      <KeyFacts facts={[...sizeFacts(entry), ...otherFacts(entry)]} />
      <Chapter title="What is real here">
        <p>{entry.measured}</p>
        {entry.looks && <p>{entry.looks}</p>}
        {entry.kind === 'black-hole' && (
          <p>
            Everything stands at its true size. Nothing that crosses the point of no return comes
            back. A hole bends the light around it, so its dark disc looks 2.6 times as wide as
            that. The width is for a hole that does not spin; one that spins fast is up to half as
            wide. Unless it says so above, the gas, its colours and its tilt are examples. It moves
            at the same pace around all of them, so that you can see it.
          </p>
        )}
        {entry.kind === 'star' && (
          <p>
            Everything stands at its true size, but not at its real place. When the Sun gets too
            small to see, a dot marks it. Colours follow the temperature. The exact patterns on the
            surface and the light around it are examples. Large red stars have no sharp edge, and
            swell and shrink.
          </p>
        )}
        <Sources sources={entry.sources} />
      </Chapter>
    </Card>
  );
}
