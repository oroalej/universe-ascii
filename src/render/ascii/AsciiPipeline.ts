import {
  ClampToEdgeWrapping,
  type Camera,
  DataTexture,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  RedFormat,
  RGBAFormat,
  type Scene,
  Scene as ThreeScene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { isReady } from '@/render/ShaderGate.ts';
import type { GlyphAtlas } from '@/render/ascii/glyphAtlas.ts';
import {
  CHAR_COUNT,
  FIRST_CHAR,
  SHAPE_TEXELS,
  SUB_X,
  SUB_Y,
  sceneScale,
} from '@/render/ascii/shapeTable.ts';
import { cellFragment, fullscreenVertex, glyphFragment } from '@/render/shaders/ascii.ts';

/**
 * Scene -> small colour buffer (3x5 samples per character, or 6x10 pixels for large characters)
 * -> one texel per character -> glyphs, coloured pixel by pixel from the scene.
 * The 3D scene is rendered at under a thousand pixels across on most screens, and the character
 * search runs once per cell, not once per pixel.
 */
export class AsciiPipeline {
  columns = 0;
  rows = 0;
  private atlas: GlyphAtlas | null = null;
  private scale = 1;
  private ordered = false;
  private readonly sceneTarget: WebGLRenderTarget;
  private readonly cellTarget: WebGLRenderTarget;
  private readonly cellMaterial: ShaderMaterial;
  private readonly glyphMaterial: ShaderMaterial;
  private readonly quad: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly quadScene = new ThreeScene();
  private readonly quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor() {
    this.sceneTarget = new WebGLRenderTarget(1, 1, {
      type: HalfFloatType,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: true,
      depthBuffer: true,
    });
    this.cellTarget = new WebGLRenderTarget(1, 1, {
      type: UnsignedByteType,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: false,
    });
    const shared = { vertexShader: fullscreenVertex, depthTest: false, depthWrite: false };
    this.cellMaterial = new ShaderMaterial({
      ...shared,
      fragmentShader: cellFragment,
      uniforms: {
        uScene: { value: this.sceneTarget.texture },
        uShapes: { value: null },
        uScale: { value: 1 },
      },
    });
    this.glyphMaterial = new ShaderMaterial({
      ...shared,
      fragmentShader: glyphFragment,
      uniforms: {
        uScene: { value: this.sceneTarget.texture },
        uCells: { value: this.cellTarget.texture },
        uAtlas: { value: null },
        uCellSize: { value: new Vector2(1, 1) },
        uGrid: { value: new Vector2(1, 1) },
        uCanvasHeight: { value: 1 },
        uSceneLod: { value: 0 },
        uVividness: { value: 1 },
      },
    });
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.cellMaterial);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  setAtlas(atlas: GlyphAtlas): void {
    this.disposeAtlasTextures();
    this.atlas = atlas;
    const atlasTexture = new DataTexture(atlas.pixels, atlas.width, atlas.height, RedFormat);
    atlasTexture.unpackAlignment = 1;
    atlasTexture.needsUpdate = true;
    const shapes = new DataTexture(atlas.shapes, SHAPE_TEXELS, CHAR_COUNT, RGBAFormat);
    for (const texture of [atlasTexture, shapes]) {
      texture.minFilter = NearestFilter;
      texture.magFilter = NearestFilter;
      texture.wrapS = ClampToEdgeWrapping;
      texture.wrapT = ClampToEdgeWrapping;
    }
    shapes.needsUpdate = true;
    this.glyphMaterial.uniforms.uAtlas.value = atlasTexture;
    this.glyphMaterial.uniforms.uCellSize.value.set(atlas.cellWidth, atlas.cellHeight);
    this.cellMaterial.uniforms.uShapes.value = shapes;
  }

  /**
   * Fits the grid to the canvas, in device pixels. The last column and row may be cut off. `finest` as for
   * `sceneScale`.
   */
  resize(width: number, height: number, finest: number): void {
    if (!this.atlas) return;
    const columns = Math.max(1, Math.ceil(width / this.atlas.cellWidth));
    const rows = Math.max(1, Math.ceil(height / this.atlas.cellHeight));
    this.glyphMaterial.uniforms.uCanvasHeight.value = height;
    const scale = sceneScale(this.atlas.cellWidth, finest);
    if (columns === this.columns && rows === this.rows && scale === this.scale) return;
    this.scale = scale;
    this.columns = columns;
    this.rows = rows;
    this.sceneTarget.setSize(columns * SUB_X * scale, rows * SUB_Y * scale);
    this.cellTarget.setSize(columns, rows);
    this.cellMaterial.uniforms.uScale.value = scale;
    this.glyphMaterial.uniforms.uSceneLod.value = Math.log2(scale);
    this.glyphMaterial.uniforms.uGrid.value.set(columns, rows);
  }

  /** 1 strengthens weak colours, 0 leaves them as they are. */
  set vividness(value: number) {
    this.glyphMaterial.uniforms.uVividness.value = value;
  }

  get ready(): boolean {
    return this.atlas !== null && this.columns > 0;
  }

  /** Size of the character grid in device pixels, which can exceed the canvas slightly. */
  get gridWidth(): number {
    return this.columns * (this.atlas?.cellWidth ?? 1);
  }

  get gridHeight(): number {
    return this.rows * (this.atlas?.cellHeight ?? 1);
  }

  /** Has the shaders of the characters translated on the side. Returns whether they are ready. */
  prepare(renderer: WebGLRenderer): boolean {
    const passes = [
      [this.cellMaterial, this.cellTarget],
      [this.glyphMaterial, null],
    ] as const;
    if (!this.ordered) {
      this.ordered = true;
      for (const [material, target] of passes) {
        this.quad.material = material;
        renderer.setRenderTarget(target);
        renderer.compile(this.quadScene, this.quadCamera);
      }
    }
    return passes.every(([material]) => isReady(renderer, material));
  }

  /** What the scene is drawn into from here on. Shaders depend on it. */
  aim(renderer: WebGLRenderer): void {
    renderer.setRenderTarget(this.sceneTarget);
  }

  render(renderer: WebGLRenderer, scene: Scene, camera: Camera): void {
    this.aim(renderer);
    renderer.clear();
    renderer.render(scene, camera);

    this.quad.material = this.cellMaterial;
    renderer.setRenderTarget(this.cellTarget);
    renderer.render(this.quadScene, this.quadCamera);

    this.quad.material = this.glyphMaterial;
    renderer.setRenderTarget(null);
    renderer.render(this.quadScene, this.quadCamera);
  }

  /** The current frame as plain text, one line per row. */
  toText(renderer: WebGLRenderer): string {
    const { columns, rows } = this;
    const data = new Uint8Array(columns * rows * 4);
    renderer.readRenderTargetPixels(this.cellTarget, 0, 0, columns, rows, data);
    const lines: string[] = [];
    for (let row = rows - 1; row >= 0; row--) {
      let line = '';
      for (let column = 0; column < columns; column++) {
        line += String.fromCharCode(FIRST_CHAR + data[(row * columns + column) * 4 + 3]);
      }
      lines.push(line.trimEnd());
    }
    return lines.join('\n');
  }

  dispose(): void {
    this.disposeAtlasTextures();
    this.sceneTarget.dispose();
    this.cellTarget.dispose();
    this.cellMaterial.dispose();
    this.glyphMaterial.dispose();
    this.quad.geometry.dispose();
  }

  private disposeAtlasTextures(): void {
    this.glyphMaterial.uniforms.uAtlas.value?.dispose();
    this.cellMaterial.uniforms.uShapes.value?.dispose();
  }
}
