import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  DataTexture,
  FloatType,
  Matrix3,
  Mesh,
  NoBlending,
  PlaneGeometry,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { detailNow } from '@/app/detail.ts';
import { MERGER_AXES, mergerView } from '@/app/merger.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { FIRST, holesAt, LENGTH_KM, modelRows, pairAt } from '@/core/gravity/firstWave.ts';
import { ECLIPTIC_TO_ICRF } from '@/core/math/frames.ts';
import { applyTranspose, multiply, transpose } from '@/core/math/mat3.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import { holeVertex } from '@/render/shaders/blackHole.ts';
import { mergerFragment } from '@/render/shaders/merger.ts';
import { surfaceMap } from '@/scene/textures.ts';
import { useSettings } from '@/state/settings.ts';

function createPicture() {
  const rows = modelRows();
  const model = new DataTexture(rows, rows.length / 4, 1, RGBAFormat, FloatType);
  model.needsUpdate = true;
  const mesh = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      vertexShader: holeVertex,
      fragmentShader: mergerFragment,
      uniforms: {
        uModel: { value: model },
        uRandom: { value: randomVolume() },
        uFirst: { value: FIRST },
        uTime: { value: 0 },
        uToOrbit: { value: new Matrix3().set(...transpose(MERGER_AXES)) },
        uToEquatorial: { value: new Matrix3().set(...multiply(ECLIPTIC_TO_ICRF, MERGER_AXES)) },
        uEye: { value: new Vector3() },
        uHoles: { value: [new Vector3(), new Vector3()] },
        uMasses: { value: new Vector2() },
        uSky: { value: null },
        uSkyThere: { value: 0 },
        uStrength: { value: 1 },
        uSheet: { value: 0 },
        uGas: { value: 1 },
        uStride: { value: 1 },
        uApart: { value: 1 },
        uAngle: { value: 0 },
      },
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 19;
  return mesh;
}

/** The two black holes of the first gravitational wave, the starlight they bend, and their waves. */
export function Merger() {
  const simulation = useSimulation();
  const picture = useMemo(() => createPicture(), []);

  useFrame(() => {
    const view = mergerView(simulation);
    picture.visible = view !== null;
    if (!view) return;
    const { uniforms } = picture.material;
    const { time, curtain } = simulation.mergerTime;
    const [x, y, z] = applyTranspose([0, 0, 0], MERGER_AXES, view.offset);
    uniforms.uEye.value.set(x, y, z).divideScalar(LENGTH_KM);
    uniforms.uTime.value = time;
    uniforms.uStrength.value = view.strength * curtain;
    uniforms.uSheet.value = view.sheet;
    uniforms.uGas.value = useSettings.getState().gas ? 1 : 0;
    uniforms.uStride.value = 1 / detailNow().steps;
    const pair = pairAt(time);
    uniforms.uApart.value = pair.distance;
    uniforms.uAngle.value = pair.angle;
    const holes = holesAt(time);
    holes.forEach(({ place }, i) => uniforms.uHoles.value[i].set(...place));
    uniforms.uMasses.value.set(holes[0].mass, holes[1].mass);
    const sky = surfaceMap('milky-way.webp');
    uniforms.uSkyThere.value = sky ? 1 : 0;
    if (sky) uniforms.uSky.value = sky.texture;
  });

  return <primitive object={picture} />;
}
