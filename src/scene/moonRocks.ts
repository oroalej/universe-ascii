import { type BufferGeometry, Matrix4, Euler, Quaternion, Vector3 } from 'three';
import { chanceAt } from '@/core/math/noise.ts';
import { type Rock, rocks } from '@/core/missions/tranquility.ts';
import { faceted, paint, solid, type Triple } from '@/scene/parts/craft.ts';

const SHAPES = 14;
/** How deep they lie in the dust, as a share of their height. */
const SUNK = 0.22;
/** On the axes of Eagle, x is up, y north and z west. */
const upright = ([east, north]: Rock['place'], up: number): Triple => [up, north, -east];

/** A lump with flat sides, about 1 wide, long and high. */
function lump(key: number): BufferGeometry {
  const corners = Array.from({ length: 13 }, (_, i): Triple => {
    const [a, b, c] = [0, 1, 2].map((which) => chanceAt(i, 40 + key, which));
    const height = 2 * ((i + 0.5) / 13) - 1;
    const turn = i * 2.4 + 0.9 * a;
    const flat = Math.sqrt(1 - height * height);
    const far = 0.34 + 0.2 * b;
    return [
      far * height,
      far * flat * Math.cos(turn),
      far * flat * Math.sin(turn) * (0.8 + 0.3 * c),
    ];
  });
  return solid(corners, [1, 1, 1]);
}

/** The boulders and rocks around Eagle, in m from its middle on the ground. */
export function moonRocks(): BufferGeometry[] {
  const lumps = Array.from({ length: SHAPES }, (_, key) => lump(key));
  const [turn, place, size] = [new Quaternion(), new Vector3(), new Vector3()];
  return rocks.map((rock, i) => {
    const [a, b, c] = [0, 1, 2].map((which) => chanceAt(i, 50, which));
    const high = rock.size * rock.high;
    turn.setFromEuler(new Euler(6.28 * a, 0.3 * (b - 0.5), 0.3 * (c - 0.5)));
    place.set(...upright(rock.place, high * (0.5 - SUNK)));
    size.set(high, rock.size, rock.size * (0.65 + 0.3 * c));
    const geometry = lumps[i % SHAPES]
      .clone()
      .applyMatrix4(new Matrix4().compose(place, turn, size));
    const grey = 0.62 + 0.2 * b;
    return paint(faceted(geometry), [grey, grey * 0.965, grey * 0.92], [0, 0, 0]);
  });
}
