import { type BufferGeometry, Matrix4 } from 'three';
import { DEG } from '@/core/constants.ts';
import { marsPlaces, siteToGround, type Spot } from '@/core/missions/marsBase.ts';
import {
  bucketDrum,
  cabinRover,
  carrier,
  cellDrum,
  craneArm,
  craneTruck,
  dish,
  dishFoot,
  drillHead,
  drillMast,
  drum,
  excavator,
  grader,
  GREY,
  ORANGE,
  wellHouse,
} from '@/scene/marsBaseMachines.ts';
import {
  cruise,
  ease,
  following,
  headingTo,
  type Leg,
  type Move,
  type Piece,
  piledUp,
  riding,
  RIGHTWARD,
  rolledOut,
  route,
  stand,
  standing,
  telescoped,
  turned,
} from '@/scene/marsBasePieces.ts';
import {
  cellRow,
  hopper,
  icePit,
  PIPE,
  pipes,
  radiator,
  tank,
  type Unit,
  unit,
} from '@/scene/marsBasePlant.ts';
import { box, lathe, SILVER, type Triple } from '@/scene/parts/craft.ts';

/** What robots and machines do at the Mars base before the first people come: ice, power and fuel. */

/** Cargo comes out of the hold, and goes down on cables to the foot of the ship. */
const HOLD = { high: 35.6, opens: 20, takes: 66, top: 39.4 };
const FOOT: Spot = marsPlaces.foot;

/** Something that is let down so that it stands on the ground at some time, and then does something else. */
export const letDown =
  (at: Spot, foot: Spot, down: number, then: Move): Move =>
  (place, seconds) => {
    if (seconds >= down) return then(place, seconds);
    const since = seconds - (down - HOLD.takes);
    if (since < 0) return false;
    const out = ease(since, 0, HOLD.opens);
    const high = HOLD.high * (1 - cruise(since, HOLD.opens, HOLD.takes, 0.3));
    const [y, z] = siteToGround([at[0] + (foot[0] - at[0]) * out, at[1] + (foot[1] - at[1]) * out]);
    // It comes out lengthways, and turns to where it will drive while it goes down.
    then(place, down);
    const drives = Math.atan2(place.elements[9], place.elements[10]);
    stand(
      place,
      [y, z],
      turned(headingTo(at, foot), drives, ease(since, 24, HOLD.takes - 4)),
      high,
    );
    return true;
  };

/** Cables from the hold to what hangs on them. They are wound up again before the next load but one. */
const WOUND_UP = 13;
export function cables(at: Spot, foot: Spot, downs: readonly number[]): Piece[] {
  const inTurn = [...downs].sort((a, b) => a - b);
  return [0, 1].map((turn) =>
    cable(
      at,
      foot,
      inTurn.filter((_, i) => i % 2 === turn),
    ),
  );
}
const cable = (at: Spot, foot: Spot, downs: readonly number[]): Piece => ({
  parts: [
    drum([0, -0.5, 0], [1, -0.5, 0], 0.14, GREY, 3),
    drum([0, 0.5, 0], [1, 0.5, 0], 0.14, GREY, 3),
  ],
  move: (place, seconds) => {
    const down = downs.find((time) => seconds < time + WOUND_UP && seconds >= time - HOLD.takes);
    if (down === undefined) return false;
    const since = seconds - (down - HOLD.takes);
    const out = ease(since, 0, HOLD.opens);
    const wound = ease(seconds, down, down + WOUND_UP);
    const high = 2 + HOLD.high * (1 - cruise(since, HOLD.opens, HOLD.takes, 0.3) + wound);
    stand(
      place,
      siteToGround([at[0] + (foot[0] - at[0]) * out, at[1] + (foot[1] - at[1]) * out]),
      headingTo(at, foot),
    );
    place.multiply(new Matrix4().makeScale(HOLD.top - high, 1, 1));
    place.elements[12] = high;
    return true;
  },
});

const SHIP: Spot = [0, 0];
/** Seconds at which something from the first ship reaches the ground. */
const downs: number[] = [];

/** Something from the first ship that drives off by itself. */
function unloaded(parts: BufferGeometry[], down: number, legs: readonly Leg[]) {
  downs.push(down);
  const move = letDown(SHIP, FOOT, down, following(route(legs), down));
  return { piece: { parts, move } satisfies Piece, move };
}

