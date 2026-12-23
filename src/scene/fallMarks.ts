import { FIELD_OF_VIEW } from '@/app/CameraRig.ts';
import { axesFor, facing, type FallPicture, UPWARDS } from '@/app/fall.ts';
import { count, gees, kmOf, paceText, shiftText } from '@/app/fallWords.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { DEG, TAU } from '@/core/constants.ts';
import {
  GAS_AXIS,
  phaseAt,
  placeOnOrbit,
  sStars,
  TOWARDS_SUN,
} from '@/core/galaxy/sagittariusA.ts';
import {
  arrivalAngle,
  CRITICAL_MISS,
  LAST_ORBIT,
  LIGHT_CIRCLE,
  type LightTable,
  rayFrom,
  shiftAt,
  shiftFromFaller,
  type Watcher,
} from '@/core/gravity/bentLight.ts';
import {
  FALL_SECONDS,
  INSIDE_SECONDS,
  placeAfter,
  secondsLeft,
  seenPlace,
  START_RADIUS,
  theirs,
  yours,
} from '@/core/gravity/fallStory.ts';
import {
  behindPace,
  outwardLight,
  BREAKS,
  inGees,
  PERSON,
  secondsBefore,
  stretchAt,
  tideOn,
} from '@/core/gravity/freeFall.ts';
import { GRAVITATIONAL_SECONDS } from '@/core/galaxy/sagittariusA.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { addScaled, cross, dot, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';

const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

/** Straight up and level for a watcher, with level towards something. */
function towards(at: Readonly<Vec3>, upwards: Readonly<Vec3>): { apart: number; level: Vec3 } {
  const along = dot(at, upwards) / length(at);
  const level = addScaled([0, 0, 0], at, upwards, -along * length(at));
  if (length(level) < 1e-6 * length(at)) level[0] = 1;
  return { apart: Math.acos(clamp(along, -1, 1)), level: normalize(level, level) };
}
/** Where light seems to come from that arrives at an angle from straight up. */
const arriving = (upwards: Readonly<Vec3>, level: Readonly<Vec3>, angle: number): Vec3 =>
  addScaled([0, 0, 0], scale([0, 0, 0], upwards, Math.cos(angle)), level, Math.sin(angle));

/* What the distant observer sees: you, and your way in. */

/** Dots along the way in, evenly spaced in the logarithm of the distance to the horizon. */
const WAY_DOTS = 44;
const wayPlaces = Array.from(
  { length: WAY_DOTS },
  (_, i) => 2 + (START_RADIUS - 2) * Math.exp((-i / (WAY_DOTS - 1)) * 7.2),
);
/** Your lamp flashes every so many seconds of your clock. */
export const FLASH_SECONDS = 30;
/** Dots where you were when it flashed, on the last part of the way. */
const flashPlaces = Array.from({ length: Math.floor(FALL_SECONDS / FLASH_SECONDS) }, (_, i) =>
  placeAfter(
    INSIDE_SECONDS + ((FALL_SECONDS - INSIDE_SECONDS) % FLASH_SECONDS) + i * FLASH_SECONDS,
  ),
).filter((r) => r < 26);
/** The dots, the lamp, its rays, and its ghost. */
export const MOST_LIGHTS = WAY_DOTS + flashPlaces.length + 2;

type Put = (index: number, at: Vec3, color: Vec3, size: number) => void;

/** Colour of a white lamp after its light got redder by a factor. */
function lampColor(shift: number): Vec3 {
  const lost = clamp(-Math.log2(shift) / 1.9, 0, 1);
  return [1, 1 - 0.72 * lost, 0.92 - 0.86 * lost];
}

/** Seconds on your clock per second of the story, as seen from far away. */
function ownPace(seconds: number): number {
  const before = theirs.momentAt(Math.max(0, seconds - 0.1));
  return (secondsLeft(seenPlace(before)) - secondsLeft(seenPlace(theirs.momentAt(seconds)))) / 0.1;
}

/** Your image from far away, and how bright the lamp in it is, 0 to 1. */
function lampOf({ fallTime }: Simulation): { r: number; flash: number } {
  const r = fallTime.radius;
  const own = FALL_SECONDS - secondsLeft(r);
  const pace = ownPace(fallTime.seconds);
  // Flashes that come faster than the eye can follow look steady.
  const blink = Math.exp(-(own % FLASH_SECONDS) / Math.max(1e-9, pace) / 0.55);
  const steady = clamp((pace - 25) / 60, 0, 1);
  return { r, flash: steady * 0.6 + (1 - steady) * blink };
}

