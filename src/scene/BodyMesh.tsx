import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { type Mesh, ShaderMaterial, SphereGeometry, Vector2, Vector3, Vector4 } from 'three';
import type { BodyView } from '@/app/BodyViews.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { dayBlur } from '@/app/weather.ts';
import { moonsOf } from '@/core/bodies/index.ts';
import { semiAxes } from '@/core/bodies/shape.ts';
import type { BodyAppearance } from '@/core/bodies/types.ts';
import { SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, applyTranspose, identity, multiply, type Mat3 } from '@/core/math/mat3.ts';
import { addScaled, distance, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import { MAX_OCCLUDERS, bodyFragment, bodyVertex } from '@/render/shaders/body.ts';
import { RingMesh } from '@/scene/RingMesh.tsx';
import { shapeGeometry } from '@/scene/shapes.ts';
import { surfaceMap } from '@/scene/textures.ts';
import { approach, createWeather, type Weather } from '@/scene/weather.ts';
import { useSettings } from '@/state/settings.ts';

const sphere = new SphereGeometry(1, 96, 64);
/** Three.js builds spheres around y; the body-fixed frame has its pole on z. */
sphere.rotateX(Math.PI / 2);
export { sphere as unitSphere };

const PATTERNS: Record<NonNullable<BodyAppearance['pattern']>, number> = {
  smooth: 0,
  cratered: 1,
  banded: 2,
};

/** Below this size on screen a body is a dot, and eclipses and maps cannot be seen. */
const DETAIL_PIXELS = 3;
/** The first power stations for street lighting opened in London and New York in 1882. */
const FIRST_CITY_LIGHTS = calendarToTdb(1882, 1, 1);
/** Sunlight bent through Earth's atmosphere turns the eclipsed Moon copper red. */
const COPPER = [0.24, 0.07, 0.03] as const;
/** The published maps are more colourful than what an eye would see. */
const NATURAL_CHROMA = 0.65;

/**
 * @param umbra light that still reaches the surface in the shadow of another body
 * @param weather clouds and storms that move, for the planets that have them
 */
export function createBodyMaterial(
  appearance: BodyAppearance,
  umbra: readonly [number, number, number] = [0, 0, 0],
  weather: Weather | null = null,
): ShaderMaterial {
  return new ShaderMaterial({
    defines: weather ? { [weather.define]: 1 } : {},
    vertexShader: bodyVertex,
    fragmentShader: bodyFragment,
    uniforms: {
      uMap: { value: null },
      uNightMap: { value: null },
      uReliefMap: { value: null },
      uCloudMap: { value: null },
      uRingMap: { value: null },
      uHasMap: { value: false },
      uHasNightMap: { value: false },
      uCityLights: { value: 1 },
      uHasReliefMap: { value: false },
      uHasCloudMap: { value: false },
      uCloudCover: { value: 1 },
      uHasRingMap: { value: false },
      uMapLod: { value: 0 },
      uMapGain: { value: 1 },
      uMapMean: { value: 0.5 },
      uMapContrast: { value: 1 },
      uMapTint: { value: new Vector3() },
      uMapChroma: { value: 1 },
      uPattern: { value: PATTERNS[appearance.pattern ?? 'smooth'] },
      uColor: { value: new Vector3(...appearance.color) },
      uSunPosition: { value: new Vector3(1, 0, 0) },
      uSunBody: { value: new Vector3(1, 0, 0) },
      uSunRadius: { value: 1 },
      uOccluders: { value: Array.from({ length: MAX_OCCLUDERS }, () => new Vector4()) },
      uUmbraColor: { value: new Vector3(...umbra) },
      uShadowScale: { value: 1 },
      uRingRadii: { value: new Vector2(1, 2) },
      uRadii: { value: new Vector3(1, 1, 1) },
      uAtmosphere: { value: new Vector3(...(appearance.atmosphere?.color ?? [0, 0, 0])) },
      uAtmosphereStrength: { value: appearance.atmosphere ? 0.7 : 0 },
      uPresence: { value: 1 },
      uDayMean: { value: 0 },
      ...weather?.uniforms,
    },
  });
}

/** Fills the uniform array with the moons or planet that could cast a shadow here. */
function updateOccluders(simulation: Simulation, view: BodyView, sun: Vec3, out: Vector4[]): void {
  const { body } = view;
  const neighbours = [...moonsOf(body.id)];
  if (body.kind === 'moon' && body.parent) {
    const parent = simulation.views.get(body.parent);
    if (parent) neighbours.push(parent.body);
  }
  const sunDistance = distance(sun, view.position);
  const candidates = neighbours
    .map((neighbour) => simulation.views.get(neighbour.id))
    .filter((other): other is BodyView => other?.available ?? false)
    .map((other) => {
      const offset = sub([0, 0, 0], other.position, view.position);
      const range = Math.hypot(...offset);
      // The shadow that arrives now left the other body a moment ago, when it was further back.
      const state = simulation.snapshot.get(other.body.id);
      const moved = apply([0, 0, 0], ICRF_TO_ECLIPTIC, state?.velocity ?? [0, 0, 0]);
      addScaled(offset, offset, moved, -range / SPEED_OF_LIGHT_KMS);
      return {
        offset,
        radius: other.body.radius.mean,
        range,
        sunward: distance(other.position, sun),
      };
    })
    .filter((c) => c.sunward < sunDistance)
    .sort((a, b) => b.radius / b.range - a.radius / a.range);
  out.forEach((slot, i) => {
    const c = candidates[i];
    if (c) slot.set(c.offset[0], c.offset[1], c.offset[2], c.radius);
    else slot.set(0, 0, 0, 0);
  });
}

export function BodyMesh({ id }: { id: string }) {
  const simulation = useSimulation();
  const view = simulation.views.get(id);
  if (!view) throw new Error(`Unknown body ${id}`);
  const mesh = useRef<Mesh>(null);
  const weather = useMemo(() => createWeather(id), [id]);
  const material = useMemo(
    () => createBodyMaterial(view.body.appearance, id === 'moon' ? COPPER : undefined, weather),
    [id, view, weather],
  );
  /** Body-fixed axes to ecliptic axes, shared with the rings. */
  const attitude = useMemo<{ matrix: Mat3 }>(() => ({ matrix: identity() }), []);
  const { appearance, rotation, radius } = view.body;
  const { rings } = appearance;

  useFrame((_, delta) => {
    const object = mesh.current;
    const sun = simulation.views.get('sun');
    if (!object || !sun) return;
    object.visible = view.presence > 0;
    if (!object.visible) return;

    if (rotation && !Number.isNaN(simulation.snapshot.tdb)) {
      const toIcrf = bodyToIcrf(rotation, simulation.snapshot.tdb, identity());
      attitude.matrix = multiply(ICRF_TO_ECLIPTIC, toIcrf);
    } else if (!rotation) {
      attitude.matrix = identity();
    }
    const m = attitude.matrix;
    const [x, y, z] = view.local;
    const shape = appearance.shape ? shapeGeometry(appearance.shape) : null;
    if (shape && object.geometry !== shape) {
      object.geometry = shape;
      material.defines.MEASURED_SHAPE = '';
      material.needsUpdate = true;
    }
    // A measured shape is in km already, the sphere has a radius of 1.
    const [a, b, c] = scale([0, 0, 0], shape ? [1, 1, 1] : semiAxes(radius), view.enlargement);
    object.matrix.set(
      ...[m[0] * a, m[1] * b, m[2] * c, x],
      ...[m[3] * a, m[4] * b, m[5] * c, y],
      ...[m[6] * a, m[7] * b, m[8] * c, z],
      ...[0, 0, 0, 1],
    );
    object.matrixWorldNeedsUpdate = true;

    const { uniforms } = material;
    const toSun = sub([0, 0, 0], sun.position, view.position);
    uniforms.uSunPosition.value.set(...toSun);
    uniforms.uSunBody.value.set(...applyTranspose([0, 0, 0], m, toSun)).normalize();
    uniforms.uSunRadius.value = sun.body.radius.mean;
    uniforms.uRadii.value.set(a, b, c);
    uniforms.uShadowScale.value = 1 / view.enlargement;
    uniforms.uPresence.value = view.presence;
    if (view.pixels < DETAIL_PIXELS) {
      for (const slot of uniforms.uOccluders.value) slot.set(0, 0, 0, 0);
      return;
    }

    const { toggles } = useSettings.getState();
    const { uDayMean } = uniforms;
    uDayMean.value = approach(uDayMean.value, dayBlur(simulation, id), delta);
    weather?.update(simulation, delta);
    updateOccluders(simulation, view, sun.position, uniforms.uOccluders.value);
    const map = appearance.texture ? surfaceMap(appearance.texture) : null;
    if (map) {
      uniforms.uMap.value = map.texture;
      uniforms.uHasMap.value = true;
      uniforms.uMapGain.value = map.gain;
      uniforms.uMapMean.value = map.mean;
      uniforms.uMapContrast.value = map.contrast;
      uniforms.uMapTint.value.set(...map.tint);
      uniforms.uMapChroma.value = toggles.strongColors ? map.chroma : NATURAL_CHROMA;
      uniforms.uMapLod.value = Math.max(
        0,
        Math.log2(map.width / (2 * Math.PI * view.pixels * simulation.views.samplesPerMark)),
      );
    }
    const night = appearance.nightTexture ? surfaceMap(appearance.nightTexture) : null;
    if (night) {
      uniforms.uNightMap.value = night.texture;
      uniforms.uHasNightMap.value = true;
      uniforms.uCityLights.value = simulation.snapshot.tdb >= FIRST_CITY_LIGHTS ? 1 : 0;
    }
    const relief = appearance.reliefTexture ? surfaceMap(appearance.reliefTexture) : null;
    if (relief) {
      uniforms.uReliefMap.value = relief.texture;
      uniforms.uHasReliefMap.value = true;
    }
    const clouds = appearance.cloudTexture ? surfaceMap(appearance.cloudTexture) : null;
    if (clouds) {
      uniforms.uCloudMap.value = clouds.texture;
      uniforms.uHasCloudMap.value = true;
      uniforms.uCloudCover.value = toggles.clouds ? 1 : 0;
    }
    const ringMap = rings?.texture ? surfaceMap(rings.texture) : null;
    if (ringMap && rings) {
      uniforms.uRingMap.value = ringMap.texture;
      uniforms.uHasRingMap.value = true;
      uniforms.uRingRadii.value.set(
        rings.innerRadius * view.enlargement,
        rings.outerRadius * view.enlargement,
      );
    }
  });

  return (
    <>
      <mesh
        ref={mesh}
        geometry={sphere}
        material={material}
        matrixAutoUpdate={false}
        frustumCulled={false}
      />
      {rings && <RingMesh view={view} rings={rings} attitude={attitude} />}
    </>
  );
}
