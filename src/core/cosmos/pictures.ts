import pictureData from '@/core/cosmos/pictures.json';
import { DEG } from '@/core/constants.ts';

/** A picture from a telescope, turned so that north is up, with east on the left. */
export interface SkyPicture {
  /** Its middle on the sky, degrees. */
  ra: number;
  dec: number;
  /** Width and height, arcminutes. */
  width: number;
  /** The colour of its light as a whole: red, green, blue. */
  around: [number, number, number];
  /** How bright the made-up gas around it is. */
  outside: number;
  /** How close the camera stops, as a share of the usual distance. */
  closer: number;
  /** For a galaxy that we see from its side: the picture faces us, and does not lie on the disc. */
  facing: boolean;
  /** Another galaxy that is in the picture as well. */
  covers?: string;
  /** The light it was taken in, for the Info panel. */
  light: string;
  /** The telescope. */
  by: string;
  /** To be shown word for word. */
  credit: string;
  /** Address of its page at the source. */
  page: string;
}

/** By the id of the nebula or galaxy. `tools/cosmos/build_pictures.py` writes the list. */
export const pictures: Readonly<Record<string, SkyPicture | undefined>> =
  pictureData as unknown as Record<string, SkyPicture>;

export const pictureUrl = (id: string): string => `cosmos/pictures/${id}.webp`;

export interface PictureFrame {
  /** From the place to the middle of the picture, to the east and north, in the units of the distance. */
  east: number;
  north: number;
  /** Half the width. */
  half: number;
}

/** Where a picture lies on the plane of the sky through a place. */
export function frameOf(
  { ra, dec, width }: SkyPicture,
  place: { ra: number; dec: number; distance: number },
): PictureFrame {
  const [turn, d, d0] = [(ra - place.ra) * DEG, dec * DEG, place.dec * DEG];
  const ahead = Math.sin(d0) * Math.sin(d) + Math.cos(d0) * Math.cos(d) * Math.cos(turn);
  const north = Math.cos(d0) * Math.sin(d) - Math.sin(d0) * Math.cos(d) * Math.cos(turn);
  return {
    east: (place.distance * Math.cos(d) * Math.sin(turn)) / ahead,
    north: (place.distance * north) / ahead,
    half: place.distance * Math.tan((width / 120) * DEG),
  };
}

/**
 * From places on the disc of a galaxy, in its radii along the axes of its map, to shares of the width and
 * height of its picture. `sky` holds how far each axis goes to the east and to the north.
 */
export function discToPicture(
  { east, north, half }: PictureFrame,
  radius: number,
  sky: { along: readonly [number, number]; across: readonly [number, number] },
): (x: number, y: number) => readonly [number, number] {
  return (x, y) => {
    const toEast = (sky.along[0] * x + sky.across[0] * y) * radius;
    const toNorth = (sky.along[1] * x + sky.across[1] * y) * radius;
    return [0.5 - (toEast - east) / (2 * half), 0.5 - (toNorth - north) / (2 * half)];
  };
}

/** How many radii away from a place the camera first stops. From there a nebula looks like its picture. */
export const stopAt = (id: string): number => 3.1 * (pictures[id]?.closer ?? 1);

/** Where the shape of a nebula holds no gas, its picture is a thin layer around the middle. */
export const PICTURE_FLOOR = 0.002;
export const PICTURE_DEPTH = 0.12;

/**
 * The gas along each line of sight, in units of the box around a nebula. The lines meet at `meet` in front
 * of it. The shader divides by this, so that the picture comes out as it is when seen from there.
 */
export function columnsOf(
  size: number,
  values: Uint8Array,
  fullest: number,
  meet: number,
): Float32Array {
  const columns = new Float32Array(size * size);
  const light = Float32Array.from({ length: 256 }, (_, v) => (v / 255) ** 2 * fullest);
  const place = (cell: number): number => ((cell + 0.5) / size - 0.5) * 2;
  for (let k = 0; k < size; k++) {
    const z = place(k);
    const floor = PICTURE_FLOOR * Math.exp(-((z / PICTURE_DEPTH) ** 2));
    // Which cell the line through each cell of the middle layer crosses here.
    const crossed = Array.from({ length: size }, (_, cell) =>
      Math.floor(((place(cell) * (meet - z)) / meet / 2 + 0.5) * size),
    );
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const [x, y] = [crossed[i], crossed[j]];
        let gas = 0;
        if (Math.min(x, y) >= 0 && Math.max(x, y) < size) {
          const at = ((k * size + y) * size + x) * 4;
          gas = light[values[at]] + light[values[at + 1]] + light[values[at + 2]];
          gas += 0.5 * light[values[at + 3]];
        }
        columns[j * size + i] += ((gas * gas + floor) * 2) / size;
      }
    }
  }
  return columns;
}
