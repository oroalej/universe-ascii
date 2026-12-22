import type { ReactNode } from 'react';
import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { DAYS_PER_JULIAN_YEAR, DEG } from '@/core/constants.ts';
import { dipoleOf } from '@/core/physics/magneticField.ts';
import {
  barePlanets,
  harmonicsOf,
  isMagnetic,
  type MagneticPlanet,
  magnetospheres,
} from '@/core/physics/planetFields.ts';
import { poleSwaps, type SolarRecord, solarState } from '@/core/physics/solarField.ts';
import { type Fact, Facts } from '@/ui/Facts.tsx';
import * as format from '@/ui/format.ts';

const yearOf = (tdb: number): number => 2000 + tdb / DAYS_PER_JULIAN_YEAR;

/** Who measured it, and what is special about it. */
const NOTES: Record<MagneticPlanet, ReactNode> = {
  mercury:
    'Measured from orbit by MESSENGER. The middle of the field sits about 480 km north of the middle of the planet, so it is stronger in the north.',
  earth:
    'Fitted to satellites and observatories, and before 1900 to the logs of ships. It drifts slowly, and so do the lines when you change the year.',
  jupiter:
    'Measured from orbit by Juno. No planet has a stronger field. Its edge swells and shrinks with the solar wind, mostly between 63 and 92 radii.',
  saturn:
    'Measured from orbit by Cassini. It lines up with the rotation to within a hundredth of a degree, and nobody knows for sure why. Its edge is mostly at 22 or 27 radii.',
  uranus:
    'Measured only once, when Voyager 2 flew past in 1986. The length of a day there was not known well enough to keep count since, so which side the field is turned to today is not certain.',
  neptune:
    'Measured only once, when Voyager 2 flew past in 1989. The length of a day there was not known well enough to keep count since, so which side the field is turned to today is not certain.',
};

const LINES =
  'Lines leave the planet where they are orange and return where they are blue. The lights on them run the way a compass needle points. Only the part that the planet itself rules is drawn: further out, the solar wind bends the lines.';

function planetFacts(id: MagneticPlanet, tdb: number): Fact[] {
  const { strength, pole } = dipoleOf(harmonicsOf(id, yearOf(tdb)));
  const earth = dipoleOf(harmonicsOf('earth', yearOf(tdb))).strength;
  // The models of all planets but Uranus have the north of the IAU at the top.
  const up = id === 'uranus' ? -pole[2] : pole[2];
  const { nose } = magnetospheres[id];
  const radius = bodyById(id)!.radius.equatorial;
  const share = strength / earth;
  return [
    [
      'Strength at its equator',
      `${format.number(strength / 1000)} µT${id === 'earth' ? '' : `, ${format.rough(share)} times Earth’s`}`,
    ],
    [
      'Tilt to the rotation',
      id === 'mercury'
        ? 'under 0.8°'
        : id === 'saturn'
          ? 'under 0.01°'
          : format.degrees(tiltOf(pole)),
    ],
    ['A compass points', up > 0 ? 'North' : 'South'],
    id !== 'earth' && [
      'Edge',
      `${format.rough(nose)} radii, ${format.rough(nose * radius)} km sunward`,
    ],
  ];
}

const tiltOf = (pole: readonly number[]): number => Math.acos(Math.abs(pole[2])) / DEG;

function BareSection({ id }: { id: keyof typeof barePlanets }) {
  const { shock } = barePlanets[id];
  const radius = bodyById(id)!.radius.equatorial;
  const mars = id === 'mars';
  return (
    <>
      <Facts
        title="Magnetic field"
        facts={[
          ['Of its own', mars ? 'Only patches of old ground' : 'None found'],
          ['Bow shock', `${format.rough((shock - 1) * radius)} km sunward`],
        ]}
      />
      <p>
        The lines you see belong to the Sun. The solar wind carries them along, and they pile up in
        front of the planet and drape around it. How they close again behind it is a sketch.
      </p>
      {mars && (
        <p>
          Mars lost its global field about four billion years ago. Old ground in the south is still
          magnetic, and small loops stand on it. Mars Global Surveyor mapped the region, but the
          place of each loop is made up.
        </p>
      )}
    </>
  );
}

const SOLAR_NOTES: Record<SolarRecord, string> = {
  measured: 'The poles are drawn as strong as they were measured.',
  inferred:
    'Nobody measured the poles on this date. Their direction follows from the count of sunspots, and an average strength is assumed.',
  assumed:
    'There is no measurement for this date yet. The swap in 2024 was observed. The strength since then, and later swaps, assume an average cycle of 11 years.',
};

/** Such as "Out, 1.4 gauss". */
const poleText = (gauss: number): string =>
  `${gauss > 0 ? 'Out' : 'In'}, ${format.number(Math.abs(gauss))} gauss`;

function SolarSection({ tdb }: { tdb: number }) {
  const { north, south, tilt, record } = solarState(tdb);
  const { last, next } = poleSwaps(tdb);
  return (
    <>
      <Facts
        title="Magnetic field"
        facts={[
          ['North pole', poleText(north)],
          ['South pole', poleText(south)],
          ['Poles swapped', `${last.assumed ? 'about ' : ''}${Math.floor(last.year)}`],
          ['Next swap', `${next.assumed ? 'about ' : ''}${Math.floor(next.year)}`],
          ['Tilt of the sheet', `about ${format.rough(tilt)}°`],
        ]}
      />
      <p>
        {SOLAR_NOTES[record]} From 2.5 solar radii on, the solar wind pulls the lines straight out.
        Orange lines leave the Sun and blue ones return.
      </p>
      <p>
        The number and latitude of the sunspot groups follow the cycle, but the place of each one,
        and so of the loops above it, is made up.
      </p>
      <p>
        Between the planets the Sun’s rotation winds the field into a spiral, with a wavy sheet
        between its two halves. Switch on “Magnetic spiral of the Sun” in the View panel to see it.
      </p>
    </>
  );
}

/** The magnetic field of the Sun or a planet; nothing for other bodies. */
export function MagneticSection({ simulation, id }: { simulation: Simulation; id: string }) {
  const { tdb } = simulation.snapshot;
  if (id === 'sun') return <SolarSection tdb={tdb} />;
  if (id === 'venus' || id === 'mars') return <BareSection id={id} />;
  if (!isMagnetic(id)) return null;
  return (
    <>
      <Facts title="Magnetic field" facts={planetFacts(id, tdb)} />
      <p>{NOTES[id]}</p>
      <p>{LINES}</p>
    </>
  );
}
