import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  LineSegments,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { galaxyParts } from '@/app/galaxy.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import type { MappedStar } from '@/app/StarViews.ts';
import { TAU } from '@/core/constants.ts';
import type { NearbyStar } from '@/core/stars/catalogue.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { dotVertex } from '@/render/shaders/blackHole.ts';
import { galaxyFragment } from '@/render/shaders/galaxy.ts';
import { mapLineFragment, mapLineVertex } from '@/render/shaders/stars.ts';
import { createMark, keepSize } from '@/scene/createMark.ts';
import { isBrightest, RING_RADII } from '@/scene/starMarks.ts';
import { drawnStarColor } from '@/scene/starMaterials.ts';

const OVERLAY = {
  blending: AdditiveBlending,
  transparent: true,
  depthTest: false,
  depthWrite: false,
} as const;
const RING_STEPS = 180;
/** Light-years. Stems for all the stars would hide the stars. */
const STEM_REACH = 16;

/** Points on the map stand for how much light a star gives off: from brown dwarfs to giants. */
const sizeOf = ({ luminosity }: NearbyStar): number =>
  Math.min(9, Math.max(1.4, 4.8 + 0.95 * Math.log10(luminosity)));
const lightOf = ({ luminosity }: NearbyStar): number =>
  Math.min(1.9, Math.max(0.4, 1.7 + 0.2 * Math.log10(luminosity)));

function createLines(positions: number[], lights: number[], color: Vector3): LineSegments {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aLight', new Float32BufferAttribute(lights, 1));
  return new LineSegments(
    geometry,
    new ShaderMaterial({
      vertexShader: mapLineVertex,
      fragmentShader: mapLineFragment,
      uniforms: { uStrength: { value: 1 }, uColor: { value: color } },
      ...OVERLAY,
    }),
  );
}

/** Circles around the Sun in the plane of the Earth's orbit. */
function createRings() {
  const positions: number[] = [];
  const lights: number[] = [];
  for (const radius of RING_RADII) {
    for (let i = 0; i < RING_STEPS; i++) {
      for (const step of [i, i + 1]) {
        const angle = (TAU * step) / RING_STEPS;
        positions.push(radius * Math.cos(angle), radius * Math.sin(angle), 0);
        lights.push(1);
      }
    }
  }
  return createLines(positions, lights, new Vector3(0.12, 0.3, 0.42));
}

/** From the closer and the brightest stars straight down, or up, to the plane of the circles. */
function createStems(map: readonly MappedStar[]) {
  const positions: number[] = [];
  const lights: number[] = [];
  for (const { star, position } of map) {
    const [x, y, z] = position.map((km) => km / LIGHT_YEAR_KM);
    const near = Math.hypot(x, y, z) < STEM_REACH;
    if (!isBrightest(star) && !(near && (star.planets || star.luminosity > 0.2))) continue;
    positions.push(x, y, z, x, y, 0);
    lights.push(0.7, 0.12);
  }
  return createLines(positions, lights, new Vector3(0.16, 0.26, 0.34));
}

function createMap(map: readonly MappedStar[]) {
  const geometry = new BufferGeometry();
  const colors = map.flatMap(({ star }) =>
    drawnStarColor(star.temperature).map((value) => value * lightOf(star)),
  );
  geometry.setAttribute('position', new Float32BufferAttribute(map.length * 3, 3));
  geometry.setAttribute('aColor', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute(
    'aSize',
    new Float32BufferAttribute(
      map.map(({ star }) => sizeOf(star)),
      1,
    ),
  );
  const points = new Points(
    geometry,
    new ShaderMaterial({
      vertexShader: dotVertex,
      fragmentShader: galaxyFragment,
      uniforms: { uStrength: { value: 1 }, uLarger: { value: 1 } },
      ...OVERLAY,
    }),
  );
  keepSize(points);
  const sun = createMark([0, 0, 0], [2.4, 2.0, 0.6], 18);
  const group = new Group();
  const parts = [createRings(), createStems(map), points, sun] as const;
  parts.forEach((object, i) => {
    object.frustumCulled = false;
    object.renderOrder = 5 + i;
    group.add(object);
  });
  return { group, points, parts };
}

/** The stars around the Sun, each at its own place, with circles to read distances from. */
export function StarMap() {
  const simulation = useSimulation();
  const { map } = simulation.starViews;
  const { group, points, parts } = useMemo(() => createMap(map), [map]);

  useFrame(() => {
    const { neighbours } = galaxyParts(simulation);
    group.visible = neighbours > 0;
    if (!group.visible) return;
    // One unit is a light-year. The map only shows from so far away that 32 bits are plenty.
    const [x, y, z] = simulation.rig.position.map((km) => -km / LIGHT_YEAR_KM);
    group.position.set(x, y, z);
    for (const { material } of parts) {
      (material as ShaderMaterial).uniforms.uStrength.value = neighbours;
    }
    const places = points.geometry.getAttribute('position');
    map.forEach(({ position }, i) => {
      const [a, b, c] = position.map((km) => km / LIGHT_YEAR_KM);
      places.setXYZ(i, a, b, c);
    });
    places.needsUpdate = true;
  });

  return <primitive object={group} />;
}
