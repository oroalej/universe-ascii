import { AU_KM } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import type { Mission, MissionId, MissionStage } from '@/core/missions/index.ts';

/** How the camera films a stage. Angles are in degrees, distances in km. */
export interface Shot {
  /** A body to look at. Without one that is the craft. */
  of?: string;
  /**
   * What the angles refer to: the ecliptic, the way of the craft above the body, east, north and up at the place below
   * it, or the direction from which the first craft of the mission sees it.
   */
  axes: 'ecliptic' | 'flight' | 'ground' | 'seen';
  yaw: number;
  /**
   * The body from whose direction the yaw counts. From that of the Sun, 0 shows the lit side, and from that of the Earth
   * 180 puts it behind the craft.
   */
  from?: 'sun' | 'earth' | 'moon';
  pitch: number;
  /** Pitches by itself, so that the body that the craft passes stays in view behind it. */
  facing?: boolean;
  /** Close to a comet it no longer looks down at it, but along the ground, at this angle. */
  low?: number;
  distance: number;
  /** Where the distance gets to by the end. */
  to?: number;
  /** Distances on the way, for a view that closes in and backs off again, by the place in the stage from 0 to 1. */
  via?: readonly (readonly [at: number, distance: number])[];
  /**
   * What it looks at next to a craft that stands on the ground, by the place in the stage: m up, to the north and to the
   * west of it. In between it moves from one to the next.
   */
  aims?: readonly (readonly [at: number, aim: Readonly<Vec3>])[];
  /** Another craft that it keeps in view while that is close: it looks at the middle between the two. */
  beside?: string;
  /** Another craft that comes down to it, and that the view goes along with until then. */
  awaits?: string;
  /** How far the camera goes around in this stage. */
  turn?: number;
  /** How far it rises over the craft, or sinks. */
  lift?: number;
  /** The same for a view that does so and comes back, by the place in the stage: degrees on top of the pitch. */
  tilts?: readonly (readonly [at: number, degrees: number])[];
  /** The same for the yaw. */
  swings?: Shot['tilts'];
  /** Days of the path to show behind the craft and ahead of it. All of it without this. */
  path?: readonly [behind: number, ahead: number];
}

/** All of a path around the Sun, from above. */
const lap = (au: number, to?: number, yaw = -60): Shot => ({
  ...{ of: 'sun', axes: 'ecliptic', yaw, pitch: 52, turn: 10 },
  ...{ distance: au * AU_KM, to: to && to * AU_KM },
});
/** A craft from above, so that the body that it passes is behind it. */
const pass = (distance: number, more: Partial<Shot> = {}): Shot => ({
  ...{ axes: 'flight', yaw: 60, from: 'sun', pitch: 30, distance, turn: 25 },
  ...{ path: [2, 2] },
  ...more,
});

/** A craft in front of the body that it passes, however near or far that is. */
const past = (distance: number, more: Partial<Shot> = {}): Shot => ({
  ...{ axes: 'flight', yaw: 150, pitch: 0, facing: true, distance, turn: 25, path: [2, 2] },
  ...more,
});

/** A capsule as it meets the air. From behind it would look like a ball. */
const FROM_THE_SIDE: Pick<Shot, 'swings'> = {
  swings: [
    [0.36, 44],
    [0.62, 0],
  ],
};

/** Next to a craft at first, with a body behind it, and then so far back that all of its path is in view. */
const backsOff = (from: Shot['from'], near: number, distance: number): Shot => ({
  ...{ axes: 'ecliptic', from, yaw: 172, pitch: 6, turn: 16, distance: near, to: distance },
  via: [
    [0.22, 1.3 * near],
    [0.72, distance],
  ],
  tilts: [
    [0.25, 0],
    [0.8, 44],
  ],
});

