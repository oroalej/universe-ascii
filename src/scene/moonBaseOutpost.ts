import type { BufferGeometry } from 'three';
import { DEG } from '@/core/constants.ts';
import { COMES, fromSun, PLACES, type Spot } from '@/core/missions/moonBase.ts';
import {
  type Chapter,
  closed,
  glides,
  landerComes,
  landerLanding,
  landerLands,
  LIFT_AHEAD,
  liftOf,
  type Move,
  rises,
  type Span,
  starshipLanding,
  starshipLands,
  stays,
  unloaded,
} from '@/scene/moonBaseMoves.ts';
import {
  cable,
  COLD_POOL,
  driven,
  ease,
  follow,
  mix,
  onGround,
  pool,
  Route,
  standing,
  type Thing,
  type Timetable,
  tracks,
  WARM_POOL,
} from '@/scene/moonBaseParts.ts';
import {
  FIRST_MAST,
  instruments,
  MAST_LOW,
  mastFoot,
  mastSail,
  RADIATOR,
  radioFoot,
  radioTower,
  reactorBody,
  reactorRadiator,
  TALL_MAST,
} from '@/scene/moonBasePower.ts';
import { BLUE_MOON_FIRE, blueMoonOne } from '@/scene/moonBaseShips.ts';
import {
  auger,
  cableLayer,
  digger,
  drillRig,
  leveller,
  OPEN_GAUGE,
  pressurisedRover,
  terrainVehicle,
} from '@/scene/moonBaseVehicles.ts';
import { build } from '@/scene/parts/craft.ts';

/**
 * The first years of the Moon base, 2029 to 2032: robots, rovers, the first masts and the reactor. What comes, and in
 * which order, follows NASA's plan (nasa.gov/moonbase-phases and nasa.gov/reference/moonbase-about): first landers with
 * rovers, drills and instruments, then power, radio and the rover from Japan.
 */

/** What stands on top of a robot lander is so high above the ground, m, and is let down so far beside it. */
const DECK = 7.35;
const ASIDE = 4.8;

/** The spot some metres ahead of another one, in a direction from north over east, degrees. */
export const ahead = ([sunward, across]: Spot, heading: number, metres: number): Spot => {
  // The first axis of the spots points to 50 degrees, and the second one to 140.
  const a = (heading - 50) * DEG;
  return [sunward + metres * Math.cos(a), across + metres * Math.sin(a)];
};
const headingOf = (route: Route) => route.at(0).heading / DEG;

/** Rides down on a lander, is let down beside it, and goes on by itself from then on. */
function delivered(spot: Spot, heading: number, span: Span, then: Move): Move {
  const down = landerComes(spot, heading, span);
  const stands = stays(spot, heading);
  return (mesh, seconds, clock) => {
    if (seconds < span[1]) {
      const here = down(mesh, seconds, clock);
      mesh.translateX(DECK);
      return here;
    }
    if (seconds >= span[1] + 50) return then(mesh, seconds, clock);
    stands(mesh, seconds, clock);
    const out = ease(seconds, span[1] + 6, span[1] + 22);
    const low = ease(seconds, span[1] + 24, span[1] + 48);
    mesh.translateX(DECK * (1 - low)).translateZ(ASIDE * out);
    return true;
  };
}

/** The open rover goes around the whole base, and sets down the instruments on its way. */
const OPEN = new Route([
  [38, -53],
  [50, -30],
  [50, 0],
  [40, 26],
  [14, 46],
  [-20, 56],
  [-50, 57],
  [-90, 60],
  [-124, 76],
  [-168, 78],
  [-182, 50],
  [-160, 20],
  [-128, 8],
  [-84, -14],
  [-36, -44],
  [4, -58],
  [36, -78],
  [76, -80],
  [104, -56],
  [118, 0],
  [126, 46],
  [112, 74],
  [78, 92],
]);
/** Its lander stands where the rover ends up on this way when it is let down. */
const OPEN_LANDER = ahead([38, -53], headingOf(OPEN), -ASIDE);
/** Metres to the place for the instruments, and when they are set down. */
const SETS_DOWN = { metres: 165, from: 702, to: 736 } as const;
const openTimes: Timetable = [
  [COMES.landers[0][1] + 52, 0],
  [SETS_DOWN.from - 4, SETS_DOWN.metres],
  [SETS_DOWN.to + 6, SETS_DOWN.metres],
  [1040, SETS_DOWN.metres + 150],
  [2300, OPEN.long],
];
const openMetres = (seconds: number) => driven(openTimes, seconds);