/** From the foot of the ship to the left or the right, and to the plant. */
const OUT = {
  west: [FOOT, [0, -20], [-14, -20], [-32, -14]] as Spot[],
  plant: [FOOT, [0, -20], [-14, -18], [-29, -3]] as Spot[],
  east: [FOOT, [14, -19], [28, -16]] as Spot[],
};

/** The first machine looks for ice, and drills for it. */
const DRILL = { down: 120, there: 262, up: 320, stops: 2340 };
function drillWorks(): { pieces: Piece[]; first: Move } {
  const at = marsPlaces.drill;
  const rig = unloaded(carrier(7), DRILL.down, [
    { from: 130, to: DRILL.there, through: [...OUT.west, [-50, -20], at] },
  ]);
  // The mast lies along the deck on the way, and is raised at its end.
  const mast: Move = riding(rig.move, (place, seconds) => {
    place
      .makeRotationY((1 - ease(seconds, DRILL.there + 6, DRILL.up)) * 90 * DEG)
      .setPosition(1.4, 0, -3.2);
  });
  /** Slowly down, and quickly up again, with another piece of the tube. */
  const depth = (seconds: number): number => {
    if (seconds < DRILL.up + 10) return 0;
    const turn = ((seconds - DRILL.up - 10) % 90) / 90;
    return turn < 0.78 ? turn / 0.78 : 1 - ease(turn, 0.78, 1);
  };
  const heap = lathe(
    [
      [-0.4, 2.6],
      [0.5, 1.5],
      [1.1, 0.001],
    ],
    [0.52, 0.4, 0.36],
    9,
  );
  const [right, beyond] = at;
  const house: Spot = [right - 13, beyond + 9];
  const well = unloaded(wellHouse(), 645, [
    { from: 651, to: 850, through: [...OUT.west, [-48, -8], [-70, -16], house] },
  ]);
  const pieces: Piece[] = [
    rig.piece,
    { parts: drillMast(), move: mast },
    {
      parts: drillHead(),
      move: riding(mast, (place, seconds) => {
        place
          .makeRotationX((seconds >= DRILL.up ? seconds : 0) * 0.35)
          .setPosition(7.6 - 4.4 * depth(seconds), 0, 0);
      }),
    },
    {
      parts: [heap],
      move: standing([right - 5.5, beyond - 4.5], 0),
      share: (seconds) => cruise(seconds, DRILL.up + 20, 900),
      grow: piledUp,
    },
    well.piece,
  ];
  return { pieces, first: rig.move };
}

/** A dish on a trailer that a rover brings. It opens, and turns to the Earth. */
function dishWorks(): { pieces: Piece[]; first: Move } {
  const at = marsPlaces.dish;
  const high = 6.4;
  const cart = unloaded([...carrier(5)], 200, [
    { from: 206, to: 330, through: [FOOT, [14, -19], [27, -10], [31, 8], at] },
    { from: 420, to: 540, through: [at, [43, 32], [50, 34], [57, 30]] },
  ]);
  const foot: Move = (place, seconds) => {
    // The rover puts it down where it stops, and drives on.
    if (!cart.move(place, Math.min(seconds, 340))) return false;
    return true;
  };
  const down = (seconds: number) => ease(seconds, 340, 372);
  /** On the way it lies flat and low, or it would not fit through the door of the hold. */
  const up = (seconds: number) => Math.max(0.12, ease(seconds, 368, 420));
  const [low, back] = [1.3, 4.4];
  const pieces: Piece[] = [
    cart.piece,
    {
      parts: dishFoot(high),
      move: riding(foot, (place, seconds) => {
        place.makeTranslation(low * (1 - down(seconds)), 0, -0.3 - back * down(seconds));
      }),
      share: up,
      grow: telescoped(1.1),
    },
    {
      parts: dish(6),
      move: riding(foot, (place, seconds) => {
        const open = ease(seconds, 400, 460);
        // It follows the Earth, slowly.
        const turn = 1.9 * open + 0.5 * Math.sin((seconds * 2 * Math.PI) / 2600);
        place
          .makeRotationX(-turn)
          .multiply(new Matrix4().makeRotationY(-(1.5 - 1.1 * open)))
          .setPosition(
            1.6 + (high - 1.1) * up(seconds) + low * (1 - down(seconds)),
            0,
            -0.3 - back * down(seconds),
          );
      }),
    },
  ];
  return { pieces, first: cart.move };
}

