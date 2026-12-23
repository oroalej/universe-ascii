import {
  BackSide,
  ClampToEdgeWrapping,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Mesh,
  RepeatWrapping,
  RGBAFormat,
  Vector2,
  Vector3,
} from 'three';
import type { AuroraData } from '@/app/AuroraModel.ts';
import { WindClock } from '@/app/WindClock.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { DAYS_PER_JULIAN_YEAR, SECONDS_PER_DAY } from '@/core/constants.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { normalize, sub } from '@/core/math/vec3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';
import { ovalEdges, sunMagneticLongitude, TYPICAL_KP } from '@/core/physics/aurora.ts';
import { AURORA_TOP_KM, auroraFragment, auroraVertex } from '@/render/shaders/aurora.ts';
import { GlowMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { unitSphere } from '@/scene/spheres.ts';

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

const createMaterial = (oval: DataTexture) =>
  new GlowMaterial({
    vertexShader: auroraVertex,
    fragmentShader: auroraFragment,
    side: BackSide,
    uniforms: {
      uTop: equatorial + AURORA_TOP_KM,
      uGround: equatorial,
      uCamera: new Vector3(),
      uSunBody: new Vector3(),
      uMagnetic: null as DataTexture | null,
      uMagneticSize: new Vector2(),
      uOval: oval,
      uSunLongitude: 0,
      uTime: 0,
      uStrength: 0,
      uStorm: 0,
    },
  });

/** The rings of light around both magnetic poles of the Earth. */
export class Auroras extends SceneLayer {
  private readonly clock = new WindClock(90 / SECONDS_PER_DAY);
  private readonly oval = dataTexture(OVAL_STEPS, 1);
  /** What the textures hold now. */
  private readonly drawn = { epoch: Number.NaN, kp: Number.NaN };
  readonly object = handPlaced(new Mesh(unitSphere, createMaterial(this.oval)), 1);

  update({ delta }: FrameState): void {
    const { simulation, clock, oval, drawn, object: mesh } = this;
    clock.update(simulation, delta);
    const view = simulation.views.get('earth');
    const sun = simulation.views.get('sun');
    const { aurora, snapshot } = simulation;
    mesh.visible = false;
    if (!this.settings.toggles.skyLights || !view?.available || !sun?.available) return;
    if (view.pixels < DETAIL_PIXELS || view.presence === 0) return;
    aurora.load();
    const { data } = aurora;
    if (!data) return;
    mesh.visible = true;

    const { index, record } = data;
    const { uniforms } = mesh.material;
    const [first, second] = index.epochs;
    const year = 2000 + snapshot.tdb / DAYS_PER_JULIAN_YEAR;
    const epoch = Math.min(index.epochs.length - 1, Math.max(0, (year - first) / (second - first)));
    uniforms.uMagnetic.value ??= dataTexture(index.columns, index.rows);
    uniforms.uMagneticSize.value.set(index.columns, index.rows);
    if (!(Math.abs(epoch - drawn.epoch) < 0.02)) {
      drawField(uniforms.uMagnetic.value, data, epoch);
      drawn.epoch = epoch;
    }
    const kp = record.smoothKpAt(snapshot.tdb) ?? TYPICAL_KP;
    if (!(Math.abs(kp - drawn.kp) < 0.02)) {
      drawOval(oval, kp);
      drawn.kp = kp;
    }

    const axes = bodyAxes(view.body, snapshot.tdb);
    const [x, y, z] = view.local;
    const k = view.enlargement;
    place(mesh, axes, [k, k, k * SQUEEZE], view.local);
    const camera = applyTranspose([0, 0, 0], axes, [-x / k, -y / k, -z / k]);
    const toSun = applyTranspose([0, 0, 0], axes, sub([0, 0, 0], sun.position, view.position));
    normalize(toSun, toSun);
    const dipole = index.dipoles[Math.round(epoch)];
    mesh.material.set({
      uCamera: [camera[0], camera[1], camera[2] / SQUEEZE],
      uSunBody: toSun,
      uSunLongitude: sunMagneticLongitude(dipole, toSun),
      uTime: clock.days * SECONDS_PER_DAY,
      uStorm: Math.min(1, Math.max(0, (kp - 3) / 5)),
      uStrength: (0.62 + 0.05 * kp) * view.presence,
    });
  }
}
