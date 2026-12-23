import type { CameraPose } from '@/app/CameraRig.ts';
import { earthVelocity, type UpcomingShower } from '@/app/meteors.ts';
import type { Moment } from '@/app/moments.ts';
import { passingAxes } from '@/app/orbits.ts';
import { OVERVIEW } from '@/app/poses.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { SPEEDS, speedIndex } from '@/app/speeds.ts';
import { visitPlumes, visitTails, visitWeather } from '@/app/visits/bodies.ts';
import { visitMerger } from '@/app/visits/cosmos.ts';
import { visitApophis } from '@/app/visits/apophis.ts';
import { visitCollision } from '@/app/visits/collisions.ts';
import { visitKilonova } from '@/app/visits/kilonova.ts';
import { visitBelts, visitEruptions } from '@/app/visits/solarSystem.ts';
import { SATELLITE_RATE, visit } from '@/app/visits/visit.ts';
import { visitVisitors } from '@/app/visits/visitors.ts';
import { weatherById } from '@/app/weather.ts';
import { bodyById } from '@/core/bodies/index.ts';
import type { Flyby } from '@/core/bodies/stories/flybys.ts';
import { collisionStories } from '@/core/collisions/index.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { direction, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { add, cross, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { arrivalVelocity } from '@/core/physics/meteors.ts';
import { visitById } from '@/core/visitors/index.ts';

/** All of the Earth, km. */
const SHOWER_DISTANCE = 19_000;
const ECLIPSE_DISTANCE = 20_000;
/** Slow enough to follow the shadow, which takes hours to cross the Earth. */
const ECLIPSE_RATE = 600;
/** Time on the clock before the full shadow arrives, and before the middle of a partial eclipse. */
const ECLIPSE_LEAD_DAYS = 20 / 1440;
const PARTIAL_LEAD_DAYS = 60 / 1440;

/** The angles of a camera that stands in a direction from what it looks at, on ecliptic axes. */
const anglesOf = ([x, y, z]: Readonly<Vec3>): Pick<CameraPose, 'yaw' | 'pitch'> => ({
  yaw: Math.atan2(y, x),
  pitch: Math.atan2(z, Math.hypot(x, y)),
});

/** Around the middle of a solar eclipse, seen from where nearly all of its path is in view. */
export function visitEclipse(simulation: Simulation, tdb: number): void {
  const { clock, eclipses } = simulation;
  const pose = (): Partial<CameraPose> => {
    const eclipse = eclipses.at(clock.tdb);
    const shadow = eclipse && eclipses.shadow(eclipse.greatest);
    if (!eclipse || !shadow) return {};
    const start = eclipses.pathOf(eclipse)?.start ?? eclipse.greatest - PARTIAL_LEAD_DAYS;
    // The camera needs a moment to get there.
    clock.set(start - ECLIPSE_LEAD_DAYS);
    // The Sun sees all of the path. Lean towards its middle, which may be close to the edge.
    const toward = normalize([0, 0, 0], eclipse.place);
    add(toward, toward, normalize([0, 0, 0], shadow.sun));
    apply(toward, bodyAxes(bodyById('earth')!, eclipse.greatest), toward);
    return { ...anglesOf(toward), distance: simulation.fitDistance(ECLIPSE_DISTANCE) };
  };
  visit(simulation, {
    clock: { date: tdb, rate: ECLIPSE_RATE, playing: true },
    place: { focusId: 'earth', look: 'eclipse' },
    fly: (navigator) => navigator.flyTo('earth', pose),
  });
}

/** Around the peak of a meteor shower, on the night side but within sight of where it comes from. */
export function visitShower(simulation: Simulation, { shower, tdb }: UpcomingShower): void {
  const pose = (): Partial<CameraPose> => {
    const moving = earthVelocity(simulation);
    if (!moving) return {};
    const flight = normalize([0, 0, 0], arrivalVelocity(shower, shower.peak, moving));
    const sun = simulation.snapshot.get('sun')!;
    const earth = simulation.snapshot.get('earth')!;
    const night = apply([0, 0, 0], ICRF_TO_ECLIPTIC, sub([0, 0, 0], earth.position, sun.position));
    normalize(night, night);
    // Straight from where the meteors come from they would be dots, so look from the side.
    const aside = normalize([0, 0, 0], cross([0, 0, 0], flight, night));
    const from = night.map((value, i) => value - 0.25 * flight[i] + 0.95 * aside[i]) as Vec3;
    return { ...anglesOf(from), distance: simulation.fitDistance(SHOWER_DISTANCE) };
  };
  visit(simulation, {
    clock: { date: tdb, rate: SATELLITE_RATE, playing: true },
    needs: 'skyLights',
    place: { focusId: 'earth', look: 'shower' },
    fly: (navigator) => navigator.flyTo('earth', pose),
  });
}

