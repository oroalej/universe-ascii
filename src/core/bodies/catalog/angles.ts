import type { Angle } from '@/core/bodies/catalog/helpers.ts';

/**
 * Arguments of the periodic terms in the WGCCRE 2015 rotation models, in the
 * order and units of the BODYn_NUT_PREC_ANGLES arrays of NAIF pck00011:
 * [degrees at J2000.0, degrees per Julian century]. The letters are the
 * symbols used in the WGCCRE report.
 */

/** M1..M5: multiples of Mercury's mean anomaly. */
export const MERCURY_ANGLES: readonly Angle[] = [
  [174.7910857, 149472.53587500003],
  [349.5821714, 298945.07175000006],
  [164.3732571, 448417.60762500006],
  [339.1643429, 597890.1435000001],
  [153.9554286, 747362.679375],
];

/** E1..E13. */
export const MOON_ANGLES: readonly Angle[] = [
  [125.045, -1935.5364525],
  [250.089, -3871.072905],
  [260.008, 475263.3328725],
  [176.625, 487269.629985],
  [357.529, 35999.0509575],
  [311.589, 964468.49931],
  [134.963, 477198.869325],
  [276.617, 12006.300765],
  [34.226, 63863.5132425],
  [15.134, -5806.6093575],
  [119.743, 131.84064],
  [239.961, 6003.1503825],
  [25.053, 473327.79642],
];

/**
 * M1..M5 for Phobos. The report gives M5 an extra 12.711923222 T^2, which the
 * term schema cannot express. Leaving it out costs about 0.02 degrees of W
 * between 1970 and 2030 and about 1 degree in 1800 or 2200.
 */
export const PHOBOS_ANGLES: readonly Angle[] = [
  [190.72646643, 15917.10818695],
  [21.4689247, 31834.27934054],
  [332.86082793, 19139.89694742],
  [394.93256437, 38280.79631835],
  [189.6327156, 41215158.1842005, 12.711923222],
];

/** M6..M10. */
export const DEIMOS_ANGLES: readonly Angle[] = [
  [121.46893664, 660.22803474],
  [231.05028581, 660.9912354],
  [251.37314025, 1320.50145245],
  [217.98635955, 38279.9612555],
  [196.19729402, 19139.83628608],
];

/** Kuchynka et al. 2014, adopted by the report; separate arguments for each angle. */
export const MARS_ANGLES: { ra: readonly Angle[]; dec: readonly Angle[]; w: readonly Angle[] } = {
  ra: [
    [198.991226, 19139.4819985],
    [226.292679, 38280.8511281],
    [249.663391, 57420.7251593],
    [266.18351, 76560.636795],
    [79.398797, 0.5042615],
  ],
  dec: [
    [122.433576, 19139.9407476],
    [43.058401, 38280.8753272],
    [57.663379, 57420.7517205],
    [79.476401, 76560.6495004],
    [166.325722, 0.5042615],
  ],
  w: [
    [129.071773, 19140.0328244],
    [36.352167, 38281.0473591],
    [56.668646, 57420.929536],
    [67.364003, 76560.2552215],
    [104.79268, 95700.4387578],
    [95.391654, 0.5042615],
  ],
};

/** J1..J8, used by the Galilean moons. */
export const JUPITER_ANGLES: readonly Angle[] = [
  [73.32, 91472.9],
  [24.62, 45137.2],
  [283.9, 4850.7],
  [355.8, 1191.3],
  [119.9, 262.1],
  [229.8, 64.3],
  [352.25, 2382.6],
  [113.35, 6070],
];

/** Ja..Je, used by Jupiter's own pole. */
export const JUPITER_POLE_ANGLES: readonly Angle[] = [
  [99.360714, 4850.4046],
  [175.895369, 1191.9605],
  [300.323162, 262.5475],
  [114.012305, 6070.2476],
  [49.511251, 64.3],
];

/** S1..S6. */
export const SATURN_ANGLES: readonly Angle[] = [
  [353.32, 75706.7],
  [28.72, 75706.7],
  [177.4, -36505.5],
  [300, -7225.9],
  [316.45, 506.2],
  [345.2, -1016.3],
];

/** U11..U16, then 2 U11 and 2 U12. U1..U10 only concern the small inner moons. */
export const URANUS_ANGLES: readonly Angle[] = [
  [102.23, -2024.22],
  [316.41, 2863.96],
  [304.01, -51.94],
  [308.71, -93.17],
  [340.82, -75.32],
  [259.14, -504.81],
  [204.46, -4048.44],
  [632.82, 5727.92],
];

/** N, the precession of Neptune's pole driven by Triton. */
export const NEPTUNE_ANGLES: readonly Angle[] = [[357.85, 52.316]];

/** N7 and its multiples 2 to 9, used by Triton. */
export const TRITON_ANGLES: readonly Angle[] = [
  [177.85, 52.316],
  [355.7, 104.632],
  [533.55, 156.948],
  [711.4, 209.264],
  [889.25, 261.58],
  [1067.1, 313.896],
  [1244.95, 366.212],
  [1422.8, 418.528],
  [1600.65, 470.844],
];

/** N and N6, used by Proteus. */
export const PROTEUS_ANGLES: readonly Angle[] = [
  [357.85, 52.316],
  [142.61, 2824.6],
];
