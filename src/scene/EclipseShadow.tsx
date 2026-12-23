import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  LineSegments,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import { useSimulation } from '@/app/SimulationContext.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { identity, multiply } from '@/core/math/mat3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import {
  type EclipsePath,
  shadowOutline,
  type SolarEclipse,
  type Track,
} from '@/core/physics/eclipse.ts';
import { eclipseFragment, eclipseVertex } from '@/render/shaders/eclipse.ts';
import { useSettings } from '@/state/settings.ts';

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
const earth = bodyById('earth')!;

function createMaterial(color: readonly [number, number, number], opacity: number, gap = -9) {
  return new ShaderMaterial({
    vertexShader: eclipseVertex,
    fragmentShader: eclipseFragment,
    side: DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new Vector3(...color) },
      uOpacity: { value: opacity },
      uMinutes: { value: 0 },
      uGap: { value: gap },
    },
  });
}

const minutes = (tdb: number, { greatest }: SolarEclipse): number => (tdb - greatest) * 1440;

function trackGeometry(tracks: readonly Track[], eclipse: SolarEclipse): BufferGeometry {
  const geometry = new BufferGeometry();
  const points = tracks.flatMap((track) => track.points.flat());
  const times = tracks.flatMap((track) => track.times.map((tdb) => minutes(tdb, eclipse)));
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('aMinutes', new Float32BufferAttribute(times, 1));
  return geometry;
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
export function EclipseShadow() {
  const simulation = useSimulation();
  const scene = useMemo(() => {
    const strip = new Mesh(new BufferGeometry(), createMaterial(PATH_COLOR, 0.4, HALF_SHADOW));
    const edges = new LineSegments(new BufferGeometry(), createMaterial(PATH_COLOR, 0.95));
    const outline = new LineSegments(new BufferGeometry(), createMaterial(OUTLINE_COLOR, 1));
    const size = OUTLINE_POINTS * 2;
    const points = new BufferAttribute(new Float32Array(size * 3), 3).setUsage(DynamicDrawUsage);
    outline.geometry.setAttribute('position', points);
    outline.geometry.setAttribute('aMinutes', new Float32BufferAttribute(size, 1));
    const group = new Group();
    [strip, edges, outline].forEach((object, index) => {
      object.frustumCulled = false;
      object.renderOrder = 1 + index;
      group.add(object);
    });
    group.matrixAutoUpdate = false;
    group.visible = false;
    return { strip, edges, outline, points, group, shown: null as SolarEclipse | null };
  }, []);

  useFrame(() => {
    const { group, strip, edges, outline, points } = scene;
    const { snapshot, clock, eclipses } = simulation;
    group.visible = false;
    const view = simulation.views.get('earth');
    if (!view?.available || view.pixels < DETAIL_PIXELS || view.presence === 0) return;
    if (useSettings.getState().motion !== null) return;
    if (clock.playing && Math.abs(clock.rate) > FASTEST) return;
    const eclipse = eclipses.at(snapshot.tdb);
    const path = eclipse && eclipses.pathOf(eclipse);
    if (!path) return;
    group.visible = true;

    if (scene.shown !== eclipse) {
      strip.geometry.dispose();
      edges.geometry.dispose();
      strip.geometry = stripGeometry(path, eclipse);
      edges.geometry = edgeGeometry(path, eclipse);
      scene.shown = eclipse;
    }
    const now = minutes(snapshot.tdb, eclipse);
    strip.material.uniforms.uMinutes.value = now;
    edges.material.uniforms.uMinutes.value = now;
    outline.material.uniforms.uMinutes.value = -1e6;

    const shadow = eclipses.shadow(snapshot.tdb);
    const places = shadow ? shadowOutline(shadow, OUTLINE_POINTS) : [];
    let count = 0;
    places.forEach((place, i) => {
      const next = places[(i + 1) % places.length];
      if (!place || !next) return;
      points.setXYZ(count++, ...place);
      points.setXYZ(count++, ...next);
    });
    points.needsUpdate = true;
    outline.geometry.setDrawRange(0, count);

    const axes = multiply(ICRF_TO_ECLIPTIC, bodyToIcrf(earth.rotation!, snapshot.tdb, identity()));
    const [x, y, z] = view.local;
    const k = view.enlargement * LIFT;
    group.matrix.set(
      ...[axes[0] * k, axes[1] * k, axes[2] * k, x],
      ...[axes[3] * k, axes[4] * k, axes[5] * k, y],
      ...[axes[6] * k, axes[7] * k, axes[8] * k, z],
      ...[0, 0, 0, 1],
    );
    group.matrixWorldNeedsUpdate = true;
  });

  return <primitive object={scene.group} />;
}