/** Width of a roll of cells, how far its drum is behind the middle of the rover, and how far rows are apart, m. */
const ROLL = { wide: 7.4, behind: 4.6, apart: 11 };
/** Seconds for one row, and for the way to the next. */
const ROW = { takes: 135, turns: 40 };

interface Field {
  /** The corner that is nearest to the ship, and how long its rows are. */
  from: Spot;
  long: number;
  rows: number;
  begins: number;
}

const FIRST_ROW = { from: [36, -34] as Spot, long: 88, begins: 285, takes: 175 };

/** Rows of solar cells, which rovers roll out one after another: each of the four has three rows of a field. */
function fieldWorks(): { rows: Piece[]; rovers: Piece[]; first: Move } {
  const rows: Piece[] = [];
  const rovers: Piece[] = [];
  const fields = marsPlaces.fields.map(({ from, long, rows: count }, i): Field => ({
    from,
    long,
    rows: count,
    begins: 575 + i * 540,
  }));
  const team = 4;
  const starts = [160, 360, 400, 440];
  const row = (from: Spot, long: number, right: boolean, begins: number, takes: number): void => {
    rows.push({
      parts: cellRow(ROLL.wide * (right ? 1 : -1), long, 5.2),
      move: standing(
        [from[0] + (right ? 0 : long), from[1]],
        right ? RIGHTWARD : RIGHTWARD + Math.PI,
      ),
      share: (seconds) => cruise(seconds, begins, begins + takes),
      grow: rolledOut(long),
    });
  };
  row(FIRST_ROW.from, FIRST_ROW.long, true, FIRST_ROW.begins, FIRST_ROW.takes);
  let first: Move = () => false;
  for (let i = 0; i < team; i++) {
    const legs: Leg[] = [];
    let at: Spot;
    if (i === 0) {
      const [right, beyond] = FIRST_ROW.from;
      const start: Spot = [right + ROLL.behind, beyond];
      at = [start[0] + FIRST_ROW.long, beyond];
      legs.push(
        { from: 166, to: 268, through: [FOOT, [10, -21], [22, -31], [31, -34], start] },
        { from: FIRST_ROW.begins, to: FIRST_ROW.begins + FIRST_ROW.takes, through: [start, at] },
      );
    } else at = FOOT;
    fields.forEach((field, f) => {
      const passes = field.rows / team;
      for (let pass = 0; pass < passes; pass++) {
        // The second field begins where the first one ended.
        const index = i * passes + (f % 2 ? passes - 1 - pass : pass);
        const right = pass % 2 === 0;
        const beyond = field.from[1] - ROLL.apart * index;
        const [low, high] = [field.from[0], field.from[0] + field.long];
        const begins = field.begins + pass * (ROW.takes + ROW.turns) + 35 * i;
        const start: Spot = [right ? low + ROLL.behind : high - ROLL.behind, beyond];
        const end: Spot = [right ? high + ROLL.behind : low - ROLL.behind, beyond];
        const last = legs.at(-1);
        if (!last) {
          legs.push({
            ...{ from: starts[i] + 6, to: begins - 8 },
            through: [
              ...([...OUT.east, [60, -14], [96, -11], [126, -9]] as Spot[]),
              ...([[low - 5.5, beyond * 0.6 - 6], start] as Spot[]),
            ],
          });
        } else if (Math.hypot(at[0] - start[0], at[1] - start[1]) > 0.1) {
          const turns = pass > 0;
          const way = right ? -1 : 1;
          legs.push({
            ...{ from: last.to + 2, to: begins - 2 },
            through: turns
              ? [
                  at,
                  ...[-90, -45, 0, 45, 90].map((angle): Spot => {
                    const [sin, cos] = [Math.sin(angle * DEG), Math.cos(angle * DEG)];
                    const middle = (at[1] + beyond) / 2;
                    return [at[0] + way * (3 + 5.5 * cos), middle + ((beyond - at[1]) / 2) * sin];
                  }),
                  start,
                ]
              : [at, start],
          });
        }
        legs.push({ from: begins, to: begins + ROW.takes, through: [start, end] });
        row([low, beyond], field.long, right, begins, ROW.takes);
        at = end;
      }
    });
    const rover = unloaded(carrier(5.4), starts[i], legs);
    if (i === 0) first = rover.move;
    rovers.push(rover.piece, {
      parts: cellDrum(ROLL.wide),
      // On the way out of the ship it lies along the deck, and then it is swung behind the rover.
      move: riding(rover.move, (place, seconds) => {
        const swung = ease(seconds, starts[i] + 12, starts[i] + 70);
        place
          .makeRotationX((1 - swung) * 90 * DEG)
          .setPosition(1.1 * (1 - swung ** 3), 0, -ROLL.behind * swung);
      }),
    });
  }
  return { rows, rovers, first };
}

