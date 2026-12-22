import type { Camera, Material, Mesh, Object3D, Scene, WebGLRenderer } from 'three';

/** Time for ordering shaders in one frame, milliseconds. The rest follow in the next frames. */
const BUDGET = 5;
/** The first use of a shader takes a moment too, so only so many join the picture in one frame. */
const MOST_ADMITTED = 3;

const materialOf = (object: Object3D): Material | undefined =>
  (object as Partial<Mesh>).material as Material | undefined;

/**
 * Keeps the picture moving while the graphics card translates new shaders, which can take a second. The
 * browser does that on the side, but drawing with a shader that is not ready yet waits for it. So
 * whatever needs one is left out of the picture until then.
 */
export class ShaderGate {
  /** Version of each material whose shader has been ordered, and of each that is ready. */
  private readonly ordered = new WeakMap<Material, number>();
  private readonly ready = new WeakMap<Material, number>();
  private readonly held = new Set<Material>();
  /** Ordered ahead of time, one after the other. */
  private ahead: Material | null = null;

  /**
   * Leaves out what cannot be drawn yet, until `release`. `all` orders every shader at once, for the
   * first picture. Returns whether something is missing.
   */
  hold(renderer: WebGLRenderer, scene: Scene, camera: Camera, all: boolean): boolean {
    const end = performance.now() + (all ? Infinity : BUDGET);
    let admitted = 0;
    scene.traverseVisible((object) => {
      const material = materialOf(object);
      if (!material || !material.visible) return;
      if (this.ready.get(material) === material.version) return;
      const { version } = material;
      if (this.ordered.get(material) !== version && performance.now() < end) {
        this.order(renderer, scene, camera, object, material);
      }
      const usable = this.ordered.get(material) === version && isReady(renderer, material);
      if (usable && (all || admitted < MOST_ADMITTED)) {
        admitted++;
        this.ready.set(material, version);
      } else {
        material.visible = false;
        this.held.add(material);
      }
    });
    return this.held.size > 0;
  }

  /** Shows everything again, after the frame has been drawn. */
  release(): void {
    for (const material of this.held) material.visible = true;
    this.held.clear();
  }

  /**
   * Orders one shader that nothing in the picture needs yet, so that it is there when the view changes.
   * Returns whether all of them are on their way.
   */
  prepareNext(renderer: WebGLRenderer, scene: Scene, camera: Camera): boolean {
    if (this.ahead && !isReady(renderer, this.ahead)) return false;
    this.ahead = null;
    scene.traverse((object) => {
      const material = materialOf(object);
      if (this.ahead || !material || this.ordered.has(material)) return;
      this.order(renderer, scene, camera, object, material);
      this.ahead = material;
    });
    return this.ahead === null;
  }

  private order(
    renderer: WebGLRenderer,
    scene: Scene,
    camera: Camera,
    object: Object3D,
    material: Material,
  ): void {
    renderer.compile(object, camera, scene);
    this.ordered.set(material, material.version);
  }
}

/** Browsers that cannot tell always say yes, and then wait on the first use as they always did. */
export function isReady(renderer: WebGLRenderer, material: Material): boolean {
  const { currentProgram } = renderer.properties.get(material) as {
    currentProgram?: { isReady: () => boolean };
  };
  return currentProgram?.isReady() ?? false;
}
