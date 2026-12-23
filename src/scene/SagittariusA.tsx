import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  LineSegments,
  Mesh,
  NoBlending,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { GALAXY_POSITION, galaxyParts } from '@/app/galaxy.ts';
import { cosmosParts } from '@/app/cosmosParts.ts';
import { detailNow } from '@/app/detail.ts';
import { GALAXY_CENTER } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { WindClock } from '@/app/WindClock.ts';
import { AU_KM, DEG, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import { createCrowd } from '@/core/galaxy/milkyWay.ts';
import {
  GRAVITATIONAL_RADIUS_KM,
  GRAVITATIONAL_SECONDS,
  phaseAt,
  placeOnOrbit,
  semiMajorAxis,
  sStars,
  TOWARDS_SUN,
} from '@/core/galaxy/sagittariusA.ts';
import { addScaled, cross, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import {
  dotVertex,
  holeFragment,
  holeVertex,
  orbitFragment,
  orbitVertex,
} from '@/render/shaders/blackHole.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import { galaxyFragment } from '@/render/shaders/galaxy.ts';
import { createMark, keepSize } from '@/scene/createMark.ts';

const OVERLAY = {
  blending: AdditiveBlending,
  transparent: true,
  depthTest: false,
  depthWrite: false,
} as const;

/**
 * Tilt of the glowing gas against our line of sight, degrees. Not measured: the Event Horizon
 * Telescope only found that more than 50 is unlikely. Flares go around clockwise as seen from here.
 */
const GAS_TILT = 30;
/** Minutes of the gas per second at most, so that it can be followed by eye. */
const FASTEST_MINUTES = 12;
const ORBIT_STEPS = 240;

function createOrbits() {
  const positions: number[] = [];
  const phases: number[] = [];
  const owners: number[] = [];
  const lights: number[] = [];
  const pairs: number[] = [];
  sStars.forEach((star, index) => {
    const first = positions.length / 3;
    // Long orbits only cross the picture, so they are fainter.
    const light = index === 0 ? 1.6 : Math.min(1, 2600 / semiMajorAxis(star));
    for (let i = 0; i <= ORBIT_STEPS; i++) {
      // Even steps in eccentric anomaly put more points into the sharp bends.
      const anomaly = (TAU * i) / ORBIT_STEPS;
      const phase = (anomaly - star.eccentricity * Math.sin(anomaly)) / TAU;
      positions.push(...placeOnOrbit(star, phase).map((km) => km / AU_KM));
      phases.push(phase);
      owners.push(index);
      lights.push(light);
      if (i > 0) pairs.push(first + i - 1, first + i);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aPhase', new Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aStar', new Float32BufferAttribute(owners, 1));
  geometry.setAttribute('aLight', new Float32BufferAttribute(lights, 1));
  geometry.setIndex(pairs);
  const lines = new LineSegments(
    geometry,
    new ShaderMaterial({
      defines: { STARS: sStars.length },
      vertexShader: orbitVertex,
      fragmentShader: orbitFragment,
      uniforms: { uNow: { value: sStars.map(() => 0) }, uStrength: { value: 1 } },
      ...OVERLAY,
    }),
  );
  const stars = createDots(
    new Float32Array(sStars.length * 3),
    sStars.flatMap((_, i) => (i === 0 ? [2.2, 1.7, 0.8] : [1.3, 1.5, 2])),
    sStars.map((_, i) => (i === 0 ? 6 : 4)),
  );
  const crowd = createCrowd();
  const others = createDots(
    crowd.positions.map((pc) => (pc * KPC_KM) / 1000 / AU_KM),
    crowd.colors,
    crowd.sizes,
  );
  const mark = createMark([0, 0, 0], [1.9, 2.3, 2.6], 36);
  [others, lines, stars, mark].forEach((object, i) => {
    object.frustumCulled = false;
    object.renderOrder = 20 + i;
  });
  return { lines, stars, others, mark };
}

function createDots(positions: Float32Array, colors: ArrayLike<number>, sizes: ArrayLike<number>) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new Float32BufferAttribute(Float32Array.from(colors), 3));
  geometry.setAttribute('aSize', new Float32BufferAttribute(Float32Array.from(sizes), 1));
  const dots = new Points(
    geometry,
    new ShaderMaterial({
      vertexShader: dotVertex,
      fragmentShader: galaxyFragment,
      uniforms: { uStrength: { value: 1 }, uLarger: { value: 1 } },
      ...OVERLAY,
    }),
  );
  keepSize(dots);
  return dots;
}

function createHole() {
  // The axis points away from us, turned by the tilt.
  const side = normalize([0, 0, 0], cross([0, 0, 0], [0, 0, 1], TOWARDS_SUN));
  const up = cross([0, 0, 0], TOWARDS_SUN, side);
  const axis = addScaled(
    [0, 0, 0],
    TOWARDS_SUN.map((value) => -value * Math.cos(GAS_TILT * DEG)) as Vec3,
    up,
    Math.sin(GAS_TILT * DEG),
  );
  const hole = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      vertexShader: holeVertex,
      fragmentShader: holeFragment,
      uniforms: {
        uEye: { value: new Vector3() },
        uAxis: { value: new Vector3(...axis) },
        uSide: { value: new Vector3(...side) },
        uTime: { value: 0 },
        uStrength: { value: 1 },
        uStride: { value: 1 },
        uRandom: { value: randomVolume() },
      },
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    }),
  );
  hole.frustumCulled = false;
  hole.renderOrder = 19;
  return hole;
}

