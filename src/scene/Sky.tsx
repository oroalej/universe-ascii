import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
  Matrix3,
  Mesh,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector4,
} from 'three';
import { dataUrl, fetchBinary } from '@/app/data.ts';
import { galaxyParts } from '@/app/galaxy.ts';
import { useSimulation } from '@/app/SimulationContext.ts';
import { StarSky } from '@/app/starSky.ts';
import { ECLIPTIC_TO_ICRF, ICRF_TO_ECLIPTIC, direction } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { skyFragment, skyVertex, starFragment, starVertex } from '@/render/shaders/points.ts';
import { surfaceMap } from '@/scene/textures.ts';
import { useSettings } from '@/state/settings.ts';

/**
 * Background objects never touch the depth buffer, so they have to be drawn before the bodies.
 * That only works while they count as opaque: three.js draws transparent objects last.
 */
const BACKGROUND = { depthTest: false, depthWrite: false, transparent: false } as const;

const SUN: Readonly<Vec3> = [0, 0, 0];

function useBinary(path: string): Float32Array | null {
  const [data, setData] = useState<Float32Array | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchBinary(dataUrl(path))
      .then((buffer) => {
        if (!cancelled) setData(new Float32Array(buffer));
      })
      .catch((error: unknown) => console.warn(`Could not load ${path}`, error));
    return () => {
      cancelled = true;
    };
  }, [path]);
  return data;
}

const eclipticDirection = (ra: number, dec: number) =>
  apply([0, 0, 0], ICRF_TO_ECLIPTIC, direction(ra, dec));

function createStars(listed: Float32Array, distances: Float32Array) {
  const sky = new StarSky(listed, distances);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(sky.directions, 3));
  geometry.setAttribute('aColor', new BufferAttribute(sky.colors, 3));
  geometry.setAttribute('aMagnitude', new BufferAttribute(sky.magnitudes, 1));
  const points = new Points(
    geometry,
    new ShaderMaterial({
      vertexShader: starVertex,
      fragmentShader: starFragment,
      uniforms: { uStrength: { value: 1 }, uLens: { value: new Vector4() } },
      ...BACKGROUND,
    }),
  );
  points.renderOrder = -9;
  points.frustumCulled = false;
  return { sky, points };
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
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  const lines = new LineSegments(
    geometry,
    new LineBasicMaterial({ color: 0x1d3350, ...BACKGROUND }),
  );
  lines.renderOrder = -8;
  lines.frustumCulled = false;
  return lines;
}

function createMilkyWay(): Mesh<SphereGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    side: BackSide,
    blending: AdditiveBlending,
    ...BACKGROUND,
    uniforms: {
      uMap: { value: null },
      uStrength: { value: 1 },
      uLens: { value: new Vector4() },
      uToEquatorial: { value: new Matrix3().set(...ECLIPTIC_TO_ICRF) },
    },
  });
  const mesh = new Mesh(new SphereGeometry(1, 48, 24), material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

/** Behind a black hole it comes forward: the hole itself is only a gap in it. */
const BEHIND_HOLE = 1.9;
/** Under the map of nearby stars, the sky steps back. */
const BEHIND_MAP = 0.35;

/** The stars as they would look from where the camera is, in front of the Milky Way. */
export function Sky() {
  const simulation = useSimulation();
  const starData = useBinary('sky/stars.bin');
  const distanceData = useBinary('sky/star-distances.bin');
  const constellationData = useBinary('sky/constellations.bin');
  const stars = useMemo(
    () => starData && distanceData && createStars(starData, distanceData),
    [starData, distanceData],
  );
  const constellations = useMemo(
    () => constellationData && createConstellations(constellationData),
    [constellationData],
  );
  const milkyWay = useMemo(() => createMilkyWay(), []);

  useFrame(() => {
    const parts = galaxyParts(simulation);
    const lens = simulation.lifeView?.lens;
    const strength =
      parts.sky * (1 - (1 - BEHIND_MAP) * parts.neighbours) * (lens ? BEHIND_HOLE : 1);
    for (const material of [milkyWay.material, stars?.points.material]) {
      if (lens) material?.uniforms.uLens.value.set(...lens.towards, lens.strength);
      else material?.uniforms.uLens.value.set(0, 0, 0, 0);
    }
    const map = surfaceMap('milky-way.webp');
    if (map) milkyWay.material.uniforms.uMap.value = map.texture;
    milkyWay.visible = map !== null && strength > 0;
    milkyWay.material.uniforms.uStrength.value = strength;
    // From another star, the figures would fall apart.
    if (constellations) {
      constellations.visible = parts.home && useSettings.getState().toggles.constellations;
    }
    if (!stars) return;
    const { sky, points } = stars;
    points.visible = strength > 0;
    points.material.uniforms.uStrength.value = strength;
    if (!points.visible) return;
    const drawn =
      parts.home || simulation.life.active ? SUN : (simulation.starViews.current?.position ?? null);
    if (!sky.update(simulation.rig.position, drawn, simulation.drift.years)) return;
    points.geometry.getAttribute('position').needsUpdate = true;
    points.geometry.getAttribute('aMagnitude').needsUpdate = true;
  });

  return (
    <>
      <primitive object={milkyWay} />
      {stars && <primitive object={stars.points} />}
      {constellations && <primitive object={constellations} />}
    </>
  );
}
