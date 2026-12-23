import { type BufferGeometry, Object3D, SphereGeometry } from 'three';
import type { LoosePart } from '@/scene/missionModels.ts';
import {
  aroundHull,
  beam,
  bell,
  both,
  box,
  build,
  crumpled,
  lathe,
  type Triple,
  tube,
} from '@/scene/parts/craft.ts';

/**
 * Orion, called Integrity, in m: x ahead, with the heat shield at `at`. Sizes: NASA, "Orion components" and "Artemis I
 * reference guide"; Wikipedia, "Orion (spacecraft)" and "European Service Module". Capsule 5.02 m wide and 3.3 m high,
 * service module 4.1 m wide, 19 m from tip to tip of its four wings.
 */

const BLACK: Triple = [0.07, 0.07, 0.08];
const DARK: Triple = [0.22, 0.22, 0.25];
const GREY: Triple = [0.55, 0.57, 0.61];
const WHITE: Triple = [0.93, 0.93, 0.95];
const SILVER: Triple = [0.78, 0.8, 0.86];
const CELLS: Triple = [0.13, 0.2, 0.55];
const LINES: Triple = [0.75, 0.62, 0.35];
/** After the way through the air. */
const SOOT: Triple = [0.44, 0.36, 0.31];

const WIDE = 5.02;
const SERVICE = 4.1;
/** From the heat shield to the nose, to the back wall of the service module, and to the end of the engine. */
export const ORION = { nose: 3.3, back: -3.9, end: -4.7 };

const wide = (x: number) => 2.48 - ((x - 0.42) / 2.5) * 1.58;
const SLOPE = Math.atan(1.58 / 2.5);

/** The capsule. Its skin is covered with silver tape in space, and is brown after the entry. */
export function crewModule(at: number, burnt = false): BufferGeometry[] {
  const skin = burnt ? SOOT : SILVER;
  const onSide = (x: number, angle: number, [long, across]: readonly [number, number], c: Triple) =>
    aroundHull(
      box([long, across, 0.03], [0, 0, 0], c)
        .rotateY(SLOPE)
        .translate(at + x, 0, 0),
      wide(x) + 0.015,
      angle,
    );
  const seams = burnt ? ([0.27, 0.22, 0.2] as const) : GREY;
  return [
    lathe(
      [
        [at - 0.42, 0],
        [at - 0.38, 0.8],
        [at - 0.24, 1.6],
        [at - 0.02, 2.3],
        [at + 0.16, WIDE / 2],
        [at + 0.42, 2.48],
      ],
      burnt ? [0.18, 0.14, 0.12] : [0.62, 0.6, 0.58],
      36,
    ),
    crumpled(
      lathe(
        [
          [at + 0.42, 2.48],
          [at + 2.92, 0.9],
        ],
        skin,
        36,
      ),
      0.36,
      burnt ? 0.1 : 0.16,
      burnt ? 0.32 : 0.16,
    ),
    // The rows of tiles, about 20 cm wide, show as a pattern.
    ...[0.9, 1.5, 2.1, 2.6].map((x) =>
      lathe(
        [
          [at + x, wide(x) + 0.012],
          [at + x + 0.05, wide(x + 0.05) + 0.012],
        ],
        seams,
        36,
      ),
    ),
    ...Array.from({ length: 12 }, (_, k) =>
      onSide(1.6, ((k + 0.5) * Math.PI) / 6, [2.75, 0.04], seams),
    ),
    // The hatch with its window, two windows ahead and one on each side.
    onSide(1.35, 0, [1.1, 1.05], burnt ? [0.38, 0.31, 0.27] : [0.66, 0.68, 0.74]),
    onSide(1.5, 0, [0.3, 0.34], BLACK),
    ...both((side) => [
      onSide(1.85, side * 0.62, [0.5, 0.42], GREY),
      onSide(1.85, side * 0.62, [0.38, 0.3], BLACK),
      onSide(1.5, side * 1.3, [0.5, 0.46], GREY),
      onSide(1.5, side * 1.3, [0.36, 0.32], BLACK),
      // Small thrusters.
      onSide(0.75, side * 2.2, [0.22, 0.5], DARK),
      onSide(2.4, side * 2.7, [0.3, 0.3], DARK),
    ]),
    // The cover of the parachutes, which is thrown off before they open, and the tunnel of the docking hatch.
    ...(burnt
      ? [
          tube('x', 0.5, 1.7, [at + 2.95, 0, 0], [0.6, 0.6, 0.6]),
          ...[0, 1, 2].map((i) =>
            aroundHull(
              box([0.45, 0.55, 0.5], [at + 3.05, 0, 0], [0.75, 0.72, 0.66]),
              0.55,
              (i * 2 * Math.PI) / 3,
            ),
          ),
        ]
      : [
          lathe(
            [
              [at + 2.92, 0.92],
              [at + 3.22, 0.74],
              [at + 3.24, 0],
            ],
            WHITE,
            28,
          ),
          lathe(
            [
              [at + 3.22, 0.62],
              [at + ORION.nose, 0.58],
              [at + ORION.nose, 0.46],
              [at + 3.24, 0.44],
            ],
            GREY,
            24,
          ),
        ]),
  ];
}

