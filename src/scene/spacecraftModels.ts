import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Shape,
  SphereGeometry,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BodyDefinition, SpacecraftModel } from '@/core/bodies/types.ts';

/**
 * Models built from boxes, cylinders and other simple shapes, in metres. Axes: x forward, y left, z up, away
 * from the ground. Solar panels lie flat in the x-y plane and turn around y to face the Sun.
 */
export interface SpacecraftGeometry {
  hull: BufferGeometry;
  /** Null when there are none to turn. */
  panels: BufferGeometry | null;
}

export type Triple = readonly [number, number, number];

export const WHITE: Triple = [0.92, 0.92, 0.95];
export const SILVER: Triple = [0.62, 0.66, 0.72];
export const GOLD: Triple = [0.95, 0.7, 0.28];
const COPPER: Triple = [0.98, 0.5, 0.16];
const BLUE: Triple = [0.2, 0.36, 0.95];

/** Gives a shape one colour, and moves it to its place. */
export function paint(source: BufferGeometry, color: Triple, at: Triple): BufferGeometry {
  // Some shapes share corners between faces and others do not, but merging needs one kind.
  const geometry = source.index ? source.toNonIndexed() : source;
  const count = geometry.getAttribute('position').count;
  const colors = Array.from({ length: count }, () => color).flat();
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry.translate(...at);
}

export const box = (size: Triple, at: Triple, color: Triple) =>
  paint(new BoxGeometry(...size), color, at);

/** A cylinder along one of the axes. */
export function tube(
  axis: 'x' | 'y' | 'z',
  length: number,
  width: number,
  at: Triple,
  color: Triple,
) {
  const geometry = new CylinderGeometry(width / 2, width / 2, length, 20);
  if (axis === 'x') geometry.rotateZ(Math.PI / 2);
  if (axis === 'z') geometry.rotateX(Math.PI / 2);
  return paint(geometry, color, at);
}

export const both = (part: (side: 1 | -1) => BufferGeometry[]) => [...part(1), ...part(-1)];

function build(hull: BufferGeometry[], panels: BufferGeometry[] = []): SpacecraftGeometry {
  return {
    hull: mergeGeometries(hull),
    panels: panels.length > 0 ? mergeGeometries(panels) : null,
  };
}

/** The long truss lies across the direction of flight, the modules along it. */
function iss(): SpacecraftGeometry {
  const hull = [
    box([4, 94, 4], [0, 0, 0], SILVER),
    // From front to back: Harmony, Destiny, Unity, Zarya, Zvezda, and a Progress ship.
    tube('x', 7.2, 4.4, [16, 0, -5], WHITE),
    tube('x', 8.5, 4.3, [7.6, 0, -5], WHITE),
    tube('x', 5.5, 4.4, [-0.4, 0, -5], SILVER),
    tube('x', 12.6, 4.1, [-11, 0, -5], WHITE),
    tube('x', 13, 4.1, [-24.5, 0, -5], WHITE),
    tube('x', 7.2, 2.7, [-35, 0, -5], GOLD),
    // Kibo to the left, Columbus to the right, Nauka below, a Dragon in front.
    tube('y', 11.2, 4.4, [16, 8.5, -5], WHITE),
    tube('y', 6.9, 4.4, [16, -6, -5], SILVER),
    tube('z', 13, 4.2, [-24, 0, -13], WHITE),
    tube('x', 6, 3.8, [23, 0, -5], WHITE),
    ...both((side) => [
      box([22, 10.4, 0.4], [-14, side * 14, -1.5], WHITE),
      box([3, 11, 0.4], [-27, side * 8, -5], BLUE),
    ]),
  ];
  // Eight wings, in pairs that reach out ahead of the truss and behind it.
  const panels = both((side) =>
    [33, 48].flatMap((y) =>
      both((end) => [
        box([33, 5.4, 0.4], [end * 19, side * (y - 3.1), 0], COPPER),
        box([33, 5.4, 0.4], [end * 19, side * (y + 3.1), 0], COPPER),
      ]),
    ),
  );
  return build(hull, panels);
}

/** Tianhe along the flight, Wentian and Mengtian to the sides with the big wings at their ends. */
function tiangong(): SpacecraftGeometry {
  const hull = [
    tube('x', 11, 4.2, [-3, 0, 0], WHITE),
    tube('x', 6, 2.8, [5.2, 0, 0], WHITE),
    box([3.4, 3.4, 3.4], [9.5, 0, 0], SILVER),
    tube('x', 10.6, 3.4, [-14.5, 0, 0], SILVER),
    tube('x', 9, 2.8, [15.5, 0, 0], GOLD),
    ...both((side) => [
      tube('y', 14, 4.2, [9.5, side * 9, 0], WHITE),
      box([1.2, 7, 1.2], [9.5, side * 19, 0], SILVER),
    ]),
  ];
  const panels = both((side) =>
    both((end) => [box([25, 4.6, 0.3], [end * 14.5, side * 20, 0], COPPER)]),
  ).map((wing) => wing.translate(9.5, 0, 0));
  return build(hull, [...panels, ...both((side) => [box([3, 9, 0.2], [3, side * 7, 0], BLUE)])]);
}

