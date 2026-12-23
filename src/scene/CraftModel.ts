import { type BufferGeometry, DoubleSide, Group, Mesh, SphereGeometry, Vector3 } from 'three';
import { applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import {
  spacecraftDotFragment,
  spacecraftFragment,
  spacecraftVertex,
} from '@/render/shaders/spacecraft.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import type { SpacecraftGeometry } from '@/scene/parts/craft.ts';

/** Radius on screen, in marks, below which a model would only be a smudge. */
const MODEL_PIXELS = 3;
const KM_PER_METRE = 1e-3;
const NONE: Readonly<Vec3> = [0, 0, 0];
const FULL: Readonly<Vec3> = [1, 1, 1];
const dotGeometry = new SphereGeometry(1, 12, 8);

const createHullMaterial = (fill: number, dusty: boolean) =>
  new SceneMaterial({
    vertexShader: spacecraftVertex,
    fragmentShader: spacecraftFragment,
    vertexColors: true,
    // Engines and parachutes are open at one end.
    side: DoubleSide,
    uniforms: {
      uSun: new Vector3(),
      uUp: new Vector3(),
      uSunlight: 1,
      uEarthlight: 1,
      uFill: fill,
      uDusty: Number(dusty),
      uLamp: 0,
      uPresence: 1,
      uSky: new Vector3(),
      uSunTint: new Vector3(1, 1, 1),
    },
  });

const createDotMaterial = (color: Readonly<Vec3>) =>
  new SceneMaterial({
    vertexShader: spacecraftVertex,
    fragmentShader: spacecraftDotFragment,
    vertexColors: true,
    uniforms: { uColor: new Vector3(...color), uStrength: 1 },
  });

/** How a craft is seen in a frame. Directions are unit vectors on ecliptic axes. */
export interface CraftSight {
  /** Relative to the camera, km. */
  local: Readonly<Vec3>;
  /** Radius to draw, km, and how much larger that is than the real one. */
  drawRadius: number;
  enlargement: number;
  /** Radius on screen, in marks. */
  pixels: number;
  /** Its own axes as columns. Not needed for a dot. */
  axes: Mat3 | null;
  toSun: Readonly<Vec3>;
  /** Away from the body below. */
  up: Readonly<Vec3>;
  /** Parts of the Sun and of the sunlit Earth that shine on it, 0 to 1. */
  sunlight: number;
  earthlight: number;
  /** Light from the camera, which is not there in reality. Usually none. */
  lamp?: number;
  /** Inside of the air: light from the sky, and the colour that is left of the sunlight. */
  sky?: Readonly<Vec3>;
  sunTint?: Readonly<Vec3>;
  /** 0 when it is hidden, 1 when it is fully shown. */
  strength: number;
}

/** A spacecraft on the screen: a dot from afar, and a simple model up close. */
export class CraftModel {
  readonly object = new Group();
  /** Turned like the craft, and in metres. */
  readonly model = handPlaced(new Group());
  private readonly material: ReturnType<typeof createHullMaterial>;
  /** Solar panels that turn towards the Sun, if it has any. */
  private readonly wings: Mesh | null;
  private readonly dot: Mesh<SphereGeometry, ReturnType<typeof createDotMaterial>>;

  /**
   * @param fill brightness of the shaded side, where only starlight and the Earth help
   * @param dusty not a craft at all, but a rock
   */
  constructor(
    { hull, panels }: SpacecraftGeometry,
    color: Readonly<Vec3>,
    fill: number,
    dusty = false,
  ) {
    this.material = createHullMaterial(fill, dusty);
    this.model.add(alwaysDrawn(new Mesh(hull, this.material)));
    this.wings = panels && alwaysDrawn(new Mesh(panels, this.material));
    if (this.wings) this.model.add(this.wings);
    this.dot = alwaysDrawn(new Mesh(dotGeometry, createDotMaterial(color)));
    this.object.add(this.model, this.dot);
  }

  /** Something that moves by itself next to the craft, in the same light. */
  attach(geometry: BufferGeometry): Mesh {
    const part = alwaysDrawn(new Mesh(geometry, this.material));
    this.model.add(part);
    return part;
  }

  /** Null hides it. */
  show(sight: CraftSight | null): void {
    const { model, dot, wings, material } = this;
    model.visible = dot.visible = false;
    if (!sight || sight.strength === 0) return;
    const { local, sunlight, strength, axes, toSun } = sight;
    if (sight.pixels < MODEL_PIXELS) {
      dot.visible = true;
      dot.position.set(...local);
      dot.scale.setScalar(sight.drawRadius);
      dot.material.set({ uStrength: strength * (0.6 + 0.6 * sunlight) });
      return;
    }
    if (!axes) return;
    model.visible = true;
    place(model, axes, KM_PER_METRE * sight.enlargement, local);
    const sunInside = applyTranspose([0, 0, 0], axes, toSun);
    if (wings) wings.rotation.y = Math.atan2(sunInside[0], sunInside[2]);
    material.set({
      ...{ uSun: toSun, uUp: sight.up, uSunlight: sunlight },
      ...{ uEarthlight: sight.earthlight, uPresence: strength, uLamp: sight.lamp ?? 0 },
      ...{ uSky: sight.sky ?? NONE, uSunTint: sight.sunTint ?? FULL },
    });
  }
}
