import { type BufferGeometry, type Mesh, Object3D } from 'three';
import { BASE_PACE, LEGS } from '@/core/missions/starship.ts';
import { poseOf } from '@/scene/astronautModel.ts';
import type { LoosePart } from '@/scene/missionModels.ts';
import { basketAt, CART } from '@/scene/moonLanderLift.ts';
import {
  cart,
  cloth,
  forearm,
  POLE,
  pole,
  shin,
  SIZE,
  thigh,
  trunk,
  upperArm,
  WIDE,
} from '@/scene/moonLanderSuit.ts';
import { build, copyOf, sheet, type Triple } from '@/scene/parts/craft.ts';

/**
 * What the first two people do next to the lunar Starship. Places are in m on the axes of the ship: y, which is a
 * little north of east, and z, on the side with the lift, a little west of north. Seconds count from the landing, and
 * BASE_PACE of them are one second of the film. All that they do is made up: NASA has only said that they will take
 * samples, pictures and measurements (NASA, "Artemis III Science Definition Team Report", 2020).
 */

type Pose = ReturnType<typeof poseOf>;
type Place = readonly [y: number, z: number];

/** m for each second of the story: about 1.4 m/s in the film. */
const SPEED = 1.44 / BASE_PACE;
/** One step, and how high they come off the ground, m. */
const STEP = { long: 0.78, high: 0.07 };
/** Seconds in which somebody gets going, or stops. */
const STARTS = 9;
/** Seconds for a turn to another side. */
const TURNS = 20;
/** Of the film, for one reach of the hands and back. */
const REACH = 3.4;
/** `poseOf` counts the seconds of Apollo 11, in which a reach takes so many. */
const APOLLO_REACH = 640;

const POSES = {
  stand: {
    ...{ lean: 0.04, twist: 0, hips: [0.06, 0.02], knees: [0.1, 0.06] },
    ...{ shoulders: [0.16, 0.1], elbows: [0.5, 0.45], spread: 0.3 },
  },
  /** With one hand on the rail of the lift. */
  ride: {
    ...{ lean: 0.03, twist: 0.05, hips: [0.05, 0.02], knees: [0.1, 0.07] },
    ...{ shoulders: [0.75, 0.2], elbows: [0.8, 0.6], spread: 0.34 },
  },
  lookUp: {
    ...{ lean: -0.3, twist: 0.1, hips: [-0.12, 0.1], knees: [0.12, 0.2] },
    ...{ shoulders: [0.1, 0.05], elbows: [0.35, 0.35], spread: 0.36 },
  },
  picture: {
    ...{ lean: 0.06, twist: 0, hips: [0.1, 0], knees: [0.14, 0.08] },
    ...{ shoulders: [0.95, 0.95], elbows: [1.35, 1.35], spread: 0.02 },
  },
  plant: {
    ...{ lean: 0.2, twist: 0.05, hips: [0.3, 0.02], knees: [0.35, 0.18] },
    ...{ shoulders: [1.2, 1.05], elbows: [0.55, 0.75], spread: 0.04 },
  },
  kneel: {
    ...{ lean: 0.42, twist: 0.1, hips: [1.42, 0.08], knees: [1.46, 1.6] },
    ...{ shoulders: [0.75, 0.6], elbows: [0.35, 0.7], spread: 0.2 },
  },
  point: {
    ...{ lean: -0.08, twist: -0.1, hips: [0.04, 0.04], knees: [0.1, 0.08] },
    ...{ shoulders: [1.75, 0.1], elbows: [0.08, 0.4], spread: 0.24 },
  },
  /** With one hand behind, on the handle of the cart. */
  pull: {
    ...{ lean: 0.2, twist: 0.15, hips: [0.1, 0.1], knees: [0.16, 0.16] },
    ...{ shoulders: [-0.55, 0.3], elbows: [0.12, 0.8], spread: 0.22 },
  },
} satisfies Record<string, Pose>;
type Act = keyof typeof POSES | 'work';