/** The parts of the plant drive to their places, the one for the farthest place first. */
const PLANT: readonly { kind: Unit; down: number; place: number; line: number }[] = [
  { kind: 'air', down: 725, place: 2, line: 0 },
  { kind: 'split', down: 765, place: 1, line: 0 },
  { kind: 'reactors', down: 805, place: 0, line: 0 },
  { kind: 'power', down: 320, place: 2, line: 1 },
  { kind: 'cold', down: 845, place: 1, line: 1 },
  { kind: 'air', down: 885, place: 0, line: 1 },
];

function plantWorks(): { still: Piece[]; first: Move } {
  const [right, beyond] = marsPlaces.plant;
  const units = PLANT.map(({ kind, down, place, line }) => {
    const slot: Spot = [right + 14 - 12 * place, beyond - 13 + 14 * line];
    const there = down + 150 + 14 * place;
    const { piece, move } = unloaded(unit(kind), down, [
      {
        ...{ from: down + 6, to: there },
        through: [...OUT.plant, [-44, 14], [-58, slot[1] - 4], [slot[0] + 9, slot[1]], slot],
      },
    ]);
    // Reactors and the tower are pushed up out of their frames when they are there.
    const share = (seconds: number) => Math.max(0.001, ease(seconds, there + 6, there + 60));
    return { move, piece: { ...piece, share, grow: telescoped(4.4) } };
  });
  const tanks = [0, 1, 2, 3].flatMap((i): Piece[] => {
    const down = 925 + 40 * i;
    const slot: Spot = [right - 20 + 10 * i, beyond + 19];
    const there = down + 180 - 10 * i;
    const cart = unloaded(
      [
        box([0.4, 2.6, 8.4], [1, 0, 0], GREY),
        ...[-3.2, 3.2].flatMap((z) =>
          [-1.6, 1.6].map((y) =>
            drum([0.6, y - 0.3, z], [0.6, y + 0.3, z], 1.2, [0.06, 0.06, 0.07], 8),
          ),
        ),
      ],
      down,
      [
        {
          from: down + 6,
          to: there,
          through: [...OUT.plant, [-44, 20], [-63, 46], [slot[0] + 11, slot[1] - 3], slot],
        },
        // When the tank stands, its wheels leave for the next load.
        {
          from: there + 74,
          to: there + 200,
          through: [
            slot,
            [slot[0] + 1, slot[1] + 14],
            [right + 6, beyond + 46 + 4 * i],
            [right + 34, beyond + 50 + 5 * i],
          ],
        },
      ],
    );
    return [
      cart.piece,
      {
        parts: tank(8.8, 3.9, i),
        move: riding(
          (place, seconds) => cart.move(place, Math.min(seconds, there + 70)),
          (place, seconds) => {
            // It lies on its wheels until it is set up.
            const up = ease(seconds, there + 8, there + 66);
            place
              .makeRotationY((1 - up) * 90 * DEG)
              .setPosition(3.1 * (1 - up), 0, 4.6 * (1 - up) - 6.4 * up);
          },
        ),
      },
    ];
  });
  const sheets = [0, 1, 2].map((i): Piece => {
    const at: Spot = [right - 24 - 0.5 * i, beyond - 14 + 11 * i];
    // They come folded flat behind the first part, and are set up when the plant starts.
    return {
      parts: radiator(),
      move: riding(standing(at, headingTo([0, 0], [0, 1]), 850), (place, seconds) => {
        place
          .makeRotationZ((1 - ease(seconds, 860 + 30 * i, 930 + 30 * i)) * 88 * DEG)
          .setPosition(0.7, 0, 0);
      }),
      share: (seconds) => ease(seconds, 850, 862 + 30 * i),
      grow: (corner, share) => {
        corner.z *= share;
        corner.x *= Math.max(0.05, share);
      },
    };
  });
  const laid = (from: Spot, to: Spot, colors: Triple[], begins: number, ends: number): Piece => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    return {
      parts: pipes(long, colors),
      move: standing(from, headingTo(from, to)),
      share: (seconds) => cruise(seconds, begins, ends),
      grow: rolledOut(long),
    };
  };
  const [well, drained] = [marsPlaces.drill, marsPlaces.hopper];
  return {
    first: units[1].move,
    still: [
      ...units.map(({ piece }) => piece),
      ...tanks,
      ...sheets,
      // To the ship, whose own tanks are filled over many months.
      laid([right + 17, beyond + 26], [-4.6, 4.3], [PIPE.oxygen, PIPE.methane], 960, 1070),
      laid([well[0] - 10, well[1] + 12], [right + 4, beyond - 20], [PIPE.water], 860, 940),
      laid([drained[0] + 3, drained[1] + 2], [right - 9, beyond - 15], [PIPE.water], 960, 1020),
    ],
  };
}