function hubble(): SpacecraftGeometry {
  const hull = [
    tube('x', 7.5, 3.1, [2.8, 0, 0], SILVER),
    tube('x', 5, 4.2, [-3.6, 0, 0], WHITE),
    tube('x', 0.4, 2.7, [6.6, 0, 0], [0.05, 0.05, 0.07]),
    box([0.3, 3.1, 0.3], [0, 0, 2], GOLD),
  ];
  return build(
    hull,
    both((side) => [box([7.1, 2.6, 0.15], [0, side * 3.6, 0], BLUE)]),
  );
}

/** A dish antenna that opens towards -z, where the Earth is. */
export function antenna(diameter: number, at: Triple, color: Triple): BufferGeometry {
  const radius = diameter / 2;
  const depth = diameter * 0.18;
  const profile: Vector2[] = [];
  // Along the inside to the rim, and back along the outside.
  for (let i = 0; i <= 12; i++) {
    profile.push(new Vector2((radius * i) / 12, depth * (i / 12) ** 2 + 0.02 * diameter));
  }
  for (let i = 12; i >= 0; i--) profile.push(new Vector2((radius * i) / 12, depth * (i / 12) ** 2));
  return paint(new LatheGeometry(profile, 28).rotateX(-Math.PI / 2), color, at);
}

/** James Webb looks along x, with the Sun on the +z side of its five-layered sunshield. */
function webb(): SpacecraftGeometry {
  const layer = (index: number) => {
    const size = 1 - index * 0.025;
    const half = [
      ...[new Vector2(10.6, 0), new Vector2(6.5, 6.2)],
      ...[new Vector2(-5.5, 7.08), new Vector2(-10.6, 2.2)],
    ];
    const mirrored = half.slice(1).map(({ x, y }) => new Vector2(x, -y));
    const shape = new Shape([...half, ...mirrored.reverse()].map((v) => v.multiplyScalar(size)));
    const sheet = new ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false });
    return paint(sheet, index === 0 ? [0.84, 0.76, 0.82] : SILVER, [0, 0, -index * 0.28]);
  };
  // 18 hexagons of 1.32 m from edge to edge, in two rings around an empty middle.
  const mirrors: BufferGeometry[] = [];
  const mirrorCenter = -4.9;
  for (let q = -2; q <= 2; q++) {
    for (let r = -2; r <= 2; r++) {
      if (Math.abs(q + r) > 2 || (q === 0 && r === 0)) continue;
      const hexagon = new CylinderGeometry(0.74, 0.74, 0.1, 6).rotateZ(Math.PI / 2);
      const at: Triple = [0, 1.34 * (q + r / 2), mirrorCenter + 1.34 * Math.sqrt(0.75) * r];
      mirrors.push(paint(hexagon, [1, 0.74, 0.2], at));
    }
  }
  const strut = (y: number, z: number) => {
    const length = Math.hypot(7.1, y, z);
    const bar = new BoxGeometry(length, 0.12, 0.12);
    bar.rotateZ(Math.atan2(-y, Math.hypot(7.1, z))).rotateY(Math.atan2(z, 7.1));
    return paint(bar, SILVER, [3.55, y / 2, mirrorCenter + z / 2]);
  };
  return build([
    ...[0, 1, 2, 3, 4].map(layer),
    ...mirrors,
    box([1.6, 3, 3], [-0.9, 0, mirrorCenter], [0.2, 0.21, 0.25]),
    ...[strut(3, 1.8), strut(-3, 1.8), strut(0, -3.2)],
    paint(new CylinderGeometry(0.37, 0.37, 0.1, 16).rotateZ(Math.PI / 2), GOLD, [
      ...([7.1, 0, mirrorCenter] as const),
    ]),
    box([2.6, 2.6, 1.3], [0, 0, 0.9], GOLD),
    box([5.8, 2.3, 0.08], [-4.2, 0, 1.6], BLUE),
  ]);
}

