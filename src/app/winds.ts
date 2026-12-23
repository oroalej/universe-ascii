import type { Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, TAU } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, type Mat3 } from '@/core/math/mat3.ts';
import { dot, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { EARTH_RADIUS_KM, MAGNETOPAUSE_NOSE, windwardOf } from '@/core/physics/magnetosphere.ts';
import { isMagnetic, magneticAxis } from '@/core/physics/planetFields.ts';
import {
  type PlanetShield,
  type ShieldedPlanet,
  shieldOf,
  usualShields,
} from '@/core/physics/planetShields.ts';
import { windAtEarth, windAtPlanet, type WindPlace } from '@/core/physics/solarWind.ts';
import { windAxes } from '@/core/physics/windFlow.ts';
import { isUncluttered, useSettings } from '@/state/settings.ts';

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
  /** The wind around the shield of a planet, and which one that is. */
  shield: number;
  near: ShieldedPlanet | null;
}

const HIDDEN: WindView = {
  ...{ shown: false, inner: 0, outer: 0, heliosphere: 0, shield: 0, near: null },
};
/** Distances over which each part appears and vanishes again. */
const INNER = { appears: [0.1 * AU_KM, 0.4 * AU_KM], vanishes: [20 * AU_KM, 40 * AU_KM] };
const OUTER = { appears: [25 * AU_KM, 60 * AU_KM], vanishes: [1500 * AU_KM, 3000 * AU_KM] };
const HELIOSPHERE = { appears: [110 * AU_KM, 200 * AU_KM], vanishes: OUTER.vanishes };
/** What the solar wind meets at every planet. Venus and Mars only have a shock. */
export const shieldedPlanets = Object.keys(usualShields) as ShieldedPlanet[];
export const isShielded = (id: string): id is ShieldedPlanet => id in usualShields;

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
  // Two planets are never close enough together to see the shields of both.
  const strengths = shieldedPlanets.map((id) => shieldStrength(simulation, id));
  const shield = Math.max(...strengths);
  return {
    shown: true,
    inner: innerView(simulation),
    outer: window(sun.cameraDistance, OUTER),
    heliosphere: window(sun.cameraDistance, HELIOSPHERE),
    shield,
    near: shield > 0 ? shieldedPlanets[strengths.indexOf(shield)] : null,
  };
}

/** How much larger the shield of a planet is than the Earth's, in km. */
export function shieldScale(id: ShieldedPlanet): number {
  const { edge, shock } = usualShields[id];
  return ((edge?.nose ?? shock) * bodyById(id)!.radius.equatorial) / EARTH_SHIELD_KM;
}

/** The same for the edge of a planet's magnetism and the shock in front of it. */
export function shieldStrength(simulation: Simulation, id: ShieldedPlanet): number {
  const view = simulation.views.get(id);
  if (!view?.available || isUncluttered(useSettings.getState())) return 0;
  const scaled = view.cameraDistance / shieldScale(id);
  return view.presence * window(scaled, SHIELD);
}

/** Where a planet is in the wind, and the way there from the Sun on the axes of the ICRF. */
function placeOf({ snapshot }: Simulation, id: string): (WindPlace & { fromSun: Vec3 }) | null {
  const [sun, earth, planet] = ['sun', 'earth', id].map((body) => snapshot.get(body));
  if (!sun || !earth || !planet) return null;
  const longitude = (from: Readonly<Vec3>) => {
    const [x, y] = apply([0, 0, 0], ICRF_TO_ECLIPTIC, from);
    return Math.atan2(y, x);
  };
  const fromSun = sub([0, 0, 0], planet.position, sun.position);
  const ahead = longitude(fromSun) - longitude(sub([0, 0, 0], earth.position, sun.position));
  return {
    au: Math.hypot(...fromSun) / AU_KM,
    ahead: ahead - TAU * Math.round(ahead / TAU),
    fromSun: normalize(fromSun, fromSun),
  };
}

/** Unit vector towards where the wind comes from that meets a planet, on the axes of the ICRF. */
function windwardAt(simulation: Simulation, id: string): Vec3 | null {
  const { snapshot } = simulation;
  const place = placeOf(simulation, id);
  const sun = snapshot.get('sun');
  const planet = snapshot.get(id);
  if (!place || !sun || !planet) return null;
  const velocity = sub([0, 0, 0], planet.velocity, sun.velocity);
  const wind = id === 'earth' ? windAtEarth(snapshot.tdb) : windAtPlanet(snapshot.tdb, place);
  return windwardOf(place.fromSun, velocity, wind);
}

/** Axes of the solar wind as it meets a planet, on ecliptic axes. */
export function solarWindAxes(simulation: Simulation, id = 'earth'): Mat3 | null {
  const windward = windwardAt(simulation, id);
  return windward && windAxes(apply(windward, ICRF_TO_ECLIPTIC, windward));
}

/** The shield of a planet in the wind of the moment. */
export function shieldNow(simulation: Simulation, id: ShieldedPlanet): PlanetShield | null {
  const { tdb } = simulation.snapshot;
  const place = placeOf(simulation, id);
  const windward = windwardAt(simulation, id);
  const { rotation } = bodyById(id)!;
  if (!place || !windward) return null;
  const axis = isMagnetic(id) && rotation ? magneticAxis(id, rotation, tdb) : null;
  const attack = axis ? Math.acos(Math.min(1, Math.max(-1, dot(axis, windward)))) : TAU / 4;
  return shieldOf(id, tdb, { ...place, attack });
}