function openRover(): Thing[] {
  const ride = delivered(OPEN_LANDER, headingOf(OPEN), COMES.landers[0], (mesh, seconds) => {
    follow(mesh, OPEN, openMetres(seconds));
    return true;
  });
  // On the rack behind the seats, and then on the ground behind it.
  const rack: Move = (mesh, seconds, clock) => {
    const { from, to, metres } = SETS_DOWN;
    const down = ease(seconds, from, to);
    if (down >= 1) {
      follow(mesh, OPEN, metres, 0);
      mesh.translateZ(-4);
      return true;
    }
    const here = ride(mesh, seconds, clock);
    mesh
      .translateX(mix(1.35, 0, down))
      .translateZ(mix(-1.5, -4, ease(seconds, from, from + 0.6 * (to - from))));
    return here;
  };
  return [
    { geometry: build(terrainVehicle()).hull, casts: true, move: ride },
    { geometry: build(instruments()).hull, casts: true, move: rack, rests: SETS_DOWN.to },
    tracks(OPEN, OPEN_GAUGE, 0.42, openMetres),
  ];
}

/** The first ship with cargo. Its lift brings the rover, then a mast and the radio, and robots. Later more masts. */
const SHIP = {
  ...{ spot: PLACES.rovers, heading: 73 },
  lift: [
    [762, 796],
    [858, 884],
    [946, 970],
    [1290, 1314],
    [1380, 1404],
  ],
} as const;
const BELOW = ahead(SHIP.spot, SHIP.heading, LIFT_AHEAD);
/** On the lift one thing stands behind the other, so many metres from its middle. */
const BEHIND = [-2.4, 2.5] as const;

/** The way of the rover with a cabin: from its ship to the crew, and later around the base again. */
const CABIN = new Route([
  BELOW,
  ahead(SHIP.spot, SHIP.heading, 26),
  [-150, -44],
  [-104, -8],
  [-60, 14],
  [-32, 28],
  [8, 40],
  [26, 62],
  [58, 82],
  [100, 66],
  [116, 24],
  [106, -30],
  [78, -76],
  [36, -80],
  [-4, -66],
  [-30, -64],
  [-64, -78],
  [-110, -96],
  [-160, -76],
  [-192, -104],
  [-262, -112],
  [-272, -44],
  [-212, -36],
  [-160, -38],
  [-130, -25],
  [-98, -8],
  [-60, 0],
  [-40, 14],
  [-26, 32],
  [-4, 46],
]);
const WAITS_AT = CABIN.near([8, 40]);
const cabinTimes: Timetable = [
  [803, 0],
  [1060, WAITS_AT],
  [1610, WAITS_AT],
  [2300, CABIN.long],
];
const cabinMetres = (seconds: number) => driven(cabinTimes, seconds);

const cabinRover = (): Thing[] => [
  {
    geometry: build(pressurisedRover()).hull,
    casts: true,
    move: unloaded(SHIP, 0, [0, 0], (mesh, seconds) => {
      follow(mesh, CABIN, cabinMetres(seconds), 0.008);
      return true;
    }),
  },
  tracks(CABIN, 4.45, 0.6, cabinMetres, 6),
  {
    ...liftOf(SHIP.spot, SHIP.heading, COMES.rovers, SHIP.lift),
    rests: closed(SHIP.lift),
  },
];

/** Robots that flatten the ground: they go back and forth over the places for the houses and the roads. */
const LEVELS = [
  new Route([
    ahead(PLACES.pathfinder, 100, 12),
    [-112, 46],
    [-60, 48],
    [-32, 46],
    [10, 36],
    [34, 28],
    [56, 24],
    [60, 38],
    [48, 50],
    [32, 44],
    [30, 28],
    [50, 16],
    [80, 40],
    [94, 58],
    [78, 70],
    [64, 54],
    [40, 20],
    [36, -14],
    [10, -34],
    [-34, -32],
  ]),
  new Route([
    ahead(PLACES.pathfinder, 100, 19),
    [-116, 74],
    [-100, 96],
    [-56, 94],
    [-24, 84],
    [-10, 96],
    [-22, 112],
    [-42, 112],
    [-50, 101],
    [-36, 92],
    [0, 94],
    [14, 86],
    [14, 70],
  ]),
];
/** Afterwards the digger brings dust for the roof of the module, back and forth. */
const PIT = new Route([
  [14, 70],
  [14.5, 58],
  [25, 47],
]);
const DIGS = { from: 1336, each: 16, until: 1336 + 16 * Math.PI * 5 } as const;

function levellers(): Thing[] {
  return LEVELS.flatMap((route, i): Thing[] => {
    const metres = (seconds: number) =>
      driven(
        [
          [380 + 24 * i, 0],
          [1238 + 90 * i, route.long],
        ],
        seconds,
      );
    return [
      {
        geometry: build(i ? digger() : leveller()).hull,
        casts: true,
        rests: i ? DIGS.until : 1238,
        move: (mesh, seconds) => {
          if (i && seconds > DIGS.from) {
            const t = Math.min(seconds, DIGS.until) - DIGS.from;
            follow(mesh, PIT, PIT.long * (0.5 - 0.5 * Math.cos(t / DIGS.each)));
          } else follow(mesh, route, metres(seconds));
          return true;
        },
      },
      { ...tracks(route, i ? 1.9 : 1.2, i ? 0.3 : 1.1, metres), rests: 1330 },
    ];
  });
}

