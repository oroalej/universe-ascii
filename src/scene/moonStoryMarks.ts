import {
  DRIFTING,
  ECLIPSES,
  GATHERING,
  MOLTEN,
  moonBodyAxes,
  type MoonView,
  NOW,
  shadowTip,
  SWELL,
} from '@/app/moonStory.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { DEG } from '@/core/constants.ts';
import { apply } from '@/core/math/mat3.ts';
import { add, dot, length, scale, type Vec3 } from '@/core/math/vec3.ts';
import { basins } from '@/core/moon/basins.ts';
import { EARTH_RADIUS, MOON_RADIUS } from '@/core/moon/drift.ts';
import { evidence, TABLE_RADIUS } from '@/core/moon/evidence.ts';
import { startOf } from '@/core/moon/story.ts';
import { BULGE, bulgeStrength, clumpSpot, ROCHE, STRUCK, theiaSpot } from '@/scene/MoonStory.ts';

const LAVA = startOf('lava');

/** Places on the Moon with a name, degrees north and east: IAU Gazetteer of Planetary Nomenclature. */
const GROUND = [
  { id: 'imbrium', name: 'Sea of Rains', at: [34.7, -14.9], from: LAVA + 3 },
  { id: 'procellarum', name: 'Ocean of Storms', at: [20.7, -56.7], from: LAVA + 2 },
  { id: 'serenitatis', name: 'Sea of Serenity', at: [27.3, 18.4], from: LAVA + 1.5 },
  { id: 'tranquillitatis', name: 'Sea of Tranquility', at: [8.3, 30.8], from: LAVA },
  { id: 'crisium', name: 'Sea of Crises', at: [16.2, 59.1], from: LAVA + 4 },
  { id: 'nubium', name: 'Sea of Clouds', at: [-20.6, -17.3], from: LAVA + 2 },
  { id: 'copernicus', name: 'Copernicus, 800 million years old', at: [9.6, -20.1], from: NOW },
  { id: 'tycho', name: 'Tycho, 108 million years old', at: [-43.3, -11.4], from: NOW },
] as const;

const billions = (ago: number): string =>
  ago < 0.1e9 ? `${Math.round(ago / 1e6)} million` : `${(ago / 1e9).toFixed(2)} billion`;

/** Names in the story of the Moon. */
export const moonStoryMarks: readonly { id: string; label: string }[] = [
  { id: 'moon-story-theia', label: 'Theia' },
  { id: 'moon-story-young-earth', label: 'The young Earth' },
  { id: 'moon-story-arm', label: 'What is left of Theia' },
  { id: 'moon-story-roche', label: 'Closer in, clumps are torn apart' },
  { id: 'moon-story-earth', label: 'Earth' },
  { id: 'moon-story-moon', label: 'Moon' },
  { id: 'moon-story-large-earth', label: `Earth, drawn ${SWELL} times too large` },
  { id: 'moon-story-large-moon', label: `Moon, drawn ${SWELL} times too large` },
  { id: 'moon-story-bulge', label: 'Bulge of the seas, far too large' },
  { id: 'moon-story-pull', label: 'The Moon is this way' },
  { id: 'moon-story-shadow', label: 'Full shadow of the Moon' },
  { id: 'moon-story-half', label: 'Half shadow' },
  { id: 'moon-story-tip', label: 'The full shadow ends here' },
  ...basins.map(({ name }, i) => ({ id: `moon-story-basin-${i}`, label: name })),
  ...GROUND.map(({ id, name }) => ({ id: `moon-story-${id}`, label: name })),
  ...evidence.map(({ id, name, ago, day }) => ({
    id: `moon-story-${id}`,
    label: `${name}: ${billions(ago)} years ago, ${day[0].toFixed(1)}-hour day`,
  })),
];

export interface MoonStoryMark {
  id: string;
  /** Relative to the camera, km. */
  at: Vec3;
  /** Of what it names, km: the name goes next to it. */
  radius: number;
}

