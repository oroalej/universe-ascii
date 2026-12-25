import { BufferGeometry, Group, LineSegments } from 'three';
import { galaxyParts } from '@/app/galaxy.ts';
import type { MappedStar, StarViews } from '@/app/StarViews.ts';
import { scale, type Vec3 } from '@/core/math/vec3.ts';
import type { NearbyStar } from '@/core/stars/catalogue.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { trailFragment, trailVertex } from '@/render/shaders/stars.ts';
import { GlowingPoints } from '@/scene/GlowingPoints.ts';
import { MapLines } from '@/scene/MapLines.ts';
import { geometryOf } from '@/scene/parts/geometry.ts';
import { OverlayMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';
import { PlaceMark } from '@/scene/PlaceMark.ts';
import { isBrightest, RING_RADII, TRAIL_YEARS } from '@/scene/starMarks.ts';
import { drawnStarColor } from '@/scene/starMaterials.ts';

const RING_STEPS = 180;
/** Light-years over which stems fade out. Stems for all the stars would hide the stars. */
const STEM_FADES = { from: 15, to: 17 };
const STEM_LIGHT = { star: 0.7, plane: 0.12 };
const TRAIL_LIGHT = 0.5;
/** How bright the stars are while others on top of them light up. */
const BEHIND_LIGHT = 0.25;

/** Points on the map stand for how much light a star gives off: from brown dwarfs to giants. */
const sizeOf = ({ luminosity }: NearbyStar): number =>
  Math.min(9, Math.max(1.4, 4.8 + 0.95 * Math.log10(luminosity)));
const lightOf = ({ luminosity }: NearbyStar): number =>
  Math.min(1.9, Math.max(0.4, 1.7 + 0.2 * Math.log10(luminosity)));

const blank = (count: number): number[] => new Array<number>(count).fill(0);
const inLightYears = (place: Readonly<Vec3>): Vec3 => scale([0, 0, 0], place, 1 / LIGHT_YEAR_KM);

/** From the closer and the brightest stars straight down, or up, to the plane of the circles. */
class Stems extends MapLines {
  private readonly stars: readonly MappedStar[];

  constructor(map: readonly MappedStar[]) {
    const stars = map.filter(({ star }) => star.planets || star.luminosity > 0.2);
    super(blank(stars.length * 6), blank(stars.length * 2), [0.16, 0.26, 0.34]);
    this.stars = stars;
  }

  follow(): void {
    const { position: places, aLight: lights } = this.geometry.attributes;
    this.stars.forEach(({ star, position }, i) => {
      const [x, y, z] = inLightYears(position);
      const { from, to } = STEM_FADES;
      const near = Math.min(1, Math.max(0, (to - Math.hypot(x, y, z)) / (to - from)));
      const strength = isBrightest(star) ? 1 : near;
      places.setXYZ(2 * i, x, y, z);
      places.setXYZ(2 * i + 1, x, y, 0);
      lights.setX(2 * i, STEM_LIGHT.star * strength);
      lights.setX(2 * i + 1, STEM_LIGHT.plane * strength);
    });
    places.needsUpdate = true;
    lights.needsUpdate = true;
  }
}

/** Behind each star, the way it came. */
class StarTrails extends LineSegments<BufferGeometry, OverlayMaterial<{ uStrength: number }>> {
  private readonly map: readonly MappedStar[];

  constructor(map: readonly MappedStar[]) {
    const colors = map.flatMap(({ star }) => [
      ...drawnStarColor(star.temperature).map((value) => value * lightOf(star) * TRAIL_LIGHT),
      ...[0, 0, 0],
    ]);
    super(
      geometryOf({ position: [blank(map.length * 6), 3], aColor: [colors, 3] }),
      new OverlayMaterial({
        vertexShader: trailVertex,
        fragmentShader: trailFragment,
        uniforms: { uStrength: 1 },
      }),
    );
    this.map = map;
    alwaysDrawn(this);
  }

  follow(): void {
    const places = this.geometry.getAttribute('position');
    this.map.forEach(({ position, velocity }, i) => {
      const [x, y, z] = inLightYears(position);
      const [u, v, w] = velocity.map((km) => (km / LIGHT_YEAR_KM) * TRAIL_YEARS);
      places.setXYZ(2 * i, x, y, z);
      places.setXYZ(2 * i + 1, x - u, y - v, z - w);
    });
    places.needsUpdate = true;
  }
}

/** From the Sun to the star that is next to it at the moment. */
class Tether extends MapLines {
  constructor() {
    super(blank(6), [0.25, 1], [0.75, 0.55, 0.2]);
  }

  follow({ closest }: StarViews): void {
    const places = this.geometry.getAttribute('position');
    places.setXYZ(1, ...inLightYears(closest.position));
    places.needsUpdate = true;
  }
}

class MappedStars extends GlowingPoints {
  private readonly map: readonly MappedStar[];

  constructor(map: readonly MappedStar[]) {
    const colors = map.flatMap(({ star }) =>
      drawnStarColor(star.temperature).map((value) => value * lightOf(star)),
    );
    super({
      positions: new Float32Array(map.length * 3),
      colors: new Float32Array(colors),
      sizes: new Float32Array(map.map(({ star }) => sizeOf(star))),
    });
    this.map = map;
  }

  follow(): void {
    const places = this.geometry.getAttribute('position');
    this.map.forEach(({ position }, i) => places.setXYZ(i, ...inLightYears(position)));
    places.needsUpdate = true;
  }
}

/** The stars around the Sun, each at its own place, with circles to read distances from. */
export class StarMap extends SceneLayer {
  private readonly stems = new Stems(this.simulation.starViews.map);
  private readonly trails = new StarTrails(this.simulation.starViews.map);
  private readonly tether = new Tether();
  private readonly stars = new MappedStars(this.simulation.starViews.map);
  /** Around the Sun in the plane of the Earth's orbit. */
  private readonly rings = MapLines.circles(RING_RADII, RING_STEPS, [0.12, 0.3, 0.42]);
  private readonly parts = [
    this.rings,
    this.stems,
    this.trails,
    this.tether,
    this.stars,
    new PlaceMark([2.4, 2.0, 0.6], 18),
  ].map((part, i) => alwaysDrawn(part, 5 + i));
  readonly object = new Group().add(...this.parts);

  update(): void {
    const { simulation, object, parts, stems, trails, tether, stars } = this;
    const { neighbours } = galaxyParts(simulation);
    object.visible = neighbours > 0;
    if (!object.visible) return;
    // One unit is a light-year. The map only shows from so far away that 32 bits are plenty.
    const [x, y, z] = inLightYears(simulation.rig.position);
    object.position.set(-x, -y, -z);
    for (const { material } of parts) material.uniforms.uStrength.value = neighbours;
    // The story about our light has rings of its own, and stars that light up.
    const alone = simulation.reachView === null;
    // The trip and the story of our way through space draw their own ways, with marks along them.
    const plain = alone && !simulation.trip.active && !simulation.voyage.active;
    this.rings.visible = tether.visible = plain;
    stems.visible = !simulation.trip.active && !simulation.voyage.active;
    trails.visible = alone && !simulation.voyage.active;
    if (!alone) stars.material.uniforms.uStrength.value = neighbours * BEHIND_LIGHT;
    stems.follow();
    trails.follow();
    tether.follow(simulation.starViews);
    stars.follow();
  }
}
