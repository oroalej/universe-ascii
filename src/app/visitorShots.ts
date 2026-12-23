import { AU_KM, DEG } from '@/core/constants.ts';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import { visits, type VisitId } from '@/core/visitors/index.ts';

/** Where the camera is at a second of a stage. What is not given goes on smoothly to where it is given next. */
interface Mark {
  at: number;
  /** Around the visitor, and up from the plane of the planets, degrees on ecliptic axes. */
  yaw?: number;
  pitch?: number;
  /** Distance of the camera, in distances of the Earth from the Sun. */
  far?: number;
  /** With 1 it is counted in distances of the visitor from the Sun instead. */
  along?: number;
  /** Where the camera looks: 0 at the visitor, 1 at the Sun. */
  sun?: number;
}
type Shots = Readonly<Record<string, readonly Mark[]>>;

const km = (value: number): number => value / AU_KM;

const SHOTS: Readonly<Record<VisitId, Shots>> = {
  oumuamua: {
    // Between it and the Sun, with Lyra behind it.
    'from-stars': [
      { at: 0, yaw: 116, pitch: -44, far: 0.3, along: 1, sun: 0 },
      { at: 6, yaw: 112, pitch: -42 },
    ],
    // It overtakes the camera, which turns to look after it.
    fall: [
      { at: 0, yaw: 150, pitch: -10 },
      { at: 5.5, yaw: 262, pitch: 38, far: 0.45 },
      { at: 8, along: 1, sun: 0 },
    ],
    sun: [
      { at: 0, yaw: 292, pitch: 30, far: 2.1, along: 0, sun: 0.6 },
      { at: 6, yaw: 306, pitch: 17, far: 1.25, sun: 0.75 },
      { at: 11, sun: 0.4 },
    ],
    earth: [
      { at: 0, yaw: 318, pitch: 24, far: 1.1, sun: 0.25 },
      { at: 6, yaw: 330, pitch: 28, far: 0.52, sun: 0 },
    ],
    found: [
      { at: 3, yaw: 345, pitch: 26, far: 0.62 },
      { at: 9, yaw: 352, pitch: 20, far: 0.75 },
    ],
    // From the side of the Sun, so that its lit side shows.
    flicker: [
      { at: 0, yaw: 346, pitch: 16, far: 0.5, sun: 0 },
      { at: 5, yaw: 282, pitch: 12, far: km(0.42) },
      { at: 15, yaw: 256, pitch: 20, far: km(0.34) },
    ],
    push: [
      { at: 0, yaw: 253, pitch: 22 },
      { at: 4, yaw: 246, pitch: 40, far: km(60_000) },
      { at: 12, yaw: 240, pitch: 46, far: km(95_000) },
      { at: 14, sun: 0 },
    ],
    last: [
      { at: 4, yaw: 228, pitch: 44, far: 5.4, sun: 0.5 },
      { at: 9, yaw: 222, pitch: 42, far: 6.2 },
    ],
    // At last from behind the Sun, with Pegasus ahead of it.
    away: [
      { at: 5, yaw: 208, pitch: 34, far: 62, sun: 0.5 },
      { at: 10, yaw: 192, pitch: 22, far: 120 },
      { at: 18, yaw: 172, pitch: -8, far: 760 },
    ],
  },
  borisov: {
    'from-stars': [
      { at: 0, yaw: 250, pitch: -30, far: 0.3, along: 1, sun: 0 },
      { at: 5, yaw: 244, pitch: -26 },
    ],
    awake: [
      { at: 0, yaw: 214, pitch: -6 },
      { at: 6, yaw: 120, pitch: 34, far: 0.5 },
      { at: 9, yaw: 100, pitch: 36, far: 0.9, along: 1 },
    ],
    found: [
      { at: 4, yaw: 88, pitch: 34, far: 4.6, along: 0, sun: 0.35 },
      { at: 10, yaw: 84, pitch: 30, far: 4.2, sun: 0.3 },
    ],
    comet: [
      { at: 4, yaw: 50, pitch: 26, far: km(9e5), sun: 0 },
      { at: 7, yaw: 42, far: km(6e5) },
      { at: 11.5, yaw: 20, pitch: 16, far: km(3.4) },
      { at: 15, yaw: 10, pitch: 14, far: km(2.8), sun: 0 },
    ],
    sun: [
      { at: 4, yaw: 40, pitch: 30, far: 5.2, sun: 0.55 },
      { at: 12, yaw: 74, pitch: 34, far: 5.4, sun: 0.5 },
    ],
    outburst: [
      { at: 4, yaw: 122, pitch: 24, far: km(3e5), sun: 0 },
      { at: 7.5, yaw: 128, pitch: 16, far: km(560) },
      { at: 12, yaw: 132, pitch: 14, far: km(430), sun: 0 },
    ],
    away: [
      { at: 4, yaw: 122, pitch: 28, far: 48, sun: 0.5 },
      { at: 9, yaw: 102, pitch: 24, far: 115 },
      { at: 16, yaw: 78, pitch: 14, far: 860 },
    ],
  },
  'atlas-3i': {
    'from-stars': [
      { at: 0, yaw: 136, pitch: 8, far: 0.3, along: 1, sun: 0 },
      { at: 5, yaw: 130, pitch: 10 },
    ],
    early: [
      { at: 0, yaw: 168, pitch: 14 },
      { at: 6, yaw: 268, pitch: 30, far: 0.6, along: 1 },
    ],
    found: [
      { at: 3, yaw: 280, pitch: 42, far: 7.6, along: 0, sun: 0.36 },
      { at: 10, yaw: 284, pitch: 44, far: 7.2, sun: 0.42 },
    ],
    wake: [
      { at: 4, yaw: 330, pitch: 36, far: km(2.8e4), sun: 0 },
      { at: 8, yaw: 336, pitch: 32, far: km(2.2e4) },
      { at: 14, yaw: 342, pitch: 28, far: km(4e5), sun: 0 },
    ],
    plane: [
      { at: 5, yaw: 326, pitch: 6, far: 5.6, sun: 0.5 },
      { at: 10, yaw: 312, pitch: 50, far: 6 },
    ],
    mars: [
      { at: 5, yaw: 300, pitch: 40, far: 0.62, sun: 0 },
      { at: 11, yaw: 288, pitch: 34, far: 0.7 },
    ],
    sun: [
      { at: 5, yaw: 280, pitch: 40, far: 4.6, sun: 0.7 },
      { at: 12, yaw: 272, pitch: 36, far: 4.2, sun: 0.6 },
    ],
    tail: [
      { at: 4, yaw: 262, pitch: 32, far: km(1.7e7), sun: 0 },
      { at: 7, yaw: 260, far: km(1.2e7) },
      { at: 11, yaw: 296, pitch: 18, far: km(11) },
      { at: 15, yaw: 312, pitch: 14, far: km(9), sun: 0 },
    ],
    watched: [
      { at: 6, yaw: 272, pitch: 40, far: 4.4, sun: 0.4 },
      { at: 12, yaw: 250, pitch: 44, far: 4.8 },
    ],
    jupiter: [
      { at: 6, yaw: 222, pitch: 30, far: 1.15, sun: 0 },
      { at: 11, yaw: 210, pitch: 26, far: 1.3 },
    ],
    away: [
      { at: 4, yaw: 222, pitch: 32, far: 36, sun: 0.5 },
      { at: 8, yaw: 238, pitch: 28, far: 80 },
      { at: 15, yaw: 259, pitch: 14, far: 760 },
    ],
  },
  // Around to where the three ways out lie apart from each other.
  together: {
    before: [
      { at: 0, yaw: 304, pitch: 40, far: 13, along: 0, sun: 1 },
      { at: 6, yaw: 296, pitch: 34, far: 9 },
    ],
    oumuamua: [
      { at: 4, yaw: 284, pitch: 26, far: 4.6 },
      { at: 10, yaw: 268, pitch: 30, far: 6 },
    ],
    borisov: [
      { at: 5, yaw: 246, pitch: 30, far: 9 },
      { at: 10, yaw: 234, pitch: 34, far: 11 },
    ],
    'atlas-3i': [
      { at: 6, yaw: 216, pitch: 38, far: 9.5 },
      { at: 11, yaw: 207, pitch: 38, far: 15 },
    ],
    today: [
      { at: 4, yaw: 198, pitch: 34, far: 150 },
      { at: 11, yaw: 187, pitch: 36, far: 420 },
    ],
  },
};