interface Stop {
  /** When he or she sets off for this place. */
  at: number;
  place: Place;
  /** What to look at from there. */
  towards: Place;
  /** What happens there, and when each of it begins. */
  acts: readonly (readonly [from: number, act: Act])[];
  /** Whether the place moves with the basket: then z counts from its middle. */
  inside?: true;
  /** How the arms are held on the way. */
  carries?: Act;
}

/** The flag stands here, and its cloth points away from the ship. */
const FLAG = { place: [-5.6, 13.3], from: 414, planted: 442, opens: [444, 480] } as const;
/** Where they take samples, and where the cart stays. */
export const SAMPLES: Place = [6.3, 13.9];
const FAR: Place = [2, 60];
/** Low above the hills to the south-east. */
const EARTH: Place = [64, -76];

/** In front of the ramp of the lift. */
const boards = (side: number, at: number): Stop => ({
  ...{ at, place: [side * 0.45, 8.7], towards: [0, 6] },
  acts: [],
});
const inside = (side: number, at: number, dz = 0.05): Stop => ({
  ...{ at, place: [side * 0.58, dz], towards: [side * 3, 60], inside: true as const },
  acts: [[at, 'ride']],
});

const PEOPLE: readonly { leader: boolean; stops: readonly Stop[] }[] = [
  {
    leader: true,
    stops: [
      inside(-1, 0),
      { at: 262, place: [-0.6, 9.2], towards: FAR, acts: [[262, 'stand']], carries: 'ride' },
      {
        ...{ at: 327, place: [-5.05, 12.75], towards: FLAG.place, carries: 'ride' },
        acts: [
          [FLAG.from - 4, 'plant'],
          [486, 'stand'],
        ],
      },
      {
        ...{ at: 505, place: [7.5, 14.6], towards: [6.8, 14.9] },
        acts: [
          [692, 'work'],
          [725, 'kneel'],
          [800, 'stand'],
        ],
      },
      // Around the cart, next to each other.
      { at: 812, place: [1.6, 14.6], towards: [0, 6], acts: [] },
      boards(-1, 902),
      inside(-1, 996),
      // Out again: a look at one of the legs.
      { at: 1488, place: [-0.6, 8.6], towards: FAR, acts: [[1488, 'stand']] },
      {
        ...{ at: 1545, place: [-4.4, 8.8], towards: [-6.4, 6.4] },
        acts: [
          [1602, 'kneel'],
          [1632, 'stand'],
        ],
      },
      boards(-1, 1650),
      inside(-1, 1729),
      {
        ...{ at: 2194, place: [-1.6, 10.4], towards: EARTH },
        acts: [
          [2194, 'stand'],
          [2262, 'point'],
        ],
      },
    ],
  },
  {
    leader: false,
    stops: [
      inside(1, 0, -0.1),
      {
        ...{ at: 285, place: [2.3, 9.9], towards: [0, 0] },
        acts: [
          [352, 'lookUp'],
          [394, 'stand'],
        ],
      },
      {
        at: 404,
        place: [-2.4, 12],
        towards: FLAG.place,
        acts: [
          [482, 'picture'],
          [522, 'stand'],
        ],
      },
      {
        at: 530,
        place: [0.3, 10.1],
        towards: [0, 5],
        acts: [
          [585, 'lookUp'],
          [646, 'stand'],
        ],
      },
      { at: 661, place: [0, 8.15], towards: SAMPLES, acts: [[661, 'stand']] },
      {
        ...{
          at: CART.rolls + 52,
          place: [SAMPLES[0] - 0.4, SAMPLES[1] - 0.8],
          towards: [7.2, 12.6],
        },
        ...{ acts: [[822, 'work']], carries: 'pull' },
      },
      { at: 862, place: [3.2, 13.4], towards: [0, 6], acts: [] },
      boards(1, 909),
      inside(1, 996, -0.1),
      { at: 1494, place: [0.6, 8.6], towards: FAR, acts: [[1494, 'stand']] },
      {
        ...{ at: 1552, place: [3.4, 11.2], towards: [0, 0] },
        acts: [
          [1610, 'lookUp'],
          [1638, 'stand'],
        ],
      },
      boards(1, 1657),
      inside(1, 1733, -0.1),
      { at: 2200, place: [1.5, 11], towards: EARTH, acts: [[2200, 'stand']] },
    ],
  },
];

