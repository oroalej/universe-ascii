import { type BufferGeometry, Euler, type Mesh, Quaternion, Vector3 } from 'three';
import type { Fire, LoosePart, MissionModel } from '@/scene/missionModels.ts';
import { AMBER, cassiniParts, FOIL } from '@/scene/probeModels.ts';
import { box, build, crumpled, SILVER, type Triple } from '@/scene/parts/craft.ts';

/**
 * Cassini as it burned up in the air of Saturn, which nobody saw. The heights are from the model of its thermal engineer
 * Brett Pugh, told by B. Lieberman in "Cassini's Last Moments, in Gory Detail", Air & Space, 2017: the blankets go
 * first, the dish and the long arm at 1,100 km, what else is on the outside from 800 km, the frame at 700 km, the tanks
 * burst at 600 to 700 km, and nothing is left at 350 km. That it tipped over from the last signal on is from JPL,
 * "Reconstructing Cassini's Plunge into Saturn", 2017. How each part turns, drifts and glows is made up, and so is when
 * the power sources come off.
 *
 * x points against the flight, so that whatever is slowed down more moves along it. Times are seconds after the last
 * signal, and the app has the height at each of them from the path.
 */

/** How it was turned at first, while its dish still pointed at the Earth. */
const AT_FIRST = new Quaternion().setFromEuler(new Euler(2.381, 0.975, 1.013));
/** Nothing is left of it from here on. */
const GONE = 285;
const GLOW: Triple = [1, 0.46, 0.2];

interface Course {
  /** When it comes off, and when the last of it has burned. */
  off: number;
  gone: number;
  /** How fast it is slowed down compared to the middle of the craft, m/s², and how it drifts to the side, m/s. */
  slows: number;
  aside: readonly [y: number, z: number];
  /** Its own tumble: an axis, and turns per second. */
  about: Triple;
  spin: number;
}

/** The whole craft begins to turn over, and does so faster and faster. */
const AXIS = new Vector3(0.25, 0.86, -0.45).normalize();
const turned = (seconds: number): number => 0.0004 * seconds ** 2;
const step = new Quaternion();
const whole = (seconds: number, out: Quaternion): Quaternion =>
  out.copy(AT_FIRST).premultiply(step.setFromAxisAngle(AXIS, turned(seconds)));

const spin = new Quaternion();
const middle = new Vector3();

/** A part, which is on the craft at first and then on its own. */
function part(
  parts: BufferGeometry[],
  { off, gone, slows, aside, about, spin: rate }: Course,
  glow?: Pick<Fire, 'width' | 'length' | 'light'> & { from?: number; grows?: number },
): LoosePart {
  const geometry = build(parts).hull;
  geometry.computeBoundingBox();
  const at = geometry.boundingBox!.getCenter(new Vector3());
  geometry.translate(-at.x, -at.y, -at.z);
  const axis = new Vector3(...about).normalize();
  return {
    geometry,
    move: (mesh: Mesh, seconds: number): boolean => {
      const free = Math.max(0, seconds - off);
      whole(Math.min(seconds, off), mesh.quaternion);
      mesh.position.copy(middle.copy(at).applyQuaternion(mesh.quaternion));
      mesh.quaternion.premultiply(spin.setFromAxisAngle(axis, rate * 2 * Math.PI * free));
      mesh.position.x += 0.5 * slows * free ** 2;
      mesh.position.y += aside[0] * free;
      mesh.position.z += aside[1] * free;
      // It melts from the outside, at last faster than at first.
      const left = 1 - Math.min(1, free / (gone - off)) ** 2;
      mesh.scale.setScalar(Math.max(0.02, left));
      return seconds < gone;
    },
    glow: glow && {
      ...{
        at: -0.3 * glow.width,
        color: GLOW,
        spread: 0.7,
        nose: 0.1,
        ragged: 1,
        from: off,
        grows: 14,
      },
      ...{ ...glow, length: -glow.length },
    },
  };
}

/** Shreds of foil and small pieces that come off all the way down. */
const shreds = (): LoosePart[] =>
  Array.from({ length: 16 }, (_, k) => {
    const a = 2.4 * k;
    const off = 108 + 8.2 * k;
    const [y, z] = [Math.cos(a), Math.sin(a)];
    const size = 0.25 + 0.3 * ((k * 0.37) % 1);
    return part(
      [crumpled(box([size, 0.7 * size, 0.05], [1.2 - (k % 4), y, z], k % 3 ? FOIL : AMBER), 0.12)],
      {
        ...{ off, gone: off + 26 + (k % 5) * 5, slows: 0.16 + 0.05 * (k % 4) },
        ...{ aside: [0.16 * y, 0.16 * z], about: [y, z, 0.4], spin: 0.03 + 0.01 * (k % 3) },
      },
      { width: 0.9, length: 7, light: 0.5, grows: 5 },
    );
  });

/** The dish and the arm come off at 1,100 km, the outside at 800 km, the frame at 700 km, and the tanks burst at 640 km. */
const AT = { arm: 128, dish: 132, outside: 185, frame: 204, tanks: 218 };

