import { currentOrbit } from '@/app/orbits.ts';
import { OVERVIEW } from '@/app/poses.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodies } from '@/core/bodies/index.ts';
import { AU_KM } from '@/core/constants.ts';
import { glide } from '@/core/math/glide.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { add, addScaled, cross, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import { type Inside, insideAt } from '@/core/stars/inside.ts';
import { type Plasma, plasmaAt, pulsarGlow } from '@/core/stars/plasma.ts';
import { EARTH_RADIUS_KM, LIGHT_YEAR_KM, SUN_RADIUS_KM } from '@/core/stars/position.ts';
import {
  type GasShell,
  type LifeId,
  type Nursery,
  ramp,
  type StarKind,
  type StarLife,
  type StarState,
} from '@/core/stars/starLife.ts';
import {
  breakoutFlash,
  fireballStrength,
  heavyLife,
  heaviestLife,
  redDwarfLife,
} from '@/core/stars/otherLives.ts';
import { useSettings } from '@/state/settings.ts';
import { habitableZone, orbitGrowth, sunLife, swallowedAt } from '@/core/stars/sunLife.ts';

const ABOVE = { yaw: OVERVIEW.yaw, pitch: 0.42 };

type Shot = readonly [seconds: number, distance: number];
const startIn =
  ({ stages, stageStarts }: StarLife) =>
  (id: string): number =>
    stageStarts[stages.findIndex((stage) => stage.id === id)];

const radiusAt = ({ stateAt, ageAt }: StarLife, seconds: number): number =>
  stateAt(ageAt(seconds)).radius * SUN_RADIUS_KM;

/** Where the story opens when it comes from elsewhere, and the usual view of a star like today's. */
export const CLOSE = 10 * SUN_RADIUS_KM;
/** How far one can zoom out: enough for a whole cloud of wreckage before it fades. */
export const FARTHEST = 600 * LIGHT_YEAR_KM;
const GIANT = 4.4 * AU_KM;
const BEYOND_SHELL = 6 * LIGHT_YEAR_KM;
const DWARF_VIEW = 8 * 9470;

const sun = startIn(sunLife);
const small = startIn(redDwarfLife);
const heavy = startIn(heavyLife);
const heaviest = startIn(heaviestLife);

/**
 * How far away the camera stands over each story, so that the star visibly grows, but what is left of it still
 * fills the view. Seconds into the story, and km.
 */
