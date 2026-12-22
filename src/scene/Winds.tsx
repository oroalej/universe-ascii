import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { WindClock } from '@/app/WindClock.ts';
import { solarWindAxes, type WindView, windView } from '@/app/winds.ts';
import { sun } from '@/core/bodies/catalog/sun.ts';
import { AU_KM, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, identity, type Mat3, multiply } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import {
  AU_PER_DAY,
  bendFlow,
  FLOW_NOSE_AU,
  HELIOSPHERE_AXES,
  INTERSTELLAR_WIND,
  SOLAR_WIND,
  TAIL_SEEN_AU,
  terminationShockAt,
} from '@/core/physics/heliosphere.ts';
import {
  EARTH_RADIUS_KM,
  MAGNETOPAUSE_FLARE,
  MAGNETOPAUSE_NOSE,
  QUIET_WIND,
} from '@/core/physics/magnetosphere.ts';
import { rotationPeriodDays } from '@/core/physics/spin.ts';
import { flowAround, type Streamline, traceWind } from '@/core/physics/windFlow.ts';
import { grainFragment, grainVertex } from '@/render/shaders/winds.ts';
import { useSettings } from '@/state/settings.ts';

const MOST_GRAINS = 5200;
/** Three random numbers for each grain, the same on every visit (mulberry32). */
const random = (() => {
  let state = 20_261_222;
  return Float32Array.from({ length: MOST_GRAINS * 3 }, () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  });
})();
const [ONE, TWO, THREE] = [0, 1, 2];
const spread = (index: number, which: number): number => random[index * 3 + which];

/** Position along each axis of the wind in its own unit of length, and brightness. */
type Grain = [x: number, y: number, z: number, light: number];
type Flow = (index: number, days: number, out: Grain) => void;

interface Stream {
  part: keyof WindView;
  count: number;
  color: Vec3;
  clock: WindClock;
  flow: Flow;
  strength: number;
  /** Km per unit of length. */
  unit: number;
  /** Axes that the positions refer to, on ecliptic axes, and the body they start from. */
  axes: (simulation: Simulation) => Readonly<Mat3> | null;
  center: string;
}

/** Four streams from fixed places on the Sun, wound up by its rotation, and some wind all around. */
const SECTORS = 4;
const INNER_REACH_AU = 3.4;
/** The Sun turns once in about 25 days against the stars. */
const SUN_TURN_DAYS = rotationPeriodDays(sun.rotation ?? { model: 'earth' });

const betweenPlanets: Flow = (index, days, out) => {
  const inStream = index % 4 !== 0;
  const sector = index % SECTORS;
  const share = spread(index, TWO) - 0.5;
  const speed = inStream
    ? 400 + (sector % 2) * 250 + share * 40
    : SOLAR_WIND.slowest + spread(index, TWO) * (SOLAR_WIND.fastest - SOLAR_WIND.slowest);
  const perDay = speed * AU_PER_DAY;
  const life = INNER_REACH_AU / perDay;
  const age = (((days + spread(index, ONE) * life) % life) + life) % life;
  const r = age * perDay;
  // Every parcel flies straight out. The spiral appears because their source turns with the Sun.
  const place = inStream ? (sector + share * 0.5) / SECTORS : spread(index, THREE);
  const longitude = TAU * (place + (days - age) / SUN_TURN_DAYS);
  const height = (spread(index, THREE) * 2 - 1) * (inStream ? 0.16 : 1);
  const flat = Math.sqrt(1 - height * height);
  out[0] = r * flat * Math.cos(longitude);
  out[1] = r * flat * Math.sin(longitude);
  out[2] = r * height;
  out[3] = (inStream ? 1 : 0.55) * (1 - r / INNER_REACH_AU) ** 0.7;
};

const toTheEdge: Flow = (index, days, out) => {
  const longitude = TAU * spread(index, TWO);
  const height = spread(index, THREE) * 2 - 1;
  const flat = Math.sqrt(1 - height * height);
  const toward: Vec3 = [flat * Math.cos(longitude), flat * Math.sin(longitude), height];
  const perDay = SOLAR_WIND.speed * AU_PER_DAY;
  const life = terminationShockAt(toward) / perDay;
  const age = (((days + spread(index, ONE) * life) % life) + life) % life;
  const r = age * perDay;
  for (let axis = 0; axis < 3; axis++) out[axis] = r * toward[axis];
  out[3] = Math.min(1, r / 6);
};

