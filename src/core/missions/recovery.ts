import { ramp } from '@/core/stories/stages.ts';

/**
 * How Columbia was picked up from the Pacific, in s after it hit the water. NASA SP-4029, "Entry, splashdown and
 * recovery", gives the times of the turn, the collar, the hatch and the way out. What happened in between is estimated
 * after the account of the Naval History and Heritage Command.
 */
export const RECOVERY = {
  /** The place is in view so long before that. */
  lead: 9,
  /** Three bags fill slowly, and pull the capsule upright. */
  bagsFill: [70, 440],
  turns: [440, 466],
  swimmersJump: 520,
  collar: [770, 805],
  rafts: [880, 960],
  /** The hatch opens for a moment, and three suits go in. */
  hatch: 1825,
  /** They climb out, one after the other. */
  crew: [2215, 2260, 2305],
} as const;

/** Bags, m wide, and where they sit next to the tip of the capsule: NASA TN D-7081. */
export const BAGS: readonly { wide: number; at: readonly [number, number, number] }[] = [
  { wide: 1.09, at: [3.5, 0.72, -0.2] },
  { wide: 1.09, at: [3.5, -0.72, -0.2] },
  { wide: 0.86, at: [3.45, 0, 0.78] },
];

/** What gets a name on the screen, from when to when, and where it is in m: up, east and north. */
export const seenAfloat: readonly {
  id: string;
  name: string;
  from: number;
  to: number;
  place: readonly [number, number, number] | 'helicopter';
}[] = [
  { id: 'upside', name: 'Upside down', from: 6, to: 442, place: [1.7, 0, 0] },
  { id: 'bags', name: 'Air bags', from: 470, to: 1100, place: [3.9, 1, 0] },
  {
    id: 'collar',
    name: 'Collar that keeps it afloat',
    from: 810,
    to: 1800,
    place: [0.5, -2.3, -1],
  },
  { id: 'raft', name: 'Raft', from: 960, to: 2300, place: [0.7, 6, -1.2] },
  { id: 'crew', name: 'The crew', from: 2330, to: Infinity, place: [1.6, 5.6, -1.4] },
  { id: 'helicopter', name: 'Helicopter 66', from: 2200, to: Infinity, place: 'helicopter' },
];

const ease = (s: number): number => s * s * (3 - 2 * s);
export const share = (t: number, [from, to]: readonly [number, number]): number =>
  ease(ramp(t, from, to));

/** Waves were 3 ft high: NASA SP-4029. Height of the water at a place, m, some s after any moment. */
export const swell = (east: number, north: number, clock: number): number =>
  0.26 * Math.sin(0.9 * clock + 0.21 * east + 0.12 * north) +
  0.12 * Math.sin(1.7 * clock - 0.33 * east + 0.4 * north);
