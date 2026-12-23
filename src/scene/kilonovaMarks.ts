import {
  EARTH_WAY,
  HOST_AXES,
  hostView,
  jetsAt,
  type KilonovaView,
  kilonovaView,
  seenFrom,
} from '@/app/kilonova.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { ARCSECOND_KM, EVENT } from '@/core/kilonova/event.ts';
import { armAt, FILM, starsAt } from '@/core/kilonova/film.ts';
import { EDGE_SPEED, surfaceSpeed } from '@/core/kilonova/light.ts';
import { DAY, flashAt, pairAt, shownAngle, startOf } from '@/core/kilonova/story.ts';
import { apply } from '@/core/math/mat3.ts';
import { length, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import {
  EARTH_LINE,
  earthLineStrength,
  isTouching,
  KILONOVA_SCALES,
  netStep,
  scaleStrength,
} from '@/scene/Kilonova.ts';

const [heavier, lighter] = EVENT.masses;
const wide = `${Math.round(2 * EVENT.radius)} km wide`;

/** Names in the story of the two neutron stars, those that matter most first. */
export const kilonovaMarks = [
  { id: 'kilonova-heavier', label: `${heavier} Suns, ${wide}` },
  { id: 'kilonova-lighter', label: `${lighter} Suns, ${wide}` },
  { id: 'kilonova-touch', label: 'Hundreds of billions of degrees' },
  { id: 'kilonova-arm', label: 'Arm of cold matter, torn out of the lighter star' },
  { id: 'kilonova-one', label: 'One star, too heavy to last' },
  { id: 'kilonova-hole', label: 'New black hole' },
  { id: 'kilonova-disc', label: `Disc, about ${FILM.around.toFixed(1)} Suns` },
  { id: 'kilonova-wind', label: 'Hot wind' },
  { id: 'kilonova-flash', label: 'Gamma rays' },
  { id: 'kilonova-jet', label: 'Jet' },
  { id: 'kilonova-blue', label: 'Lighter new atoms: strontium, silver' },
  { id: 'kilonova-red', label: 'Heaviest new atoms: gold, platinum, uranium' },
  {
    id: 'kilonova-edge',
    label: `Front of the cloud, ${Math.round(EDGE_SPEED * 100)}% of the speed of light`,
  },
  { id: 'kilonova-near-end', label: 'End of the jet towards us' },
  { id: 'kilonova-far-end', label: 'End of the other jet' },
  { id: 'kilonova-rest', label: 'What is left of the cloud' },
  { id: 'kilonova-earth', label: 'Towards the Earth' },
  { id: 'kilonova-light', label: 'The new light' },
  { id: 'kilonova-host', label: 'Middle of the galaxy NGC 4993' },
  { id: 'kilonova-shells', label: 'Shells of stars from a galaxy that it swallowed' },
  { id: 'kilonova-net', label: 'Squares of 100 km' },
  { id: 'kilonova-moon-orbit', label: 'Orbit of our Moon, for size' },
  { id: 'kilonova-earth-orbit', label: 'Orbit of the Earth, for size' },
  { id: 'kilonova-neptune-orbit', label: 'Orbit of Neptune, for size' },
  { id: 'kilonova-light-month', label: 'One light-month' },
  { id: 'kilonova-light-year', label: 'One light-year' },
  { id: 'kilonova-nearest-star', label: 'As far as from the Sun to the nearest star' },
] as const;
export type KilonovaMarkId = (typeof kilonovaMarks)[number]['id'];

export interface KilonovaMark {
  id: KilonovaMarkId;
  /** Relative to the camera, km. */
  at: Vec3;
  /** Of what it names, km: the name goes next to it. */
  radius: number;
  /** What it says, if that changes. */
  text?: string;
}

/** A direction in the plane of the orbit, by how far it is to the right of the camera, radians. */
function aside({ eye }: KilonovaView, angle: number): Vec3 {
  const facing = Math.atan2(eye[1], eye[0]) + angle;
  return [Math.cos(facing), Math.sin(facing), 0];
}

type Add = (id: KilonovaMarkId, place: Readonly<Vec3>, radius?: number, text?: string) => void;

function nameCrash(view: KilonovaView, add: Add): void {
  const { seconds, time } = view;
  const { distance } = pairAt(time);
  const remnant = startOf('remnant');
  const jet = startOf('jet');
  if (seconds < startOf('crash') + 11 && time < 0 && !isTouching(time)) {
    const angle = shownAngle(seconds);
    const way: Vec3 = [Math.cos(angle), Math.sin(angle), 0];
    const ids = ['kilonova-heavier', 'kilonova-lighter'] as const;
    starsAt(distance).forEach((away, i) =>
      add(ids[i], scale([0, 0, 0], way, away), EVENT.radius * 1.1),
    );
  } else if (time < 0.0012) add('kilonova-touch', [0, 0, 0], 4);
  const arm = time > 0.0009 && time < 0.0046 && armAt(time * 1000);
  if (arm) add('kilonova-arm', [...arm, 0]);
  // The arm has wound up by now, and the disc begins to show.
  if (time > 0.0046 && seconds < jet - 0.8) {
    add('kilonova-one', [0, 0, 0], 22);
    add('kilonova-disc', scale([0, 0, 0], aside(view, 1.25), 80));
  }
  if (seconds > remnant + 4.6 && seconds < jet - 0.5) {
    add('kilonova-wind', [
      ...aside(view, 1.4)
        .slice(0, 2)
        .map((v) => v * 48),
      74,
    ] as Vec3);
  }
  if (seconds > jet - 0.2) {
    add('kilonova-hole', [0, 0, 0], 24);
    if (seconds > jet + 0.8) add('kilonova-jet', [0, 0, 78], 14);
  }
  const net = netStep(length(view.offset));
  if (seconds < remnant + 1 && time < 0.004) {
    add(
      'kilonova-net',
      scale([0, 0, 0], aside(view, 0.6), 0.36 * length(view.offset)),
      0,
      `Squares of ${net.toLocaleString('en-US')} km`,
    );
  }
}

function nameCloud(view: KilonovaView, add: Add): void {
  const { seconds, time, reach } = view;
  const [near, far] = jetsAt(time).map((way) => way * SPEED_OF_LIGHT_KMS);
  const right = aside(view, 1.45);
  const above = (side: number, up: number): Vec3 => [
    ...([right[0] * side * reach, right[1] * side * reach] as const),
    up * reach,
  ];
  const [jet, blue, red, afterglow] = (['jet', 'blue', 'red', 'afterglow'] as const).map(startOf);
  if (flashAt(time) > 0.12) add('kilonova-flash', [0, 0, near], 0.06 * reach);
  if (seconds > jet + 2 && seconds < blue + 2)
    add('kilonova-jet', [0, 0, 0.6 * near], 0.05 * reach);
  if (seconds > jet + 5.5 && seconds < blue + 5) add('kilonova-edge', above(0.17, -0.29));
  if (seconds > blue + 4 && seconds < afterglow - 1) {
    add('kilonova-blue', above(0.08, surfaceSpeed(time / DAY) + 0.05));
    // On the side of the ring that faces the camera.
    add('kilonova-red', scale([0, 0, 0], aside(view, 0.3), 0.3 * reach));
  }
  if (seconds > red + 7 && seconds < afterglow - 1) add('kilonova-edge', above(0.16, -0.3));
  if (seconds > afterglow + 3) {
    add('kilonova-near-end', [0, 0, near], 0.07 * near);
    add('kilonova-far-end', [0, 0, -far], 0.07 * far);
    add('kilonova-rest', [0, 0, 0], 0.4 * reach);
  }
}

export function locateKilonovaMarks(simulation: Simulation, orbits: boolean): KilonovaMark[] {
  const marks: KilonovaMark[] = [];
  const host = hostView(simulation);
  if (host && host.strength > 0.6) {
    const onSky = (east: number, north: number): Vec3 => {
      const place: Vec3 = [0, -east * ARCSECOND_KM, north * ARCSECOND_KM];
      return sub(place, apply(place, HOST_AXES, place), host.offset);
    };
    const { east, north } = EVENT.offset;
    const { moment } = simulation.kilonova;
    if (moment > 60 && moment < 25 * DAY) {
      marks.push({ id: 'kilonova-light', at: onSky(east, north), radius: 1.6 * ARCSECOND_KM });
    }
    marks.push({ id: 'kilonova-host', at: onSky(0, 0), radius: 3 * ARCSECOND_KM });
    marks.push({ id: 'kilonova-shells', at: onSky(9, 25), radius: 0 });
    return marks;
  }
  const view = kilonovaView(simulation);
  if (!view || view.strength < 0.6) return marks;
  const add: Add = (id, place, radius = 0, text) =>
    marks.push({ id, at: seenFrom(view, place), radius, text });
  if (view.near > 0.4) nameCrash(view, add);
  else if (view.time > EVENT.collapse) nameCloud(view, add);
  const away = length(view.offset);
  if (!orbits || view.time < EVENT.collapse) return marks;
  if (earthLineStrength(view) > 0.4) {
    add('kilonova-earth', scale([0, 0, 0], EARTH_WAY, EARTH_LINE.length * away));
  }
  for (const { id, radius } of KILONOVA_SCALES) {
    if (scaleStrength(radius, away) < 0.5) continue;
    add(id, scale([0, 0, 0], aside(view, 0.62), radius));
  }
  return marks;
}
