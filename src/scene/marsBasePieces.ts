import {
  type BufferAttribute,
  type BufferGeometry,
  CatmullRomCurve3,
  Matrix3,
  Matrix4,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { LoosePart } from '@/scene/missionModels.ts';
import { siteToGround, type Spot } from '@/core/missions/marsBase.ts';
import type { Triple } from '@/scene/parts/craft.ts';

/**
 * Hundreds of things that arrive, drive, grow and walk around a base, drawn with a few draw calls: many pieces share one
 * mesh, and only those that moved since the last frame are put into it again. Axes: x up, y to the east, z to the
 * north, in m, and seconds count from the landing of the first ship.
 */

/** Puts a piece where it is at some time. False: it is not there yet, or not any more. */
export type Move = (place: Matrix4, seconds: number) => boolean;

export interface Piece {
  /** On its own axes: x up, and z ahead. */
  parts: BufferGeometry[];
  move: Move;
  /** For something that is built bit by bit: how much of it is there, from 0 to 1. */
  share?: (seconds: number) => number;
  /** Where a corner of it is until all of it is there. `pane` is the middle of the triangle that it belongs to. */
  grow?: (corner: Vector3, share: number, pane: Vector3) => void;
}

/** What is not there yet lies in a single point below the ground, so that nothing of it is drawn. */
const HIDDEN = new Matrix4().makeScale(0, 0, 0).setPosition(-9, 0, 0);

/** While nothing is drawn, what has to go to the graphics card would pile up. */
const MOST_RANGES = 500;

type Range = readonly [start: number, count: number];

function renew(attribute: BufferAttribute, moved: readonly Range[]): void {
  if (attribute.updateRanges.length > MOST_RANGES) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, attribute.array.length);
  } else for (const [start, count] of moved) attribute.addUpdateRange(start, count);
  attribute.needsUpdate = true;
}

/** Nobody sees it if something moves by less than this, m. */
const LEAST = 0.012;
/** How far a corner can have moved at most, if none is further away from the middle than `reach`, m. */
function movedBy({ elements: a }: Matrix4, { elements: b }: Matrix4, reach: number): number {
  let turned = 0;
  for (let i = 0; i < 11; i++) turned = Math.max(turned, Math.abs(a[i] - b[i]));
  const far = Math.abs(a[12] - b[12]) + Math.abs(a[13] - b[13]) + Math.abs(a[14] - b[14]);
  return far + 2 * turned * reach;
}

/** @param casts whether they throw shadows on the ground */
export function together(pieces: readonly Piece[], casts = true): LoosePart {
  const single = pieces.map(({ parts }) => mergeGeometries(parts));
  const geometry = mergeGeometries(single);
  const position = geometry.getAttribute('position') as BufferAttribute;
  const normal = geometry.getAttribute('normal') as BufferAttribute;
  const [places, normals] = [position.array as Float32Array, normal.array as Float32Array];
  const corners = Float32Array.from(places);
  const ways = Float32Array.from(normals);
  const grows = pieces.some(({ grow }) => grow);
  const grown = grows ? new Float32Array(places.length) : corners;
  /** The middle of each triangle. */
  const panes = new Float32Array(grows ? places.length / 3 : 0);
  panes.forEach((_, i) => {
    const k = 3 * i - 2 * (i % 3);
    panes[i] = (corners[k] + corners[k + 3] + corners[k + 6]) / 3;
  });
  let next = 0;
  const states = pieces.map((piece, i) => {
    const count = single[i].getAttribute('position').count;
    const start = next;
    next += count;
    const size = single[i];
    size.computeBoundingSphere();
    const { center, radius } = size.boundingSphere!;
    return {
      ...{ piece, start, count, shown: new Matrix4().makeScale(NaN, 0, 0), share: NaN },
      reach: center.length() + radius,
    };
  });
  const place = new Matrix4();
  const turn = new Matrix3();
  const corner = new Vector3();
  const pane = new Vector3();
  let last = NaN;
  let there = false;

  /** Goes through thousands of corners in every frame, so it works on plain numbers. */
  const turnCorners = (from: Float32Array, to: Float32Array, start: number, end: number): void => {
    const e = place.elements;
    const [xx, xy, xz, yx, yy, yz] = [e[0], e[1], e[2], e[4], e[5], e[6]];
    const [zx, zy, zz, atX, atY, atZ] = [e[8], e[9], e[10], e[12], e[13], e[14]];
    for (let i = start; i < end; i += 3) {
      const x = from[i];
      const y = from[i + 1];
      const z = from[i + 2];
      to[i] = xx * x + yx * y + zx * z + atX;
      to[i + 1] = xy * x + yy * y + zy * z + atY;
      to[i + 2] = xz * x + yz * y + zz * z + atZ;
    }
  };
  const turnWays = (from: Float32Array, to: Float32Array, start: number, end: number): void => {
    const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = turn.getNormalMatrix(place).elements;
    for (let i = start; i < end; i += 3) {
      const x = from[i];
      const y = from[i + 1];
      const z = from[i + 2];
      to[i] = xx * x + yx * y + zx * z;
      to[i + 1] = xy * x + yy * y + zy * z;
      to[i + 2] = xz * x + yz * y + zz * z;
    }
  };
  /** Where the corners of something are that is not all there yet. */
  const growing = (grow: NonNullable<Piece['grow']>, share: number, start: number, end: number) => {
    for (let i = start; i < end; i += 9) {
      pane.fromArray(panes, i / 3);
      for (let k = i; k < i + 9; k += 3) {
        grow(corner.fromArray(corners, k), share, pane);
        corner.toArray(grown, k);
      }
    }
    return grown;
  };

  return {
    geometry,
    casts,
    move: (_, seconds) => {
      if (seconds === last) return there;
      last = seconds;
      there = false;
      const moved: Range[] = [];
      const turnedToo: Range[] = [];
      for (const state of states) {
        const { piece, shown } = state;
        const share = piece.share?.(seconds) ?? 1;
        const visible = share > 0 && piece.move(place, seconds);
        if (!visible) place.copy(HIDDEN);
        there ||= visible;
        if (share === state.share && movedBy(shown, place, state.reach) < LEAST) continue;
        const range = [3 * state.start, 3 * state.count] as const;
        const [start, end] = [range[0], range[0] + range[1]];
        const grow = share < 1 ? piece.grow : undefined;
        const own = grow ? growing(grow, share, start, end) : corners;
        turnCorners(own, places, start, end);
        moved.push(range);
        if (!place.equals(shown)) {
          turnWays(ways, normals, start, end);
          turnedToo.push(range);
        }
        shown.copy(place);
        state.share = share;
      }
      if (moved.length > 0) renew(position, moved);
      if (turnedToo.length > 0) renew(normal, turnedToo);
      return there;
    },
  };
}

