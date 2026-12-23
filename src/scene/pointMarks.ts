import {
  fromCamera,
  inFrame,
  massShare,
  pairFrame,
  type PointBody,
  pointsInView,
  pointsOf,
  pointSystem,
  type PointView,
} from '@/app/lagrange.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { type Flat, type PointId, POINTS } from '@/core/gravity/lagrange.ts';
import { haloWay, JPL_MOON_SHARE, MOON_HALOS } from '@/core/gravity/pointWays.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

const idOf = (point: PointId): string => `point-${point}`;
const BOTH = 'point-both';
const WIDTH = 'point-width';
const HALO_NAMES: Record<(typeof MOON_HALOS)[number]['id'], string> = {
  capstone: 'Orbit of the kind that CAPSTONE tried out',
  halo: 'Halo orbit, like that of a relay satellite',
};
const haloId = (id: string): string => `point-orbit-${id}`;

/** Names of Lagrange points and what is there. The text of some depends on the two bodies. */
export const pointMarks: readonly { id: string; label: string }[] = [
  ...POINTS.map((point) => ({ id: idOf(point), label: point })),
  { id: BOTH, label: 'L1 and L2' },
  { id: WIDTH, label: '' },
  ...MOON_HALOS.map(({ id }) => ({ id: haloId(id), label: HALO_NAMES[id] })),
];

/** Such as "1.50 million km". */
const longWay = (km: number): string =>
  km > 1e6
    ? `${(km / 1e6).toPrecision(3)} million km`
    : `${(Math.round(km / 1000) * 1000).toLocaleString('en')} km`;

export interface PointMark {
  id: string;
  text: string;
  /** Relative to the camera, km. */
  at: Vec3;
  /** Whether it is only shown while L1 and L2 can be told apart, or only while they cannot. */
  when: 'always' | 'apart' | 'together';
}

/** The point of a path that is highest above the plane of both bodies. */
function topOf(id: (typeof MOON_HALOS)[number]['id']): Vec3 {
  const { places, points } = haloWay(MOON_HALOS.find((halo) => halo.id === id)!);
  let best = 0;
  for (let i = 0; i < points; i++) if (places[i * 3 + 2] < places[best * 3 + 2]) best = i;
  const shift = massShare('moon') - JPL_MOON_SHARE;
  return [places[best * 3] + shift, places[best * 3 + 1], places[best * 3 + 2]];
}
let tops: { id: string; top: Vec3 }[] | null = null;

/** All names of the system in view, the most important ones first. */
export function locatePointMarks(
  simulation: Simulation,
  settings: { points: PointView | null; focusId: string },
): PointMark[] {
  const id: PointBody | null = pointsInView(settings);
  const frame = id && pairFrame(simulation, id, simulation.snapshot.tdb);
  if (!id || !frame) return [];
  const places = pointsOf(id);
  const { called } = pointSystem(id);
  const at = ([x, y]: Readonly<Flat>, z = 0): Vec3 => {
    const place = inFrame(frame, x, y, z);
    return fromCamera(simulation, place.map((v, axis) => v + frame.origin[axis]) as Vec3);
  };
  const away = longWay((places.L2[0] - 1) * frame.distance);
  const marks: PointMark[] = POINTS.map((point) => ({
    id: idOf(point),
    text: called[point] ? `${point}, ${called[point]}` : point,
    at: at(places[point]),
    when: point === 'L1' || point === 'L2' ? 'apart' : 'always',
  }));
  marks.push(
    { id: BOTH, text: `L1 and L2, ${away} to either side`, at: at([1, 0]), when: 'together' },
    { id: WIDTH, text: away, at: at([(1 + places.L2[0]) / 2, 0]), when: 'apart' },
  );
  if (id === 'moon') {
    tops ??= MOON_HALOS.map((halo) => ({ id: haloId(halo.id), top: topOf(halo.id) }));
    for (const { id: mark, top } of tops) {
      const { label } = pointMarks.find((entry) => entry.id === mark)!;
      marks.push({ id: mark, text: label, at: at([top[0], top[1]], top[2]), when: 'apart' });
    }
  }
  return marks;
}