const SHOTS: Readonly<Record<LifeId, readonly Shot[]>> = {
  sun: [
    // The whole cloud, then its middle.
    [0, 15_500 * AU_KM],
    [sun('cloud') + 5, 11_000 * AU_KM],
    [sun('protostar') + 2, 5000 * AU_KM],
    [sun('protostar') + 8, 420 * AU_KM],
    [sun('planets') + 5, 250 * AU_KM],
    // Down to where the gas falls onto the star.
    [sun('planets') + 10.5, 2.6 * CLOSE],
    [sun('young') + 1, 2.1 * CLOSE],
    [sun('steady'), 0.62 * CLOSE],
    // Out to the planets, while the zone of liquid water leaves the Earth.
    [sun('steady') + 11.5, 0.62 * CLOSE],
    [sun('steady') + 15, 3.6 * AU_KM],
    [sun('steady') + 20, 3.6 * AU_KM],
    [sun('swelling') - 0.5, 0.75 * CLOSE],
    [sun('giant'), 2 * CLOSE],
    // By then the orbit of Mercury comes into view.
    [sun('giant') + 9, 0.55 * AU_KM],
    [sun('giant') + 16, 2.4 * AU_KM],
    [sun('giant') + 21, GIANT],
    [sun('helium') + 0.8, GIANT],
    [sun('helium') + 5, 0.42 * AU_KM],
    [sun('second-giant'), 0.5 * AU_KM],
    [sun('second-giant') + 6, 3 * AU_KM],
    [sun('shell') + 0.5, 3 * AU_KM],
    // The gas needs a few thousand years to get anywhere.
    [sun('shell') + 7, BEYOND_SHELL],
    [sun('dwarf') + 0.8, BEYOND_SHELL],
    [sun('dwarf') + 7, DWARF_VIEW],
    // The disc of dust is a hundred times as wide as what is left of the Sun.
    [sun('dwarf') + 12.5, DWARF_VIEW],
    [sun('dwarf') + 15, 3.6e6],
    [sun('dwarf') + 18, 3.6e6],
    [sun('dwarf') + 21, DWARF_VIEW],
  ],
  'red-dwarf': [
    [0, 110 * AU_KM],
    [2.5, 90 * AU_KM],
    // Closer and closer, while the star shrinks.
    ...[6, 8, 10, 12, 14].map((at): Shot => [at, 9.2 * radiusAt(redDwarfLife, at)]),
    [small('helium-dwarf') + 1, 0.11 * CLOSE],
    [small('helium-dwarf') + 5, 0.028 * CLOSE],
  ],
  heavy: [
    [0, 5200 * AU_KM],
    [heavy('bubble') - 1, 2000 * AU_KM],
    [heavy('bubble') + 3.5, 12 * LIGHT_YEAR_KM],
    [heavy('blue-star') - 1, 38 * LIGHT_YEAR_KM],
    [heavy('blue-star') + 4, 5 * CLOSE],
    [heavy('supergiant') + 0.5, 9 * CLOSE],
    [heavy('supergiant') + 3.3, 16 * AU_KM],
    [heavy('last-fuels') + 6, 22 * AU_KM],
    // The blast breaks through 3.8 seconds in.
    [heavy('supernova') + 3.5, 22 * AU_KM],
    [heavy('supernova') + 7.5, 190 * AU_KM],
    [heavy('supernova') + 11, 330 * AU_KM],
    [heavy('supernova') + 14.5, 440 * AU_KM],
    ...[0, 0.5, 1, 1.5, 2, 3, 4, 6, 9, 12, 14.7].map((after): Shot => {
      const seconds = heavy('wreckage') + after;
      return [seconds, 3.1 * heavyLife.gas(heavyLife.ageAt(seconds))!.radius];
    }),
    // Through the wreckage, to what is left in its middle.
    [heavy('neutron-star') + 6.3, 130],
  ],
  heaviest: [
    [0, 5200 * AU_KM],
    [heaviest('heaviest-bubble') - 1, 2000 * AU_KM],
    [heaviest('heaviest-bubble') + 3.5, 12 * LIGHT_YEAR_KM],
    [heaviest('blue-giant') - 1, 38 * LIGHT_YEAR_KM],
    [heaviest('blue-giant') + 4, 9 * CLOSE],
    [heaviest('losing-layers') - 1, 20 * CLOSE],
    [heaviest('losing-layers') + 2, 44 * AU_KM],
    [heaviest('bare-core') + 0.8, 44 * AU_KM],
    [heaviest('bare-core') + 4.5, 0.8 * CLOSE],
    [heaviest('bare-core') + 7.5, 0.8 * CLOSE],
    // Out to the gas that the star had lost before, and back.
    [heaviest('bare-core') + 12, 38 * LIGHT_YEAR_KM],
    [heaviest('bare-core') + 14.5, 66 * LIGHT_YEAR_KM],
    [heaviest('bare-core') + 19.5, 0.8 * CLOSE],
    [heaviest('black-hole') + 2.5, 0.8 * CLOSE],
    [heaviest('black-hole') + 7.5, 850],
  ],
};

/** From where the camera looks at each star. */
export const LIFE_POSES: Readonly<Record<LifeId, { yaw: number; pitch: number }>> = {
  // A little above the orbits, so that they open up around the star.
  ...{ sun: ABOVE, 'red-dwarf': ABOVE, heavy: ABOVE },
  // With the middle of the Milky Way behind the black hole, which could not be seen otherwise.
  heaviest: { yaw: 1.52, pitch: 0.13 },
};

/** The same as smooth courses. Zooming is even when the logarithm of the distance is. */
const COURSES = Object.fromEntries(
  Object.entries(SHOTS).map(([id, shots]) => [
    id,
    glide(shots.map(([at, distance]) => [at, Math.log(distance)])),
  ]),
) as Readonly<Record<LifeId, (seconds: number) => number>>;

/** Distance of the camera for a place in the story, before the user zooms. */
export const shotDistance = ({ id }: StarLife, seconds: number): number =>
  Math.exp(COURSES[id](seconds));

