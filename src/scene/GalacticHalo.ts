import {
  BackSide,
  BoxGeometry,
  DataTexture,
  FloatType,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  RGBAFormat,
  Vector2,
  Vector3,
} from 'three';
import { GALACTIC_TO_ECLIPTIC, galaxyParts, galaxyPlace } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import {
  CLOUDS_LAST,
  coldClouds,
  evenPlaces,
  fermiBubbles,
  RISE,
  risen,
  type StarStream,
  starStreams,
  streamLength,
  streamStars,
  xRayBubbles,
} from '@/core/galaxy/halo.ts';
import { halfFloats } from '@/core/math/halfFloat.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import { grainVolume } from '@/render/noiseVolume.ts';
import { galaxyFragment } from '@/render/shaders/galaxy.ts';
import { bubbleFragment, bubbleVertex, streamVertex } from '@/render/shaders/galacticHalo.ts';
import { dotVertex } from '@/render/shaders/blackHole.ts';
import { SizedPoints } from '@/scene/GlowingPoints.ts';
import { geometryOf, LiveGeometry } from '@/scene/parts/geometry.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { handPlaced, place } from '@/scene/parts/placement.ts';
import { type FrameState, SceneLayer } from '@/scene/parts/SceneLayer.ts';

/** Half the box around the bubbles, kpc. */
const BUBBLE_REACH: Readonly<Vec3> = [7.6, 7.6, 15];

const createBubbles = () =>
  handPlaced(
    new Mesh(
      new BoxGeometry(...(BUBBLE_REACH.map((reach) => 2 * reach) as Vec3)),
      new OverlayMaterial({
        vertexShader: bubbleVertex,
        fragmentShader: bubbleFragment(fermiBubbles, xRayBubbles),
        side: BackSide,
        uniforms: { uGrain: grainVolume(), uEye: new Vector3(), uStrength: 0, uRisen: 0 },
      }),
    ),
    16,
  );

/** The measured cold clouds that the wind carries. */
const createClouds = () =>
  handPlaced(
    new SizedPoints(
      new LiveGeometry({
        position: [new Float32Array(coldClouds.length * 3), 3],
        aColor: [coldClouds.flatMap(() => [0.8, 1.5, 1.05]), 3],
        aSize: [coldClouds.map(() => 2), 1],
      }),
      new OverlayMaterial({
        vertexShader: dotVertex,
        fragmentShader: galaxyFragment,
        uniforms: { uStrength: 0, uLarger: 1 },
      }),
    ),
    17,
  );

/** Places kept along each stream. */
const PLACES = 64;
const COLORS: Record<StarStream['from'], Readonly<Vec3>> = {
  galaxy: [0.42, 0.85, 1.35],
  cluster: [1.35, 0.95, 0.42],
  unknown: [0.85, 0.72, 1.15],
};

function createStreams() {
  const rows = starStreams.length;
  const places = starStreams.flatMap((stream) => {
    const speed = stream.speed / streamLength(stream);
    return evenPlaces(stream, PLACES).flatMap((at) => [...at, speed]);
  });
  const placeMap = new DataTexture(
    halfFloats(new Float32Array(places)),
    PLACES,
    rows,
    RGBAFormat,
    HalfFloatType,
  );
  const colors = starStreams.flatMap(({ from }, row) => {
    const light = row === 0 ? 1 : 0.75;
    return [...COLORS[from].map((part) => part * light), 1];
  });
  const colorMap = new DataTexture(new Float32Array(colors), 1, rows, RGBAFormat, FloatType);
  placeMap.magFilter = LinearFilter;
  placeMap.minFilter = LinearFilter;
  colorMap.magFilter = NearestFilter;
  colorMap.minFilter = NearestFilter;
  placeMap.needsUpdate = true;
  colorMap.needsUpdate = true;
  const { along, off, light } = streamStars();
  return handPlaced(
    new SizedPoints(
      geometryOf({ position: [off, 3], aAlong: [along, 2], aLight: [light, 1] }),
      new OverlayMaterial({
        vertexShader: streamVertex,
        fragmentShader: galaxyFragment,
        uniforms: {
          ...{ uPlaces: placeMap, uColors: colorMap, uSize: new Vector2(PLACES, rows) },
          ...{ uMyr: 0, uLarger: 1, uStrength: 0 },
        },
      }),
    ),
    16,
  );
}

/** Seconds in which they come and go. */
const FADE = 0.9;

/** What is above, below and around the disc of the Milky Way: bubbles of hot gas, or streams of stars. */
export class GalacticHalo extends SceneLayer {
  private readonly bubbles = createBubbles();
  private readonly clouds = createClouds();
  private readonly streams = createStreams();
  readonly object = handPlaced(new Group().add(this.bubbles, this.clouds, this.streams));
  private readonly shown = { bubbles: 0, streams: 0 };

  constructor(simulation: Simulation) {
    super(simulation);
    this.object.visible = false;
  }

  update({ delta }: FrameState): void {
    const { simulation, object, bubbles, clouds, streams, shown } = this;
    const parts = galaxyParts(simulation);
    for (const part of ['bubbles', 'streams'] as const) {
      const step = delta / FADE;
      shown[part] += Math.min(step, Math.max(-step, parts[part] - shown[part]));
      this[part].visible = shown[part] > 0;
      this[part].material.uniforms.uStrength.value = shown[part];
    }
    object.visible = shown.bubbles + shown.streams > 0;
    if (!object.visible) return;
    // One unit is a kiloparsec, as for the disc.
    const local = sub([0, 0, 0], galaxyPlace(simulation), simulation.rig.position);
    place(object, GALACTIC_TO_ECLIPTIC, 1, scale(local, local, 1 / KPC_KM));
    const myr = simulation.galaxyTime.years / 1e6;
    const eye = applyTranspose([0, 0, 0], GALACTIC_TO_ECLIPTIC, local);
    bubbles.material.set({ uEye: scale(eye, eye, -1), uRisen: RISE * myr });
    const left = Math.max(0, 1 - Math.abs(myr) / CLOUDS_LAST);
    clouds.visible = bubbles.visible && left > 0;
    if (clouds.visible) {
      const { position } = clouds.geometry.attributes;
      coldClouds.forEach((at, i) => position.setXYZ(i, ...risen(at, myr)));
      position.needsUpdate = true;
      clouds.material.set({ uStrength: shown.bubbles * Math.sqrt(left) });
    }
    streams.material.set({ uMyr: myr });
  }
}
