/** Directions in which the height of the horizon is known, from the east by way of the north. */
export const HORIZON_DIRECTIONS = 16;

/** The measured ground of a body that is too lumpy for three axes, on body-fixed axes. */
export interface ShapeModel {
  /** x, y and z of every point, km. */
  positions: Float32Array;
  /** Three points for every plate, counterclockwise as seen from outside. */
  corners: Uint16Array;
  /** For every point the sine of the height of its horizon in each direction, times 255. */
  horizons: Uint8Array;
}

/**
 * Reads a file made by tools/assets/build_shapes.py or build_apophis.py.
 * @param step km from one whole number in it to the next
 */
export function parseShape(data: ArrayBuffer, step: number): ShapeModel {
  const [points, plates] = new Uint16Array(data, 0, 2);
  const cornersAt = 4 + points * 6;
  const horizonsAt = cornersAt + plates * 6;
  const places = new Int16Array(data, 4, points * 3);
  return {
    positions: Float32Array.from(places, (value) => value * step),
    corners: new Uint16Array(data, cornersAt, plates * 3),
    horizons: new Uint8Array(data, horizonsAt, points * HORIZON_DIRECTIONS),
  };
}
