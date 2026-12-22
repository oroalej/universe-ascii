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
import type { MappedStar, StarViews } from '@/app/StarViews.ts';
import { TAU } from '@/core/constants.ts';
import type { NearbyStar } from '@/core/stars/catalogue.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { dotVertex } from '@/render/shaders/blackHole.ts';
import { galaxyFragment } from '@/render/shaders/galaxy.ts';
import {
  mapLineFragment,
  mapLineVertex,
  trailFragment,
  trailVertex,
} from '@/render/shaders/stars.ts';
import { createMark, keepSize } from '@/scene/createMark.ts';
import { isBrightest, RING_RADII, TRAIL_YEARS } from '@/scene/starMarks.ts';
import { drawnStarColor } from '@/scene/starMaterials.ts';

const OVERLAY = {
  blending: AdditiveBlending,
  transparent: true,
  depthTest: false,
  depthWrite: false,
} as const;
const RING_STEPS = 180;
/** Light-years over which stems fade out. Stems for all the stars would hide the stars. */
const STEM_FADES = { from: 15, to: 17 };
const STEM_LIGHT = { star: 0.7, plane: 0.12 };
const TRAIL_LIGHT = 0.5;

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

const blank = (count: number): number[] => new Array<number>(count).fill(0);

/** From the closer and the brightest stars straight down, or up, to the plane of the circles. */
function createStems(map: readonly MappedStar[]) {
  const stemmed = map.filter(({ star }) => star.planets || star.luminosity > 0.2);
  const color = new Vector3(0.16, 0.26, 0.34);
  const lines = createLines(blank(stemmed.length * 6), blank(stemmed.length * 2), color);
  const update = () => {
    const places = lines.geometry.getAttribute('position');
    const lights = lines.geometry.getAttribute('aLight');
    stemmed.forEach(({ star, position }, i) => {
      const [x, y, z] = position.map((km) => km / LIGHT_YEAR_KM);
      const { from, to } = STEM_FADES;
      const near = Math.min(1, Math.max(0, (to - Math.hypot(x, y, z)) / (to - from)));
      const strength = isBrightest(star) ? 1 : near;
      places.setXYZ(2 * i, x, y, z);
      places.setXYZ(2 * i + 1, x, y, 0);
      lights.setX(2 * i, STEM_LIGHT.star * strength);
      lights.setX(2 * i + 1, STEM_LIGHT.plane * strength);
    });
    places.needsUpdate = true;
    lights.needsUpdate = true;
  };
  return { lines, update };
}

/** Behind each star, the way it came. */
function createTrails(map: readonly MappedStar[]) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(map.length * 6, 3));
  const colors = map.flatMap(({ star }) => [
    ...drawnStarColor(star.temperature).map((value) => value * lightOf(star) * TRAIL_LIGHT),
    ...[0, 0, 0],
  ]);
  geometry.setAttribute('aColor', new Float32BufferAttribute(colors, 3));
  const lines = new LineSegments(
    geometry,
    new ShaderMaterial({
      vertexShader: trailVertex,
      fragmentShader: trailFragment,
      uniforms: { uStrength: { value: 1 } },
      ...OVERLAY,
    }),
  );
  const update = () => {
    const places = geometry.getAttribute('position');
    map.forEach(({ position, velocity }, i) => {
      const [x, y, z] = position.map((km) => km / LIGHT_YEAR_KM);
      const [u, v, w] = velocity.map((km) => (km / LIGHT_YEAR_KM) * TRAIL_YEARS);
      places.setXYZ(2 * i, x, y, z);
      places.setXYZ(2 * i + 1, x - u, y - v, z - w);
    });
    places.needsUpdate = true;
  };
  return { lines, update };
}

/** From the Sun to the star that is next to it at the moment. */
function createTether(views: StarViews) {
  const lines = createLines(blank(6), [0.25, 1], new Vector3(0.75, 0.55, 0.2));
  const update = () => {
    const places = lines.geometry.getAttribute('position');
    const [x, y, z] = views.closest.position.map((km) => km / LIGHT_YEAR_KM);
    places.setXYZ(1, x, y, z);
    places.needsUpdate = true;
  };
  return { lines, update };
}

function createMap(views: StarViews) {
  const { map } = views;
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
  const moving = [createStems(map), createTrails(map), createTether(views)];
  const parts = [createRings(), ...moving.map(({ lines }) => lines), points, sun] as const;
  parts.forEach((object, i) => {
    object.frustumCulled = false;
    object.renderOrder = 5 + i;
    group.add(object);
  });
  const update = () => {
    for (const part of moving) part.update();
    const places = points.geometry.getAttribute('position');
    map.forEach(({ position }, i) => {
      const [x, y, z] = position.map((km) => km / LIGHT_YEAR_KM);
      places.setXYZ(i, x, y, z);
    });
    places.needsUpdate = true;
  };
  return { group, parts, update };
}

/** The stars around the Sun, each at its own place, with circles to read distances from. */
export function StarMap() {
  const simulation = useSimulation();
  const { starViews } = simulation;
  const { group, parts, update } = useMemo(() => createMap(starViews), [starViews]);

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
    update();
  });

  return <primitive object={group} />;
}