/** The black hole at the centre of the Milky Way, and the stars around it where they are today. */
export function SagittariusA() {
  const simulation = useSimulation();
  const { lines, stars, others, mark } = useMemo(() => createOrbits(), []);
  const hole = useMemo(() => createHole(), []);
  const clock = useMemo(() => new WindClock(FASTEST_MINUTES / 1440), []);

  useFrame((_, delta) => {
    const parts = galaxyParts(simulation);
    const { milkyWay } = cosmosParts(simulation);
    const local = sub([0, 0, 0], GALAXY_POSITION, simulation.rig.position);
    const strengths = [
      [others, parts.crowd],
      [lines, parts.stars],
      [stars, parts.stars],
      [mark, simulation.rig.focusId === GALAXY_CENTER && milkyWay > 0.5 ? 1 - parts.hole : 0],
    ] as const;
    for (const [object, strength] of strengths) {
      object.visible = strength > 0;
      object.material.uniforms.uStrength.value = strength;
      object.position.set(local[0] / AU_KM, local[1] / AU_KM, local[2] / AU_KM);
    }
    if (stars.visible) {
      const { tdb } = simulation.snapshot;
      const places = stars.geometry.getAttribute('position');
      const now = lines.material.uniforms.uNow.value as number[];
      sStars.forEach((star, i) => {
        now[i] = phaseAt(star, tdb);
        const [x, y, z] = placeOnOrbit(star, now[i]);
        places.setXYZ(i, x / AU_KM, y / AU_KM, z / AU_KM);
      });
      places.needsUpdate = true;
    }
    hole.visible = parts.hole > 0;
    if (!hole.visible) return;
    clock.update(simulation, delta);
    const { uniforms } = hole.material;
    uniforms.uStride.value = 1 / detailNow().steps;
    uniforms.uEye.value.set(...local).multiplyScalar(-1 / GRAVITATIONAL_RADIUS_KM);
    uniforms.uTime.value = (clock.days * SECONDS_PER_DAY) / GRAVITATIONAL_SECONDS;
    uniforms.uStrength.value = parts.hole;
  });

  return (
    <>
      {[hole, others, lines, stars, mark].map((object) => (
        <primitive key={object.uuid} object={object} />
      ))}
    </>
  );
}