/** Puts all lights that somebody far away sees, and returns how many. */
export function farLights(
  simulation: Simulation,
  { upwards, watcher }: FallPicture,
  put: Put,
): number {
  const { apart, level } = towards(UPWARDS, upwards);
  const { r, flash } = lampOf(simulation);
  let next = 0;
  const light = (
    from: number,
    around: number,
    color: (shift: number) => Vec3,
    size: (shift: number) => number,
  ) => {
    const ray = rayFrom(from, around, watcher);
    const side = around > Math.PI ? -1 : 1;
    const at = arriving(upwards, level, ray.angle);
    if (side < 0) addScaled(at, at, level, -2 * Math.sin(ray.angle));
    const shift = shiftFromFaller(from, ray, watcher);
    put(next++, at, color(shift), size(shift));
  };
  for (const from of wayPlaces) {
    // Where you have been, it is brighter.
    const past = from > r;
    if (from > watcher.r) continue;
    light(
      from,
      apart,
      () => (past ? [0.25, 0.62, 0.7] : [0.12, 0.24, 0.3]),
      () => 3,
    );
  }
  for (const from of flashPlaces) {
    if (from > r)
      light(
        from,
        apart,
        (shift) => scale([0, 0, 0], lampColor(shift), 1.1 * dimmed(shift)),
        () => 8,
      );
  }
  if (r < watcher.r) {
    const lamp = (share: number) => (shift: number) =>
      scale([0, 0, 0], lampColor(shift), share * dimmed(shift) * (1.35 + 1.8 * flash));
    const size = (shift: number) => 9 + 31 * dimmed(shift) * (0.6 + 0.4 * flash);
    const late = ghostPlace(simulation, apart);
    light(r, apart, lamp(1), size);
    light(Math.min(late, watcher.r - 0.1), TAU - apart, lamp(0.5), (shift) => 0.55 * size(shift));
  }
  return next;
}
/** The true light falls with the fourth power, too fast to follow. */
const dimmed = (shift: number): number => clamp(1.25 * shift ** 0.8, 0, 1);
/** Where you are in the image that came around the other side: it is older by the longer way. */
const ghostPlace = ({ fallTime }: Simulation, apart: number): number =>
  seenPlace(fallTime.moment - (TAU - 2 * apart) * CRITICAL_MISS * GRAVITATIONAL_SECONDS);

/* You, with the camera right beside you. */

const BREAK_SECONDS = secondsBefore(BREAKS);
const RING_FADES = 0.7;

export function besideYou({ rig, fallTime }: Simulation, { view, metres }: FallPicture) {
  // With your own eyes you look at your own feet. Otherwise you face the camera at the start.
  const face = (view === 'eyes' && facing(fallTime.seconds)) || TO_CAMERA;
  const [x, y] = [cross([0, 0, 0], UPWARDS, face), scale([0, 0, 0], face, -1)];
  const axes: Mat3 = [x[0], y[0], UPWARDS[0], x[1], y[1], UPWARDS[1], x[2], y[2], UPWARDS[2]];
  const left = -fallTime.moment;
  const { seconds } = fallTime;
  const stage = yours.stages.indexOf(yours.stageOf(seconds));
  const start = yours.stageStarts[stage];
  const end = start + yours.stages[stage].seconds;
  // A fresh ring is let go with every stage of the story.
  const ring = tideOn(clamp(left / -yours.stages[stage].start, 0, 1));
  const lastRing = stage === yours.stages.length - 1;
  const ringShown =
    clamp((seconds - start) / RING_FADES, 0, 1) *
    (lastRing ? 1 : clamp((end - seconds) / (RING_FADES / 2), 0, 1));
  const body = left < BREAK_SECONDS ? tideOn(left / BREAK_SECONDS) : { long: 1, wide: 1 };
  const stretch = stretchAt(left);
  return {
    axes,
    at:
      view === 'eyes'
        ? addScaled([0, 0, 0], scale([0, 0, 0], UPWARDS, -EYES.high * body.long), face, -EYES.ahead)
        : scale([0, 0, 0], rig.backward, -metres),
    body,
    ring,
    ringShown,
    stretch,
    broken: left < BREAK_SECONDS,
    /** Length of the arrows, m: it grows with the logarithm of the pull. */
    arrows: clamp(0.3 + 0.055 * (Math.log10(inGees(stretch)) + 10), 0.25, 1.3),
  };
}
const SIDE_ON = axesFor('tides', 0);
const TO_CAMERA: Vec3 = [SIDE_ON[0], SIDE_ON[3], SIDE_ON[6]];
/** Where your eyes are, from the middle of your body, m. */
const EYES = { high: 0.74, ahead: 0.42 };

