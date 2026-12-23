import {
  AdditiveBlending,
  type IUniform,
  ShaderMaterial,
  type ShaderMaterialParameters,
  Vector2,
  Vector3,
  Vector4,
} from 'three';

type Uniforms<U> = { [Name in keyof U]: IUniform<U[Name]> };
/** Vectors also take plain lists of numbers. */
type Settable<T> = T extends Vector2 | Vector3 | Vector4 ? T | readonly number[] : T;

export interface Look<U> extends Omit<ShaderMaterialParameters, 'uniforms'> {
  /** Starting values, without the `{ value }` that three.js wants around each. */
  uniforms?: U;
}

const isVector = (value: unknown): value is Vector3 =>
  value instanceof Vector3 || value instanceof Vector2 || value instanceof Vector4;

/** A material with a shader of our own, whose uniforms are typed after their starting values. */
export class SceneMaterial<U extends object = Record<string, unknown>> extends ShaderMaterial {
  declare uniforms: Uniforms<U>;

  /** three.js calls this without arguments to copy a material. */
  constructor({ uniforms, ...look }: Look<U> = {}) {
    super(look);
    for (const [name, value] of Object.entries(uniforms ?? {})) {
      (this.uniforms as Record<string, IUniform>)[name] = { value };
    }
  }

  /** Changes several uniforms at once. */
  set(values: { [Name in keyof U]?: Settable<U[Name]> }): void {
    for (const name in values) {
      const uniform = this.uniforms[name] as IUniform;
      const value = values[name];
      if (Array.isArray(value) && isVector(uniform.value)) uniform.value.fromArray(value);
      else uniform.value = value;
    }
  }

  /** Uses the uniforms of another material, so that they only have to be set there. */
  borrow(other: ShaderMaterial): this {
    this.uniforms = { ...other.uniforms, ...this.uniforms };
    return this;
  }
}

/** For things that shine: their light adds up, and they hide nothing behind them. */
export class GlowMaterial<U extends object = Record<string, unknown>> extends SceneMaterial<U> {
  constructor(look: Look<U> = {}) {
    super({ blending: AdditiveBlending, transparent: true, depthWrite: false, ...look });
  }
}

/** For things that shine through everything else, such as whatever is far outside the solar system. */
export class OverlayMaterial<U extends object = Record<string, unknown>> extends GlowMaterial<U> {
  constructor(look: Look<U> = {}) {
    super({ depthTest: false, ...look });
  }
}
