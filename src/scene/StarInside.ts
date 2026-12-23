import { Group, Mesh, Vector3 } from 'three';
import type { LifeView } from '@/app/life.ts';
import { scale, type Vec3 } from '@/core/math/vec3.ts';
import { type LayerKind, type LayerStuff, MOST_LAYERS } from '@/core/stars/inside.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import { bodyVertex } from '@/render/shaders/body.ts';
import { insideFragment } from '@/render/shaders/inside.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { Threads } from '@/scene/threads.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { unitSphere } from '@/scene/spheres.ts';
import { drawnStarColor, starColors } from '@/scene/starMaterials.ts';

/** In the order that the shader knows them by. */
const KINDS: readonly LayerKind[] = [
  'burning',
  'stirred',
  'quiet',
  'packed',
  'solid',
  'falling',
  'flying',
];

/** Made up, to tell them apart: deep inside everything would shine in X-rays. Hydrogen has the colour of the star. */
const STUFF: Readonly<Record<Exclude<LayerStuff, 'hydrogen'>, Readonly<Vec3>>> = {
  helium: [1, 0.78, 0.2],
  carbon: [0.16, 0.72, 0.68],
  oxygen: [0.3, 0.85, 0.35],
  neon: [1, 0.36, 0.5],
  silicon: [0.6, 0.42, 1],
  iron: [0.62, 0.72, 0.86],
  neutrons: [0.3, 0.52, 1],
  unknown: [0.42, 0.2, 0.62],
};

const createMaterial = () =>
  new SceneMaterial({
    vertexShader: bodyVertex,
    fragmentShader: insideFragment,
    uniforms: {
      uRandom: randomVolume(),
      uRadii: new Vector3(1, 1, 1),
      uMiddle: new Vector3(),
      uSize: 1,
      uCut: [new Vector3(), new Vector3(), new Vector3()],
      uCount: 0,
      uEdges: new Array<number>(MOST_LAYERS).fill(0),
      uColors: Array.from({ length: MOST_LAYERS }, () => new Vector3()),
      uKinds: new Array<number>(MOST_LAYERS).fill(0),
      uTime: 0,
      uCool: new Vector3(),
      uHot: new Vector3(),
      uGrain: 1,
      uSmooth: 0,
      uSpots: 0,
      uCells: 0,
    },
  });

/** A star with a piece cut out of it. */
export class StarInside extends Group {
  private readonly ball = alwaysDrawn(new Mesh(unitSphere, createMaterial()));
  /** From each layer to its name. */
  private readonly leaders = new Threads(MOST_LAYERS, 2);

  constructor() {
    super();
    this.leaders.material.depthTest = false;
    this.leaders.material.set({ uStrength: 1 });
    alwaysDrawn(this.leaders, 6);
    this.add(this.ball, this.leaders);
  }

  /** @param face what the surface looks like, as for the whole star */
  show(
    { inside, state, drawRadius }: LifeView,
    at: Readonly<Vec3>,
    size: number,
    face: { uGrain: number; uSmooth: number; uSpots: number; uCells: number },
    seconds: number,
    named: boolean,
  ): void {
    this.visible = inside !== null;
    if (!inside) return;
    const { ball, leaders } = this;
    ball.position.set(...at);
    // A little larger, so that the round shape in the shader fits into the edges of this one.
    ball.scale.setScalar(size * 1.01);
    const { uCut, uColors, uEdges, uKinds } = ball.material.uniforms;
    inside.cut.forEach((axis, i) => uCut.value[i].set(...axis));
    const own = drawnStarColor(Math.min(9000, Math.max(3600, state.temperature)));
    inside.layers.forEach(({ edge, kind, stuff }, i) => {
      uEdges.value[i] = edge;
      uKinds.value[i] = KINDS.indexOf(kind);
      uColors.value[i].set(...(stuff === 'hydrogen' ? own : STUFF[stuff]));
    });
    const { disc } = starColors(state.temperature);
    ball.material.set({
      ...{ uRadii: [size, size, size], uMiddle: scale([0, 0, 0], at, 1), uSize: size },
      ...{ uCount: inside.layers.length, uTime: seconds, uCool: disc.cool, uHot: disc.hot },
      ...face,
    });
    leaders.visible = named;
    if (!named) return;
    const { position, aColor } = leaders.geometry.attributes;
    const zoom = size / drawRadius;
    inside.marks.forEach(({ from, to }, i) => {
      const color = uColors.value[i];
      [from, to].forEach((point, end) => {
        position.setXYZ(2 * i + end, point[0] * zoom, point[1] * zoom, point[2] * zoom);
        aColor.setXYZ(2 * i + end, color.x, color.y, color.z);
      });
    });
    leaders.geometry.send();
    leaders.geometry.setDrawRange(0, 2 * inside.marks.length);
  }
}
