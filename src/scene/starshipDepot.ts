import type { BufferGeometry } from 'three';
import { STARSHIP } from '@/core/missions/starship.ts';
import type { MissionModel } from '@/scene/missionModels.ts';
import { beam, both, build, lathe, type Triple } from '@/scene/parts/craft.ts';
import {
  catchPins,
  dockingPorts,
  engineBay,
  fillPlate,
  onHull,
  raceways,
  shipParts,
} from '@/scene/starshipBody.ts';
import {
  around,
  blend,
  dice,
  hills,
  HULL,
  ringRows,
  shade,
  shipRadius,
  SHOULDER,
  skin,
  STEEL,
  steelTone,
  tiles,
} from '@/scene/starshipHull.ts';

/**
 * The depot that is filled in orbit, m. SpaceX has shown no picture of it that could be measured. The drawing in "NASA's
 * Management of the Human Landing System Contracts", IG-26-004, NASA Office of Inspector General, 2026, figure 3, has a
 * plain metal ship without tiles and flaps, whose stack is about 5 m higher than that of a tanker. It never lands, so it
 * needs neither. Wikipedia, "Starship HLS", tells of insulating tiles against sunlight and small meteoroids. SpaceX tests
 * an electric power module for it ("To the Moon and Beyond", 30 October 2025).
 *
 * Made up: that the power comes from a band of solar cells around the hull, as SpaceX shows it for the lunar Starship, how
 * the insulation looks, and the white radiators that keep the propellants cold. Its docking ports are taken to be where
 * other ships have them, or the ships could not meet.
 */

/** So much longer than other ships. Good to about 1 m. */
const LONGER = 4.8;
const radius = (x: number): number => shipRadius(x, LONGER);
const END = STARSHIP.ship + LONGER;
const SHOULDER_HERE = SHOULDER + LONGER;

/** The band of solar cells, and the tanks that are wrapped. */
const CELLS = { low: 40.4, high: 43.15, sides: 24 };
const TANKS = [
  [4.4, 20.6],
  [22.2, 38.6],
] as const;

const WHITE: Triple = [0.8, 0.81, 0.83];
const GREY: Triple = [0.42, 0.43, 0.46];
const DARK: Triple = [0.12, 0.12, 0.13];

function hull(): BufferGeometry {
  const barrel = ringRows(0, SHOULDER_HERE);
  const nose = [1.1, 2.4, 3.8, 5.2, 6.6, 8, 9.4, 10.8, 12, 12.8, 13.4];
  return skin({
    rows: [...barrel, ...nose.map((up) => SHOULDER_HERE + up), END],
    radius,
    columns: 48,
    dents: 0.085,
    color: (x, azimuth, row) =>
      shade(STEEL, steelTone(x, azimuth, row < barrel.length - 1 ? row : 0)),
  });
}

/** Thin silvery tiles around both tanks. The steel shows at the joints. */
const insulation = (): BufferGeometry[] =>
  TANKS.map(([from, to]) =>
    tiles({
      ...{ from, to, size: 1.25, radius, lift: 0.04 },
      reach: () => 180,
      color: (x, azimuth, chance) => {
        const soft = 0.86 + 0.2 * hills(x / 4, azimuth / 15, 61, 24);
        return shade(
          blend([0.6, 0.625, 0.66], [0.68, 0.665, 0.625], 0.5 * dice(chance * 41, 6)),
          soft,
        );
      },
    }),
  );

/** Solar cells on the hull, in panels with silver lines between them. */
function solarBand(): BufferGeometry[] {
  const { low, high, sides } = CELLS;
  const step = 360 / sides;
  const rows = Array.from({ length: 6 }, (_, k) => low + (k * (high - low)) / 5);
  return [
    skin({
      rows,
      radius: (x) => radius(x) + 0.07,
      columns: sides * 3,
      dents: 0.03,
      color: (x, azimuth) =>
        shade(
          [0.03, 0.05, 0.14],
          0.75 + 0.6 * dice(Math.floor(x * 1.75), Math.floor(azimuth / 5), 8),
        ),
    }),
    ...Array.from({ length: sides }, (_, k) =>
      onHull([(low + high) / 2, k * step], [high - low, 0.09, 0.13], WHITE, radius),
    ),
    ...rows.map((x, k) =>
      lathe(
        [
          [x - (k % 5 ? 0.012 : 0.07), HULL + 0.06],
          [x - (k % 5 ? 0.012 : 0.07), HULL + (k % 5 ? 0.078 : 0.12)],
          [x + (k % 5 ? 0.012 : 0.07), HULL + (k % 5 ? 0.078 : 0.12)],
          [x + (k % 5 ? 0.012 : 0.07), HULL + 0.06],
        ],
        k % 5 ? [0.5, 0.52, 0.56] : WHITE,
        48,
      ),
    ),
  ];
}

/** White radiators on both sides, a little off the hull, with pipes along them. */
const radiators = (): BufferGeometry[] =>
  both((side) =>
    [24.6, 28.7, 32.8].flatMap((x) => [
      ...[62, 76, 90, 104, 118].map((azimuth) =>
        onHull(
          [x, side * azimuth],
          [3.8, 1.02, 0.2],
          shade(WHITE, 0.94 + 0.1 * dice(x, azimuth, 1)),
        ),
      ),
      ...[-1.98, 1.98]
        .map((away) => {
          const places = [55, 72, 90, 108, 125].map((a) => around(x + away, HULL + 0.16, side * a));
          return places.slice(1).map((place, i) => beam(places[i], place, 0.09, GREY));
        })
        .flat(),
    ]),
  );

/** Small things that every ship in orbit needs: dishes for the link to satellites, thrusters, and lamps for docking. */
const outfit = (): BufferGeometry[] =>
  both((side) => [
    onHull([45.6, 180 + side * 30], [0.75, 0.75, 0.06], DARK, radius),
    onHull([45.6, side * 40], [0.75, 0.75, 0.06], DARK, radius),
    ...[21.4, 44.3].flatMap((x) => [
      onHull([x, 180 + side * 50], [0.7, 0.5, 0.24], GREY, radius),
      onHull([x, side * 50], [0.7, 0.5, 0.24], GREY, radius),
    ]),
    onHull([35.6, 180 + side * 27], [0.2, 0.3, 0.16], [4, 4, 4.2]),
    onHull([3.8, 180 + side * 21], [0.2, 0.3, 0.16], [4, 4, 4.2]),
  ]);

export const depot = (): MissionModel => ({
  geometry: build([
    hull(),
    ...insulation(),
    ...solarBand(),
    ...radiators(),
    ...outfit(),
    ...catchPins(shade(STEEL, 0.8)),
    ...dockingPorts('cones'),
    ...raceways(),
    ...fillPlate(),
    ...engineBay(),
  ]),
  origin: STARSHIP.ship / 2,
});

/**
 * A tanker is a Starship with docking probes, as SpaceX says in "To the Moon and Beyond", 30 October 2025. It comes back
 * to the Earth, and so it has tiles and flaps. The drawing by NASA's inspector general shows it like any other ship. That
 * it has no door for cargo, and the paler tiles of a ship that has flown before, are made up.
 */
export const tanker = (): MissionModel => ({
  geometry: build(shipParts({ door: 'none', docking: 'probes', worn: 0.45 })),
  origin: STARSHIP.ship / 2,
});
