import {
  type BufferGeometry,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  type ShaderMaterial,
  Vector3,
} from 'three';
import { CONE } from '@/app/collisions/dartLook.ts';
import type { AsteroidShape } from '@/core/collisions/asteroidShapes.ts';
import { CRATER_RADIUS, leavesAt, leavesWith } from '@/core/collisions/ejecta.ts';
import { DEG } from '@/core/constants.ts';
import { apply, type Mat3 } from '@/core/math/mat3.ts';
import { createRandom, randomDirection } from '@/core/math/noise.ts';
import {
  add,
  addScaled,
  cross,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { boulderFragment, boulderVertex } from '@/render/shaders/dartCrash.ts';
import { type Asteroids, CUT, type ImpactSite, PATCH } from '@/app/collisions/impactSite.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced } from '@/scene/parts/placement.ts';

/**
 * Boulders on Dimorphos: how many lie anywhere, close to the place of the impact, and how many come out of the ground.
 * Pajola et al. 2024 counted 203,000 of a metre or more on a square kilometre, and 6300 of five metres or more. The
 * largest ones belong to the shape.
 */
const ROCKS = { anywhere: 5200, near: 12_000, thrown: 9000 } as const;
/** The smallest that is drawn as a rock close to the place, m, and how fast they get rarer with their size. */
const NEAR = { least: 0.28, power: 2.2 } as const;

/** What happens to a rock: it lies there and may fly later, it comes out of the ground, or it breaks. */
const KIND = { lies: 0, comes: 1, breaks: 2 } as const;
/** The two boulders under the solar arrays are in pieces after this time, s. */
const BROKEN = 0.005;

interface Rock {
  /** On the axes of the asteroid, m. */
  at: Vec3;
  wide: number;
  /** m/s. */
  speed: Vec3;
  /** Seconds after the impact. */
  starts: number;
  kind: number;
}

const createBoulders = () =>
  new SceneMaterial({
    vertexShader: boulderVertex,
    fragmentShader: boulderFragment,
    uniforms: {
      ...{ uSample: 1e-3, uSince: 0, uSunView: new Vector3(), uPresence: 1 },
      ...{ uCraterWay: new Vector3(), uLumpWay: new Vector3(), uCrater: 0 },
      ...{ uFlash: new Vector3(), uFlashView: new Vector3() },
      ...{ uStrip: new Vector3(), uFront: new Vector3() },
    },
  });

/** Places on the ground, evenly over its area. */
function placesOn({ points, corners }: AsteroidShape, random: () => number): () => Vec3 {
  const point = (i: number): Vec3 => [points[3 * i], points[3 * i + 1], points[3 * i + 2]];
  const parts: { corner: Vec3; ab: Vec3; ac: Vec3; until: number }[] = [];
  let area = 0;
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = [corners[i], corners[i + 1], corners[i + 2]].map(point);
    const [ab, ac] = [sub([0, 0, 0], b, a), sub([0, 0, 0], c, a)];
    area += length(cross([0, 0, 0], ab, ac));
    parts.push({ corner: a, ab, ac, until: area });
  }
  return () => {
    const wanted = random() * area;
    let [low, high] = [0, parts.length - 1];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (parts[middle].until < wanted) low = middle + 1;
      else high = middle;
    }
    const { corner, ab, ac } = parts[low];
    let [u, v] = [random(), random()];
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    return addScaled([0, 0, 0], addScaled([0, 0, 0], corner, ab, u), ac, v);
  };
}

/** The boulders that LICIACube saw flying (Farnham et al. 2025): share, m/s, azimuth from the north, and height. */
const SWARMS = [
  { from: 'atabaque', count: 74, speed: [30, 52], azimuth: [150, 200], high: [4, 25], most: 3 },
  { from: 'bodhran', count: 30, speed: [10, 20], azimuth: [30, 60], high: [25, 50], most: 2.6 },
] as const;

