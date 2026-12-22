import { DEG } from '@/core/constants.ts';

/**
 * A sketch of the Milky Way as points, in galactic axes centred on the galactic centre, kpc.
 *
 * The arms follow the fits of Reid et al. 2019 (ApJ 885, 131, table 2) to stars with measured
 * distances. Dust hides the far side, so the arms are continued there with a typical pitch, and
 * drawn fainter. The bar follows Wegg, Gerhard & Portail 2015 (MNRAS 450, 4050).
 */
export interface MilkyWayPoints {
  /** x, y, z per point. */
  positions: Float32Array;
  /** Red, green, blue per point, already scaled by brightness. */
  colors: Float32Array;
}

interface Arm {
  /** Range of measured azimuths: 0 towards the Sun, growing with the rotation, degrees. */
  from: number;
  to: number;
  kink: number;
  /** Distance from the centre at the kink, kpc. */
  radius: number;
  /** Pitch angles before and after the kink, degrees. */
  pitch: readonly [number, number];
  width: number;
  /** Whether the arm goes on beyond the measured part. The Local Arm is only a spur. */
  continues: boolean;
}

const ARMS: readonly Arm[] = [
  // 3-kpc
  { from: 15, to: 18, kink: 15, radius: 3.52, pitch: [-4.2, -4.2], width: 0.18, continues: false },
  // Norma, which becomes the Outer Arm
  { from: 5, to: 54, kink: 18, radius: 4.46, pitch: [-1, 19.5], width: 0.14, continues: true },
  // Scutum-Centaurus
  { from: 0, to: 104, kink: 23, radius: 4.91, pitch: [14.1, 12.1], width: 0.23, continues: true },
  // Sagittarius-Carina
  { from: 2, to: 97, kink: 24, radius: 6.04, pitch: [17.1, 1], width: 0.27, continues: true },
  // Local
  { from: -8, to: 34, kink: 9, radius: 8.26, pitch: [11.4, 11.4], width: 0.31, continues: false },
  // Perseus
  { from: -23, to: 115, kink: 40, radius: 8.87, pitch: [10.3, 8.7], width: 0.35, continues: true },
  // Outer
  { from: -16, to: 71, kink: 18, radius: 12.24, pitch: [3, 9.4], width: 0.65, continues: false },
];

const TYPICAL_PITCH = Math.tan(10 * DEG);
const ARM_EDGE_KPC = { inner: 3.3, outer: 13.5 };
const BAR = { angle: 30 * DEG, halfLength: 5, width: 0.55, height: 0.35 };
/** Exponential scale length of the disc, kpc (Bland-Hawthorn & Gerhard 2016, ARA&A 54, 529). */
const DISC_SCALE = 2.6;
const DISC_EDGE = 16;

const COUNT = { armPerKpc: 260, disc: 9000, bar: 6000 };

/** Distance of an arm from the centre at an azimuth in degrees. */
export function armRadius(arm: Arm, azimuth: number): number {
  const measured = Math.min(arm.to, Math.max(arm.from, azimuth));
  const pitch = Math.tan(arm.pitch[measured <= arm.kink ? 0 : 1] * DEG);
  const radius = arm.radius * Math.exp(-(measured - arm.kink) * DEG * pitch);
  return radius * Math.exp(-(azimuth - measured) * DEG * TYPICAL_PITCH);
}

/** Small seeded generator (mulberry32), so the Galaxy looks the same on every visit. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Color = readonly [number, number, number];
const YOUNG: Color = [0.5, 0.72, 1];
const WARM: Color = [0.95, 0.86, 0.74];
const NEBULA: Color = [1, 0.36, 0.5];
const DISC: Color = [0.95, 0.8, 0.62];
const OLD: Color = [1, 0.72, 0.38];

export function createMilkyWay(): MilkyWayPoints {
  const random = createRandom(8178);
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const positions: number[] = [];
  const colors: number[] = [];
  const add = (x: number, y: number, z: number, color: Color, light: number) => {
    positions.push(x, y, z);
    colors.push(color[0] * light, color[1] * light, color[2] * light);
  };

  for (const arm of ARMS) {
    const { inner, outer } = ARM_EDGE_KPC;
    const reach = (ratio: number) => Math.max(0, Math.log(ratio)) / TYPICAL_PITCH / DEG;
    // Radius falls as azimuth grows, so the outer end lies at the smaller azimuths.
    const from = arm.continues ? arm.from - reach(outer / armRadius(arm, arm.from)) : arm.from;
    const to = arm.continues ? arm.to + reach(armRadius(arm, arm.to) / inner) : arm.to;
    const stepDegrees = 1;
    for (let azimuth = from; azimuth < to; azimuth += stepDegrees) {
      const middle = armRadius(arm, azimuth);
      const count = Math.round(COUNT.armPerKpc * middle * stepDegrees * DEG + random() - 0.5);
      const measured = azimuth >= arm.from && azimuth <= arm.to;
      for (let i = 0; i < count; i++) {
        const angle = (azimuth + random() * stepDegrees) * DEG;
        const radius = middle + normal() * (measured ? arm.width : 0.4);
        const nebula = random() < 0.09;
        // The arms thin out with distance from the centre, like the disc they belong to.
        const light =
          (measured ? 0.55 : 0.32) * (0.3 + random()) * Math.min(1, Math.exp((8 - middle) / 5));
        add(
          -radius * Math.cos(angle),
          radius * Math.sin(angle),
          normal() * 0.06,
          nebula ? NEBULA : random() < 0.4 ? WARM : YOUNG,
          nebula ? light * 1.3 : light,
        );
      }
    }
  }

  for (let i = 0; i < COUNT.disc; i++) {
    const radius = -DISC_SCALE * Math.log((1 - random()) * (1 - random()));
    if (radius > DISC_EDGE) continue;
    const angle = random() * 2 * Math.PI;
    const light = 0.2 * (0.4 + random());
    add(radius * Math.cos(angle), radius * Math.sin(angle), normal() * 0.25, DISC, light);
  }

  const cos = Math.cos(BAR.angle);
  const sin = Math.sin(BAR.angle);
  for (let i = 0; i < COUNT.bar; i++) {
    // Half of the stars form the round bulge, half the long bar.
    const round = i % 2 === 0;
    const along = round ? normal() * 0.8 : (random() * 2 - 1) * BAR.halfLength * random() ** 0.3;
    const across = normal() * (round ? 0.75 : BAR.width);
    // The near end of the bar points to positive galactic longitudes.
    add(
      -along * cos + across * sin,
      along * sin + across * cos,
      normal() * (round ? 0.6 : BAR.height),
      OLD,
      0.3 * (0.4 + random()),
    );
  }

  return { positions: new Float32Array(positions), colors: new Float32Array(colors) };
}
