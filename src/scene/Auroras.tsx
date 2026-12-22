import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  AdditiveBlending,
  BackSide,
  ClampToEdgeWrapping,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Mesh,
  RepeatWrapping,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { AuroraData } from '@/app/AuroraModel.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { WindClock } from '@/app/WindClock.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { DAYS_PER_JULIAN_YEAR, SECONDS_PER_DAY } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { applyTranspose, identity, multiply } from '@/core/math/mat3.ts';
import { normalize, sub } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import { ovalEdges, sunMagneticLongitude, TYPICAL_KP } from '@/core/physics/aurora.ts';
import { AURORA_TOP_KM, auroraFragment, auroraVertex } from '@/render/shaders/aurora.ts';
import { unitSphere } from '@/scene/BodyMesh.tsx';
import { useSettings } from '@/state/settings.ts';

/** Smaller than this on screen, the rings would only blur into the Earth. */
const DETAIL_PIXELS = 6;
const OVAL_STEPS = 96;
const { equatorial, polar } = bodyById('earth')!.radius;
const SQUEEZE = polar / equatorial;
const half = DataUtils.toHalfFloat;

function dataTexture(width: number, height: number): DataTexture {
  const texture = new DataTexture(
    new Uint16Array(width * height * 4),
    width,
    height,
    RGBAFormat,
    HalfFloatType,
  );
  texture.wrapS = RepeatWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  return texture;
}

/** The magnetic field as it was in some year, between two of the maps. */
function drawField(texture: DataTexture, { index, maps }: AuroraData, epoch: number): void {
  const size = index.rows * index.columns;
  const before = Math.min(index.epochs.length - 2, Math.floor(epoch));
  const [from, to] = [before * size * 3, (before + 1) * size * 3];
  const share = epoch - before;
  const image = texture.image.data as Uint16Array;
  for (let i = 0; i < size; i++) {
    for (let axis = 0; axis < 3; axis++) {
      const at = i * 3 + axis;
      const value = maps[from + at] * (1 - share) + maps[to + at] * share;
      image[i * 4 + axis] = half(value / 32_767);
    }
  }
  texture.needsUpdate = true;
}

function drawOval(texture: DataTexture, kp: number): void {
  const image = texture.image.data as Uint16Array;
  for (let i = 0; i < OVAL_STEPS; i++) {
    const { inner, outer, glow } = ovalEdges(kp, ((i + 0.5) / OVAL_STEPS) * 24);
    image.set([half(inner), half(outer), half(glow), 0], i * 4);
  }
  texture.needsUpdate = true;
}

/** The rings of light around both magnetic poles of the Earth. */
export function Auroras() {
  const simulation = useSimulation();
  const clock = useMemo(() => new WindClock(90 / SECONDS_PER_DAY), []);
  const oval = useMemo(() => dataTexture(OVAL_STEPS, 1), []);
  /** What the textures hold now. */
  const drawn = useMemo(() => ({ epoch: Number.NaN, kp: Number.NaN }), []);
  const mesh = useMemo(() => {
    const material = new ShaderMaterial({
      vertexShader: auroraVertex,
      fragmentShader: auroraFragment,
      blending: AdditiveBlending,
      side: BackSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTop: { value: equatorial + AURORA_TOP_KM },
        uGround: { value: equatorial },
        uCamera: { value: new Vector3() },
        uSunBody: { value: new Vector3() },
        uMagnetic: { value: null as DataTexture | null },
        uMagneticSize: { value: new Vector2() },
        uOval: { value: oval },
        uSunLongitude: { value: 0 },
        uTime: { value: 0 },
        uStrength: { value: 0 },
        uStorm: { value: 0 },
      },
    });
    const object = new Mesh(unitSphere, material);
    object.matrixAutoUpdate = false;
    object.frustumCulled = false;
    object.visible = false;
    object.renderOrder = 1;
    return object;
  }, [oval]);

  useFrame((_, delta) => {
    clock.update(simulation, delta);
    const view = simulation.views.get('earth');
    const sun = simulation.views.get('sun');
    const { aurora, snapshot } = simulation;
    mesh.visible = false;
    if (!useSettings.getState().toggles.skyLights || !view?.available || !sun?.available) return;
    if (view.pixels < DETAIL_PIXELS || view.presence === 0) return;
    aurora.load();
    const { data } = aurora;
    const { rotation } = view.body;
    if (!data || !rotation) return;
    mesh.visible = true;

    const { index, record } = data;
    const { uniforms } = mesh.material;
    const [first, second] = index.epochs;
    const year = 2000 + snapshot.tdb / DAYS_PER_JULIAN_YEAR;
    const epoch = Math.min(index.epochs.length - 1, Math.max(0, (year - first) / (second - first)));
    if (!uniforms.uMagnetic.value) {
      uniforms.uMagnetic.value = dataTexture(index.columns, index.rows);
      uniforms.uMagneticSize.value.set(index.columns, index.rows);
    }
    if (!(Math.abs(epoch - drawn.epoch) < 0.02)) {
      drawField(uniforms.uMagnetic.value, data, epoch);
      drawn.epoch = epoch;
    }
    const kp = record.smoothKpAt(snapshot.tdb) ?? TYPICAL_KP;
    if (!(Math.abs(kp - drawn.kp) < 0.02)) {
      drawOval(oval, kp);
      drawn.kp = kp;
    }

    const axes = multiply(ICRF_TO_ECLIPTIC, bodyToIcrf(rotation, snapshot.tdb, identity()));
    const [x, y, z] = view.local;
    const k = view.enlargement;
    mesh.matrix.set(
      ...[axes[0] * k, axes[1] * k, axes[2] * k * SQUEEZE, x],
      ...[axes[3] * k, axes[4] * k, axes[5] * k * SQUEEZE, y],
      ...[axes[6] * k, axes[7] * k, axes[8] * k * SQUEEZE, z],
      ...[0, 0, 0, 1],
    );
    mesh.matrixWorldNeedsUpdate = true;
    const camera = applyTranspose([0, 0, 0], axes, [-x / k, -y / k, -z / k]);
    uniforms.uCamera.value.set(camera[0], camera[1], camera[2] / SQUEEZE);
    const toSun = applyTranspose([0, 0, 0], axes, sub([0, 0, 0], sun.position, view.position));
    normalize(toSun, toSun);
    uniforms.uSunBody.value.set(...toSun);
    const dipole = index.dipoles[Math.round(epoch)];
    uniforms.uSunLongitude.value = sunMagneticLongitude(dipole, toSun);
    uniforms.uTime.value = clock.days * SECONDS_PER_DAY;
    uniforms.uStorm.value = Math.min(1, Math.max(0, (kp - 3) / 5));
    uniforms.uStrength.value = (0.62 + 0.05 * kp) * view.presence;
  });

  return <primitive object={mesh} />;
}