export const breakingUp = (): MissionModel => {
  const { dish, bus, tanks, power, instruments, arm, antennas } = cassiniParts;
  const middleParts = bus();
  const ribs = middleParts.splice(0, 12);
  const ring = middleParts.splice(0, 13);
  const sources = power();
  const each = sources.length / 3;
  const thirds = [0, 1, 2].map((k) => sources.slice(k * each, (k + 1) * each));
  const small = tanks();
  const [casing, ...base] = small.splice(0, 6);
  const balls = small.splice(0, 2);
  return {
    // All of it is in the parts.
    geometry: build([box([0.05, 0.05, 0.05], [0, 0, 0], SILVER)]),
    origin: 0,
    loose: [
      part(
        arm(),
        {
          ...{ off: AT.arm, gone: 198, slows: 0.09, aside: [-0.25, -0.2] },
          ...{ about: [0, 0.6, 0.8], spin: 0.017 },
        },
        { width: 2, length: 16, light: 0.35 },
      ),
      part(
        dish(),
        {
          ...{ off: AT.dish, gone: 218, slows: 0.075, aside: [0.16, -0.2] },
          ...{ about: [0.3, 1, 0], spin: 0.013 },
        },
        { width: 4.6, length: 26, light: 0.8 },
      ),
      part(antennas(), {
        ...{ off: AT.outside - 8, gone: 214, slows: 0.3, aside: [0.2, 0.5] },
        ...{ about: [0.2, 1, 0.3], spin: 0.02 },
      }),
      part(
        instruments(),
        {
          ...{ off: AT.outside, gone: 247, slows: 0.06, aside: [0.2, 0.34] },
          ...{ about: [1, 0.3, 0.6], spin: 0.02 },
        },
        { width: 2.4, length: 20, light: 0.9 },
      ),
      part(
        ribs,
        {
          ...{ off: AT.frame - 6, gone: 232, slows: 0.12, aside: [0.1, -0.3] },
          ...{ about: [0.4, 0.1, 1], spin: 0.03 },
        },
        { width: 1.6, length: 14, light: 0.8 },
      ),
      part(
        ring,
        {
          ...{ off: AT.frame, gone: 262, slows: 0.045, aside: [-0.3, 0.1] },
          ...{ about: [0.8, 1, 0], spin: 0.018 },
        },
        { width: 2.9, length: 24, light: 1 },
      ),
      part(
        middleParts,
        {
          ...{ off: AT.frame + 3, gone: 270, slows: 0.03, aside: [0.24, -0.1] },
          ...{ about: [0, 1, 0.5], spin: 0.016 },
        },
        { width: 2.8, length: 26, light: 1 },
      ),
      ...thirds.map((one, k) =>
        part(
          one,
          {
            ...{ off: AT.frame + 2 * k, gone: 274 + 3 * k, slows: 0.02 + 0.008 * k },
            ...{ aside: [0.32 * Math.cos(2.1 * k + 1), 0.32 * Math.sin(2.1 * k + 1)] },
            ...{ about: [1, 0.2 * k, 0.5], spin: 0.025 },
          },
          { width: 1.3, length: 16, light: 1 },
        ),
      ),
      // The rest of the fuel burns at once.
      part(
        [box([0.05, 0.05, 0.05], [-1.6, 0, 0], SILVER)],
        { off: AT.tanks, gone: 246, slows: 0.02, aside: [0, 0], about: [1, 0, 0], spin: 0 },
        { width: 9, length: 44, light: 1.7, grows: 3 },
      ),
      part(
        [casing],
        {
          ...{ off: AT.tanks, gone: 276, slows: 0.03, aside: [0.3, 0.42] },
          ...{ about: [0.2, 0.4, 1], spin: 0.03 },
        },
        { width: 2.6, length: 24, light: 1 },
      ),
      ...balls.map((ball, k) =>
        part(
          [ball],
          {
            ...{ off: AT.tanks, gone: 268, slows: 0.015, aside: k ? [-0.5, 0.36] : [0.52, -0.4] },
            ...{ about: [1, k, 0], spin: 0.04 },
          },
          { width: 1, length: 12, light: 1 },
        ),
      ),
      part(
        small,
        {
          ...{ off: AT.tanks, gone: 252, slows: 0.06, aside: [-0.3, -0.36] },
          ...{ about: [1, 0.3, 0], spin: 0.03 },
        },
        { width: 1.8, length: 16, light: 0.8 },
      ),
      // What is heaviest is slowed down least. Its glow is that of the whole craft at first.
      part(
        base,
        {
          ...{ off: AT.tanks, gone: GONE, slows: 0, aside: [0, 0] },
          ...{ about: [0.3, 0.8, -0.5], spin: 0.03 },
        },
        { width: 5.2, length: 40, light: 1.5, from: 112, grows: 70 },
      ),
      ...shreds(),
    ],
  };
};
