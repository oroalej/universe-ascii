import { attitudeOf } from '@/app/attitude.ts';
import { type CameraPose, sunlitYaw } from '@/app/CameraRig.ts';
import { orbitalAxes } from '@/app/orbits.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { radiusOf, starAxes, systemExtent } from '@/app/StarViews.ts';
import { isSatellite } from '@/core/bodies/index.ts';
import { longestRadius } from '@/core/bodies/shape.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { AU_KM } from '@/core/constants.ts';
import { isDisc, poseOf } from '@/core/cosmos/galaxies.ts';
import { pictures, stopAt } from '@/core/cosmos/pictures.ts';
import type { CosmicPlace } from '@/core/cosmos/places.ts';
import { bestView } from '@/core/cosmos/sky.ts';
import { apply, applyTranspose, identity } from '@/core/math/mat3.ts';
import { distance, dot, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import type { StarPlace } from '@/core/stars/catalogue.ts';
import { starPosition } from '@/core/stars/position.ts';

/** Where the camera stands around a place, unless a view asks for something else. */

/** Of the inner solar system. */
export const OVERVIEW = { yaw: -1.9, pitch: 0.62, distance: 6.2 * AU_KM };
/** Radians above the ecliptic for close-ups. */
const DEFAULT_PITCH = 0.28;
const RINGED_PITCH = 0.48;
/** Extra room in front of a spacecraft, km. The smallest is 60 cm wide. */
const SPACECRAFT_ROOM_KM = 0.004;
/** Views of a satellite from behind and from ahead, on either side, off its line of flight. */
const SATELLITE_YAWS = [Math.PI - 0.7, 0.7 - Math.PI, 0.7, -0.7];
/** In front of the mirror, a little to the side and behind the sunshield. */
const WEBB_VIEW: Readonly<Vec3> = [0.72, 0.42, -0.5];
/** A little to the side of our own line of sight, for a sense of depth. */
const COSMIC_POSE = { yaw: 0.16, pitch: 0.1 };
/** From behind another star, so that our Sun shines in the sky above it. */
const STAR_POSE = { yaw: Math.PI + 0.22, pitch: 0.34 };

type Angles = Pick<CameraPose, 'yaw' | 'pitch'>;
/** Without a yaw, the camera stays on the side it is on. */
type UsualPose = Partial<CameraPose> & Pick<CameraPose, 'distance'>;

/** A sunlit, full-frame close-up of anything in the solar system. */
export function bodyPose(simulation: Simulation, body: BodyDefinition): UsualPose {
  const radius = longestRadius(body.radius);
  if (body.spacecraft) {
    return {
      distance: simulation.fitDistance(radius * 3.4 + SPACECRAFT_ROOM_KM),
      ...(isSatellite(body) ? satelliteAngles(simulation, body) : probeAngles(simulation, body)),
    };
  }
  const { rings } = body.appearance;
  const extent = Math.max(radius, rings?.texture ? rings.outerRadius * 0.75 : 0);
  return {
    distance: simulation.fitDistance(extent * (body.id === 'sun' ? 5 : 3.5)),
    yaw: sunlitYawOf(simulation, body),
    pitch: rings?.texture ? RINGED_PITCH * litRingSide(simulation, body) : DEFAULT_PITCH,
  };
}

function sunlitYawOf({ views }: Simulation, { id }: BodyDefinition): number | undefined {
  const view = views.get(id);
  const sun = views.get('sun');
  return view && sun && id !== 'sun' ? sunlitYaw(view.position, sun.position) : undefined;
}

/** From the sunlit side of a satellite, tilted down far enough to have the Earth in view too. */
function satelliteAngles(simulation: Simulation, body: BodyDefinition): Angles | undefined {
  const { views } = simulation;
  const axes = orbitalAxes(simulation, body);
  const own = views.get(body.id);
  const sun = views.get('sun');
  const planet = body.parent && views.get(body.parent);
  if (!axes || !own || !sun || !planet) return undefined;
  const [x, y] = applyTranspose([0, 0, 0], axes, sub([0, 0, 0], sun.position, own.position));
  const sunYaw = Math.atan2(y, x);
  const [yaw] = [...SATELLITE_YAWS].sort((a, b) => Math.cos(b - sunYaw) - Math.cos(a - sunYaw));
  // Low orbits get the horizon in the middle. From high ones the whole disc fits next to it.
  const distanceToCenter = distance(own.position, planet.position);
  const reach = Math.asin(Math.min(1, planet.body.radius.mean / distanceToCenter));
  return { yaw, pitch: Math.PI / 2 - reach - 0.14 * Math.cos(reach) };
}

/** From the sunlit side, except for Webb: its mirror is on the other side of the sunshield. */
function probeAngles(simulation: Simulation, body: BodyDefinition): Partial<Angles> {
  const axes = body.spacecraft?.model === 'webb' && attitudeOf(simulation, body);
  if (!axes) return { yaw: sunlitYawOf(simulation, body), pitch: DEFAULT_PITCH };
  const [x, y, z] = apply([0, 0, 0], axes, WEBB_VIEW);
  return { yaw: Math.atan2(y, x), pitch: Math.asin(z / length(WEBB_VIEW)) };
}

/** 1 when the Sun lights the ecliptic-north face of a body's rings, -1 for the south face. */
function litRingSide({ snapshot }: Simulation, body: BodyDefinition): number {
  const own = snapshot.get(body.id);
  const sun = snapshot.get('sun');
  if (!own || !sun || !body.rotation) return 1;
  const m = bodyToIcrf(body.rotation, snapshot.tdb, identity());
  const toSun = sub([0, 0, 0], sun.position, own.position);
  return dot([m[2], m[5], m[8]], toSun) >= 0 ? 1 : -1;
}

/** Of another star with its planets, or of one of them from its lit side, on `starAxes`. */
export function starPose(simulation: Simulation, place: StarPlace): CameraPose {
  const { star, planet, partner } = place;
  const extent = planet || partner ? radiusOf(place) : systemExtent(star);
  const distance = simulation.fitDistance(extent * (planet ? 3.5 : partner ? 20 : 3));
  if (!planet) return { ...STAR_POSE, distance };
  const { tdb } = simulation.clock;
  const own = simulation.starViews.locate(place, tdb, [0, 0, 0]);
  const toStar = sub([0, 0, 0], starPosition(star, tdb), own);
  const [x, y] = applyTranspose([0, 0, 0], starAxes(star) ?? identity(), toStar);
  return { yaw: Math.atan2(y, x) - 0.75, pitch: DEFAULT_PITCH, distance };
}

/** Of a nebula, a galaxy or anything else far out, on `viewAxes`: as in its picture, if there is one. */
export function cosmicPose(simulation: Simulation, place: CosmicPlace): CameraPose {
  const angles = pictures[place.id]
    ? { yaw: 0, pitch: 0 }
    : place.kind === 'galaxy' && isDisc(place.galaxy)
      ? bestView(place.position, poseOf(place.galaxy))
      : COSMIC_POSE;
  return { ...angles, distance: simulation.fitDistance(place.radius * stopAt(place.id)) };
}
