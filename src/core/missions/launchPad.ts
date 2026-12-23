/**
 * What stands around the launch pads of Apollo 11 and Artemis II, 39A and 39B, which were built alike, in m from the
 * middle of the rocket: up from the pad, east and north. Sizes: NASA SP-4204, "Moonport", with its appendix B; NASA, "Launch Complex 39, Pads A and B"; apollomaniacs.com. The
 * buildings are where maps show them, and what is inside the fence is a sketch.
 */

/** The rocket and the tower are there from so many seconds before 13:32:00 UTC on. */
export const COUNTDOWN_SECONDS = 60;

/** Height of the pad above the ground around it. */
export const PAD_HEIGHT = 12;

export const pad = {
  /** Half its width and half its length, which goes to the north. */
  half: [49.5, 59.5],
  trench: { wide: 18, long: 137 },
  deflector: { high: 12, wide: 15, long: 23 },
  /** The crawler drove up with one pair of tracks on each side of the trench. */
  lanes: { from: 9, wide: 12 },
  /** It climbs 5 in 100. */
  ramp: 240,
} as const;

/** The road of the crawler, from the Vehicle Assembly Building to the ramp: east and north. */
export const crawlerway: readonly (readonly [east: number, north: number])[] = [
  [-4420, -2470],
  [-900, -760],
  [-420, -660],
  [-140, -560],
  [-20, -420],
  [0, -299],
];

/** The one to pad 39B, seen from there. */
export const crawlerwayB: readonly (readonly [east: number, north: number])[] = [
  [-2810, -4560],
  [-1700, -4350],
  [-1300, -3750],
  [-420, -900],
  [-60, -460],
  [0, -299],
];
/** Pad 39B, seen from 39A: from their coordinates. */
export const PAD_B: readonly [east: number, north: number] = [-1610, 2090];

export interface Landmark {
  id:
    | ('assembly' | 'service' | 'pad-a' | 'pad-b' | 'oxygen' | 'hydrogen' | 'lightning')
    | ('falcon' | 'hangar' | 'methane' | 'water' | 'arms');
  name: string;
  /** Of its foot. */
  place: readonly [east: number, north: number];
  height: number;
}

export const landmarks: readonly Landmark[] = [
  { id: 'assembly', name: 'Vehicle Assembly Building', place: [-4545, -2470], height: 160 },
  { id: 'service', name: 'Service structure', place: [-1830, -1300], height: 125 },
  { id: 'pad-b', name: 'Launch pad B', place: PAD_B, height: 14 },
  { id: 'oxygen', name: 'Liquid oxygen', place: [-290, 285], height: 22 },
  { id: 'hydrogen', name: 'Liquid hydrogen', place: [290, 285], height: 22 },
];

/** Around pad 39B in 2026. */
export const landmarksB: readonly Landmark[] = [
  { id: 'assembly', name: 'Vehicle Assembly Building', place: [-2935, -4560], height: 160 },
  { id: 'pad-a', name: 'Launch pad A', place: [1610, -2090], height: 80 },
  { id: 'oxygen', name: 'Liquid oxygen', place: [-290, 285], height: 22 },
  { id: 'hydrogen', name: 'Liquid hydrogen', place: [290, 285], height: 27 },
  { id: 'lightning', name: 'Lightning tower', place: [92, -38], height: 181 },
];
/**
 * The middle of the older pad 39A, from which Falcon 9 flew until December 2025, seen from the launch mount of Starship:
 * from their coordinates.
 */
export const PAD_A: readonly [east: number, north: number] = [-323, 44];

/**
 * Around the pad of Starship at the end of 2026, seen from its launch mount, with heights above the ground there. The
 * round tank of the Space Shuttle for hydrogen now holds methane: nasaspaceflight.com, 9 December 2024. The rows of
 * tanks are east of the mount, and the water is behind the tower: the same, 23 July 2025. How far is a sketch.
 */
export const landmarksStarship: readonly Landmark[] = [
  { id: 'assembly', name: 'Vehicle Assembly Building', place: [-4868, -2426], height: 160 },
  { id: 'pad-b', name: 'Launch pad B', place: [-1933, 2134], height: 14 },
  { id: 'falcon', name: 'Falcon 9 pad', place: [-350, 56], height: 118 },
  { id: 'hangar', name: 'Falcon hangar', place: [-323, -306], height: 22 },
  { id: 'oxygen', name: 'Liquid oxygen', place: [80, -56], height: 9 },
  { id: 'methane', name: 'Liquid methane', place: [-33, 329], height: 22 },
  { id: 'water', name: 'Water for the launch', place: [-78, -20], height: 7 },
  { id: 'arms', name: 'Catch arms', place: [-22, 0], height: 88 },
];
/** Three towers of about 181 m carry wires that catch lightning: NASA, "Launch Complex 39B". Their places are a sketch. */
export const lightningTowers: readonly (readonly [east: number, north: number])[] = [
  [92, -38],
  [-92, -38],
  [-6, 104],
];

/**
 * The arms of the launch tower of Artemis, m above its deck: NASA, "Mobile launcher umbilicals". They let go when the
 * rocket lifts off, except for the one through which the crew went in, which was moved away minutes before.
 */
export const armsB: readonly { height: number; wide: number; swings: number | null }[] = [
  { height: 42.7, wide: 1.8, swings: 0.05 },
  { height: 54.9, wide: 1.6, swings: 0.05 },
  { height: 61, wide: 2.2, swings: 0.05 },
  { height: 73.2, wide: 2.2, swings: 0.05 },
  { height: 83.5, wide: 2.8, swings: null },
  { height: 85.3, wide: 1.6, swings: 0.05 },
];

/**
 * The nine arms of the tower: height above the platform, and when they swing back, in s after 13:32:00 UTC. Four had
 * done so before the replay begins, and the others go with the rocket.
 */
export const arms: readonly { height: number; swings: number | null }[] = [
  { height: 18.3, swings: null },
  { height: 36.6, swings: null },
  { height: 41, swings: null },
  { height: 46.5, swings: 0.6 },
  { height: 63.5, swings: 0.6 },
  { height: 68.5, swings: 0.6 },
  { height: 82.3, swings: 0.6 },
  { height: 94.5, swings: 0.6 },
  { height: 98.5, swings: null },
];
/** Seconds that an arm takes. */
export const ARM_SECONDS = 7.5;