/** The dish faces the Earth, with the long arm of the magnetometer and the power source aside. */
function voyager(): SpacecraftGeometry {
  return build([
    antenna(3.66, [0, 0, -0.9], WHITE),
    paint(new CylinderGeometry(0.89, 0.89, 0.47, 10).rotateX(Math.PI / 2), SILVER, [0, 0, 0]),
    tube('z', 0.55, 0.7, [0, 0, -0.5], GOLD),
    // 13 metres of magnetometer boom, so thin in reality that it would not show.
    box([12, 0.09, 0.09], [6.5, 0, 0.1], GOLD),
    tube('y', 1.6, 0.42, [0, -2.9, 0.2], [0.35, 0.35, 0.4]),
    box([0.1, 1.3, 0.1], [0, -1.5, 0.1], SILVER),
    box([0.1, 2, 0.1], [0, 1.8, 0.1], SILVER),
    box([0.5, 0.6, 0.6], [0, 3, 0.2], WHITE),
    tube('z', 0.6, 0.3, [0.35, 3, 0.35], [0.2, 0.2, 0.24]),
    box([0.05, 7, 0.05], [-1.6, -3.6, 0.5], COPPER),
    box([7, 0.05, 0.05], [-4, -1.2, 0.5], COPPER),
  ]);
}

/** Parker hides behind its heat shield, which always faces the Sun (+x). */
function parker(): SpacecraftGeometry {
  const cone = new CylinderGeometry(0.95, 0.42, 0.7, 16, 1, true).rotateZ(-Math.PI / 2);
  return build([
    tube('x', 0.12, 2.3, [1.3, 0, 0], WHITE),
    paint(cone, SILVER, [0.88, 0, 0]),
    paint(new CylinderGeometry(0.5, 0.5, 1.5, 6).rotateZ(Math.PI / 2), GOLD, [-0.2, 0, 0]),
    box([0.9, 0.06, 0.06], [-1.4, 0, 0], SILVER),
    ...both((side) => [box([1.1, 0.65, 0.04], [-0.35, side * 0.78, 0], BLUE)]),
    ...both((side) => [box([0.05, 1.7, 0.05], [1.1, side * 1.9, side * 0.6], COPPER)]),
  ]);
}

/** Generic shapes, sized to the satellite's largest dimension `s`. */
function generic(model: SpacecraftModel, s: number): SpacecraftGeometry {
  switch (model) {
    case 'telescope':
      return build(
        [
          tube('x', s * 0.62, s * 0.17, [s * 0.05, 0, 0], SILVER),
          box([s * 0.18, s * 0.24, s * 0.24], [-s * 0.24, 0, 0], GOLD),
          tube('x', s * 0.02, s * 0.14, [s * 0.365, 0, 0], [0.05, 0.05, 0.07]),
        ],
        both((side) => [
          box([s * 0.15, s * 0.34, s * 0.01], [-s * 0.24, side * s * 0.33, 0], BLUE),
        ]),
      );
    case 'dish':
      return build([
        antenna(s * 0.78, [0, 0, -s * 0.22], WHITE),
        box([s * 0.8, s * 0.7, s * 0.25], [0, 0, 0], GOLD),
        tube('x', s * 0.42, s * 0.16, [s * 0.6, 0, 0], [0.35, 0.35, 0.4]),
      ]);
    case 'one-wing':
      return build(
        [
          box([s * 0.42, s * 0.2, s * 0.2], [0, -s * 0.2, 0], GOLD),
          tube('z', s * 0.1, s * 0.12, [s * 0.1, -s * 0.2, -s * 0.13], WHITE),
          box([s * 0.02, s * 0.2, s * 0.02], [0, 0, 0], SILVER),
        ],
        [box([s * 0.22, s * 0.42, s * 0.01], [0, s * 0.29, 0], BLUE)],
      );
    case 'drum':
      return build([
        tube('y', s * 0.75, s, [0, 0, 0], BLUE),
        tube('y', s * 0.3, s * 0.4, [0, s * 0.45, 0], WHITE),
      ]);
    case 'sphere':
      return build([paint(new SphereGeometry(s / 2, 24, 16), GOLD, [0, 0, 0])]);
    default:
      return build(
        [
          box([s * 0.15, s * 0.15, s * 0.18], [0, 0, 0], GOLD),
          tube('z', s * 0.03, s * 0.12, [0, 0, -s * 0.11], WHITE),
        ],
        both((side) => [box([s * 0.13, s * 0.36, s * 0.01], [0, side * s * 0.31, 0], BLUE)]),
      );
  }
}

export function createSpacecraft({ spacecraft, radius }: BodyDefinition): SpacecraftGeometry {
  switch (spacecraft?.model) {
    case 'iss':
      return iss();
    case 'tiangong':
      return tiangong();
    case 'hubble':
      return hubble();
    case 'webb':
      return webb();
    case 'voyager':
      return voyager();
    case 'parker':
      return parker();
    default:
      return generic(spacecraft?.model ?? 'two-wings', radius.mean * 2000);
  }
}