/** Built in Bremen: engines, tanks, radiators and the roots of the wings. */
export function serviceModule(at: number): BufferGeometry[] {
  const back = at + ORION.back;
  const hull = SERVICE / 2;
  const front = at - 0.42;
  return [
    // The ring that holds the capsule.
    lathe(
      [
        [front - 0.55, hull],
        [front - 0.45, 2.44],
        [front, 2.48],
      ],
      WHITE,
      36,
    ),
    crumpled(
      lathe(
        [
          [back, 0],
          [back, hull],
          [front - 0.55, hull],
        ],
        [0.68, 0.69, 0.72],
        32,
      ),
      0.6,
      0.08,
      0.1,
    ),
    // Radiators all around, between the wings.
    ...[0, 1, 2, 3].flatMap((i) =>
      [-0.4, 0.4].map((side) =>
        aroundHull(
          box([1.95, 1.35, 0.05], [front - 1.75, 0, 0], WHITE),
          hull * Math.cos(0.33),
          (i * Math.PI) / 2 + side,
        ),
      ),
    ),
    // Six groups of four small thrusters.
    ...[0, 1, 2, 3, 4, 5].flatMap((i) => {
      const angle = (i * Math.PI) / 3 + 0.2;
      return [
        aroundHull(box([0.5, 0.44, 0.24], [back + 0.45, 0, 0], GREY), hull + 0.08, angle),
        ...[-0.14, 0.14].map((x) =>
          aroundHull(
            bell(0.05, 0.24, 0.16, DARK, 10)
              .rotateZ(Math.PI / 2)
              .translate(back + 0.45 + x, 0.2, 0.1),
            hull + 0.1,
            angle,
          ),
        ),
      ];
    }),
    // The large engine flew on six Space Shuttles before, with eight smaller ones around it.
    lathe(
      [
        [back - 0.12, 0.75],
        [back + 0.02, 1.3],
      ],
      LINES,
      24,
    ),
    bell(back + 0.1, at + ORION.end, 1.15, [0.3, 0.29, 0.31], 24),
    ...Array.from({ length: 8 }, (_, i) => {
      const a = (Math.floor(i / 2) * Math.PI) / 2 + (i % 2 ? 0.2 : -0.2);
      return bell(back + 0.05, back - 0.38, 0.32, [0.42, 0.4, 0.42], 14).translate(
        0,
        1.55 * Math.cos(a),
        1.55 * Math.sin(a),
      );
    }),
  ];
}