/** Two excavators go to and fro between the ice and the melter at the plant. */
function iceWorks(): { machines: Piece[]; ground: Piece[] } {
  const pit = marsPlaces.pit;
  const melter = marsPlaces.hopper;
  const begin = 800;
  const machines = [0, 1].flatMap((i): Piece[] => {
    const down = 525 + 40 * i;
    const side = i ? 7 : -7;
    const digs: Spot = [pit[0] + 14 + side * 0.4, pit[1] + side];
    const tips: Spot = [melter[0] - 6, melter[1] - 5 - 2 * i];
    const legs: Leg[] = [
      {
        from: down + 6,
        to: 760 + 40 * i,
        through: [...OUT.west, [-52, -4], [-100, -2], [-138, -30], digs],
      },
    ];
    // Out along one side, and back along the other, so that they do not meet.
    for (let t = begin + 205 * i; t < 2340; t += 410) {
      legs.push(
        {
          from: t,
          to: t + 150,
          through: [
            digs,
            [digs[0] + 12, digs[1] + 4],
            [-134 + side, -14],
            [tips[0] + 4, tips[1] - 14],
            tips,
          ],
        },
        {
          from: t + 190,
          to: t + 340,
          through: [
            tips,
            [tips[0] - 10, tips[1] - 2],
            [-158, -14 + side],
            [digs[0] - 12, digs[1] + 16],
            [digs[0] - 6, digs[1] + 3],
            digs,
          ],
        },
      );
    }
    let turned = 0;
    /** What the drums do after each leg, and how long they have turned before that. */
    const stops = legs.map(({ to }, k) => {
      const until = legs[k + 1]?.from ?? 9999;
      const stop = { until, turned, way: k % 2 ? -1 : 1 };
      turned += stop.way * (until - to);
      return stop;
    });
    const way = unloaded(excavator(), down, legs);
    return [
      way.piece,
      ...([1, -1] as const).map((end): Piece => ({
        parts: bucketDrum(),
        move: riding(way.move, (place, seconds) => {
          // The drums cut while it stands at the ice, and turn the other way to let go of it.
          const k = Math.max(
            0,
            legs.findLastIndex(({ from }) => from <= seconds),
          );
          const deep =
            ease(seconds, legs[k].to, legs[k].to + 10) *
            (1 - ease(seconds, stops[k].until - 10, stops[k].until));
          const stood = Math.max(0, seconds - legs[k].to);
          place
            .makeRotationY(end * (stops[k].turned + stops[k].way * stood) * 0.2)
            .setPosition(1.25 - 0.55 * deep, 0, end * 2.9);
        }),
      })),
    ];
  });
  const feeder = unloaded(hopper(), 685, [
    {
      from: 691,
      to: 880,
      through: [...OUT.plant, [-60, 8], [melter[0] + 14, melter[1] - 6], melter],
    },
  ]);
  return {
    machines: [...machines, feeder.piece],
    ground: [
      {
        parts: icePit(22),
        move: standing(pit, 0.4),
        share: (seconds) => cruise(seconds, 770, 1500, 0.1),
        // It gets wider, and its rim higher.
        grow: (corner, share) => {
          const wide = 0.25 + 0.75 * share;
          corner.y *= wide;
          corner.z *= wide;
          corner.x *= Math.min(1, share * 6) * (corner.x > 1 ? 0.3 + 0.7 * share : 1);
        },
      },
    ],
  };
}

