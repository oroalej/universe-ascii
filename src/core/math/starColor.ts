/** Approximate sRGB colour of a star from its B-V index: Ballesteros (2012) gives the temperature. */
export function starColor(bv: number): [number, number, number] {
  const index = Math.min(2, Math.max(-0.4, bv));
  return heatColor(4600 * (1 / (0.92 * index + 1.7) + 1 / (0.92 * index + 0.62)));
}

/**
 * Approximate sRGB colour of something that glows at a temperature, from a fit to the Planckian
 * locus. Saturation is raised slightly because a coloured character on black reads paler than a
 * point of light.
 */
export function heatColor(kelvin: number): [number, number, number] {
  const t = Math.min(40_000, Math.max(1000, kelvin)) / 100;
  // Tanner Helland's fit to Mitchell Charity's blackbody table, 0..255.
  const red = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const green =
    t <= 66
      ? 99.4708025861 * Math.log(t) - 161.1195681661
      : 288.1221695283 * (t - 60) ** -0.0755148492;
  const blue = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const clamp = (v: number) => Math.min(1, Math.max(0, v / 255));
  const rgb: [number, number, number] = [clamp(red), clamp(green), clamp(blue)];
  const mean = (rgb[0] + rgb[1] + rgb[2]) / 3;
  return rgb.map((v) => Math.min(1, Math.max(0, mean + (v - mean) * 1.5))) as [
    number,
    number,
    number,
  ];
}