/** Each panel is 2 m long and wide, and lies along +z from its inner edge, with its cells to the back. */
const PANEL = 2;
const GAP = 0.09;
const ARM = 1.2;
function solarPanel(): BufferGeometry[] {
  const size = PANEL - 0.06;
  return [
    box([0.05, size, size], [0, 0, PANEL / 2], [0.72, 0.6, 0.42]),
    box([0.03, size - 0.08, size - 0.08], [-0.035, 0, PANEL / 2], CELLS),
    ...[0.25, 0.5, 0.75].flatMap((s) => [
      box([0.02, size, 0.035], [-0.055, 0, s * PANEL], LINES),
      box([0.02, 0.035, size], [-0.055, (s - 0.5) * PANEL, PANEL / 2], LINES),
    ]),
  ];
}
const wingArm = (): BufferGeometry[] =>
  both((side) => [beam([0, side * 0.12, 0], [0, side * 0.45, ARM], 0.09, WHITE)]);

/** Where the wings turn on the service module, from the heat shield. */
const HINGE = { x: -3.45, out: 1.98 };
const WINGS = [0, 1, 2, 3].map((i) => ((i + 0.5) * Math.PI) / 2);
const FOLDED = [Math.PI / 2, -Math.PI, Math.PI] as const;

const ease = (t: number): number => {
  const s = Math.min(1, Math.max(0, t));
  return s * s * (3 - 2 * s);
};

/** The chain of one wing: its arm, and three panels that hinge on each other. */
function wingChain(at: number, angle: number) {
  const root = new Object3D();
  root.rotation.x = angle;
  const arm = new Object3D();
  arm.position.set(at + HINGE.x, 0, HINGE.out);
  root.add(arm);
  const panels = [0, 1, 2].map(() => new Object3D());
  arm.add(panels[0]);
  panels[0].position.z = ARM;
  panels[0].add(panels[1]);
  panels[1].add(panels[2]);
  for (const panel of [panels[1], panels[2]]) panel.position.z = PANEL + GAP;
  return {
    /** @param swing how far the arm is out @param opens how far the panels are unfolded */
    pose(swing: number, opens: number): readonly Object3D[] {
      arm.rotation.y = FOLDED[0] * (1 - swing);
      panels[1].rotation.y = FOLDED[1] * (1 - ease(opens * 1.7));
      panels[2].rotation.y = FOLDED[2] * (1 - ease(opens * 1.7 - 0.7));
      // Folded, they lie on top of each other.
      panels[1].position.x = -0.08 * (1 - ease(opens * 1.7));
      panels[2].position.x = 0.08 * (1 - ease(opens * 1.7 - 0.7));
      root.updateMatrixWorld(true);
      return [arm, ...panels];
    },
  };
}

/** Its wings, spread out. */
export const openWings = (at: number): BufferGeometry[] =>
  WINGS.flatMap((angle) => {
    const [arm, ...panels] = wingChain(at, angle).pose(1, 1);
    return [
      ...wingArm().map((part) => part.applyMatrix4(arm.matrixWorld)),
      ...panels.flatMap((panel) =>
        solarPanel().map((part) => part.applyMatrix4(panel.matrixWorld)),
      ),
    ];
  });

/**
 * Its wings while they unfold, which took about 12 minutes on Artemis I.
 * @param from seconds after the start of the look
 */
export function unfoldingWings(at: number, from: number, lasts: number): LoosePart[] {
  return WINGS.flatMap((angle, wing) => {
    const chain = wingChain(at, angle);
    return [wingArm, solarPanel, solarPanel, solarPanel].map((shape, i) => ({
      geometry: build(shape()).hull,
      move: (mesh, seconds) => {
        const share = (seconds - from - 14 * wing) / lasts;
        const part = chain.pose(ease(share / 0.45), (share - 0.42) / 0.55)[i];
        part.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
        return true;
      },
    })) satisfies LoosePart[];
  });
}

