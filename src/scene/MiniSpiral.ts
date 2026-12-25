import {
  BackSide,
  BoxGeometry,
  type BufferGeometry,
  CustomBlending,
  Data3DTexture,
  DataTexture,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RedFormat,
  RGBAFormat,
  UnsignedByteType,
  Vector2,
  Vector3,
} from 'three';
import { inBackground } from '@/app/background.ts';
import { detailNow } from '@/app/detail.ts';
import { GALACTIC_TO_ECLIPTIC, galaxyParts, galaxyPlace } from '@/app/galaxy.ts';
import {
  ARM_BOX,
  ARM_PLACES,
  armClumps,
  armPaths,
  DISC_TURN,
  moveYoungDisc,
  youngDisc,
} from '@/core/galaxy/miniSpiral.ts';
import { halfFloats } from '@/core/math/halfFloat.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { scale, sub } from '@/core/math/vec3.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import { grainVolume } from '@/render/noiseVolume.ts';
import { dotVertex } from '@/render/shaders/blackHole.ts';
import { coreVertex } from '@/render/shaders/core.ts';
import { galaxyFragment } from '@/render/shaders/galaxy.ts';
import {
  clumpVertex,
  SPIRAL_REACH,
  SPIRAL_STEPS,
  spiralFragment,
} from '@/render/shaders/miniSpiral.ts';
import { SizedPoints } from '@/scene/GlowingPoints.ts';
import { geometryOf, LiveGeometry } from '@/scene/parts/geometry.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';

const PC_KM = KPC_KM / 1000;

function createGas(values: Uint8Array<ArrayBuffer>) {
  const { cells } = ARM_BOX;
  const volume = new Data3DTexture(values, cells, cells, cells);
  volume.format = RedFormat;
  volume.type = UnsignedByteType;
  volume.unpackAlignment = 1;
  volume.minFilter = LinearFilter;
  volume.magFilter = LinearFilter;
  volume.needsUpdate = true;
  const wide = 2 * SPIRAL_REACH;
  return new Mesh(
    new BoxGeometry(wide, wide, wide),
    new OverlayMaterial({
      vertexShader: coreVertex,
      fragmentShader: spiralFragment,
      side: BackSide,
      uniforms: {
        ...{ uArms: volume, uGrain: grainVolume(), uEye: new Vector3() },
        ...{ uTurned: 0, uStrength: 1, uSteps: SPIRAL_STEPS },
      },
      // The disc hides some of what is behind it.
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    }),
  );
}

const CLUMPS = 5400;

function createClumps() {
  const places = armPaths.flatMap(({ places, years }) =>
    places.flatMap((at) => [...at, 1000 / years]),
  );
  const map = new DataTexture(
    halfFloats(new Float32Array(places)),
    ...([ARM_PLACES, armPaths.length, RGBAFormat, HalfFloatType] as const),
  );
  map.magFilter = LinearFilter;
  map.minFilter = LinearFilter;
  map.needsUpdate = true;
  const { along, off, light } = armClumps(CLUMPS);
  return new SizedPoints(
    geometryOf({ position: [off, 3], aAlong: [along, 3], aLight: [light, 1] }),
    new OverlayMaterial({
      vertexShader: clumpVertex,
      fragmentShader: galaxyFragment,
      uniforms: {
        ...{ uPlaces: map, uSize: new Vector2(ARM_PLACES, armPaths.length) },
        ...{ uMillennia: 0, uLarger: 1, uStrength: 1 },
      },
    }),
  );
}

function createYoungStars() {
  const blue = [0.75, 1, 1.6];
  return new SizedPoints(
    new LiveGeometry({
      position: [new Float32Array(youngDisc.length * 3), 3],
      aColor: [
        youngDisc.flatMap(({ measured }) => blue.map((part) => (measured ? 0.9 : 1.3) * part)),
        3,
      ],
      aSize: [youngDisc.map(({ measured }) => (measured ? 1 : 2)), 1],
    }),
    new OverlayMaterial({
      vertexShader: dotVertex,
      fragmentShader: galaxyFragment,
      uniforms: { uStrength: 1, uLarger: 1 },
    }),
  );
}

/** The hot gas that streams past the black hole, the disc of gas around it, and its young stars. */
export class MiniSpiral extends SceneLayer {
  private readonly clumps = handPlaced(createClumps(), 21);
  private readonly young = handPlaced(createYoungStars(), 21);
  readonly object = handPlaced(new Group().add(this.clumps, this.young));
  private gas: Mesh<BufferGeometry, ReturnType<typeof createGas>['material']> | null = null;
  private started = false;

  update(): void {
    const { simulation, object, clumps, young } = this;
    const { inner } = galaxyParts(simulation);
    object.visible = inner > 0;
    if (!object.visible) return;
    this.prepare();
    // One unit is a parsec, as for everything around the centre.
    const local = sub([0, 0, 0], galaxyPlace(simulation), simulation.rig.position);
    place(object, GALACTIC_TO_ECLIPTIC, 1, scale(local, local, 1 / PC_KM));
    const { years } = simulation.spiralTime;
    clumps.material.set({ uMillennia: years / 1000, uStrength: inner });
    const { position } = young.geometry.attributes;
    moveYoungDisc(years, position.array as Float32Array);
    position.needsUpdate = true;
    young.material.set({ uStrength: inner });
    const eye = applyTranspose([0, 0, 0], GALACTIC_TO_ECLIPTIC, local);
    this.gas?.material.set({
      uEye: scale(eye, eye, -1),
      uTurned: DISC_TURN * years,
      uStrength: inner,
      uSteps: SPIRAL_STEPS * detailNow().steps,
    });
  }

  private prepare(): void {
    if (this.started) return;
    this.started = true;
    void inBackground('miniSpiral', null).then((values) => {
      this.gas = alwaysDrawn(handPlaced(createGas(values)), 20);
      this.object.add(this.gas);
    });
  }
}
