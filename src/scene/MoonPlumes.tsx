import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  NormalBlending,
  type Object3D,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3,
  Vector4,
} from 'three';
import { groundAxes } from '@/app/landings.ts';
import {
  type ActiveMoon,
  enceladusActivity,
  pastPlanet,
  plumeStrength,
  sunFrom,
  tritonSunLatitude,
} from '@/app/plumes.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { bodyById } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { DEG, TAU } from '@/core/constants.ts';
import { dot, type Vec3 } from '@/core/math/vec3.ts';
import {
  flightSeconds,
  groundFrame,
  launchSpeed,
  leaning,
  pullOf,
} from '@/core/plumes/ballistics.ts';
import { geysers, grainSpeeds } from '@/core/plumes/enceladus.ts';
import { hotSpotLight, hotSpots, plumes, plumesAt } from '@/core/plumes/io.ts';
import { CLOUD_KM, COLUMN_KM, darkPlumes, tritonState, WIND_KMS } from '@/core/plumes/triton.ts';
import {
  cloudFragment,
  cloudVertex,
  columnFragment,
  columnVertex,
  geyserVertex,
  hotSpotVertex,
  ioVertex,
  MOST_PLUMES,
  puffFragment,
} from '@/render/shaders/plumes.ts';
import { spread } from '@/scene/grains.ts';
import { useSettings } from '@/state/settings.ts';

/** Grains for each plume on Io. */
const IO_GRAINS = 900;
/** Grains in the jets of Enceladus together, and around each of them. */
const JET_GRAINS = 9000;
const VEIL_GRAINS = 30;
/** Simulated seconds per second at which the grains still move at their true speed. */
const FASTEST: Record<ActiveMoon, number> = { io: 120, enceladus: 600, triton: 1200 };

const uniformsOf = (names: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(names).map(([name, value]) => [name, { value }]));

const steady = <T extends Object3D>(object: T, order: number): T => {
  object.matrixAutoUpdate = false;
  object.frustumCulled = false;
  object.renderOrder = order;
  return object;
};

type Puffs = Points<BufferGeometry, ShaderMaterial>;

/** Points of light, with one list of numbers for each attribute. */
function createPuffs(
  attributes: Record<string, { size: number; values: number[] }>,
  vertexShader: string,
  uniforms: Record<string, unknown>,
): Puffs {
  const geometry = new BufferGeometry();
  for (const [name, { size, values }] of Object.entries(attributes)) {
    geometry.setAttribute(name, new Float32BufferAttribute(values, size));
  }
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader: puffFragment,
    uniforms: uniformsOf({ uSun: new Vector3(1, 0, 0), uHalfHeight: 1, uLight: 0, ...uniforms }),
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const points = steady(new Points(geometry, material), 2);
  points.onBeforeRender = (renderer) => {
    const { height } = renderer.getRenderTarget() ?? renderer.domElement;
    material.uniforms.uHalfHeight.value = height / 2;
  };
  return points;
}

/** Random numbers for a grain, different for each `which`. */
const random = (grain: number, which: number): number =>
  spread((grain * 7 + which * 1733) % 5200, (grain + which) % 3);
/** Around 0, mostly between -1 and 1. */
const bell = (grain: number, which: number): number =>
  random(grain, which) + random(grain, which + 1) + random(grain, which + 2) - 1.5;

const onUnitBall = ({ radius }: BodyDefinition, ground: Vec3): number[] =>
  ground.map((value) => value / radius.mean);

function createIoPlumes(io: BodyDefinition): Puffs {
  const [vents, ups, seeds, indices]: number[][] = [[], [], [], []];
  /** Streams of grains that leave the vent side by side, which show as threads. */
  const THREADS = 26;
  plumes.forEach((plume, index) => {
    const { ground, up } = groundFrame(io.radius, plume);
    const vent = onUnitBall(io, ground);
    for (let i = 0; i < IO_GRAINS; i++) {
      const grain = index * IO_GRAINS + i;
      const loose = i % 3 === 0;
      const thread = Math.floor(random(grain, 1) * THREADS) + index * THREADS;
      // Giants open out like an umbrella. The others have a dense column in the middle.
      const share = loose ? random(grain, 2) : random(thread, 3);
      const lean = 54 * DEG * share ** (plume.giant ? 0.55 : 0.85) + bell(grain, 4) * 0.03;
      const way = (loose ? random(grain, 5) : (thread % THREADS) / THREADS) * TAU;
      vents.push(...vent);
      ups.push(...up);
      seeds.push(
        ...[Math.max(0.005, lean), way + bell(grain, 6) * 0.09, random(grain, 7)],
        loose ? 0.24 : 0.09,
      );
      indices.push(index);
    }
  });
  return createPuffs(
    {
      position: { size: 3, values: vents },
      aUp: { size: 3, values: ups },
      aSeed: { size: 4, values: seeds },
      aPlume: { size: 1, values: indices },
    },
    ioVertex,
    {
      uPlumes: Array.from({ length: MOST_PLUMES }, () => new Vector4()),
      uFlights: new Array<number>(MOST_PLUMES).fill(0),
    },
  );
}