/** Canopy of cloth with orange and white fields, which opens towards -x. */
export function canopy(
  radius: number,
  gores: number,
  stripes: (field: number, ring: number) => Triple,
): BufferGeometry {
  const dome = new SphereGeometry(radius, gores, 12, 0, Math.PI * 2, 0.06, Math.PI * 0.44)
    .toNonIndexed()
    .rotateZ(-Math.PI / 2)
    .scale(0.72, 1, 1);
  const at = dome.getAttribute('position');
  const color = dome.getAttribute('normal').clone();
  for (let k = 0; k < at.count; k += 3) {
    let [cx, cy, cz] = [0, 0, 0];
    for (let n = 0; n < 3; n++) {
      cx += at.getX(k + n) / 3;
      cy += at.getY(k + n) / 3;
      cz += at.getZ(k + n) / 3;
    }
    const field = Math.floor(((Math.atan2(cz, cy) / (2 * Math.PI) + 1) % 1) * gores);
    const ring = Math.floor((Math.hypot(cy, cz) / radius) * 9);
    const paint = stripes(field, ring);
    for (let n = 0; n < 3; n++) color.setXYZ(k + n, ...paint);
  }
  for (let k = 0; k < at.count; k++) {
    const [x, u, v] = [at.getX(k), at.getY(k), at.getZ(k)];
    const bulge = Math.abs(Math.sin((Math.atan2(v, u) * gores) / 8));
    const low = 1 - x / (0.72 * radius);
    at.setXYZ(
      k,
      x - 0.03 * radius * (1 - bulge) * low,
      u * (1 + 0.05 * bulge * low),
      v * (1 + 0.05 * bulge * low),
    );
  }
  dome.computeVertexNormals();
  dome.setAttribute('color', color);
  dome.deleteAttribute('uv');
  return dome;
}

const ORANGE: Triple = [1, 0.36, 0.1];
const CLOTH: Triple = [0.94, 0.93, 0.9];

/** Parachutes that sway and breathe on lines from the top of the capsule. */
function onLines(
  count: number,
  { radius, away, out, thick }: { radius: number; away: number; out: number; thick: number },
  stripes: (field: number, ring: number) => Triple,
): LoosePart[] {
  return Array.from({ length: count }, (_, i) => {
    const a = ((i + 0.25) * 2 * Math.PI) / count;
    const [y, z] = [out * Math.cos(a), out * Math.sin(a)];
    const lean = Math.atan2(out, away);
    const dome = canopy(radius, 48, stripes)
      .rotateZ(Math.cos(a) * lean)
      .rotateY(-Math.sin(a) * lean)
      .translate(away, y, z);
    const lines = Array.from({ length: 14 }, (_, k) => {
      const b = (k * Math.PI) / 7;
      const rim = 0.95 * radius;
      return beam(
        [3.1, 0, 0],
        [away + 0.4, y + rim * Math.cos(b), z + rim * Math.sin(b)],
        thick,
        GREY,
      );
    });
    return {
      geometry: build([dome, ...lines]).hull,
      move: (mesh, _, clock) => {
        const sway = (pace: number, phase: number) => Math.sin(clock * pace + phase + 2.1 * i);
        mesh.rotation.set(0, 0.03 * sway(0.8, 0), 0.03 * sway(0.65, 1.3));
        const breath = 1 + 0.025 * sway(1.5, 0.4);
        mesh.scale.set(1, breath, breath);
        return true;
      },
    } satisfies LoosePart;
  });
}

/** Two of 7 m, which steady the capsule. */
export const drogues = (): LoosePart[] =>
  onLines(2, { radius: 3.5, away: 26, out: 4.2, thick: 0.05 }, (_, ring) =>
    ring % 3 === 1 ? ORANGE : CLOTH,
  );
/** Three of 35 m. Laid flat they are that wide, and full of air only about two thirds of it. */
export const mainParachutes = (): LoosePart[] =>
  onLines(3, { radius: 11.8, away: 46, out: 15, thick: 0.1 }, (field, ring) => {
    // Rings of orange and white cloth, darker where there are gaps for the air.
    const light = ring % 2 ? 1 : 0.86;
    const orange = ring > 6 || (ring > 2 && ring < 5) ? field % 8 < 7 : false;
    return (orange ? ORANGE : CLOTH).map((value) => value * light) as unknown as Triple;
  });
