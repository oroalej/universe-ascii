import { AdditiveBlending, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { heatColor } from '@/core/math/starColor.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { bodyVertex } from '@/render/shaders/body.ts';
import { coronaFragment, coronaVertex, sunFragment } from '@/render/shaders/sun.ts';

export const coronaQuad = new PlaneGeometry(2, 2);
/** Corona half-size in drawn radii of the star. */
export const CORONA_RADII = 6;

type Tones = Record<'cool' | 'hot', Readonly<Vec3>>;
export type StarColors = Record<'disc' | 'corona', Tones>;

const tones = ({ cool, hot }: Tones) => ({
  uCool: { value: new Vector3(...cool) },
  uHot: { value: new Vector3(...hot) },
});

/** Our Sun, as it is drawn everywhere. */
export const SUN_COLORS: StarColors = {
  disc: { cool: [0.95, 0.32, 0.05], hot: [1, 0.86, 0.5] },
  corona: { cool: [1, 0.36, 0.06], hot: [1, 0.74, 0.34] },
};
/** How finely the surface is grained: about one bubble of hot gas per radius for every unit. */
const USUAL_CELLS = 9;

/** The glowing surface of a star, and the light around it. */
export function createStarMaterials(colors: StarColors, cells = USUAL_CELLS) {
  const disc = new ShaderMaterial({
    vertexShader: bodyVertex,
    fragmentShader: sunFragment,
    uniforms: {
      uTime: { value: 0 },
      uRadii: { value: new Vector3(1, 1, 1) },
      uMap: { value: null },
      uHasMap: { value: false },
      uMapLod: { value: 0 },
      uFlat: { value: 0 },
      uCells: { value: cells },
      ...tones(colors.disc),
    },
  });
  const corona = new ShaderMaterial({
    vertexShader: coronaVertex,
    fragmentShader: coronaFragment,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: 1 },
      uStrength: { value: 1 },
      uDisc: { value: 1 / CORONA_RADII },
      ...tones(colors.corona),
    },
  });
  return { disc, corona };
}

/**
 * The Sun is drawn orange, although it is white from space. Other stars are shifted by as much, so
 * that redder and bluer ones than the Sun can be told apart.
 */
const SHIFT = 0.75;

/** Colour of a star next to our Sun as it is drawn here. */
export const drawnStarColor = (kelvin: number): Vec3 => heatColor(kelvin * SHIFT);

export function starColors(kelvin: number): StarColors {
  const base = drawnStarColor(kelvin);
  const deep = base.map((value) => 0.95 * value ** 2.4) as Vec3;
  const pale = base.map((value) => value + 0.3 * (1 - value)) as Vec3;
  return { disc: { cool: deep, hot: pale }, corona: { cool: deep, hot: base } };
}
