import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Matrix3,
  Mesh,
  Points,
  SphereGeometry,
  type Texture,
  Vector4,
} from 'three';
import { dataUrl, fetchBinary } from '@/app/data.ts';
import { galaxyParts } from '@/app/galaxy.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import { StarSky } from '@/app/starSky.ts';
import { skyLeft } from '@/app/weather.ts';
import { direction, ECLIPTIC_TO_ICRF, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { skyFragment, skyVertex, starFragment, starVertex } from '@/render/shaders/points.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { GlowMaterial, SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { surfaceMap } from '@/scene/textures.ts';

/**
 * Background objects never touch the depth buffer, so they have to be drawn before the bodies.
 * That only works while they count as opaque: three.js draws transparent objects last.
 */
const BACKGROUND = { depthTest: false, depthWrite: false, transparent: false } as const;

const SUN: Readonly<Vec3> = [0, 0, 0];

const load = async (path: string): Promise<Float32Array> =>
  new Float32Array(await fetchBinary(dataUrl(path)));

const eclipticDirection = (ra: number, dec: number) =>
  apply([0, 0, 0], ICRF_TO_ECLIPTIC, direction(ra, dec));

function createStars(listed: Float32Array, distances: Float32Array) {
  const sky = new StarSky(listed, distances);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(sky.directions, 3));
  geometry.setAttribute('aColor', new BufferAttribute(sky.colors, 3));
  geometry.setAttribute('aMagnitude', new BufferAttribute(sky.magnitudes, 1));
  const material = new SceneMaterial({
    vertexShader: starVertex,
    fragmentShader: starFragment,
    uniforms: { uStrength: 1, uLens: new Vector4() },
    ...BACKGROUND,
  });
  return { sky, points: alwaysDrawn(new Points(geometry, material), -9) };
}

/** Positions are unit vectors around the camera, which always sits at the origin. */
function createConstellations(data: Float32Array): LineSegments {
  const positions: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    for (const end of [0, 2]) {
      const p = eclipticDirection(data[i + end], data[i + end + 1]);
      positions.push(...p);
    }
  }
  const material = new LineBasicMaterial({ color: 0x1d3350, ...BACKGROUND });
  return alwaysDrawn(new LineSegments(geometryOf({ position: [positions, 3] }), material), -8);
}

function createMilkyWay() {
  const material = new GlowMaterial({
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    side: BackSide,
    ...BACKGROUND,
    uniforms: {
      uMap: null as Texture | null,
      uStrength: 1,
      uLens: new Vector4(),
      uToEquatorial: new Matrix3().set(...ECLIPTIC_TO_ICRF),
    },
  });
  return alwaysDrawn(new Mesh(new SphereGeometry(1, 48, 24), material), -10);
}

/** Behind a black hole it comes forward: the hole itself is only a gap in it. */
const BEHIND_HOLE = 1.9;
/** Under the map of nearby stars, the sky steps back. */
const BEHIND_MAP = 0.35;

/** The stars as they would look from where the camera is, in front of the Milky Way. */
export class Sky extends SceneLayer {
  private readonly milkyWay = createMilkyWay();
  private stars: ReturnType<typeof createStars> | null = null;
  private constellations: LineSegments | null = null;
  readonly object = new Group().add(this.milkyWay);

  constructor(simulation: Simulation) {
    super(simulation);
    Promise.all([load('sky/stars.bin'), load('sky/star-distances.bin')])
      .then(([listed, distances]) => {
        this.stars = createStars(listed, distances);
        this.object.add(this.stars.points);
      })
      .catch((error: unknown) => console.warn('Could not load the stars', error));
    load('sky/constellations.bin')
      .then((lines) => {
        this.constellations = createConstellations(lines);
        this.object.add(this.constellations);
      })
      .catch((error: unknown) => console.warn('Could not load the constellations', error));
  }

  update(): void {
    const { simulation, milkyWay, stars, constellations } = this;
    const parts = galaxyParts(simulation);
    const { lifeView, tideView } = simulation;
    const lens = lifeView?.lens ?? tideView?.lens;
    // From further away, there is more to see than the hole.
    const forward = lifeView?.lens ? 1 : ramp(tideView?.lens?.strength ?? 0, [0.0002, 0.004]);
    const strength =
      parts.sky *
      skyLeft(simulation) *
      (1 - (1 - BEHIND_MAP) * parts.neighbours) *
      (1 + (lens ? (BEHIND_HOLE - 1) * forward : 0));
    const uLens = lens ? [...lens.towards, lens.strength] : [0, 0, 0, 0];
    const map = surfaceMap('milky-way.webp');
    if (map) milkyWay.material.set({ uMap: map.texture });
    milkyWay.visible = map !== null && strength > 0;
    milkyWay.material.set({ uStrength: strength, uLens });
    // From another star, the figures would fall apart.
    if (constellations) {
      constellations.visible = parts.home && this.settings.toggles.constellations;
    }
    if (!stars) return;
    const { sky, points } = stars;
    points.visible = strength > 0;
    points.material.set({ uStrength: strength, uLens });
    if (!points.visible) return;
    const drawn =
      parts.home || simulation.life.active ? SUN : (simulation.starViews.current?.position ?? null);
    if (!sky.update(simulation.rig.position, drawn, simulation.drift.years)) return;
    points.geometry.getAttribute('position').needsUpdate = true;
    points.geometry.getAttribute('aMagnitude').needsUpdate = true;
  }
}