/** From 0 to 1 between two times, without a jolt at either end. */
export function ease(seconds: number, from: number, to: number): number {
  const s = Math.min(1, Math.max(0, (seconds - from) / (to - from)));
  return s * s * (3 - 2 * s);
}

/** From 0 to 1 between two times: it speeds up, goes on at the same pace, and slows down. */
export function cruise(seconds: number, from: number, to: number, speedsUp = 0.14): number {
  const t = Math.min(1, Math.max(0, (seconds - from) / (to - from)));
  const pace = 1 / (1 - speedsUp);
  if (t < speedsUp) return (pace * t * t) / (2 * speedsUp);
  if (t > 1 - speedsUp) return 1 - (pace * (1 - t) ** 2) / (2 * speedsUp);
  return pace * (t - speedsUp / 2);
}

const [upward, side, forward, spot] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

/** Stands something on the ground, which looks in some direction: radians from north over east. */
export function stand(
  place: Matrix4,
  [y, z]: readonly [number, number],
  heading: number,
  high = 0,
) {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  upward.set(1, 0, 0);
  side.set(0, cos, -sin);
  forward.set(0, sin, cos);
  return place.makeBasis(upward, side, forward).setPosition(spot.set(high, y, z));
}

/** The way from one spot to another as headings count: radians from north over east. */
export function headingTo(from: Spot, to: Spot): number {
  const [y, z] = siteToGround(from);
  const [y2, z2] = siteToGround(to);
  return Math.atan2(y2 - y, z2 - z);
}
/** To the right as seen from the south-west, which is south-east. */
export const RIGHTWARD = headingTo([0, 0], [1, 0]);

/** Something that stands at a spot of the base from some time on. */
export const standing =
  (at: Spot, heading: number, from = -Infinity, high = 0): Move =>
  (place, seconds) => {
    if (seconds < from) return false;
    stand(place, siteToGround(at), heading, high);
    return true;
  };

/** Between two times something goes through these spots, and before and after that it stands. */
export interface Leg {
  from: number;
  to: number;
  through: readonly Spot[];
  /** Backwards, as something that backs up. */
  back?: boolean;
}

/** Where something is on its way: on the ground, which way it looks, and how many m it has gone in all. */
export interface Going {
  at: [number, number];
  heading: number;
  gone: number;
  /** How fast it goes now, m/s. */
  pace: number;
}

const SAMPLES = 48;
/** So many m of a leg pass until something has turned to where the leg goes. */
const TURNS_IN = 5;

export const turned = (from: number, to: number, share: number): number =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * share;