const SHOTS: Readonly<Record<MissionId, Readonly<Record<string, Shot>>>> = {
  'apollo-11': {
    launch: {
      // From the sea side, across the trench that leads the smoke away to both sides.
      ...{ axes: 'ground', yaw: -14, pitch: 7, lift: 8, distance: 0.27, to: 0.17, turn: -72 },
      path: [1, 0.1],
      // Back for the clouds of the start, and the trail.
      via: [
        [0.15, 0.31],
        [0.23, 0.42],
        [0.36, 0.95],
        [0.5, 0.46],
        [0.65, 0.2],
      ],
    },
    parking: pass(0.085, { yaw: -80, from: undefined, pitch: 22, path: [0.1, 0.06] }),
    departure: pass(0.075, {
      ...{ yaw: -60, from: undefined, turn: -30, pitch: 24, to: 0.066, path: [0.1, 0.5] },
    }),
    outward: { of: 'earth', axes: 'ecliptic', yaw: -60, pitch: 48, distance: 9.5e5, turn: 12 },
    arrival: pass(0.034, { yaw: 55, pitch: 24, path: [0.1, 0.1] }),
    orbits: {
      ...{ of: 'moon', axes: 'ecliptic', yaw: 40, from: 'sun', pitch: 24, distance: 6900 },
      ...{ turn: -20, path: [0.09, 0] },
    },
    landing: {
      ...{ axes: 'ground', yaw: -46, pitch: 13, lift: 18, distance: 0.034, to: 0.027, turn: 52 },
      path: [0.02, 0.01],
    },
    // From the north, where the ladder and the camera are to the right, and the experiments behind Eagle.
    surface: {
      ...{ axes: 'ground', yaw: 128, pitch: 20, lift: 9, turn: -28, path: [0, 0] },
      ...{ distance: 0.017, to: 0.047 },
      // The first steps, the camera and the flag, the two experiments, and all of it.
      via: [
        [0.1, 0.0088],
        [0.27, 0.0088],
        [0.4, 0.027],
        [0.5, 0.0115],
        [0.58, 0.0125],
        [0.65, 0.034],
        [0.75, 0.0125],
        [0.81, 0.0125],
        [0.92, 0.047],
      ],
      aims: [
        [0, [2.4, 0, 0]],
        [0.1, [1.3, 0.8, 5]],
        [0.27, [0.9, 0.8, 6]],
        [0.4, [0.4, 8, 8]],
        [0.5, [0.7, 3.8, 7.6]],
        [0.58, [0.7, 4, 7.8]],
        [0.65, [1, -9, 3]],
        [0.73, [0.2, -23, 0.4]],
        [0.81, [0.2, -22.8, 0.8]],
        [0.92, [1, -2, 2]],
      ],
    },
    ascent: {
      ...{ axes: 'ground', yaw: -60, pitch: 26, distance: 0.024, to: 0.034, turn: -30 },
      path: [0.02, 0.02],
    },
    homeward: { of: 'earth', axes: 'ecliptic', yaw: -60, pitch: 48, distance: 9.5e5, turn: 12 },
    splashdown: {
      ...{ axes: 'ground', yaw: -110, pitch: 14, distance: 0.014, to: 0.12, turn: -14, lift: -7 },
      path: [0.02, 0],
      via: [
        [0.5, 0.02],
        [0.64, 0.056],
        [0.72, 0.064],
        [0.8, 0.115],
      ],
      ...FROM_THE_SIDE,
      aims: [
        [0.86, [0, 0, 0]],
        [1, [14, 0, 0]],
      ],
    },
    // Down with the capsule, and then towards the sunrise, just above the waves.
    recovery: {
      ...{ axes: 'ground', yaw: -128, pitch: 9, lift: 5, distance: 0.115, to: 0.031, turn: 40 },
      awaits: 'apollo-11',
      ...{
        path: [0, 0],
        aims: [
          [0, [14, 0, 0]],
          [0.11, [2, 0, 0]],
          [0.6, [1.5, 0, -1]],
          [0.88, [5, 0, -3]],
        ],
      },
      via: [
        [0.12, 0.034],
        [0.22, 0.021],
        [0.62, 0.017],
        [0.78, 0.019],
      ],
    },
  },
  'artemis-2': {
    launch: {
      ...{ axes: 'ground', yaw: -30, pitch: 6, lift: 9, distance: 0.3, to: 0.12, turn: -66 },
      path: [1, 0.1],
      via: [
        [0.16, 0.27],
        [0.27, 0.46],
        [0.43, 1.05],
        [0.58, 0.44],
        [0.72, 0.17],
      ],
    },
    'high-orbit': past(0.036, { yaw: 40, turn: 60, to: 0.032, path: [0.07, 0.1] }),
    // The Earth hides its night side behind them at first, and then the Sun lights them from the side of the camera.
    'by-hand': {
      ...{ axes: 'flight', yaw: 128, from: 'sun', pitch: 8, distance: 0.034, to: 0.1, turn: -106 },
      ...{ beside: 'icps', path: [0.02, 0.02] },
      // Always so far away that both are in view.
      via: [
        [0.07, 0.036],
        [0.18, 0.135],
        [0.27, 0.135],
        [0.45, 0.042],
        [0.5, 0.042],
        [0.61, 0.085],
        [0.78, 0.038],
        [0.84, 0.038],
      ],
    },
    departure: past(0.03, { yaw: 120, turn: 34, path: [0.1, 0.3] }),
    outward: backsOff('earth', 0.03, 1e6),
    'far-side': past(0.034, { yaw: 96, turn: 40, to: 0.03, path: [0.6, 0.6] }),
    eclipse: past(0.036, { yaw: 163, from: 'sun', turn: 0, to: 0.03, path: [0.6, 0.6] }),
    homeward: backsOff('moon', 0.03, 1e6),
    splashdown: past(0.03, {
      ...{ axes: 'ground', yaw: -110, to: 0.125, turn: -14, lift: -7, path: [0.02, 0] },
      via: [
        [0.3, 0.022],
        [0.62, 0.02],
        [0.74, 0.06],
        [0.85, 0.115],
      ],
      ...FROM_THE_SIDE,
      tilts: [
        [0.26, -20],
        [0.36, 0],
      ],
      aims: [
        [0.9, [0, 0, 0]],
        [1, [15, 0, 0]],
      ],
    }),
    recovery: {
      ...{ axes: 'ground', yaw: -76, pitch: 10, lift: 4, distance: 0.12, to: 0.036, turn: 44 },
      ...{ awaits: 'artemis-2', path: [0, 0] },
      aims: [
        [0, [15, 0, 0]],
        [0.13, [2, 0, 0]],
        [0.55, [1.6, 0, -1.5]],
        [0.82, [4, -6, -8]],
      ],
      via: [
        [0.13, 0.038],
        [0.25, 0.024],
        [0.6, 0.019],
        [0.8, 0.026],
      ],
    },
  },
  'starship-moon': {
    // From the south-east, where the sea is, with the tower behind the rocket.
    launch: {
      ...{ axes: 'ground', yaw: -38, pitch: 6, lift: 9, distance: 0.4, to: 0.16, turn: -40 },
      path: [1, 0.1],
      via: [
        [0.2, 0.36],
        [0.36, 0.6],
        [0.62, 1.2],
        [0.8, 0.5],
      ],
    },
    catch: {
      ...{ axes: 'ground', yaw: -70, pitch: 4, distance: 0.16, to: 0.3, turn: 44 },
      path: [0.05, 0.02],
      via: [
        [0.2, 0.13],
        [0.45, 0.3],
        [0.6, 0.42],
        [0.82, 0.24],
      ],
    },
    // From above, where the Sun is, with the Earth behind the ships.
    refill: {
      ...{ axes: 'flight', yaw: 112, pitch: 24, distance: 0.13, to: 0.15, turn: -46 },
      ...{ beside: 'depot', path: [0.02, 0.02] },
      via: [
        [0.1, 0.13],
        [0.5, 0.088],
        [0.78, 0.085],
      ],
    },
    higher: {
      ...{ axes: 'flight', yaw: -128, pitch: 30, distance: 0.08, to: 0.12, turn: 44 },
      ...{ beside: 'depot-again', path: [0.02, 0.3] },
      via: [
        [0.3, 0.075],
        [0.42, 0.3],
        [0.7, 0.1],
      ],
    },
    orion: {
      ...{ axes: 'flight', yaw: -52, pitch: 34, distance: 0.3, to: 0.09, turn: -44 },
      ...{ beside: 'orion', path: [0.3, 0.3] },
      via: [
        [0.2, 0.24],
        [0.33, 0.16],
        [0.5, 0.11],
        [0.75, 0.08],
      ],
    },
    departure: past(0.1, { yaw: 130, turn: 30, path: [0.1, 0.5] }),
    outward: backsOff('earth', 0.1, 1e6),
    orbit: past(0.1, { yaw: 60, turn: 50, to: 0.1, path: [0.08, 0.08] }),
    // With the Earth low over the hills behind the ship.
    landing: {
      ...{ axes: 'ground', yaw: 150, pitch: 5, lift: 6, distance: 0.11, to: 0.13, turn: -35 },
      path: [0.02, 0.01],
      via: [[0.4, 0.09]],
    },
    // Up to the door from which the lift hangs, and down with the two who ride in it.
    steps: {
      ...{ axes: 'ground', yaw: 44, pitch: 5, distance: 0.12, to: 0.022, turn: 30 },
      ...{ path: [0, 0] },
      via: [
        [0.18, 0.045],
        [0.34, 0.03],
        [0.72, 0.024],
      ],
      aims: [
        [0, [0, 0, 0]],
        [0.18, [6, 5, 1]],
        [0.34, [6.5, 6, 1]],
        [0.73, [-26.5, 6, 1]],
        [0.85, [-27.2, 7.5, 1.5]],
        [1, [-27.2, 9, 2.5]],
      ],
    },
    // From the flag to the landers, to the lift of the ship with the cargo, and back to the masts that rise.
    outpost: {
      ...{ axes: 'ground', yaw: -50, pitch: 6, lift: 7, distance: 0.022, to: 0.24, turn: 34 },
      ...{ path: [0, 0] },
      swings: [
        [0, 124],
        [0.1, 118],
        [0.36, 0],
      ],
      via: [
        [0.15, 0.026],
        [0.36, 0.17],
        [0.5, 0.19],
        [0.63, 0.075],
        [0.82, 0.13],
      ],
      aims: [
        [0, [-27.2, 9, 2.5]],
        [0.06, [-27, 11, 6]],
        [0.15, [-27, 11, 6]],
        [0.36, [-14, -45, 54]],
        [0.5, [0, -84, 209]],
        [0.63, [-20, -84, 209]],
        [0.82, [-14, -27, 95]],
        [1, [-14, 4, 42]],
      ],
    },
    // To the second ship with cargo, along to the module, and to the house that fills with air.
    living: {
      ...{ axes: 'ground', yaw: -16, pitch: 13, distance: 0.24, to: 0.32, turn: -26 },
      ...{ path: [0, 0] },
      via: [
        [0.2, 0.17],
        [0.35, 0.075],
        [0.56, 0.08],
        [0.72, 0.06],
        [0.86, 0.075],
      ],
      aims: [
        [0, [-14, 4, 42]],
        [0.2, [0, 131, 42]],
        [0.35, [-20, 125, 37]],
        [0.56, [-23, 1, -57]],
        [0.72, [-23, 1, -64]],
        [0.86, [-23, 10, -86]],
        [1, [-14, 28, -2]],
      ],
    },
    // To the factories, the tall tower and the long track, and then up over all of it.
    goal: {
      ...{ axes: 'ground', yaw: -42, pitch: 14, distance: 0.32, to: 1, turn: 8 },
      ...{ path: [0, 0] },
      via: [
        [0.22, 0.14],
        [0.38, 0.32],
        [0.56, 0.11],
        [0.72, 0.45],
      ],
      aims: [
        [0, [-14, 28, -2]],
        [0.22, [-18, 207, 17]],
        [0.38, [10, 128, 81]],
        [0.56, [-20, 314, 15]],
        [0.72, [0, 153, 50]],
        [1, [-10, 217, 130]],
      ],
    },
  },
  'starship-mars': {
    fleet: {
      ...{ axes: 'flight', yaw: -42, pitch: 16, distance: 0.085, to: 0.34, turn: -58 },
      ...{ path: [0.01, 0.01] },
      via: [[0.35, 0.09]],
    },
    // Against the black sky, or the pale fire of the engines would be lost on the bright Earth.
    departure: {
      ...{ axes: 'flight', yaw: -100, pitch: 5, lift: -3, distance: 0.34, to: 0.1, turn: -34 },
      ...{ path: [0.05, 0.3], via: [[0.42, 0.3]] },
    },
    cruise: backsOff('sun', 0.09, 5e8),
    arrival: past(0.09, { yaw: -20, turn: -70, path: [2, 1] }),
    entry: past(0.085, { yaw: -92, turn: -40, path: [0.1, 0.01] }),
    landing: {
      ...{ axes: 'ground', yaw: -128, pitch: 6, lift: 4, distance: 0.12, to: 0.14, turn: 18 },
      path: [0.02, 0],
      via: [[0.4, 0.1]],
    },
    // To the drill, the rolled out cells and the dish, and back to where the second ship lands.
    robots: {
      ...{ axes: 'ground', yaw: -110, pitch: 12, distance: 0.14, to: 0.26, turn: -30 },
      ...{ path: [0, 0] },
      via: [
        [0.16, 0.07],
        [0.3, 0.075],
        [0.48, 0.045],
        [0.72, 0.12],
      ],
      aims: [
        [0, [0, 0, 0]],
        [0.16, [-20, -12, 2]],
        [0.3, [-20, -14, 12]],
        [0.48, [-24, 27, 72]],
        [0.72, [-24, -30, -42]],
        [1, [-16, 0, 0]],
      ],
    },
    // Over the field of cells to the pit in the ice, and then to the plant.
    fuel: {
      ...{ axes: 'ground', yaw: -140, pitch: 14, distance: 0.26, to: 0.32, turn: 40 },
      ...{ path: [0, 0] },
      via: [
        [0.24, 0.15],
        [0.5, 0.1],
        [0.72, 0.085],
        [0.84, 0.085],
      ],
      aims: [
        [0, [-16, 0, 0]],
        [0.24, [-26, -120, -90]],
        [0.5, [-26, 84, 128]],
        [0.72, [-23, 96, 36]],
        [0.84, [-23, 96, 30]],
        [1, [-14, 0, 0]],
      ],
    },
    // To the ship with the crew, half a kilometre away, and then to their homes.
    crew: {
      ...{ axes: 'ground', yaw: -100, pitch: 14, distance: 0.32, to: 0.45, turn: -30 },
      ...{ path: [0, 0] },
      via: [
        [0.14, 0.17],
        [0.34, 0.075],
        [0.58, 0.08],
        [0.72, 0.08],
      ],
      aims: [
        [0, [-14, 0, 0]],
        [0.14, [6, 452, -28]],
        [0.34, [-14, 446, -40]],
        [0.58, [-24, 4, -106]],
        [0.72, [-24, -10, -122]],
        [1, [-14, 0, 0]],
      ],
    },
    // Along the domes, and up over all of the city.
    city: {
      ...{ axes: 'ground', yaw: -130, pitch: 18, distance: 0.45, to: 1.1, turn: 40 },
      ...{ path: [0, 0] },
      via: [
        [0.3, 0.22],
        [0.42, 0.24],
        [0.62, 0.34],
      ],
      aims: [
        [0, [-14, 0, 0]],
        [0.3, [-12, -10, -310]],
        [0.42, [-8, 10, -300]],
        [0.62, [32, 300, 270]],
        [1, [-18, 120, -60]],
      ],
    },
  },
  cassini: {
    launch: past(0.034, { to: 0.026 }),
    inwards: lap(2.7),
    venus: past(0.028),
    'second-lap': lap(3.4, 3.8, -40),
    earth: past(0.028),
    outwards: lap(4, 13, -20),
    jupiter: {
      ...{ of: 'jupiter', axes: 'ecliptic', yaw: 50, from: 'sun', pitch: 28 },
      ...{ distance: 1.1e6, to: 2.8e7, turn: 24, path: [30, 30] },
      // From the planet and its moons out to Cassini, which stays far away.
      via: [
        [0.15, 1.2e6],
        [0.6, 2.6e7],
      ],
    },
    'to-saturn': lap(16, 25, 0),
    arrival: past(0.03, { path: [4, 4] }),
    'first-loops': {
      ...{ of: 'saturn', axes: 'ecliptic', yaw: 60, pitch: 52 },
      ...{ distance: 2.6e7, to: 1.6e7, turn: 24, path: [200, 20] },
    },
    release: pass(0.028, { yaw: 40, pitch: 24, to: 0.06, path: [0.5, 0.5] }),
    coast: {
      ...{ of: 'saturn', axes: 'ecliptic', yaw: 75, pitch: 52 },
      ...{ distance: 1.3e7, to: 6e6, turn: 20, path: [60, 60] },
    },
    titan: past(0.02, {
      ...{ axes: 'ground', yaw: -150, turn: 62, to: 0.0062, path: [0.5, 0.5] },
      // Back for the parachute, and close to what stands on the ground.
      via: [
        [0.27, 0.027],
        [0.33, 0.045],
        [0.45, 0.05],
        [0.62, 0.062],
        [0.77, 0.062],
        [0.91, 0.0062],
      ],
      // Down at the hills with their rivers, once the haze gets thin enough to see them.
      tilts: [
        [0.36, 0],
        [0.52, 26],
        [0.7, 22],
        [0.88, 0],
      ],
    }),
    tour: {
      ...{ of: 'saturn', axes: 'ecliptic', yaw: 30, from: 'sun', pitch: 32 },
      ...{ distance: 6.5e6, to: 8e6, turn: 60, path: [2000, 0] },
    },
    enceladus: past(0.028, { path: [1, 1] }),
    'late-tour': {
      ...{ of: 'saturn', axes: 'ecliptic', yaw: 30, from: 'sun', pitch: 42 },
      ...{ distance: 8e6, turn: 60, path: [5000, 0] },
    },
    'first-dive': past(0.03, { yaw: 35, from: 'sun', turn: 70, to: 0.024, path: [3, 3] }),
    finale: {
      ...{ of: 'saturn', axes: 'ecliptic', yaw: 35, from: 'sun', pitch: 16 },
      ...{ distance: 2.4e6, to: 1.4e6, turn: 60, path: [150, 0] },
    },
    end: past(0.032, {
      ...{ to: 0.09, path: [3, 0.1], turn: 40 },
      // Back for whatever comes off.
      via: [
        [0.45, 0.022],
        [0.6, 0.026],
        [0.8, 0.055],
      ],
      // Down to where the craft is in front of the black sky, or its glow would be lost on the bright clouds.
      tilts: [
        [0.28, 0],
        [0.5, -27],
      ],
    }),
  },
  rosetta: {
    launch: past(0.085, { to: 0.065 }),
    'first-lap': lap(3.1),
    mars: past(0.07),
    'second-lap': lap(4.5, 4.7, -40),
    // From where Rosetta was, only much closer.
    steins: { axes: 'seen', yaw: 0, pitch: 0, distance: 15, to: 10.5, path: [0.02, 0.02] },
    asteroids: lap(4.2, 9, -20),
    lutetia: { axes: 'seen', yaw: 0, pitch: 0, distance: 290, to: 185, path: [0.05, 0.05] },
    asleep: lap(12, 13, 10),
    approach: lap(12, 10, 30),
    arrival: {
      ...{ of: 'churyumov-gerasimenko', axes: 'ecliptic', yaw: -10, from: 'sun', pitch: 20 },
      ...{ distance: 420, to: 12, turn: 80, path: [12, 0] },
      // Around the two triangles, and then close to the comet.
      via: [
        [0.3, 260],
        [0.62, 75],
      ],
    },
    philae: past(0.06, { to: 0.09, path: [1, 1] }),
    landing: past(0.0075, {
      ...{ axes: 'ground', yaw: -100, turn: 78, low: 24, to: 0.0085, path: [0.09, 0.002] },
      via: [
        [0.5, 0.0095],
        [0.75, 0.012],
      ],
    }),
    perihelion: {
      ...{ of: 'churyumov-gerasimenko', axes: 'ecliptic', yaw: 10, from: 'sun', pitch: 24 },
      ...{ distance: 100, to: 1100, turn: 70, path: [30, 0] },
      // Out with Rosetta, then close to the comet for its jets, and out again.
      via: [
        [0.17, 420],
        [0.38, 17],
        [0.7, 15],
      ],
    },
    late: {
      ...{ of: 'churyumov-gerasimenko', axes: 'ecliptic', yaw: 0, from: 'sun', pitch: 24 },
      ...{ distance: 260, to: 45, turn: 60, path: [9, 0] },
    },
    end: past(0.08, {
      ...{ axes: 'ground', yaw: 60, turn: -30, low: 20, to: 0.042, path: [0.12, 0] },
    }),
  },
};

