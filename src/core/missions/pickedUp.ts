import { share } from '@/core/missions/recovery.ts';

/**
 * How the crew of Artemis II was picked up from the Pacific, in s after the splashdown at 00:07:27 UTC on 11 April 2026.
 * Times: Astronomy magazine, "As it happened: Artemis 2 splashes down". What happened in between is estimated after NASA,
 * "Splashdown 101".
 */
export const PICKED_UP = {
  /** The place is in view so long before that. */
  lead: 9,
  bagsFill: [14, 150],
  boats: [900, 2200],
  collar: [4350, 4590],
  /** The raft below the hatch, which they call the front porch. */
  porch: [4480, 4590],
  /** Koch and Glover, and then Hansen and Wiseman. */
  crew: [5012, 5090, 5170, 5252],
  /** The raft is taken away from the capsule, to a place with more room for the helicopters. */
  drifts: [5400, 5900],
  helicopters: [5880, 6400],
} as const;

/** Five orange bags on the top of the capsule keep it upright: angle around it, and how far out. */
export const FLOATS: readonly number[] = [0, 1, 2, 3, 4].map((i) => ((i + 0.5) * 2 * Math.PI) / 5);

/** Where the raft with the crew is, m to the east and to the north. */
export function porchAt(t: number): readonly [east: number, north: number] {
  const away = share(t, PICKED_UP.drifts);
  return [4.5 + 9 * away, -0.6 - 11 * away];
}

/** What gets a name on the screen, from when to when, and where it is in m: up, east and north. */
export const seenPickedUp: readonly {
  id: string;
  name: string;
  from: number;
  to: number;
  place: readonly [number, number, number] | 'porch' | 'helicopter' | 'ship';
}[] = [
  { id: 'floats', name: 'Air bags', from: 60, to: 1500, place: [3.9, 1.2, 0] },
  { id: 'boats', name: 'Navy divers', from: 2300, to: 4300, place: [1.6, 9, 5] },
  {
    id: 'steady',
    name: 'Collar that keeps it steady',
    from: 4600,
    to: 5000,
    place: [0.6, -3, -1.4],
  },
  { id: 'porch', name: 'The front porch', from: 4600, to: 5030, place: 'porch' },
  { id: 'crew-of-four', name: 'The crew', from: 5270, to: Infinity, place: 'porch' },
  { id: 'hawk', name: 'MH-60S Sea Hawk', from: 5950, to: Infinity, place: 'helicopter' },
  { id: 'murtha', name: 'USS John P. Murtha', from: 0, to: Infinity, place: 'ship' },
];

/** The ship waits this far away, m to the east and to the north. */
export const SHIP: readonly [east: number, north: number] = [-420, 1050];