/** The way along some legs. It never jumps: a leg begins where the last one ended, which must be the same spot. */
export function route(legs: readonly Leg[]): (seconds: number) => Going {
  const ways = legs.map(({ through, back }) => {
    const curve = new CatmullRomCurve3(
      through.map((at) => new Vector3(0, ...siteToGround(at))),
      false,
      'centripetal',
    );
    curve.arcLengthDivisions = 400;
    const points = Array.from({ length: SAMPLES + 1 }, (_, i) => curve.getPointAt(i / SAMPLES));
    const headings = Array.from({ length: SAMPLES + 1 }, (_, i) => {
      const { y, z } = curve.getTangentAt(i / SAMPLES);
      return Math.atan2(y, z) + (back ? Math.PI : 0);
    });
    return { points, headings, long: curve.getLength() };
  });
  const starts = ways.map((_, i) => ways.slice(0, i).reduce((sum, { long }) => sum + long, 0));
  const going: Going = { at: [0, 0], heading: 0, gone: 0, pace: 0 };
  return (seconds) => {
    const later = legs.findIndex(({ from }) => from > seconds);
    const i = Math.max(0, (later === -1 ? legs.length : later) - 1);
    const { from, to } = legs[i];
    const { points, headings, long } = ways[i];
    const s = cruise(seconds, from, to);
    const k = Math.min(SAMPLES - 1, Math.floor(s * SAMPLES));
    const rest = s * SAMPLES - k;
    going.at[0] = points[k].y + (points[k + 1].y - points[k].y) * rest;
    going.at[1] = points[k].z + (points[k + 1].z - points[k].z) * rest;
    const heading = turned(headings[k], headings[k + 1], rest);
    // It turns away from where it looked at the end of the last leg.
    going.heading =
      i > 0
        ? turned(ways[i - 1].headings[SAMPLES], heading, Math.min(1, (s * long) / TURNS_IN))
        : heading;
    going.gone = starts[i] + s * long;
    const t = (seconds - from) / (to - from);
    going.pace =
      t <= 0 || t >= 1 ? 0 : (long / (to - from)) * Math.min(1, t / 0.14, (1 - t) / 0.14);
    return going;
  };
}

/** Follows a route from some time on. */
export const following =
  (way: (seconds: number) => Going, from: number, high = 0): Move =>
  (place, seconds) => {
    if (seconds < from) return false;
    const { at, heading } = way(seconds);
    stand(place, at, heading, high);
    return true;
  };

const part = new Matrix4();

/** Something on something else that moves: `turn` puts it there, on the axes of the other. */
export const riding =
  (carrier: Move, turn: (place: Matrix4, seconds: number) => void): Move =>
  (place, seconds) => {
    if (!carrier(place, seconds)) return false;
    turn(part.identity(), seconds);
    place.multiply(part);
    return true;
  };

/** It is unrolled or laid along its own z, beginning at 0. */
export const rolledOut =
  (long: number) =>
  (corner: Vector3, share: number): void => {
    corner.z = Math.min(corner.z, share * long);
  };

/** What is higher than this is pushed up out of the rest. */
export const telescoped =
  (low: number) =>
  (corner: Vector3, share: number): void => {
    if (corner.x > low) corner.x = low + (corner.x - low) * share;
  };

/** It is piled up, or blown up. */
export const piledUp = (corner: Vector3, share: number): void => {
  corner.x *= share;
};

/**
 * A ball or a dome is put together pane by pane from below: what is still missing is hidden at the upper rim, and each
 * pane is folded up from there.
 * @param middle the height of the middle of the ball
 */
export const paneByPane =
  (radius: number, middle: number, [low, high]: readonly [number, number]) =>
  (corner: Vector3, share: number, pane: Vector3): void => {
    const folds = 0.14 * (high - low);
    const top = low + (high + folds - low) * share;
    const there = Math.min(1, (top - pane.x) / folds);
    if (there >= 1) return;
    const rim = Math.max(low, top - folds);
    const wide = Math.sqrt(Math.max(0, radius ** 2 - (rim - middle) ** 2));
    const across = Math.hypot(pane.y, pane.z) || 1;
    const s = Math.max(0, there);
    corner.x = rim + (corner.x - rim) * s;
    corner.y = (pane.y * wide) / across + (corner.y - (pane.y * wide) / across) * s;
    corner.z = (pane.z * wide) / across + (corner.z - (pane.z * wide) / across) * s;
  };

/** Always the same number from 0 to 1 for a number. */
export const chance = (seed: number): number => {
  const value = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Fine red dust, a little brighter than the ground, which settles on everything. */
export const DUST: Triple = [0.42, 0.195, 0.1];

/** Dust gathers at the foot of things: up to this height, and so much of it at the ground. */
export function dusty(parts: BufferGeometry[], high: number, much = 0.7): BufferGeometry[] {
  for (const geometry of parts) {
    const at = geometry.getAttribute('position');
    const color = geometry.getAttribute('color');
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      const near = Math.max(0, 1 - Math.max(0, x) / high);
      const share = much * near * (0.75 + 0.25 * Math.sin(3.1 * y + 1.7 * z));
      color.setXYZ(
        i,
        color.getX(i) + (DUST[0] - color.getX(i)) * share,
        color.getY(i) + (DUST[1] - color.getY(i)) * share,
        color.getZ(i) + (DUST[2] - color.getZ(i)) * share,
      );
    }
  }
  return parts;
}
