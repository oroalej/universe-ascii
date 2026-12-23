import {
  DataTexture,
  FloatType,
  Matrix3,
  Mesh,
  NoBlending,
  PlaneGeometry,
  RGBAFormat,
  type Texture,
  Vector2,
  Vector3,
} from 'three';
import { detailNow } from '@/app/detail.ts';
import { MERGER_AXES, mergerView } from '@/app/merger.ts';
import { FIRST, holesAt, LENGTH_KM, modelRows, pairAt } from '@/core/gravity/firstWave.ts';
import { ECLIPTIC_TO_ICRF } from '@/core/math/frames.ts';
import { applyTranspose, multiply, transpose } from '@/core/math/mat3.ts';
import { scale } from '@/core/math/vec3.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import { holeVertex } from '@/render/shaders/blackHole.ts';
import { mergerFragment } from '@/render/shaders/merger.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { surfaceMap } from '@/scene/textures.ts';

function createMaterial() {
  const rows = modelRows();
  const model = new DataTexture(rows, rows.length / 4, 1, RGBAFormat, FloatType);
  model.needsUpdate = true;
  return new SceneMaterial({
    vertexShader: holeVertex,
    fragmentShader: mergerFragment,
    uniforms: {
      uModel: model,
      uRandom: randomVolume(),
      uFirst: FIRST,
      uTime: 0,
      uToOrbit: new Matrix3().set(...transpose(MERGER_AXES)),
      uToEquatorial: new Matrix3().set(...multiply(ECLIPTIC_TO_ICRF, MERGER_AXES)),
      uEye: new Vector3(),
      uHoles: [new Vector3(), new Vector3()],
      uMasses: new Vector2(),
      uSky: null as Texture | null,
      uSkyThere: 0,
      uStrength: 1,
      uSheet: 0,
      uGas: 1,
      uStride: 1,
      uApart: 1,
      uAngle: 0,
    },
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
  });
}

/** The two black holes of the first gravitational wave, the starlight they bend, and their waves. */
export class Merger extends SceneLayer {
  readonly object = alwaysDrawn(new Mesh(new PlaneGeometry(2, 2), createMaterial()), 19);

  update(): void {
    const { simulation, object: picture } = this;
    const view = mergerView(simulation);
    picture.visible = view !== null;
    if (!view) return;
    const { material } = picture;
    const { time, curtain } = simulation.mergerTime;
    const eye = applyTranspose([0, 0, 0], MERGER_AXES, view.offset);
    const pair = pairAt(time);
    const holes = holesAt(time);
    holes.forEach(({ place: at }, i) => material.uniforms.uHoles.value[i].set(...at));
    material.set({
      uEye: scale(eye, eye, 1 / LENGTH_KM),
      uTime: time,
      uStrength: view.strength * curtain,
      uSheet: view.sheet,
      uGas: this.settings.gas ? 1 : 0,
      uStride: 1 / detailNow().steps,
      uApart: pair.distance,
      uAngle: pair.angle,
      uMasses: holes.map(({ mass }) => mass),
    });
    const sky = surfaceMap('milky-way.webp');
    if (sky) material.set({ uSky: sky.texture, uSkyThere: 1 });
  }
}
