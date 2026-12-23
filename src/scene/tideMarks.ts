import type { Simulation } from '@/app/Simulation.ts';
import { edgeSpot, moonPlace, seenFrom, shownLap, type TideView } from '@/app/tides.ts';
import { addScaled, length, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { arcsAt, BROKEN, MARS, ringAt } from '@/core/tides/tornMoon.ts';
import {
  cloudRadius,
  discRadius,
  EVENT,
  GRAVITATIONAL_KM,
  halvesAt,
  LEFTOVER,
  STAR_KM,
  starPlaceAt,
  TORN,
} from '@/core/tides/tornStar.ts';
import { scaleStrength, TIDE_SCALES, visitorAt, VISITOR_FROM } from '@/scene/TornStar.ts';

const suns = (Math.round(EVENT.hole / 1e4) * 1e4).toLocaleString('en-US');

/** Names in the stories of what is torn apart. */
export const tideMarks = [
  { id: 'tide-star', label: 'Star' },
  { id: 'tide-hole', label: `Black hole, ${suns} Suns` },
  { id: 'tide-escapes', label: 'This half escapes' },
  { id: 'tide-returns', label: 'This half falls back' },
  { id: 'tide-left', label: 'What is left of the star' },
  { id: 'tide-cloud', label: 'Glowing cloud' },
  { id: 'tide-disc', label: 'Disc of hot gas' },
  { id: 'tide-visitor', label: 'Star or small black hole' },
  { id: 'tide-earth-orbit', label: 'Earth’s orbit, for size' },
  { id: 'tide-neptune-orbit', label: 'Neptune’s orbit, for size' },
  { id: 'tide-mars', label: 'Mars' },
  { id: 'tide-phobos', label: 'Phobos' },
  { id: 'tide-limit', label: 'It breaks up here' },
  { id: 'tide-inwards', label: 'Falls ahead, towards Mars' },
  { id: 'tide-outwards', label: 'Falls behind, away from Mars' },
  { id: 'tide-ring', label: 'Ring of rubble' },
  { id: 'tide-rain', label: 'Rubble rains down' },
] as const;
export type TideMarkId = (typeof tideMarks)[number]['id'];

export interface TideMark {
  id: TideMarkId;
  /** Relative to the camera, km. */
  at: Vec3;
  /** Of what it names, km: the name goes next to it. */
  radius: number;
}

/** The direction on the plane of the orbit that points to the right and a little towards the camera. */
function aside(view: TideView, angle: number): Vec3 {
  const facing = Math.atan2(view.eye[1], view.eye[0]) + angle;
  return [Math.cos(facing), Math.sin(facing), 0];
}

function starMarks(view: TideView, orbits: boolean): TideMark[] {
  const { moment, middle } = view;
  const away = length(middle);
  const marks: TideMark[] = [];
  const mark = (id: TideMarkId, place: Readonly<Vec3>, radius = 0) =>
    marks.push({ id, at: seenFrom(view, place), radius });
  if (moment < 0.02) mark('tide-star', starPlaceAt(moment), (moment < -0.01 ? 1 : 2.3) * STAR_KM);
  mark('tide-hole', [0, 0, 0], Math.sqrt(27) * GRAVITATIONAL_KM);
  if (moment > 0.12 && moment < TORN.firstBack) {
    const [escapes, returns] = halvesAt(moment);
    mark('tide-escapes', escapes);
    mark('tide-returns', returns);
  }
  if (moment > 0.3 && moment < 12 && LEFTOVER) mark('tide-left', starPlaceAt(moment), STAR_KM);
  if (moment > 14 && moment < 120 && cloudRadius(moment) < 0.7 * away) {
    mark('tide-cloud', scale([0, 0, 0], [0, 0, 1], cloudRadius(moment)));
  }
  const disc = discRadius(moment);
  if (moment > 110 && disc < 1.2 * away)
    mark('tide-disc', scale([0, 0, 0], aside(view, 0.9), 0.6 * disc));
  if (moment > VISITOR_FROM) mark('tide-visitor', visitorAt(moment));
  if (orbits && moment > 1) {
    for (const { id, radius } of TIDE_SCALES) {
      if (scaleStrength(radius, away) < 0.4) continue;
      mark(id, scale([0, 0, 0], aside(view, 1.15), radius));
    }
  }
  return marks;
}

function moonMarks(
  view: TideView,
  orbits: boolean,
  { distance, yaw }: { distance: number; yaw: number },
): TideMark[] {
  const { moment, seconds } = view;
  const marks: TideMark[] = [];
  const mark = (id: TideMarkId, place: Readonly<Vec3>, radius = 0) =>
    marks.push({ id, at: seenFrom(view, place), radius });
  const afar = distance > 9000;
  const moon = moonPlace(seconds);
  if (moment < -0.12) mark('tide-phobos', moon, afar ? 0 : 12);
  if (afar) mark('tide-mars', scale([0, 0, 0], aside(view, 0.5), 0.6 * MARS.radius));
  if (afar && orbits && moment < 10) {
    mark('tide-limit', scale([0, 0, 0], aside(view, 0.9), BROKEN.breaksAt));
  }
  if (!afar && moment > -0.06 && moment < BROKEN.endDays) {
    const lap = shownLap(seconds);
    arcsAt(moment).forEach(([ahead, away], i) => {
      const place: Vec3 = [away * Math.cos(lap + ahead), away * Math.sin(lap + ahead), 0];
      const way = sub([0, 0, 0], place, moon);
      const apart = length(way);
      if (apart < 0.12 * distance) return;
      // Most of an arc is soon out of the picture. Its name stays in it.
      const share = Math.min(1, (0.36 * distance) / apart);
      mark(i ? 'tide-outwards' : 'tide-inwards', addScaled(place, moon, way, share));
    });
  }
  const { inner, outer, left } = ringAt(moment);
  if (moment > 40 && left > 0.15) {
    mark('tide-ring', scale([0, 0, 0], aside(view, 0.8), (inner + outer) / 2));
  }
  if (moment > 1.2e9 && left > 0.1) {
    mark(
      'tide-rain',
      distance < 6000 ? edgeSpot(seconds, yaw, -0.12) : scale([0, 0, 0], aside(view, -0.5), inner),
    );
  }
  return marks;
}

export function locateTideMarks({ tideView: view, rig }: Simulation, orbits: boolean): TideMark[] {
  if (!view) return [];
  return view.story.id === 'star' ? starMarks(view, orbits) : moonMarks(view, orbits, rig);
}
