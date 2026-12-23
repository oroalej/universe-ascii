import { type EarthView, eyeOver, seenOnEarth } from '@/app/earthPast.ts';
import { DAY, HOUR, waveReach } from '@/core/earth/impact.ts';
import { earthNames, nameAt, spotAt } from '@/core/earth/places.ts';
import { addScaled, cross, dot, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';

/** Names in the story of the Earth. */
export const earthMarks = [
  { id: 'earth-itself', label: 'Earth' },
  { id: 'earth-body', label: 'Another young planet' },
  { id: 'earth-asteroid', label: 'Asteroid, 14 km wide' },
  { id: 'earth-crater', label: 'Chicxulub crater' },
  { id: 'earth-wave', label: 'Tsunami' },
  { id: 'earth-ejecta', label: 'Rock thrown into space' },
  { id: 'earth-strike', label: 'Impact' },
  ...earthNames.map(({ id, label }) => ({ id, label })),
];

export interface EarthMark {
  id: string;
  /** Relative to the camera, km. */
  at: Vec3;
  /** Pixels to the right of it where the name begins, or the name stands in the middle of it. */
  aside: number | null;
}

/** How far a place must be from the edge of the globe: the sine of its height for the camera. */
const IN_VIEW = 0.24;

export function locateEarthMarks(view: EarthView): EarthMark[] {
  const { moment, sinceImpact, radius, look, asteroid, middle } = view;
  const marks: EarthMark[] = [];
  const eye = eyeOver(view);
  const away = length(eye);
  /** Whether the camera sees this place on the ground from well above. */
  const visible = (way: Readonly<Vec3>, height = IN_VIEW): boolean => {
    const up = dot(eye, way) - radius;
    return up > height * Math.sqrt(away * away + radius * radius - 2 * radius * dot(eye, way));
  };
  const mark = (id: string, way: Readonly<Vec3>, aside: number | null, height?: number) => {
    if (visible(way, height))
      marks.push({ id, at: seenOnEarth(view, scale([0, 0, 0], way, radius)), aside });
  };
  if (moment < -4540e6) marks.push({ id: 'earth-itself', at: middle, aside: null });
  if (asteroid && sinceImpact > -280 && sinceImpact < -25) {
    marks.push({ id: 'earth-asteroid', at: asteroid, aside: 14 });
  }
  for (const { way, since } of view.strikes) if (since > 0.15) mark('earth-strike', way, 16);

  const crater = spotAt('chicxulub', moment);
  if (sinceImpact > 20 * 60 && sinceImpact < 12 * DAY) mark('earth-crater', crater, 14);
  if (sinceImpact > 90 && sinceImpact < 900) {
    const aloft = scale([0, 0, 0], crater, 1.1 * radius);
    marks.push({ id: 'earth-ejecta', at: seenOnEarth(view, aloft), aside: 60 });
  }
  if (sinceImpact > 10 * 60 && sinceImpact < 1.8 * DAY) {
    // Where the first crest meets the way towards the camera, or the open Pacific.
    const reach = waveReach(sinceImpact) / radius;
    const towards = normalize([0, 0, 0], eye);
    const aside = cross([0, 0, 0], cross([0, 0, 0], crater, towards), crater);
    if (sinceImpact < 5 * HOUR) addScaled(aside, aside, crater, 0.4);
    normalize(aside, aside);
    const way = scale([0, 0, 0], crater, Math.cos(reach));
    addScaled(way, way, aside, Math.sin(reach));
    mark('earth-wave', normalize(way, way), 10);
  }
  // Names of today would hide the first hours after the impact.
  if (sinceImpact > -400 && sinceImpact < 3 * DAY) return marks;
  if (look.iceTo < 12) return marks;
  for (const name of earthNames) {
    const way = nameAt(name, moment);
    if (way)
      mark(name.id, way, name.kind === 'event' ? 10 : null, name.kind === 'event' ? 0.16 : 0.34);
  }
  return marks;
}
