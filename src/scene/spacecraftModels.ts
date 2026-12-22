import { BoxGeometry, type BufferGeometry, CylinderGeometry, SphereGeometry } from 'three';
import { Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BodyDefinition, SpacecraftModel } from '@/core/bodies/types.ts';

/**
 * Models built from boxes, cylinders and spheres, in metres. Axes: x forward, y left, z up, away
 * from the ground. Solar panels lie flat in the x-y plane and turn around y to face the Sun.
 */
export interface SpacecraftGeometry {
  hull: BufferGeometry;
  /** Null when there are none to turn. */
  panels: BufferGeometry | null;
}

type Triple = readonly [number, number, number];

const WHITE: Triple = [0.92, 0.92, 0.95];
const SILVER: Triple = [0.62, 0.66, 0.72];
const GOLD: Triple = [0.95, 0.7, 0.28];
const COPPER: Triple = [0.98, 0.5, 0.16];
const BLUE: Triple = [0.2, 0.36, 0.95];

function paint(geometry: BufferGeometry, color: Triple, at: Triple): BufferGeometry {
  const count = geometry.getAttribute('position').count;
  const colors = Array.from({ length: count }, () => color).flat();
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry.translate(...at);
}

const box = (size: Triple, at: Triple, color: Triple) => paint(new BoxGeometry(...size), color, at);

/** A cylinder along one of the axes. */
function tube(axis: 'x' | 'y' | 'z', length: number, width: number, at: Triple, color: Triple) {
  const geometry = new CylinderGeometry(width / 2, width / 2, length, 20);
  if (axis === 'x') geometry.rotateZ(Math.PI / 2);
  if (axis === 'z') geometry.rotateX(Math.PI / 2);
  return paint(geometry, color, at);
}

const both = (part: (side: 1 | -1) => BufferGeometry[]) => [...part(1), ...part(-1)];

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
    default:
      return generic(spacecraft?.model ?? 'two-wings', radius.mean * 2000);
  }
}
