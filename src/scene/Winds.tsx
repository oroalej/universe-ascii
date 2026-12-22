import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { WindClock } from '@/app/WindClock.ts';
import { shieldNow, shieldScale, solarWindAxes, windView } from '@/app/winds.ts';
import { sun } from '@/core/bodies/catalog/sun.ts';
import { AU_KM, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { identity, type Mat3, multiply } from '@/core/math/mat3.ts';
import { type SkyFunction, tabulate } from '@/core/math/sky.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import {
  AU_PER_DAY,
  bendFlow,
  edgeAt,
  FLOW_NOSE_AU,
  HELIOSPHERE_AXES,
  heliopauseBendAt,
  INTERSTELLAR_WIND,
  SOLAR_WIND,
  TAIL_SEEN_AU,
  usualEdges,
} from '@/core/physics/heliosphere.ts';
import {
  EARTH_RADIUS_KM,
  MAGNETOPAUSE_NOSE,
  MAGNETOPAUSE_FLARE,
  QUIET_WIND,
} from '@/core/physics/magnetosphere.ts';
import { isBare, obstacles } from '@/core/physics/planetFields.ts';
import { type ShieldedPlanet, usualShields } from '@/core/physics/planetShields.ts';
import { rotationPeriodDays } from '@/core/physics/spin.ts';
import { flowAround, type Streamline, traceWind } from '@/core/physics/windFlow.ts';
import {
  createGrains,
  type Flow,
  moveGrains,
  ONE,
  MOST_GRAINS,
  spread,
  THREE,
  TWO,
} from '@/scene/grains.ts';
import { useSettings } from '@/state/settings.ts';

interface Stream {
  part: 'inner' | 'outer' | 'heliosphere' | 'shield';
  count: number;
  color: Vec3;
  clock: WindClock;
  flow: Flow;
  strength: number;
  /** Km per unit of length. */
  unit: number;
  /** Axes that the positions refer to, on ecliptic axes, and the body they start from. */
  axes: (simulation: Simulation, center: string) => Readonly<Mat3> | null;
  /** The part around a shield moves to the planet that is in view, and takes its size. */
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

/** What the wind meets at the moment, set before every move of the grains. */
interface Surroundings {
  /** Of the two edges below. */
  date: number;
  shock: SkyFunction;
  heliopauseBend: SkyFunction;
  /** Size of the edge around the planet compared with its usual size, and how far it opens. */
  edge: { size: number; flare: number };
}
const around: Surroundings = {
  date: -Infinity,
  shock: usualEdges['termination-shock'],
  heliopauseBend: () => 1,
  edge: { size: 1, flare: MAGNETOPAUSE_FLARE },
};

/** Days after which the edges have moved by up to a fifth of an au. */
const EDGES_LAST = 15;

/** Thousands of grains ask for the edges in every frame, so they read them from a table. */
function findEdges(tdb: number): void {
  if (Math.abs(tdb - around.date) < EDGES_LAST) return;
  around.date = tdb;
  around.shock = tabulate(edgeAt('termination-shock', tdb), 45, 90);
  around.heliopauseBend = tabulate(heliopauseBendAt(tdb), 45, 90);
}

const toTheEdge: Flow = (index, days, out) => {
  const longitude = TAU * spread(index, TWO);
  const height = spread(index, THREE) * 2 - 1;
  const flat = Math.sqrt(1 - height * height);
  const toward: Vec3 = [flat * Math.cos(longitude), flat * Math.sin(longitude), height];
  const perDay = SOLAR_WIND.speed * AU_PER_DAY;
  // Long enough for the edge at its widest. A life that changed would throw every grain about.
  const life = (1.4 * usualEdges['termination-shock'](toward)) / perDay;
  const age = (((days + spread(index, ONE) * life) % life) + life) % life;
  const r = age * perDay;
  for (let axis = 0; axis < 3; axis++) out[axis] = r * toward[axis];
  out[3] = r < around.shock(toward) ? Math.min(1, r / 6) : 0;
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
    const moved = bendFlow(toward, r, around.heliopauseBend);
    for (let axis = 0; axis < 3; axis++) out[axis] = moved * toward[axis];
    if (inside && moved < around.shock(toward)) out[3] = 0;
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

/**
 * Past a planet, as large as the Earth and its shield. Seconds of flight are counted in days, like every
 * other time.
 */
const aroundAPlanet = (): Flow => {
  const step = 8 / SECONDS_PER_DAY;
  const speed = (QUIET_WIND.speed * SECONDS_PER_DAY) / EARTH_RADIUS_KM;
  const field = flowAround(MAGNETOPAUSE_NOSE, speed);
  const lines = lineNumbers.map((share) =>
    traceWind(field, [45, 42 * Math.sqrt(share)], step, -110, 700),
  );
  return along(lines, step, (_, __, out) => {
    const { size, flare } = around.edge;
    const cos = out[0] / Math.hypot(out[0], out[1], out[2]);
    // The magnetopause opens a little wider than the surface that this flow goes around.
    const widening = size * Math.sqrt((1 + cos) / 2) ** (1 - 2 * flare);
    for (let axis = 0; axis < 3; axis++) out[axis] *= widening;
  });
};

/** Size of what the wind goes around at a planet, compared with the Earth's shield. */
function hurdle(id: ShieldedPlanet): number {
  if (!isBare(id)) return shieldScale(id);
  const { shock } = usualShields[id];
  return (shieldScale(id) * obstacles[id]) / shock;
}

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
      ...{ flow: aroundAPlanet(), clock: new WindClock(600 / SECONDS_PER_DAY) },
      ...{ axes: solarWindAxes, center: 'earth', strength: 1 },
    },
  ];
};

/** The solar wind, and the wind between the stars that it runs into. */
export function Winds() {
  const simulation = useSimulation();
  const streams = useMemo(
    () => createStreams().map((stream) => ({ stream, points: createGrains(stream) })),
    [],
  );
  const clocks = useMemo(() => new Set(streams.map(({ stream }) => stream.clock)), [streams]);
  const passing = useMemo(
    () => streams.map(({ stream }) => stream).find(({ part }) => part === 'shield')!,
    [streams],
  );

  useFrame((_, delta) => {
    const { toggles, motion } = useSettings.getState();
    const view = windView(simulation, toggles.solarWind && motion === null);
    const { tdb } = simulation.snapshot;
    if (view.outer > 0 || view.heliosphere > 0) findEdges(tdb);
    const { near } = view;
    const size = near ? hurdle(near) : 1;
    for (const clock of clocks) clock.update(simulation, delta, clock === passing.clock ? size : 1);
    if (near) {
      passing.center = near;
      passing.unit = size * EARTH_RADIUS_KM;
      const { edge } = shieldNow(simulation, near) ?? {};
      const usual = usualShields[near].edge;
      around.edge =
        edge && usual
          ? { size: edge.nose / usual.nose, flare: edge.flare }
          : { size: 1, flare: MAGNETOPAUSE_FLARE };
    }
    for (const { stream, points } of streams) {
      const strength = view[stream.part];
      const center = simulation.views.get(stream.center);
      const axes = strength > 0 ? stream.axes(simulation, stream.center) : null;
      points.visible = Boolean(axes && center);
      if (!axes || !center) continue;
      points.material.uniforms.uStrength.value = strength * stream.strength;
      moveGrains(points, stream, stream.clock.days, axes as Mat3, center.local);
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
