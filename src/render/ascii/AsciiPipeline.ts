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
import type { GlyphAtlas } from '@/render/ascii/glyphAtlas.ts';
import { FIRST_CHAR, SUB_X, SUB_Y, TABLE_SIDE } from '@/render/ascii/shapeTable.ts';
import { cellFragment, fullscreenVertex, glyphFragment } from '@/render/shaders/ascii.ts';

/**
 * Scene -> small colour buffer (2x3 samples per character) -> one texel per character -> glyphs.
 * The 3D scene is rendered at only a few hundred pixels across, so the cost is dominated by the
 * final full-screen pass, which is a handful of texture reads per pixel.
 */
export class AsciiPipeline {
  columns = 0;
  rows = 0;
  private atlas: GlyphAtlas | null = null;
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
      uniforms: { uScene: { value: this.sceneTarget.texture }, uShapeTable: { value: null } },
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
    const table = new DataTexture(atlas.shapeTable, TABLE_SIDE, TABLE_SIDE, RGBAFormat);
    for (const texture of [atlasTexture, table]) {
      texture.minFilter = NearestFilter;
      texture.magFilter = NearestFilter;
      texture.wrapS = ClampToEdgeWrapping;
      texture.wrapT = ClampToEdgeWrapping;
    }
    table.needsUpdate = true;
    this.glyphMaterial.uniforms.uAtlas.value = atlasTexture;
    this.glyphMaterial.uniforms.uCellSize.value.set(atlas.cellWidth, atlas.cellHeight);
    this.cellMaterial.uniforms.uShapeTable.value = table;
  }

  /** Fits the grid to the canvas, in device pixels. The last column and row may be cut off. */
  resize(width: number, height: number): void {
    if (!this.atlas) return;
    const columns = Math.max(1, Math.ceil(width / this.atlas.cellWidth));
    const rows = Math.max(1, Math.ceil(height / this.atlas.cellHeight));
    this.glyphMaterial.uniforms.uCanvasHeight.value = height;
    if (columns === this.columns && rows === this.rows) return;
    this.columns = columns;
    this.rows = rows;
    this.sceneTarget.setSize(columns * SUB_X, rows * SUB_Y);
    this.cellTarget.setSize(columns, rows);
    this.glyphMaterial.uniforms.uGrid.value.set(columns, rows);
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

  render(renderer: WebGLRenderer, scene: Scene, camera: Camera): void {
    renderer.setRenderTarget(this.sceneTarget);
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
    this.cellMaterial.uniforms.uShapeTable.value?.dispose();
  }
}