const smooth = (from: number, to: number, x: number): number => {
  const s = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return s * s * (3 - 2 * s);
};
const mix = (from: number, to: number, share: number): number => from + (to - from) * share;
const blend = (a: Pose, b: Pose, share: number): Pose => {
  const pair = (key: 'hips' | 'knees' | 'shoulders' | 'elbows'): [number, number] => [
    mix(a[key][0], b[key][0], share),
    mix(a[key][1], b[key][1], share),
  ];
  return {
    ...{ lean: mix(a.lean, b.lean, share), twist: mix(a.twist, b.twist, share) },
    ...{ hips: pair('hips'), knees: pair('knees') },
    ...{ shoulders: pair('shoulders'), elbows: pair('elbows') },
    spread: mix(a.spread, b.spread, share),
  };
};
/** From one angle to another the short way. */
const turnBy = (from: number, to: number, share: number): number =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * share;
/** From z towards y, radians. */
const heading = (from: Place, to: Place): number => Math.atan2(to[0] - from[0], to[1] - from[1]);

/** How far somebody has come so many seconds after setting off, how fast that is, and when it ends. */
function onTheWay(way: number, seconds: number): { gone: number; pace: number; lasts: number } {
  // A short way is over before the full pace is reached.
  const rises = Math.min(STARTS, Math.sqrt((way * STARTS) / SPEED));
  const top = (SPEED * rises) / STARTS;
  const lasts = way / Math.max(top, 1e-9) + rises;
  const t = Math.min(lasts, Math.max(0, seconds));
  const left = lasts - t;
  if (t < rises) return { gone: (top * t * t) / 2 / rises, pace: (top * t) / rises, lasts };
  if (left < rises) {
    return { gone: way - (top * left * left) / 2 / rises, pace: (top * left) / rises, lasts };
  }
  return { gone: top * (t - rises / 2), pace: top, lasts };
}

/** How high the floor of the basket or its ramp is above the ground, or 0 next to it. */
function floorAt([y, z]: Place, seconds: number): number {
  const { x, z: middle } = basketAt(seconds);
  const up = x + LEGS.moon + 0.04;
  const beyond = z - middle - 1;
  if (Math.abs(y) > 1.2 || beyond < -2.1) return 0;
  if (beyond <= 0) return up;
  return up < 0.3 ? up * Math.max(0, 1 - beyond / 0.95) : 0;
}

const whereIs = ({ place, inside: moves }: Stop, seconds: number): Place =>
  moves ? [place[0], place[1] + basketAt(seconds).z] : place;

interface Now {
  place: Place;
  /** Above the ground, m. */
  up: number;
  heading: number;
  pose: Pose;
}

const stillPose = (act: Act, seconds: number, phase: number): Pose => {
  const beat = (seconds / BASE_PACE / REACH) * 2 * Math.PI + phase;
  if (act === 'work') {
    const age = (seconds / BASE_PACE / REACH) * APOLLO_REACH;
    return poseOf({ place: [0, 0, 0], heading: 0, stride: 0, effort: 0, rung: 0 }, age, phase);
  }
  const pose: Pose = POSES[act];
  // Nobody stands perfectly still, and who kneels reaches for the ground.
  const reach = act === 'kneel' ? 0.3 : 0.05;
  const [one, other] = [reach * Math.sin(beat), reach * Math.sin(beat + 2.2)];
  return {
    ...pose,
    lean: pose.lean + 0.02 * Math.sin(0.43 * beat),
    twist: pose.twist + 0.07 * Math.sin(0.31 * beat + 1),
    shoulders: [pose.shoulders[0] + one, pose.shoulders[1] + other],
  };
};

