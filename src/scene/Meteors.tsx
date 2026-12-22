import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  LineSegments,
  ShaderMaterial,
} from 'three';
import { activeShowers, earthVelocity } from '@/app/meteors.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { TAU } from '@/core/constants.ts';
import {
  addScaled,
  cross,
  dot,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import {
  arrivalVelocity,
  entrySpeed,
  fluxFromRate,
  type MeteorShower,
  solarLongitude,
} from '@/core/physics/meteors.ts';
import { meteorFragment, meteorVertex } from '@/render/shaders/meteors.ts';
import { useSettings } from '@/state/settings.ts';

/** Streaks at the peak of the Geminids. Other showers get their share. */
const MOST = 900;
const FEWEST = 40;
const GEMINID_FLUX = fluxFromRate(150, 2.6);
/** From further away the Earth is too small to see anything on it. */
const FARTHEST_KM = 250_000;
const EARTH_RADIUS_KM = 6371;
/** Streaks are never drawn shorter than this share of the distance to the camera. */
const SHORTEST = 0.085;

/** Different numbers from 0 to 1 for every streak and every time it is used again. */
function chance(index: number, cycle: number, which: number): number {
  let h =
    Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(cycle + 7, 0x85ebca6b) ^ (which * 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4_294_967_296;
}

interface Batch {
  shower: MeteorShower;
  count: number;
  /** Direction of flight, and speed on entry in km/s. */
  flight: Vec3;
  speed: number;
}

/**
 * Meteors where they burn up. Direction, speed, heights and share of each shower are real. Seen from
 * afar the streaks are drawn longer, because real ones would be far too small to see.
 */
export function Meteors() {
  const simulation = useSimulation();
  const lines = useMemo(() => {
    const geometry = new BufferGeometry();
    const attribute = (size: number) =>
      new BufferAttribute(new Float32Array(MOST * 2 * size), size).setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', attribute(3));
    geometry.setAttribute('aLight', attribute(1));
    const object = new LineSegments(
      geometry,
      new ShaderMaterial({
        vertexShader: meteorVertex,
        fragmentShader: meteorFragment,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    object.frustumCulled = false;
    object.renderOrder = 2;
    return object;
  }, []);
  const time = useMemo(() => ({ seconds: 0 }), []);

  useFrame((_, delta) => {
    const { toggles, motion } = useSettings.getState();
    const earth = simulation.views.get('earth');
    const sun = simulation.views.get('sun');
    const { snapshot, clock } = simulation;
    lines.visible = false;
    if (!toggles.skyLights || motion !== null || !earth?.available || !sun?.available) return;
    if (earth.cameraDistance > FARTHEST_KM) return;
    const moving = earthVelocity(simulation);
    if (!moving) return;
    if (clock.playing) time.seconds += Math.min(delta, 0.1);

    const longitude = solarLongitude(snapshot.tdb);
    const batches: Batch[] = activeShowers(snapshot.tdb).map(({ shower, rate }) => {
      const arrival = arrivalVelocity(shower, longitude, moving);
      const share = fluxFromRate(rate, shower.populationIndex) / GEMINID_FLUX;
      return {
        shower,
        count: Math.round(Math.min(MOST, Math.max(FEWEST, share * MOST))),
        flight: normalize([0, 0, 0], arrival),
        speed: entrySpeed(length(arrival)),
      };
    });
    if (batches.length === 0) return;
    lines.visible = true;

    const position = lines.geometry.getAttribute('position');
    const light = lines.geometry.getAttribute('aLight');
    // Only over the part of the Earth that the camera can see.
    const below = scale([0, 0, 0], earth.local, -1 / earth.cameraDistance);
    const side = normalize([0, 0, 0], cross([0, 0, 0], below, [0.3, 0.1, 0.95]));
    const third = cross([0, 0, 0], below, side);
    const horizon = EARTH_RADIUS_KM / Math.max(EARTH_RADIUS_KM * 1.01, earth.cameraDistance);
    const widest = 1 - Math.max(-0.05, horizon - 0.14);
    const toSun = sub([0, 0, 0], sun.position, earth.position);
    normalize(toSun, toSun);

    let slot = 0;
    for (const { shower, count, flight, speed } of batches) {
      const [top, bottom] = shower.heights;
      for (let i = 0; i < count && slot < MOST; i++, slot++) {
        const life = 0.45 + 0.75 * chance(slot, 0, 1);
        const at = time.seconds / (life * 1.5) + chance(slot, 0, 2);
        const cycle = Math.floor(at);
        const age = (at - cycle) * 1.5;
        const along = 1 - widest * chance(slot, cycle, 3);
        const around = TAU * chance(slot, cycle, 4);
        const off = Math.sqrt(1 - along * along);
        const up: Vec3 = [0, 0, 0];
        for (let axis = 0; axis < 3; axis++) {
          up[axis] =
            along * below[axis] +
            off * (Math.cos(around) * side[axis] + Math.sin(around) * third[axis]);
        }
        // Fewer meteors reach places where they come in at a low angle.
        const steepness = -dot(up, flight);
        if (age >= 1 || steepness < 0.05 || chance(slot, cycle, 5) > steepness) {
          light.setX(slot * 2, 0);
          light.setX(slot * 2 + 1, 0);
          continue;
        }
        const end = addScaled([0, 0, 0], earth.local, up, EARTH_RADIUS_KM + bottom);
        const path = Math.min(140, (top - bottom) / steepness);
        const drawn = Math.max(path, SHORTEST * length(end));
        // Fast meteors leave longer trails.
        const trail = drawn * (0.45 + 0.45 * (speed / 70));
        const head = addScaled([0, 0, 0], end, flight, -drawn * (1 - age));
        const tail = addScaled([0, 0, 0], head, flight, -trail * Math.min(1, age * 4));
        position.setXYZ(slot * 2, ...head);
        position.setXYZ(slot * 2 + 1, ...tail);
        const sunHeight = dot(up, toSun);
        const dark = 1 - 0.92 * Math.min(1, Math.max(0, (sunHeight + 0.12) / 0.2));
        const magnitude = 0.7 + 0.9 * chance(slot, cycle, 6) ** 2;
        const bright = magnitude * dark * Math.min(1, age * 6, (1 - age) * 4);
        light.setX(slot * 2, bright);
        light.setX(slot * 2 + 1, bright * 0.15);
      }
    }
    lines.geometry.setDrawRange(0, slot * 2);
    position.needsUpdate = true;
    light.needsUpdate = true;
  });

  return <primitive object={lines} />;
}
