import type { BufferGeometry } from 'three';
import { DEG } from '@/core/constants.ts';
import { LAUNCH, MOON_LANDING } from '@/core/missions/starship.ts';
import type { Fire, LoosePart } from '@/scene/missionModels.ts';
import { LANDER, LANDING_ENGINES, TILT } from '@/scene/moonLanderHull.ts';
import { build, lathe, type Triple } from '@/scene/parts/craft.ts';
import {
  boosterEngine,
  flame,
  METHANE,
  METHANE_CORE,
  METHANE_SPACE,
  SEA_LEVEL,
  VACUUM,
} from '@/scene/starshipEngines.ts';

/**
 * The fires of the lunar Starship and of the booster below it.
 *
 * All of them burn methane with oxygen: pink and orange where it is dense, violet around that, and nearly clear in empty
 * space. In pictures of launches of Starship the flame is two to three times as long as the 124 m of the rocket. The 33
 * engines of the booster light in groups in the last three seconds: spacex.com, countdown of the 16th flight. Which
 * engines burn on the way down to the Moon, and how the landing engines share the last 45 seconds, is not published.
 */

/** The seconds of the look of the whole rocket count from the start of the story, before the lift-off. */
const LIGHTS = LAUNCH.countdown + LAUNCH.ignition;

/** The hot gas in the bells, seen from below: one disk in each engine. */
function glowing(ring: 'middle' | 'inner' | 'outer', from: number): LoosePart {
  const color: Triple = [5.2, 3.7, 4.4];
  const disks = boosterEngine(ring).map((at): BufferGeometry =>
    lathe(
      [
        [0.02, 0.58],
        [0.3, 0.3],
        [0.34, 0],
      ],
      color,
      8,
    ).translate(...at),
  );
  return {
    geometry: build(disks).hull,
    move: (mesh, seconds) => {
      const share = Math.min(1, Math.max(0, (seconds - from) / 0.35));
      mesh.scale.set(1, 1, 1);
      return share > 0;
    },
  };
}

/** The 33 engines of the booster, which light from the middle outwards. */
export const boosterGlow = (): LoosePart[] => [
  glowing('middle', LIGHTS),
  glowing('inner', LIGHTS + 0.45),
  glowing('outer', LIGHTS + 0.9),
];

export const launchFires = (): Fire[] => [
  // The three in the middle, then the ring of ten, and then the twenty outside of them.
  {
    ...{ at: -0.4, width: 3.4, length: 95, color: METHANE_CORE, spread: 0.7, unbound: 4 },
    ...{ light: 0.42, soot: 0.12, from: LIGHTS, grows: 0.5 },
  },
  {
    ...{ at: -0.1, width: 6.4, length: 210, color: [1, 0.44, 0.14], spread: 0.75, unbound: 6 },
    ...{ light: 0.36, soot: 0.3, from: LIGHTS + 0.45, grows: 0.7 },
  },
  {
    ...{ at: 0, width: 10.2, length: 330, color: [1, 0.36, 0.34], spread: 1.25, unbound: 8 },
    ...{ light: 0.4, soot: 0.1, from: LIGHTS + 0.9, grows: 0.9 },
  },
  // Around it, the gas that burns out in the air.
  {
    ...{ at: -2, width: 10.4, length: 300, color: METHANE, spread: 2.6, unbound: 12 },
    ...{ light: 0.24, from: LIGHTS + 1.1, grows: 1.2 },
  },
];

const inSpace = (more: Partial<Fire>) => ({
  ...{ width: 1.2, length: 34, color: METHANE_SPACE, spread: 6, light: 0.5 },
  ...more,
});

/** Seconds for which the fire of the ship still hits the top of the booster. */
const STAGING = 2.2;

/** Six engines in empty space, and at first the fire that streams out through the open top of the booster. */
export const shipFires = (): Fire[] => [
  ...SEA_LEVEL.map((at) => flame(at, inSpace({ grows: 0.5 }))),
  ...VACUUM.map((at) => flame(at, inSpace({ width: 2.2, length: 52, spread: 4, light: 0.55 }))),
  // It hits the dome a few metres below, and is torn to all sides.
  {
    ...{ at: -0.6, width: 8.6, length: 9, color: METHANE_CORE, spread: 1.5, light: 0.8 },
    ...{ ragged: 0.9, until: STAGING, grows: 0.35 },
  },
  {
    ...{ at: -1.2, width: 9, length: 26, color: METHANE, spread: 2, light: 0.42 },
    ...{ ragged: 1, until: STAGING + 0.6, grows: 0.7 },
  },
  ...[-1, 1].flatMap((side) =>
    [-2.7, 0, 2.7].map((y, k): Fire => ({
      ...{ at: 0, width: 2.6, length: 17 + 4 * k, color: METHANE_CORE, spread: 1.7, light: 0.8 },
      ...{ ragged: 0.8, until: STAGING + 0.1 * k, grows: 0.4 },
      aside: { from: [-2.4, y, side * 3.4], way: side * (74 + 5 * k) * DEG },
    })),
  ),
];

/** The landing: big engines first, and small ones high on the sides for the last part of the way. */
export const landingFires = (): Fire[] => [
  ...[...SEA_LEVEL, ...VACUUM].map((at, i) =>
    flame(
      at,
      inSpace({
        ...(i < 3 ? {} : { width: 2.2, length: 48, spread: 4 }),
        until: MOON_LANDING.upper + 3,
        grows: 1.6,
      }),
    ),
  ),
  ...LANDING_ENGINES.map((angle): Fire => {
    const [y, z] = [-Math.sin(angle * DEG), Math.cos(angle * DEG)];
    // A fire can only lean along z, so those at the sides go straight down, a little further out.
    const away = 4.62 + 0.34 * Math.abs(y);
    return {
      ...{ at: 0, width: 0.52, length: 15, color: [0.6, 0.68, 1], spread: 2.4, light: 0.8 },
      ...{ from: MOON_LANDING.upper, until: MOON_LANDING.touchdown, grows: 1.4 },
      aside: {
        from: [(LANDER.band[0] + LANDER.band[1]) / 2 - 0.62, away * y, away * z],
        way: TILT * z * DEG,
      },
    };
  }),
];