/* Names. */

/** Everything that can have a name in this story. What most of them say changes all the time. */
const STARS_NAMED = ['S2', 'S29', 'S38', 'S55', 'S4', 'S12', 'S1', 'S8', 'S14', 'S24'];
const starMark = (name: string): string => `fall-${name.toLowerCase()}`;
export const fallMarks: readonly { id: string; label: string }[] = [
  ...[
    'fall-now',
    'fall-dark',
    'fall-width',
    'fall-ring',
    'fall-behind',
    'fall-edge',
    'fall-coming',
  ],
  ...[
    'fall-going',
    'fall-far-side',
    'fall-sun',
    'fall-up',
    'fall-down',
    'fall-squeeze',
    'fall-beads',
  ],
  ...[
    'fall-you',
    'fall-your-light',
    'fall-ghost',
    'fall-last-orbit',
    'fall-light-circle',
    'fall-shadow',
  ],
  ...['fall-shadow-width', 'fall-flashes', ...STARS_NAMED.map(starMark)],
].map((id) => ({ id, label: '' }));

export interface FallMark {
  id: string;
  text: string;
  /** Relative to the camera, as the usual projection wants it. */
  at: Vec3;
  /** Centred on its place, or to the right or left of it. */
  side: 'middle' | 'right' | 'left';
  /** Pixels further down. */
  lower?: number;
  required?: boolean;
}

/** Turns directions into those that the usual camera would need to show them at the same place. */
function lensOf({ rig }: Simulation, lens: number): (toward: Readonly<Vec3>) => Vec3 | null {
  const back = rig.backward;
  const right = normalize([0, 0, 0], cross([0, 0, 0], rig.up, back));
  const top = cross([0, 0, 0], back, right);
  const stretch = lens / Math.tan((FIELD_OF_VIEW * DEG) / 2);
  return (toward) => {
    const way = normalize([0, 0, 0], toward);
    const ahead = 1 - dot(way, back);
    if (ahead < 0.15) return null;
    const x = dot(way, right) / (ahead * stretch);
    const y = dot(way, top) / (ahead * stretch);
    return [0, 1, 2].map((i) => right[i] * x + top[i] * y - back[i]) as Vec3;
  };
}

/** The direction of the image of a place around the hole, for somebody outside of the horizon. */
function imageOf(at: Readonly<Vec3>, upwards: Readonly<Vec3>, { r, speed }: Watcher): Vec3 {
  const { apart, level } = towards(at, upwards);
  const { angle } = rayFrom(length(at), apart, { r, speed: 0, scale: Math.sqrt(1 - 2 / r) });
  // Speed towards the hole moves every image that way.
  const cos = (Math.cos(angle) - speed) / (1 - speed * Math.cos(angle));
  return arriving(upwards, level, Math.acos(clamp(cos, -1, 1)));
}
/** The direction of a star, by its straight image. */
function starAt(at: Readonly<Vec3>, upwards: Readonly<Vec3>, sky: LightTable): Vec3 {
  const { apart, level } = towards(at, upwards);
  return arriving(upwards, level, arrivalAngle(sky, apart));
}

const secondOf = (r: number): number => yours.secondsAt(-secondsLeft(r));
/** What happens at some distances, and when that is in the story. */
const MOMENTS = [
  { at: secondOf(LAST_ORBIT), text: 'Closer in, nothing can stay on an orbit' },
  { at: secondOf(LIGHT_CIRCLE), text: 'Here light can go around in a circle' },
  { at: secondOf(2), text: 'Now you cross the horizon' },
  { at: yours.secondsAt(-secondsBefore(PERSON.hurts)), text: 'Now it starts to hurt' },
  { at: yours.secondsAt(-BREAK_SECONDS), text: 'Now no body holds together' },
  { at: yours.seconds, text: 'Here the theory ends. Nobody knows what comes next' },
] as const;
const MOMENT_LASTS = 2.4;