/** Where one of them is, and how he or she stands or moves. */
function now(stops: readonly Stop[], seconds: number, phase: number): Now {
  const last = stops.findLastIndex(({ at }) => at <= seconds);
  const to = stops[Math.max(0, last)];
  const from = stops[Math.max(0, last - 1)];
  const [a, b] = [whereIs(from, seconds), whereIs(to, seconds)];
  const way = from === to ? 0 : Math.hypot(b[0] - a[0], b[1] - a[1]);
  const { gone, pace, lasts } = onTheWay(way, seconds - to.at);
  const share = way > 0 ? gone / way : 1;
  const place: Place = [mix(a[0], b[0], share), mix(a[1], b[1], share)];
  const along = way > 0.2 ? heading(a, b) : heading(b, to.towards);
  const looks = turnBy(
    turnBy(heading(a, from.towards), along, smooth(0, TURNS, seconds - to.at)),
    heading(b, to.towards),
    smooth(lasts - 0.4 * TURNS, lasts + 0.6 * TURNS, seconds - to.at),
  );
  const acts = stops.slice(0, Math.max(0, last) + 1).flatMap((stop) => stop.acts);
  const act = Math.max(
    0,
    acts.findLastIndex(([at]) => at <= seconds),
  );
  const [begins, does] = acts[act];
  const before = acts[Math.max(0, act - 1)][1];
  const still = blend(
    stillPose(before, seconds, phase),
    stillPose(does, seconds, phase),
    act === 0 ? 1 : smooth(0, 16, seconds - begins),
  );
  const effort = smooth(0, 0.7 * SPEED, pace);
  const steps = Math.max(1, Math.round(way / STEP.long));
  const stride = Math.PI * steps * share;
  let walk = poseOf({ place: [0, 0, 0], heading: 0, stride, effort: 1, rung: 0 }, seconds, phase);
  if (to.carries) {
    const { shoulders, elbows, twist, spread } = stillPose(to.carries, seconds, phase);
    walk = {
      ...{ ...walk, twist, spread },
      shoulders: [shoulders[0], to.carries === 'pull' ? walk.shoulders[1] : shoulders[1]],
      elbows: [elbows[0], elbows[1]],
    };
  }
  return {
    place,
    up: floorAt(place, seconds) + STEP.high * effort * Math.abs(Math.sin(stride)),
    heading: looks,
    pose: blend(still, walk, effort),
  };
}

const joint = (parent: Object3D, x: number, y: number, z: number): Object3D => {
  const bone = new Object3D();
  bone.position.set(x, y, z);
  parent.add(bone);
  return bone;
};

