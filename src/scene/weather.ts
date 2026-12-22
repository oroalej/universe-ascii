import {
  ClampToEdgeWrapping,
  DataTexture,
  DataUtils,
  HalfFloatType,
  type IUniform,
  LinearFilter,
  RedFormat,
  Vector2,
  Vector4,
} from 'three';
import type { Simulation } from '@/app/Simulation.ts';
import { planets } from '@/core/bodies/catalog/planets.ts';
import { DEG, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import { direction } from '@/core/math/frames.ts';
import { RED_SPOT_TURN_DAYS, redSpotPlace, redSpotSize } from '@/core/weather/greatRedSpot.ts';
import { ramp } from '@/core/weather/interpolate.ts';
import { jupiterDrift } from '@/core/weather/jupiterWinds.ts';
import { parametricLatitude } from '@/core/weather/latitude.ts';
import { marsDustAt, MOST_DUST_CLOUDS } from '@/core/weather/marsDust.ts';
import {
  HEXAGON_LATITUDE,
  hexagonCorner,
  POLAR_RINGS,
  polarHaze,
  polarTurns,
} from '@/core/weather/saturnHexagon.ts';

/** What a planet's shader needs for clouds that move. */
export interface Weather {
  /** Picks the part of the shader, see render/shaders/weather.ts. */
  define: string;
  uniforms: Record<string, IUniform>;
  update: (simulation: Simulation, seconds: number) => void;
}

/** Share of the way to a new value closed per second, as an exponent. */
const EASE = 4;
/** Moves a value towards another one without a jump. */
export const approach = (value: number, target: number, seconds: number): number => {
  const next = value + (target - value) * (1 - Math.exp(-EASE * seconds));
  return Math.abs(target - next) < 0.002 ? target : next;
};

/** Where the spot is in the map, and half its size: measured in the picture, degrees. */
const SPOT_IN_MAP = { lon: -48.8, lat: -20, length: 8.6, height: 4.9 };
/** Longer, and the wind would draw the clouds out into threads. */
const FLOW_DAYS = 4;
/** Clock rates between which the streaming clouds stop, because they would only flicker. */
const FLOW_ENDS = { from: SECONDS_PER_DAY, to: 3 * SECONDS_PER_DAY };

/** Winds from the south pole to the north pole, radians per day. */
function windTexture(): DataTexture {
  const size = 512;
  const winds = Uint16Array.from({ length: size }, (_, i) =>
    DataUtils.toHalfFloat(jupiterDrift(((i + 0.5) / size - 0.5) * 180) * DEG),
  );
  const texture = new DataTexture(winds, size, 1, RedFormat, HalfFloatType);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function jupiterWeather(): Weather {
  const { lon, lat, length, height } = SPOT_IN_MAP;
  const uniforms = {
    uWinds: { value: windTexture() },
    uSpot: { value: new Vector4() },
    uSpotInMap: { value: new Vector4(lon, lat, length, height).multiplyScalar(DEG) },
    uSpotTurn: { value: TAU / RED_SPOT_TURN_DAYS },
    uFlowDays: { value: FLOW_DAYS },
    uFlowPhase: { value: 0 },
    uFlow: { value: 1 },
  };
  return {
    define: 'WEATHER_JUPITER',
    uniforms,
    update: ({ snapshot: { tdb }, clock }, seconds) => {
      const place = redSpotPlace(tdb);
      const size = redSpotSize(tdb);
      uniforms.uSpot.value
        .set(place.lon, place.lat, size.length / 2, size.height / 2)
        .multiplyScalar(DEG);
      const cycles = tdb / FLOW_DAYS;
      uniforms.uFlowPhase.value = cycles - Math.floor(cycles);
      const flow = 1 - ramp(FLOW_ENDS.from, FLOW_ENDS.to, Math.abs(clock.rate));
      uniforms.uFlow.value = approach(uniforms.uFlow.value, flow, seconds);
    },
  };
}

function saturnWeather(): Weather {
  const { corner, side } = HEXAGON_LATITUDE;
  const uniforms = {
    uCorner: { value: 0 },
    uHexagon: { value: new Vector2(90 - corner, 90 - side) },
    uRings: { value: POLAR_RINGS.map((lat) => new Vector2(90 - lat, 0)) },
    uHaze: { value: 0 },
  };
  return {
    define: 'WEATHER_SATURN',
    uniforms,
    update: ({ snapshot: { tdb } }) => {
      uniforms.uCorner.value = -hexagonCorner(tdb) * DEG;
      uniforms.uHaze.value = polarHaze(tdb);
      polarTurns(tdb).forEach((turns, i) => (uniforms.uRings.value[i].y = turns * TAU));
    },
  };
}

function marsWeather(): Weather {
  const { radius } = planets.find(({ id }) => id === 'mars')!;
  const uniforms = {
    uDustClouds: { value: Array.from({ length: MOST_DUST_CLOUDS }, () => new Vector4()) },
    uDustDepths: { value: new Array<number>(MOST_DUST_CLOUDS).fill(0) },
    uDustCount: { value: 0 },
    uDustVeil: { value: 0 },
    uDustChurn: { value: 0 },
  };
  return {
    define: 'WEATHER_MARS',
    uniforms,
    update: ({ snapshot: { tdb } }) => {
      const { clouds, veil } = marsDustAt(tdb);
      clouds.slice(0, MOST_DUST_CLOUDS).forEach(({ lat, lon, radius: reach, depth }, i) => {
        const [x, y, z] = direction(lon, parametricLatitude(lat, radius));
        uniforms.uDustClouds.value[i].set(x, y, z, reach * DEG);
        uniforms.uDustDepths.value[i] = depth;
      });
      uniforms.uDustCount.value = Math.min(clouds.length, MOST_DUST_CLOUDS);
      uniforms.uDustVeil.value = veil;
      // Starts over every 1,000 days, before the graphics card runs out of digits.
      uniforms.uDustChurn.value = tdb - 1000 * Math.floor(tdb / 1000);
    },
  };
}

const WEATHER: Record<string, () => Weather> = {
  jupiter: jupiterWeather,
  saturn: saturnWeather,
  mars: marsWeather,
};

/** The moving weather of a planet; null for the bodies that have none here. */
export const createWeather = (id: string): Weather | null => WEATHER[id]?.() ?? null;
