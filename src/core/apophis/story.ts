import { FLYBY } from '@/core/apophis/flyby.ts';
import { type StageText, tellCourse } from '@/core/stories/course.ts';
import { wayThrough } from '@/core/stories/smoothWay.ts';

export type ApophisStageId =
  | 'rock'
  | 'chase'
  | 'scare'
  | 'escort'
  | 'moon'
  | 'night'
  | 'ring'
  | 'closest'
  | 'shaken'
  | 'bent'
  | 'orbit'
  | 'after';

export interface ApophisStage extends StageText {
  id: ApophisStageId;
}

const HOUR = 1 / 24;

/** Days from the closest approach at the start of each stage and at the end, and what happens. */
const PARTS: readonly (ApophisStage & { start: number })[] = [
  {
    ...{ id: 'rock', name: 'A tumbling rock', start: -400, seconds: 13 },
    also: 'apophis size shape spin tumbling eiffel tower',
    text: 'Apophis is about 420 m across and up to 560 m long. It turns about two axes at once: its short axis swings around in 27 hours, and it rolls about that axis in 11 days. One spin like this never repeats.',
  },
  {
    ...{ id: 'chase', name: 'Laps around the Sun', start: -397.5, seconds: 17 },
    also: 'orbit aten catches up with the earth',
    text: 'A lap around the Sun takes it 324 days, so it keeps catching up with the Earth. It crosses our orbit twice in each lap. In April 2029, both get to the same crossing within hours of each other.',
  },
  {
    ...{ id: 'scare', name: 'The scare of 2004', start: -3, seconds: 28 },
    also: '1 in 37 torino scale impact risk christmas possible paths',
    text: 'Each line is a path that fitted what was measured by then. Red ones end on the Earth. For a week it looked worse every day, until old pictures and radar showed which path is the real one.',
  },
  {
    ...{ id: 'escort', name: 'A probe rides along', start: -2.1, seconds: 15 },
    also: 'ramses esa spacecraft cubesats hovering',
    text: 'Ramses, built by ESA, is to arrive in February 2029 and fly next to Apophis, 5 km away, while the Earth pulls at it. It is to be launched in April 2028. On which side it will fly is an example here.',
  },
  {
    ...{ id: 'moon', name: 'Closer than the Moon', start: -1.25, seconds: 15 },
    also: 'moon orbit distance osiris-apex',
    text: 'On 13 April it crosses the distance of the Moon, 17 hours before it is closest. It comes from the night side at 6 km/s. A second probe, OSIRIS-APEX, flies past the Earth on the same evening, to follow it.',
  },
  {
    ...{ id: 'night', name: 'A star that moves', start: -6 * HOUR, seconds: 15 },
    also: 'visible naked eye magnitude who can see it australia africa europe',
    text: 'Where the night is lit up here, Apophis is above the horizon and the sky is dark. No telescope is needed: it gets as bright as the stars of the Little Dipper. First Australia sees it, then Asia, Africa, Europe and Brazil.',
  },
  {
    ...{ id: 'ring', name: 'Inside the ring', start: -2.3 * HOUR, seconds: 14 },
    also: 'geostationary tv satellites gps equator',
    text: 'TV satellites circle above the equator, 35,786 km up. Apophis comes up through the plane of their ring 11,000 km outside of it. Then it flies over the ring and is closer to us than they are for 90 minutes.',
  },
  {
    ...{ id: 'closest', name: '31,600 km', start: -0.5 * HOUR, seconds: 16 },
    also: 'closest approach 13 april 2029',
    text: '21:45 UTC on 13 April 2029, over the Atlantic: 31,600 km above the ground, at 7.4 km/s. The Earth fills 19 degrees of its sky, almost 40 times as wide as our Moon looks to us.',
  },
  {
    ...{ id: 'shaken', name: 'Its spin changes', start: 0.4 * HOUR, seconds: 14 },
    also: 'tides torque tumbling change landslides quakes',
    text: 'The Earth pulls harder on the near end than on the far one, and that turns it. With the best model of 2026, the swing of its axis gets 2 hours shorter and tilts by 9 degrees. Some rubble may shift, too.',
  },
  {
    ...{ id: 'bent', name: 'A bent path', start: 14 * HOUR, seconds: 13 },
    also: 'gravity assist deflection angle',
    text: 'The dashed line is where it would have gone without us. The pull of the Earth bends its way by 27 degrees. On 14 April it leaves past the Moon, about 96,000 km from it.',
  },
  {
    ...{ id: 'orbit', name: 'A new orbit', start: 3.5, seconds: 16 },
    also: 'apollo aten 423 days wider orbit',
    text: 'One evening next to the Earth changes its year from 324 to 423 days. The new orbit is wider and lies mostly outside ours. That moves Apophis from the Aten asteroids to the Apollo asteroids.',
  },
  {
    ...{ id: 'after', name: 'And then', start: 508, seconds: 15 },
    also: 'osiris-apex future safe 100 years',
    text: 'OSIRIS-APEX is to arrive in June 2029 and to stay for 18 months. After 15 of them it stirs up the ground with its thrusters. Apophis can’t hit the Earth for at least 100 years. One this large comes so close about once in 4,700 years.',
  },
];
/** Days from the closest approach at the end of the story. */
const END = 510.5;

const starts = [...PARTS, null].map((_, i) =>
  PARTS.slice(0, i).reduce((sum, { seconds }) => sum + seconds, 0),
);
const LENGTH = starts[PARTS.length];
/** Close to the Earth time runs slowly, and far from it fast: evenly on this scale, about 25 minutes next to zero. */
const SLOW = 0.018;
/** Two stages take most of a lap around the Sun each. They wait for the camera before that, and after it. */
const LAPS: readonly (readonly [seconds: number, days: number])[] = [
  [starts[1] + 4, -380],
  [starts[1] + 12.5, -28],
  [starts[10] + 4, 14],
  [starts[10] + 13, 480],
];
const places = [
  ...PARTS.map(({ start }, i) => [starts[i], start] as const),
  ...LAPS,
  [LENGTH, END] as const,
].sort(([a], [b]) => a - b);
const scaled = wayThrough(places.map(([at, day]) => [at, Math.asinh(day / SLOW)]));
/** At both ends, all of it is one step on that scale, so there time runs evenly. */
const [CHASE, AFTER] = [starts[1], starts[PARTS.length - 1]];

function daysAt(seconds: number): number {
  const even = (from: number, to: number) => (seconds - from) / (to - from);
  if (seconds < CHASE) return PARTS[0].start + (PARTS[1].start - PARTS[0].start) * even(0, CHASE);
  if (seconds > AFTER) {
    const { start } = PARTS[PARTS.length - 1];
    return start + (END - start) * even(AFTER, LENGTH);
  }
  return SLOW * Math.sinh(scaled(seconds));
}

const course = tellCourse(PARTS, daysAt);

export const apophisStory = {
  ...course,
  /** TDB days since J2000, after some seconds of the story. */
  dateAt: (seconds: number): number => FLYBY.closest + daysAt(seconds),
  startOf: (id: ApophisStageId): number =>
    course.stageStarts[course.stages.findIndex((stage) => stage.id === id)],
  /** Which stage it is, and seconds since that began. */
  at(seconds: number) {
    const stage = course.stageAt(seconds);
    return { stage, since: seconds - course.stageStarts[course.stages.indexOf(stage)] };
  },
};