const wayTo = ([north, east]: readonly [number, number]): Vec3 => [
  Math.cos(north * DEG) * Math.cos(east * DEG),
  Math.cos(north * DEG) * Math.sin(east * DEG),
  Math.sin(north * DEG),
];
/** How long the name of a basin stays, seconds of the story. */
const NAMED_FOR = 3.4;

/** Names of places on the side of the Moon that faces the camera. */
function groundMarks(view: MoonView): MoonStoryMark[] {
  const { seconds, moon } = view;
  if (length(moon) > 12 * MOON_RADIUS) return [];
  const axes = moonBodyAxes(view);
  const found: MoonStoryMark[] = [];
  const mark = (id: string, at: readonly [number, number]) => {
    const out = apply([0, 0, 0], axes, wayTo(at));
    const spot = add([0, 0, 0], moon, scale([0, 0, 0], out, MOON_RADIUS));
    if (dot(out, spot) < -0.25 * length(spot))
      found.push({ id: `moon-story-${id}`, at: spot, radius: 0 });
  };
  // The latest first: it gets the room.
  for (let i = basins.length - 1; i >= 0; i--) {
    const since = seconds - STRUCK[i];
    if (since > 0.15 && since < NAMED_FOR) mark(`basin-${i}`, basins[i].at);
  }
  for (const { id, at, from } of GROUND) {
    if (seconds > from + 0.5 && seconds < (from < NOW ? DRIFTING + 1 : NOW + 12.5)) mark(id, at);
  }
  return found;
}

export function locateMoonStoryMarks(
  { moonView: view }: Simulation,
  orbits: boolean,
): MoonStoryMark[] {
  if (!view) return [];
  const { seconds, hours, ago, earth, moon, lap, swell } = view;
  const large = swell > 2;
  const marks: MoonStoryMark[] = groundMarks(view);
  const mark = (id: string, spot: Readonly<Vec3>, radius = 0) =>
    marks.push({ id: `moon-story-${id}`, at: add([0, 0, 0], earth, spot), radius });
  const around = (angle: number, away: number): Vec3 => [
    away * Math.cos(angle),
    away * Math.sin(angle),
    0,
  ];
  const facing = Math.atan2(-earth[1], -earth[0]);
  if (hours < 0) mark('theia', theiaSpot(hours), 3700);
  if (hours > 0.5 && hours < 6) {
    mark('arm', clumpSpot(hours), 1500);
  }
  if (seconds < GATHERING) mark('young-earth', [0, 0, 0], 1.05 * EARTH_RADIUS);
  else mark(large ? 'large-earth' : 'earth', [0, 0, 0], 1.05 * EARTH_RADIUS * swell);
  if (seconds > MOLTEN - 2 && length(moon) > 12 * MOON_RADIUS) {
    const id = `moon-story-${large ? 'large-moon' : 'moon'}`;
    marks.push({ id, at: moon, radius: MOON_RADIUS * swell });
  }
  if (!orbits) return marks;
  if (seconds > GATHERING + 2 && seconds < MOLTEN - 4) mark('roche', around(facing + 0.95, ROCHE));
  if (large && seconds > DRIFTING + 3) {
    // Each on its circle, one after the other around it.
    [...evidence].reverse().forEach(({ id, ago: then, away }, i) => {
      if (ago > then) return;
      mark(id, around(facing - 1.25 + 0.36 * i, away[0] * TABLE_RADIUS));
    });
  }
  if (bulgeStrength(seconds) > 0.5) {
    mark('bulge', around(lap + BULGE.ahead, BULGE.along * EARTH_RADIUS));
    mark('pull', around(lap, 3 * EARTH_RADIUS));
  }
  if (seconds > ECLIPSES + 2) {
    const { tip } = shadowTip(view);
    const from = Math.max(tip, EARTH_RADIUS);
    if (tip > 1.3 * EARTH_RADIUS) mark('tip', around(lap, tip));
    mark('shadow', around(lap, from + 14_000));
    const beside = around(lap, from + 5000);
    mark('half', [beside[0], beside[1], 3000]);
  }
  return marks;
}