const createHotSpots = (io: BodyDefinition): Puffs =>
  createPuffs(
    {
      position: {
        size: 3,
        values: hotSpots.flatMap((spot) => onUnitBall(io, groundFrame(io.radius, spot).ground)),
      },
      aLight: { size: 1, values: hotSpots.map(() => 0) },
    },
    hotSpotVertex,
    {},
  );

function createGeysers(enceladus: BodyDefinition): Puffs {
  const [vents, ups, leans, seeds]: number[][] = [[], [], [], []];
  const pull = pullOf(enceladus);
  // A few outshine the rest.
  const shares = geysers.map((_, index) => 0.06 + random(index, 23) ** 5);
  const total = shares.reduce((sum, share) => sum + share, 0);
  let grain = 0;
  geysers.forEach((geyser, index) => {
    const frame = groundFrame(enceladus.radius, geyser);
    const vent = onUnitBall(enceladus, frame.ground);
    /** Grains that leave within some degrees of a direction. */
    const add = (count: number, zenith: number, width: number, light: number) => {
      const lean = leaning(frame, zenith, geyser.azimuth);
      for (const speed of grainSpeeds(pull, count)) {
        grain++;
        const off = leaning(frame, 90, random(grain, 1) * 360);
        const turn = Math.tan(bell(grain, 2) * width * DEG);
        const direction = lean.map((value, axis) => value + off[axis] * turn);
        const size = Math.hypot(...direction);
        vents.push(...vent);
        ups.push(...frame.up);
        leans.push(...direction.map((value) => value / size));
        seeds.push(speed, random(grain, 5), light);
      }
    };
    // Narrow jets, in a veil that comes out of the whole crack.
    add(Math.round((JET_GRAINS * shares[index]) / total), geyser.zenith, 1.6, 0.2);
    add(VEIL_GRAINS, 0.4 * geyser.zenith, 14, 0.045);
  });
  return createPuffs(
    {
      position: { size: 3, values: vents },
      aUp: { size: 3, values: ups },
      aLean: { size: 3, values: leans },
      aSeed: { size: 3, values: seeds },
    },
    geyserVertex,
    { uTime: 0 },
  );
}

/** Runs from 0 to 1 along x. */
const ribbon = new PlaneGeometry(1, 2, 60, 8).translate(0.5, 0, 0);
const pipe = new CylinderGeometry(1, 1.4, 1, 10, 1, true).translate(0, 0.5, 0);

function createDarkPlumes(triton: BodyDefinition) {
  const { mean } = triton.radius;
  const group = steady(new Group(), 1);
  const materials = darkPlumes.flatMap((plume, index) => {
    const { up, east } = groundFrame(triton.radius, plume);
    const shared = {
      ...{ uUp: new Vector3(...up), uEast: new Vector3(...east), uSun: new Vector3(1, 0, 0) },
      ...{ uStrength: 0, uDrift: 0, uSeed: 3.1 + index * 5.7 },
      ...{ uLength: CLOUD_KM / mean, uHeight: COLUMN_KM.height / mean },
      uWidth: COLUMN_KM.radius / mean,
    };
    const create = (vertexShader: string, fragmentShader: string, shadow: number) =>
      new ShaderMaterial({
        ...{ vertexShader, fragmentShader, uniforms: uniformsOf({ ...shared, uShadow: shadow }) },
        ...{ blending: NormalBlending, side: DoubleSide, transparent: true, depthWrite: false },
        forceSinglePass: true,
      });
    const parts = [
      new Mesh(ribbon, create(cloudVertex, cloudFragment, 1)),
      new Mesh(pipe, create(columnVertex, columnFragment, 0)),
      new Mesh(ribbon, create(cloudVertex, cloudFragment, 0)),
    ];
    parts.forEach((part, order) => group.add(steady(part, 1 + order * 0.1)));
    return parts.map(({ material }) => material);
  });
  return { group, materials };
}

/** Puts something on a moon, on the axes that turn with it. One unit is its mean radius. */
function settle(object: Object3D, { views, snapshot }: Simulation, id: ActiveMoon): void {
  const { body, local, enlargement } = views.get(id)!;
  const size = body.radius.mean * enlargement;
  const [a, b, c, d, e, f, g, h, i] = groundAxes(body, snapshot.tdb).map((value) => value * size);
  const [x, y, z] = local;
  for (const part of object instanceof Group ? object.children : [object]) {
    part.matrix.set(a, b, c, x, d, e, f, y, g, h, i, z, 0, 0, 0, 1);
    part.matrixWorldNeedsUpdate = true;
  }
}

