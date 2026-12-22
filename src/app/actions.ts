import type { CameraPose } from '@/app/CameraRig.ts';
import { tailPose } from '@/app/comets.ts';
import { fieldExtent } from '@/app/magnetism.ts';
import { earthVelocity, type UpcomingShower } from '@/app/meteors.ts';
import type { Moment } from '@/app/moments.ts';
import { headingOf, nextCloud } from '@/app/eruptions.ts';
import { cosmosParts } from '@/app/cosmosParts.ts';
import { CLOSE, FARTHEST, LIFE_POSES, shotDistance } from '@/app/life.ts';
import { currentOrbit, passingAxes } from '@/app/orbits.ts';
import { MERGER_VIEWS, type MergerViewId } from '@/app/merger.ts';
import { type ActiveMoon, enceladusPose, ioPose, tritonPose } from '@/app/plumes.ts';
import { describePaths, moonReach, outerMoon } from '@/app/paths.ts';
import type { SharedView } from '@/app/shareLink.ts';
import {
  EVERYTHING_KM,
  OVERVIEW,
  prefersReducedMotion,
  type Simulation,
} from '@/app/Simulation.ts';
import type { SimulationClock } from '@/app/SimulationClock.ts';
import { SPEEDS, speedIndex } from '@/app/speeds.ts';
import { LINE_SUN, neighbour } from '@/app/sizes.ts';
import { shieldScale, solarWindAxes } from '@/app/winds.ts';
import { weatherById, type WeatherView } from '@/app/weather.ts';
import { bodyById, isSatellite } from '@/core/bodies/index.ts';
import type { Flyby } from '@/core/bodies/stories/flybys.ts';
import { AU_KM, DAYS_PER_JULIAN_YEAR, SECONDS_PER_DAY } from '@/core/constants.ts';
import { MPC_KM } from '@/core/cosmos/cosmology.ts';
import type { CosmicPlace } from '@/core/cosmos/places.ts';
import { landingById, type LandingSite, touchdownTdb } from '@/core/landings/index.ts';
import { VOYAGER_2 } from '@/core/plumes/triton.ts';
import { GRAVITATIONAL_RADIUS_KM } from '@/core/galaxy/sagittariusA.ts';
import { direction, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, identity, type Mat3 } from '@/core/math/mat3.ts';
import { add, cross, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import { cometActivity, type CometId, nearestPerihelion } from '@/core/physics/cometTails.ts';
import { HELIOSPHERE_AXES } from '@/core/physics/heliosphere.ts';
import { arrivalVelocity } from '@/core/physics/meteors.ts';
import type { ShieldedPlanet } from '@/core/physics/planetShields.ts';
import { motionFrames, type MotionFrameId } from '@/core/physics/solarMotion.ts';
import { sizeEntry, type SizeEntry } from '@/core/sizes/index.ts';
import { type StarPlace, starPlace } from '@/core/stars/catalogue.ts';
import type { Pass } from '@/core/stars/drift.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { lifeById } from '@/core/stars/lives.ts';
import type { StarLife } from '@/core/stars/starLife.ts';
import { sunLife } from '@/core/stars/sunLife.ts';
import { useSettings } from '@/state/settings.ts';

/** Fastest clock that still lets you watch a body turn; overview speeds make it a blur. */
const CLOSE_UP_RATE = 1800;
/** Slow enough for the Earth to pass below a satellite. */
const SATELLITE_RATE = 60;
const TOUCHDOWN_RATE = 60;
const OVERVIEW_DISTANCE = {
  inner: OVERVIEW.distance,
  outer: 88 * AU_KM,
  heliosphere: 520 * AU_KM,
};
/** High enough to see the waves on both sides of the shield. The distance is for the Earth's. */
const SHIELD_VIEW = { pitch: 0.95, distance: 700_000 };
/**
 * One or two seconds for every hour of the wind, and for the turns of the planets from Saturn on. The
 * shield of Jupiter needs hours to follow the wind.
 */
const SHIELD_RATES: Partial<Record<ShieldedPlanet, number>> = { earth: 1800, jupiter: 6 * 3600 };
const SHIELD_RATE = 3600;
/** The edge takes years to swell and shrink. */
const HELIOSPHERE_RATE = 180 * 86_400;
/** Fast enough to see a field turn with its planet, or the Sun. */
const FIELD_RATE = 3600;
const SOLAR_FIELD_RATE = 86_400;
/** The Sun, and room for a cloud on its first hours. */
const ERUPTION_VIEW = { pitch: 0.2, distance: 2.9e6 };
/** A flare then lasts for seconds, and a cloud crosses the picture in about ten. */
const ERUPTION_RATE = 600;
/** Time on the clock before the next eruption, for the camera to get there. */
const ERUPTION_LEAD_DAYS = 25 / 1440;
/** Fast enough to see the tails swing around, slow enough to see them wave. */
const TAIL_RATE = 86_400;
/** Days before and after its closest point to the Sun between which a comet is worth a visit. */
const TAIL_SEASON = { before: 25, after: 60 };
/**
 * Views of the plumes on a moon: how far away in its radii, and seconds on the clock per second. At
 * these speeds the grains fly as fast as they really do, and take ten seconds or so.
 */
const PLUME_VIEWS: Record<ActiveMoon, { radii: number; rate: number; pose: PlumePose }> = {
  io: { radii: 3.3, rate: 60, pose: ioPose },
  enceladus: { radii: 4.6, rate: 600, pose: enceladusPose },
  triton: { radii: 1.42, rate: 600, pose: tritonPose },
};
type PlumePose = (simulation: Simulation) => Partial<CameraPose>;
const SPIRAL_DISTANCE = 7 * AU_KM;
const PATH_DISTANCE = 11 * AU_KM;
/** Earth takes two seconds to go around the Sun, and Jupiter 24. */
const PATH_RATE = 180 * 86_400;
/** Any faster, and Mercury or the turning Sun becomes a blur. */
const INNER_RATE = 86_400;
/** All of the Earth, km. */
const SHOWER_DISTANCE = 19_000;
const ECLIPSE_DISTANCE = 20_000;
/** Slow enough to follow the shadow, which takes hours to cross the Earth. */
const ECLIPSE_RATE = 600;
/** Time on the clock before the full shadow arrives, and before the middle of a partial eclipse. */
const ECLIPSE_LEAD_DAYS = 20 / 1440;
const PARTIAL_LEAD_DAYS = 60 / 1440;
/** The Sun's loops around the centre of mass are up to three solar radii wide. */
const WOBBLE_DISTANCE = 7e6;
/** View of a planet's moons, in distances of the outermost large one. */
const MOON_PATH_VIEW = 4.8;
/**
 * Views of the Galaxy, with the direction from its centre on galactic axes: the Sun is at a yaw of
 * half a turn. Distances in km.
 */
const GALAXY_VIEWS = {
  above: { yaw: Math.PI + 0.35, pitch: 1.05, distance: 33 * KPC_KM },
  side: { yaw: Math.PI + 0.9, pitch: 0.035, distance: 27 * KPC_KM },
  stars: { yaw: Math.PI + 0.25, pitch: 0.2, distance: 5200 * AU_KM },
  hole: { yaw: Math.PI, pitch: 0, distance: 48 * GRAVITATIONAL_RADIUS_KM },
} satisfies Record<string, CameraPose>;
export type GalaxyViewId = keyof typeof GALAXY_VIEWS;
/** The shortest orbit there takes 12 years; the gas next to the black hole needs half an hour. */
const GALAXY_RATES: Partial<Record<GalaxyViewId, number>> = { stars: 365.25 * 86_400, hole: 600 };

/** Views from further and further out. The Milky Way is always in the middle. */
const COSMIC_VIEWS = {
  'local-group': { yaw: Math.PI + 1.2, pitch: 0.5, distance: 1.75 * MPC_KM },
  galaxies: { yaw: Math.PI + 0.6, pitch: 0.55, distance: 42 * MPC_KM },
  superclusters: { yaw: Math.PI + 0.9, pitch: 0.4, distance: 620 * MPC_KM },
  universe: { yaw: Math.PI + 0.9, pitch: 0.35, distance: 37_000 * MPC_KM },
} satisfies Record<string, CameraPose>;
export type CosmicViewId = keyof typeof COSMIC_VIEWS;
/** Most nebulae with a name are within this view around the Sun. */
const NEBULA_MAP = { yaw: -1.75, pitch: 0.75, distance: 3.4 * KPC_KM };

/** Shows the Milky Way, the stars at its centre, or the black hole. */
export function visitGalaxy(simulation: Simulation, id: GalaxyViewId): void {
  const settings = useSettings.getState();
  const { clock } = simulation;
  settings.setMotion(null);
  settings.setFocus('sun');
  settings.setGalaxy(true);
  settings.setLook(id);
  clock.playing = true;
  const rate = GALAXY_RATES[id];
  if (rate) clock.setRate(rate);
  const { distance, ...pose } = GALAXY_VIEWS[id];
  simulation.flyToGalaxy({ ...pose, distance: simulation.fitDistance(distance) });
  simulation.notify();
}

/** Shows our group of galaxies, or what is around it. */
export function visitCosmicView(simulation: Simulation, id: CosmicViewId): void {
  const settings = useSettings.getState();
  settings.setMotion(null);
  settings.setFocus('sun');
  settings.setGalaxy(true);
  const { distance, ...pose } = COSMIC_VIEWS[id];
  simulation.flyToGalaxy({ ...pose, distance: simulation.fitDistance(distance) });
  simulation.notify();
}

/** Shows the nebulae and star clusters around the Sun. */
export function showNebulaMap(simulation: Simulation): void {
  const settings = useSettings.getState();
  settings.setMotion(null);
  settings.setFocus('sun');
  settings.setGalaxy(true);
  settings.setLook('nebulae');
  const { distance, ...pose } = NEBULA_MAP;
  simulation.flyTo('sun', { ...pose, distance: simulation.fitDistance(distance) });
  simulation.notify();
}

/** Zooming out from the Sun any further than this shows the Milky Way, km. */
export const NEIGHBOURHOOD_KM = 150 * LIGHT_YEAR_KM;

/** Zooming out from the Sun goes on through the Milky Way to everything there is, and back. */
export function followZoom(simulation: Simulation): void {
  const { rig, cosmos, life } = simulation;
  const { galaxy, setGalaxy } = useSettings.getState();
  if (rig.focusId === 'sun') {
    // The story of a star's life stays among the closest stars.
    rig.maxDistance = life.active ? FARTHEST : EVERYTHING_KM;
    const outside = rig.distance > NEIGHBOURHOOD_KM;
    if (outside !== galaxy && !rig.flying && !life.active) setGalaxy(outside);
  }
  if (cosmos.galaxies.length === 0 && cosmosParts(simulation).galaxies > 0) {
    void cosmos.load().then(() => simulation.notify());
  }
}

/** Flies to a nebula, a star cluster, a galaxy or something even further away. */
export function visitCosmos(
  simulation: Simulation,
  place: CosmicPlace,
  pose?: Partial<CameraPose>,
  instant?: boolean,
): void {
  void simulation.cosmos.load();
  simulation.flyToCosmos(place, pose, instant);
  useSettings.getState().setCosmos(place.id);
}

/** Two black holes that collide, from close by or from where their waves show. */
export function visitMerger(simulation: Simulation, id: MergerViewId): void {
  const settings = useSettings.getState();
  if (!settings.merger) simulation.mergerTime.now();
  settings.setMotion(null);
  settings.setFocus('sun');
  settings.setMerger(true);
  settings.setLook(id);
  const { distance, ...pose } = MERGER_VIEWS[id];
  simulation.flyToMerger({ ...pose, distance: simulation.fitDistance(distance) }, id === 'holes');
  simulation.notify();
}

/** The story of a star's life, from an age in years on. */
export function visitLife(
  simulation: Simulation,
  story: StarLife = sunLife,
  age = story.opening,
): void {
  const settings = useSettings.getState();
  const { life } = simulation;
  const pose = LIFE_POSES[story.id];
  if (settings.life && life.story !== story) {
    simulation.rig.rotate(pose.yaw - simulation.rig.yaw, pose.pitch - simulation.rig.pitch);
  }
  life.story = story;
  // Just past the start, so that the stage is the right one.
  life.seek(story.secondsAt(age) + 1e-3);
  life.playing = true;
  life.setRate(1);
  if (!settings.life) {
    settings.setMotion(null);
    slowTo(simulation.clock, INNER_RATE);
    life.shot = Math.max(CLOSE, shotDistance(life.story, life.seconds));
    simulation.flyTo('sun', { ...pose, distance: simulation.fitDistance(life.shot) });
    settings.setFocus('sun');
    settings.setLife(true);
    life.active = true;
  }
  simulation.notify();
}

/** Real seconds for one orbit of a typical planet of another star, or of two stars. */
const ORBIT_SECONDS = 12;
/** The map holds stars up to 52 light-years away. This shows the closest 25 or so around the Sun. */
const STAR_MAP = { yaw: -1.9, pitch: 0.5, distance: 42 * LIGHT_YEAR_KM };

/** The stars around the Sun, from outside. */
export function showStarMap(simulation: Simulation, distance = STAR_MAP.distance): void {
  const settings = useSettings.getState();
  settings.setMotion(null);
  settings.setFocus('sun');
  simulation.flyTo('sun', { ...STAR_MAP, distance: simulation.fitOverview(distance) });
  simulation.notify();
}

/** Years before a close pass at which to start watching, and how many go by in a second. */
const PASS_LEAD_YEARS = 7000;
const PASS_RATE = 1000;
const PASS_DISTANCE = 18 * LIGHT_YEAR_KM;

/** Watches a star go past the Sun on the map. */
export function watchPass(simulation: Simulation, { years }: Pass): void {
  const { drift, clock } = simulation;
  showStarMap(simulation, PASS_DISTANCE);
  drift.set(years - clock.tdb / DAYS_PER_JULIAN_YEAR - PASS_LEAD_YEARS);
  drift.setRate(PASS_RATE);
  drift.playing = true;
  simulation.notify();
}

/** Flies to another star, or to one of its planets. */
export function visitStar(
  simulation: Simulation,
  place: StarPlace,
  pose?: Partial<CameraPose>,
  instant?: boolean,
): void {
  const { clock } = simulation;
  const { planets, double } = place.star;
  if (place.planet) {
    if (Math.abs(clock.rate) > CLOSE_UP_RATE) clock.setRate(CLOSE_UP_RATE);
  } else if (planets || double) {
    // The middle one of all the periods, by how many times longer each is than the last.
    const logs = planets?.map(({ period }) => Math.log(period)) ?? [
      Math.log(double!.orbit.period * DAYS_PER_JULIAN_YEAR),
    ];
    const days = Math.exp(logs.reduce((sum, log) => sum + log, 0) / logs.length);
    clock.setRate(SPEEDS[speedIndex((days * SECONDS_PER_DAY) / ORBIT_SECONDS)].rate);
  }
  useSettings.getState().setStar(place.id);
  simulation.flyToStar(place, pose, instant);
  simulation.notify();
}

/** Flies to something in the line-up of sizes, which ends the tour along it. */
export function visitSize(
  simulation: Simulation,
  entry: SizeEntry,
  pose?: Partial<CameraPose>,
  instant?: boolean,
): void {
  simulation.sizeTour.stop();
  goToSize(simulation, entry, pose, instant);
}

function goToSize(
  simulation: Simulation,
  entry: SizeEntry,
  pose?: Partial<CameraPose>,
  instant?: boolean,
): void {
  useSettings.getState().setSize(entry.id);
  simulation.flyToSize(entry, pose, instant);
  simulation.notify();
}

/** Starts at the Sun, or at another entry, and goes on to ever larger ones. */
export function playSizes(simulation: Simulation, from = LINE_SUN): void {
  simulation.clock.playing = true;
  goToSize(simulation, sizeEntry(from)!);
  simulation.rig.guided = true;
  simulation.sizeTour.start();
  simulation.notify();
}

/** Pauses the tour, or goes on from here. After the last one it starts over. */
export function toggleTour(simulation: Simulation): void {
  const { sizeTour, rig } = simulation;
  if (!sizeTour.playing) return playSizes(simulation, neighbour(rig.focusId, 1) && rig.focusId);
  sizeTour.stop();
  simulation.notify();
}

/** Opens the line-up at the Sun. The tour waits for a click where people prefer less motion. */
export function showSizes(simulation: Simulation): void {
  if (prefersReducedMotion()) visitSize(simulation, sizeEntry(LINE_SUN)!);
  else playSizes(simulation);
}

/** Call once per frame. */
export function advanceTour(simulation: Simulation, seconds: number): void {
  const next = simulation.sizeTour.advance(simulation, seconds);
  if (!next) return;
  goToSize(simulation, next);
  simulation.rig.guided = true;
}

/** Keeps a slower clock, and the direction of time, as they are. */
function slowTo(clock: SimulationClock, limit: number): void {
  if (Math.abs(clock.rate) > limit) clock.setRate(Math.sign(clock.rate) * limit);
}

/** A close-up of a body, standing still. */
export function focusBody(simulation: Simulation, id: string): void {
  const place = starPlace(id);
  if (place) return visitStar(simulation, place);
  const size = sizeEntry(id);
  if (size) return visitSize(simulation, size);
  const cosmic = simulation.cosmos.place(id);
  if (cosmic) return visitCosmos(simulation, cosmic);
  if (!bodyById(id)) return;
  const { clock } = simulation;
  const limit = isSatellite(bodyById(id))
    ? SATELLITE_RATE
    : id === 'sun'
      ? INNER_RATE
      : CLOSE_UP_RATE;
  slowTo(clock, limit);
  simulation.flyTo(id);
  const settings = useSettings.getState();
  settings.setMotion(null);
  settings.setFocus(id);
  simulation.notify();
}

/**
 * Above a landing site, turning with the ground. From the list that is at the moment of touchdown;
 * a click on a name on the ground stays on the date it was made.
 */
export function visitLanding(
  simulation: Simulation,
  site: LandingSite,
  when: 'touchdown' | 'now' = 'touchdown',
): void {
  const { clock } = simulation;
  const settings = useSettings.getState();
  if (when === 'touchdown') {
    clock.set(touchdownTdb(site));
    clock.playing = true;
    clock.setRate(TOUCHDOWN_RATE);
  } else if (Math.abs(clock.rate) > CLOSE_UP_RATE) {
    clock.setRate(Math.sign(clock.rate) * CLOSE_UP_RATE);
  }
  settings.setToggle('satellites', true);
  settings.setMotion(null);
  simulation.flyToSite(site);
  settings.setFocus(site.body, site.id);
  simulation.notify();
}

/** Slow enough for the camera to keep up with a turning planet on its way there. */
const APPROACH_RATE = 600;

/** Above a storm, turning with it. The clock only moves if the storm is over, or in the dark. */
export function visitWeather(simulation: Simulation, view: WeatherView): void {
  const { clock } = simulation;
  const settings = useSettings.getState();
  const date = view.date?.(simulation);
  if (typeof date === 'number') clock.set(date);
  clock.playing = true;
  clock.setRate(APPROACH_RATE);
  settings.setMotion(null);
  simulation.flyToAnchor(view);
  settings.setFocus(view.body);
  settings.setWeather(view.id);
  simulation.notify();
}

export type OverviewId = 'inner' | 'outer' | 'heliosphere';

export function showOverview(simulation: Simulation, id: OverviewId): void {
  const settings = useSettings.getState();
  settings.setMotion(null);
  if (id === 'heliosphere') {
    settings.setToggle('solarWind', true);
    simulation.clock.setRate(HELIOSPHERE_RATE);
  } else if (id === 'inner') {
    slowTo(simulation.clock, INNER_RATE);
  }
  const pose = id === 'heliosphere' ? acrossWind(HELIOSPHERE_AXES) : OVERVIEW;
  const distance = simulation.fitOverview(OVERVIEW_DISTANCE[id]);
  simulation.flyTo('sun', { ...pose, distance });
  settings.setFocus('sun');
  settings.setLook(id);
  simulation.notify();
}

/** Where the solar wind meets a planet: the edge of its magnetism and the bow shock. */
export function visitShield(simulation: Simulation, id: ShieldedPlanet): void {
  const settings = useSettings.getState();
  const { clock } = simulation;
  settings.setMotion(null);
  settings.setToggle('solarWind', true);
  clock.setRate(SHIELD_RATES[id] ?? SHIELD_RATE);
  clock.playing = true;
  simulation.flyTo(id, () => ({
    ...acrossWind(solarWindAxes(simulation, id)),
    pitch: SHIELD_VIEW.pitch,
    distance: simulation.fitOverview(SHIELD_VIEW.distance * shieldScale(id)),
  }));
  settings.setFocus(id);
  settings.setLook('shield');
  simulation.notify();
}

/** The whole magnetic field of the Sun or a planet, with the Sun on the left. */
export function visitField(simulation: Simulation, id: string): void {
  const settings = useSettings.getState();
  settings.setToggle('magnetism', true);
  settings.setMotion(null);
  const { clock } = simulation;
  clock.setRate(id === 'sun' ? SOLAR_FIELD_RATE : FIELD_RATE);
  clock.playing = true;
  const { radius, reach } = fieldExtent(id);
  simulation.flyTo(id, () => ({
    ...acrossWind(id === 'sun' ? null : solarWindAxes(simulation, id)),
    ...FIELD_POSE[id],
    distance: simulation.fitDistance(radius * Math.max(6, (id === 'sun' ? 2.1 : 2.9) * reach)),
  }));
  settings.setFocus(id);
  settings.setLook('field');
  simulation.notify();
}

/** The tails of a comet from the side. If it is asleep, the clock goes to its closest passage in time. */
export function visitTails(simulation: Simulation, id: CometId): void {
  const settings = useSettings.getState();
  const { clock } = simulation;
  const perihelion = nearestPerihelion(cometActivity[id], clock.tdb);
  const past = clock.tdb - perihelion;
  if (past < -TAIL_SEASON.before || past > TAIL_SEASON.after) {
    clock.set(perihelion - TAIL_SEASON.before);
  }
  settings.setMotion(null);
  clock.setRate(TAIL_RATE);
  clock.playing = true;
  simulation.flyTo(id, () => tailPose(simulation, id));
  settings.setFocus(id);
  settings.setLook('tails');
  simulation.notify();
}

/** The Sun's field between the planets, from above. */
export function visitSpiral(simulation: Simulation): void {
  const settings = useSettings.getState();
  settings.setMotion(null);
  simulation.clock.setRate(SOLAR_FIELD_RATE);
  simulation.clock.playing = true;
  const distance = simulation.fitOverview(SPIRAL_DISTANCE);
  simulation.flyTo('sun', { ...OVERVIEW, pitch: 1.05, distance });
  settings.setFocus('sun');
  settings.setSpiral(true);
  settings.setLook('spiral');
  simulation.notify();
}

/** Goes to the next cloud of plasma that leaves the Sun, and looks at it from the side. */
export function visitEruptions(simulation: Simulation): void {
  const settings = useSettings.getState();
  const { clock } = simulation;
  const next = nextCloud(clock.tdb + ERUPTION_LEAD_DAYS);
  if (next) clock.set(next.leaves - ERUPTION_LEAD_DAYS);
  settings.setToggle('solarWind', true);
  settings.setMotion(null);
  clock.setRate(ERUPTION_RATE);
  clock.playing = true;
  simulation.flyTo('sun', () => {
    const [x, y] = next ? headingOf(next.cloud) : [0, 0];
    return {
      // Over the edge of the Sun, against the dark sky.
      ...(next && { yaw: Math.atan2(y, x) + 1.2 }),
      pitch: ERUPTION_VIEW.pitch,
      distance: simulation.fitDistance(ERUPTION_VIEW.distance),
    };
  });
  settings.setFocus('sun');
  settings.setEruptions(true);
  settings.setLook('eruptions');
  simulation.notify();
}

/**
 * Volcanoes on Io, or geysers on Enceladus or Triton. Those of Triton were only seen when Voyager 2 flew
 * past in 1989, so the clock goes there.
 */
export function visitPlumes(simulation: Simulation, id: ActiveMoon): void {
  const settings = useSettings.getState();
  const { clock } = simulation;
  const { radii, rate, pose } = PLUME_VIEWS[id];
  if (id === 'triton') clock.set(VOYAGER_2);
  settings.setToggle('skyLights', true);
  settings.setMotion(null);
  clock.setRate(rate);
  clock.playing = true;
  simulation.flyTo(id, () => ({
    ...pose(simulation),
    distance: simulation.fitDistance(radii * bodyById(id)!.radius.mean),
  }));
  settings.setFocus(id);
  settings.setEruptions(true);
  settings.setLook('plumes');
  simulation.notify();
}

/**
 * The Sun's field drapes around Venus and Mars in the plane in which they move, so it is seen best
 * from above or below. The magnetised ground of Mars is in the south.
 */
const FIELD_POSE: Record<string, Partial<CameraPose>> = {
  venus: { pitch: 1.1 },
  mars: { pitch: -0.85 },
};

/** From the side of a wind that then blows from left to right. */
function acrossWind(axes: Readonly<Mat3> | null): Pick<CameraPose, 'yaw' | 'pitch'> {
  const [x, y] = axes ? [axes[0], axes[3]] : [1, 0];
  return { yaw: Math.atan2(y, x) + Math.PI / 2, pitch: 0.24 };
}

/** Around the middle of a solar eclipse, seen from where nearly all of its path is in view. */
export function visitEclipse(simulation: Simulation, tdb: number): void {
  const { clock, eclipses } = simulation;
  const settings = useSettings.getState();
  settings.setMotion(null);
  clock.set(tdb);
  clock.setRate(ECLIPSE_RATE);
  clock.playing = true;
  simulation.flyTo('earth', () => {
    const eclipse = eclipses.at(clock.tdb);
    const shadow = eclipse && eclipses.shadow(eclipse.greatest);
    if (!eclipse || !shadow) return {};
    const start = eclipses.pathOf(eclipse)?.start ?? eclipse.greatest - PARTIAL_LEAD_DAYS;
    // The camera needs a moment to get there.
    clock.set(start - ECLIPSE_LEAD_DAYS);
    // The Sun sees all of the path. Lean towards its middle, which may be close to the edge.
    const toIcrf = bodyToIcrf(bodyById('earth')!.rotation!, eclipse.greatest, identity());
    const toward = normalize([0, 0, 0], eclipse.place);
    add(toward, toward, normalize([0, 0, 0], shadow.sun));
    apply(toward, toIcrf, toward);
    const [x, y, z] = apply(toward, ICRF_TO_ECLIPTIC, toward);
    return {
      yaw: Math.atan2(y, x),
      pitch: Math.atan2(z, Math.hypot(x, y)),
      distance: simulation.fitDistance(ECLIPSE_DISTANCE),
    };
  });
  settings.setFocus('earth');
  settings.setLook('eclipse');
  simulation.notify();
}

/** Sets the clock at once; the camera follows as soon as positions for the new date are loaded. */
export function visitMoment(simulation: Simulation, moment: Moment): void {
  if (moment.merger) return visitMerger(simulation, 'holes');
  if (moment.eclipse) return visitEclipse(simulation, moment.tdb);
  const { clock, views } = simulation;
  clock.set(moment.tdb);
  if (moment.eruptions) return visitEruptions(simulation);
  if (moment.tails) return visitTails(simulation, moment.tails);
  const storm = moment.weather && weatherById(moment.weather);
  if (storm) return visitWeather(simulation, storm);
  if (moment.plumes) return visitPlumes(simulation, moment.plumes);
  clock.setRate(moment.rate);
  clock.playing = true;

  simulation.flyTo(moment.focus, () => {
    const pose: Partial<CameraPose> = {};
    if (moment.yaw !== undefined) pose.yaw = moment.yaw;
    if (moment.pitch !== undefined) pose.pitch = moment.pitch;
    if (moment.distance) pose.distance = simulation.fitDistance(moment.distance);
    const focus = views.get(moment.focus);
    const from = moment.seenFrom ? views.get(moment.seenFrom) : undefined;
    if (focus && moment.above && focus.body.rotation) {
      const toIcrf = bodyToIcrf(focus.body.rotation, moment.tdb, identity());
      const icrf = apply([0, 0, 0], toIcrf, direction(moment.above.lon, moment.above.lat));
      const [x, y, z] = apply([0, 0, 0], ICRF_TO_ECLIPTIC, icrf);
      pose.yaw = Math.atan2(y, x);
      pose.pitch = Math.asin(z);
    } else if (focus && from) {
      const [x, y, z] = sub([0, 0, 0], from.position, focus.position);
      pose.yaw = Math.atan2(y, x);
      pose.pitch = Math.atan2(z, Math.hypot(x, y));
    } else if (moment.focus === 'sun') {
      pose.yaw ??= OVERVIEW.yaw;
      pose.pitch ??= OVERVIEW.pitch;
    }
    return pose;
  });
  useSettings.getState().setFocus(moment.focus);
  useSettings.getState().setMotion(moment.motion ?? null);
  simulation.notify();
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
  const { clock } = simulation;
  const settings = useSettings.getState();
  const approach = (km * FLYBY.start) / FLYBY.speed;
  const { rate } = SPEEDS[speedIndex(approach / FLYBY.seconds)];
  const lead = Math.max(approach, rate * FLYBY.seconds);
  clock.set(tdb - lead / SECONDS_PER_DAY);
  clock.setRate(rate);
  clock.playing = true;
  simulation.flyToAnchor({
    body: probe,
    axes: passingAxes(simulation, probe, body),
    pose: FLYBY.pose,
    distance: FLYBY.distance,
  });
  settings.setFocus(probe);
  settings.setMotion(null);
  simulation.notify();
}

/** What to follow while everything moves: the planets, one planet's moons, or the Sun. */
export type PathTarget = 'planets' | 'wobble' | { system: string };

/** Shows the paths of everything in one part of the solar system. */
export function followPaths(simulation: Simulation, target: PathTarget, instant?: boolean): void {
  const settings = useSettings.getState();
  const { clock } = simulation;
  clock.playing = true;
  settings.setMotion(settings.motion ?? 'galaxy');
  if (typeof target === 'object') {
    const { system } = target;
    // Far-off positions may still be loading, so the pose is worked out on departure.
    simulation.flyTo(system, () => ({
      ...sideView(simulation, system),
      distance: simulation.fitDistance(moonReach(simulation, system) * MOON_PATH_VIEW),
    }));
    settings.setFocus(system);
    const moon = outerMoon(system);
    const orbit = moon && currentOrbit(simulation, moon);
    // The outermost large moon takes about ten seconds per orbit.
    clock.setRate(SPEEDS[speedIndex(((orbit?.periodDays ?? 10) * 86_400) / 10)].rate);
  } else {
    const wobble = target === 'wobble';
    simulation.flyTo(
      'sun',
      () => ({
        ...sideView(simulation, null),
        distance: simulation.fitDistance(wobble ? WOBBLE_DISTANCE : PATH_DISTANCE),
      }),
      instant,
    );
    settings.setFocus('sun');
    clock.setRate(wobble ? 365.25 * 86_400 : PATH_RATE);
  }
  simulation.notify();
}

/** Looks across the direction of travel, so that the trails stretch out to the side. */
function sideView(
  simulation: Simulation,
  system: string | null,
): Pick<CameraPose, 'yaw' | 'pitch'> {
  const { motion } = useSettings.getState();
  const frame = motionFrames.find((candidate) => candidate.id === motion);
  const velocity: Vec3 = [...(frame?.velocity ?? [1, 0, 0])];
  const own = system && simulation.snapshot.get(system);
  if (own) add(velocity, velocity, own.velocity);
  const [x, y] = apply([0, 0, 0], ICRF_TO_ECLIPTIC, velocity);
  return { yaw: Math.atan2(y, x) + Math.PI / 2, pitch: 0.2 };
}

/** Changes what the motion is measured against, and turns the camera to match. */
export function setMotionFrame(simulation: Simulation, id: MotionFrameId): void {
  useSettings.getState().setMotion(id);
  followPaths(simulation, describePaths(simulation, id, false)?.subject ?? 'planets');
}

/** Switches between the paths of the planets and still orbits around a still Sun. */
export function toggleMotion(simulation: Simulation): void {
  const { motion, setMotion } = useSettings.getState();
  if (motion === null) return followPaths(simulation, 'planets');
  setMotion(null);
  simulation.notify();
}

function poseOf({ distance, yaw, pitch }: SharedView): Partial<CameraPose> {
  return {
    ...(distance !== null && { distance }),
    ...(yaw !== null && { yaw }),
    ...(pitch !== null && { pitch }),
  };
}

/** Most galaxies are only known once their list has been loaded. */
function showSharedPlace(simulation: Simulation, id: string, pose: Partial<CameraPose>): void {
  const show = (): boolean => {
    const place = simulation.cosmos.place(id);
    if (place) visitCosmos(simulation, place, pose, true);
    return place !== undefined;
  };
  if (show()) return;
  visitCosmicView(simulation, 'local-group');
  simulation.rig.settle();
  void simulation.cosmos.load().then(show);
}

/** Shows a view from a link, or the planets on their paths when the link names no body. */
export function applyView(simulation: Simulation, view: SharedView): void {
  const settings = useSettings.getState();
  settings.setMotion(view.motion);
  settings.setTrueLength(view.trueLength);
  if (view.place) {
    showSharedPlace(simulation, view.place, poseOf(view));
  } else if (view.galaxy) {
    settings.setFocus('sun');
    settings.setGalaxy(true);
    const { above } = GALAXY_VIEWS;
    simulation.flyToGalaxy(
      {
        yaw: view.yaw ?? above.yaw,
        pitch: view.pitch ?? above.pitch,
        distance: view.distance ?? simulation.fitDistance(above.distance),
      },
      true,
    );
    simulation.galaxyTime.set(view.years ?? 0);
  } else if (view.merger) {
    settings.setFocus('sun');
    settings.setMerger(true);
    const { holes } = MERGER_VIEWS;
    simulation.flyToMerger(
      {
        yaw: view.yaw ?? holes.yaw,
        pitch: view.pitch ?? holes.pitch,
        distance: view.distance ?? simulation.fitDistance(holes.distance),
      },
      view.distance === null,
      true,
    );
    if (view.seconds !== null) simulation.mergerTime.set(view.seconds);
  } else if (view.life) {
    const { life, rig } = simulation;
    life.story = lifeById(view.life.star);
    life.setAge(view.life.age);
    life.playing = false;
    life.shot = shotDistance(life.story, life.seconds);
    simulation.flyTo(
      'sun',
      {
        yaw: view.yaw ?? LIFE_POSES[life.story.id].yaw,
        pitch: view.pitch ?? LIFE_POSES[life.story.id].pitch,
      },
      true,
    );
    // A white dwarf is seen from closer than the Sun of today allows.
    const distance = view.distance ?? simulation.fitDistance(life.shot);
    rig.carry(distance / rig.distance, 0);
    settings.setFocus('sun');
    settings.setLife(true);
    life.active = true;
  } else if (view.focus) {
    const pose = poseOf(view);
    const place = starPlace(view.focus);
    if (place) return visitStar(simulation, place, pose, true);
    const size = sizeEntry(view.focus);
    if (size) return visitSize(simulation, size, pose, true);
    const site = view.site ? landingById(view.site) : undefined;
    const storm = view.weather ? weatherById(view.weather) : undefined;
    if (site) simulation.flyToSite(site, pose, true);
    else if (storm) simulation.flyToAnchor({ ...storm, rate: undefined }, pose, true);
    else simulation.flyTo(view.focus, pose, true);
    simulation.drift.set(view.years ?? 0);
    settings.setFocus(view.focus, site?.id);
    settings.setWeather(storm?.id ?? null);
    // Storms take days, and may be on the night side at any one moment.
    simulation.clock.setRate(storm?.rate ?? 1);
  } else {
    followPaths(simulation, 'planets', true);
  }
  settings.setLook(view.look);
  simulation.notify();
}

/** Around the peak of a meteor shower, on the night side but within sight of where it comes from. */
export function visitShower(simulation: Simulation, { shower, tdb }: UpcomingShower): void {
  const { clock } = simulation;
  const settings = useSettings.getState();
  settings.setToggle('skyLights', true);
  settings.setMotion(null);
  clock.set(tdb);
  clock.setRate(SATELLITE_RATE);
  clock.playing = true;
  simulation.flyTo('earth', () => {
    const moving = earthVelocity(simulation);
    if (!moving) return {};
    const flight = normalize([0, 0, 0], arrivalVelocity(shower, shower.peak, moving));
    const sun = simulation.snapshot.get('sun')!;
    const earth = simulation.snapshot.get('earth')!;
    const night = apply([0, 0, 0], ICRF_TO_ECLIPTIC, sub([0, 0, 0], earth.position, sun.position));
    normalize(night, night);
    // Straight from where the meteors come from they would be dots, so look from the side.
    const aside = normalize([0, 0, 0], cross([0, 0, 0], flight, night));
    const [x, y, z] = night.map((value, i) => value - 0.25 * flight[i] + 0.95 * aside[i]);
    return {
      yaw: Math.atan2(y, x),
      pitch: Math.atan2(z, Math.hypot(x, y)),
      distance: simulation.fitDistance(SHOWER_DISTANCE),
    };
  });
  settings.setFocus('earth');
  settings.setLook('shower');
  simulation.notify();
}