export function locateFallMarks(simulation: Simulation): FallMark[] {
  const picture = simulation.fallPicture;
  if (!picture || picture.strength < 0.95) return [];
  const ending = simulation.fallTime.seconds >= yours.seconds - 1.2;
  if (picture.curtain < 0.5 && !(ending && picture.view !== 'far')) return [];
  const seen = lensOf(simulation, picture.lens);
  const marks: FallMark[] = [];
  const add = (
    id: string,
    toward: Readonly<Vec3> | null,
    text: string,
    more: Partial<FallMark> = {},
  ) => {
    const at = toward && seen(toward);
    if (at) marks.push({ id: `fall-${id}`, text, at, side: 'right', ...more });
  };
  if (picture.view === 'far') nameFar(simulation, picture, add);
  else {
    const { seconds } = simulation.fallTime;
    const now = MOMENTS.find(({ at }) => seconds > at - 0.5 && seconds < at + MOMENT_LASTS);
    if (now) {
      // In the lower part of the picture, whatever is there.
      const { rig } = simulation;
      const back = rig.backward;
      const at = addScaled([0, 0, 0], scale([0, 0, 0], back, -1), rig.up, -0.24);
      marks.push({ id: 'fall-now', text: now.text, at, side: 'middle', required: true });
    }
    if (ending) return marks;
    if (picture.view === 'eyes') nameSky(simulation, picture, add);
    else nameTides(simulation, picture, add);
  }
  return marks;
}

type Add = (
  id: string,
  toward: Readonly<Vec3> | null,
  text: string,
  more?: Partial<FallMark>,
) => void;

/** With your own eyes. */
function nameSky(simulation: Simulation, picture: FallPicture, add: Add): void {
  const { watcher, sky, upwards } = picture;
  const { r } = watcher;
  const { rig } = simulation;
  const { tdb } = simulation.clock;
  const down = scale([0, 0, 0], upwards, -1);
  const dark = (Math.PI - sky.edge) / DEG;
  const atFeet = facing(simulation.fallTime.seconds) !== null && r < 0.6;
  if (!atFeet) {
    add('dark', down, r > 2 ? 'The black hole' : 'Darkness', {
      side: 'middle',
      lower: -9,
      required: true,
    });
    add('width', down, `${count(2 * dark, 3)}° wide`, { side: 'middle', lower: 9, required: true });
  }

  // On the left, where the rim of the picture has room.
  const { level: left } = towards(cross([0, 0, 0], rig.backward, rig.up), upwards);
  if (r > 7) {
    const aside = normalize([0, 0, 0], addScaled([0, 0, 0], left, rig.up, -0.9));
    const ring = arriving(upwards, scale([0, 0, 0], aside, -1), arrivalAngle(sky, Math.PI));
    add('ring', ring, 'Ring of light from straight behind the hole');
  }
  const edgeShift = shiftAt(watcher, Math.cos(sky.edge));
  if (r < 5 && edgeShift > 1.4) {
    const rim = arriving(upwards, scale([0, 0, 0], left, -1), sky.edge * 0.985);
    add('edge', rim, `Edge of the dark: light ${shiftText(edgeShift)}`);
  }
  if (r < 60) {
    add(
      'behind',
      upwards,
      `Straight behind you: light ${shiftText(shiftAt(watcher, 1))}, clocks at ${paceText(behindPace(r))} of yours`,
      {
        side: 'middle',
      },
    );
  }
  if (r > 13 && r < 90) {
    const flat = normalize(
      [0, 0, 0],
      addScaled([0, 0, 0], upwards, GAS_AXIS, -dot(upwards, GAS_AXIS)),
    );
    const aside = cross([0, 0, 0], flat, GAS_AXIS);
    // The gas moves along axis x place, which is towards you on one side.
    add(
      'coming',
      imageOf(scale([0, 0, 0], aside, 9), upwards, watcher),
      'Gas coming towards you: brighter',
      { side: 'left' },
    );
    add('going', imageOf(scale([0, 0, 0], aside, -9), upwards, watcher), 'Moving away: dimmer');
    if (r < 45) {
      add(
        'far-side',
        imageOf(scale([0, 0, 0], flat, -8), upwards, watcher),
        'The far side of the gas, bent into view',
      );
    }
  }
  if (atFeet) {
    const { at, body, stretch } = besideYou(simulation, picture);
    const feet = addScaled([0, 0, 0], at, upwards, -0.9 * body.long);
    add('down', feet, `Your feet are pulled away with ${gees(stretch / 2)}`, { required: true });
  }
  // All of the sky is one thin line by then.
  if (r < 0.2) return;
  add('sun', starAt(TOWARDS_SUN, upwards, sky), 'The Sun, 27,000 light-years that way');
  for (const star of sStars) {
    if (!STARS_NAMED.includes(star.name)) continue;
    const at = placeOnOrbit(star, phaseAt(star, tdb));
    add(star.name.toLowerCase(), starAt(at, upwards, sky), star.name);
  }
}