const FLYBY = {
  /** How far away the probe still is at the start, in closest distances. */
  start: 5,
  /** Roughly how fast the probes went by, km/s: from 14 at Pluto to 37 at Jupiter. */
  speed: 20,
  /** Seconds from there to the closest moment, or a little more at one of the offered speeds. */
  seconds: 14,
  /** The camera looks past the probe, so that the planet shows above it. */
  pose: { yaw: 0.1, pitch: 0.2 },
  /** From the probe, in its radii: far enough to leave room for the planet. */
  distance: 11,
};

/** Rides along with a probe that passes a planet or moon, and keeps that in the background. */
export function visitFlyby(simulation: Simulation, { probe, body, tdb, km }: Flyby): void {
  const approach = (km * FLYBY.start) / FLYBY.speed;
  const { rate } = SPEEDS[speedIndex(approach / FLYBY.seconds)];
  const lead = Math.max(approach, rate * FLYBY.seconds);
  const { pose, distance } = FLYBY;
  const axes = passingAxes(simulation, probe, body);
  visit(simulation, {
    clock: { date: tdb - lead / SECONDS_PER_DAY, rate, playing: true },
    place: { focusId: probe },
    fly: (navigator) => navigator.flyToAnchor({ body: probe, axes, pose, distance }),
  });
}

/** Sets the clock at once; the camera follows as soon as positions for the new date are loaded. */
export function visitMoment(simulation: Simulation, moment: Moment): void {
  if (moment.merger) return visitMerger(simulation, 'holes');
  if (moment.apophis) return visitApophis(simulation, 'ring');
  if (moment.kilonova) return visitKilonova(simulation, 'crash', 0);
  if (moment.collision) {
    const { id, stage } = moment.collision;
    return visitCollision(simulation, id, collisionStories[id].startOf(stage));
  }
  if (moment.eclipse) return visitEclipse(simulation, moment.tdb);
  if (moment.visitor) {
    const found = visitById(moment.visitor).stages.findIndex(({ id }) => id === 'found');
    return visitVisitors(simulation, moment.visitor, visitById(moment.visitor).stageStarts[found]);
  }
  simulation.clock.set(moment.tdb);
  if (moment.eruptions) return visitEruptions(simulation);
  if (moment.tails) return visitTails(simulation, moment.tails);
  const storm = moment.weather && weatherById(moment.weather);
  if (storm) return visitWeather(simulation, storm);
  if (moment.plumes) return visitPlumes(simulation, moment.plumes);
  if (moment.belts) return visitBelts(simulation, moment.belts, { rate: moment.rate });
  visit(simulation, {
    clock: { rate: moment.rate, playing: true },
    place: { focusId: moment.focus, motion: moment.motion ?? null },
    fly: (navigator) => navigator.flyTo(moment.focus, () => momentPose(simulation, moment)),
  });
}

function momentPose(simulation: Simulation, moment: Moment): Partial<CameraPose> {
  const { views } = simulation;
  const focus = views.get(moment.focus);
  const from = moment.seenFrom ? views.get(moment.seenFrom) : undefined;
  const pose: Partial<CameraPose> =
    moment.focus === 'sun' ? { yaw: OVERVIEW.yaw, pitch: OVERVIEW.pitch } : {};
  if (moment.yaw !== undefined) pose.yaw = moment.yaw;
  if (moment.pitch !== undefined) pose.pitch = moment.pitch;
  if (moment.distance) pose.distance = simulation.fitDistance(moment.distance);
  if (focus && moment.above && focus.body.rotation) {
    const above = direction(moment.above.lon, moment.above.lat);
    Object.assign(pose, anglesOf(apply(above, bodyAxes(focus.body, moment.tdb), above)));
  } else if (focus && from) {
    Object.assign(pose, anglesOf(sub([0, 0, 0], from.position, focus.position)));
  }
  return pose;
}