/** Whichever of these has a value at a second of the story. Distances are logarithms of km. */
export interface VisitorShot {
  yaw: number;
  pitch: number;
  far: number;
  along: number;
  sun: number;
}
type Track = keyof VisitorShot;
const TRACKS: readonly Track[] = ['yaw', 'pitch', 'far', 'along', 'sun'];
const inUnits = (track: Track, value: number): number =>
  track === 'far' ? Math.log(value) : track === 'yaw' || track === 'pitch' ? value * DEG : value;

function film(id: VisitId): (seconds: number) => VisitorShot {
  const { stages, stageStarts } = visits.find((visit) => visit.id === id)!;
  const ways = TRACKS.map((track) => {
    const points = stages.flatMap((stage, i) =>
      SHOTS[id][stage.id].flatMap(({ at, [track]: value }) =>
        value === undefined ? [] : [[stageStarts[i] + at, inUnits(track, value)] as const],
      ),
    );
    return [track, wayThrough(points)] as const;
  });
  return (seconds) =>
    Object.fromEntries(ways.map(([track, way]) => [track, way(seconds)])) as unknown as VisitorShot;
}

const films = new Map<VisitId, (seconds: number) => VisitorShot>();
/** How the camera looks at a second of the story, before the user moves it. */
export function visitorShot(id: VisitId, seconds: number): VisitorShot {
  let shotAt = films.get(id);
  if (!shotAt) films.set(id, (shotAt = film(id)));
  return shotAt(seconds);
}

/** Distance of the camera in km, for a visitor that is so many km from the Sun. */
export const shotDistance = ({ far, along }: VisitorShot, fromSun: number): number =>
  Math.exp(far) * AU_KM * (fromSun / AU_KM) ** along;
