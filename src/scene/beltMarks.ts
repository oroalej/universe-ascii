import {
  type BeltFrame,
  beltFrame,
  beltReach,
  type Face,
  fromMagnet,
  hasBelts,
  onFace,
} from '@/app/radiation.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { DEG } from '@/core/constants.ts';
import { apply } from '@/core/math/mat3.ts';
import { add, distance, dot, length, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodyAxes, groundNormal, groundPoint } from '@/core/orientation/index.ts';
import { passingBeltOn } from '@/core/physics/earthBelts.ts';
import type { BeltPlanet } from '@/core/physics/radiationBelts.ts';

interface FaceMark {
  text: string;
  face: Face;
  /** Distance and magnetic latitude, degrees. */
  l: number;
  latitude?: number;
}

/** Stands for the edge of the cold plasma, which moves. */
const EDGE = -1;

/** What there is on the cut through the belts of a planet, the most important first. */
const FACE_MARKS: Record<BeltPlanet, readonly FaceMark[]> = {
  earth: [
    { text: 'Inner belt: protons', face: 1, l: 1.85 },
    { text: 'Outer belt: electrons', face: 1, l: 4.7, latitude: 14 },
    { text: 'Gap', face: 0, l: 2.75 },
    { text: 'Edge of the cold plasma', face: 0, l: EDGE, latitude: 30 },
    { text: 'GPS satellites cross here', face: 0, l: 4.17 },
    { text: 'Geostationary satellites', face: 0, l: 6.62 },
  ],
  jupiter: [
    { text: 'Electrons', face: 0, l: 3.6, latitude: 20 },
    { text: 'Ions', face: 1, l: 3.6, latitude: 20 },
    { text: 'Fewer ions around the orbit of Io', face: 1, l: 5.9, latitude: 8 },
    { text: 'Glows in radio light', face: 0, l: 1.5 },
    { text: 'Main ring takes ions away', face: 1, l: 1.81 },
  ],
  saturn: [
    { text: 'Electrons', face: 0, l: 2.9, latitude: 16 },
    { text: 'Ions', face: 1, l: 2.8, latitude: 16 },
    { text: 'Gap made by Mimas', face: 1, l: 3.08 },
    { text: 'Gap made by Enceladus', face: 1, l: 3.95 },
    { text: 'Tethys ends the ion belts', face: 1, l: 4.89, latitude: 6 },
    { text: 'Empty: the rings take everything', face: 0, l: 1.7 },
    { text: 'Belt inside the rings', face: 1, l: 1.15 },
  ],
  uranus: [
    { text: 'Electrons', face: 0, l: 6.6, latitude: 14 },
    { text: 'Ions', face: 1, l: 6.6, latitude: 14 },
    { text: 'Fewer around the orbit of Miranda', face: 0, l: 5.25 },
    { text: 'Fewer around the orbit of Ariel', face: 0, l: 7.7 },
    { text: 'Fewer around the orbit of Umbriel', face: 0, l: 10.8 },
    { text: 'Nothing measured inside', face: 1, l: 4 },
  ],
  neptune: [
    { text: 'Electrons', face: 0, l: 7, latitude: 14 },
    { text: 'Ions', face: 1, l: 7, latitude: 14 },
    { text: 'Fewer around the orbit of Proteus', face: 0, l: 4.9 },
    { text: 'Triton shapes the outer edge', face: 1, l: 13 },
  ],
};

const MOST = Math.max(...Object.values(FACE_MARKS).map(({ length: count }) => count));
const markId = (index: number) => `belt-${index}`;
const STORM = 'belt-storm';
const SCALE = 'belt-scale';
const ANOMALY = 'belt-anomaly';
const SINGLES = ['belt-ion', 'belt-electron'] as const;
const SINGLE_NAMES = {
  ions: 'One ion, circles widened',
  electrons: 'One electron, circles widened',
} as const;