/** The nine pieces of one of them. */
function person(index: number): LoosePart[] {
  const { stops, leader } = PEOPLE[index];
  const root = new Object3D();
  const hips = joint(root, 0, 0, 0);
  const chest = joint(hips, 0.05, 0, 0);
  const legs = ([1, -1] as const).map((side) => {
    const upper = joint(hips, 0, side * WIDE.hips, 0);
    return { side, upper, lower: joint(upper, -SIZE.thigh, 0, 0) };
  });
  const arms = ([1, -1] as const).map((side) => {
    const upper = joint(chest, SIZE.trunk - 0.06, side * WIDE.shoulders, -0.01);
    return { side, upper, lower: joint(upper, -SIZE.arm, 0, 0) };
  });
  let shown = NaN;
  const place = (seconds: number): void => {
    if (seconds === shown) return;
    shown = seconds;
    const { place: at, up, heading: looks, pose } = now(stops, seconds, 1.9 * index);
    // The lower foot is on the ground, however far the knees are bent.
    const reach = Math.max(
      ...pose.hips.map(
        (hip, i) => SIZE.thigh * Math.cos(hip) + SIZE.shin * Math.cos(hip - pose.knees[i]),
      ),
    );
    root.position.set(up - LEGS.moon, ...at);
    // From z towards y is backwards around x.
    root.rotation.set(-looks, 0, 0);
    hips.position.x = reach + SIZE.boot;
    chest.rotation.set(-pose.twist, -pose.lean, 0);
    legs.forEach(({ upper, lower }, i) => {
      upper.rotation.set(0, pose.hips[i], 0);
      lower.rotation.set(0, -pose.knees[i], 0);
    });
    arms.forEach(({ side, upper, lower }, i) => {
      upper.rotation.set(0, pose.shoulders[i], -side * pose.spread);
      lower.rotation.set(0, pose.elbows[i], 0);
    });
    root.updateMatrixWorld(true);
  };
  const part = (bone: Object3D, name: string, make: () => BufferGeometry[]): LoosePart => ({
    geometry: copyOf(`moon suit ${name}`, make),
    casts: true,
    move: (mesh, seconds) => {
      place(seconds);
      bone.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
      return true;
    },
  });
  return [
    part(chest, `trunk ${leader}`, () => trunk(leader)),
    ...legs.flatMap(({ side, upper, lower }) => [
      part(upper, `thigh ${side} ${leader}`, () => thigh(side, leader)),
      part(lower, 'shin', shin),
    ]),
    ...arms.flatMap(({ side, upper, lower }) => [
      part(upper, `arm ${side} ${leader}`, () => upperArm(side, leader)),
      part(lower, `forearm ${side}`, () => forearm(side)),
    ]),
  ];
}

/** The flag comes down rolled up in the hand of the leader, and then stands on its own. */
function flag(): LoosePart[] {
  const { stops } = PEOPLE[0];
  const { place: spot, from, planted, opens } = FLAG;
  const at = (seconds: number): Triple => {
    const share = smooth(from, planted, seconds);
    if (share === 1) return [-LEGS.moon - 0.12, ...spot];
    const { place, up, heading: looks } = now(stops, seconds, 0);
    const [sin, cos] = [Math.sin(looks), Math.cos(looks)];
    const hand: Triple = [
      up - LEGS.moon + 0.08,
      place[0] + 0.42 * cos + 0.24 * sin,
      place[1] - 0.42 * sin + 0.24 * cos,
    ];
    const stands: Triple = [-LEGS.moon - 0.12, ...spot];
    return [0, 1, 2].map((i) => mix(hand[i], stands[i], share)) as unknown as Triple;
  };
  const put = (geometry: BufferGeometry, more: (mesh: Mesh, seconds: number) => void) => ({
    geometry,
    casts: true,
    move: (mesh: Mesh, seconds: number) => {
      mesh.position.set(...at(seconds));
      more(mesh, seconds);
      return true;
    },
  });
  return [
    put(build(pole()).hull, () => undefined),
    put(build(cloth().map((part) => part.translate(POLE - 0.92, 0, 0))).hull, (mesh, seconds) => {
      mesh.rotation.x = Math.atan2(0.6, -0.8);
      mesh.scale.y = 0.05 + 0.95 * smooth(opens[0], opens[1], seconds);
    }),
  ];
}

/** Dust that was turned over is darker than what lies on top. */
const TURNED: Triple = [0.7, 0.69, 0.68];

/** Pieces that lie on the ground, each from its own second on. */
function marks(list: readonly { from: number; corners: readonly Place[] }[]): LoosePart {
  const sorted = list.toSorted((a, b) => a.from - b.from);
  const geometry = build(
    sorted.map(({ corners }) =>
      sheet(
        corners.map((corner): Triple => [0.012 - LEGS.moon, ...corner]),
        TURNED,
      ),
    ),
  ).hull;
  return {
    geometry,
    flat: true,
    move: (_, seconds) => {
      const next = sorted.findIndex(({ from }) => from > seconds);
      const count = next === -1 ? sorted.length : next;
      // Each is made of two triangles.
      geometry.setDrawRange(0, 6 * count);
      return count > 0;
    },
  };
}