/** Grains on a bundle of streamlines, all starting at the same rate. */
function along(lines: readonly Streamline[], step: number, light: Flow): Flow {
  const life = Math.max(...lines.map((line) => line.length - 2)) * step;
  return (index, days, out) => {
    const { points, length } = lines[index % lines.length];
    const at = ((((days + spread(index, ONE) * life) % life) + life) % life) / step;
    const i = Math.floor(at);
    if (i >= length - 1) {
      out.fill(0);
      return;
    }
    const part = at - i;
    const x = points[i * 2] * (1 - part) + points[i * 2 + 2] * part;
    const rho = points[i * 2 + 1] * (1 - part) + points[i * 2 + 3] * part;
    const angle = TAU * spread(index, TWO);
    out[0] = x;
    out[1] = rho * Math.cos(angle);
    out[2] = rho * Math.sin(angle);
    out[3] = Math.min(1, (length - 1 - at) / 40, at / 6);
    light(index, days, out);
  };
}

const LINES = 48;
const lineNumbers = Array.from({ length: LINES }, (_, i) => (i + 0.5) / LINES);

/** Where the picture of the tail ends, au. */
const TAIL_END = -1.4 * TAIL_SEEN_AU;

/** Takes grains off the plain flow and around the measured edges, and fades them down the tail. */
const bent =
  (inside: boolean): Flow =>
  (_, __, out) => {
    const r = Math.hypot(out[0], out[1], out[2]);
    if (r === 0) return;
    const toward: Vec3 = [out[0] / r, out[1] / r, out[2] / r];
    const moved = bendFlow(toward, r);
    for (let axis = 0; axis < 3; axis++) out[axis] = moved * toward[axis];
    if (inside && moved < terminationShockAt(toward)) out[3] = 0;
    out[3] *= Math.min(1, Math.max(0, 1 - out[0] / TAIL_END));
  };

/** The wind that the shock has slowed down, on its way into the tail. */
const heliosheath = (): Flow => {
  const step = 40;
  const field = flowAround(FLOW_NOSE_AU, SOLAR_WIND.sheathSpeed * AU_PER_DAY);
  // From inside the shock, which is closest at 74 au. The grains light up once they have passed it.
  const start = 70;
  const lines = lineNumbers.map((share) => {
    const cos = 1 - 2 * share;
    return traceWind(field, [start * cos, start * Math.sqrt(1 - cos * cos)], step, TAIL_END, 700);
  });
  return along(lines, step, bent(true));
};

/** The gas between the stars, which has to go around. */
const interstellar = (): Flow => {
  const step = 150;
  const field = flowAround(FLOW_NOSE_AU, INTERSTELLAR_WIND.speed * AU_PER_DAY);
  const lines = lineNumbers.map((share) =>
    traceWind(field, [430, 330 * Math.sqrt(share)], step, TAIL_END, 700),
  );
  return along(lines, step, bent(false));
};

/** Seconds of flight are counted in days, like every other time. */
const aroundTheEarth = (): Flow => {
  const step = 8 / SECONDS_PER_DAY;
  const speed = (QUIET_WIND.speed * SECONDS_PER_DAY) / EARTH_RADIUS_KM;
  const field = flowAround(MAGNETOPAUSE_NOSE, speed);
  const lines = lineNumbers.map((share) =>
    traceWind(field, [45, 42 * Math.sqrt(share)], step, -110, 700),
  );
  // The magnetopause opens a little wider than the surface that this flow goes around.
  const flare = 2 * MAGNETOPAUSE_FLARE - 1;
  return along(lines, step, (_, __, out) => {
    const cos = out[0] / Math.hypot(out[0], out[1], out[2]);
    const widening = Math.sqrt((1 + cos) / 2) ** -flare;
    for (let axis = 0; axis < 3; axis++) out[axis] *= widening;
  });
};