/** Volcanoes on Io, and geysers on Enceladus and Triton. */
export function MoonPlumes() {
  const simulation = useSimulation();
  const parts = useMemo(() => {
    const [io, enceladus, triton] = [bodyById('io')!, bodyById('enceladus')!, bodyById('triton')!];
    return {
      volcanoes: createIoPlumes(io),
      hotSpots: createHotSpots(io),
      geysers: createGeysers(enceladus),
      dark: createDarkPlumes(triton),
      pulls: { io: pullOf(io), enceladus: pullOf(enceladus) },
      flights: plumes.map((_, index) => random(index, 11) * 40),
      seconds: { enceladus: 40_000, triton: 0 },
    };
  }, []);

  useFrame((_, delta) => {
    const { toggles, motion } = useSettings.getState();
    const { snapshot, clock } = simulation;
    const { tdb } = snapshot;
    const shown = toggles.skyLights && motion === null && !Number.isNaN(tdb);
    const strengthOf = (id: ActiveMoon) => (shown ? plumeStrength(simulation, id) : 0);
    /** Simulated seconds that go by, no faster than the eye can follow. */
    const passing = (id: ActiveMoon) => {
      const rate = clock.playing ? clock.rate : 0;
      return Math.min(delta, 0.1) * Math.sign(rate) * Math.min(Math.abs(rate), FASTEST[id]);
    };

    const { volcanoes, hotSpots: glowing, geysers: ice, dark, pulls, flights, seconds } = parts;
    const io = strengthOf('io');
    volcanoes.visible = glowing.visible = io > 0;
    if (io > 0) {
      const sun = sunFrom(simulation, 'io');
      const past = pastPlanet(simulation, 'io');
      const { uniforms } = volcanoes.material;
      const passed = passing('io');
      plumesAt(tdb).forEach(({ height, reach, strength, plume }, index) => {
        const speed = launchSpeed(pulls.io, height);
        flights[index] += passed / flightSeconds(pulls.io, speed);
        uniforms.uFlights.value[index] = flights[index];
        const [high, far] = [height / pulls.io.radius, reach / pulls.io.radius];
        // It grows and sinks as it starts and dies down.
        const size = 0.4 + 0.6 * strength;
        uniforms.uPlumes.value[index].set(high * size, far * size, strength, plume.giant ? 1 : 0);
      });
      uniforms.uSun.value.set(...sun);
      uniforms.uLight.value = io * (0.08 + 0.92 * past);
      settle(volcanoes, simulation, 'io');

      const light = glowing.geometry.getAttribute('aLight');
      hotSpots.forEach((spot, index) => light.setX(index, hotSpotLight(spot, index, tdb)));
      light.needsUpdate = true;
      // In the shadow of Jupiter all of Io is as dark as at night.
      glowing.material.uniforms.uSun.value.set(...(sun.map((value) => value * past) as Vec3));
      glowing.material.uniforms.uLight.value = io;
      settle(glowing, simulation, 'io');
    }

    const enceladus = strengthOf('enceladus');
    ice.visible = enceladus > 0;
    if (enceladus > 0) {
      const { gm, radius } = pulls.enceladus;
      seconds.enceladus += passing('enceladus');
      const { uniforms } = ice.material;
      uniforms.uTime.value = seconds.enceladus / Math.sqrt(radius ** 3 / gm);
      uniforms.uSun.value.set(...sunFrom(simulation, 'enceladus'));
      const past = pastPlanet(simulation, 'enceladus');
      // Four times the ice does not fit into the brightness of a screen, so it is drawn as twice.
      const light = Math.sqrt(enceladusActivity(simulation));
      uniforms.uLight.value = enceladus * light * (0.05 + 0.95 * past);
      settle(ice, simulation, 'enceladus');
    }

    const triton = strengthOf('triton');
    const seen = triton > 0 && tritonState(tdb, tritonSunLatitude(simulation)) !== 'unlikely';
    dark.group.visible = seen;
    if (seen) {
      seconds.triton += passing('triton');
      const sun = sunFrom(simulation, 'triton');
      for (const { uniforms } of dark.materials) {
        uniforms.uDrift.value = (seconds.triton * WIND_KMS) / CLOUD_KM;
        uniforms.uSun.value.set(...sun);
        // They need the Sun to be seen at all.
        const { x, y, z } = uniforms.uUp.value as Vector3;
        uniforms.uStrength.value = triton * (dot([x, y, z], sun) > -0.1 ? 1 : 0);
      }
      settle(dark.group, simulation, 'triton');
    }
  });

  return (
    <>
      <primitive object={parts.hotSpots} />
      <primitive object={parts.volcanoes} />
      <primitive object={parts.geysers} />
      <primitive object={parts.dark.group} />
    </>
  );
}