/** One more robot goes out to where ships will land, and pushes up a bank around the first pad. */
const FIELD = new Route([
  ahead(BELOW, SHIP.heading, -1.9),
  ahead(SHIP.spot, SHIP.heading, 20),
  [-182, -110],
  [-150, -200],
  [-190, -300],
  [-206, -440],
  [-222, -520],
  ...Array.from({ length: 19 }, (_, i) =>
    ahead(PLACES.pads[0], 230 + i * 40, 34 + 1.5 * Math.sin(i)),
  ),
]);
function padRobot(): Thing {
  const ends = COMES.pads[1] + 40;
  const times: Timetable = [
    [992, 0],
    [ends, FIELD.long],
  ];
  return {
    geometry: build(leveller()).hull,
    casts: true,
    rests: ends,
    move: unloaded(SHIP, 2, [0, -1.9], (mesh, seconds) => {
      follow(mesh, FIELD, driven(times, seconds));
      return true;
    }),
  };
}

/** The sheets of a mast go up where it stands. The cells look nearly at the Sun, to 75 degrees. */
export const CELLS_LOOK = 75;
function masts(): Thing[] {
  const [first, ...others] = PLACES.masts;
  const heading = 320;
  const landed = COMES.landers[2];
  const spot = PLACES.landers[2];
  /** Those that go up together are one part. */
  const sails = [[0], [1], [2, 4], [3, 5]].map((together): Thing => {
    const span = COMES.masts[together[0]];
    const tall = together[0] > 1;
    return {
      geometry: build(
        together.flatMap((i) =>
          standing(
            tall ? mastSail(TALL_MAST, [12, 3]) : mastSail(FIRST_MAST),
            PLACES.masts[i],
            CELLS_LOOK,
          ),
        ),
      ).hull,
      casts: true,
      rests: span[1],
      move: rises(MAST_LOW, span),
    };
  });
  // The first one comes with a lander, and the others from the ship: on which way of the lift, and where on it.
  const from = [
    [1, 1],
    [3, 1],
    [4, 1],
    [3, 0],
    [4, 0],
  ] as const;
  return [
    ...sails,
    {
      geometry: build(mastFoot()).hull,
      casts: true,
      rests: COMES.masts[0][0],
      move: delivered(
        spot,
        heading,
        landed,
        glides(
          ahead(spot, heading, ASIDE),
          first,
          [heading, CELLS_LOOK],
          [landed[1] + 52, COMES.masts[0][0] - 2],
        ),
      ),
    },
    ...others.map((place, i): Thing => {
      const [run, k] = from[i];
      const stands = COMES.masts[i + 1][0];
      return {
        geometry: build(mastFoot()).hull,
        casts: true,
        rests: stands,
        move: unloaded(
          SHIP,
          run,
          [0, BEHIND[k]],
          glides(
            ahead(BELOW, SHIP.heading, BEHIND[k]),
            place,
            [SHIP.heading, CELLS_LOOK],
            [
              // The one behind waits a little.
              SHIP.lift[run][1] + (k ? 7 : 14),
              stands - 2,
            ],
          ),
        ),
      };
    }),
  ];
}

/** The tower for radio drives to its place on a carrier, and goes up there. */
function radio(): Thing[] {
  const [low, high] = COMES.radio;
  const heading = 20;
  const start = ahead(BELOW, SHIP.heading, BEHIND[0]);
  return [
    {
      geometry: build(radioFoot()).hull,
      casts: true,
      rests: low,
      move: unloaded(
        SHIP,
        1,
        [0, BEHIND[0]],
        glides(start, PLACES.radio, [SHIP.heading, heading], [SHIP.lift[1][1] + 14, low - 2]),
      ),
    },
    {
      geometry: build(standing(radioTower(), PLACES.radio, heading)).hull,
      casts: true,
      rests: high,
      move: rises(2.2, [low, high]),
    },
  ];
}

/** To which side its lander lets it down, degrees. */
const DRILL_LANDER = 70;
function drill(): Thing[] {
  const [spot, span] = [PLACES.landers[1], COMES.landers[1]];
  const heading = DRILL_LANDER;
  const arrives = COMES.drill;
  const rig = delivered(
    spot,
    heading,
    span,
    glides(ahead(spot, heading, ASIDE), PLACES.drill, [heading, 200], [span[1] + 52, arrives]),
  );
  return [
    { geometry: build(drillRig()).hull, casts: true, move: rig, rests: arrives },
    {
      geometry: build(auger()).hull,
      casts: true,
      move: (mesh, seconds, clock) => {
        if (!rig(mesh, seconds, clock)) return false;
        // Down for some seconds of the film, and up again with what it found.
        const depth = seconds < arrives ? 0 : 0.5 - 0.5 * Math.cos((seconds - arrives) / 38);
        mesh.translateX(0.75 - 3.4 * depth).translateZ(-1.2);
        mesh.rotateX(seconds < arrives ? 0 : 4 * clock);
        return true;
      },
    },
  ];
}