/** Axes of the Sun's equator, which the wind's spiral lies close to. */
const solarAxes = (): Mat3 =>
  sun.rotation ? multiply(ICRF_TO_ECLIPTIC, bodyToIcrf(sun.rotation, 0, identity())) : identity();

const createStreams = (): Stream[] => {
  const nose = () => HELIOSPHERE_AXES;
  const equator = solarAxes();
  const farOut = new WindClock(180);
  return [
    {
      ...{
        part: 'inner',
        count: MOST_GRAINS,
        color: [1, 0.66, 0.3],
        flow: betweenPlanets,
        unit: AU_KM,
      },
      ...{ clock: new WindClock(5), axes: () => equator, center: 'sun', strength: 0.7 },
    },
    {
      ...{ part: 'outer', count: 1500, color: [1, 0.7, 0.34], flow: toTheEdge, unit: AU_KM },
      ...{ clock: farOut, axes: nose, center: 'sun', strength: 1 },
    },
    {
      ...{ part: 'heliosphere', count: 3400, color: [1, 0.36, 0.24], unit: AU_KM },
      ...{ flow: heliosheath(), clock: farOut, axes: nose, center: 'sun', strength: 1 },
    },
    {
      ...{ part: 'heliosphere', count: 3000, color: [0.3, 0.55, 1], unit: AU_KM },
      ...{ flow: interstellar(), clock: farOut, axes: nose, center: 'sun', strength: 1 },
    },
    {
      ...{ part: 'shield', count: 2600, color: [1, 0.72, 0.36], unit: EARTH_RADIUS_KM },
      ...{ flow: aroundTheEarth(), clock: new WindClock(600 / SECONDS_PER_DAY) },
      ...{ axes: solarWindAxes, center: 'earth', strength: 1 },
    },
  ];
};

function createPoints({ count, color }: Stream): Points<BufferGeometry, ShaderMaterial> {
  const geometry = new BufferGeometry();
  const attribute = (size: number) =>
    new BufferAttribute(new Float32Array(count * size), size).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', attribute(3));
  geometry.setAttribute('aLight', attribute(1));
  const material = new ShaderMaterial({
    vertexShader: grainVertex,
    fragmentShader: grainFragment,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    uniforms: { uColor: { value: new Vector3(...color) }, uStrength: { value: 0 } },
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 1;
  return points;
}

const grain: Grain = [0, 0, 0, 0];

function move(points: Points, { flow, clock, count, unit }: Stream, m: Mat3, at: Vec3): void {
  const position = points.geometry.getAttribute('position');
  const light = points.geometry.getAttribute('aLight');
  const scaled = m.map((value) => value * unit) as Mat3;
  const moved: Vec3 = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    flow(i, clock.days, grain);
    const [x, y, z] = apply(moved, scaled, [grain[0], grain[1], grain[2]]);
    position.setXYZ(i, x + at[0], y + at[1], z + at[2]);
    light.setX(i, grain[3]);
  }
  position.needsUpdate = true;
  light.needsUpdate = true;
}

/** The solar wind, and the wind between the stars that it runs into. */
export function Winds() {
  const simulation = useSimulation();
  const streams = useMemo(
    () => createStreams().map((stream) => ({ stream, points: createPoints(stream) })),
    [],
  );
  const clocks = useMemo(() => new Set(streams.map(({ stream }) => stream.clock)), [streams]);

  useFrame((_, delta) => {
    const { toggles, motion } = useSettings.getState();
    const view = windView(simulation, toggles.solarWind && motion === null);
    for (const clock of clocks) clock.update(simulation, delta);
    for (const { stream, points } of streams) {
      const strength = view[stream.part];
      const center = simulation.views.get(stream.center);
      const axes = strength > 0 ? stream.axes(simulation) : null;
      points.visible = Boolean(axes && center);
      if (!axes || !center) continue;
      points.material.uniforms.uStrength.value = strength * stream.strength;
      move(points, stream, axes as Mat3, center.local);
    }
  });

  return (
    <>
      {streams.map(({ points }, index) => (
        <primitive key={index} object={points} />
      ))}
    </>
  );
}
