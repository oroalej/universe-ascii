import type { Simulation } from '@/app/Simulation.ts';
import { AU_KM } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, type Mat3 } from '@/core/math/mat3.ts';
import { normalize, sub } from '@/core/math/vec3.ts';
import { EARTH_RADIUS_KM, MAGNETOPAUSE_NOSE, windwardOf } from '@/core/physics/magnetosphere.ts';
import { barePlanets, magnetospheres } from '@/core/physics/planetFields.ts';
import { windAtEarth } from '@/core/physics/solarWind.ts';
import { windAxes } from '@/core/physics/windFlow.ts';

/** How strongly each part of the solar wind is drawn from where the camera is, 0 to 1. */
export interface WindView {
  /** False when it is switched off. */
  shown: boolean;
  /** The wind between the planets, close to the Sun. */
  inner: number;
  /** The wind on its way to the edge. */
  outer: number;
  /** The edges of the heliosphere, and the gas between the stars that flows around them. */
  heliosphere: number;
  /** The wind around the Earth's magnetic shield. */
  shield: number;
}

const HIDDEN: WindView = { shown: false, inner: 0, outer: 0, heliosphere: 0, shield: 0 };
/** Distances over which each part appears and vanishes again. */
const INNER = { appears: [0.1 * AU_KM, 0.4 * AU_KM], vanishes: [20 * AU_KM, 40 * AU_KM] };
const OUTER = { appears: [25 * AU_KM, 60 * AU_KM], vanishes: [1500 * AU_KM, 3000 * AU_KM] };
const HELIOSPHERE = { appears: [110 * AU_KM, 200 * AU_KM], vanishes: OUTER.vanishes };
/** What the solar wind meets at every planet. Venus and Mars only have a shock. */
export const shields = { ...magnetospheres, ...barePlanets };
export type ShieldedPlanet = keyof typeof shields;

/** Distances from the Earth; for other planets they grow with the size of the shield. */
const EARTH_SHIELD_KM = MAGNETOPAUSE_NOSE * EARTH_RADIUS_KM;
const SHIELD = { appears: [220_000, 450_000], vanishes: [1.2e6, 2.8e6] };

export const ramp = (value: number, [from, to]: readonly number[]): number =>
  Math.min(1, Math.max(0, Math.log(value / from) / Math.log(to / from)));
const window = (value: number, { appears, vanishes }: typeof INNER): number =>
  ramp(value, appears) * (1 - ramp(value, vanishes));

/**
 * For things that fill the inner solar system. Next to a planet they would only drift through the
 * picture without any sense of scale.
 */
export function innerView({ rig, views }: Simulation): number {
  const sun = views.get('sun');
  if (!sun?.available) return 0;
  return window(rig.distance, INNER) * (1 - ramp(sun.cameraDistance, INNER.vanishes));
}

export function windView(simulation: Simulation, shown: boolean): WindView {
  const sun = simulation.views.get('sun');
  if (!shown || !sun?.available) return HIDDEN;
  return {
    shown: true,
    inner: innerView(simulation),
    outer: window(sun.cameraDistance, OUTER),
    heliosphere: window(sun.cameraDistance, HELIOSPHERE),
    shield: shieldStrength(simulation, 'earth'),
  };
}

/** The same for the edge of a planet's magnetism and the shock in front of it. */
export function shieldStrength(simulation: Simulation, id: ShieldedPlanet): number {
  const view = simulation.views.get(id);
  if (!view?.available) return 0;
  const sizes = shields[id];
  const size = ('nose' in sizes ? sizes.nose : sizes.shock) * view.body.radius.equatorial;
  const scaled = (view.cameraDistance * EARTH_SHIELD_KM) / size;
  return view.presence * window(scaled, SHIELD);
}

/**
 * Axes of the solar wind as it meets a planet, on ecliptic axes. Which way it swings from hour to hour
 * is only known at the Earth.
 */
export function solarWindAxes(simulation: Simulation, id = 'earth'): Mat3 | null {
  const sun = simulation.snapshot.get('sun');
  const planet = simulation.snapshot.get(id);
  if (!sun || !planet) return null;
  const fromSun = sub([0, 0, 0], planet.position, sun.position);
  normalize(fromSun, fromSun);
  const velocity = sub([0, 0, 0], planet.velocity, sun.velocity);
  const swing = id === 'earth' ? windAtEarth(simulation.snapshot.tdb) : undefined;
  const windward = windwardOf(fromSun, velocity, swing);
  return windAxes(apply(windward, ICRF_TO_ECLIPTIC, windward));
}