/** Seconds in which the camera makes up most of a jump to another part of the story. */
const CATCH_UP = 0.45;
/** Closest view, in radii of the star at that age. Next to a black hole, light bends too much to draw it here. */
const CLOSEST = { ball: 1.15, hole: 5 };
/** The least distance after a jump, in the same radii. */
const ROOM = 2.6;
/** Smallest radius on screen, in marks. */
const LEAST_MARKS = { sun: 1.8, companion: 1 };
/** Radii, compared with the Sun today, below which Jupiter, the Earth and a small moon are the better measure. */
const JUPITER_SCALE = 0.3;
const EARTH_SCALE = 0.075;
const MOON_SCALE = 0.001;
/** Room between the star and what stands next to it, in radii of the smaller and the larger one. */
const GAP = { smaller: 0.45, larger: 0.13 };
/** Mean radii. Phobos, a moon of Mars, is about as wide as a neutron star. */
const COMPANION_KM = { sun: SUN_RADIUS_KM, jupiter: 69_911, earth: EARTH_RADIUS_KM, phobos: 11.08 };
/** Smallest radius on screen, in marks, of a star that shows its layers. */
const CUT_MARKS = 12;
/** Seconds of the story in which a swallowed planet's orbit fades. */
const FADE_SECONDS = 1.6;
/** Seconds before and after that moment between which the planet spirals down. In reality it takes years to thousands of years. */
const FALL = { before: 1.3, after: 1.1 };

export interface OrbitView {
  id: string;
  name: string;
  color: Readonly<Vec3>;
  /** Of the whole ellipse, relative to the camera, km on ecliptic axes. */
  center: Vec3;
  major: Vec3;
  minor: Vec3;
  /** 0 when it is gone. */
  strength: number;
  /** Whether it has just gone into the Sun. */
  doomed: boolean;
  /** How far the planet has come on its way down, 0 to 1. Null while it is safe, and once it is gone. */
  fall: number | null;
}

/** What stands next to the star to show how large it is. */
export interface Companion {
  id: 'sun' | 'jupiter' | 'earth' | 'phobos';
  local: Vec3;
  /** Towards the right of the picture. */
  right: Vec3;
  radius: number;
  /** 0 to 1: it fades out before another one takes its place. */
  strength: number;
}

/** Everything that the scene shows of the star at one age. */
export interface LifeView {
  state: StarState;
  kind: StarKind;
  /** How much of it can still be seen, 0 to 1. More in the first flash of an explosion. */
  strength: number;
  /** What streams and bursts out of it. */
  plasma: Plasma;
  /**
   * The layers, while somebody looks into the star, and the three ways into the piece that is cut out: at right angles
   * to each other, and turned towards the camera.
   */
  inside:
    | (Inside & {
        cut: readonly [Vec3, Vec3, Vec3];
        /** For each layer, a place on the wall of the cut, and one beside the star where its name goes. */
        marks: readonly { from: Vec3; to: Vec3 }[];
      })
    | null;
  /** Where water could be liquid, km from the star, and how clearly it shows. */
  mild: { from: number; to: number; strength: number } | null;
  /** What it is born in, while there is any of that. */
  nursery: Nursery | null;
  /** The star, relative to the camera, km on ecliptic axes. */
  local: Vec3;
  /** km. Larger than in reality when it would vanish otherwise. */
  drawRadius: number;
  pixels: number;
  /**
   * How a black hole bends the light of the sky: the way to it, and the square of the angle at which a star right
   * behind it shows up as a ring, 4 G M / (c² distance).
   */
  lens: { towards: Vec3; strength: number } | null;
  companion: Companion | null;
  orbits: OrbitView[];
  /** Whether those are only there to show how large the star is. */
  borrowed: boolean;
}

const planets = bodies.filter(({ kind }) => kind === 'planet');

/** Distance of the camera from a star that is cut open, in its radii. */
const CUT_ROOM = 3.4;

/** The layers of the star, if somebody looks into it and there is a star to look into. */
export const insideNow = ({ life }: Simulation): Inside | null =>
  useSettings.getState().look === 'inside' ? insideAt(life.story, life.age) : null;

/** Where the camera belongs at this moment, before the user zooms, km from the star. */
export function shotNow(simulation: Simulation): number {
  const { story, seconds, age } = simulation.life;
  return insideNow(simulation)
    ? CUT_ROOM * story.stateAt(age).radius * SUN_RADIUS_KM
    : shotDistance(story, seconds);
}