/** Boxes with spare parts, which robots pile up next to the ship. */
function crates(): { pieces: Piece[]; first: Move } {
  const [right, beyond] = marsPlaces.crates;
  const boxes = [0, 1, 2].map((i) => {
    const down = [280, 480, 1085][i];
    const size: Triple = [2.4, 2.4, 5.6];
    const color: Triple = (
      [
        [0.82, 0.82, 0.85],
        [0.9, 0.42, 0.1],
        [0.25, 0.42, 0.75],
      ] as Triple[]
    )[i];
    const slot: Spot = [right - 3.4 * i, beyond];
    const parts = [
      box(size, [1.6, 0, 0], color),
      ...[-1.9, 0, 1.9].map((z) => box([2.5, 2.5, 0.2], [1.6, 0, z], SILVER)),
      box([0.4, 2, 5], [0.2, 0, 0], GREY),
    ];
    return unloaded(parts, down, [
      { from: down + 6, to: down + 80, through: [FOOT, [1, -20], [slot[0], slot[1] + 10], slot] },
    ]);
  });
  return { pieces: boxes.map(({ piece }) => piece), first: boxes[0].move };
}

/** So many m on from the second of two spots. */
const ahead = (from: Spot, to: Spot, far: number): Spot => {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  return [to[0] + ((to[0] - from[0]) * far) / long, to[1] + ((to[1] - from[1]) * far) / long];
};

/** Landing pads are levelled by a machine that drives over them in circles. */
function graderWorks(): Piece[] {
  const [right, beyond] = marsPlaces.crewPad;
  const circle: Spot[] = Array.from({ length: 34 }, (_, i) => {
    const a = i * 0.72;
    const r = 2 + 21 * (i / 33);
    return [right + r * Math.cos(a), beyond + r * Math.sin(a)];
  });
  const away: Spot = [right + 62, beyond + 40];
  const machine = unloaded(grader(), 605, [
    {
      ...{ from: 611, to: 880 },
      through: [
        ...OUT.plant,
        [-52, 30],
        [-66, 90],
        [-190, 230],
        [right + 30, beyond - 20],
        circle[0],
      ],
    },
    { from: 888, to: 1090, through: circle },
    {
      ...{ from: 1096, to: 1160 },
      through: [
        circle.at(-1)!,
        ahead(circle.at(-2)!, circle.at(-1)!, 6),
        [right + 40, beyond + 26],
        away,
      ],
    },
  ]);
  return [machine.piece];
}

/** Two small rovers look for ice with radar, all around the ship. */
function scouts(): Piece[] {
  const down = 240;
  downs.push(down);
  return [-1, 1].map((side): Piece => {
    const from: Spot = [FOOT[0] + 1.3 * side, FOOT[1] + 1.3 * side];
    const west = side < 0;
    const way: Spot[] = west
      ? [
          from,
          [-4, -23],
          [-32, -26],
          [-46, -46],
          [-30, -66],
          [2, -58],
          [14, -84],
          [-24, -104],
          [-64, -84],
        ]
      : [from, [11, -24], [20, -46], [10, -66], [48, -76], [92, -92], [60, -120]];
    const legs: Leg[] = [{ from: down + 5, to: 620, through: way }];
    const on: Spot[] = west
      ? [way.at(-1)!, [-100, -72], [-118, -110], [-70, -150], [-10, -140], [30, -170]]
      : [way.at(-1)!, [30, -146], [-20, -168], [-80, -190], [-150, -160]];
    legs.push({ from: 660, to: 1240, through: on });
    return {
      parts: [
        ...carrier(5).map((part) => part.scale(0.52, 0.52, 0.52)),
        // The aerial of the radar in front of it, and small cells on its back.
        box([0.05, 1.5, 0.3], [0.34, 0, 1.75], ORANGE),
        ...[-0.6, 0.6].map((y) => box([0.05, 0.05, 0.7], [0.5, y, 1.5], GREY)),
        box([0.05, 1.3, 1.9], [0.78, 0, -0.35], [0.05, 0.09, 0.36]),
      ],
      move: letDown(SHIP, from, down, following(route(legs), down)),
    };
  });
}

