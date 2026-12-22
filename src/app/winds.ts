import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, type Mat3 } from '@/core/math/mat3.ts';
import { cross, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { HELIOSPHERE_NOSE } from '@/core/physics/heliosphere.ts';
import { windwardOf } from '@/core/physics/magnetosphere.ts';

/** How strongly each part of the solar wind is drawn from where the camera is, 0 to 1. */
export interface WindView {
  /** The wind between the planets, close to the Sun. */
  inner: number;
  /** The wind on its way to the edge. */
  outer: number;
  /** The edges of the heliosphere, and the gas between the stars that flows around them. */
  heliosphere: number;
  /** The Earth's magnetic shield. */
  shield: number;
}

const HIDDEN: WindView = { inner: 0, outer: 0, heliosphere: 0, shield: 0 };
/** Distances over which each part appears and vanishes again. */
const INNER = { appears: [0.1 * AU_KM, 0.4 * AU_KM], vanishes: [20 * AU_KM, 40 * AU_KM] };
const OUTER = { appears: [25 * AU_KM, 60 * AU_KM], vanishes: [1500 * AU_KM, 3000 * AU_KM] };
const HELIOSPHERE = { appears: [110 * AU_KM, 200 * AU_KM], vanishes: OUTER.vanishes };
const SHIELD = { appears: [90_000, 220_000], vanishes: [1.2e6, 2.8e6] };

const ramp = (value: number, [from, to]: readonly number[]): number =>
  Math.min(1, Math.max(0, Math.log(value / from) / Math.log(to / from)));
const window = (value: number, { appears, vanishes }: typeof INNER): number =>
  ramp(value, appears) * (1 - ramp(value, vanishes));

export function windView(simulation: Simulation, shown: boolean): WindView {
  const sun = simulation.views.get('sun');
  const earth = simulation.views.get('earth');
  if (!shown || !sun?.available || !earth?.available) return HIDDEN;
  return {
    // Next to a planet the grains would drift through the picture without any sense of scale.
    inner: window(simulation.rig.distance, INNER) * (1 - ramp(sun.cameraDistance, INNER.vanishes)),
    outer: window(sun.cameraDistance, OUTER),
    heliosphere: window(sun.cameraDistance, HELIOSPHERE),
    shield: window(earth.cameraDistance, SHIELD),
  };
}

/** Columns on ecliptic axes, the first towards where a wind comes from. */
export function windAxes(windward: Readonly<Vec3>): Mat3 {
  const y = normalize([0, 0, 0], cross([0, 0, 0], [0, 0, 1], windward));
  const z = cross([0, 0, 0], windward, y);
  return [windward[0], y[0], z[0], windward[1], y[1], z[1], windward[2], y[2], z[2]];
}

export const HELIOSPHERE_AXES: Readonly<Mat3> = windAxes(HELIOSPHERE_NOSE);

/** The same for the solar wind as it meets the Earth. */
export function solarWindAxes(simulation: Simulation): Mat3 | null {
  const sun = simulation.snapshot.get('sun');
  const earth = simulation.snapshot.get('earth');
  if (!sun || !earth) return null;
  const fromSun = sub([0, 0, 0], earth.position, sun.position);
  normalize(fromSun, fromSun);
  const windward = windwardOf(fromSun, sub([0, 0, 0], earth.velocity, sun.velocity));
  return windAxes(apply(windward, ICRF_TO_ECLIPTIC, windward));
}
