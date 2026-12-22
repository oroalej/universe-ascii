import data from '@/core/galaxy/globularClusters.json';
import { DEG } from '@/core/constants.ts';
import { direction, GALACTIC_TO_ICRF } from '@/core/math/frames.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { addScaled, scale, type Vec3 } from '@/core/math/vec3.ts';
import { G, KMS, SUN_GALACTIC_RADIUS_KPC } from '@/core/physics/galacticOrbit.ts';
import { motionFrames } from '@/core/physics/solarMotion.ts';

/** Km/s for one milliarcsecond per year at one kpc. */
const SPEED_PER_MOTION = 4.740470463;

export interface GlobularCluster {
  name: string;
  /** Kpc on galactic axes around the centre of the Galaxy, today. */
  position: Vec3;
  /** Km/s on the same axes. */
  velocity: Vec3;
}

/**
 * Old star clusters that surround the Galaxy: H. Baumgardt's database, after Vasiliev & Baumgardt
 * 2021, MNRAS 505, 5978 and Baumgardt & Vasiliev 2021, MNRAS 505, 5957. Right ascension and
 * declination [degrees], distance [kpc], speed away from us [km/s], and motion across the sky to the
 * east and the north [milliarcseconds per year], mostly measured by Gaia.
 */
export const globularClusters: readonly GlobularCluster[] = data.map((row) => {
  const [name, ...numbers] = row as [string, ...number[]];
  const [ra, dec, distance, away, east, north] = numbers;
  const toward = direction(ra, dec);
  const [a, d] = [ra * DEG, dec * DEG];
  const speed = scale([0, 0, 0], toward, away);
  const across = distance * SPEED_PER_MOTION;
  addScaled(speed, speed, [-Math.sin(a), Math.cos(a), 0], east * across);
  const up: Vec3 = [-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)];
  addScaled(speed, speed, up, north * across);
  const position = applyTranspose([0, 0, 0], GALACTIC_TO_ICRF, scale([0, 0, 0], toward, distance));
  position[0] -= SUN_GALACTIC_RADIUS_KPC;
  const sun = motionFrames.find((frame) => frame.id === 'galaxy')!.galacticVelocity;
  const velocity = addScaled([0, 0, 0], sun, applyTranspose([0, 0, 0], GALACTIC_TO_ICRF, speed), 1);
  return { name, position, velocity };
});

/**
 * Gravity far above and below the disc too, where the model of the Sun's path does not reach:
 * Irrgang et al. 2013, A&A 549, A137, model I, which the database uses for its orbits. Masses in
 * solar masses, lengths in kpc. It has no bar and no arms.
 */
const UNIT_MASS = 2.325e7;
const BULGE = { mass: 409 * UNIT_MASS, size: 0.23 };
const DISK = { mass: 2856 * UNIT_MASS, length: 4.22, height: 0.292 };
const HALO = { mass: 1018 * UNIT_MASS, size: 2.562, edge: 200 };

/** Pull at a place, divided by how far it is: (km/s)^2 per kpc^2, across and along the axis. */
export function clusterPull(x: number, y: number, z: number): [flat: number, up: number] {
  const flat2 = x * x + y * y;
  const r2 = flat2 + z * z;
  const r = Math.sqrt(r2);
  const inside = Math.min(r, HALO.edge);
  const halo = (HALO.mass * (inside / HALO.size) ** 2) / (1 + inside / HALO.size) / (r2 * r);
  const bulge = BULGE.mass / (r2 + BULGE.size ** 2) ** 1.5;
  const layer = Math.sqrt(z * z + DISK.height ** 2);
  const disk = DISK.mass / (flat2 + (DISK.length + layer) ** 2) ** 1.5;
  const round = bulge + halo;
  return [G * (round + disk), G * (round + (disk * (DISK.length + layer)) / layer)];
}

/** Millions of years per step. The quickest cluster needs six for one swing. */
const STEP = 0.1;

/** Follows clusters along their orbits. */
export class ClusterOrbits {
  /** Steps from today, negative in the past. */
  private steps = 0;
  private readonly places: Float64Array;
  private readonly speeds: Float64Array;

  constructor(private readonly clusters = globularClusters) {
    this.places = new Float64Array(clusters.length * 3);
    this.speeds = new Float64Array(clusters.length * 3);
    this.restart();
  }

  private restart(): void {
    this.steps = 0;
    this.clusters.forEach(({ position, velocity }, i) => {
      this.places.set(position, i * 3);
      this.speeds.set(velocity, i * 3);
    });
  }

  /** Writes x, y, z of every cluster, kpc, at a time in millions of years from today. */
  moveTo(myr: number, out: Float32Array, offset = 0): void {
    const wanted = Math.trunc(myr / STEP);
    if (Math.abs(wanted) < Math.abs(wanted - this.steps)) this.restart();
    const direction = Math.sign(wanted - this.steps);
    while (this.steps !== wanted) {
      this.step(direction * STEP * KMS);
      this.steps += direction;
    }
    const rest = (myr - wanted * STEP) * KMS;
    const { places, speeds } = this;
    for (let i = 0; i < places.length; i++) out[offset + i] = places[i] + speeds[i] * rest;
  }

  /** Leapfrog, which keeps orbits closed over many laps and can run backwards. */
  private step(h: number): void {
    const { places, speeds } = this;
    for (let i = 0; i < places.length; i += 3) {
      const x = places[i] + (speeds[i] * h) / 2;
      const y = places[i + 1] + (speeds[i + 1] * h) / 2;
      const z = places[i + 2] + (speeds[i + 2] * h) / 2;
      const [flat, up] = clusterPull(x, y, z);
      speeds[i] -= flat * x * h;
      speeds[i + 1] -= flat * y * h;
      speeds[i + 2] -= up * z * h;
      places[i] = x + (speeds[i] * h) / 2;
      places[i + 1] = y + (speeds[i + 1] * h) / 2;
      places[i + 2] = z + (speeds[i + 2] * h) / 2;
    }
  }
}