/** Moves the story and the camera on by one frame. */
export function advanceLife(simulation: Simulation, seconds: number): void {
  const { life, rig } = simulation;
  if (!life.active) return;
  // The story waits for the camera, or a long flight would miss an explosion.
  if (!rig.flying) life.advance(seconds);
  const radius = life.story.stateAt(life.age).radius * SUN_RADIUS_KM;
  const wanted = insideNow(simulation) ? CUT_ROOM * radius : shotDistance(life.story, life.seconds);
  const hole = life.story.kindAt(life.age) === 'black-hole';
  const eased = life.shot * (wanted / life.shot) ** (1 - Math.exp(-seconds / CATCH_UP));
  // After a jump the star may be hundreds of times larger at once. Never end up inside it.
  const next = Math.max(eased, ROOM * radius);
  rig.carry(next / life.shot, (hole ? CLOSEST.hole : CLOSEST.ball) * radius);
  life.shot = next;
}

/**
 * How wide the dark disc of a black hole looks, as the radius of a ball in its place: Synge 1966, MNRAS 131, 463.
 * Light that passes within 2.6 radii of the hole falls in.
 */
const shadowRadius = (hole: number, distance: number): number =>
  (27 ** 0.5 / 2) * hole * Math.sqrt(1 - hole / distance) || hole;

/** An eighth of the star, seen from a little above or below. */
function cutTowards([x, y, z]: Readonly<Vec3>): [Vec3, Vec3, Vec3] {
  const yaw = Math.atan2(y, x);
  const beside = (turn: number): Vec3 => [Math.cos(yaw + turn), Math.sin(yaw + turn), 0];
  return [beside(Math.PI / 4), beside(-Math.PI / 4), [0, 0, z < 0 ? -1 : 1]];
}

/** Angles above the floor of the cut between which the layers are pointed at, radians. */
const POINTED = { from: 0.12, to: 1.35 };
/** Where the names stand, in radii of the star: how far to the left, and the lowest and the highest one. */
const NAMES = { left: 1.12, low: -0.72, high: 0.78 };

function cutOpen(
  inside: Inside,
  star: Readonly<Vec3>,
  radius: number,
  { backward, up }: Simulation['rig'],
): NonNullable<LifeView['inside']> {
  const cut = cutTowards(backward);
  const right = normalize([0, 0, 0], cross([0, 0, 0], up, backward));
  const { layers } = inside;
  const marks = layers.map(({ edge }, i) => {
    const share = layers.length > 1 ? i / (layers.length - 1) : 0.5;
    const middle = (radius * (edge + (layers[i + 1]?.edge ?? 0))) / 2;
    const angle = POINTED.from + (POINTED.to - POINTED.from) * share;
    // On the wall to the left, each a little higher than the one around it.
    const from = addScaled([0, 0, 0], star, cut[1], middle * Math.cos(angle));
    addScaled(from, from, cut[2], middle * Math.sin(angle));
    const to = addScaled([0, 0, 0], star, right, -NAMES.left * radius);
    addScaled(to, to, up, (NAMES.low + (NAMES.high - NAMES.low) * share) * radius);
    return { from, to };
  });
  return { ...inside, cut, marks };
}

/** Rings are drawn from close by to far away: neither as a line across the view nor as a speck. */
const ringStrength = (size: number): number =>
  Math.min(1, Math.max(0, 3.2 - size)) * Math.min(1, Math.max(0, size * 30 - 0.6));

function mildZone(state: StarState, distance: number): LifeView['mild'] {
  const zone = habitableZone(state);
  if (!zone) return null;
  const [from, to] = zone.map((au) => au * AU_KM);
  return { from, to, strength: ringStrength(from / distance) };
}

