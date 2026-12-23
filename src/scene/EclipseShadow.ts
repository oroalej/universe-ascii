import { BufferGeometry, DoubleSide, Group, LineSegments, Mesh, Vector3 } from 'three';
import { bodyAxes } from '@/core/orientation/index.ts';
import {
  type EclipsePath,
  shadowOutline,
  type SolarEclipse,
  type Track,
} from '@/core/physics/eclipse.ts';
import { eclipseFragment, eclipseVertex } from '@/render/shaders/eclipse.ts';
import { geometryOf, LiveGeometry } from '@/scene/parts/geometry.ts';
import { SceneMaterial } from '@/scene/parts/materials.ts';
import { alwaysDrawn, handPlaced, place } from '@/scene/parts/placement.ts';
import { SceneLayer } from '@/scene/parts/SceneLayer.ts';

/** Smaller than this on screen, the path would only blur into the Earth. */
const DETAIL_PIXELS = 12;
/** Simulated seconds per second beyond which an eclipse is over before anyone sees it. */
const FASTEST = 6 * 3600;
/** Drawn a little above the ground, which is made of flat pieces. */
const LIFT = 1.002;
const OUTLINE_POINTS = 48;
/** Minutes that half of the full shadow takes to go by, at most: 3.7 in a total eclipse. */
const HALF_SHADOW = 3;
const PATH_COLOR = [1, 0.16, 0.42] as const;
const OUTLINE_COLOR = [1, 0.95, 0.75] as const;

function createMaterial(color: readonly [number, number, number], opacity: number, gap = -9) {
  return new SceneMaterial({
    vertexShader: eclipseVertex,
    fragmentShader: eclipseFragment,
    side: DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: new Vector3(...color),
      uOpacity: opacity,
      uMinutes: 0,
      uGap: gap,
    },
  });
}

const minutes = (tdb: number, { greatest }: SolarEclipse): number => (tdb - greatest) * 1440;

function trackGeometry(tracks: readonly Track[], eclipse: SolarEclipse): BufferGeometry {
  const points = tracks.flatMap((track) => track.points.flat());
  const times = tracks.flatMap((track) => track.times.map((tdb) => minutes(tdb, eclipse)));
  return geometryOf({ position: [points, 3], aMinutes: [times, 1] });
}

/** Both edges of the path. */
function edgeGeometry({ left, right }: EclipsePath, eclipse: SolarEclipse): BufferGeometry {
  const geometry = trackGeometry([left, right], eclipse);
  const pairs: number[] = [];
  let first = 0;
  for (const { points } of [left, right]) {
    for (let i = 1; i < points.length; i++) pairs.push(first + i - 1, first + i);
    first += points.length;
  }
  return geometry.setIndex(pairs);
}

/** The ground between them. Far from the equator one of the edges can miss the Earth. */
function stripGeometry({ left, right }: EclipsePath, eclipse: SolarEclipse): BufferGeometry {
  const geometry = trackGeometry([left, right], eclipse);
  const triangles: number[] = [];
  const count = left.points.length;
  if (count === right.points.length) {
    for (let i = 1; i < count; i++) {
      const [a, b, c, d] = [i - 1, i, count + i - 1, count + i];
      triangles.push(a, b, c, b, d, c);
    }
  }
  return geometry.setIndex(triangles);
}

/** Path of a solar eclipse over the Earth, and the outline of the full shadow on its way. */
export class EclipseShadow extends SceneLayer {
  private readonly strip = alwaysDrawn(
    new Mesh(new BufferGeometry(), createMaterial(PATH_COLOR, 0.4, HALF_SHADOW)),
    1,
  );
  private readonly edges = alwaysDrawn(
    new LineSegments(new BufferGeometry(), createMaterial(PATH_COLOR, 0.95)),
    2,
  );
  private readonly outline = alwaysDrawn(
    new LineSegments(
      LiveGeometry.ofSize(OUTLINE_POINTS * 2, { position: 3, aMinutes: 1 }),
      createMaterial(OUTLINE_COLOR, 1),
    ),
    3,
  );
  readonly object = handPlaced(new Group().add(this.strip, this.edges, this.outline));
  /** The eclipse whose path is in `strip` and `edges`. */
  private shown: SolarEclipse | null = null;

  update(): void {
    const { simulation, strip, edges, outline, object } = this;
    const { snapshot, clock, eclipses } = simulation;
    object.visible = false;
    const view = simulation.views.get('earth');
    if (!view?.available || view.pixels < DETAIL_PIXELS || view.presence === 0) return;
    if (this.settings.motion !== null) return;
    if (clock.playing && Math.abs(clock.rate) > FASTEST) return;
    const eclipse = eclipses.at(snapshot.tdb);
    const path = eclipse && eclipses.pathOf(eclipse);
    if (!path) return;
    object.visible = true;

    if (this.shown !== eclipse) {
      strip.geometry.dispose();
      edges.geometry.dispose();
      strip.geometry = stripGeometry(path, eclipse);
      edges.geometry = edgeGeometry(path, eclipse);
      this.shown = eclipse;
    }
    const now = minutes(snapshot.tdb, eclipse);
    strip.material.set({ uMinutes: now });
    edges.material.set({ uMinutes: now });
    outline.material.set({ uMinutes: -1e6 });

    const shadow = eclipses.shadow(snapshot.tdb);
    const places = shadow ? shadowOutline(shadow, OUTLINE_POINTS) : [];
    const { position } = outline.geometry.attributes;
    let count = 0;
    places.forEach((from, i) => {
      const next = places[(i + 1) % places.length];
      if (!from || !next) return;
      position.setXYZ(count++, ...from);
      position.setXYZ(count++, ...next);
    });
    outline.geometry.send(count);
    place(object, bodyAxes(view.body, snapshot.tdb), view.enlargement * LIFT, view.local);
  }
}