/** Names in the radiation belts. The text of most depends on the planet. */
export const beltMarks: readonly { id: string; label: string }[] = [
  ...Array.from({ length: MOST }, (_, i) => ({ id: markId(i), label: '' })),
  { id: STORM, label: '' },
  { id: SCALE, label: '' },
  { id: ANOMALY, label: 'South Atlantic Anomaly' },
  { id: SINGLES[0], label: '' },
  { id: SINGLES[1], label: '' },
];

export interface BeltMark {
  id: string;
  text: string;
  /** Relative to the camera, km. */
  at: Vec3;
}

/** Where the inner belt comes closest to the ground: most protons 500 km up in the map of tools/radiation. */
const ANOMALY_PLACE = { lat: -30, lon: -45, height: 500 };

/** Null where the Earth is in front of it. */
function locateAnomaly(simulation: Simulation): Vec3 | null {
  const view = simulation.views.get('earth')!;
  const { radius } = view.body;
  const ground = groundPoint(radius, ANOMALY_PLACE);
  const up = groundNormal(radius, ground);
  const at = add([0, 0, 0], ground, scale(up, up, ANOMALY_PLACE.height));
  apply(at, bodyAxes(view.body, simulation.snapshot.tdb), at);
  add(at, at, view.local);
  const along = dot(view.local, at) / dot(at, at);
  const nearest = scale([0, 0, 0], at, along);
  return along < 1 && distance(nearest, view.local) < radius.mean ? null : at;
}

/** Whether a place is not behind the planet, both on the axes of the magnet. */
function inSight({ eye, planet }: BeltFrame, place: Readonly<Vec3>): boolean {
  const way = sub([0, 0, 0], place, eye);
  const share = dot(sub([0, 0, 0], planet, eye), way) / dot(way, way);
  if (share > 1) return true;
  const nearest = add([0, 0, 0], eye, scale([0, 0, 0], way, share));
  return length(sub([0, 0, 0], nearest, planet)) > 1.02;
}

/** All names in the belts that are in view, the most important first. */
export function locateBeltMarks(
  simulation: Simulation,
  { belts, focusId }: { belts: boolean; focusId: string },
): BeltMark[] {
  const id = belts && hasBelts(focusId) ? focusId : null;
  const frame = id && beltFrame(simulation, id);
  // The faces close when the camera looks along the axis.
  if (!id || !frame || frame.near < 0.5) return [];
  if (!simulation.radiation.tableOf(id, simulation.snapshot.tdb)) return [];
  const open = frame.opening > 0.5;
  const marks: BeltMark[] = [];
  const mark = (name: string, text: string, face: Face, l: number, latitude = 0) => {
    const place = onFace(frame, face, l, latitude * DEG);
    if (open && inSight(frame, place)) marks.push({ id: name, text, at: fromMagnet(frame, place) });
  };
  if (id === 'earth') {
    const storm = passingBeltOn(simulation.snapshot.tdb);
    if (storm) mark(STORM, `Extra belt since the storm of ${storm.since}`, 0, storm.at);
    const at = locateAnomaly(simulation);
    if (at) marks.push({ id: ANOMALY, text: 'South Atlantic Anomaly', at });
  }
  const { edge } = simulation.radiation;
  FACE_MARKS[id].forEach(({ text, face, l, latitude }, i) => {
    mark(markId(i), text, face, l === EDGE ? edge : l, latitude);
  });
  const reach = Math.floor(beltReach(id));
  mark(SCALE, `${reach} radii`, 0, reach);
  for (const [i, { kind, place }] of simulation.radiation.singles.slice(0, 2).entries()) {
    // On the near side, where its spiral is in front of the rest.
    const near = place[0] * frame.eye[0] + place[1] * frame.eye[1] > 0;
    const at = fromMagnet(frame, place);
    if (near) marks.push({ id: SINGLES[i], text: SINGLE_NAMES[kind], at });
  }
  return marks;
}