/** @param cone the axes of the cone of debris as columns, on those of the place */
function makeRocks({ dimorphos }: Asteroids, site: ImpactSite, cone: Mat3): Rock[] {
  const random = createRandom(2022);
  const rocks: Rock[] = [];
  const turned = (way: Readonly<Vec3>): Vec3 => apply([0, 0, 0], site.axes, way);
  const placed = (spot: Readonly<Vec3>): Vec3 => add([0, 0, 0], site.at, turned(spot));
  const still = { speed: [0, 0, 0] as Vec3, starts: 1e9, kind: KIND.lies };
  const between = ([a, b]: readonly [number, number]) => a + (b - a) * random();
  const size = (least: number, power: number) => least * random() ** (-1 / power);
  /** Away from the place along the wide cone, on the side of a spot on the ground. */
  const outwards = (x: number, y: number): Vec3 => {
    const aside = apply(
      [0, 0, 0],
      [cone[0], cone[3], cone[6], cone[1], cone[4], cone[7], cone[2], cone[5], cone[8]],
      [x, y, 0],
    );
    const flat = Math.hypot(aside[0], aside[1]) || 1;
    const [a, b] = [aside[0] / flat, aside[1] / flat];
    const half = CONE.half[1] + (CONE.half[0] - CONE.half[1]) * a * a + (random() - 0.5) * 0.34;
    const way = apply([0, 0, 0], cone, [a * Math.sin(half), b * Math.sin(half), Math.cos(half)]);
    // Nothing flies through the ground.
    way[2] = Math.max(way[2], 0.16);
    return normalize(way, way);
  };

  for (const name of ['atabaque', 'bodhran'] as const) {
    const { at, wide } = site[name];
    rocks.push({ at: placed(at), wide, speed: [0, 0, 0], starts: BROKEN, kind: KIND.breaks });
  }
  const anyPlace = placesOn(dimorphos, random);
  for (let k = 0; k < ROCKS.anywhere; k++) {
    const at = anyPlace();
    const wide = Math.min(4.6, size(1.6, 2.16));
    if (length(sub([0, 0, 0], at, site.at)) > CUT + 2) rocks.push({ at, wide, ...still });
  }
  for (let k = 0; k < ROCKS.near; k++) {
    const away = 0.97 * PATCH * Math.sqrt(random());
    const turn = 2 * Math.PI * random();
    const [x, y] = [away * Math.cos(turn), away * Math.sin(turn)];
    // The box came down between two boulders, on ground without large ones.
    const wide = Math.min(4, 0.3 + 0.34 * away, size(NEAR.least, NEAR.power));
    const clear = [site.atabaque, site.bodhran].every(
      ({ at, wide: other }) => Math.hypot(x - at[0], y - at[1]) > 0.42 * other,
    );
    if (!clear) continue;
    const at = placed([x, y, site.height(x, y) + 0.12 * wide]);
    const starts = leavesAt(away);
    const speed = leavesWith(away) * (0.6 + 0.6 * random());
    const flies = away < CRATER_RADIUS && speed > 0;
    rocks.push(
      flies
        ? { at, wide, starts, speed: turned(scale([0, 0, 0], outwards(x, y), speed)), kind: 0 }
        : { at, wide, ...still },
    );
  }
  // Pieces from below the ground. Those that lay close to the box are small and quick.
  for (let k = 0; k < ROCKS.thrown; k++) {
    const away = 0.35 + 0.72 * CRATER_RADIUS * random() ** 1.7;
    const turn = 2 * Math.PI * random();
    const [x, y] = [away * Math.cos(turn), away * Math.sin(turn)];
    const wide = Math.min(0.36 * away, 3.4, size(0.3, 1.5));
    const speed = leavesWith(away) * (0.5 + 0.9 * random());
    rocks.push({
      at: placed([x, y, -0.12 * away]),
      wide,
      starts: leavesAt(away) * (0.8 + 0.5 * random()),
      speed: turned(scale([0, 0, 0], outwards(x, y), speed)),
      kind: KIND.comes,
    });
  }
  // The two boulders that the arrays hit come apart, and their pieces leave in two directions.
  for (const { from, count, speed, azimuth, high, most } of SWARMS) {
    const { at, wide } = site[from];
    for (let k = 0; k < 2 * count; k++) {
      const spot = scale([0, 0, 0], randomDirection(random), 0.36 * wide * Math.cbrt(random()));
      const [turn, up] = [between(azimuth) * DEG, between(high) * DEG];
      const way: Vec3 = [
        Math.cos(up) * Math.sin(turn),
        Math.cos(up) * Math.cos(turn),
        Math.sin(up),
      ];
      scale(way, way, between(speed));
      addScaled(way, way, spot, 1.8);
      rocks.push({
        at: placed(add([0, 0, 0], at, spot)),
        wide: Math.min(most, size(0.7, 1.7)),
        speed: turned(way),
        starts: BROKEN * (0.8 + 0.5 * random()),
        kind: KIND.comes,
      });
    }
  }
  return rocks;
}

/** The smallest rocks of a kind of shape, m, and how finely it is cut. */
const SHAPES = [
  { least: 3.8, detail: 3 },
  { least: 0.75, detail: 1 },
  { least: 0, detail: 0 },
] as const;

/** All rocks of Dimorphos. Sun and shadow are those of its ground. */
export function buildBoulders(
  known: Asteroids,
  site: ImpactSite,
  cone: Mat3,
  ground: ShaderMaterial,
) {
  const material = createBoulders().borrow(ground);
  const group = handPlaced(new Group());
  let rest = makeRocks(known, site, cone);
  for (const { least, detail } of SHAPES) {
    const some = rest.filter(({ wide }) => wide >= least);
    rest = rest.filter(({ wide }) => wide < least);
    const geometry = new InstancedBufferGeometry();
    const stone: BufferGeometry = new IcosahedronGeometry(1, detail);
    geometry.setAttribute('position', stone.getAttribute('position'));
    const give = (name: string, each: (rock: Rock) => readonly number[], numbers: number) =>
      geometry.setAttribute(
        name,
        new InstancedBufferAttribute(new Float32Array(some.flatMap(each)), numbers),
      );
    give('aRock', ({ at, wide }) => [...at, wide], 4);
    give('aLeaves', ({ speed }) => speed, 3);
    give('aStarts', ({ starts, kind }) => [starts, kind], 2);
    geometry.instanceCount = some.length;
    group.add(alwaysDrawn(new Mesh(geometry, material)));
  }
  return Object.assign(group, { material });
}