/** Two rovers come down from the ship that brought the first people, and after them people on a platform, which stays. */
export const CREW = { lands: 1190, rover: 1290, second: 1330, first: 1370 };
export const crewDowns: number[] = [];

export function crewRovers(): { pieces: Piece[]; moves: Move[] } {
  const pad = marsPlaces.crewPad;
  const foot = marsPlaces.crewFoot;
  const moves: Move[] = [];
  // Around the homes and the greenhouses.
  const arrives: Spot[][] = [
    [
      [8, 106],
      [26, 74],
    ],
    [
      [20, 118],
      [84, 114],
      [97, 92],
      [97, 66],
    ],
  ];
  const leaves: Spot[][] = [
    [
      [42, 40],
      [60, 35],
      [84, 38],
      [98, 58],
      [98, 104],
      [124, 125],
      [200, 126],
    ],
    [
      [97, 37],
      [114, 38],
      [146, 50],
      [160, 96],
      [184, 126],
      [240, 131],
    ],
  ];
  const pieces = [0, 1].map((i): Piece => {
    const down = i ? CREW.second : CREW.rover;
    crewDowns.push(down);
    const end = marsPlaces.parked[i];
    const move = letDown(
      pad,
      foot,
      down,
      following(
        route([
          {
            ...{ from: down + 8, to: down + (i ? 340 : 268) },
            through: [
              foot,
              [foot[0] + 20, foot[1] - 14],
              [-190, 230],
              [-60, 128],
              ...arrives[i],
              end,
            ],
          },
          // Later they go to and fro. The second one stands in the way of the first, and leaves before it.
          {
            from: i ? 1880 : 1950,
            to: i ? 2300 : 2400,
            through: [end, ...leaves[i], [424, 126 + 5 * i]],
          },
        ]),
        down,
      ),
    );
    moves.push(move);
    return { parts: cabinRover(), move };
  });
  return { pieces, moves };
}

/** A crane that comes from a ship far away, and then swings its arm next to what it helps to build. */
export const crane = (from: Spot, by: Spot, to: Spot, arrives: number, seed: number): Piece[] => {
  const move = following(
    route([
      {
        from: arrives - 560,
        to: arrives,
        through: [from, [(from[0] + by[0]) / 2 + 20, (from[1] + by[1]) / 2], by, to],
      },
    ]),
    arrives - 560,
  );
  return [
    { parts: craneTruck(), move },
    {
      parts: craneArm(34),
      move: riding(move, (place, seconds) => {
        const works = ease(seconds, arrives + 10, arrives + 50);
        const swing = works * 1.1 * Math.sin((seconds - arrives) / 38 + seed);
        const up = 0.06 + works * (0.95 + 0.14 * Math.sin((seconds - arrives) / 23 + 2 * seed));
        place
          .makeRotationX(-swing)
          .multiply(new Matrix4().makeRotationY(-up))
          .setPosition(2.6, 0, -0.8);
      }),
    },
  ];
};

/** Everything that the first ship brings. */
export function firstCargo() {
  downs.length = 0;
  const drill = drillWorks();
  const dishes = dishWorks();
  const field = fieldWorks();
  const plant = plantWorks();
  const ice = iceWorks();
  const boxes = crates();
  const pieces = {
    machines: [
      ...drill.pieces,
      ...dishes.pieces,
      ...field.rovers,
      ...ice.machines,
      ...boxes.pieces,
      ...graderWorks(),
      ...scouts(),
    ],
    rows: field.rows,
    plant: plant.still,
    ground: ice.ground,
  };
  return {
    ...pieces,
    cables: cables(SHIP, FOOT, downs),
    rides: {
      ...{ drill: drill.first, cells: field.first, dish: dishes.first },
      ...{ crate: boxes.first, plant: plant.first },
    },
  };
}