/** The way of the cable from the tower to the reactor. */
const CABLE = new Route([
  ahead(PLACES.radio, 230, 5),
  [-76, -84],
  [-132, -150],
  [-192, -250],
  [-262, -400],
  [-300, -560],
  [-350, -760],
  ahead(PLACES.reactor, 20, 9),
]);

function reactorCable(): Thing[] {
  const start = ahead(BELOW, SHIP.heading, 3);
  const [from, to] = [1066, 1420];
  const looks = headingOf(CABLE);
  const laid = (seconds: number) =>
    driven(
      [
        [from, 0],
        [to, CABLE.long],
      ],
      seconds,
    );
  const steps = 90;
  const line = Array.from({ length: steps + 1 }, (_, i) => {
    const { east, north } = CABLE.at((CABLE.long * i) / steps);
    // It does not lie quite straight.
    return [east + 1.2 * Math.sin(i * 1.7), north + 1.2 * Math.cos(i * 2.3)] as const;
  });
  const geometry = build(cable(line, 0.9, onGround(0.08))).hull;
  const each = geometry.getAttribute('position').count / steps;
  const comes = glides(start, ahead(PLACES.radio, 230, 5), [SHIP.heading, looks], [979, from - 4]);
  return [
    {
      geometry,
      flat: true,
      rests: to,
      move: (_, seconds) => {
        const made = Math.floor((laid(seconds) / CABLE.long) * steps);
        geometry.setDrawRange(0, made * each);
        return made > 0;
      },
    },
    {
      geometry: build(cableLayer()).hull,
      casts: true,
      rests: to,
      move: unloaded(SHIP, 2, [0, 3], (mesh, seconds, clock) => {
        if (seconds < from) return comes(mesh, seconds, clock);
        follow(mesh, CABLE, laid(seconds), 0);
        return true;
      }),
    },
  ];
}

/** Its tall radiator has the edge nearly to the Sun, as it has to stay cool. */
function reactor(): Thing[] {
  const heading = 118;
  const down = landerComes(PLACES.reactor, heading, COMES.reactor);
  return [
    landerLands(
      { hull: build(reactorBody()).hull, spot: PLACES.reactor, heading, span: COMES.reactor },
      { ...BLUE_MOON_FIRE, at: 0.8, width: 2.4, length: 34 },
    ),
    {
      geometry: build(reactorRadiator()).hull,
      casts: true,
      rests: COMES.radiators[1],
      move: (mesh, seconds, clock) => {
        const here = down(mesh, seconds, clock);
        mesh.translateX(RADIATOR.low);
        mesh.scale.set(0.05 + 0.95 * ease(seconds, ...COMES.radiators), 1, 1);
        return here;
      },
    },
    ...reactorCable(),
  ];
}

/** Where the robot landers stand, and where their cargo is let down. */
const LANDERS: readonly (readonly [Spot, number])[] = [
  [OPEN_LANDER, headingOf(OPEN)],
  [PLACES.landers[1], DRILL_LANDER],
  [PLACES.landers[2], 320],
];

/** @param ship the hull of a Starship with cargo */
export function outpost(ship: BufferGeometry): Chapter {
  const hull = build(blueMoonOne()).hull;
  return {
    things: [
      ...LANDERS.map(([spot, heading], i) =>
        landerLands({ hull, spot, heading, span: COMES.landers[i] }, BLUE_MOON_FIRE),
      ),
      ...openRover(),
      ...drill(),
      ...levellers(),
      padRobot(),
      ...starshipLands({
        ...{ hull: ship, spot: SHIP.spot },
        ...{ heading: SHIP.heading, span: COMES.rovers },
      }),
      ...cabinRover(),
      ...masts(),
      ...radio(),
      ...reactor(),
    ],
    landings: [
      ...LANDERS.map(([spot], i) => landerLanding(spot, COMES.landers[i])),
      starshipLanding(SHIP.spot, COMES.rovers),
      landerLanding(PLACES.reactor, COMES.reactor, 34),
    ],
    shines: [
      { from: COMES.drill, pools: [pool(8, [0, ...fromSun(PLACES.drill)], WARM_POOL)] },
      { from: COMES.radio[1], pools: [pool(13, [0, ...fromSun(PLACES.radio)], COLD_POOL)] },
    ],
  };
}
