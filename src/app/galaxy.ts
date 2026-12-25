import { meetingStrength } from '@/app/MeetingTime.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { fromLine, LINE_REACH_KM } from '@/app/sizes.ts';
import { ramp } from '@/app/winds.ts';
import { AU_KM } from '@/core/constants.ts';
import { GRAVITATIONAL_RADIUS_KM } from '@/core/galaxy/sagittariusA.ts';
import { GALACTIC_TO_ICRF, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, type Mat3, multiply } from '@/core/math/mat3.ts';
import {
  addScaled,
  cross,
  distance,
  length,
  normalize,
  scale,
  type Vec3,
} from '@/core/math/vec3.ts';
import { KPC_KM, SUN_GALACTIC_RADIUS_KPC } from '@/core/physics/galacticOrbit.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { sunMovedAround } from '@/core/voyage/space.ts';
import { type LookId, useSettings } from '@/state/settings.ts';

export const GALACTIC_TO_ECLIPTIC = multiply(ICRF_TO_ECLIPTIC, GALACTIC_TO_ICRF);

/** From galactic axes around the galactic centre, kpc, to km from the Sun on ecliptic axes. */
export const locateInGalaxy = ([x, y, z]: Readonly<Vec3>): Vec3 =>
  apply([0, 0, 0], GALACTIC_TO_ECLIPTIC, [
    (x + SUN_GALACTIC_RADIUS_KPC) * KPC_KM,
    y * KPC_KM,
    z * KPC_KM,
  ]);

/** A place the camera can circle that is not a body. */
export const GALAXY_CENTER = 'galaxy-center';
/** The centre of the Milky Way as seen from the solar system. */
export const GALAXY_POSITION: Readonly<Vec3> = locateInGalaxy([0, 0, 0]);

/** The same at the time that the story of our way through space shows. The Sun stays in the middle of the scene. */
export function galaxyPlace({ voyage }: Simulation): Readonly<Vec3> {
  if (voyage.years === 0) return GALAXY_POSITION;
  const moved = apply([0, 0, 0], GALACTIC_TO_ECLIPTIC, sunMovedAround(voyage.myr));
  return addScaled([0, 0, 0], GALAXY_POSITION, moved, -KPC_KM);
}

/**
 * Axes for an orbit whose true lie is not known: x to where the camera starts, z out of its plane. For a
 * camera at this pitch, the middle of the Milky Way then stands behind the orbit.
 * @param lean of the Milky Way there, radians
 */
