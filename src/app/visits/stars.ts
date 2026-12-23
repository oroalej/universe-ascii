import type { CameraPose } from '@/app/CameraRig.ts';
import { CLOSE, LIFE_POSES, shotDistance } from '@/app/life.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { SPEEDS, speedIndex } from '@/app/speeds.ts';
import { CLOSE_UP_RATE, INNER_RATE, visit, type Visit } from '@/app/visits/visit.ts';
import { DAYS_PER_JULIAN_YEAR, SECONDS_PER_DAY } from '@/core/constants.ts';
import type { StarPlace } from '@/core/stars/catalogue.ts';
import type { Pass } from '@/core/stars/drift.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import type { StarLife } from '@/core/stars/starLife.ts';
import { sunLife } from '@/core/stars/sunLife.ts';
import { useSettings } from '@/state/settings.ts';

/** Real seconds for one orbit of a typical planet of another star, or of two stars. */
const ORBIT_SECONDS = 12;
/** The map holds stars up to 52 light-years away. This shows the closest 25 or so around the Sun. */
const STAR_MAP = { yaw: -1.9, pitch: 0.5, distance: 42 * LIGHT_YEAR_KM };
/** Years before a close pass at which to start watching, and how many go by in a second. */
const PASS_LEAD_YEARS = 7000;
const PASS_RATE = 1000;
const PASS_DISTANCE = 18 * LIGHT_YEAR_KM;

/** The stars around the Sun, from outside. */
export function showStarMap(simulation: Simulation, distance = STAR_MAP.distance): void {
  const pose = { ...STAR_MAP, distance: simulation.fitOverview(distance) };
  visit(simulation, { place: {}, fly: (navigator) => navigator.flyTo('sun', pose) });
}

/** Watches a star go past the Sun on the map. */
export function watchPass(simulation: Simulation, { years }: Pass): void {
  const { drift, clock } = simulation;
  drift.set(years - clock.tdb / DAYS_PER_JULIAN_YEAR - PASS_LEAD_YEARS);
  drift.setRate(PASS_RATE);
  drift.playing = true;
  showStarMap(simulation, PASS_DISTANCE);
}

/** Flies to another star, or to one of its planets. */
export function visitStar(
  simulation: Simulation,
  place: StarPlace,
  pose?: Partial<CameraPose>,
  instant?: boolean,
): void {
  visit(simulation, {
    clock: place.planet ? { atMost: CLOSE_UP_RATE } : orbitClock(place),
    place: { star: place.id },
    fly: (navigator) => navigator.flyToStar(place, pose, instant),
  });
}

/** A speed at which the planets of a star, or two stars, can be seen to go around. */
function orbitClock({ star: { planets, double } }: StarPlace): Visit['clock'] {
  const periods =
    planets?.map(({ period }) => period) ??
    (double ? [double.orbit.period * DAYS_PER_JULIAN_YEAR] : []);
  if (periods.length === 0) return {};
  // The middle one of all the periods, by how many times longer each is than the last.
  const days = Math.exp(
    periods.reduce((sum, period) => sum + Math.log(period), 0) / periods.length,
  );
  return { rate: SPEEDS[speedIndex((days * SECONDS_PER_DAY) / ORBIT_SECONDS)].rate };
}

/** The story of a star's life, from an age in years on. */
export function visitLife(
  simulation: Simulation,
  story: StarLife = sunLife,
  age = story.opening,
): void {
  const { life, rig } = simulation;
  const { life: open } = useSettings.getState();
  const pose = LIFE_POSES[story.id];
  if (open && life.story !== story) rig.rotate(pose.yaw - rig.yaw, pose.pitch - rig.pitch);
  life.story = story;
  // Just past the start, so that the stage is the right one.
  life.seek(story.secondsAt(age) + 1e-3);
  life.playing = true;
  life.setRate(1);
  if (open) return simulation.notify();
  life.shot = Math.max(CLOSE, shotDistance(life.story, life.seconds));
  life.active = true;
  const distance = simulation.fitDistance(life.shot);
  visit(simulation, {
    clock: { atMost: INNER_RATE },
    place: { life: true },
    fly: (navigator) => navigator.flyTo('sun', { ...pose, distance }),
  });
}