/** @param markAngle angle covered by one mark at the centre of the view, radians */
export function lifeView(simulation: Simulation, markAngle: number): LifeView | null {
  const { life, rig } = simulation;
  const sun = simulation.views.get('sun');
  if (!life.active || !sun?.available) return null;
  const { story, age } = life;
  const state = story.stateAt(age);
  const kind = story.kindAt(age);
  const local: Vec3 = [...sun.local];
  const mark = markAngle * sun.cameraDistance;
  const own = state.radius * SUN_RADIUS_KM;
  const hole = kind === 'black-hole';
  const radius = hole ? shadowRadius(own, sun.cameraDistance) : own;
  const drawRadius = Math.max(radius, LEAST_MARKS.sun * mark);
  const layers = drawRadius > CUT_MARKS * mark ? insideNow(simulation) : null;
  return {
    state,
    kind,
    strength:
      kind === 'fireball'
        ? fireballStrength(age) * (1 + 1.6 * breakoutFlash(age))
        : kind === 'cloud'
          ? 0
          : 1,
    plasma: plasmaAt(story, age),
    inside: layers && cutOpen(layers, local, drawRadius, rig),
    mild: story === sunLife ? mildZone(state, rig.distance) : null,
    nursery: story.nursery(age),
    local,
    drawRadius,
    pixels: drawRadius / mark,
    lens: hole
      ? { towards: normalize([0, 0, 0], local), strength: (2 * own) / sun.cameraDistance }
      : null,
    companion: drawRadius > radius ? null : companionOf(state.radius, radius, local, mark, rig),
    orbits: planets.flatMap((planet) => orbitView(simulation, planet, state, local)),
    borrowed: story !== sunLife,
  };
}

/** How far two sizes are from each other, as a step in the logarithm. */
const apart = (a: number, b: number): number => Math.abs(Math.log(a / b));

function companionOf(
  radius: number,
  own: number,
  star: Vec3,
  mark: number,
  { up, backward }: Simulation['rig'],
): Companion | null {
  const strength = Math.min(
    ...[JUPITER_SCALE, EARTH_SCALE, MOON_SCALE].map((at) => ramp(apart(radius, at), 0, 0.08)),
    // Next to its own twin there is nothing to compare.
    ramp(apart(radius, 1), 0.04, 0.075),
  );
  if (strength === 0) return null;
  const id =
    radius < MOON_SCALE
      ? 'phobos'
      : radius < EARTH_SCALE
        ? 'earth'
        : radius < JUPITER_SCALE
          ? 'jupiter'
          : 'sun';
  const size = Math.max(COMPANION_KM[id], LEAST_MARKS.companion * mark);
  const right = cross([0, 0, 0], up, backward);
  normalize(right, right);
  const away = own + size + GAP.smaller * Math.min(own, size) + GAP.larger * Math.max(own, size);
  return { id, radius: size, right, strength, local: addScaled([0, 0, 0], star, right, away) };
}

function orbitView(
  simulation: Simulation,
  body: (typeof planets)[number],
  state: StarState,
  sun: Vec3,
): OrbitView[] {
  const orbit = currentOrbit(simulation, body);
  if (!orbit) return [];
  const { story, seconds } = simulation.life;
  const own = story === sunLife;
  const growth = own ? orbitGrowth(state) : 1;
  const toView = (icrf: Readonly<Vec3>): Vec3 => {
    const place = apply([0, 0, 0], ICRF_TO_ECLIPTIC, icrf);
    return scale(place, place, growth);
  };
  const end = own ? swallowedAt(body.id) : Infinity;
  // Planets come out of the disc.
  const birth = story.nursery(state.age);
  const born = birth ? 1 - Math.max(birth.cloud.strength, birth.disc.strength) : 1;
  if (born === 0) return [];
  const since = state.age > end ? seconds - story.secondsAt(end) : 0;
  const left = Math.max(0, 1 - since / FADE_SECONDS);
  const until = state.age > end ? 0 : end === Infinity ? Infinity : story.secondsAt(end) - seconds;
  const falls = (since - until + FALL.before) / (FALL.before + FALL.after);
  if (left === 0) return [];
  const size = (orbit.semiMajorAxis * growth) / simulation.rig.distance;
  const strength = ringStrength(size);
  return [
    {
      id: body.id,
      name: body.name,
      color: body.appearance.color,
      center: add([0, 0, 0], sun, toView(orbit.center)),
      major: toView(orbit.major),
      minor: toView(orbit.minor),
      strength: strength * left * born,
      doomed: since > 0,
      fall: falls > 0 && falls < 1 ? falls : null,
    },
  ];
}

/** Gas far around the star, and how much a pulsar in its middle lights up. */
export function shellView({ life }: Simulation): (GasShell & { pulsar: number }) | null {
  const gas = life.active ? life.story.gas(life.age) : null;
  return gas && { ...gas, pulsar: pulsarGlow(life.story, life.age) };
}
