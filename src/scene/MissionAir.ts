import {
  BackSide,
  CustomBlending,
  type Data3DTexture,
  Matrix3,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
} from 'three';

import { bodyById } from '@/core/bodies/index.ts';
import { semiAxes } from '@/core/bodies/shape.ts';
import { DEG } from '@/core/constants.ts';
import { apply, applyTranspose, type Mat3, multiply, transpose } from '@/core/math/mat3.ts';
import { dot, normalize, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { airFragment, airVertex } from '@/render/shaders/air.ts';
import { uprightAt } from '@/scene/GroundPatch.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { randomVolume } from '@/render/noiseVolume.ts';

/** Clouds around a place: height in km, share of the sky, clumps per km, and how far their shadows reach, km. */
interface Weather {
  latitude: number;
  longitude: number;
  layers: readonly (readonly [number, number, number, number])[];
}

interface Air {
  /** Above this there is almost none, km. */
  top: number;
  /** Light scattered per km at the ground: red, green and blue. */
  air: Vec3;
  haze: Vec3;
  /** Heights over which the air and the haze thin out, and up to which the haze is even, km. */
  fall: readonly [number, number];
  hazeFlat: number;
  /** How much the haze scatters forwards, 0 to 1. */
  forward: number;
  /** Light from all sides that was scattered more than once, as a share of the sunlight. */
  around: Vec3;
  /** Share of the light that the haze throws back. It swallows the rest. */
  thrown: Vec3;
  /** Colour and strength of the light that a craft gets from the sky. */
  skylight: Readonly<Vec3>;
  /** How bright it is drawn with a high Sun, and in the twilight. */
  exposure: readonly [day: number, dusk: number];
}

const AIRS: Readonly<Record<string, Air>> = {
  // Bruneton and Neyret 2008, "Precomputed atmospheric scattering".
  earth: {
    ...{ top: 80, air: [5.8e-3, 13.5e-3, 33.1e-3], haze: [4e-3, 4e-3, 4e-3] },
    ...{ around: [0.12, 0.24, 0.5], thrown: [1, 1, 1] },
    ...{ fall: [8, 1.2], hazeFlat: 0, forward: 0.76, exposure: [13, 170] },
    skylight: [0.2, 0.25, 0.33],
  },
  // Its haze only gets a few times thicker from 150 km down to the ground (Tomasko et al. 2005). Colours after the
  // pictures of Huygens.
  titan: {
    ...{ top: 420, air: [0.2e-3, 0.4e-3, 0.9e-3], haze: [9e-3, 9e-3, 9e-3] },
    ...{ around: [1.35, 0.8, 0.29], thrown: [0.97, 0.62, 0.24] },
    ...{ fall: [40, 60], hazeFlat: 90, forward: 0.5, exposure: [15, 15] },
    skylight: [0.4, 0.24, 0.1],
  },
};

/** Clouds at the launch: NASA SP-4029, "Launch weather". Over the splashdown they were not written down. */
const LAUNCH_WEATHER: Weather = {
  ...{ latitude: 28.6084, longitude: -80.6041 },
  layers: [
    [0.73, 0.1, 0.55, 0.25],
    [4.57, 0.2, 0.3, 0.6],
    [9, 0.9, 0.06, 1],
  ],
};
const SEA_WEATHER: Weather = {
  ...{ latitude: 13.3, longitude: -169.15 },
  layers: [
    [0.7, 0.16, 0.4, 0.3],
    [5, 0.3, 0.12, 0.6],
    [9, 0.7, 0.05, 1],
  ],
};
/** For Artemis II the clouds are made up, here and at the splashdown. */
const WEATHERS: Readonly<Record<string, Partial<Record<string, Weather>>>> = {
  'apollo-11': { launch: LAUNCH_WEATHER, splashdown: SEA_WEATHER, recovery: SEA_WEATHER },
  'artemis-2': {
    launch: { ...LAUNCH_WEATHER, latitude: 28.627, longitude: -80.621 },
    splashdown: { ...SEA_WEATHER, latitude: 32.3, longitude: -117.8 },
    recovery: { ...SEA_WEATHER, latitude: 32.3, longitude: -117.8 },
  },
};

/** All of a craft and its smoke is inside, and the ground further away is not, in distances of the camera. */
const INSIDE = 2.2;
/** Whoever floats in the sea also sees a ship at this distance, km. */
const SHIP_KM = 2;
/** Heights of the camera between which it fades out, in radii of the body. */
const FADES = [0.35, 0.8] as const;

/** How much of the air is drawn at a height, radii. */
export const airStrength = (height: number): number => 1 - ramp(height, ...FADES);

/** Light on something inside of the air: from the sky, and what is left of that of the Sun. Heights in km. */
export function airLight(
  center: string,
  height: number,
  high: number,
): { sky: Vec3; sunTint: Vec3 } | null {
  const air = AIRS[center];
  if (!air) return null;
  const thick = Math.exp(-Math.max(0, height) / air.fall[0]);
  // The eye gets used to the twilight here too.
  const day = ramp(high, -0.2, 0.05);
  const low = (1 - ramp(high, 0, 0.3)) * thick;
  return {
    sky: scale([0, 0, 0], air.skylight, thick * day),
    sunTint: [1, 1 - 0.36 * low, 1 - 0.62 * low],
  };
}

const material = () =>
  new SceneMaterial({
    vertexShader: airVertex,
    fragmentShader: airFragment,
    side: BackSide,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: {
      ...{ uRadius: 1, uHeight: 1, uTop: 1, uHazeFlat: 0, uForward: 0, uExposure: 1 },
      ...{ uStrength: 1, uClouds: 0 },
      ...{ uUp: new Vector3(), uSun: new Vector3(), uAir: new Vector3(), uHaze: new Vector3() },
      ...{ uAround: new Vector3(), uThrown: new Vector3() },
      ...{ uFall: new Vector2(), uSite: new Matrix3(), uFromSite: new Vector3() },
      uLayers: LAUNCH_WEATHER.layers.map((layer) => new Vector4(...layer)),
      uRandom: null as Data3DTexture | null,
    },
  });

/** The sky of the Earth and of Titan, as seen from inside of it: blue, or orange, and dark above. */
export class MissionAir extends SceneLayer {
  // After the stars, and before the lines and whatever glows.
  readonly object = handPlaced(new Mesh(new SphereGeometry(1, 24, 16), material()), -5);

  update(): void {
    const { object, simulation } = this;
    object.visible = false;
    const { mission, views, snapshot, rig } = simulation;
    if (!mission.active) return;
    const { stage } = mission;
    const air = AIRS[stage.center];
    const body = bodyById(stage.center);
    const view = views.get(stage.center);
    const sun = views.get('sun');
    if (!air || !body || !view?.available || view.enlargement !== 1 || !sun) return;

    // The ground right below, on the flattened body.
    const axes = bodyAxes(body, snapshot.tdb);
    const radii = semiAxes(body.radius);
    const camera = scale([0, 0, 0], applyTranspose([0, 0, 0], axes, view.local), -1);
    const away = Math.hypot(...camera);
    const share = Math.hypot(...camera.map((value, k) => value / radii[k]));
    const radius = away / share;
    const height = Math.max(1e-4, away - radius);
    const uStrength = airStrength(height / radius);
    if (uStrength <= 0) return;
    object.visible = true;
    const { uniforms } = object.material;
    uniforms.uRandom.value ??= randomVolume();
    const up = scale([0, 0, 0], view.local, -1 / away);
    const toSun = normalize([0, 0, 0], sub([0, 0, 0], sun.position, view.position));
    const high = dot(up, toSun);
    const [day, dusk] = air.exposure;
    object.material.set({
      ...{ uRadius: radius, uHeight: height, uTop: air.top, uHazeFlat: air.hazeFlat },
      ...{ uForward: air.forward, uStrength },
      // The eye gets used to the twilight.
      uExposure: day * (dusk / day) ** (1 - ramp(high, -0.02, 0.25)),
      uAround: scale([0, 0, 0], air.around, ramp(high, -0.12, 0.3)),
      uThrown: air.thrown,
      ...{ uUp: up, uSun: toSun, uAir: air.air, uHaze: air.haze, uFall: air.fall },
    });
    this.layClouds(WEATHERS[mission.story.id]?.[stage.id], camera, axes, radii);
    // The nearest part of the ground is not hazy anyway.
    const least = stage.id === 'recovery' ? SHIP_KM : 0.33;
    const size = Math.min(Math.max(INSIDE * rig.distance, least), 5000);
    object.matrix.makeScale(size, size, size);
    object.matrixWorldNeedsUpdate = true;
  }

  private layClouds(
    weather: Weather | undefined,
    camera: Vec3,
    axes: Mat3,
    radii: Readonly<Vec3>,
  ): void {
    const { material } = this.object;
    material.set({ uClouds: weather && this.settings.toggles.clouds ? 1 : 0 });
    if (!weather) return;
    const site = uprightAt(
      Math.atan((radii[2] / radii[0]) * Math.tan(weather.latitude * DEG)),
      weather.longitude * DEG,
    );
    const place = apply([0, 0, 0], site, [0, 0, 1]).map((value, k) => value * radii[k]) as Vec3;
    const from = applyTranspose([0, 0, 0], site, sub([0, 0, 0], camera, place));
    material.uniforms.uSite.value.set(...multiply(transpose(site), transpose(axes)));
    material.set({ uFromSite: from });
    weather.layers.forEach((layer, i) => material.uniforms.uLayers.value[i].set(...layer));
  }
}