const eased = (at: number, from: number, to: number): number => {
  const s = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return s * s * (3 - 2 * s);
};

/** What the camera looks at next to the craft at a place in a stage from 0 to 1, m. */
export function shotAim({ aims }: Shot, at: number): Vec3 {
  if (!aims) return [0, 0, 0];
  const next = aims.findIndex(([place]) => at < place);
  if (next === -1) return [...aims[aims.length - 1][1]];
  if (next === 0) return [...aims[0][1]];
  const [[start, from], [end, to]] = [aims[next - 1], aims[next]];
  const share = eased(at, start, end);
  return from.map((value, i) => value + (to[i] - value) * share) as Vec3;
}

/** How much further it looks down at a place in a stage from 0 to 1, degrees. */
export function shotTurn(turns: Shot['tilts'] = [], at: number): number {
  const next = turns.findIndex(([place]) => at < place);
  if (next === -1) return turns.at(-1)?.[1] ?? 0;
  if (next === 0) return turns[0][1];
  const [[start, from], [end, to]] = [turns[next - 1], turns[next]];
  return from + (to - from) * eased(at, start, end);
}

/** Distance of the camera at a place in a stage from 0 to 1, km. It changes at an even rate for the eye. */
export function shotDistance({ distance, to = distance, via = [] }: Shot, at: number): number {
  let from: readonly [number, number] = [0, distance];
  for (const next of [...via, [1, to] as const]) {
    if (at < next[0]) {
      return from[1] * (next[1] / from[1]) ** eased(at, from[0], next[0]);
    }
    from = next;
  }
  return to;
}

export const shotOf = ({ id }: Mission, stage: MissionStage): Shot => SHOTS[id][stage.id];