/** A small rectangle on the ground around a place, turned to where somebody goes. */
const patchAt = ([y, z]: Place, turned: number, wide: number, long: number): Place[] => {
  const [sin, cos] = [Math.sin(turned), Math.cos(turned)];
  return (
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const
  ).map(([a, b]) => [
    y + (a * wide * cos + b * long * sin) / 2,
    z + (b * long * cos - a * wide * sin) / 2,
  ]);
};

/** The prints of their boots. */
function prints(): LoosePart {
  const list = PEOPLE.flatMap(({ stops }) =>
    stops.slice(1).flatMap((to, i) => {
      const [a, b] = [whereIs(stops[i], to.at), whereIs(to, to.at)];
      const way = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const { lasts } = onTheWay(way, 0);
      const count = Math.max(1, Math.round(way / STEP.long));
      const turned = heading(a, b);
      return Array.from({ length: count }, (_, k) => {
        const share = (k + 0.5) / count;
        const side = k % 2 ? 0.13 : -0.13;
        const place: Place = [
          mix(a[0], b[0], share) + side * Math.cos(turned),
          mix(a[1], b[1], share) - side * Math.sin(turned),
        ];
        return { from: to.at + lasts * share, corners: patchAt(place, turned, 0.16, 0.36) };
      }).filter(({ from, corners }) => floorAt(corners[0], from) === 0);
    }),
  );
  return marks(list);
}

/** The axle of the cart is this far behind who pulls it. */
const BEHIND = 2.06;
const puller = PEOPLE[1].stops;
const pullStop = puller.findIndex(({ carries }) => carries === 'pull');

/** Where the cart is: in the basket, or behind who pulls it. */
function cartAt(seconds: number): { place: Place; turned: number } | null {
  if (seconds < CART.loaded) return null;
  const { at } = puller[pullStop];
  const [start, end] = [puller[pullStop - 1].place, puller[pullStop].place];
  if (seconds < at) return { place: [0, basketAt(seconds).z], turned: 0 };
  const way = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const { gone } = onTheWay(way, seconds - at);
  const pulled: Place = [mix(start[0], end[0], gone / way), mix(start[1], end[1], gone / way)];
  // First straight out of the basket, and then on the way of the one who pulls.
  const out = Math.max(0, BEHIND - gone);
  const place: Place =
    out > 0
      ? [start[0], start[1] - out]
      : [
          mix(start[0], end[0], (gone - BEHIND) / way),
          mix(start[1], end[1], (gone - BEHIND) / way),
        ];
  return { place, turned: heading(place, pulled) };
}

function cartParts(): LoosePart[] {
  const { at } = puller[pullStop];
  const tracks = Array.from({ length: 60 }, (_, k) => {
    const from = at + 2 * k;
    const spot = cartAt(from)!;
    return [-0.42, 0.42].map((side) => {
      const [sin, cos] = [Math.sin(spot.turned), Math.cos(spot.turned)];
      const place: Place = [spot.place[0] + side * cos, spot.place[1] - side * sin];
      return { from, corners: patchAt(place, spot.turned, 0.11, 0.2) };
    });
  })
    .flat()
    .filter(({ from, corners }) => floorAt(corners[0], from) === 0);
  return [
    marks(tracks),
    {
      geometry: build(cart()).hull,
      casts: true,
      move: (mesh, seconds) => {
        const spot = cartAt(seconds);
        if (!spot) return false;
        mesh.position.set(floorAt(spot.place, seconds) - LEGS.moon, ...spot.place);
        mesh.rotation.x = -spot.turned;
        return true;
      },
    },
  ];
}

/** Two people, their flag, their cart, and what they leave on the ground. */
export const crew = (): LoosePart[] => [
  ...person(0),
  ...person(1),
  ...flag(),
  ...cartParts(),
  prints(),
];
