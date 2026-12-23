import {
  AddEquation,
  type BufferGeometry,
  type Camera,
  Color,
  CustomBlending,
  GLSL3,
  HalfFloatType,
  Matrix3,
  Matrix4,
  Mesh,
  NearestFilter,
  OneFactor,
  type PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { isReady } from '@/render/ShaderGate.ts';
import { randomVolume } from '@/render/noiseVolume.ts';
import { blobFragment, blobVertex, streamFragment, streamVertex } from '@/render/shaders/melt.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { handPlaced } from '@/scene/parts/placement.ts';

const cleared = new Color();
const nothing = new Color(0, 0, 0);
const full = new PlaneGeometry(2, 2);
const turn = new Matrix4();
const THOUSAND = 1000;

/**
 * Draws grains of melt as one flowing surface. Before the picture is drawn, soft blobs are added up next to it; then
 * this covers the picture with what they make up, at the right depth. See the shaders for how.
 *
 * The geometry needs `position`, `aState`, `aMatter`, `aOne` and `aTwo`.
 */
export class MeltStream extends Mesh<PlaneGeometry, ReturnType<typeof MeltStream.look>> {
  private readonly target = new WebGLRenderTarget(1, 1, {
    count: 3,
    type: HalfFloatType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: true,
  });
  /** Shared by both passes. `uVeil` is for others to set. */
  readonly blobs = {
    uVeil: { value: 0 },
    uHeight: { value: 1 },
    uAway: { value: 1 },
    uDeepest: { value: 1 },
    uLook: { value: new Matrix3() },
  };
  private readonly front: Points<BufferGeometry, SceneMaterial>;
  private readonly sum: Points<BufferGeometry, SceneMaterial>;
  private readonly aside = new Scene();
  private ordered = false;

  private static look() {
    return new SceneMaterial({
      vertexShader: streamVertex,
      fragmentShader: streamFragment,
      transparent: true,
      uniforms: {
        ...{ uShape: null as unknown, uOne: null as unknown, uTwo: null as unknown },
        ...{
          uRandom: randomVolume(),
          uAway: 1,
          uShare: 0,
          uTime: 0,
          uStrength: 0,
          uOrigins: 0,
          uCooled: 0,
        },
        ...{ uSunView: new Vector3(), uLens: new Vector2(1, 1) },
      },
    });
  }

  constructor(grains: BufferGeometry) {
    super(full, MeltStream.look());
    handPlaced(this, 1);
    const shaders = {
      ...{ vertexShader: blobVertex, fragmentShader: blobFragment, glslVersion: GLSL3 },
    };
    const front = new SceneMaterial({ ...shaders, defines: { FRONT: 1 }, colorWrite: false });
    const sum = new SceneMaterial({
      ...{ ...shaders, depthWrite: false, transparent: true, blending: CustomBlending },
      ...{ blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor },
    });
    Object.assign(front.uniforms, this.blobs);
    Object.assign(sum.uniforms, this.blobs);
    this.front = handPlaced(new Points(grains, front), 0);
    this.sum = handPlaced(new Points(grains, sum), 1);
    this.aside.add(this.front, this.sum);
    const [uShape, uOne, uTwo] = this.target.textures;
    this.material.set({ uShape, uOne, uTwo });
  }

  set grains(geometry: BufferGeometry) {
    this.front.geometry = this.sum.geometry = geometry;
  }

  override onBeforeRender(renderer: WebGLRenderer, _: Scene, camera: Camera): void {
    const into = renderer.getRenderTarget();
    const { width, height } = into ?? renderer.domElement;
    const { target, blobs, front, sum, aside } = this;
    if (target.width !== width || target.height !== height) target.setSize(width, height);
    const lens = (camera as PerspectiveCamera).projectionMatrix.elements;
    // The camera stands in the middle of everything and looks along -z of its own axes.
    const middle = new Vector3().setFromMatrixPosition(this.matrixWorld);
    const away = Math.max(1, -middle.applyMatrix4(camera.matrixWorldInverse).z);
    blobs.uHeight.value = height;
    blobs.uAway.value = away;
    blobs.uDeepest.value = away + 200_000;
    // The columns of the camera, seen from the grains.
    turn.copy(this.matrixWorld).invert().multiply(camera.matrixWorld);
    blobs.uLook.value.setFromMatrix4(turn).multiplyScalar(THOUSAND);
    this.material.set({ uAway: away, uLens: [lens[0], lens[5]] });
    for (const points of [front, sum]) {
      points.matrix.copy(this.matrixWorld);
      points.matrixWorldNeedsUpdate = true;
    }
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(cleared);
    renderer.setRenderTarget(target);
    renderer.setClearColor(nothing, 0);
    renderer.clear();
    if (!this.ordered) {
      this.ordered = true;
      renderer.compile(aside, camera);
    }
    if (isReady(renderer, front.material) && isReady(renderer, sum.material))
      renderer.render(aside, camera);
    renderer.setRenderTarget(into);
    renderer.setClearColor(cleared, alpha);
  }
}