/** With the camera beside you. */
function nameTides(simulation: Simulation, picture: FallPicture, add: Add): void {
  const { at, body, ring, ringShown, stretch, arrows, broken } = besideYou(simulation, picture);
  const { rig } = simulation;
  const { upwards } = picture;
  const from = (up: number, right: number): Vec3 => {
    const place = addScaled([0, 0, 0], at, upwards, up);
    return addScaled(place, place, ASIDE, right) as Vec3;
  };
  const ASIDE = normalize([0, 0, 0], cross([0, 0, 0], rig.up, rig.backward));
  const tip = 1.02 * body.long + 0.6 * arrows;
  const pull = gees(stretch / 2);
  add('up', from(tip, 0.14), `Head: ${pull} upwards`);
  add(
    'down',
    from(-tip, 0.14),
    broken ? `Feet: ${pull} downwards` : `Feet: ${pull} downwards, to the hole`,
  );
  add(
    'squeeze',
    from(0, 0.75 * ring.wide + 0.35 + arrows),
    `Squeezed from all sides: ${gees(stretch / 4)}`,
    { lower: 14 },
  );
  if (ringShown > 0.8) {
    const text = `Loose beads: ${count(ring.long, 3)} times as long, ${count(ring.wide, 2)} times as wide`;
    add('beads', from(0.75 * 1.45 * ring.long, -0.7 * 1.45 * ring.wide - 0.1), text, {
      side: 'left',
    });
  }
  add('dark', scale([0, 0, 0], upwards, -1), 'The black hole', { side: 'middle' });
}

/** From far away. */
function nameFar(simulation: Simulation, { watcher, upwards }: FallPicture, add: Add): void {
  const { r } = lampOf(simulation);
  const { apart, level } = towards(UPWARDS, upwards);
  const place = (from: number, around: number): { at: Vec3; shift: number } => {
    const ray = rayFrom(from, around, watcher);
    const at = arriving(upwards, around > Math.PI ? scale([0, 0, 0], level, -1) : level, ray.angle);
    return { at, shift: shiftFromFaller(from, ray, watcher) };
  };
  const down = scale([0, 0, 0], upwards, -1);
  if (watcher.r < 80) {
    add('shadow', down, 'The dark disc is 2.6 times', { side: 'middle', lower: -9 });
    add('shadow-width', down, 'as wide as the horizon itself', { side: 'middle', lower: 9 });
  }
  if (r < watcher.r) {
    const { at } = place(r, apart);
    // For somebody straight above, like the clock of this view.
    const shift = outwardLight(r);
    const above = r - 2;
    const where =
      above > 0.02 ? `You, ${kmOf(above)} above the horizon` : 'You, at the horizon since then';
    add('you', at, shift < 0.012 ? 'You were here. Too red and faint to see' : where, {
      lower: -44,
      required: true,
    });
    if (shift >= 0.012)
      add(
        'your-light',
        at,
        `Your light and your clock: ${shiftText(shift).replace('redder', 'slower and redder')}`,
        { lower: -22, required: true },
      );
    const ghost = place(Math.min(ghostPlace(simulation, apart), watcher.r - 0.1), TAU - apart);
    if (watcher.r < 45 && ghost.shift > 0.1) {
      add('ghost', ghost.at, 'You again: light that went around the hole', {
        side: 'left',
        lower: 16,
      });
    }
  }
  if (watcher.r < 75) {
    add('last-orbit', place(LAST_ORBIT, apart).at, `Last possible orbit, ${kmOf(LAST_ORBIT)}`, {
      lower: 14,
    });
    if (r > 4 || watcher.r < 30)
      add('light-circle', place(LIGHT_CIRCLE, apart).at, `Circle of light, ${kmOf(LIGHT_CIRCLE)}`, {
        side: 'left',
        lower: 14,
      });
  }
  if (r < 9 && watcher.r < 60) {
    const flash = flashPlaces.filter((from) => from > r && from < 14)[0];
    if (flash)
      add('flashes', place(flash, apart).at, 'Each spot: one flash, every 30 s of your clock', {
        side: 'left',
        lower: -14,
      });
  }
}
