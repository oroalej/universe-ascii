import { Group, LineSegments, Mesh, NoBlending, PlaneGeometry, Vector3 } from 'three';
import { cosmosParts } from '@/app/cosmosParts.ts';
import { detailNow } from '@/app/detail.ts';
import { GALAXY_CENTER, GALAXY_POSITION, galaxyParts } from '@/app/galaxy.ts';
import { WindClock } from '@/app/WindClock.ts';
import { AU_KM, DEG, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import type { ExampleStars } from '@/core/cosmos/exampleStars.ts';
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
import { addScaled, cross, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import {
  holeFragment,
  holeVertex,
  orbitFragment,
  orbitVertex,
} from '@/render/shaders/blackHole.ts';
import { GlowingPoints } from '@/scene/GlowingPoints.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { OverlayMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { PlaceMark } from '@/scene/PlaceMark.ts';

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
  return new LineSegments(
    geometryOf(
      {
        position: [positions, 3],
        aPhase: [phases, 1],
        aStar: [owners, 1],
        aLight: [lights, 1],
      },
      pairs,
    ),
    new OverlayMaterial({
      defines: { STARS: sStars.length },
      vertexShader: orbitVertex,
      fragmentShader: orbitFragment,
      uniforms: { uNow: sStars.map(() => 0), uStrength: 1 },
    }),
  );
}

/** The stars on the orbits. The first one, S2, stands out. */
const orbitingStars = (): ExampleStars => ({
  positions: new Float32Array(sStars.length * 3),
  colors: Float32Array.from(sStars.flatMap((_, i) => (i === 0 ? [2.2, 1.7, 0.8] : [1.3, 1.5, 2]))),
  sizes: Float32Array.from(sStars.map((_, i) => (i === 0 ? 6 : 4))),
});

/** The crowd around them, in au. */
function crowdOfStars(): ExampleStars {
  const { positions, colors, sizes } = createCrowd();
  return {
    positions: positions.map((pc) => (pc * KPC_KM) / 1000 / AU_KM),
    colors: Float32Array.from(colors),
    sizes: Float32Array.from(sizes),
  };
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
  return new Mesh(
    new PlaneGeometry(2, 2),
    new SceneMaterial({
      vertexShader: holeVertex,
      fragmentShader: holeFragment,
      uniforms: {
        uEye: new Vector3(),
        uAxis: new Vector3(...axis),
        uSide: new Vector3(...side),
        uTime: 0,
        uStrength: 1,
        uStride: 1,
        uRandom: randomVolume(),
      },
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    }),
  );
}

/** The black hole at the centre of the Milky Way, and the stars around it where they are today. */
export class SagittariusA extends SceneLayer {
  private readonly hole = alwaysDrawn(createHole(), 19);
  private readonly crowd = new GlowingPoints(crowdOfStars(), 20);
  private readonly orbits = alwaysDrawn(createOrbits(), 21);
  private readonly stars = new GlowingPoints(orbitingStars(), 22);
  private readonly mark = new PlaceMark([1.9, 2.3, 2.6], 36, 23);
  private readonly clock = new WindClock(FASTEST_MINUTES / 1440);
  readonly object = new Group().add(this.hole, this.crowd, this.orbits, this.stars, this.mark);

  update({ delta }: FrameState): void {
    const { simulation, hole, crowd, orbits, stars, mark, clock } = this;
    const parts = galaxyParts(simulation);
    const { milkyWay } = cosmosParts(simulation);
    const local = sub([0, 0, 0], GALAXY_POSITION, simulation.rig.position);
    const marked = simulation.rig.focusId === GALAXY_CENTER && milkyWay > 0.5;
    const strengths = [
      [crowd, parts.crowd],
      [orbits, parts.stars],
      [stars, parts.stars],
      [mark, marked ? 1 - parts.hole : 0],
    ] as const;
    for (const [object, strength] of strengths) {
      object.visible = strength > 0;
      object.material.uniforms.uStrength.value = strength;
      object.position.set(local[0] / AU_KM, local[1] / AU_KM, local[2] / AU_KM);
    }
    if (stars.visible) this.moveStars(simulation.snapshot.tdb);
    hole.visible = parts.hole > 0;
    if (!hole.visible) return;
    clock.update(simulation, delta);
    hole.material.set({
      uStride: 1 / detailNow().steps,
      uEye: scale([0, 0, 0], local, -1 / GRAVITATIONAL_RADIUS_KM),
      uTime: (clock.days * SECONDS_PER_DAY) / GRAVITATIONAL_SECONDS,
      uStrength: parts.hole,
    });
  }

  private moveStars(tdb: number): void {
    const places = this.stars.geometry.getAttribute('position');
    const { uNow } = this.orbits.material.uniforms;
    sStars.forEach((star, i) => {
      uNow.value[i] = phaseAt(star, tdb);
      const [x, y, z] = placeOnOrbit(star, uNow.value[i]);
      places.setXYZ(i, x / AU_KM, y / AU_KM, z / AU_KM);
    });
    places.needsUpdate = true;
  }
}