export function facingGalaxy(pitch: number, lean: number): Mat3 {
  const back = normalize([0, 0, 0], scale([0, 0, 0], GALAXY_POSITION, -1));
  const north: Vec3 = [GALACTIC_TO_ECLIPTIC[2], GALACTIC_TO_ECLIPTIC[5], GALACTIC_TO_ECLIPTIC[8]];
  const aside = cross([0, 0, 0], north, back);
  const up = addScaled([0, 0, 0], scale([0, 0, 0], north, Math.cos(lean)), aside, Math.sin(lean));
  addScaled(up, up, back, -up.reduce((sum, value, i) => sum + value * back[i], 0));
  normalize(up, up);
  const z = addScaled([0, 0, 0], scale([0, 0, 0], back, Math.sin(pitch)), up, Math.cos(pitch));
  const x = addScaled([0, 0, 0], scale([0, 0, 0], back, Math.cos(pitch)), up, -Math.sin(pitch));
  const y = cross([0, 0, 0], z, x);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

/** How strongly each part of the Galaxy is drawn from where the camera is, 0 to 1. */
export interface GalaxyParts {
  /** The solar system, which is hidden from outside. */
  home: boolean;
  /** The sky as the eye sees it, with every star at its own distance. */
  sky: number;
  /** The map of the stars around the Sun. */
  neighbours: number;
  /** Arms, bar and bulge. */
  disc: number;
  /** Gas, young stars and radio threads around the centre. */
  core: number;
  /** The gas that streams past the black hole. */
  inner: number;
  /** The crowd of stars around the centre. */
  crowd: number;
  /** Orbits of the stars closest to the black hole. */
  stars: number;
  /** The black hole itself. */
  hole: number;
  /** Hot gas above and below the disc, in a view of its own. */
  bubbles: number;
  /** Streams of stars around the disc, in a view of their own. */
  streams: number;
}

/** From here the Galaxy is only a dot. */
const LOST_KM = 60_000 * KPC_KM;
/** Far outside the solar system, and a quarter of the way to the nearest star. */
export const HOME_REACH_KM = 1e13;
const PC_KM = KPC_KM / 1000;
/** Distances from the Sun over which its neighbourhood gives way to the whole Galaxy. */
const NEIGHBOURHOOD_FADES = [45 * PC_KM, 200 * PC_KM];
/** Distances from the star in focus over which the map comes in: next to a star it would clutter. */
const MAP_FADES = [0.25 * LIGHT_YEAR_KM, 1.6 * LIGHT_YEAR_KM];
/** Years ago from which on the map no longer shows, in the story of our way through space. */
const STARS_KNOWN = [100_000, 400_000];
/** The same for the gas around the centre, whose hot stars are only a few million years old. */
const CORE_KNOWN = [1e6, 5e6];
const DISC_FADES = [250 * PC_KM, 2500 * PC_KM];
const CORE_FADES = { near: [0.4 * PC_KM, 2.5 * PC_KM], far: [1500 * PC_KM, 6000 * PC_KM] };
const INNER_FADES = { near: [0.08 * PC_KM, 0.4 * PC_KM], far: [18 * PC_KM, 70 * PC_KM] };
const CROWD_FADES = { near: [60 * AU_KM, 2000 * AU_KM], far: [250 * PC_KM, 2500 * PC_KM] };
const STARS = { near: [8 * AU_KM, 60 * AU_KM], far: [0.12 * PC_KM, 0.6 * PC_KM] };
/** They go where the card turns to the Local Group. */
const AROUND_FADES = { near: [3 * KPC_KM, 9 * KPC_KM], far: [150 * KPC_KM, 195 * KPC_KM] };
const HOLE_FADES = [900 * GRAVITATIONAL_RADIUS_KM, 1800 * GRAVITATIONAL_RADIUS_KM];

const between = (away: number, { near, far }: Record<'near' | 'far', readonly number[]>): number =>
  ramp(away, near) * (1 - ramp(away, far));

const ONLY_SKY: GalaxyParts = {
  ...{ home: false, sky: 1, neighbours: 0 },
  ...{ disc: 0, core: 0, inner: 0, crowd: 0, stars: 0, hole: 0, bubbles: 0, streams: 0 },
};

const NOTHING: GalaxyParts = { ...ONLY_SKY, sky: 0 };

export function galaxyParts(simulation: Simulation): GalaxyParts {
  const { rig, cosmos, life, moonTime, tides, earth, fallPicture } = simulation;
  // The dying Sun throws its gas out over light-years, where a map of today's stars would only confuse.
  if (life.active) return ONLY_SKY;
  // The fall into the black hole has a sky of its own.
  if (fallPicture?.strength === 1) return NOTHING;
  const open = 1 - (fallPicture?.strength ?? 0);
  const fromSun = length(rig.position);
  const home = fromSun < HOME_REACH_KM;
  // These stories have places of their own, with no other stars close by.
  if ((moonTime.active || tides.active || earth.active) && !home) return ONLY_SKY;
  const outside = ramp(fromSun, NEIGHBOURHOOD_FADES);
  const sky = 1 - outside;
  // On the way between two stars the camera is far from both, so the map shows then too.
  // The largest black holes in the line of sizes are light-months wide with their gas.
  const line = 1 - ramp(fromLine(rig.position), LINE_REACH_KM);
  const visiting = rig.focusId !== 'sun' && cosmos.place(rig.focusId);
  // The speeds of these stars only say where they were for so long.
  const known = 1 - ramp(-simulation.voyage.years, STARS_KNOWN);
  const neighbours =
    home || visiting ? 0 : sky * ramp(rig.distance, MAP_FADES) * (1 - line) * known;
  if (home || fromSun > LOST_KM) return { ...NOTHING, home, sky, neighbours };
  const away = distance(rig.position, galaxyPlace(simulation));
  const coreKnown = open * (1 - ramp(-simulation.voyage.years, CORE_KNOWN));
  const { look, galaxy } = useSettings.getState();
  const around = (view: LookId) => Number(galaxy && look === view) * between(away, AROUND_FADES);
  return {
    ...{ home, sky, neighbours, bubbles: around('bubbles'), streams: around('streams') },
    // The story of how it meets Andromeda has a Milky Way of its own.
    disc: ramp(away, DISC_FADES) * outside * (1 - meetingStrength(simulation)),
    core: coreKnown * between(away, CORE_FADES),
    inner: coreKnown * between(away, INNER_FADES),
    crowd: open * between(away, CROWD_FADES),
    stars: open * between(away, STARS),
    hole: open * (1 - ramp(away, HOLE_FADES)),
  };
}

/** The Sun goes up and down by only one percent of the size of its orbit. */
export const HEIGHT_FACTOR = 10;
