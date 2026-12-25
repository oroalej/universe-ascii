import {
  BackSide,
  BoxGeometry,
  type BufferGeometry,
  CustomBlending,
  Data3DTexture,
  Group,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RGFormat,
  UnsignedByteType,
  Vector3,
} from 'three';
import { inBackground } from '@/app/background.ts';
import { cosmosParts } from '@/app/cosmosParts.ts';
import { detailNow } from '@/app/detail.ts';
import { GALACTIC_TO_ECLIPTIC } from '@/app/galaxy.ts';
import { NEAR_CELLS, NEAR_REACH } from '@/core/galaxy/nearGas.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { scale, type Vec3 } from '@/core/math/vec3.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import { grainVolume } from '@/render/noiseVolume.ts';
import { coreVertex } from '@/render/shaders/core.ts';
import { NEAR_STEPS, nearGasFragment } from '@/render/shaders/nearGas.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';

const PC_KM = KPC_KM / 1000;

function createGas(values: Uint8Array<ArrayBuffer>) {
  const volume = new Data3DTexture(values, ...NEAR_CELLS);
  volume.format = RGFormat;
  volume.type = UnsignedByteType;
  volume.unpackAlignment = 1;
  volume.minFilter = LinearFilter;
  volume.magFilter = LinearFilter;
  volume.needsUpdate = true;
  return new Mesh(
    new BoxGeometry(...(NEAR_REACH.map((reach) => 2 * reach) as Vec3)),
    new OverlayMaterial({
      vertexShader: coreVertex,
      fragmentShader: nearGasFragment,
      side: BackSide,
      uniforms: {
        ...{ uGas: volume, uGrain: grainVolume(), uEye: new Vector3() },
        ...{ uStrength: 1, uSteps: NEAR_STEPS },
      },
      // The dust in it hides the stars behind.
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    }),
  );
}

/** Next to a nebula, the clouds around it would only be in the way. */
const VISITING = 0.25;

/** The clouds of gas and dust around the Sun, and the hollow that it is in. */
export class NearGas extends SceneLayer {
  readonly object = handPlaced(new Group());
  private gas: Mesh<BufferGeometry, ReturnType<typeof createGas>['material']> | null = null;
  private started = false;

  update(): void {
    const { simulation, object } = this;
    const { rig, cosmos } = simulation;
    const { nebulae } = cosmosParts(simulation);
    object.visible = nebulae > 0;
    if (!object.visible) return;
    this.prepare();
    // One unit is a parsec.
    const local = scale([0, 0, 0], rig.position, -1 / PC_KM);
    place(object, GALACTIC_TO_ECLIPTIC, 1, local);
    const eye = applyTranspose([0, 0, 0], GALACTIC_TO_ECLIPTIC, local);
    this.gas?.material.set({
      uEye: scale(eye, eye, -1),
      uStrength: nebulae * (cosmos.place(rig.focusId) ? VISITING : 1),
      uSteps: NEAR_STEPS * detailNow().steps,
    });
  }

  private prepare(): void {
    if (this.started) return;
    this.started = true;
    void inBackground('nearGas', null).then((values) => {
      this.gas = handPlaced(createGas(values), 18);
      this.object.add(this.gas);
    });
  }
}
